import {specimenKey} from "./voxel/studio.js";
import { flora, isLow, maxScale, oldScale, type Species } from "./flora.js";
import { footprint } from "./voxel/pond.js";
// One bounded plan for water, hand-painted ground and generated planting.
// Work in recipe space, irrespective of the visitor's scale or origin.
import {padsFor,padWeight} from "./voxel/foundations.js";
import { widest } from "./voxel/mouths.js";
import { WaterPlan, resolveMouths, rasterRadius, N, CELL, DRY } from "./voxel/hydrology.js";
export { N, CELL, DRY } from "./voxel/hydrology.js";
import {largeLimits,regionIndex} from "./regional-budget.js";
import { MAX_TREES, MAX_GRASS, type ForestMix, type Studio, type Plant, type Mark } from "./voxel/studio.js";
// DRY lives in a compact Int16 channel page. Below -32.768 m it would
// otherwise act like an invisible lake when compared with world heights.
export function waterHeight(plan:Pick<Landscape,"level">|undefined,x:number,z:number) {
  const level=plan?.level(x,z)??DRY;
  return level===DRY ? -Infinity : level;
}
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

// Visit only the tiles reached by each capsule. In overlapping segments
// apply the closest sample once, independent of pointer sampling rate.
import {Roads} from "./roads.js";
import {grow,Later,Standing} from "./sown.js";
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
    this.candidates.clear();this.order=undefined;this.sownBy.clear();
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
  private order?:{canopy:number[];understory:number[]};
  private waterKey="";
  private openSea?:ChannelPage;
  private seaMask?:Uint8Array;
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
  private readback<A extends Int16Array|Uint8Array|Int8Array>(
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
  get levels(){return this.readback("levels",n=>new Int16Array(n).fill(DRY));}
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
  private waterField(s:Studio){
    const marks=(s.marks??[]).filter(m=>m.points.length&&!m.falls?.layer&&waterTools.some(k=>k===m.kind));
    this.sea=s.sea;
    const signature=JSON.stringify([marks,s.sea]);
    if(signature===this.waterKey)return;

    const pages=new Map<number,Mark[]>(),halo=this.row===1?0:border;
    if(s.sea!==undefined)for(let i=0;i<this.row**2;i++)pages.set(i,[]);
    // Resolve mouths before clipping strokes into pages. A pond can affect
    // the upstream interpolation even outside its own footprint.
    const resolved=resolveMouths(marks,s.sea);
    this.resolvedRivers=resolved.filter(m=>m.kind==="river");
    for(const m of resolved)this.visit(m,rasterRadius(m)*widest(m)+CELL*halo,key=>{
      if(!pages.has(key))pages.set(key,[]);
      pages.get(key)!.push(m);
    });
    for(const key of this.waterPages.keys())if(!pages.has(key)){
      this.channels.delete(key);this.waterPages.delete(key);
    }
    if(this.openSea?.sea!==s.sea){
      this.openSea=undefined;
      this.seaMask=undefined;
    }
    for(const [key,local] of pages){
      const signature=JSON.stringify([s.sea,local]);
      if(this.waterPages.get(key)===signature)continue;
      // No local channel or drain reaches even the halo. Share read-only
      // ocean samples across these pages, allocating on the first edit.
      const sea=this.row===20&&!local.length?s.sea:undefined;
      const p=new ChannelPage(key%this.row*this.width,Math.floor(key/this.row)*this.width,this.width,halo,this.half,
        sea,sea===undefined?undefined:this.openSea);
      if(sea===undefined)p.waterField({...s,marks:local},true);
      else this.openSea??=p;
      p.releaseScratch();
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
    if(this.compiledPages)return;
    const before=new Map(this.channels),sea=this.seaMask;
    this.waterField(s);
    for(const [key,p] of before){
      if(this.channels.get(key)===p)continue;
      const page=this.cover.get(key);
      if(!page)continue;
      if(page.rgba===sea)this.cover.delete(key);
      else for(let i=3;i<page.rgba.length;i+=4)page.rgba[i]=0;
    }
    for(const [key,p] of this.channels)if(before.get(key)!==p){
      this.stampWater(key,p);
      this.cover.get(key)?.releaseScratch();
    }
    return ()=>this.pack();
  }
  private stampWater(key:number,p:ChannelPage){
    if(p.sea!==undefined&&!this.cover.has(key)){
      if(!this.seaMask){
        const code=Math.max(2,Math.min(255,Math.round((p.sea+8000)/125)));
        this.seaMask=new Uint8Array(this.width**2*4);
        for(let i=3;i<this.seaMask.length;i+=4)this.seaMask[i]=code;
      }
      this.page(key,this.seaMask);
      return;
    }
    let rgba:Uint8Array|undefined;
    const h=p.levels;
    for(let z=0;z<this.width;z++)for(let x=0;x<this.width;x++){
      const a=x+p.halo+(z+p.halo)*p.side;
      const code=h[a]!==DRY?Math.max(2,Math.min(255,Math.round((h[a]+8000)/125))):
        ((x+p.halo>0&&h[a-1]!==DRY)||(x+p.halo<p.side-1&&h[a+1]!==DRY)||h[a-p.side]>DRY||h[a+p.side]>DRY)?1:0;
      if(code)(rgba??=this.page(key).rgba)[(x+z*this.width)*4+3]=code;
    }
  }
  compile(s:Studio,manual:Plant[],allow:(p:Plant)=>boolean,ground?:(x:number,z:number)=>number){
    this.compiledPages=0;
    this.waterField(s);
    this.cover.clear();this.candidates.clear();this.order=undefined;
    this.roads.update(s.marks);
    for(const m of s.marks??[]){
      if(m.kind==="outcrop"||m.sow||m.facing||m.kind==="road"||m.kind==="unroad"||m.kind==="region"||waterTools.some(k=>k===m.kind))continue;
      this.visit(m,m.radius,key=>this.page(key).stamp(m,this.candidates,this.columns));
    }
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
  private pack(){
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
    for(const paint of [false,true]){
      const active=new Set<number>();
      for(const [key,p] of this.cover){
        const data=paint?p.pigments:p.rgba;
        if(!data)continue;
        let at=0;
        while(at<data.length && !data[at])at++;
        if(at===data.length)continue;
        active.add(key);
        if(data===this.seaMask)continue;
        // The neighbouring page may be entirely empty except for its
        // bilinear footprint. Allocate that page only on actual contact.
        for(let i=0;i<span;i++){
          for(let edge=0;edge<4;edge++){
            const x=edge<2?edge*(span-1):i,z=edge<2?i:(edge-2)*(span-1);
            const a=(x+z*span)*4;
            if(!(data[a]|data[a+1]|data[a+2]|data[a+3]))continue;
            for(const dx of [0,x===0?-1:x===span-1?1:0])for(const dz of [0,z===0?-1:z===span-1?1:0]){
              const u=p.x+x+dx,v=p.z+z+dz;
              if(u>=0&&v>=0&&u<this.side&&v<this.side)active.add(this.key(u,v));
            }
          }
        }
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
    if(this.atlasWidth!==width||this.atlas.length!==bytes)this.atlas=new Uint8Array(bytes);
    else this.atlas.fill(0);
    this.atlasWidth=width;
    const dst=this.atlas;
    tiles.forEach(({key,paint},n)=>{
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
          }
        }
      }
    });
  }
  // Reuse the compiled forest density, paths, paint and water when only
  // the ground changed. Clear just the previous litter footprint.
  resettle(s: Studio, manual: Plant[], previous: Plant[], allow: (p: Plant) => boolean, ground: (x:number,z:number)=>number) {
    if(this.compiledPages)return this.compile(s,manual,allow,ground);
    const result=this.scatter(s,manual,allow,ground,false,previous);
    this.pack();
    return result;
  }
  private scatter(s: Studio, manual: Plant[], allow: (p: Plant) => boolean, ground?:(x:number,z:number)=>number, skyline=false,previous?:Plant[]) {
    const pads=padsFor(s.blocks);
    const plants: Plant[] = [],
      trees: Plant[] = [];
    // Spacing and shade only use distances up to 2.35 m times the
    // standing tree scale. Index by 4 m squares, including large crowns.
    const crowns=new Map<number,Plant[]>();
    const bin=(x:number,z:number)=>Math.floor(x/4000)+256*Math.floor(z/4000);
    // Explicit placements get first claim. A saturated cell never ends a
    // stroke across the rest of the world or evicts a hand-placed specimen.
    const large=this.half===320000;
    const treesMax=large?largeLimits.trees:MAX_TREES, grassMax=large?largeLimits.grass:MAX_GRASS;
    const canopyCount=new Uint16Array(25), grassCount=new Uint16Array(25);
    // What roads and buildings leave of a wood, 0 to 1.
    const open=(x:number,z:number,low:boolean,cover=1)=>{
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
    const add = (p: Plant) => {
      const grass=small(p), counts=grass?grassCount:canopyCount;
      const zone=regionIndex(p.x,p.z);
      if(counts[zone]>=(grass?MAX_GRASS:MAX_TREES)||this.roads.has(p.x,p.z)||!allow(p))return false;
      counts[zone]++;
      plants.push(p);
      if (!small(p)) {
        trees.push(p);
        const reach=23.5*(p.scale??100);
        for(let j=Math.floor((p.z-reach)/4000);j<=Math.floor((p.z+reach)/4000);j++)
          for(let i=Math.floor((p.x-reach)/4000);i<=Math.floor((p.x+reach)/4000);i++){
            const key=i+j*256, bucket=crowns.get(key);
            if(bucket)bucket.push(p);
            else crowns.set(key,[p]);
          }
      }
      return true;
    };
    const pinned=new Set(manual.filter(p=>p.form).flatMap(p=>[specimenKey(p),p.x*1048576+p.z]));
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
      for (const k of spots) {
        if (understory ? plants.length - trees.length >= grassMax : trees.length >= treesMax) break;
        const i = k % this.columns,
          j = Math.floor(k/this.columns);
        for (let a = 0; a < (understory ? 4 : 1); a++) {
          const x = Math.round(
              (i - this.columns/2) * 2000 + (understory ? (a % 2) * 1000 + hash(i, j, a + 9) * 1000 : 250 + hash(i, j, 1) * 1500),
            ),
            z = Math.round((j - this.columns/2) * 2000 + (understory ? (a >> 1) * 1000 + hash(i, j, a + 14) * 1000 : 250 + hash(i, j, 2) * 1500));
          const cell=index(x,z,this.side),cx=cell%this.side,cz=Math.floor(cell/this.side);
          const page=this.cover.get(this.key(cx,cz));
          if(!page?.depths)continue;
          const at=page.at(cx,cz),depth=page.depths[at]/1000;
          if (!depth||pinned.has(x*1048576+z)) continue;
          // Thin generated trees before understory. Keep manual specimens
          // independent of the scatter density and all surviving scales stable.
          const cover=open(x,z,understory,page.density![at]/255);
          if(cover<1 && hash(x,z,understory?92:91)>=(understory?Math.sqrt(cover):cover))continue;
          const painted=page.sizes![at], real=painted>=REAL;
          const factor = ((painted%REAL) * page.adjust![at]) / 100;
          // Real trees stand as close as their crowns let them. A percent of the real size becomes the plant's own scale last.
          const sized=(kind:Species,scale:number)=>real?Math.round(Math.min(maxScale,Math.max(20,scale*flora[kind].real/100))):scale;
          const apart=(scale:number)=>real?1700:1470+scale*3;
          // A forest made of old small trees varies from a third to almost twice the size. Real ones stay within what grows.
          const varied=(v:number)=>factor*Math.min(1.2,.5+.45*v);
          const rnd = hash(i, j, a + 5);
          const near = crowns.get(bin(x,z))?.reduce(
            (d, p) => Math.min(d, ((x - p.x) ** 2 + (z - p.z) ** 2) / ((p.scale ?? 100) / 100) ** 2),
            Infinity,
          )??Infinity;
          const blend = page.blends?.[at];
          const mix = blend ? page.recipes[blend - 1] : undefined;
          if (mix) {
            // Separate density rolls for the canopy and understory. Species
            // weights favour pine in the interior and ferns beneath crowns.
            const [oak,pine,fern,grass] = mix;
            const bias = understory ? (near < 2100 ** 2 ? .8 : .2) : .75 - .55 * depth;
            const first = (understory ? fern : oak) * bias;
            const second = (understory ? grass : pine) * (1 - bias);
            if (hash(i,j,a+32+Number(understory)*10) * 100 >= (understory ? fern+grass : oak+pine)) continue;
            const left = hash(i,j,a+54) * (first + second) < first;
            if (understory) {
              if (plants.length-trees.length>=grassMax) break;
              if (near < 300 ** 2) continue;
              const kind=left?"fern":"grass";
              add({x,z,kind,scale:sized(kind,Math.round(Math.min(oldScale,factor*(.75+rnd*.5))))});
            } else {
              const scale=Math.round(Math.min(oldScale,Math.max(20,real?varied((.66+depth*.65)*(.85+rnd*.3)):factor*(.66+depth*.65)*(.85+rnd*.3))));
              if (near < apart(scale)**2) continue;
              const kind=left?"oak":"pine";
              add({x,z,kind,scale:sized(kind,scale)});
            }
            continue;
          }
          if (understory) {
            if (plants.length - trees.length >= grassMax) break;
            const patch=.5+.25*Math.sin(x*.0014+z*.00039)+.25*Math.sin(z*.00175-x*.00065);
            if (near < 300 ** 2 || rnd < .09+.37*patch) continue;
            const kind = near < (1550+800*patch) ** 2 ? "fern" : "grass";
            add({ x, z, kind, scale: sized(kind, Math.round(Math.min(210, factor * (0.52 + rnd * 0.73)))) });
          } else {
            const scale = Math.round(Math.min(oldScale, Math.max(20, real ? varied((0.34 + depth * 1.14) * (0.85 + 0.35 * rnd)) : factor * (0.34 + depth * 1.14) * (0.85 + 0.35 * rnd))));
            if (near < apart(scale) ** 2 || (depth < 0.18 && rnd < 0.35)) continue;
            const kind = depth > 0.45 || rnd > 0.54 ? "pine" : "oak";
            add({ x, z, kind, scale: sized(kind, scale) });
          }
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
    for(const key of dirty){
      const data=this.cover.get(key)?.rgba;
      if(data && data!==this.seaMask)for(let i=2;i<data.length;i+=4)data[i]=0;
    }
    return dirty;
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
