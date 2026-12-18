import * as T from "three";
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
  constructor({plan,water}:RegionCover){
    if(plan.atlas.length)this.mask=texture(plan.atlas,plan.atlasWidth,true);
    if(plan.roads.data)this.roads=texture(plan.roads.data,plan.roads.atlasWidth,false);
    if(water)this.water=waterFromBuffers(water);
  }
  dispose(){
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
  constructor(private scene:T.Scene,private renderer:T.WebGLRenderer){
    this.group.name="forge-staging";
  }
  frame(){
    this.resume?.();
  }
  async flush(){
    if(this.group.children.length)this.scene.add(this.group);
    await new Promise<void>(resolve=>{
      // A suspended session can stop delivering frames while a save is pending.
      const timer=setTimeout(()=>this.frame(),250);
      this.resume=()=>{
        clearTimeout(timer);
        this.resume=undefined;
        this.group.removeFromParent();
        this.group.clear();
        this.pending=this.used=0;
        this.started=performance.now();
        resolve();
      };
    });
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
        const mesh=make(answer);
        staged.push(mesh);
        if(!mesh)continue;
        this.add(mesh.geometry);
        const attributes=mesh.geometry.attributes;
        // Interleaved land weights and layers share one buffer.
        for(const key of Object.keys(attributes))if(key!=="landLayers")this.used+=attributes[key].array.byteLength;
        if(++this.pending>=32||this.used>=1024*1024||performance.now()-this.started>=1.5){
          await this.flush();
          if(!valid())return;
        }
      }
      if(maps?.water)this.add(maps.water);
      if(this.group.children.length)await this.flush();
      for(const map of [maps?.roads,maps?.mask]){
        if(!valid())return;
        if(map){
          this.renderer.initTexture(map);
          await this.flush();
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
