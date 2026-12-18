import { checkLeaves, readBranch, TREE } from "./manifest-tree.js";
import { StreamPressure } from "./stream-pressure.js";
import { footprint, compose, pageTree, readScene, type Scene, type Row } from "./spatial-pages.js";
import { strokeBox } from "./voxel/field.js";
import { MAX_BYTES, checked, checkBudget, fileOf, verify } from "./library.js";
import { entrance } from "./entities.js";
import { decodeSpatial, readExample, decodePages, prepareHosts, readPin, readPins } from "./release.js";
import { readRelease, SPATIAL, TILED, tileBase, unpackPart, type Bounds, type Pin, type Release } from "./release-codec.js";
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
  for(const list of [s.effects,s.zones])for(const a of list??[])touch(a.x,a.z,4000+Math.max(a.w,a.d));
  // Custom specimens are landmarks. Ordinary stands re-seat on the
  // incoming terrain, so a full forest cannot force a whole-world fetch.
  for(const a of s.plants??[])if(a.form)touch(a.x,a.z);
  for(const list of [s.signs,s.lights,s.decals])for(const a of list??[])touch(a.x,a.z);
  for(const asset of s.models??[])for(const a of asset.poses)touch(a.x,a.z,8000);
  return pinned;
}

type Pages=Map<Pin,Stroke[]|Row[]>;
export type Stage={signal:AbortSignal;recipe:Recipe; pages:Pages; changed:Pin[]; ground:number[][]};
const near=48000, retain=64000;
export class BlossomTiles {
  private readonly pins:Pin[];
  private fixed:Set<Pin>;
  private readonly directories:Pin[];
  private readonly total:number;
  private readonly pinnedDirs:Set<Pin>;
  private readonly visited=new Set<Pin>();
  private active:Pages=new Map();
  private pending?:AbortController;
  private query:ReturnType<typeof pageTree>;
  private constructor(readonly index:Release,private base:Recipe,private scene?:Scene,private reader=readPin){
    this.directories=index.format===TREE?index.parts.slice(1):[];
    this.pins=this.directories.length?[]:index.parts.slice(1);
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

  get bundled(){return this.reader===readExample;}
  static async example(){
    const response=await fetch("/bellwater640/index.json",{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error("Bellwater index unavailable.");
    return BlossomTiles.start(await response.json(),true);
  }
  static async start(input:Release,example=false){
    const index=readRelease(input);
    if(index.format!==TILED&&index.format!==SPATIAL&&index.format!==TREE)throw Error("Expected a tiled release.");
    if(!example)await prepareHosts();
    const first=index.parts[0],reader=example?readExample:readPin;
    const value=await unpackPart(first,await reader(first));
    const scene=index.format!==TILED?readScene(value,index.info.seed):undefined;
    if(index.format===TREE && scene?.work===undefined)throw Error("Missing regional budget.");
    const base=scene?.base??tileBase(index.info,value);
    if(scene&&base.edits.length+index.parts.slice(1).reduce((n,p)=>n+p.region!.count,0)!==index.info.count)
      throw Error("Incomplete regional index.");
    const stream=new BlossomTiles(index,base,scene,reader);
    const spawn=entrance(base.studio?.entities);
    const stage=await stream.stage({x:spawn.x/1000,z:spawn.z/1000});
    stream.commit(stage!);
    return {stream,recipe:stage!.recipe,info:index.info};
  }

  get stats(){
    let bytes=0;
    for(const p of this.active.keys())bytes+=p.decoded;
    return {...(this.spatial?{reachMm:this.pressure.reach,holdMm:this.pressure.hold}:{}),reads:this.reads,readBytes:this.readBytes,failures:this.failures,readMs:this.readMs,resident:this.active.size,total:this.total,branches:this.directories.length,branchReads:this.branchReads,bytes,pinned:this.fixed.size};
  }
  readonly pressure=new StreamPressure();
  draftKey(prefix:string){return prefix+"regions:"+this.index.info.root+":";}
  get spatial(){return !!this.scene;}
  get nextId(){return this.scene?.next??0;}
  editing=false;
  overlay:Stroke[]=[];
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
    if(this.scene?.work!==undefined && checkBudget({...this.base,edits:strokes})+this.scene.work>600_000_000)
      throw Error("This landscape exceeds the alpha sculpting budget.");
    const prior=this.index.parts.reduce((sum,p)=>sum+(p.subtree?.decoded??p.decoded),0);
    const extra=new TextEncoder().encode(JSON.stringify(strokes.map(s=>["edits",s.id,s]))).length;
    if(prior + extra > MAX_BYTES-4096)throw Error("Regional draft is full. Save a full copy before continuing.");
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
  async stage(focus?:Focus,sweep?:Stroke):Promise<Stage|undefined>{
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
    const wanted=this.pins.filter(p=>this.fixed.has(p)||found.has(p)&&dist(p)<=(this.active.has(p)?hold:reach));
    if(sweep)for(const p of [...this.active.keys(),...this.query(sweepBounds(sweep))])if(!wanted.includes(p))wanted.push(p);
    const missing=wanted.filter(p=>!this.active.has(p)).sort((a,b)=>dist(a)-dist(b));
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
      missing.forEach((p,i)=>pages.set(p,decoded[i]));
    }
    for(const p of wanted)if(!pages.has(p))pages.set(p,this.active.get(p)!);
    const recipe=this.scene?compose(this.scene,pages as Map<Pin,Row[]>,pages.size===this.total):
      {...this.base,edits:[...(pages as Map<Pin,Stroke[]>).values()].flat().sort((a,b)=>a.id-b.id)};
    const edits=recipe.edits;
    for(let i=1;i<edits.length;i++)if(edits[i-1].id===edits[i].id)throw Error("Duplicate tile edit.");
    checkBudget(recipe);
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
        key==="marks"&&(v.facing||["pond","river","road","drain"].includes(v.kind)));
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
