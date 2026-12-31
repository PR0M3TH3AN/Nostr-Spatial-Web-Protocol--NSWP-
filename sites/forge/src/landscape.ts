import {specimenKey} from "./voxel/studio.js";
import { flora, isLow, maxScale, oldScale, type Species } from "./flora.js";
import { footprint } from "./voxel/pond.js";
// One bounded plan for water, hand-painted ground and generated planting.
// Work in recipe space, irrespective of the visitor's scale or origin.
import {padsFor,padWeight} from "./voxel/foundations.js";
import { widest } from "./voxel/mouths.js";
import { WaterPlan, resolveMouths, rasterRadius, heights, N, CELL, DRY, type Heights } from "./voxel/hydrology.js";
export { N, CELL, DRY } from "./voxel/hydrology.js";
import {largeLimits,regionIndex} from "./regional-budget.js";
import { MAX_TREES, MAX_GRASS, type ForestMix, type Studio, type Plant, type Mark } from "./voxel/studio.js";
// DRY is a number like any other in a channel page. Below -32.768 m it would
// otherwise act like an invisible lake when compared with world heights.
export function waterHeight(plan:Pick<Landscape,"level">|undefined,x:number,z:number) {
  const level=plan?.level(x,z)??DRY;
  return level===DRY ? -Infinity : level;
}
/**
 * The ground's shader reads the water's level from one byte of the cover map, an eighth of a metre a step. That ends at 24 m.
 * Water above or below goes round again every 31.75 m, and the shader takes the turn nearest to the ground it draws. It only
 * does so in a world with such water, so all others look as they did.
 */
export const waterCode=(h:number)=>{
  const code=Math.round((h+8000)/125);
  return h>=-8000 && h<=24000 ? Math.max(2,Math.min(255,code)) : 2+(((code-2)%254)+254)%254;
};
export const waterTurns={value:0};
export const materials = ["restore", "grass", "soil", "rock", "sand"] as const;
export const waterTools = ["pond", "river", "drain"] as const;
export const small = (p: Plant) => isLow(p.kind);
export const index = (x:number,z:number,side=N) =>
  Math.abs(x) > (side*CELL/2) || Math.abs(z) > (side*CELL/2)
    ? -1
    : Math.min(side - 1, Math.floor((x + (side*CELL/2)) / CELL)) + side * Math.min(side - 1, Math.floor((z + (side*CELL/2)) / CELL));
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const fade=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const hash = (x: number, z: number, s: number) => {
  let v = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(s, 83492791);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};

/**
 * A place that was asked for its ground, and the answer. `at`: its turn among the older forests' candidates, trees before low plants.
 * -1 is one that stands by itself: placed by hand, or sown.
 */
export type Tried={p:Plant;accepted:boolean;at?:number};
type Allow=(p:Plant,at?:number)=>boolean;
/** Low plants take their turn after every tree: the largest map has 102,400 cells, four turns each. */
const LOW=1<<20;
// Spacing and shade only use distances up to 2.35 m times the
// standing tree scale. Index by 4 m squares, including large crowns.
const bin=(x:number,z:number)=>Math.floor(x/4000)+256*Math.floor(z/4000);
function crownBins(p:Plant){
  const reach=23.5*(p.scale??100),bins:number[]=[];
  for(let j=Math.floor((p.z-reach)/4000);j<=Math.floor((p.z+reach)/4000);j++)
    for(let i=Math.floor((p.x-reach)/4000);i<=Math.floor((p.x+reach)/4000);i++)bins.push(i+j*256);
  return bins;
}
const nearestCrown=(crowns:readonly Plant[]|undefined,x:number,z:number)=>crowns?.reduce(
  (d,p)=>Math.min(d,((x-p.x)**2+(z-p.z)**2)/((p.scale??100)/100)**2),Infinity)??Infinity;
const samePlant=(a:Plant,b:Plant)=>a.x===b.x&&a.z===b.z&&a.kind===b.kind&&a.scale===b.scale;
/** How many of these ascending turns come before `at`. */
function before(turns:readonly number[],at:number){
  let lo=0,hi=turns.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(turns[mid]!<at)lo=mid+1;else hi=mid;}
  return lo;
}

