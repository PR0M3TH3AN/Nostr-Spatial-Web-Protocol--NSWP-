import type { Vector3 } from "three";
import type { Forge } from "./forge.js";
import { CoverDrawing, type Sprig } from "./grass-sprigs.js";

export const covers = {
  flowers: {name:"Flower meadow", density:.81, high:.34},
  clover: {name:"White clover", density:1, high:.13},
  reeds: {name:"Reed bank", density:.96, high:2.02},
} as const;
export type Cover = keyof typeof covers;
const cell = 300, limit = 1024;
type Stroke = Map<number,Sprig|undefined>;
const suitable=(kind:Cover,depth:number)=>kind==="reeds" ? depth>0 && depth<=580 : depth<=0;

function random(i:number,j:number,seed:number) {
  let h = Math.imul(i,73856093)+Math.imul(j,19349663)+Math.imul(seed,0x9e3779b1);
  h = Math.imul(h^(h>>>16),0x45d9f3b);
  h = Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

// A local minimum among four neighbours puts single flowers in the
// sward with at least one unflowered plant between adjacent heads.
function flowersHere(i:number,j:number) {
  const rank=random(i,j,509);
  return rank<Math.min(random(i-1,j,509),random(i+1,j,509),random(i,j-1,509),random(i,j+1,509));
}

// The temporary brush never calls change(), reserves a garden slot or adds a mark.
export class GrassCovers {
  selected?: Cover;
  height = 100;
  thickness = 100;
  dryness = 0;
  private readonly roots = new Map<number,Sprig>();
  private readonly undoStack:Stroke[] = [];
  private stroke?:Stroke;
  private queue:{stroke:Stroke; work:Generator<void>}[]=[];
  private last?: [number,number];
  private readonly dirty=new Set<Cover>();
  private season?:number;
  private revision=-1;
  private fitting?:Generator<void>;
  private drawing?:CoverDrawing;
  private stereo=false;
  constructor(private readonly forge:Forge,private readonly changed?:(full:boolean)=>void) {}
  get size(){return this.roots.size;}
  get painting(){return !!this.stroke;}
  get busy(){return !!this.fitting || !!this.queue.length || !!this.dirty.size;}
  get readyDesigns(){return this.drawing?.count??0;}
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
    if(this.fitting || this.queue.length || !work.next().done)this.queue.push({stroke,work});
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
        if(random(i,j,31)>chance*(key==="reeds"?.58+.63*patch:.86+.28*patch) && r>cell)continue;
        const prior=this.roots.get(id);
        if(!prior && this.size>=limit)continue;
        if(b.plan?.roads.has(u,v))continue;
        const y=(b.soil??b.terrain)?.(u,v);
        if(y===undefined || !Number.isFinite(y))continue;
        const depth=b.water.waterLevel(u,v)-y;
        if(!suitable(key,depth))continue;
        const height=high*.01*(key==="reeds"?.62+.43*patch+.32*random(i,j,613):.86+.28*random(i,j,613));
        if(!b.clear(u/1000,y/1000,v/1000,height*cover.high))continue;
        stroke.set(id,prior);
        const dry=dryness>100*(.6*patch+.4*random(i,j,919))?1:0;
        const bloom=key==="reeds"?random(i,j,509)<.56:flowersHere(i,j);
        this.roots.set(id,{kind:key,x:u,z:v,lift:y,height,dry,turn:Math.PI*2*random(i,j,769),
          variation:random(i,j,1087),bloom:Number(bloom)});
        this.dirty.add(key);
        if(prior)this.dirty.add(prior.kind);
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
      const current=this.roots.get(id);
      if(current)this.dirty.add(current.kind);
      if(p) {
        this.dirty.add(p.kind);
        this.roots.set(id,p);
        this.revision=-1;
      } else this.roots.delete(id);
    }
    if(!this.size)this.fitting=undefined;
  }
  cancel() {
    if(this.stroke)this.restore(this.stroke);
    this.stroke=undefined;
  }
  undo(accepted?:()=>void) {
    if(this.stroke)return this.cancel();
    const stroke=this.undoStack.pop();
    if(stroke){this.restore(stroke);accepted?.();}
  }
  clear() {
    this.stroke=undefined;
    this.undoStack.length=this.queue.length=0;
    this.fitting=undefined;
    this.roots.clear();
    this.drawing?.clear();
    this.dirty.clear();
  }
  // Follow committed sculpting and undo. A drowned plant stays in the
  // temporary stroke but is hidden until the bank returns.
  private *refit() {
    const b=this.forge.blockout, moves:[Sprig,number][]=[];
    let n=0;
    for(const p of this.roots.values()) {
      if(++n%32===0)yield;
      const y=(b.soil??b.terrain)?.(p.x,p.z)??NaN;
      const depth=b.water.waterLevel(p.x,p.z)-y;
      const lift=!suitable(p.kind,depth) || b.plan?.roads.has(p.x,p.z)?NaN:y;
      // NaN means hidden. Two hidden roots need no new drawing.
      if(!Object.is(lift,p.lift))moves.push([p,lift]);
    }
    // Publish only a complete survey. An unrelated tile can change the
    // revision without moving a single root under this brush.
    for(const [p,lift] of moves) {
      p.lift=lift;
      this.dirty.add(p.kind);
    }
  }
  view() {
    const b=this.forge.blockout;
    if(!b.planting.grassCover) {
      if(this.busy || this.size)this.clear();
      this.selected=undefined;
      return;
    }
    if(this.size && this.revision!==b.terrainRevision) {
      this.revision=b.terrainRevision;
      // New terrain supersedes unfinished samples, never queued strokes.
      this.fitting=this.refit();
    }
    if(this.fitting || this.queue.length) {
      const wasFull=this.size>=limit, hadUndo=this.canUndo;
      const start=performance.now();
      do {
        if(this.fitting) {
          if(this.fitting.next().done)this.fitting=undefined;
          continue;
        }
        const {work,stroke}=this.queue[0];
        if(work.next().done) {
          this.queue.shift();
          if(!stroke.size && this.queue[0]?.stroke!==stroke) {
            const index=this.undoStack.indexOf(stroke);
            if(index>=0)this.undoStack.splice(index,1);
          }
        }
      } while((this.fitting || this.queue.length) && performance.now()-start<.85);
      const filled=!wasFull && this.size>=limit && !this.painting;
      if(filled || hadUndo!==this.canUndo)this.changed?.(filled);
    }
    if(!this.dirty.size && !this.size)return;
    const season=b.state.paint?.season??0, stereo=!!this.forge.inXR;
    const all=season!==this.season || stereo!==this.stereo;
    if(this.dirty.size || all) {
      this.season=season;
      this.stereo=stereo;
      this.drawing??=new CoverDrawing(this.forge.group,b.wind,limit);
      this.drawing.apply(this.roots.values(),stereo,season,all?undefined:this.dirty);
      this.dirty.clear();
    }
  }
}
