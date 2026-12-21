import * as T from "three";
import {pictureWorker} from "./world-pictures.js";
import {ElevationDraft, segments} from "./elevation-draft.js";
import type {Recipe} from "./voxel/recipe.js";

// A ray crosses at most two rows of cells per grid step. Visit only
// intersected cells, front to back, using PlaneGeometry's own diagonal.
export class GridPicker {
  private inverse=new T.Matrix4();
  private ray=new T.Ray();
  private a=new T.Vector3();
  private b=new T.Vector3();
  private c=new T.Vector3();
  private d=new T.Vector3();
  private point=new T.Vector3();
  hit(surface:T.Mesh<T.PlaneGeometry>,origin:T.Vector3,direction:T.Vector3){
    surface.updateWorldMatrix(true,false);
    const ray=this.ray.set(origin,direction).applyMatrix4(this.inverse.copy(surface.matrixWorld).invert());
    const {parameters,attributes}=surface.geometry,p=attributes.position;
    const n=parameters.widthSegments,half=parameters.width/2,step=2*half/n;
    const {x,z}=ray.direction;
    if(!x && Math.abs(ray.origin.x)>half || !z && Math.abs(ray.origin.z)>half)return null;
    const tx=x ? (-Math.sign(x)*half-ray.origin.x)/x : -Infinity;
    const tz=z ? (-Math.sign(z)*half-ray.origin.z)/z : -Infinity;
    const start=Math.max(0,tx,tz);
    if(x && start>tx+2*half/Math.abs(x) || z && start>tz+2*half/Math.abs(z))return null;
    ray.at(start,this.point);
    const cell=(v:number)=>T.MathUtils.clamp(Math.floor((v+half)/step),0,n-1);
    let i=cell(this.point.x),j=cell(this.point.z);
    const dx=x ? step/Math.abs(x) : Infinity,dz=z ? step/Math.abs(z) : Infinity;
    let nextX=x ? ((i+(x>0?1:0))*step-half-ray.origin.x)/x : Infinity;
    let nextZ=z ? ((j+(z>0?1:0))*step-half-ray.origin.z)/z : Infinity;
    while(i>=0 && j>=0 && i<n && j<n){
      const k=j*(n+1)+i;
      const a=this.a.fromBufferAttribute(p,k),b=this.b.fromBufferAttribute(p,k+n+1);
      const c=this.c.fromBufferAttribute(p,k+n+2),d=this.d.fromBufferAttribute(p,k+1);
      const first=ray.intersectTriangle(a,b,d,false,this.point);
      const distance=first ? first.distanceToSquared(ray.origin) : Infinity;
      const second=ray.intersectTriangle(b,c,d,false,this.a);
      if(second && second.distanceToSquared(ray.origin)<distance)return second.clone();
      if(first)return first.clone();
      if(!x && !z)break;
      if(nextX<nextZ){i+=Math.sign(x);nextX+=dx;}
      else{j+=Math.sign(z);nextZ+=dz;}
    }
    return null;
  }
}

