import * as T from "three";

// The simplifier's error includes attributes. It cannot certify the silhouette.
// Thin an existing cut only on the side the rasterizer rejects, without moving
// a vertex. Preserve the order of every survivor, including grazing triangles.
const radius = 4, near = 40;
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), face=new T.Vector3();
function thin(g:T.BufferGeometry, eye:T.Vector3) {
  const {start,count}=g.drawRange, p=g.attributes.position, src=g.index!.array;
  const out=new Uint16Array(count);
  let to=0;
  for(let i=start;i<start+count;i+=3){
    const x=src[i],y=src[i+1],z=src[i+2];
    a.fromBufferAttribute(p,x).sub(eye);
    b.fromBufferAttribute(p,y).sub(eye);
    c.fromBufferAttribute(p,z).sub(eye);
    const far2=Math.max(a.lengthSq(),b.lengthSq(),c.lengthSq());
    const bc=b.distanceToSquared(c);
    face.crossVectors(b.sub(a),c.sub(a));
    // N.(A-eye) stays positive within the four-meter sphere if it exceeds r|N|.
    // Keep a further grazing margin. Divide the remaining determinant by
    // max edge * max range squared to bound the sine of projected altitude
    // from below (each eye-to-edge cross product is at most edge * range).
    const margin=face.dot(a)-radius*face.length();
    if(margin>0){
      const d=Math.sqrt(far2)+radius;
      if(margin > .000125*d*d*Math.sqrt(Math.max(bc,b.lengthSq(),c.lengthSq())))continue;
    }
    out[to++]=x;out[to++]=y;out[to++]=z;
  }
  if(count-to < Math.max(96,count*.08))return;
  const cut=new T.BufferGeometry();
  cut.attributes=g.attributes;
  cut.boundingBox=g.boundingBox;
  cut.boundingSphere=g.boundingSphere;
  cut.setIndex(new T.BufferAttribute(out.slice(0,to),1));
  cut.setDrawRange(0,to);
  return cut;
}

type Entry = { source:T.BufferGeometry; at:T.Vector3; start:number; count:number; cut?:T.BufferGeometry };
export class FarLand {
  enabled=true;
  private cache=new Map<T.Mesh,Entry>();
  private shown:T.Mesh[]=[];
  private left=new T.Vector3();
  private right=new T.Vector3();
  private inverse=new T.Matrix4();
  private tiles:T.Mesh[]=[];
  bytes=0;

  private drop(m:T.Mesh,e:Entry){
    if(e.cut){
      this.bytes-=e.cut.index!.array.byteLength;
      e.cut.attributes={}; // Only the index belongs to us. The source retains its GPU buffers.
      e.cut.dispose();
    }
    this.cache.delete(m);
  }
  // Called before begin, while every tile still has its source geometry.
  fit(limit:number){
    const before=this.bytes;
    if(before>limit)for(const [m,e] of this.cache){
      if(e.cut)this.drop(m,e);
      if(this.bytes<=limit)break;
    }
    return before-this.bytes;
  }
  rebuild(chunks:ReadonlyMap<string,T.Mesh>,adaptive:boolean){
    this.tiles.length=0;
    if(adaptive)for(const m of chunks.values()){
      const {start,count}=m.geometry.drawRange;
      if(start && count>=600 && count<=18000 && m.geometry.boundingBox)this.tiles.push(m);
    }
    const keep=new Set(this.tiles);
    for(const [m,e] of this.cache)if(!keep.has(m)||m.geometry!==e.source||
      m.geometry.drawRange.start!==e.start||m.geometry.drawRange.count!==e.count)this.drop(m,e);
  }
  begin(group:T.Group, view:T.Frustum|T.FrustumArray, camera:T.ArrayCamera, budget:number, upload:number){
    if(camera.cameras.length!==2||!camera.cameras.every(c=>c.isPerspectiveCamera))return;
    this.inverse.copy(group.matrixWorld).invert();
    const l=this.left.setFromMatrixPosition(camera.cameras[0].matrixWorld).applyMatrix4(this.inverse);
    const r=this.right.setFromMatrixPosition(camera.cameras[1].matrixWorld).applyMatrix4(this.inverse);
    if(l.distanceToSquared(r)>1)return;
    // A turn can strand the whole allowance behind the viewer.
    if(budget<36000)for(const [m,e] of this.cache){
      if(!m.visible || !m.intersectsFrustum(view) || l.distanceToSquared(e.at)>radius*radius){
        budget+=e.cut?.index!.array.byteLength??0;
        this.drop(m,e);
      }
    }
    let work=0;
    for(const m of this.tiles){
      const g=m.geometry, {start,count}=g.drawRange, mat=m.material;
      if(!m.visible||!m.matrixWorld.equals(group.matrixWorld)||Array.isArray(mat)||mat.side!==T.FrontSide||
        !(mat instanceof T.MeshLambertMaterial)||mat.wireframe||mat.displacementMap||g.userData.exactPaint||
        !start||!g.boundingBox||g.attributes.position.count>65535||g.index!.version||
        (g.attributes.position as T.BufferAttribute).version||!m.intersectsFrustum(view))continue;
      let e=this.cache.get(m);
      if(e&&(e.source!==g||e.start!==start||e.count!==count||
          l.distanceToSquared(e.at)>radius*radius||r.distanceToSquared(e.at)>radius*radius)){
        this.drop(m,e);e=undefined;
      }
      if(!e){
        if(work>=18000||count*2>upload||count*2>budget||g.boundingBox.distanceToPoint(l)<near+radius)continue;
        work+=count;
        const cut=thin(g,l);
        e={source:g,at:l.clone(),start,count,cut};
        this.cache.set(m,e);
        if(cut){
          const bytes=cut.index!.array.byteLength;
          this.bytes+=bytes;budget-=bytes;upload-=bytes;
        }
      }
      if(e.cut && this.enabled){m.geometry=e.cut;this.shown.push(m);}
    }
  }
  end(){
    for(const m of this.shown)m.geometry=this.cache.get(m)!.source;
    this.shown.length=0;
  }
}
