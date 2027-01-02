import * as T from "three";
import {streamBudget} from "./stream-budget.js";
import type { PreparedModels } from "./studio-instances.js";
import type { Crags } from "./crags.js";
import type { RegionCover } from "./region-cover.js";
import { waterFromBuffers } from "./water-geometry.js";

function texture(data:Uint8Array,width:number,linear:boolean){
  const t=new T.DataTexture(data,width,data.length/(4*width));
  if(linear)t.magFilter=t.minFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}

// Resources are exclusive to the staged revision until the final commit.
export class RegionMaps {
  mask?:T.DataTexture;
  roads?:T.DataTexture;
  water?:T.BufferGeometry;
  crags?:ReturnType<Crags["prepare"]>;
  vegetation?:()=>void;
  structures?:{key:string;install:()=>void};
  models?:PreparedModels;
  constructor(cover?:RegionCover){
    if(!cover)return;
    const {plan,water}=cover;
    if(plan.atlas.length)this.mask=texture(plan.atlas,plan.atlasWidth,true);
    if(plan.roads.data)this.roads=texture(plan.roads.data,plan.roads.atlasWidth,false);
    if(water)this.water=waterFromBuffers(water);
  }
  dispose(){
    this.models?.dispose();
    this.mask?.dispose();
    this.roads?.dispose();
    this.water?.dispose();
  }
}

