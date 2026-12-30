// Main eyes only. Render lists retain the compact meshes when the complete
// originals go back for shadows. Never permute collision, picking or bake data.
import * as T from "three";
import {worldBounds} from "./visibility.js";

type Lane=T.InstancedBufferAttribute;
export class WallBatch extends T.InstancedMesh {
  readonly wallSlots:number[]=[];
  bevel?:WallBatch;
  primedFor?:T.Camera;
  private readonly lanes:{source:Lane;target:Lane;version:number}[]=[];
  private readonly selected:Uint8Array;
  private readonly attributes:T.BufferGeometry["attributes"];
  private readonly boxes:T.Box3[]=[];
  private readonly near:number[]=[];
  private readonly far:number[]=[];
  private readonly temp=new T.Matrix4();
  private readonly into=new T.Matrix4();
  private version=-1;
  constructor(readonly wallSource:T.InstancedMesh,readonly capacity:number){
    const geometry=new T.BufferGeometry(),g=wallSource.geometry;
    super(geometry,wallSource.material,capacity);
    this.attributes={...g.attributes};
    this.selected=new Uint8Array(capacity);
    const lane=(source:Lane,target=new T.InstancedBufferAttribute(new (source.array.constructor as typeof Float32Array)(capacity*source.itemSize),source.itemSize,source.normalized))=>{
      this.lanes.push({source,target,version:-1});
      return target;
    };
    lane(wallSource.instanceMatrix,this.instanceMatrix);
    if(wallSource.instanceColor)this.instanceColor=lane(wallSource.instanceColor);
    for(const [name,a] of Object.entries(g.attributes))
      geometry.setAttribute(name,a instanceof T.InstancedBufferAttribute?lane(a):a.clone());
    if(g.index)geometry.setIndex(g.index.clone());
    if(!g.boundingBox)g.computeBoundingBox();
    this.name=wallSource.name;
    this.matrixAutoUpdate=this.matrixWorldAutoUpdate=this.frustumCulled=false;
  }
  matches(){
    const s=this.wallSource;
    if(s.count>this.capacity || s.material!==this.material || this.lanes[0]!.source!==s.instanceMatrix ||
       (this.instanceColor?this.lanes[1]!.source:null)!==s.instanceColor)return false;
    const attrs=s.geometry.attributes;
    for(const key in attrs)if(attrs[key]!==this.attributes[key])return false;
    for(const key in this.attributes)if(!attrs[key])return false;
    return true;
  }
  select(into:T.Matrix4,cell:T.Box3,shows:(bounds:T.Box3)=>boolean){
    const s=this.wallSource,near=this.near,far=this.far;
    this.primedFor=undefined;
    this.matrixWorld.copy(s.matrixWorld);
    this.layers.mask=s.layers.mask;
    this.receiveShadow=s.receiveShadow;
    this.renderOrder=s.renderOrder;
    near.length=far.length=0;
    const changed=this.version!==s.instanceMatrix.version||!into.equals(this.into);
    let reorder=changed;
    if(changed){this.version=s.instanceMatrix.version;this.into.copy(into);}
    for(let i=0;i<s.count;i++){
      if(changed||!this.boxes[i]){
        s.getMatrixAt(i,this.temp);
        worldBounds(this.boxes[i]??=new T.Box3(),s.geometry.boundingBox!,this.temp.premultiply(into)).expandByScalar(.025);
      }
      const box=this.boxes[i]!;
      const where=cell.intersectsBox(box)?1:shows(box)?2:0;
      if(this.selected[i]!==where){this.selected[i]=where;reorder=true;}
      if(where===1)near.push(i);
      if(where===2)far.push(i);
    }
    const slots=this.wallSlots;
    let moved=false;
    if(reorder || this.count!==near.length+far.length){
      // Preserve submission order wherever depth can tie. An earlier part
      // touching a near part must also move forward, transitively.
      if(near.length && far.length && near.length+far.length<=512){
        for(let i=far.length-1;i>=0;i--){
          const a=far[i]!;
          if(near.some(j=>j>a&&this.boxes[j]!.intersectsBox(this.boxes[a]!))){
            near.push(a);far.splice(i,1);
          }
        }
        near.sort((a,b)=>a-b);
      }else if(far.length && near.length){
        near.push(...far);far.length=0;near.sort((a,b)=>a-b);
      }
      this.count=near.length+far.length;
      for(let i=0;i<this.count;i++){
        const slot=i<near.length?near[i]:far[i-near.length];
        if(slots[i]!==slot){slots[i]=slot;moved=true;}
      }
      slots.length=this.count;
    }
    for(const lane of this.lanes){
      const {source,target}=lane;
      if(!moved&&lane.version===source.version)continue;
      lane.version=source.version;
      for(let i=0;i<this.count;i++)target.copyAt(i,source,slots[i]!);
      target.clearUpdateRanges();
      if(this.count)target.addUpdateRange(0,this.count*target.itemSize);
      target.needsUpdate=true;
    }
  }
}

export class RoomWalls {
  private readonly copies=new WeakMap<T.InstancedMesh,WallBatch>();
  private readonly changed:{home:T.Object3D;index:number;batch:WallBatch}[]=[];
  take(s:T.InstancedMesh,into:T.Matrix4,box:T.Box3,shows:(b:T.Box3)=>boolean){
    const home=s.parent;
    if(!home||!s.visible||!s.count)return;
    const index=home.children.indexOf(s);
    if(index<0)return;
    let batch=this.copies.get(s);
    if(!batch?.matches()){
      if(batch){batch.geometry.dispose();batch.dispose();}
      else s.addEventListener("dispose",()=>{
        const last=this.copies.get(s);
        last?.geometry.dispose();last?.dispose();this.copies.delete(s);
      });
      batch=new WallBatch(s,T.MathUtils.ceilPowerOfTwo(s.count));
      this.copies.set(s,batch);
    }
    batch.select(into,box,shows);
    batch.parent=home;
    batch.visible=batch.count>0;
    home.children[index]=batch;
    this.changed.push({home,index,batch});
    return batch;
  }
  restore(){
    for(const {home,index,batch} of this.changed){
      home.children[index]=batch.wallSource;
      batch.parent=null;
    }
    this.changed.length=0;
  }
}
