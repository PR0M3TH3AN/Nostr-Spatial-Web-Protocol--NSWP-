import type { Camera, Vector3 } from "three";
import type { Forge } from "./forge.js";
import { Planting } from "./planting.js";
import { original } from "./catalog.js";
import { plants, designHeight, woods } from "./tree-design.js";
import type { Garden } from "./growth.js";
import type { Plant } from "./voxel/studio.js";

// The same entries are used for the tile, for the brush and by the plant
// worker. A preview has a separate renderer and its own private slot names.
export const covers = {
  flowers: {name:"Flower meadow", mix:[[113,76],[121,16],[122,8]], density:.58},
  clover: {name:"White clover", mix:[[487,100]], density:.97},
  reeds: {name:"Reed bank", mix:woods["Reed bank"], density:.33},
} as const;
export type Cover = keyof typeof covers;
const cell = 300, limit = 1024;
type Stroke = Map<number,Plant|undefined>;

function random(i:number,j:number,seed:number) {
  let h = Math.imul(i,73856093)+Math.imul(j,19349663)+Math.imul(seed,0x9e3779b1);
  h = Math.imul(h^(h>>>16),0x45d9f3b);
  h = Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

// This is deliberately outside Studio, including while the brush is down.
// Ending a stroke never calls change(), reserves a saved slot or adds a mark.
export class GrassCovers {
  selected?: Cover;
  height = 100;
  thickness = 100;
  dryness = 0;
  // One private slot per species and condition. Dryness controls how many
  // plants have dried, so varying it cannot grow 101 designs per species.
  private readonly garden:Garden = {};
  private readonly slots=new Map<number,typeof plants[number]>();
  private slot(model:number,dry:boolean) {
    const id=2*model+Number(dry);
    let kind=this.slots.get(id);
    if(!kind) {
      kind=plants[this.slots.size];
      this.slots.set(id,kind);
      this.garden[kind]={model,height:designHeight(model),fixed:1,...(dry?{autumn:100}:{})};
    }
    return kind;
  }
  // Wrist pictures are square. Keep the plants' proportions when using a
  // wide mix portrait, and reuse the canvas between picture updates.
  private readonly tiles=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();
  tile(source:HTMLCanvasElement|null) {
    if(!source || !this.forge.inXR)return source;
    let square=this.tiles.get(source);
    if(!square) {
      square=document.createElement("canvas");
      square.width=square.height=source.height;
      this.tiles.set(source,square);
    }
    square.getContext("2d")!.drawImage(source,(source.height-source.width)/2,0);
    return square;
  }
  private readonly roots = new Map<number,Plant>();
  private readonly undoStack:Stroke[] = [];
  private stroke?:Stroke;
  private queue:{stroke:Stroke; work:Generator<void>}[]=[];
  private last?: [number,number];
  private dirty = false;
  private season?:number;
  private revision=-1;
  private drawing?: Planting;
  constructor(private readonly forge:Forge,private readonly changed?:(full:boolean)=>void) {}
  get size(){return this.roots.size;}
  get painting(){return !!this.stroke;}
  get busy(){
    const trees = this.drawing?.generated;
    return !!this.queue.length || this.dirty || !!trees && (trees.taking || !!trees.arrived.size);
  }
  get readyDesigns(){return this.drawing?.generated.ready.size ?? 0;}
  get canUndo(){return !!this.undoStack.length;}
  choose(key:Cover) {
    this.cancel();
    this.selected=key;
  }
  begin(at:Vector3) {
    const b=this.forge.blockout;
    if(!this.selected || !b.plantBrush || !b.planting.grassCover) return false;
    if(!this.size)this.revision=b.terrainRevision;
    this.stroke=new Map();
    this.last=undefined;
    this.move(at);
    return true;
  }
  move(at:Vector3) {
    const b=this.forge.blockout, key=this.selected, stroke=this.stroke;
    if(!key || !stroke || !b.planting.grassCover)return;
    const x=Math.round(at.x*1000), z=Math.round(at.z*1000), r=b.plantRadius;
    if(this.last && Math.hypot(x-this.last[0],z-this.last[1])<Math.min(225,r*.32))return;
    this.last=[x,z];
    // Show a small dab immediately. Larger sweeps finish in order over
    // later frames, including when the pointer has already been released.
    const work=this.dab(stroke,key,x,z,r,this.height,this.thickness,this.dryness);
    if(this.queue.length || !work.next().done)this.queue.push({stroke,work});
  }
  private *dab(stroke:Stroke,key:Cover,x:number,z:number,r:number,high:number,thick:number,dryness:number) {
    const b=this.forge.blockout,cover=covers[key], chance=cover.density*thick/100;
    let cells=0;
    // Stable jitter and small islands. Passing over a spot twice must not
    // make another clover at the same point. Repainting replaces that cell.
    for(let j=Math.floor((z-r)/cell);j<=Math.floor((z+r)/cell);j++) {
      for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++) {
        if(++cells%32===0)yield;
        const id=i*4096+j;
        if(stroke.has(id))continue;
        const u=Math.round(cell*(i+.12+.76*random(i,j,23)));
        const v=Math.round(cell*(j+.12+.76*random(i,j,97)));
        if((u-x)**2+(v-z)**2>r*r || Math.max(Math.abs(u),Math.abs(v))>b.halfExtent)continue;
        const patch=random(Math.floor(i/4),Math.floor(j/4),137);
        if(random(i,j,31)>chance*(.8+.4*patch) && r>cell)continue;
        const prior=this.roots.get(id);
        if(!prior && this.size>=limit)continue;
        if(b.plan?.roads.has(u,v))continue;
        const y=(b.soil??b.terrain)?.(u,v);
        if(y===undefined || !Number.isFinite(y))continue;
        const depth=b.water.waterLevel(u,v)-y;
        if(depth>(key==="reeds"?260:0))continue;
        let choice=100*random(i,j,509);
        // Common reed in shallow water. The shorter grasses stay on land.
        const model=key==="reeds" && depth>0 ? 142 :
          (cover.mix.find(([,weight])=>(choice-=weight)<=0)??cover.mix[0])[0];
        const scale=Math.round(high*(.86+.28*random(i,j,613)));
        const height=designHeight(model);
        if(!b.clear(u/1000,y/1000,v/1000,scale*height/10000))continue;
        stroke.set(id,prior);
        const dry=dryness>100*(.6*patch+.4*random(i,j,919));
        this.roots.set(id,{kind:this.slot(model,dry),x:u,z:v,lift:y,scale,turn:Math.floor(360*random(i,j,769))});
        this.dirty=true;
      }
    }
  }
  end() {
    if(this.stroke && (this.stroke.size || this.queue.some(q=>q.stroke===this.stroke))) {
      this.undoStack.push(this.stroke);
      if(this.undoStack.length>64)this.undoStack.shift();
    }
    this.stroke=undefined;
    this.changed?.(this.size>=limit);
  }
  private restore(stroke:Stroke) {
    this.queue=this.queue.filter(q=>q.stroke!==stroke);
    for(const [id,p] of stroke) {
      if(p) {
        this.roots.set(id,p);
        this.revision=-1;
      } else this.roots.delete(id);
    }
    this.dirty=true;
  }
  cancel() {
    if(this.stroke)this.restore(this.stroke);
    this.stroke=undefined;
  }
  undo() {
    if(this.stroke)return this.cancel();
    const stroke=this.undoStack.pop();
    if(stroke)this.restore(stroke);
  }
  clear() {
    this.stroke=undefined;
    this.undoStack.length=this.queue.length=0;
    this.roots.clear();
    this.drawing?.apply([],undefined,original,()=>true);
    this.dirty=false;
  }
  // Follow committed sculpting and undo. A drowned plant stays in the
  // temporary stroke but is omitted by prepareRoots until the bank returns.
  private *refit(revision:number) {
    const b=this.forge.blockout;
    let n=0;
    for(const p of this.roots.values()) {
      if(++n%32===0)yield;
      if(revision!==b.terrainRevision)return;
      const y=(b.soil??b.terrain)?.(p.x,p.z)??NaN;
      const depth=b.water.waterLevel(p.x,p.z)-y;
      const tolerance=this.garden[p.kind]?.model===142?260:0;
      p.lift=depth>tolerance || b.plan?.roads.has(p.x,p.z)?NaN:y;
    }
    this.dirty=true;
  }
  view(eye:Vector3,dt:number,camera?:Camera|null) {
    const b=this.forge.blockout;
    if(!b.planting.grassCover) {
      if(this.dirty || this.size || this.queue.length)this.clear();
      this.selected=undefined;
      return;
    }
    if(this.size && this.revision!==b.terrainRevision) {
      this.revision=b.terrainRevision;
      this.queue.unshift({stroke:new Map(),work:this.refit(this.revision)});
    }
    if(this.queue.length) {
      const wasFull=this.size>=limit, hadUndo=this.canUndo;
      const start=performance.now();
      do {
        const {work,stroke}=this.queue[0];
        if(work.next().done) {
          this.queue.shift();
          if(!stroke.size && this.queue[0]?.stroke!==stroke) {
            const index=this.undoStack.indexOf(stroke);
            if(index>=0)this.undoStack.splice(index,1);
          }
        }
      } while(this.queue.length && performance.now()-start<.85);
      const filled=!wasFull && this.size>=limit && !this.painting;
      if(filled || hadUndo!==this.canUndo)this.changed?.(filled);
    }
    if(!this.dirty && !this.size)return;
    const paint=b.state.paint??original;
    this.drawing??=new Planting(this.forge.group,b.wind,eye);
    // The cheap path for library plants uses their own generated pictures.
    this.drawing.lowPoly=!!this.forge.inXR;
    if(this.dirty || paint.season!==this.season) {
      this.season=paint.season;
      this.drawing.apply([...this.roots.values()],undefined,{...paint,garden:this.garden},()=>true,undefined,undefined,b.maxHeightM);
      this.dirty=false;
    }
    if(this.size)this.drawing.viewer(eye.x,eye.z,this.forge.view.active,eye.y,eye,dt,camera);
  }
}