// Three uploads the vertex attributes while visiting a mesh, before checking
// material visibility. Use non-interactive proxies outside the world group so
// no stage can draw, cast shadows, affect physics, picking or LOD diagnostics.
// Use the kit's real frames (also in XR), never a second renderer or XR loop.
export class RegionStage {
  private group=new T.Group();
  private material=Object.assign(new T.MeshBasicMaterial(),{visible:false});
  private resume?:()=>void;
  private used=0;
  private started=0;
  private pending=0;
  private previous=0;
  private pressure=0;
  private get shared(){
    return !this.opening && !this.patient && this.renderer.xr?.isPresenting && streamBudget.active;
  }
  private get sliceMs(){
    if(this.patient)return this.pressure ? this.patient.ms/2 : this.patient.ms;
    const xr=this.renderer.xr?.isPresenting;
    if(this.opening)return xr ? (this.pressure ? 2 : 4) : 10;
    return xr ? (this.pressure ? .5 : 1) : 1.5;
  }
  /** `opening`: nothing of the world is drawn yet, so each picture has more time to spare. */
  /** The longest it waited for a picture, in ms: a headset that was taken off gives none. */
  idle=0;
  /** `patient`: at most so many ms of work in a picture, and none at all while no picture is drawn, unless it is told to `finish`. */
  constructor(private scene:T.Scene,private renderer:T.WebGLRenderer,private opening=false,private patient?:{ms:number;finish?:boolean;wait?:number;asleep?():boolean}){
    this.group.name="forge-staging";
  }
  frame(){
    if(!this.patient?.asleep?.() || this.patient.finish)this.resume?.();
  }
  async flush(){
    if(this.group.children.length)this.scene.add(this.group);
    await new Promise<void>(resolve=>{
      const asked=performance.now();
      // A suspended session can stop delivering frames while a save is pending.
      const timer=this.patient && !this.patient.finish ? undefined : setTimeout(()=>this.frame(),this.patient?.wait??250);
      this.resume=()=>{
        clearTimeout(timer);
        this.resume=undefined;
        this.group.removeFromParent();
        this.group.clear();
        this.pending=this.used=0;
        this.started=performance.now();
        this.idle=Math.max(this.idle,this.started-asked);
        const xr=this.renderer.xr;
        if(xr?.isPresenting){
          // The frame monitor can be off. Back off after a missed XR
          // deadline and require three healthy frames before recovering.
          const hz=xr.getSession()?.frameRate || 72;
          this.pressure=this.previous && this.started-this.previous>1500/hz ? 3 : Math.max(0,this.pressure-1);
          this.previous=this.started;
        }
        resolve();
      };
    });
  }
  // A block is indivisible. Always allow one even on a slow device.
  async assemble<T>(work:Generator<void,T>,valid:()=>boolean){
    let count=0;
    this.started=performance.now();
    while(valid()){
      const shared=this.shared,at=shared?performance.now():0;
      const step=work.next();
      if(shared)streamBudget.charge("region",0,at);
      if(step.done)return step.value;
      if(++count>=32 || performance.now()-this.started>=this.sliceMs || (shared && !streamBudget.admit("region"))){
        count=0;
        await this.flush();
      }
    }
  }
  private add(geometry:T.BufferGeometry){
    const proxy=new T.Mesh(geometry,this.material);
    proxy.frustumCulled=false;
    proxy.raycast=()=>{};
    this.group.add(proxy);
  }
  async prepare<A>(answers:A[],make:(answer:A)=>T.Mesh|null,valid:()=>boolean,maps?:RegionMaps){
    const staged:(T.Mesh|null)[]=[];
    let ready=false;
    try{
      this.started=performance.now();
      for(const answer of answers){
        // Region transitions take precedence. One indivisible mesh can
        // exceed the remainder, then the batch yields on the same frame.
        const shared=this.shared,at=shared?performance.now():0,before=this.used;
        const mesh=make(answer);
        staged.push(mesh);
        if(!mesh){
          if(shared){
            streamBudget.charge("region",0,at);
            if(!streamBudget.admit("region")){await this.flush();if(!valid())return;}
          }
          continue;
        }
        this.add(mesh.geometry);
        const attributes=mesh.geometry.attributes;
        // Interleaved land weights and layers share one buffer.
        for(const key of Object.keys(attributes))if(key!=="landLayers")this.used+=attributes[key].array.byteLength;
        this.used+=mesh.geometry.index?.array.byteLength??0;
        const xr=this.renderer.xr?.isPresenting;
        const more=this.opening ? 4 : 1;
        const maxMeshes=more*(xr ? (this.pressure ? 6 : 12) : 32);
        const maxKiB=more*(xr ? (this.pressure ? 256 : 512) : 1024);
        if(shared)streamBudget.charge("region",this.used-before,at);
        if(++this.pending>=maxMeshes||(shared && !streamBudget.admit("region",1))||this.used>=maxKiB*1024||performance.now()-this.started>=this.sliceMs){
          await this.flush();
          if(!valid())return;
        }
      }
      if(maps?.water)this.add(maps.water);
      if(this.group.children.length)await this.flush();
      for(const map of [maps?.roads,maps?.mask]){
        if(!valid())return;
        if(map){
          const {data,width,height}=map.image;
          const shared=this.shared;
          if(this.renderer.xr?.isPresenting && data && data.byteLength>(shared?streamBudget.remainingBytes:1024*1024)){
            // Allocate storage without a full upload. A separate, CPU-only
            // source keeps Three on the typed-array copy path. The destination
            // retains its original pixels for edits and context restoration.
            map.source.dataReady=false;
            try{this.renderer.initTexture(map);}finally{map.source.dataReady=true;}
            const source=new T.DataTexture(data,width,height);
            const offset=new T.Vector2(), band=new T.Box2();
            for(let y=0;y<height;){
              const at=shared?performance.now():0;
              const bound=shared?Math.max(32768,streamBudget.remainingBytes):(this.pressure?512:1024)*1024;
              const rows=Math.max(1,Math.floor(bound/(width*4)));
              const end=Math.min(height,y+rows);
              band.min.set(0,y);
              band.max.set(width,end);
              this.renderer.copyTextureToTexture(source,map,band,offset.set(0,y));
              if(shared)streamBudget.charge("region",(end-y)*width*4,at);
              await this.flush();
              if(!valid())return;
              y=end;
            }
          }else{
            const at=shared?performance.now():0;
            this.renderer.initTexture(map);
            if(shared)streamBudget.charge("region",data?.byteLength??0,at);
            await this.flush();
          }
        }
      }
      if(!valid())return;
      ready=true;
      return staged;
    }finally{
      this.material.dispose();
      if(!ready)for(const mesh of staged)mesh?.geometry.dispose();
    }
  }
}
