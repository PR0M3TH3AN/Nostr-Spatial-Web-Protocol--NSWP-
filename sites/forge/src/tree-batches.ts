import * as T from "three";
import { quality } from "./quality-trials.js";
import { cardMaterial } from "./plant-card-draw.js";
import {plantStart,standCards,starterCards} from "./tree-start.js";
import {readyGrown,type OldPlant} from "./old-plants.js";
import { pictureLimit, type Far } from "./plant-cards.js";
import { isSlot } from "./tree-slots.js";
import type { Request, Result } from "./tree-worker.js";
import type { Species } from "./flora.js";
import { leafMarked } from "./leaf-mark.js";
import { leafFragment, leafVertex } from "./leaf-size.js";
import type { Growth } from "./growth.js";
declare const __treeVersion:string;
type Entry = {
  shapeKey:string;
  midKey:string;
  middle?:T.BufferGeometry;
  pictureKey:string;
  solid: T.BufferGeometry;
  material: T.MeshLambertMaterial;
  far: { card: Result["card"]; material: ReturnType<typeof cardMaterial> };
};

/** Whether its leaves, the second half of its picture, are more red than green. */
export function redLeaves(atlas:Uint8Array){
  let red=0,green=0;
  for(let i=atlas.length/2;i<atlas.length;i+=4)if(atlas[i+3]>128){red+=atlas[i];green+=atlas[i+1];}
  return red>green*.98;
}

/** One job per distinct design. Keep the worker asleep in older worlds and
 * coalesce slider changes. Only the meshes and maps of live designs survive. */
