// Called inside Three's shadow pass, when the main-eye culls have been
// undone and the kit has applied the lamp's own casting and depth rules.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import { Rooms, regions } from "./room-view.js";
import { shadeOf, wholeShadow } from "./shadow-edge.js";

export type LampRooms = Pick<Blockout,"solidRoomWalls"|"groundCutaway"|"roomGeometry"|"state"|"structureRevision">;
type Static = T.InstancedMesh<T.BufferGeometry,T.Material>;
const box = new T.Box3(), sphere = new T.Sphere(), at = new T.Vector3();
const plain = (m:T.Material) => {
  const surface=m as T.MeshStandardMaterial;
  return m.visible && !m.transparent && !m.alphaTest && !m.alphaToCoverage && !m.alphaHash &&
    !surface.displacementMap && !surface.wireframe && !m.clipShadows;
};
const version = (attr:T.BufferAttribute|T.InterleavedBufferAttribute) =>
  "data" in attr ? attr.data.version : attr.version;
const object = T.Object3D.prototype;
function stable(m:T.Mesh) {
  return !m.customDepthMaterial && !(m as T.SkinnedMesh).isSkinnedMesh && !(m as T.BatchedMesh).isBatchedMesh &&
    !m.morphTargetInfluences && !(m as T.InstancedMesh).morphTexture &&
    (m.onBeforeShadow===object.onBeforeShadow || m.onBeforeShadow===wholeShadow) &&
    m.onAfterShadow===object.onAfterShadow && !Array.isArray(m.material) && plain(m.material);
}
function bounds(m:T.Mesh) {
  const batch=m as T.InstancedMesh;
  if(batch.isInstancedMesh) {
    if(!batch.boundingSphere)batch.computeBoundingSphere();
    sphere.copy(batch.boundingSphere!);
  } else {
    if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
    sphere.copy(m.geometry.boundingSphere!);
  }
  return sphere.applyMatrix4(m.matrixWorld);
}

const timing=()=>({frames:0,checks:0,cacheMs:0,builds:0,buildMs:0,hits:0,reused:0,reuseMs:0,submits:0,submitMs:0,maxSubmitMs:0});

/** Strict equality, with no hash collisions or allowance for pose drift.
 * Unknown deformation, alpha silhouettes and moving skeletons force a draw. */
