import * as T from "three";

// Render vertices on either side of a hard edge can have different normals,
// tangents or UVs. Keep the coincident positions together, but rotate each
// corner's authored shading frame by the bend of its own incident faces.
export function movePoint(g:T.BufferGeometry, ids:Uint32Array, axis:"x"|"y"|"z", mm:number) {
  const pos=g.getAttribute("position");
  const before=new T.Vector3().fromBufferAttribute(pos,ids[0]), after=before.clone();
  after[axis]=Math.fround(after[axis]+mm*.001);
  if (!after.toArray().every(Number.isFinite) || Math.abs(after[axis])>10000) throw Error("Choose a smaller move.");
  const selected=new Set(ids);
  const at=(i:number)=>g.index?g.index.getX(i):i;
  const read=(i:number)=>new T.Vector3().fromBufferAttribute(pos,i);
  const normal=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>b.clone().sub(a).cross(c.clone().sub(a));
  const incident=new Map<number,{old:T.Vector3;next:T.Vector3}>();
  for(let i=0;i<(g.index?.count??pos.count);i+=3){
    const a=at(i),b=at(i+1),c=at(i+2);
    if (!selected.has(a)&&!selected.has(b)&&!selected.has(c)) continue;
    const x=read(a),y=read(b),z=read(c);
    const old=normal(x,y,z), next=normal(selected.has(a)?after:x,selected.has(b)?after:y,selected.has(c)?after:z);
    if (next.lengthSq()<1e-20 || old.dot(next)<=0) throw Error("That would flatten or turn a face over. Try a smaller move.");
    for(const j of [a,b,c]){
      const incidentFace=incident.get(j)??{old:new T.Vector3(),next:new T.Vector3()};
      incidentFace.old.add(old);
      incidentFace.next.add(next);
      incident.set(j,incidentFace);
    }
  }
  const slots=Uint32Array.from(incident.keys());
  const turns=[...incident.values()].map(({old,next})=>old.lengthSq() && next.lengthSq()
    ? new T.Quaternion().setFromUnitVectors(old.normalize(),next.normalize()) : new T.Quaternion());
  const frames=["normal","tangent"].flatMap(key=>{
    const attr=g.getAttribute(key);
    if(!attr)return [];
    const old=new Float32Array(slots.length*3), next=new Float32Array(old.length);
    const vector=new T.Vector3();
    slots.forEach((id,i)=>{
      vector.fromBufferAttribute(attr,id).toArray(old,i*3);
      vector.applyQuaternion(turns[i]).toArray(next,i*3);
    });
    return [{attr,old,next}];
  });
  function apply(redo:boolean){
    const p=redo?after:before;
    ids.forEach(id=>pos.setXYZ(id,p.x,p.y,p.z));
    pos.needsUpdate=true;
    for(const {attr,old,next} of frames){
      const v=redo?next:old;
      slots.forEach((id,i)=>attr.setXYZ(id,v[3*i],v[3*i+1],v[3*i+2]));
      attr.needsUpdate=true;
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return {apply,bytes:ids.byteLength+slots.byteLength+24*frames.length*slots.length};
}
