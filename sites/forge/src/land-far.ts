import * as T from "three";
import { bandIndices } from "./triangle-bands.js";

// The simplifier's error includes attributes. It cannot certify the silhouette.
// Thin an existing cut only on the side the rasterizer rejects, without moving
// a vertex. Preserve the order of every survivor, including grazing triangles.
const radius = 4, near = 40;
// Up to 6,000 triangles of cold work per frame, even for dense packets.
// Charge the unfinished index to the same cache as the finished cut.
const slice = 18000, maxPacket = 5 * slice;
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), face=new T.Vector3();
function filter(g:T.BufferGeometry, eye:T.Vector3, start:number, end:number,
  out:Uint16Array, to:number, ends?:Uint16Array) {
  const p=g.attributes.position, src=g.index!.array;
  for(let i=start;i<end;i+=3){
    if(ends && i%bandIndices===0)ends[i/bandIndices]=to;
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
  return to;
}
function finish(g:T.BufferGeometry,out:Uint16Array,to:number,ends?:Uint16Array){
  if(out.length-to < Math.max(96,out.length*.08))return;
  const cut=new T.BufferGeometry();
  if(ends){
    ends[ends.length-1]=to;
    cut.userData.bandOffsets=ends;
  }
  cut.attributes=g.attributes;
  cut.boundingBox=g.boundingBox;
  cut.boundingSphere=g.boundingSphere;
  cut.setIndex(new T.BufferAttribute(out.slice(0,to),1));
  cut.setDrawRange(0,to);
  return cut;
}

type Entry = { packet:boolean; source:T.BufferGeometry; at:T.Vector3; start:number; count:number;
  version:number; draft?:Uint16Array; cursor:number; kept:number; cut?:T.BufferGeometry };
export class FarLand {
  enabled=true;
  private cache=new Map<T.Mesh,Entry>();
  private shown:T.Mesh[]=[];
  private left=new T.Vector3();
  private right=new T.Vector3();
  private inverse=new T.Matrix4();
  private tiles:T.Mesh[]=[];
  bytes=0;

  forget(m:T.Mesh){
    const e=this.cache.get(m), before=this.bytes;
    if(e)this.drop(m,e);
    return before-this.bytes;
  }
  private drop(m:T.Mesh,e:Entry){
    if(e.draft)this.bytes-=e.draft.byteLength;
    if(e.cut){
      this.bytes-=e.cut.index!.array.byteLength+(e.cut.userData.bandOffsets?.byteLength??0);
      e.cut.attributes={}; // Only the index belongs to us. The source retains its GPU buffers.
      e.cut.dispose();
    }
    this.cache.delete(m);
  }
  // Called before begin, while every tile still has its source geometry.
  fit(limit:number){
    const before=this.bytes;
    if(before>limit)for(const [m,e] of this.cache){
      if(e.cut||e.draft)this.drop(m,e);
      if(this.bytes<=limit)break;
    }
    return before-this.bytes;
  }
  rebuild(chunks:ReadonlyMap<string,T.Mesh>,adaptive:boolean){
    this.tiles.length=0;
    if(adaptive)for(const m of chunks.values()){
      const {start,count}=m.geometry.drawRange;
      if((start || count===m.geometry.userData.fullCount) && count>=600 && count<=slice && m.geometry.boundingBox)this.tiles.push(m);
    }
    const keep=new Set(this.tiles);
    for(const [m,e] of this.cache)if(!e.packet && (!keep.has(m)||m.geometry!==e.source||
      m.geometry.drawRange.start!==e.start||m.geometry.drawRange.count!==e.count))this.drop(m,e);
  }
  begin(group:T.Group, view:T.Frustum|T.FrustumArray, camera:T.ArrayCamera, budget:number, upload:number, packets:readonly T.Mesh[]){
    if(camera.cameras.length!==2||!camera.cameras.every(c=>c.isPerspectiveCamera))return;
    this.inverse.copy(group.matrixWorld).invert();
    const l=this.left.setFromMatrixPosition(camera.cameras[0].matrixWorld).applyMatrix4(this.inverse);
    const r=this.right.setFromMatrixPosition(camera.cameras[1].matrixWorld).applyMatrix4(this.inverse);
    if(l.distanceToSquared(r)>1)return;
    // A turn can strand the whole allowance behind the viewer.
    if(budget<maxPacket*2)for(const m of this.cache.keys()){
      if(!m.visible || !m.intersectsFrustum(view) || l.distanceToSquared(this.cache.get(m)!.at)>radius*radius){
        budget+=this.forget(m);
      }
    }
    let work=0;
    // A packet can span the foreground and several distant slopes. The
    // determinant test applies to each face regardless of the packet bounds.
    // Never publish a partially scanned prefix, even if a turn changes its
    // members while the draft is being built.
    for(let i=0;i<this.tiles.length+packets.length;i++){
      const packet=i>=this.tiles.length;
      const m=packet ? packets[i-this.tiles.length] : this.tiles[i];
      const g=m.geometry, {start,count}=g.drawRange, mat=m.material;
      const large=packet && count>slice;
      if(packet ? start || count<600 || count>maxPacket || (!large && count!==g.index!.count) :
          (!start && count!==g.userData.fullCount) || !!g.index!.version)continue;
      if(!m.visible||!m.matrixWorld.equals(group.matrixWorld)||Array.isArray(mat)||mat.side!==T.FrontSide||
        !(mat instanceof T.MeshLambertMaterial)||mat.wireframe||mat.displacementMap||g.userData.exactPaint||
        !g.boundingBox||g.attributes.position.count>65535||
        (g.attributes.position as T.BufferAttribute).version||!m.intersectsFrustum(view))continue;
      // A complete packet always replays the same remap. For a partial
      // mask, a rewrite bumps version and a tail trim changes count.
      const partial=packet && count!==g.index!.count;
      // Wait for a rewritten partial packet to reach the GPU before starting
      // work. A changing mask then consumes no draft allocations on a turn.
      if(partial && g.index!.updateRanges.length)continue;
      const version=partial ? g.index!.version : -1;
      let e=this.cache.get(m);
      if(e&&(e.source!==g||e.start!==start||e.count!==count||e.version!==version||
          l.distanceToSquared(e.at)>radius*radius||r.distanceToSquared(e.at)>radius*radius)){
        budget+=this.forget(m);e=undefined;
      }
      if(!e){
        if(work>=slice || count*2>budget || (!packet && g.boundingBox.distanceToPoint(l)<near+radius))continue;
        if(!large && (work+count>slice || count*2>upload))continue;
        e={packet,source:g,at:l.clone(),start,count,version,cursor:0,kept:0,draft:new Uint16Array(count)};
        this.cache.set(m,e);
        this.bytes+=count*2;budget-=count*2;
      }
      if(e.draft && work<slice){
        const stop=large ? Math.min(count,e.cursor+slice-work) : count;
        if(stop===count && count*2>upload)continue;
        // Translate the worker's per-eye band offsets for a rough source tile.
        const ends=!packet && start===0 ? new Uint16Array(Math.ceil(count/bandIndices)+1) : undefined;
        e.kept=filter(g,e.at,start+e.cursor,start+stop,e.draft,e.kept,ends);
        work+=stop-e.cursor;
        e.cursor=stop;
        if(stop<count)continue;
        e.cut=finish(g,e.draft,e.kept,ends);
        e.draft=undefined;
        const bytes=e.cut ? e.cut.index!.array.byteLength+(ends?.byteLength??0) : 0;
        this.bytes+=bytes-count*2;budget+=count*2-bytes;upload-=bytes;
      }
      if(e.cut && this.enabled){m.geometry=e.cut;this.shown.push(m);}
    }
  }
  end(){
    for(const m of this.shown)m.geometry=this.cache.get(m)!.source;
    this.shown.length=0;
  }
}