export class TorchDepth {
  readonly stats={draws:0,reused:0,clipped:0,merged:0,
    firstShot:timing(),repeatShots:timing(),decay:timing(),beam:timing()};
  private sample=this.stats.beam;
  private lastShot?:object;
  /** Classify the first lit presentation of each shot separately from
   * subsequent presentations during the same 95 ms decay. */
  frame(shot?:object){
    this.sample=!shot ? this.stats.beam : this.lastShot===shot ? this.stats.decay :
      this.stats.firstShot.frames ? this.stats.repeatShots : this.stats.firstShot;
    this.sample.frames++;
    this.lastShot=shot;
  }
  /** Called by the X10 adapter around the tile's renderObject only.
   * CPU submission time excludes cache work, the sun and other lights.
   * Zero submits means no measurement, never a zero-time GPU pass. */
  readonly submitted=(ms:number)=>{
    const s=this.sample;
    s.submits++;s.submitMs+=ms;s.maxSubmitMs=Math.max(s.maxSubmitMs,ms);
  };
  cacheTime(ms:number){this.sample.cacheMs+=ms;}
  private previous:unknown[]=[];
  private next:unknown[]=[];
  private target?:T.WebGLRenderTarget;
  private readonly attributes=new WeakMap<object,number>();
  private sequence=0;
  private attribute(attr?:T.BufferAttribute|T.InterleavedBufferAttribute|null) {
    if(!attr)return "-";
    let id=this.attributes.get(attr);
    if(!id)this.attributes.set(attr,id=++this.sequence);
    return id+"."+version(attr);
  }
  private readonly invalidate=()=>{this.previous.length=0;};
  private rooms?:Rooms;
  private revision=-1;
  private readonly hidden=new Map<T.Mesh,T.Mesh["intersectsFrustum"]>();
  private readonly batches=new Map<string,T.InstancedMesh>();
  private readonly active=new Set<string>();
  constructor(private readonly scene:T.Scene, private readonly world:T.Object3D, private readonly blockout?:LampRooms) {}
  reset(){this.invalidate();this.next.length=0;}
  private openings(eye:T.Camera) {
    const b=this.blockout;
    if(!b?.solidRoomWalls || b.groundCutaway || !this.world.matrixWorld.determinant())return;
    const walls=b.roomGeometry;
    if(this.revision!==b.structureRevision || this.rooms?.walls.parts!==walls.parts || this.rooms.walls.plans!==walls.plans){
      this.revision=b.structureRevision;
      this.rooms=new Rooms(walls,b.state.blocks);
    }
    const rooms=this.rooms, into=this.world.matrixWorld.clone().invert();
    rooms.may=1;
    const p=new T.Vector3().setFromMatrixPosition(eye.matrixWorld).applyMatrix4(into);
    const cell=rooms.at(p);
    if(!cell)return;
    into.premultiply(walls.plans[cell.block]!.inverse);
    p.setFromMatrixPosition(eye.matrixWorld).applyMatrix4(into);
    // If a near corner escapes the shell, a wall might itself be clipped.
    const near=cell.box.clone().expandByScalar(-.015);
    for(const x of [-1,1])for(const y of [-1,1])
      if(!near.containsPoint(at.set(x,y,-1).unproject(eye).applyMatrix4(into)))return;
    // One opening suffices. A sliding door is always an opening. Keep
    // everything in its padded cone, even past an unexamined next room.
    rooms.may=0;
    const exits=regions(rooms,cell,p,()=>true);
    return (s:T.Sphere)=>{
      s.getBoundingBox(box).applyMatrix4(into).expandByScalar(.05);
      if(cell.box.intersectsBox(box))return true;
      return exits.some(r=>r.planes.every(n=>n.x*(n.x<0?box.min.x:box.max.x)+
        n.y*(n.y<0?box.min.y:box.max.y)+n.z*(n.z<0?box.min.z:box.max.z)+n.w>=0));
    };
  }
  // The small tile is for a distant beam only. Include every leaf
  // and live body that the kit could lend, even if it casts no sun shadow.
  distant(eye:T.Camera,cone:T.Frustum,threshold:number,layers:number){
    at.setFromMatrixPosition(eye.matrixWorld);
    let far=true;
    this.scene.traverseVisible(o=>{
      if(!far || !o.castShadow || !(o.layers.mask&layers) || !(o instanceof T.Mesh))return;
      if(o.frustumCulled && !o.intersectsFrustum(cone))return;

      if(!stable(o) || !(bounds(o).distanceToPoint(at)>threshold))far=false;
    });
    return far;
  }
  // Do not alter visibility, colour draws or the sun's view. Only reject
  // this exact frustum, and only until the end of this picture.
  private omit(m:T.Mesh,cone:T.Frustum){
    const test=m.intersectsFrustum;
    this.hidden.set(m,test);
    m.intersectsFrustum=function(view){return view!==cone && test.call(this,view);};
  }
  inspect(eye:T.Camera,cone:T.Frustum,layers:number,map:T.WebGLRenderTarget,shot:object,
      sun:boolean,refresh:boolean,merge:boolean) {
    const began=performance.now();
    this.sample.checks++;
    if(this.target!==map){
      this.target?.removeEventListener("dispose",this.invalidate);
      this.target=map;
      map.addEventListener("dispose",this.invalidate);
      this.invalidate();
    }
    const seen=this.openings(eye), groups=new Map<string,Static[]>(), state=this.next;
    state.length=0;
    state.push(shot,sun,layers,map.depthTexture,map.depthTexture?.version,map.width,map.height,
      ...eye.projectionMatrix.elements,...eye.matrixWorld.elements);
    let cache=!!map.depthTexture;
    this.scene.traverseVisible(o=>{
      if(!o.castShadow || !(o.layers.mask&layers))return;
      if(!(o instanceof T.Mesh)){if(o instanceof T.Line||o instanceof T.Points)cache=false;return;}
      if(o.frustumCulled && !o.intersectsFrustum(cone))return;
      if(!stable(o)){cache=false;return;}
      const m=o as Static, g=m.geometry, pos=g.getAttribute("position");
      if(!pos){cache=false;return;}
      const staticPiece=m.isInstancedMesh && m.count===1 && m.parent===this.world &&
        (m as Static & {staticStudio?:boolean}).staticStudio && m.frustumCulled;
      if(staticPiece && seen && !seen(bounds(m))){
        this.omit(m,cone);this.stats.clipped++;return;
      }
      state.push(m,g,pos,version(pos),g.index,g.index?.version,g.drawRange.start,g.drawRange.count,
        m.material.side,m.material.shadowSide,...o.matrixWorld.elements);
      if(m.isInstancedMesh){
        state.push(m.instanceMatrix,m.instanceMatrix.version,m.count);
        // Small batches may exchange visible slots before the next GPU
        // upload. A pose change during that window also invalidates depth.
        if(m.count<=16)for(let i=0;i<16*m.count;i++)state.push(m.instanceMatrix.array[i]);
      }
      if(!merge || !staticPiece || g.drawRange.start!==0 || g.drawRange.count<(g.index?.count??pos.count) ||
        pos.itemSize!==3 || pos.normalized || !(pos.array instanceof Float32Array))return;
      // Only identical transforms can share local positions exactly. Keep
      // the same winding and two-sided depth rule lent by the kit.
      const key=[m.material.shadowSide??-1,m.material.side,...m.matrixWorld.elements,...m.instanceMatrix.array.subarray(0,16)].join();
      let list=groups.get(key);
      if(!list)groups.set(key,list=[]);
      list.push(m);
    });
    if(cache && !refresh && state.length===this.previous.length && state.every((v,i)=>v===this.previous[i])){
      this.stats.reused++;this.sample.reused++;this.sample.reuseMs+=performance.now()-began;
      return true;
    }
    this.stats.draws++;
    this.invalidate();
    if(cache){this.next=this.previous;this.previous=state;}
    for(const parts of groups.values()){
      if(parts.length<2)continue;
      const key=parts.map(m=>[m.geometry.id,this.attribute(m.geometry.getAttribute("position")),this.attribute(m.geometry.index)].join(":")).join(",");
      // Multiple copies with the same geometry keep their live paths.
      if(this.active.has(key))continue;
      let proxy=this.batches.get(key);
      if(!proxy){
        const start=performance.now();
        proxy=shadeOf(parts,1);
        this.sample.buildMs+=performance.now()-start;
        if(!proxy)continue;
        proxy.frustumCulled=false;
        proxy.onAfterShadow=()=>{proxy!.visible=false;};
        this.batches.set(key,proxy);
        this.sample.builds++;
      }else this.sample.hits++;
      const first=parts[0]!;
      this.active.add(key);
      proxy.matrixWorld.copy(first.matrixWorld);
      proxy.matrixAutoUpdate=proxy.matrixWorldAutoUpdate=false;
      proxy.setMatrixAt(0,new T.Matrix4().fromArray(first.instanceMatrix.array));
      proxy.instanceMatrix.needsUpdate=true;
      proxy.layers.mask=first.layers.mask;
      proxy.material=first.material;
      proxy.count=1;
      proxy.visible=false;
      for(const m of parts)this.omit(m,cone);
      this.stats.merged+=parts.length-1;
    }
    return false;
  }
  // The sun may draw earlier views from this same atlas.
  activate(){
    for(const key of this.active){
      const proxy=this.batches.get(key)!;
      proxy.visible=true;
      this.scene.add(proxy);
    }
  }
  restore(){
    for(const [m,test] of this.hidden)m.intersectsFrustum=test;
    this.hidden.clear();
    for(const [key,proxy] of this.batches){
      proxy.removeFromParent();
      if(!this.active.has(key)){
        proxy.geometry.dispose();proxy.dispose();this.batches.delete(key);
      }
    }
    this.active.clear();
  }
  dispose(){
    this.active.clear();
    this.restore();
    this.target?.removeEventListener("dispose",this.invalidate);
    this.lastShot=undefined;
    this.reset();
  }
}
