// Cap-toe lace-up boots. Sections run from heel to toe, in millimetres.
// Each station gives depth, half-width, welt height and top of the last.
const last = [
  [-146,1,29,100],[-143,17,29,133],[-136,32,29,152],
  [-121,43,29,161],[-93,47,29,166],[-63,45,28,165],
  [-43,44,26,159],[-23,45,23,139],[-9,47,20,110],
  [5,49,17,94],[22,52,15,82],[40,55,14,72],
  [60,57,14,65],[79,57,15,61],[98,55,16,59],
  [120,52,18,58],[139,47,20,56],[152,40,22,53],
  [162,30,24,49],[169,17,26,44],[172,1,27,37]
];

export function addBoots(T,model) {
  const material = (color,roughness) =>
    new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide});
  const leather = material(0x201e20,.38);
  const polish = material(0x1c1b1e,.29);
  const welt = material(0x352921,.55);
  const rubber = material(0x101012,.75);
  const thread = material(0x53463b,.72);
  const lace = material(0x121113,.65);
  const boot = new T.Group();
  function mesh(geometry,mat) {
    const obj = new T.Mesh(geometry,mat);
    boot.add(obj);
    return obj;
  }
  function loft(stations,section,mat) {
    const vertices=[],faces=[];
    const count=section(...stations[0]).length;
    stations.forEach((station,i)=>{
      section(...station).forEach(([x,y],k)=>{
        vertices.push(x,y,station[0]);
        const a=i*count+k,b=i*count+(k+1)%count;
        if(i) faces.push(a-count,b-count,a,b-count,b,a);
      });
    });
    const end=(stations.length-1)*count;
    for(let k=1;k<count-1;k++) faces.push(0,k+1,k,end,end+k,end+k+1);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    mesh(geo,mat);
  }
  function upper(z,w,y,h) {
    const ring=[[-w*.94,y],[w*.94,y]];
    for(let i=0;i<=32;i++) {
      const t=i*Math.PI/32;
      ring.push([w*Math.cos(t),y+(h-y)*(.11+.89*Math.pow(Math.sin(t),.86))]);
    }
    return ring;
  }
  function band(w,base,top) {
    return [[-w*.96,base],[w*.96,base],[w,base+1],[w,top-1],
      [w*.97,top],[-w*.97,top],[-w,top-1],[-w,base+1]];
  }
  loft(last.slice(0,14),upper,leather);
  loft(last.slice(13),upper,polish);
  loft(last,(_,w,y)=>band(w+4,y-14,y-3),rubber);
  loft(last,(_,w,y)=>band(w+5,y-4,y+1),welt);
  loft(last.slice(0,6),(_,w,y)=>band(w+2,0,y-13),rubber);
  loft(last.slice(0,6),(_,w,y)=>band(w+2.5,6,9),welt);
  function cord(a,b,r,mat) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const delta=end.clone().sub(start);
    const obj=mesh(new T.CapsuleGeometry(r,delta.length(),4,8),mat);
    obj.position.copy(start).lerp(end,.5);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  }
  // Twin rows of recessed stitching follow the curvature of the toe.
  for(const z of [74,79]) {
    const path=upper(z,57,15,z===74?62.2:61.2).slice(2);
    path.slice(1).forEach(([x,y],i)=>{
      const [u,v]=path[i];
      cord([u,v,z],[x*.69+u*.31,y*.69+v*.31,z],.59,thread);
    });
  }
  for(const [z,h] of [[5,94],[14,88],[23,82],[32,77],[41,72]]) {
    cord([-17,h-2,z],[0,h+1.6,z],1.6,lace);
    cord([0,h+1.6,z],[17,h-2,z],1.6,lace);
    for(const s of [-1,1]) cord([17*s,h-4,z],[17*s,h-1,z],2.65,welt);
  }
  for(const side of [-1,1]) {
    const foot=boot.clone();
    foot.scale.setScalar(.001);
    foot.position.set(side*.121,-.952,-.009);
    foot.rotation.y=side*.216;
    model.add(foot);
  }
}