// Visit only the tiles reached by each capsule. In overlapping segments
// apply the closest sample once, independent of pointer sampling rate.
import {Roads} from "./roads.js";
import {grow,Later,Standing} from "./sown.js";
import {Queue} from "./queue.js";
// 32 m cores and a three metre halo for water (three smoothing passes,
// a neighbour and six cells of foam). Only core samples can emit faces.
const span=128, border=12;
export class ChannelPage extends WaterPlan {
  constructor(readonly x:number,readonly z:number,readonly width:number,readonly halo:number,half:number,
    readonly sea?:number,copy?:ChannelPage){
    super(width+2*halo,(x-halo)*CELL-half,(z-halo)*CELL-half,!!copy);
    if(copy){
      this.levels=copy.levels;this.flow=copy.flow;this.grade=copy.grade;this.bank=copy.bank;
    }else if(sea!==undefined)this.levels.fill(sea);
  }
  at(x:number,z:number){return (x-this.x+this.halo)+(z-this.z+this.halo)*this.side;}
}
// Added to a cell's size where the forest is painted in real sizes. Sizes end at 250.
const REAL=1024;
class CoverPage extends WaterPlan {
  constructor(readonly x:number,readonly z:number,width:number,half:number,public rgba:Uint8Array=new Uint8Array(width**2*4)){
    super(width,x*CELL-half,z*CELL-half,true);
  }
  pigments?:Uint8Array;
  origins?:Uint16Array;
  depths?:Uint16Array;
  density?:Uint8Array;
  sizes?:Uint16Array;
  adjust?:Uint16Array;
  blends?:Uint16Array;
  recipes:ForestMix[]=[];
  at(x:number,z:number){return x-this.x+(z-this.z)*this.side;}
  stamp(m: Mark, candidates:Set<number>, columns:number, origin?:number) {
    const r=m.radius, kind=m.kind;
    if(kind==="forest"&&!this.depths){
      const n=this.side**2;
      this.depths=new Uint16Array(n);this.adjust=new Uint16Array(n).fill(100);
      this.sizes=new Uint16Array(n);this.density=new Uint8Array(n);
    }
    const blend = m.mix ? this.recipes.push(m.mix) : 0;
    if (blend) this.blends ??= new Uint16Array(this.side*this.side);
    const pigment = materials.findIndex(k => k === kind);
    if(pigment>=0)this.pigments??=new Uint8Array(this.side**2*4);
    const count=this.sweep(m,(a,i,j,_k,_px,_pz,_t,d2)=>{
      if (kind === "forest") {
        const depth = Math.round(1000 * (1 - Math.sqrt(d2) / r));
        if (blend || this.blends?.[a] || depth >= this.depths![a]) {
          if (this.blends) this.blends[a] = blend;
          if(origin!==undefined)(this.origins??=new Uint16Array(this.side**2))[a]=origin;
          this.depths![a] = depth;
          const fringe=m.fringe??25;
          this.density![a]=fringe?Math.round(255*fade(depth/(10*fringe))):255;
          this.sizes![a] = (m.scale ?? 100) + (m.real ? REAL : 0);
          candidates.add(((this.x+i) >> 3) + ((this.z+j) >> 3) * columns);
        }
      } else if (kind === "clear" && this.depths) {
        this.depths[a] = 0;
        this.adjust![a] = 100;
      }
    });
    for (let i = 0; i < count; i++) {
      const a = this.touched[i];
      if (pigment >= 0) {
        // Composite the closest segment once. Retracing a bend within
        // a stroke must not build opacity or erase the underlying colour.
        const t = clamp((r - Math.sqrt(this.best[a] - 1)) * 3 / r);
        const weight = t * t * (3 - 2 * t), q = a * 4, slots = this.pigments!;
        let total = 0, dominant = 0;
        for (let k = 0; k < 4; k++) {
          const value = Math.round(slots[q+k] * (1 - weight) + (pigment === k+1 ? 255 * weight : 0));
          slots[q+k] = value;
          total += value;
          if (value > slots[q+dominant]) dominant = k;
        }
        this.rgba[q] = total ? (dominant+1) * 60 : 0;
        this.rgba[q+1] = Math.min(255, total);
      }
      if (this.depths?.[a] && (kind === "grow" || kind === "shrink")) {
        const weight=fade(3*(1-Math.sqrt(this.best[a]-1)/r));
        this.adjust![a]=Math.min(400,Math.max(15,Math.round(this.adjust![a]*(1+weight*(kind==="grow"?.25:-.2)))));
      }
      this.best[a] = 0;
    }
  }
}