export class TreeBatches {
  private worker?:Worker;
  private pending=new Map<string,{ask:Request; distance:number}>();
  private sharp=new Set<string>();
  private current=new Set<string>();
  private busy?:string;
  private retried=false;
  private failed=new Set<string>();
  // Reuse only exact designs on undo and re-entry. Keep CPU pixels,
  // never textures or meshes, and bound both memory and entry count.
  private recent=new Map<string,Result["card"]>();
  private bytes=0;
  readonly previews=new Map<string,Far>();
  private preview(key:string,card:Result["card"]){
    if(!this.current.has(key)||this.ready.has(key)||this.previews.has(key))return;
    this.previews.set(key,{card,material:cardMaterial(card,this.base)});
    this.lost.delete(key);
    this.arrived.add(key);
  }
  private forget(key:string){
    const card=this.recent.get(key);
    if(card){this.bytes-=card.data.byteLength;this.recent.delete(key);}
  }
  private clearPreview(key:string){
    const far=this.previews.get(key);
    if(!far)return;
    far.material.map?.dispose();
    far.material.dispose();
    this.previews.delete(key);
  }
  readonly ready=new Map<string,Entry>();
  readonly arrived=new Set<string>();
  get taking(){return !!this.busy;}
  get active(){return this.current.size>0;}
  // The next job follows the latest view, including while another job runs.
  // Leave out ground-cover designs in inactive cells until they are reached.
  beginView(){
    for(const job of this.pending.values())job.distance=Infinity;
    return this.pending.size>0;
  }
  consider(key:string,distance:number){
    const job=this.pending.get(key);
    if(job && distance<job.distance)job.distance=distance;
  }
  constructor(private base:T.MeshLambertMaterial){}
  /** Designs that can't be drawn: no worker grew them and no picture came. Whoever plants them draws the old kind (planting.ts). */
  readonly lost=new Set<string>();
  private lose(key:string){if(this.current.has(key)&&!this.previews.has(key)&&!this.ready.has(key))this.lost.add(key);}
  plan(designs:readonly {kind:Species;key:string;form?:Growth;plant?:OldPlant}[]){
    this.arrived.clear();
    this.current.clear();
    this.pending.clear();
    const stand=new Map<string,string>();
    for(const {kind,key,form,plant} of designs)if(isSlot(kind)){
      this.current.add(key);
      if(plant)stand.set(key,plant.name);
      if(this.busy!==key && !this.ready.has(key) && !this.failed.has(key))this.pending.set(key,{ask:{key,kind,form,...(plant?{stand:plant.stand,...(plantStart&&form&&readyGrown(form)?{pack:plantStart.packs[plant.name]}:{})}:{})},distance:Infinity});
    }
    for(const key of this.previews.keys())if(!this.current.has(key))this.clearPreview(key);
    const missing=new Set<string>();
    for(const key of this.current){
      if(this.ready.has(key)||this.previews.has(key))continue;
      const cached=this.recent.get(key);
      if(cached)this.preview(key,cached);
      else missing.add(key);
    }
    if([...stand.keys()].some(key=>missing.has(key)))standCards()?.then(cards=>{
      // A stretched or tinted one begins with the plain picture. Its own comes with its shape.
      for(const [key,name] of stand){
        const card=cards.get(name);
        if(card)this.preview(key,card);
        else if(this.failed.has(key))this.lose(key);
      }
    });
    starterCards(missing)?.then(cards=>{
      for(const [key,card] of cards)this.preview(key,card);
    });
    for(const key of this.failed)if(!this.current.has(key))this.failed.delete(key);
    for(const key of this.lost)if(!this.current.has(key))this.lost.delete(key);
    for(const [key,d] of this.ready)if(!this.current.has(key)){
      this.recent.set(key,d.far.card);
      this.bytes+=d.far.card.data.byteLength;
      while(this.bytes>4*1024*1024 || this.recent.size>8)this.forget(this.recent.keys().next().value!);
      d.solid.dispose();d.middle?.dispose();
      for(const m of [d.material,d.far.material]){m.map?.dispose();m.dispose();}
      this.ready.delete(key);
      this.sharp.delete(key);
    }
    if(!this.current.size){
      this.worker?.terminate();this.worker=undefined;this.busy=undefined;
    }
  }
  dispatch(){
    if(this.busy || !this.pending.size || typeof Worker==="undefined" || typeof document==="undefined")return;
    let choice:Request|undefined,nearest=Infinity;
    for(const job of this.pending.values())if(job.distance<nearest){nearest=job.distance;choice=job.ask;}
    const ask=choice;
    if(!ask)return;
    // All distinct silhouettes keep their own card. Limit the number of
    // high resolution sheets retained across repeated arrivals and edits.
    ask.compact=this.sharp.size>=pictureLimit.full;
    this.pending.delete(ask.key);
    this.busy=ask.key;
    let active:Worker|undefined;
    const stop=()=>{
      if((active && active!==this.worker) || this.busy!==ask.key)return;
      this.worker?.terminate();this.worker=undefined;this.busy=undefined;
      if(!this.retried){
        this.retried=true;
        if(this.current.has(ask.key))this.pending.set(ask.key,{ask,distance:nearest});
        this.dispatch();
        return;
      }
      for(const key of [ask.key,...this.pending.keys()]){this.failed.add(key);this.lose(key);}
      this.pending.clear();
      console.warn("Plant worker unavailable. Only available design pictures will be shown.");
    };
    try {
      const worker=active=this.worker??=new Worker(new URL("./tree-worker.js?v="+__treeVersion,document.baseURI),{type:"module"});
      worker.onmessageerror=stop;
      worker.onerror=stop;
      worker.onmessage=({data}:{data:{key:string;result?:Result;error?:string}})=>{
        if(worker!==this.worker || this.busy!==data.key)return;
        this.busy=undefined;
        this.retried=false;
        if(this.current.has(data.key)){
          if(data.result){
            if(!ask.compact)this.sharp.add(data.key);
            this.add(data.key,data.result);
          }
          else {this.failed.add(data.key);this.lose(data.key);console.warn("Forge could not grow this design.",data.error);}
        }
        this.dispatch();
      };
      worker.postMessage(quality.plants ? {...ask,middleTrial:quality.plants} : ask);
    } catch {stop();}
  }
  add(key:string,{shape,atlas,flex,card,mips,middle,bare}:Result){
    this.lost.delete(key);
    this.pending.delete(key);
    this.forget(key);
    this.clearPreview(key);
    const material=this.base.clone();
    material.flatShading=false;
    material.userData.twigs=true; // for the water's camera (mirror-capture.ts)
    material.onBeforeCompile=(shader,renderer)=>{
      this.base.onBeforeCompile(shader,renderer);
      shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>","#include <uv_vertex>"+leafVertex);
      shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",leafFragment).replace("#include <normal_fragment_begin>",`
        #include <normal_fragment_begin>
        if(blade && !gl_FrontFacing){normal=-normal;if(oneLeaf)diffuseColor.rgb*=vec3(.84,.90,.68);}
      `);
      // Bark and leaves are told apart by the mesh, so an autumn crown is one, too.
      // Winter twigs are wood on the leaves' half of the picture.
      shader.fragmentShader=leafMarked(shader.fragmentShader,bare?"0.":"float(blade)");
    };
    if(bare)material.customProgramCacheKey=()=>material.onBeforeCompile.toString()+"-bare";
    const n=Math.sqrt(atlas.length/8);
    material.map=new T.DataTexture(atlas,n,n*2);
    material.map.wrapS=T.RepeatWrapping;
    material.map.mipmaps=[{data:atlas,width:n,height:2*n},...mips];
    material.map.colorSpace=T.SRGBColorSpace;
    material.map.generateMipmaps=false;
    material.map.minFilter=T.LinearMipmapLinearFilter;
    material.map.magFilter=T.LinearFilter;
    material.map.needsUpdate=true;
    material.alphaTest=.4;
    const geometry=(data:import("./tree-middle.js").Shape,bend:Float32Array)=>{
      const g=new T.BufferGeometry();
      g.setIndex(new T.BufferAttribute(data.index,1));
      g.setAttribute("forgeFlex",new T.BufferAttribute(bend,2));
      for(const k of ["position","color","normal","uv"] as const)g.setAttribute(k,new T.BufferAttribute(data[k],k==="uv"?2:3));
      return g;
    };
    const solid=geometry(shape,flex);
    // A hand-painted design key may span thousands of characters. Append
    // the batch suffix once per design rather than once per instance.
    this.ready.set(key,{midKey:key+"@middle",middle:middle&&geometry(middle,middle.flex),shapeKey:key+"@shape",pictureKey:key+"@picture",solid,material,far:{card,material:cardMaterial(card,this.base,!bare&&redLeaves(atlas))}});
    this.arrived.add(key);
  }
}
