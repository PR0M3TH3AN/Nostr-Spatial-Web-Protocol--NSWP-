import * as T from "three";
import { cardMaterial } from "./plant-card-draw.js";
import { isSlot } from "./tree-slots.js";
import type { Request, Result } from "./tree-worker.js";
import type { Species } from "./flora.js";
import type { Growth } from "./growth.js";
declare const __treeVersion:string;
type Entry = {
  solid: T.BufferGeometry;
  material: T.MeshLambertMaterial;
  far: { card: Result["card"]; material: ReturnType<typeof cardMaterial> };
};

/** One job per distinct design. Keep the worker asleep in older worlds and
 * coalesce slider changes. Only the meshes and maps of live designs survive. */
export class TreeBatches {
  private worker?:Worker;
  private pending=new Map<string,Request>();
  private current=new Set<string>();
  private busy?:string;
  private failed=new Set<string>();
  readonly ready=new Map<string,Entry>();
  readonly arrived=new Set<string>();
  get taking(){return !!this.busy || !!this.pending.size;}
  constructor(private base:T.MeshLambertMaterial){}
  plan(designs:readonly {kind:Species;key:string;form?:Growth}[]){
    this.current.clear();
    this.pending.clear();
    for(const {kind,key,form} of designs)if(isSlot(kind)){
      this.current.add(key);
      if(this.busy!==key && !this.ready.has(key) && !this.failed.has(key))this.pending.set(key,{key,kind,form});
    }
    for(const key of this.failed)if(!this.current.has(key))this.failed.delete(key);
    for(const [key,d] of this.ready)if(!this.current.has(key)){
      d.solid.dispose();
      for(const m of [d.material,d.far.material]){m.map?.dispose();m.dispose();}
      this.ready.delete(key);
    }
    if(!this.current.size){
      this.worker?.terminate();this.worker=undefined;this.busy=undefined;
    }
    this.next();
  }
  private next(){
    if(this.busy || !this.pending.size || typeof Worker==="undefined" || typeof document==="undefined")return;
    const ask=this.pending.values().next().value!;
    this.pending.delete(ask.key);
    this.busy=ask.key;
    const stop=()=>{
      this.worker?.terminate();this.worker=undefined;this.busy=undefined;
      this.pending.clear();
      console.warn("Tree Gen worker unavailable. Keeping basic plant shapes.");
    };
    try {
      const worker=this.worker??=new Worker(new URL("./tree-worker.js?v="+__treeVersion,document.baseURI),{type:"module"});
      worker.onerror=stop;
      worker.onmessage=({data}:{data:{key:string;result?:Result;error?:string}})=>{
        if(worker!==this.worker || this.busy!==data.key)return;
        this.busy=undefined;
        if(this.current.has(data.key)){
          if(data.result)this.add(data.key,data.result);
          else {this.failed.add(data.key);console.warn("Tree Gen kept the basic plant shape.",data.error);}
        }
        this.next();
      };
      worker.postMessage(ask);
    } catch {stop();}
  }
  add(key:string,{shape,atlas,flex,card}:Result){
    const material=this.base.clone();
    material.onBeforeCompile=this.base.onBeforeCompile;
    material.map=new T.DataTexture(atlas,128,256);
    material.map.colorSpace=T.SRGBColorSpace;
    material.map.generateMipmaps=true;
    material.map.minFilter=T.LinearMipmapLinearFilter;
    material.map.magFilter=T.LinearFilter;
    material.map.needsUpdate=true;
    material.alphaTest=.4;
    const solid=new T.BufferGeometry();
    solid.setIndex(new T.BufferAttribute(shape.index,1));
    solid.setAttribute("forgeFlex",new T.BufferAttribute(flex,2));
    for(const k of ["position","color","uv"] as const)solid.setAttribute(k,new T.BufferAttribute(shape[k],k==="uv"?2:3));
    solid.computeVertexNormals();
    this.ready.set(key,{solid,material,far:{card,material:cardMaterial(card,this.base)}});
    this.arrived.add(key);
  }
}