export class Landscape {
  readonly half:number;
  readonly roads:Roads;
  private readonly columns:number;
  private readonly width:number;
  private readonly row:number;
  constructor(readonly side=N){
    this.half=side*CELL/2;
    this.roads=new Roads(this.half);
    this.columns=side/8;
    this.width=side===N?N:span;
    this.row=side/this.width;
  }
  // Transfer the packed result and resolved water samples once. Painting
  // recompiles the brush masks from the recipe, so discard scatter scratch.
  private compiledPages=0;
  transferCover(){
    this.compiledPages=this.cover.size;
    this.cover.clear();
    this.candidates.clear();this.order=undefined;this.packed=undefined;this.sownBy.clear();
    const buffers=new Set<Transferable>([this.atlas.buffer]);
    if(this.roads.data)buffers.add(this.roads.data.buffer as ArrayBuffer);
    for(const page of this.channels.values())for(const data of Object.values(page)){
      if(ArrayBuffer.isView(data)&&data.byteLength)buffers.add(data.buffer as ArrayBuffer);
    }
    return [...buffers];
  }
  static restore(plan:Landscape){
    Object.setPrototypeOf(plan,Landscape.prototype);
    Object.setPrototypeOf(plan.roads,Roads.prototype);
    for(const p of plan.channels.values())Object.setPrototypeOf(p,ChannelPage.prototype);
    return plan;
  }
  private cover=new Map<number,CoverPage>();
  readonly channels=new Map<number,ChannelPage>();
  private candidates=new Set<number>();
  /** Which stroke each plant of a sown wood came from. */
  private readonly sownBy=new Map<Plant,number>();
  private order?:{canopy:number[];understory:number[];places?:[Int32Array,Int32Array]};
  private waterKey="";
  private openSea?:ChannelPage;
  private seaMask?:Uint8Array;
  // Include unchanged water pages on a partial recut. An older higher
  // maximum only keeps extra shoreline checks until the next full pack.
  maxWaterCode=0;
  /** The sea's level in mm, or none. */
  sea?:number;
  private waterPages=new Map<number,string>();
  private key(x:number,z:number){return Math.floor(x/this.width)+this.row*Math.floor(z/this.width);}
  private page(key:number,rgba?:Uint8Array){
    let page=this.cover.get(key);
    if(!page){
      page=new CoverPage(key%this.row*this.width,Math.floor(key/this.row)*this.width,this.width,this.half,rgba);
      this.cover.set(key,page);
    }
    return page;
  }
  channel(i:number){return i<0?undefined:this.channels.get(this.key(i%this.side,Math.floor(i/this.side)));}
  get wet(){return this.channels.size>0;}
  // Inspection only. Use the same world index for both map sizes and
  // exclude page halos. Rendering and movement sample the pages directly.
  private readback<A extends Heights|Uint8Array|Int8Array>(
    key:"levels"|"lateral"|"grade"|"flow"|"bank", make:(size:number)=>A
  ){
    const stride=key==="flow"?2:1;
    const first=this.channels.get(0)?.[key];
    if(this.row===1 && first)return first as A;
    const dst=make(this.side*this.side*stride);
    for(const page of this.channels.values()){
      const data=page[key];
      if(!data)continue;
      for(let z=0;z<this.width;z++){
        const start=(page.halo+(z+page.halo)*page.side)*stride;
        dst.set(data.subarray(start,start+this.width*stride),((page.z+z)*this.side+page.x)*stride);
      }
    }
    return dst;
  }
  get levels(){return this.readback<Heights>("levels",n=>heights(n,this.tall).fill(DRY));}
  /** Whether some water here lies higher or lower than 16 bits hold (format 49). */
  get tall(){return [...this.channels.values()].some(p=>p.levels instanceof Int32Array);}
  get lateral(){return [...this.channels.values()].some(p=>p.lateral)?this.readback("lateral",n=>new Int16Array(n)):undefined;}
  get rivers(){return this.resolvedRivers;}
  private resolvedRivers:Mark[]=[];
  get grade(){return this.readback("grade",n=>new Uint8Array(n));}
  get flow(){return this.readback("flow",n=>new Int8Array(n));}
  get bank(){return this.readback("bank",n=>new Uint8Array(n));}
  level(x:number,z:number){
    const i=index(x,z,this.side),page=this.channel(i);
    return page?page.levels[page.at(i%this.side,Math.floor(i/this.side))]:DRY;
  }
  private visit(m:Mark,r:number,fn:(key:number)=>void){
    const cell=(v:number)=>Math.max(0,Math.min(this.row-1,Math.floor((v+this.half)/(CELL*this.width))));
    const seen=new Set<number>();
    const footprintPoints=footprint(m);
    for(let k=0;k<footprintPoints.length;k++){
      const [x,z]=footprintPoints[k],[u,v]=footprintPoints[k-1]??footprintPoints[k];
      for(let j=cell(Math.min(z,v)-r);j<=cell(Math.max(z,v)+r);j++)
        for(let i=cell(Math.min(x,u)-r);i<=cell(Math.max(x,u)+r);i++){
          const a=i+j*this.row;
          if(!seen.has(a)){seen.add(a);fn(a);}
        }
    }
  }
  private *waterField(s:Studio){
    const marks=(s.marks??[]).filter(m=>m.points.length&&!m.falls?.layer&&waterTools.some(k=>k===m.kind));
    const signature=JSON.stringify([marks,s.sea]);
    if(signature===this.waterKey)return;

    const pages=new Map<number,Mark[]>(),halo=this.row===1?0:border;
    if(s.sea!==undefined)for(let i=0;i<this.row**2;i++)pages.set(i,[]);
    // Resolve mouths before clipping strokes into pages. A pond can affect
    // the upstream interpolation even outside its own footprint.
    const resolved=resolveMouths(marks,s.sea);
    for(const m of resolved)this.visit(m,rasterRadius(m)*widest(m)+CELL*halo,key=>{
      if(!pages.has(key))pages.set(key,[]);
      pages.get(key)!.push(m);
    });
    // Do not expose half a channel if the owner of this plan changes between pages.
    const ready:{key:number;signature:string;page:ChannelPage}[]=[];
    let open=this.openSea?.sea===s.sea?this.openSea:undefined;
    for(const [key,local] of pages){
      const signature=JSON.stringify([s.sea,local]);
      if(this.waterPages.get(key)===signature)continue;
      // No local channel or drain reaches even the halo. Share read-only
      // ocean samples across these pages, allocating on the first edit.
      const sea=this.row===20&&!local.length?s.sea:undefined;
      const p=new ChannelPage(key%this.row*this.width,Math.floor(key/this.row)*this.width,this.width,halo,this.half,
        sea,sea===undefined?undefined:open);
      if(sea===undefined)p.waterField({...s,marks:local},true);
      else open??=p;
      p.releaseScratch();
      ready.push({key,signature,page:p});
      yield;
    }
    this.sea=s.sea;
    this.resolvedRivers=resolved.filter(m=>m.kind==="river");
    for(const key of this.waterPages.keys())if(!pages.has(key)){
      this.channels.delete(key);this.waterPages.delete(key);
    }
    if(this.openSea?.sea!==s.sea){
      this.openSea=undefined;
      this.seaMask=undefined;
    }
    this.openSea=open;
    for(const {key,signature,page:p} of ready){
      if(p.levels.some(v=>v!==DRY))this.channels.set(key,p);
      else this.channels.delete(key);
      this.waterPages.set(key,signature);
    }
    this.waterKey=signature;
  }
  // Publish-only sampler. Retain the winning brush index to retire the
  // correct silhouette when its page arrives. Skip grass, litter and atlas.
  skyline(s:Studio, allow:(p:Plant)=>boolean) {
    this.order=undefined;
    this.roads.update(s.marks);
    s.marks?.forEach((m,i)=>{
      if(!m.sow&&(m.kind==="forest"||m.kind==="clear"||m.kind==="grow"||m.kind==="shrink"))
        this.visit(m,m.radius,key=>this.page(key).stamp(m,this.candidates,this.columns,i));
    });
    const manual=new Map((s.plants??[]).map((p,i)=>[p,i+512]));
    return this.scatter(s,s.plants??[],allow,undefined,true).map(p=>{
      const at=index(p.x,p.z,this.side),x=at%this.side,z=Math.floor(at/this.side);
      const page=this.cover.get(this.key(x,z));
      return {p,source:manual.get(p)??this.sownBy.get(p)??page?.origins?.[page.at(x,z)]};
    });
  }
  // Only a sculpt recut can use this path. Paint, roads and forest seeds
  // are unchanged. Defer packing until we know whether scatter must run.
  refreshChannels(s:Studio){
    const work=this.channelSteps(s);
    let step=work.next();
    while(!step.done)step=work.next();
    return step.value;
  }
  *channelSteps(s:Studio){
    if(this.compiledPages)return;
    const before=new Map(this.channels),sea=this.seaMask;
    const dirty=new Set<number>();
    yield* this.waterField(s);
    for(const [key,p] of before){
      if(this.channels.get(key)===p)continue;
      dirty.add(key);
      const page=this.cover.get(key);
      if(!page)continue;
      if(page.rgba===sea)this.cover.delete(key);
      else for(let i=3;i<page.rgba.length;i+=4)page.rgba[i]=0;
    }
    for(const [key,p] of this.channels)if(before.get(key)!==p){
      dirty.add(key);
      this.stampWater(key,p);
      this.cover.get(key)?.releaseScratch();
    }
    // Replaced pages include the full channel halo. A change in atlas
    // layout still forces pack to rewrite every tile.
    return Object.assign(()=>this.pack(dirty),{dirty});
  }
  waterPage(x:number,z:number){
    const i=index(x,z,this.side);
    return i<0 ? -1 : this.key(i%this.side,Math.floor(i/this.side));
  }
  private stampWater(key:number,p:ChannelPage){
    if(p.sea!==undefined&&!this.cover.has(key)){
      const code=waterCode(p.sea);
      this.maxWaterCode=Math.max(this.maxWaterCode,code);
      if(!this.seaMask){
        this.seaMask=new Uint8Array(this.width**2*4);
        for(let i=3;i<this.seaMask.length;i+=4)this.seaMask[i]=code;
      }
      this.page(key,this.seaMask);
      return;
    }
    let rgba:Uint8Array|undefined;
    let high=this.maxWaterCode;
    const h=p.levels;
    for(let z=0;z<this.width;z++)for(let x=0;x<this.width;x++){
      const a=x+p.halo+(z+p.halo)*p.side;
      const code=h[a]!==DRY?waterCode(h[a]):
        ((x+p.halo>0&&h[a-1]!==DRY)||(x+p.halo<p.side-1&&h[a+1]!==DRY)||(h[a-p.side]??DRY)!==DRY||(h[a+p.side]??DRY)!==DRY)?1:0;
      if(code>high)high=code;
      if(code)(rgba??=this.page(key).rgba)[(x+z*this.width)*4+3]=code;
    }
    this.maxWaterCode=high;
  }
  compile(s:Studio,manual:Plant[],allow:Allow,ground?:(x:number,z:number)=>number){
    this.compiledPages=0;
    for(const _ of this.waterField(s));
    this.cover.clear();this.candidates.clear();this.order=undefined;
    this.roads.update(s.marks);
    for(const m of s.marks??[]){
      if(m.kind==="outcrop"||m.sow||m.facing||m.kind==="road"||m.kind==="unroad"||m.kind==="region"||waterTools.some(k=>k===m.kind))continue;
      this.visit(m,m.radius,key=>this.page(key).stamp(m,this.candidates,this.columns));
    }
    this.maxWaterCode=0;
    for(const [key,p] of this.channels)this.stampWater(key,p);
    const result=this.scatter(s,manual,allow,ground);
    for(const p of this.cover.values())p.releaseScratch();
    this.pack();
    return result;
  }
  atlas:Uint8Array=new Uint8Array(0);
  atlasWidth=N;
  get pages(){return {water:this.channels.size,cover:this.compiledPages||this.cover.size,maskBytes:this.atlas.byteLength+(this.roads.data?.byteLength??0)};}
  // Dense readback for inspection only. Shaders address the packed texture.
  private surface(key:"rgba"|"pigments"){
    const image=new Uint8Array(this.side*this.side*4);
    for(const p of this.cover.values()){
      const data=p[key];
      if(data)for(let z=0;z<this.width;z++)
        image.set(data.subarray(4*z*this.width,4*(z+1)*this.width),4*((p.z+z)*this.side+p.x));
    }
    return image;
  }
  get rgba(){return this.row===1?this.atlas.subarray(0,N*N*4):this.surface("rgba");}
  get pigments(){
    if(this.row===1)return this.cover.get(0)?.pigments;
    return [...this.cover.values()].some(p=>p.pigments)?this.surface("pigments"):undefined;
  }
  /** The tiles of the last picture, and for each page those its marks touch. */
  private packed?:{touch:[Map<number,number[]>,Map<number,number[]>];tiles:string;atlas:Uint8Array};
  /** `dirty`: pages with changed mulch or water. Without it everything is looked at again. */
  private pack(dirty?:ReadonlySet<number>){
    if(this.row===1){
      const p=this.cover.get(0),size=N*N*4,length=p?.pigments?2*size:size;
      if(this.atlas.length!==length)this.atlas=new Uint8Array(length);
      if(p)this.atlas.set(p.rgba);else this.atlas.fill(0);
      if(p?.pigments)this.atlas.set(p.pigments,size);
      return;
    }
    // Legacy 320 m textures pack the 10×10 addresses in a single row.
    // 640 m textures use a 20×20 table, even for a single active tile.
    // RG locates cover, BA pigment. Tile zero supplies an empty default.
    const stride=span+2, header=this.row===20?20:1;
    const tiles:{key:number;paint:boolean}[]=[];
    const shared:number[]=[];
    // Share the GPU slot only when all bilinear neighbours also agree.
    const uniform=(key:number)=>{
      const x=key%this.row,z=Math.floor(key/this.row);
      for(let j=Math.max(0,z-1);j<=Math.min(this.row-1,z+1);j++)
        for(let i=Math.max(0,x-1);i<=Math.min(this.row-1,x+1);i++)
          if(this.cover.get(i+j*this.row)?.rgba!==this.seaMask)return false;
      return true;
    };
    const last=dirty&&this.packed, touch:[Map<number,number[]>,Map<number,number[]>]=[new Map(),new Map()];
    for(const paint of [false,true]){
      const active=new Set<number>();
      for(const [key,p] of this.cover){
        const data=paint?p.pigments:p.rgba;
        if(!data)continue;
        const known=last&&!(dirty!.has(key)&&!paint)?last.touch[Number(paint)]!.get(key):undefined;
        const keys=known??this.touched(key,p,data);
        touch[Number(paint)]!.set(key,keys);
        for(const k of keys)active.add(k);
      }
      for(const key of active){
        if(!paint&&this.seaMask&&uniform(key)){
          if(shared.push(key)>1)continue;
        }
        tiles.push({key,paint});
      }
    }
    const cols=Math.ceil(Math.sqrt(tiles.length+1)),width=cols*stride;
    const bytes=width*(header+Math.ceil((tiles.length+1)/cols)*stride)*4;
    // The same tiles in the same places: only those that show a page with other mulch, or its rim, are written again.
    const order=tiles.map(({key,paint})=>paint?-1-key:key).join()+";"+shared.join();
    const same=last?.tiles===order&&last.atlas===this.atlas&&this.atlasWidth===width&&this.atlas.length===bytes;
    const near=(key:number)=>{
      const x=key%this.row,z=Math.floor(key/this.row);
      for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++)if(i>=0&&i<this.row&&dirty!.has(i+j*this.row))return true;
      return false;
    };
    if(this.atlasWidth!==width||this.atlas.length!==bytes)this.atlas=new Uint8Array(bytes);
    else if(!same)this.atlas.fill(0);
    this.packed={touch,tiles:order,atlas:this.atlas};
    this.atlasWidth=width;
    const dst=this.atlas;
    tiles.forEach(({key,paint},n)=>{
      if(same&&(paint||!near(key)))return;
      const u=(n+1)%cols,v=Math.floor((n+1)/cols),a=4*(header===1?key:key%this.row+Math.floor(key/this.row)*width)+(paint?2:0);
      dst[a]=u;dst[a+1]=v;
      if(!paint&&key===shared[0])for(const k of shared){
        const slot=4*(k%this.row+Math.floor(k/this.row)*width);
        dst[slot]=u;dst[slot+1]=v;
      }
      const left=key%this.row*span,top=Math.floor(key/this.row)*span;
      for(let j=-1;j<=span;j++){
        const z=Math.max(0,Math.min(this.side-1,top+j));
        const start=4*((v*stride+header+1+j)*width+u*stride+1);
        for(const x of [-1,0,span]){
          const col=Math.max(0,Math.min(this.side-1,left+x));
          const p=this.cover.get(this.key(col,z));
          const data=paint?p?.pigments:p?.rgba;
          if(p&&data){
            const q=4*p.at(col,z);
            dst.set(data.subarray(q,q+(x===0?span:1)*4),start+x*4);
          } else if(same) dst.fill(0,start+x*4,start+x*4+(x===0?span:1)*4);
        }
      }
    });
  }
  /** The pages whose tile shows some of this one: itself, and a neighbour where a mark reaches the rim. */
  private touched(key:number,p:CoverPage,data:Uint8Array){
    const active=[key];
    let at=0;
    while(at<data.length && !data[at])at++;
    if(at===data.length)return [];
    if(data===this.seaMask)return active;
    const seen=new Set(active);
    // The neighbouring page may be entirely empty except for its
    // bilinear footprint. Allocate that page only on actual contact.
    for(let i=0;i<span;i++){
      for(let edge=0;edge<4;edge++){
        const x=edge<2?edge*(span-1):i,z=edge<2?i:(edge-2)*(span-1);
        const a=(x+z*span)*4;
        if(!(data[a]|data[a+1]|data[a+2]|data[a+3]))continue;
        for(const dx of [0,x===0?-1:x===span-1?1:0])for(const dz of [0,z===0?-1:z===span-1?1:0]){
          const u=p.x+x+dx,v=p.z+z+dz;
          if(u<0||v<0||u>=this.side||v>=this.side)continue;
          const k=this.key(u,v);
          if(!seen.has(k)){seen.add(k);active.push(k);}
        }
      }
    }
    return active;
  }
  // Reuse the compiled forest density, paths, paint and water when only
  // the ground changed. Clear just the previous litter footprint.
  resettle(s: Studio, manual: Plant[], previous: Plant[], allow: Allow, ground: (x:number,z:number)=>number) {
    if(this.compiledPages)return this.compile(s,manual,allow,ground);
    const result=this.scatter(s,manual,allow,ground,false,previous);
    this.pack();
    return result;
  }
  /** What roads and buildings leave of a wood, 0 to 1. */
  private opening(s:Studio,ground?:(x:number,z:number)=>number){
    const pads=padsFor(s.blocks);
    return (x:number,z:number,low:boolean,cover=1)=>{
      if(this.roads.data){
        cover*=this.roads.verge(x,z);
        if(!low)cover*=Math.min(this.roads.verge(x-500,z),this.roads.verge(x+500,z),
          this.roads.verge(x,z-500),this.roads.verge(x,z+500));
      }
      for(const pad of pads){
        const w=padWeight(pad,x,z);
        if(w && (!ground||Math.abs(ground(x,z)-pad.y)<2000))cover*=1-w;
      }
      return cover;
    };
  }
  /** Where candidate `a` of a 2 m cell stands: one tree, or four low plants. */
  private spot(i:number,j:number,a:number,understory:boolean):[number,number]{
    return [
      Math.round((i - this.columns/2) * 2000 + (understory ? (a % 2) * 1000 + hash(i, j, a + 9) * 1000 : 250 + hash(i, j, 1) * 1500)),
      Math.round((j - this.columns/2) * 2000 + (understory ? (a >> 1) * 1000 + hash(i, j, a + 14) * 1000 : 250 + hash(i, j, 2) * 1500)),
    ];
  }
  /** What an older forest puts at a candidate, if anything, before its ground is asked. `near`: the squared distance to the nearest crown, by its size. */
  private sprout(k:number,a:number,understory:boolean,pinned:ReadonlySet<number>,open:ReturnType<Landscape["opening"]>,nearest:(x:number,z:number)=>number):Plant|undefined{
    const i = k % this.columns, j = Math.floor(k/this.columns), [x,z]=this.spot(i,j,a,understory);
    const cell=index(x,z,this.side),cx=cell%this.side,cz=Math.floor(cell/this.side);
    const page=this.cover.get(this.key(cx,cz));
    if(!page?.depths)return;
    const at=page.at(cx,cz),depth=page.depths[at]/1000;
    if (!depth||pinned.has(x*1048576+z)) return;
    // Thin generated trees before understory. Keep manual specimens
    // independent of the scatter density and all surviving scales stable.
    const cover=open(x,z,understory,page.density![at]/255);
    if(cover<1 && hash(x,z,understory?92:91)>=(understory?Math.sqrt(cover):cover))return;
    const painted=page.sizes![at], real=painted>=REAL;
    const factor = ((painted%REAL) * page.adjust![at]) / 100;
    // Real trees stand as close as their crowns let them. A percent of the real size becomes the plant's own scale last.
    const sized=(kind:Species,scale:number)=>real?Math.round(Math.min(maxScale,Math.max(20,scale*flora[kind].real/100))):scale;
    const apart=(scale:number)=>real?1700:1470+scale*3;
    // A forest made of old small trees varies from a third to almost twice the size. Real ones stay within what grows.
    const varied=(v:number)=>factor*Math.min(1.2,.5+.45*v);
    const rnd = hash(i, j, a + 5);
    const near = nearest(x,z);
    const blend = page.blends?.[at];
    const mix = blend ? page.recipes[blend - 1] : undefined;
    if (mix) {
      // Separate density rolls for the canopy and understory. Species
      // weights favour pine in the interior and ferns beneath crowns.
      const [oak,pine,fern,grass] = mix;
      const bias = understory ? (near < 2100 ** 2 ? .8 : .2) : .75 - .55 * depth;
      const first = (understory ? fern : oak) * bias;
      const second = (understory ? grass : pine) * (1 - bias);
      if (hash(i,j,a+32+Number(understory)*10) * 100 >= (understory ? fern+grass : oak+pine)) return;
      const left = hash(i,j,a+54) * (first + second) < first;
      if (understory) {
        if (near < 300 ** 2) return;
        const kind=left?"fern":"grass";
        return {x,z,kind,scale:sized(kind,Math.round(Math.min(oldScale,factor*(.75+rnd*.5))))};
      } else {
        const scale=Math.round(Math.min(oldScale,Math.max(20,real?varied((.66+depth*.65)*(.85+rnd*.3)):factor*(.66+depth*.65)*(.85+rnd*.3))));
        if (near < apart(scale)**2) return;
        const kind=left?"oak":"pine";
        return {x,z,kind,scale:sized(kind,scale)};
      }
    }
    if (understory) {
      const patch=.5+.25*Math.sin(x*.0014+z*.00039)+.25*Math.sin(z*.00175-x*.00065);
      if (near < 300 ** 2 || rnd < .09+.37*patch) return;
      const kind = near < (1550+800*patch) ** 2 ? "fern" : "grass";
      return { x, z, kind, scale: sized(kind, Math.round(Math.min(210, factor * (0.52 + rnd * 0.73)))) };
    } else {
      const scale = Math.round(Math.min(oldScale, Math.max(20, real ? varied((0.34 + depth * 1.14) * (0.85 + 0.35 * rnd)) : factor * (0.34 + depth * 1.14) * (0.85 + 0.35 * rnd))));
      if (near < apart(scale) ** 2 || (depth < 0.18 && rnd < 0.35)) return;
      const kind = depth > 0.45 || rnd > 0.54 ? "pine" : "oak";
      return { x, z, kind, scale: sized(kind, scale) };
    }
  }
  private get most(){
    const large=this.half===320000;
    return {treesMax:large?largeLimits.trees:MAX_TREES, grassMax:large?largeLimits.grass:MAX_GRASS};
  }
  /** For each cell its turn among the trees and among the low plants, or -1. */
  private places(order:NonNullable<Landscape["order"]>){
    return order.places??=[order.canopy,order.understory].map(list=>{
      const turns=new Int32Array(this.columns**2).fill(-1);
      list.forEach((k,n)=>{turns[k]=n;});
      return turns;
    }) as [Int32Array,Int32Array];
  }
  /**
   * What stands after the ground's answer turned at some of the places in `was`, by their index there: the very same plants, in the
   * same order, as when everything is scattered anew. Only the candidates are asked again that a turned place can reach: those whose
   * nearest crown it was or becomes, in their turn, and where the map is full, those that wait for room on it. Undefined where only a
   * whole run knows, and then nothing has changed here.
   */
  *replant(s:Studio,manual:Plant[],was:readonly Tried[],turned:readonly number[],allow:Allow,ground:(x:number,z:number)=>number):Generator<void,{tried:Tried[];gone:Set<Plant>;came:Set<Plant>}|undefined>{
    const order=this.order;
    if(this.compiledPages||!order)return;
    const {treesMax,grassMax}=this.most, lists=[order.canopy,order.understory], places=this.places(order);
    // For trees and for low plants: the turns of those that stand, in order, how many more or fewer it gets, and how many are in each region.
    const most=[treesMax,grassMax], stood:number[][]=[[],[]], delta=[0,0], regions=[new Int32Array(25),new Int32Array(25)];
    const crowns=new Map<number,{p:Plant;at:number}[]>();
    const crown=(p:Plant,at:number)=>{
      for(const key of crownBins(p)){const list=crowns.get(key);if(list)list.push({p,at});else crowns.set(key,[{p,at}]);}
    };
    let scanned=0;
    for(const {p,accepted,at} of was){
      if(++scanned%512===0)yield;
      if(at===undefined)return;
      if(!accepted)continue;
      const low=Number(small(p));
      stood[low]!.push(at);
      regions[low]![regionIndex(p.x,p.z)]!++;
      if(!low)crown(p,at);
    }
    // On the largest map a region of its own can be full, and nobody knows who waits for room there.
    const crowded=()=>regions.some((r,low)=>r.some(n=>n>=(low?MAX_GRASS:MAX_TREES)&&n!==stood[low]!.length+delta[low]!));
    const full=stood.map((s,low)=>s.length>=most[low]!);
    if(crowded())return;
    const gone=new Set<Plant>(),came=new Set<Plant>(),trees:{p:Plant;at:number}[]=[];
    const news=new Map<number,Tried|undefined>(), alone=new Map<number,Tried>();
    const change=(low:number,at:number,old:Plant|undefined,now:Plant|undefined)=>{
      for(const [p,by] of [[old,-1],[now,1]] as const){
        if(!p)continue;
        (by<0?gone:came).add(p);
        delta[low]!+=by; regions[low]![regionIndex(p.x,p.z)]!+=by;
        if(low)continue;
        trees.push({p,at});
        if(by>0)crown(p,at);
        else for(const key of crownBins(p)){const list=crowns.get(key)!;list.splice(list.findIndex(c=>c.p===p),1);}
      }
    };
    const again:number[][]=[[],[]], sown=!!s.marks?.some(m=>m.sow), byHand=new Set(sown?manual:[]);
    for(const i of turned){
      if(++scanned%256===0)yield;
      const e=was[i]!,low=Number(small(e.p));
      if(e.at!>=0){again[low]!.push(e.at!);continue;}
      // Whoever waits for room behind one of these isn't written down, nor is what a sown wood keeps off a plant set by hand.
      if(byHand.has(e.p)||full[low])return;
      alone.set(i,{...e,accepted:!e.accepted});
      change(low,-1,e.accepted?e.p:undefined,e.accepted?undefined:e.p);
    }
    const pinned=reservedRoots(manual), open=this.opening(s,ground);
    const turns=was.map(e=>e.at!), had=(at:number)=>{const e=was[before(turns,at)];return e?.at===at?e:undefined;};
    let asked=0;
    for(const low of [0,1]){
      const list=lists[low]!,base=low?LOW:0,own=stood[low]!,queue=new Queue();
      let waits=-1;
      for(const at of again[low]!)queue.add(at);
      // Every candidate in the squares that list this crown, and after it in turn.
      const reach=({p,at:from}:{p:Plant;at:number})=>{
        for(const key of crownBins(p)){
          const bz=Math.floor((key+128)/256),bx=key-256*bz,i0=2*bx+this.columns/2,j0=2*bz+this.columns/2;
          for(let j=j0-1;j<j0+2;j++)for(let i=i0-1;i<i0+2;i++){
            if(i<0||j<0||i>=this.columns||j>=this.columns)continue;
            const n=places[low]![i+j*this.columns]!;
            if(n<0)continue;
            for(let a=0;a<(low?4:1);a++){
              const at=base+4*n+a;
              // Rounded up, one can stand on the first millimetre of the next square.
              if(at>from&&(i>=i0&&j>=j0||bin(...this.spot(i,j,a,!!low))===key))queue.add(at);
            }
          }
        }
      };
      let done=trees.length;
      if(low)for(const t of trees)reach(t);
      else for(const {p} of trees.slice())reach({p,at:-1});
      for(let at:number|undefined;(at=queue.take())!==undefined;){
        if(++asked>20000)return;
        if(asked%32===0)yield;
        const n=Math.floor((at-base)/4),k=list[n]!,old=had(at),turn=at;
        const p=this.sprout(k,(at-base)%4,!!low,pinned,open,(x,z)=>nearestCrown(crowns.get(bin(x,z))?.filter(c=>c.at<turn).map(c=>c.p),x,z));
        const room=!full[low]||before(own,turn)+delta[low]!<most[low]!;
        let now:Tried|undefined;
        if(p&&room&&!this.roads.has(p.x,p.z)){
          const same=old&&samePlant(old.p,p)?old.p:p;
          now={p:same,accepted:allow(same,at),at};
        }
        const stands=old?.accepted?old.p:undefined,next=now?.accepted?now.p:undefined;
        if(old||now)news.set(at,now);
        if(stands!==next){
          change(low,at,stands,next);
          if(!low)for(;done<trees.length;done++)reach(trees[done]!);
        }
        if(!full[low])continue;
        // One more before them: the last ones lose their room. One fewer: the next in turn gets it.
        const more=delta[low]!;
        for(let i=Math.max(0,own.length-Math.max(0,more));i<own.length;i++)if(own[i]!>at)queue.add(own[i]!);
        if(more<0&&waits<=at){
          waits=Math.max(base,Math.max(at,own.at(-1)!)+(low?1:4));
          if(waits<base+4*list.length)queue.add(waits);
        }
      }
      if(!full[low]&&own.length+delta[low]!>=most[low]!||crowded())return;
    }
    // Where it is full, nobody after the last one was asked.
    const last=full.map((yes,low)=>yes&&!delta[low]?-1:Infinity);
    const tried:Tried[]=[], added=[...news.keys()].sort((a,b)=>a-b);
    let n=0;
    const put=(e:Tried|undefined)=>{
      if(!e)return;
      tried.push(e);
      const low=Number(small(e.p));
      if(e.accepted&&last[low]!<Infinity)last[low]=e.at!;
    };
    for(let i=0;i<was.length;i++){
      if(i%1024===0)yield;
      const e=was[i]!;
      for(;n<added.length&&added[n]!<e.at!;n++)put(news.get(added[n]!));
      if(n<added.length&&added[n]===e.at)put(news.get(added[n++]!));
      else put(alone.get(i)??e);
    }
    for(;n<added.length;n++)put(news.get(added[n]!));
    return {tried:last.some(at=>at<Infinity)?tried.filter(({p,at})=>at!<=last[Number(small(p))]!):tried,gone,came};
  }
  /** The mulch under trees that went or came, and under all that share a page of it. `trees`: those that stand now. */
  mulch(changed:Iterable<Plant>,trees:Iterable<Plant>,water?:ReadonlySet<number>){
    const dirty=new Set<number>();
    for(const p of changed)if(!small(p))this.litter(p,dirty,true);
    this.wipe(dirty);
    if(dirty.size)for(const p of trees)if(!small(p))this.litter(p,dirty);
    if(water)for(const key of water)dirty.add(key);
    if(dirty.size)this.pack(dirty);
    return dirty.size>0;
  }
  private scatter(s: Studio, manual: Plant[], allow: Allow, ground?:(x:number,z:number)=>number, skyline=false,previous?:Plant[]) {
    const plants: Plant[] = [],
      trees: Plant[] = [];
    const crowns=new Map<number,Plant[]>();
    // Explicit placements get first claim. A saturated cell never ends a
    // stroke across the rest of the world or evicts a hand-placed specimen.
    const {treesMax,grassMax}=this.most, large=this.half===320000;
    const canopyCount=new Uint16Array(25), grassCount=new Uint16Array(25);
    const open=this.opening(s,ground);
    const add = (p: Plant, at=-1) => {
      const grass=small(p), counts=grass?grassCount:canopyCount;
      const zone=regionIndex(p.x,p.z);
      if(counts[zone]>=(grass?MAX_GRASS:MAX_TREES)||this.roads.has(p.x,p.z)||!allow(p,at))return false;
      counts[zone]++;
      plants.push(p);
      if (!small(p)) {
        trees.push(p);
        for(const key of crownBins(p)){
          const bucket=crowns.get(key);
          if(bucket)bucket.push(p);
          else crowns.set(key,[p]);
        }
      }
      return true;
    };
    const pinned=reservedRoots(manual);
    for (const p of manual) add(p);
    // Woods saved as a rule stand on their own: one may be sown under another. The older forests below keep off their trees.
    this.sownBy.clear();
    if(s.marks?.some(m=>m.sow)){
      const standing=new Standing(), later=new Later(s.marks);
      for(const p of plants)standing.add(p);
      s.marks.forEach((m,i)=>{
        if(!m.sow)return;
        grow(s.marks!,i,this.half,standing,(x,z,low)=>open(x,z,low),p=>{
          const full=small(p)?plants.length-trees.length>=grassMax:trees.length>=treesMax;
          if(full||pinned.has(p.x*1048576+p.z)||!add(p))return;
          this.sownBy.set(p,i);
        },low=>low&&skyline,later);
      });
    }
    // Distribute the limited near-tree templates across a broad painted
    // area instead of consuming the entire budget in its first rows.
    const rank=(k:number)=>{
      const x=k%this.columns*8+4,z=Math.floor(k/this.columns)*8+4,p=this.cover.get(this.key(x,z));
      return p?.depths?.[p.at(x,z)]??0;
    };
    const canopy = this.order?.canopy ?? [...this.candidates].sort(
      (a,b)=>large || this.candidates.size>MAX_TREES ? hash(a,0,41)-hash(b,0,41) : rank(b)-rank(a),
    );
    // Ranking depends only on the painted mask. Preserve the exact
    // global order across sculpt strokes, including saturated regions.
    if(!skyline && this.row>1)this.order??={canopy,understory:[...canopy].sort((a,b)=>hash(a,0,25)-hash(b,0,25))};
    for (const understory of [false, true]) {
      if(understory && skyline)break;
      // Scatter the finite ground cover budget across the full forest.
      const spots = understory ? this.order?.understory ?? [...canopy].sort((a, b) => hash(a, 0, 25) - hash(b, 0, 25)) : canopy;
      for (let n=0;n<spots.length;n++) {
        if (understory ? plants.length - trees.length >= grassMax : trees.length >= treesMax) break;
        for (let a = 0; a < (understory ? 4 : 1); a++) {
          if (understory && plants.length - trees.length >= grassMax) break;
          const p=this.sprout(spots[n],a,understory,pinned,open,(x,z)=>nearestCrown(crowns.get(bin(x,z)),x,z));
          if(p)add(p,(understory?LOW:0)+n*4+a);
        }
      }
    }
    // Needles and broadleaf mulch follow surviving crowns, including lone trees.
    if(!skyline){
      const dirty=previous?this.clearLitter(previous,trees):undefined;
      for(const p of trees)this.litter(p,dirty);
    }
    return plants;
  }
  // The litter mask is a maximum over overlapping crowns. Repaint the
  // union of pages touched by added, removed or resized trees, including
  // every surviving neighbour on those pages.
  private clearLitter(previous:Plant[],trees:Plant[]){
    const old=new Map<number,Plant>(), dirty=new Set<number>();
    const mark=(p:Plant)=>this.litter(p,dirty,true);
    for(const p of previous)if(!small(p)){
      const key=p.x*1048576+p.z,other=old.get(key);
      if(other)mark(other);
      old.set(key,p);
    }
    for(const p of trees){
      const key=p.x*1048576+p.z,other=old.get(key);
      if(!other || other.kind!==p.kind || other.scale!==p.scale){
        if(other)mark(other);
        mark(p);
      }
      old.delete(key);
    }
    for(const p of old.values())mark(p);
    this.wipe(dirty);
    return dirty;
  }
  private wipe(dirty:ReadonlySet<number>){
    for(const key of dirty){
      const data=this.cover.get(key)?.rgba;
      if(data && data!==this.seaMask)for(let i=2;i<data.length;i+=4)data[i]=0;
    }
  }
  private litter(p:Plant,dirty?:Set<number>,mark=false){
    const x=(p.x+this.half)/CELL-.5,z=(p.z+this.half)/CELL-.5,r=(p.scale??100)*.083;
    const x0=Math.max(0,Math.floor(x-r)),x1=Math.min(this.side-1,Math.floor(x+r));
    const z0=Math.max(0,Math.floor(z-r)),z1=Math.min(this.side-1,Math.floor(z+r));
    const w=this.width,strength=p.kind==="oak"?178:255;
    for(let v=Math.floor(z0/w);v*w<=z1;v++)for(let u=Math.floor(x0/w);u*w<=x1;u++){
      const key=u+v*this.row;
      if(mark){dirty!.add(key);continue;}
      if(dirty && !dirty.has(key))continue;
      const page=this.page(key);
      if(page.rgba===this.seaMask)page.rgba=page.rgba.slice();
      const right=Math.min(x1,page.x+w-1),bottom=Math.min(z1,page.z+w-1);
      for(let j=Math.max(z0,page.z);j<=bottom;j++)for(let i=Math.max(x0,page.x);i<=right;i++){
        const q=page.at(i,j)*4+2;
        page.rgba[q]=Math.max(page.rgba[q],Math.round(strength*clamp(1-((i-x)**2+(j-z)**2)/(r*r))));
      }
    }
  }
}

// Reserve both the painted source and the moved plant on every scatter path.
function reservedRoots(plants:readonly Plant[]){
  const pinned=new Set<number>();
  for(const p of plants)if(p.form){
    pinned.add(p.x*1048576+p.z);
    if(p.origin)pinned.add(specimenKey(p));
  }
  return pinned;
}
