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
  function draw() {
    if (dialog.open) renderer.render(scene, camera);
  }
  function fit() {
    const {clientWidth:w, clientHeight:h} = stage;
    if (!w || !h) return;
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
  controls.addEventListener('change', draw);
  new ResizeObserver(fit).observe(stage);
  for (const [id, factor] of [['zoomIn', 0.8], ['zoomOut', 1.25]]) {
    const button = document.getElementById(id);
    button.disabled = false;
    button.onclick = () => {
      camera.position.multiplyScalar(factor);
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
