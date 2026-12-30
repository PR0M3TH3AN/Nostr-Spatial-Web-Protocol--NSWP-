import type { NostrEvent } from "@nswp/core";
import { restoreOrder } from "./page-order.js";
import { read as readHorizon, type Horizon } from "./horizon.js";
import { budgetPages, layerReach, streamOrder } from "./stream-layers.js";
import { checkLeaves, readBranch, TREE, LAYERED } from "./manifest-tree.js";
import { StreamPressure } from "./stream-pressure.js";
import { forPoses, readDefinition, footprint, compose, pageTree, type Scene, type Row } from "./spatial-pages.js";
import { strokeBox } from "./voxel/field.js";
import { MAX_BYTES, checked, checkBudget, countWork, READ_BUDGET, sculptBudget, SCULPT_BUDGET, SCULPT_LIMIT, fileOf, verify } from "./library.js";
import { entrance } from "./entities.js";
import { testMaps, type TestMap } from "./test-maps.js";
import { decodeSpatial, readExample, decodePages, prepareHosts, readPin, readPins } from "./release.js";
import { decodeScene, readRelease, SPATIAL, TILED, tileBase, unpackPart, type Bounds, type Pin, type Release } from "./release-codec.js";
import { toPlan } from "./voxel/frame.js";
import { LIMITS, type Recipe, type Stroke } from "./voxel/recipe.js";
import type { Focus } from "./voxel/residency.js";

// Distances to the entire swept gesture, never just the file's owning cell.
function distance(p:Pin,x:number,z:number){
  const [a,b,c,d]=p.region!.bounds;
  return Math.max(0,a-x,b-z,x-c,z-d);
}

// Reuse the same halo for unresolved directories, loaded leaves and the
// contact check before committing a gesture. A mismatch could skip a page.
function sweepBounds(s:Stroke):Bounds{
  const [x,,z,u,,v]=strokeBox(s),h=8000;
  return [x-h,z-h,u+h,v+h];
}
function touches(p:Pin,[x,z,u,v]:Bounds){
  const [w,n,e,a]=p.region!.bounds;
  return w<=u&&e>=x&&n<=v&&a>=z;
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
  for(const a of s.zones??[])touch(a.x,a.z,4000+Math.max(a.w,a.d));
  for(const a of s.effects??[]){
    const points=[[a.x,a.z]];
    if(a.track)for(const k of [a.track,...(a.track.keys??[])])points.push([a.x+k.dx,a.z+k.dz]);
    for(const q of [a.end,a.second,...(a.path??[])])if(q)points.push([a.x+q[0],a.z+q[2]]);
    box(points,4000+Math.max(a.w,a.d));
  }
  // Custom specimens are landmarks. Ordinary stands re-seat on the
  // incoming terrain, so a full forest cannot force a whole-world fetch.
  for(const a of s.plants??[])if(a.form)touch(a.x,a.z);
  for(const list of [s.signs,s.lights,s.decals])for(const a of list??[])touch(a.x,a.z);
  for(const asset of s.models??[])for(const a of asset.poses){
    const points=[[a.x,a.z]];
    if(a.track)for(const k of [a.track,...(a.track.keys??[])])points.push([a.x+k.dx,a.z+k.dz]);
    box(points,Math.max(8000,Math.ceil(16000*a.scale/100)));
  }
  return pinned;
}

type Pages=Map<Pin,Stroke[]|Row[]>;
export type Stage={signal:AbortSignal;recipe:Recipe; pages:Pages; changed:Pin[]; ground:number[][]};
const near=48000, retain=64000;
export class BlossomTiles {
  private readonly pins:Pin[];
  private readonly assets:Pin[];
  private readonly versions=new Map<string,ReturnType<typeof readDefinition>>();
  private fixed:Set<Pin>;
  private readonly directories:Pin[];
  private readonly total:number;
  private readonly pinnedDirs:Set<Pin>;
  private readonly visited=new Set<Pin>();
  private active:Pages=new Map();
  get activePages():ReadonlyMap<Pin,Stroke[]|Row[]>{return this.active;}
  private pending?:AbortController;
  private query:ReturnType<typeof pageTree>;
  private readonly reservedWork?:number;
  private constructor(readonly index:Release,private base:Recipe,private scene?:Scene,private reader=readPin,readonly horizon?:Horizon){
    // Credit only verified base strokes. Unseen legacy pages retain their
    // full signed reservation until the whole world is assembled.
    if(scene?.work!==undefined)this.reservedWork=scene.surfaceWork || scene.stripWork ? scene.work
      : scene.work-checkBudget(base,scene.columnWork?"columns":"volume")+sculptBudget(base);
    this.assets=index.parts.filter(p=>p.slot==="asset");
    this.directories=index.parts.filter(p=>p.slot==="branch");
    this.pins=index.parts.filter(p=>p.slot==="tile");
    this.total=this.directories.length?this.directories.reduce((n,p)=>n+p.subtree!.leaves,0):this.pins.length;
    this.pinnedDirs=supports(base,this.directories);
    // Older scenes had no aggregate work reservation. Validate those in full.
    this.fixed=scene && scene.work===undefined ? new Set(this.pins) : supports(base,this.pins);
    this.query=pageTree(this.pins);
  }

