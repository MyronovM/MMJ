import {addBoots} from './boots.js';
const dialog = document.querySelector('#collection');
const stage = document.querySelector('#stage');
const status = document.querySelector('#modelStatus');
const reset = document.querySelector('#resetModel');
let viewer, loading;

document.querySelector('#closeModel').onclick = () => dialog.close();
document.querySelector('#viewModel').onclick = async () => {
  dialog.showModal();
  if (viewer) return viewer.fit();
  status.textContent = 'Loading collection…';
  reset.disabled = true;
  try {
    loading ??= createViewer();
    viewer = await loading;
    status.textContent = '';
    reset.disabled = false;
    if (dialog.open) viewer.fit();
  } catch (error) {
    loading = undefined;
    console.error(error);
    status.textContent = '3D preview unavailable. Go back and try again.';
  }
};

async function createViewer() {
  const T = await import('./vendor.js');
  const loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder);
  const {scene} = await loader.loadAsync(new URL('../models/mmj.glb', import.meta.url).href);
  const model = scene.children[0];
  addBoots(T, model);
  // Mask the rear print in mesh coordinates, independent of camera rotation.
  // Match the surrounding black cotton before lighting and shadows are applied.
  model.material.onBeforeCompile = shader => {
    const varying = 'varying vec3 shirtPosition;\n';
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nshirtPosition = position;'
    );
    shader.fragmentShader = varying + shader.fragmentShader.replace(
      '#include <map_fragment>', `#include <map_fragment>
      vec3 pBack = shirtPosition;
      // Hide the scanned footwear while retaining the uneven trouser hems.
      if (pBack.y < -0.876 || (pBack.y < -0.837 && diffuseColor.r > 0.024)) discard;
      float cloth = (1.0 - smoothstep(-0.09, -0.055, pBack.z))
                  * (1.0 - smoothstep(0.202, 0.214, abs(pBack.x)))
                  * (1.0 - smoothstep(0.08, 0.105, abs(pBack.y - 0.414)));
      cloth *= 1.0 - smoothstep(0.055, 0.14, diffuseColor.r - diffuseColor.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0040, 0.0044, 0.0044), cloth);`
    );
  };
  const bounds = new T.Box3().setFromObject(model, true);
  model.position.sub(bounds.getCenter(new T.Vector3()));
  const size = bounds.getSize(new T.Vector3());
  const camera = new T.PerspectiveCamera(32, 1, 0.01, 100);
  const renderer = new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const canvas = renderer.domElement;
  stage.append(canvas);
  const key = new T.DirectionalLight(0xffffff, 1.65);
  key.position.set(3, 5, 4);
  scene.add(new T.HemisphereLight(0xffffff, 0xeeeeff, 2), key);

  const controls = new T.OrbitControls(camera, canvas);
  controls.enablePan = false;
  const spin = document.querySelector('#spinModel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches;
  let frame, previous, timer, posing = false;
  controls.autoRotateSpeed = 2.5; // One revolution every 24 seconds.
  function tick(now) {
    if (!dialog.open || document.hidden || !playing) return;
    controls.update(Math.min((now - previous) / 1000, 0.05));
    previous = now;
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    controls.autoRotate = false;
  }
  function resume(delay = 0) {
    stop();
    if (posing || !playing || !dialog.open || document.hidden) return;
    timer = setTimeout(() => {
      previous = performance.now();
      controls.autoRotate = true;
      frame = requestAnimationFrame(tick);
    }, delay);
  }
  function setPlaying(value) {
    playing = value;
    spin.textContent = playing ? 'Pause spin' : 'Play spin';
    resume();
  }
  spin.disabled = false;
  spin.onclick = () => setPlaying(!playing);
  setPlaying(playing);
  reduced.onchange = () => setPlaying(!reduced.matches);
  controls.addEventListener('start', stop);
  controls.addEventListener('end', () => resume(2200));
  dialog.addEventListener('close', stop);
  document.addEventListener('visibilitychange', () => resume());
  function draw() {
    if (dialog.open) renderer.render(scene, camera);
  }
  function fit() {
    const {clientWidth:w, clientHeight:h} = stage;
    if (!w || !h) return;
    resume(1200);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const distance = Math.max(size.y, Math.hypot(size.x,size.z) / camera.aspect)
      * 0.56 / Math.tan(camera.fov * Math.PI / 360);
    controls.minDistance = 0.6;
    controls.maxDistance = distance * 2;
    camera.position.set(0, 0, distance).applyQuaternion(model.quaternion);
    controls.target.set(0, 0, 0);
    controls.update();
    draw();
  }
  const gesture = document.querySelector('#gesture');
  let pose, animation;
  function finish() {
    if (!posing) return;
    cancelAnimationFrame(animation);
    pose(-1);
    posing = false;
    gesture.textContent = 'Gesture';
    controls.enabled = true;
    dialog.querySelectorAll("footer button").forEach(button => button.disabled = false);
    fit();
  }
  dialog.addEventListener('close', finish);
  gesture.disabled = false;
  gesture.onclick = async () => {
    if (posing) return finish();
    gesture.disabled = true;
    try {
      pose ??= await (await import('./gesture.js')).makeGesture(T, model);
    } catch (error) {
      console.error(error);
      status.textContent = 'Gesture unavailable';
      return;
    } finally {
      gesture.disabled = false;
    }
    if (!dialog.open) return;
    fit();
    stop();
    posing = true;
    gesture.textContent = 'Stop';
    controls.enabled = false;
    const buttons = dialog.querySelectorAll("footer button:not(#gesture):not(#closeModel)");
    buttons.forEach(button => button.disabled = true);
    const start = performance.now();
    const origin = camera.position.clone();
    const close = new T.Vector3(.08,.46,Math.max(1.95,1.08 / camera.aspect)).applyQuaternion(model.quaternion);
    function animate(now) {
      const t = (now-start)/1000;
      if (t >= 5) return finish();
      const f = Math.min(1,Math.max(0,Math.min(t,5-t)/1.1));
      const blend = f*f*(3-2*f);
      pose(t);
      camera.position.copy(origin).lerp(close,blend);
      camera.lookAt(new T.Vector3(.07,.46,0).applyQuaternion(model.quaternion).multiplyScalar(blend));
      draw();
      animation = requestAnimationFrame(animate);
    }
    animation = requestAnimationFrame(animate);
  };
  controls.addEventListener('change', draw);
  new ResizeObserver(fit).observe(stage);
  for (const [id, factor] of [['zoomIn', 0.8], ['zoomOut', 1.25]]) {
    const button = document.getElementById(id);
    button.disabled = false;
    button.onclick = () => {
      resume(2200);
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
      controls.update();
    };
  }
  reset.onclick = fit;
  canvas.ondblclick = fit;
  let tap;
  canvas.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    if (tap && e.timeStamp - tap.timeStamp < 300 &&
        Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY) < 24) {
      fit();
      tap = null;
    } else tap = e;
  });
  return {fit};
}
