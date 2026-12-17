import { checkBudget, fileOf, verify } from "./library.js";
import { entrance } from "./entities.js";
import { decodePages, prepareHosts, readPin, readPins } from "./release.js";
import { readRelease, TILED, tileBase, unpackPart, type Pin, type Release } from "./release-codec.js";
import { toPlan } from "./voxel/frame.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Focus } from "./voxel/residency.js";

// Distances to the entire swept gesture, never just the file's owning cell.
function distance(p:Pin,x:number,z:number){
  const [a,b,c,d]=p.region!.bounds;
  return Math.max(0,a-x,b-z,x-c,z-d);
}

// The global scene keeps interacting with the same ground regardless of the
// camera. Include both ends of a river, rotated buildings and root probes.
// Scan the small signed index once per visit, never per animation frame.
function supports(base:Recipe, pages:Pin[]){
  const pinned=new Set<Pin>();
  const touch=(x:number,z:number,r=2000)=>{
    for(const p of pages)if(distance(p,x,z)<=r)pinned.add(p);
  };
  const box=(points:number[][],margin:number)=>{
    const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
    const a=Math.min(...xs),b=Math.min(...zs),c=Math.max(...xs),d=Math.max(...zs);
    for(const p of pages){
      const [w,n,e,s]=p.region!.bounds;
      if(w<=c+margin && n<=d+margin && e>=a-margin && s>=b-margin)pinned.add(p);
    }
  };
  touch(0,0,10000); // fallback landings
  const s=base.studio;
  if(!s)return pinned;
  for(const b of s.blocks){
    const points=b.sketch?.points??[[0,0],[b.w,0],[0,b.d],[b.w,b.d]];
    box(points.map(([u,v])=>{
      const {x,z}=toPlan(b.frame,b.x+u,b.z+v);
      return [x,z];
    }),4000+(b.blend??0)+(b.sketch?.width??0));
  }
  for(const m of s.marks??[]){
    if(["pond","river","road"].includes(m.kind))box(m.points,m.radius+8000);
    for(const e of m.falls?.edits??[])if(e.x!==undefined)touch(e.x,e.z!);
  }
  for(const list of [s.effects,s.zones])for(const a of list??[])touch(a.x,a.z,4000+Math.max(a.w,a.d));
  // Custom specimens are landmarks. Ordinary stands re-seat on the
  // incoming terrain, so a full forest cannot force a whole-world fetch.
  for(const a of s.plants??[])if(a.form)touch(a.x,a.z);
  for(const list of [s.signs,s.lights,s.decals])for(const a of list??[])touch(a.x,a.z);
  for(const asset of s.models??[])for(const a of asset.poses)touch(a.x,a.z,8000);
  return pinned;
}

type Pages=Map<Pin,Stroke[]>;
export type Stage={signal:AbortSignal;recipe:Recipe; pages:Pages; changed:Pin[]};
const near=48000, retain=64000;
export class BlossomTiles {
  private readonly pins:Pin[];
  private readonly fixed:Set<Pin>;
  private active:Pages=new Map();
  private pending?:AbortController;
  private constructor(readonly index:Release,private base:Recipe){
    this.pins=index.parts.slice(1);
    this.fixed=supports(base,this.pins);
  }

  static async start(input:Release){
    const index=readRelease(input);
    if(index.format!==TILED)throw Error("Expected a tiled release.");
    await prepareHosts();
    const first=index.parts[0];
    const base=tileBase(index.info,await unpackPart(first,await readPin(first)));
    const stream=new BlossomTiles(index,base);
    const spawn=entrance(base.studio?.entities);
    const stage=await stream.stage({x:spawn.x/1000,z:spawn.z/1000});
    stream.commit(stage!);
    return {stream,recipe:stage!.recipe,info:index.info};
  }

  get stats(){
    let bytes=0;
    for(const p of this.active.keys())bytes+=p.decoded;
    return {resident:this.active.size,total:this.pins.length,bytes,pinned:this.fixed.size};
  }
  covered(x:number,z:number){
    return this.pins.every(p=>this.active.has(p)||distance(p,x*1000,z*1000)>4000);
  }
  cancel(){this.pending?.abort();}
  async stage(focus?:Focus):Promise<Stage|undefined>{
    this.cancel();
    const request=this.pending=new AbortController();
    const dist=(p:Pin)=>focus?distance(p,focus.x*1000,focus.z*1000):0;
    const wanted=this.pins.filter(p=>this.fixed.has(p)||dist(p)<=(this.active.has(p)?retain:near));
    const missing=wanted.filter(p=>!this.active.has(p)).sort((a,b)=>dist(a)-dist(b));
    const changed=missing.concat([...this.active.keys()].filter(p=>!wanted.includes(p)));
    if(!changed.length && focus && this.started)return;
    const pages:Pages=new Map();
    if(missing.length){
      const bodies=await readPins(missing,request.signal);
      request.signal.throwIfAborted();
      const decoded=await decodePages(this.base.seed,missing,bodies);
      request.signal.throwIfAborted();
      missing.forEach((p,i)=>pages.set(p,decoded[i]));
    }
    for(const p of wanted)if(!pages.has(p))pages.set(p,this.active.get(p)!);
    const edits=[...pages.values()].flat().sort((a,b)=>a.id-b.id);
    for(let i=1;i<edits.length;i++)if(edits[i-1].id===edits[i].id)throw Error("Duplicate tile edit.");
    const recipe={...this.base,edits};
    checkBudget(recipe);
    if(pages.size===this.pins.length){
      fileOf(await verify(this.index.info,recipe));
      request.signal.throwIfAborted();
    }
    return {pages,recipe,changed,signal:request.signal};
  }
  private started=false;
  commit(stage:Stage){
    stage.signal.throwIfAborted();
    this.active=stage.pages;
    this.started=true;
  }
  // Editorial changes, export, co-op and history always use one complete,
  // verified revision. Reuse the resident files when switching from play.
  async editable(){
    const full=await this.stage();
    return full!.recipe;
  }
}