  // Verified directory entries are tiny and bounded. Keep those descriptors
  // (including approved URLs for later publication) when evicting row data.
  get allPins(){return this.directories.length?[...this.index.parts,...this.pins]:this.index.parts;}
  private branchReads=0;
  private async discover(focus:Focus|undefined,sweep:Stroke|undefined,signal:AbortSignal){
    const box=sweep?sweepBounds(sweep):undefined;
    const missing=this.directories.filter(p=>{
      if(this.visited.has(p))return false;
      if(!focus || this.pinnedDirs.has(p) || distance(p,focus.x*1000,focus.z*1000)<=this.pressure.reach)return true;
      return box && touches(p,box);
    });
    if(!missing.length)return;
    const bodies=await readPins(missing,signal,this.reader);
    const leaves:Pin[]=[];
    for(const [i,p] of missing.entries()){
      signal.throwIfAborted();
      leaves.push(...readBranch(p,await unpackPart(p,bodies[i])));
    }
    signal.throwIfAborted();
    checkLeaves(this.index.parts,[...this.pins,...leaves]);
    this.pins.push(...leaves);
    for(const p of missing)this.visited.add(p);
    this.fixed=supports(this.base,this.pins);
    this.query=pageTree(this.pins);
    this.branchReads+=missing.length;
    this.readBytes+=bodies.reduce((n,b)=>n+b.length,0);
  }

  get bundled(){return Object.values(readExample).includes(this.reader);}
  static async example(map:TestMap="bellwater640",signal?:AbortSignal){
    const timeout=AbortSignal.timeout(8000);
    const response=await fetch("/"+map+"/index.json",{credentials:"omit",redirect:"error",signal:signal?AbortSignal.any([signal,timeout]):timeout});
    if(!response.ok)throw Error(testMaps[map].name+" is unavailable.");
    const index=await response.json();
    signal?.throwIfAborted();
    const doc=await BlossomTiles.start(index,map,signal);
    doc.stream.map=map;
    return doc;
  }
  static async start(input:Release,example:boolean|TestMap=false,signal?:AbortSignal,landing?:{x:number;z:number}){
    const index=readRelease(input);
    if(index.format!==TILED&&index.format!==SPATIAL&&index.format!==TREE&&index.format!==LAYERED)throw Error("Expected a tiled release.");
    if(!example)await prepareHosts();
    const first=index.parts[0],reader=example?readExample[example===true?"bellwater640":example]:readPin;
    const horizonPin=index.parts.find(p=>p.slot==="horizon");
    const required=[first,...index.parts.filter(p=>p.slot==="system"||p.slot==="horizon")];
    // The skyline is derived art. A missing copy must not trap the visitor
    // outside an otherwise valid world. Publication still checks every file.
    const bodies=await readPins(required,signal,async(p,signal)=>{
      if(p!==horizonPin)return reader(p,signal);
      try{return await reader(p,signal);}
      catch{return new Uint8Array();}
    });
    const payloads=[];
    let horizon:Horizon|undefined;
    for(const [i,p] of required.entries()){
      if(p!==horizonPin)payloads.push(await unpackPart(p,bodies[i]));
      else if(bodies[i].length){
        try{horizon=readHorizon(await unpackPart(p,bodies[i]));}
        catch{/* Never draw invalid derived data. */}
      }
    }
    const value=payloads[0];
    const scene=index.format!==TILED?decodeScene(index,value,payloads.slice(1)):undefined;
    const base=scene?.base??tileBase(index.info,value);
    if(scene&&base.edits.length+index.parts.slice(1).reduce((n,p)=>n+(p.region?.count??0),0)!==index.info.count)
      throw Error("Incomplete regional index.");
    const stream=new BlossomTiles(index,base,scene,reader,horizon);
    stream.readBytes=bodies.slice(1).reduce((n,b)=>n+b.length,0);
    if(horizonPin && !horizon)stream.failures++;
    const spawn=entrance(base.studio?.entities);
    signal?.throwIfAborted();
    const stop=()=>stream.cancel();
    signal?.addEventListener("abort",stop,{once:true});
    const stage=await stream.stage(landing??{x:spawn.x/1000,z:spawn.z/1000}).finally(()=>signal?.removeEventListener("abort",stop));
    signal?.throwIfAborted();
    stream.commit(stage!);
    return {stream,recipe:stage!.recipe,info:index.info};
  }

