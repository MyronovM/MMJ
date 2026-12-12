// The mask uses triangle order from models/mmj.glb. Keep these assets paired.
export async function makeGesture(T, model) {
  const geo = model.geometry;
  const full = geo.index;
  const response = await fetch(new URL('../models/arm-mask.bin', import.meta.url));
  const mask = new Uint8Array(await response.arrayBuffer());
  if (!response.ok || mask.length * 8 !== full.count / 3) throw Error('Arm mask mismatch');
  const cropped = full.array.filter((_, n) => {
    const face = Math.floor(n / 3);
    return !(mask[face >> 3] & (1 << (face & 7)));
  });
  const partial = new full.constructor(cropped, 1);
  const skin = new T.MeshStandardMaterial({color:0xe8a9a0, roughness:0.83, side:T.DoubleSide});
  const black = new T.MeshStandardMaterial({color:0x171516, roughness:1});
  const nail = new T.MeshStandardMaterial({color:0xf0bdb4, roughness:0.62});
  const ball = new T.SphereGeometry(1,24,16);
  function group(parent,x,y,z) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  }
  function oval(parent,x,y,z,w,h,d,mat=skin) {
    const o = new T.Mesh(ball,mat);
    parent.add(o);
    o.position.set(x,y,z);
    o.scale.set(w,h,d);
    return o;
  }
  const root = group(model,0,0,0);
  root.scale.setScalar(.001);
  root.visible = false;
  // Dark backing where the scan fused the inside of the arm to the shirt.
  oval(root,145,128,-23,48,204,103,black);
  const elbow = group(root,214,309,-46);
  oval(elbow,0,0,0,45,54,49);
  // Cross sections in millimetres from elbow to wrist.
  const rings = [[0,44,48],[38,48,52],[76,46,49],[125,40,44],
    [180,33,38],[240,27,34],[288,25,33],[312,26,34]];
  const points=[],indices=[];
  rings.forEach(([h,w,d],i)=>{
    for(let k=0;k<32;k++){
      const angle=k*Math.PI/16, n=i*32+k, next=i*32+(k+1)%32;
      points.push(h*.065+w*Math.cos(angle),-h,d*Math.sin(angle));
      if(i) indices.push(n-32,next-32,n,n,next-32,next);
    }
  });
  const shaft=new T.BufferGeometry();
  shaft.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shaft.setIndex(indices);
  shaft.computeVertexNormals();
  elbow.add(new T.Mesh(shaft,skin));
  const wrist=group(elbow,20,-304,0);
  oval(wrist,0,0,0,27,30,27);
  oval(wrist,0,-49,0,45,54,22);
  oval(wrist,23,-49,10,26,41,20);
  const fingers=[];
  for(let [x,length,r] of [[-34,64,10],[-12,81,11],[11,99,11.6],[34,78,11]]){
    oval(wrist,x*.94,-80,-2,r*1.17,29,17);
    const joints=[];
    let parent=wrist;
    for(const ratio of [.46,.31,.23]){
      const len=length*ratio;
      const joint=group(parent,joints.length?0:x,joints.length?0:-101,0);
      const bone=new T.Mesh(new T.CapsuleGeometry(r,len,8,16),skin);
      bone.position.y=-len/2;
      joint.add(bone);
      parent=group(joint,0,-len,0);
      joints.push(joint);
      if(joints.length===3) oval(parent,0,3,-r*.93,r*.65,8,1.5,nail);
      r*=.92;
    }
    fingers.push(joints);
  }
  const thumb=group(wrist,35,-52,11);
  oval(thumb,0,-20,0,14,32,14);
  const tip=group(thumb,0,-39,0);
  oval(tip,0,-14,0,12,25,12);
  const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
  return function pose(t) {
    if(t>=5 || t<0){
      root.visible=false;
      geo.setIndex(full);
      return;
    }
    root.visible=true;
    geo.setIndex(partial);
    const phase=Math.min(t,5-t);
    const lift=ease(phase/1.05);
    elbow.rotation.x=-.29-2.15*lift;
    elbow.rotation.z=.08*lift;
    wrist.rotation.x=-.68*lift;
    wrist.rotation.y=1.38*(1-lift);
    fingers.forEach((joints,i)=>{
      const curl=i===2 ? 1-ease((phase-.78)/.38) : .55+.45*ease(phase/.7);
      joints[0].rotation.x=-1.42*curl;
      joints[1].rotation.x=-1.65*curl;
      joints[2].rotation.x=-.93*curl;
    });
    thumb.rotation.z=.35-.82*lift;
    thumb.rotation.x=-.86;
    tip.rotation.z=-.74;
  };
}