// Preview only the height field. No collision, save, scatter, mesh replacement
// or river solve during pointer motion. One outstanding job and one latest draft.
export class ElevationPreview {
  private worker?:Worker;
  private timer?:ReturnType<typeof setTimeout>;
  private busy=false;
  private queued=false;
  private surface?:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  private readonly hidden:T.Object3D[]=[];
  private picker=new GridPicker();
  constructor(private group:T.Group,private brush:T.Object3D,private fail:()=>void){}
  get visible(){return !!this.surface;}
  schedule(d:ElevationDraft) {
    this.queued=true;
    if(this.busy || this.timer)return;
    this.timer=setTimeout(()=>{
      this.timer=undefined;
      if(!this.queued)return;
      this.queued=false;
      this.busy=true;
      try {
        const w=this.worker??=pictureWorker();
        const {terrain,edits,seed,boundsMm,grid,schema,units}=d.recipe();
        const recipe={terrain,edits:edits.filter(s=>s.profile?.pitchMm),seed,boundsMm,grid,schema,units};
        const selected=terrain.map?.regions?.indexOf(d.local)??-1;
        w.onerror=w.onmessageerror=()=>this.error();
        w.onmessage=({data})=>{
          if(this.worker!==w)return;
          if(!(data instanceof Float32Array))return this.error();
          this.busy=false;
          this.draw(data,d);
          if(this.queued)this.schedule(d);
        };
        w.postMessage({sketch:{recipe,selected}});
      }catch{this.error();}
    },55);
  }
  private error(){this.dispose();this.fail();}
  private draw(heights:Float32Array,d:ElevationDraft) {
    const side=d.source.boundsMm[3]/500,step=side/segments,n=segments+1;
    if(!this.surface){
      const g=new T.PlaneGeometry(side,side,segments,segments).rotateX(-Math.PI/2);
      g.setAttribute("color",new T.BufferAttribute(new Float32Array(n*n*3),3));
      this.surface=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}));
      this.surface.name="forge-elevation-preview";
      this.group.add(this.surface);
    }
    const g=this.surface.geometry, p=g.getAttribute("position"), c=g.getAttribute("color");
    const sea=d.sea===undefined?-Infinity:d.sea/1000;
    const t=d.source.terrain, low=new T.Color("#496d4a"),high=new T.Color("#e6d7b6"),water=new T.Color("#2385ad");
    const tint=new T.Color(),selected=new T.Color("#ffae36");
    for(let k=0;k<n*n;k++){
      const y=heights[k];
      const slope=(2*y-(k%n?heights[k-1]:y)-(k>=n?heights[k-n]:y))/step;
      tint.copy(low).lerp(high,T.MathUtils.clamp((y*1000-t.baseMm)/t.heightMm,0,1))
        .multiplyScalar(T.MathUtils.clamp(.9+slope*.55,.32,1.5));
      if(y<sea)tint.copy(water).multiplyScalar(Math.max(.32,1-(sea-y)*.07));
      p.setY(k,Math.max(sea,y));
      if(heights[n*n+k])tint.lerp(selected,.62*heights[n*n+k]);
      c.setXYZ(k,tint.r,tint.g,tint.b);
    }
    p.needsUpdate=c.needsUpdate=true;
    g.computeBoundingSphere();
  }
  hit(origin:T.Vector3,direction:T.Vector3) {
    if(!this.surface)return undefined;
    return this.picker.hit(this.surface,origin,direction);
  }
  before(){
    if(!this.surface)return;
    for(const obj of this.group.children){
      if(!obj.visible || obj===this.surface || obj===this.brush || (obj as T.Light).isLight)continue;
      this.hidden.push(obj);
      obj.visible=false;
    }
  }
  after(){
    for(const obj of this.hidden)obj.visible=true;
    this.hidden.length=0;
  }
  dispose(){
    this.after();
    clearTimeout(this.timer);
    this.timer=undefined;
    this.worker?.terminate();
    this.worker=undefined;
    this.busy=this.queued=false;
    this.surface?.removeFromParent();
    this.surface?.geometry.dispose();
    this.surface?.material.dispose();
    this.surface=undefined;
  }
}

export async function prepareElevation(before:Recipe,after:Recipe):Promise<Recipe>{
  if(!before.studio?.marks?.some(m=>m.kind==="pond"||m.kind==="river"))return after;
  const worker=pictureWorker();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await new Promise<Recipe>((resolve,reject)=>{
      const fail=()=>reject(Error("Could not adjust water levels. The ground is unchanged."));
      timer=setTimeout(fail,20000);
      worker.onerror=worker.onmessageerror=fail;
      worker.onmessage=({data})=>data?.recipe ? resolve(data.recipe) : fail();
      worker.postMessage({follow:{before,after}});
    });
  }finally{clearTimeout(timer);worker.terminate();}
}