  // The catalog is bounded to eight versions. Keep verified definitions
  // across evictions, never expose a new placement before its model checks.
  private async resolveModels(pages:Map<Pin,Row[]>,signal:AbortSignal){
    const needed=forPoses(this.scene!,pages).filter(({entry})=>!this.versions.has(entry.hash));
    if(!needed.length)return;
    try{
      const pins=needed.map(({i})=>this.assets[i]);
      const bodies=await readPins(pins,signal,this.reader);
      for(const [i,{entry}] of needed.entries()){
        const model=readDefinition(entry,await unpackPart(pins[i],bodies[i]));
        signal.throwIfAborted();
        this.versions.set(entry.hash,model);
        this.readBytes+=pins[i].bytes;
      }
    }catch(error){
      if(!signal.aborted)this.failures++;
      throw error;
    }
  }

  get stats(){
    let bytes=this.index.parts.reduce((n,p)=>n+(p.slot==="system"||p.slot==="horizon" && this.horizon?p.decoded:0),0);
    const layers:Record<string,number>={},layerBytes:Record<string,number>={};
    for(const p of this.active.keys()){
      bytes+=p.decoded;
      const key=p.region!.layer??"mixed";
      layers[key]=(layers[key]??0)+1;
      layerBytes[key]=(layerBytes[key]??0)+p.decoded;
    }
    for(const [i,a] of (this.scene?.assets??[]).entries())if(this.versions.has(a.hash))bytes+=this.assets[i].decoded;
    return {...(this.spatial?{layers,layerBytes,systems:this.index.parts.flatMap(p=>p.system?[p.system]:[]),versions:this.versions.size,reachMm:this.pressure.reach,holdMm:this.pressure.hold}:{}),reads:this.reads,readBytes:this.readBytes,failures:this.failures,readMs:this.readMs,resident:this.active.size,total:this.total,branches:this.directories.length,branchReads:this.branchReads,bytes,pinned:this.fixed.size};
  }
  readonly pressure=new StreamPressure();
  /** Which of our own maps it is, however much was built on it since. */
  map?:TestMap;
  /** The post it was opened from, and whether that is kept beside the strokes. */
  post?:NostrEvent;
  // Beside which strokes the post is kept: after signing in they may go to the account's, and it has to stand there too.
  postKept="";
  /** Whose place on this device the strokes on screen are kept in, from when the tools came out. Signing in alone doesn't change it. */
  home?:string;
  /** What stands there, as this tab last read or wrote it. */
  stands="[]";
  draftKey(prefix:string){return prefix+"regions:"+this.index.info.root+":";}
  get spatial(){return !!this.scene;}
  get nextId(){return this.scene?.next??0;}
  editing=false;
  overlay:Stroke[]=[];
  // Count unloaded pages too when warning the author during a gesture.
  sculptWork(current:Recipe){
    return this.reservedWork===undefined ? countWork(current)
      : this.reservedWork + countWork({...this.base,edits:this.overlay},this.scene?.stripWork?"strip":"surface");
  }
  // A brush crossing a corner must see every contributor within its sweep,
  // including neighbours supplying normals, smooth samples and bank heights.
  covers(s:Stroke){
    const box=sweepBounds(s);
    return !this.directories.some(p=>!this.visited.has(p)&&touches(p,box)) &&
      this.query(box).every(p=>this.active.has(p));
  }
  checkOverlay(strokes:Stroke[]){
    if(!strokes.length)return;
    if(strokes[0].id<this.nextId||strokes.length+this.index.info.count>LIMITS.strokes)
      throw Error("Invalid regional edit history.");
    // Reserve work for the entire signed revision, including unloaded pages.
    const strip=this.scene?.stripWork;
    if(this.reservedWork!==undefined && countWork({...this.base,edits:strokes},strip?"strip":"surface")+this.reservedWork>(strip?READ_BUDGET:SCULPT_BUDGET))
      throw Error(SCULPT_LIMIT);
    const prior=this.index.parts.reduce((sum,p)=>sum+(p.subtree?.decoded??p.decoded),0);
    const extra=new TextEncoder().encode(JSON.stringify(strokes.map(s=>["edits",s.id,s]))).length;
    if(prior + extra > MAX_BYTES-4096)throw Error("No more strokes fit on this shared world. Save a full copy to go on.");
  }
  withOverlay(source:Recipe,strokes=this.overlay){
    if(!Array.isArray(strokes))throw Error("Invalid regional strokes.");
    if(!strokes.length)return source;
    this.checkOverlay(strokes);
    const recipe=checked({...source,edits:[...source.edits,...strokes]});
    if(recipe.edits.length!==source.edits.length+strokes.length)throw Error("Invalid regional strokes.");
    return recipe;
  }
  covered(x:number,z:number){
    return this.directories.every(p=>this.visited.has(p)||distance(p,x*1000,z*1000)>4000) &&
      this.pins.every(p=>this.active.has(p)||distance(p,x*1000,z*1000)>4000);
  }
  cancel(){this.pending?.abort();}
  async stage(focus?:Focus,sweep?:Stroke,retainActive=false):Promise<Stage|undefined>{
    this.cancel();
    const request=this.pending=new AbortController();
    if(this.visited.size<this.directories.length){
      try{await this.discover(focus,sweep,request.signal);}
      catch(error){
        if(!request.signal.aborted)this.failures++;
        throw error;
      }
      request.signal.throwIfAborted();
    }
    const dist=(p:Pin)=>focus?distance(p,focus.x*1000,focus.z*1000):0;
    const reach=this.scene?this.pressure.reach:near,hold=this.scene?this.pressure.hold:retain;
    const x=(focus?.x??0)*1000,z=(focus?.z??0)*1000;
    const found=new Set(focus?this.query([x-hold,z-hold,x+hold,z+hold]):this.pins);
    const candidates=this.pins.filter(p=>{
      if(this.fixed.has(p)||!focus||(retainActive && this.active.has(p)))return true;
      const radius=layerReach(reach,p.region!.layer)+(this.active.has(p)?hold-reach:0);
      return found.has(p)&&dist(p)<=radius;
    });
    const wanted=focus && this.spatial && !this.editing && !sweep
      ? budgetPages(candidates,reach,dist,p=>this.fixed.has(p)||(retainActive && this.active.has(p)))
      : candidates;
    if(sweep)for(const p of [...this.active.keys(),...this.query(sweepBounds(sweep))])if(!wanted.includes(p))wanted.push(p);
    // Never queue optional outer-ring detail ahead of foot support.
    const rank=(p:Pin)=>dist(p)<=4000?-1:streamOrder(p.region!.layer);
    const missing=wanted.filter(p=>!this.active.has(p)).sort((a,b)=>rank(a)-rank(b)||dist(a)-dist(b));
    const changed=missing.concat([...this.active.keys()].filter(p=>!wanted.includes(p)));
    if(!changed.length && focus && this.started)return;
    const pages:Pages=new Map();
    if(missing.length){
      const start=performance.now();
      const bodies=await readPins(missing,request.signal,this.reader).catch(error=>{
        if(!request.signal.aborted)this.failures++;
        throw error;
      });
      this.readMs=Math.round(performance.now()-start);
      this.reads+=bodies.length;
      this.readBytes+=bodies.reduce((n,b)=>n+b.length,0);
      request.signal.throwIfAborted();
      const decoded=this.scene?await decodeSpatial(missing,bodies):await decodePages(this.base.seed,missing,bodies);
      request.signal.throwIfAborted();
      missing.forEach((p,i)=>pages.set(p,this.scene?restoreOrder(this.scene.order,p,decoded[i] as Row[]):decoded[i]));
    }
    for(const p of wanted)if(!pages.has(p))pages.set(p,this.active.get(p)!);
    if(this.assets.length){
      await this.resolveModels(pages as Map<Pin,Row[]>,request.signal);
      request.signal.throwIfAborted();
    }
    const recipe=this.scene?compose(this.scene,pages as Map<Pin,Row[]>,pages.size===this.total,this.versions):
      {...this.base,edits:[...(pages as Map<Pin,Stroke[]>).values()].flat().sort((a,b)=>a.id-b.id)};
    const edits=recipe.edits;
    for(let i=1;i<edits.length;i++)if(edits[i-1].id===edits[i].id)throw Error("Duplicate tile edit.");
    checkBudget(recipe,"strip",READ_BUDGET);
    if(pages.size===this.total){
      fileOf(await verify(this.index.info,recipe));
      request.signal.throwIfAborted();
    }
    // Forests and props can cover much more area than the actual cuts.
    // Only invalidate columns intersecting a changed ground contributor.
    const ground:number[][]=[];
    for(const p of changed){
      if(!this.scene){ground.push(p.region!.bounds);continue;}
      const rows=(pages.get(p)??this.active.get(p)) as Row[];
      const dirty=rows.filter(([key,,v])=>key==="edits"||key==="blocks"||
        key==="marks"&&(v.facing||["pond","river","road","unroad","drain"].includes(v.kind)));
      if(!dirty.length)continue;
      if(dirty.length>32)ground.push(footprint(dirty));
      else for(const row of dirty)ground.push(footprint([row]));
    }
    return {pages,recipe:this.withOverlay(recipe),changed,ground,signal:request.signal};
  }
  private started=false;
  private reads=0;
  private readBytes=0;
  private failures=0;
  private readMs=0;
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
