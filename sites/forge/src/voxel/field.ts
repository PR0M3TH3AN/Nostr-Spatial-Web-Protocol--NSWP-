import { pathContact } from "./path-contact.js";
import {skinDelta} from "./skin.js";
import { footprint } from "./pond.js";
import { overPool } from "./mouths.js";
/**
 * The Forge's terrain field: a signed Int16 millimetre value at every corner of a 250 mm grid (the owner's design, v0.2,
 * section 5). Below 0 is solid, above 0 is air, 0 is the surface. Kept sparse, by 32-cell chunks named "x,y,z" (floor
 * division, so negative chunks are named as they lie), each made from the recipe alone, on demand.
 *
 * A sample's value depends only on the recipe and where the sample is, never on which chunk asks or in what order:
 * that is what makes neighbouring chunks agree exactly at their borders, and the same recipe make the same terrain on
 * every device. Only + − × ÷, square roots and whole-number rounding are used (each exact or correctly rounded by
 * IEEE 754, so the same everywhere); never Math.sin, Math.exp or the like, whose last bits are each engine's own.
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */
import {DISTRICT_MM, STROKE_MARGIN_MM, strokeReach} from "./district.js";
import {foundations, grade, gradeAt, padWeight} from "./foundations.js";
import {smoothReach} from "./smooth.js";
import {displacement} from "./flow.js";
import {featureSize,shape} from "./forms.js";
import { type BasinCache, basin,bedPage,bedPages,needsBanks,pageBox,resolveMouths,locateBed,pageIndex,type Plan,type Heights,blendReach,bedAt,cutBed,channels,aside,limits,tallWater } from "./basins.js";
import { layersBuild, type LayerStroke } from "../layers-seeds.js";
import type { Recipe, Stroke } from "./recipe.js";
import type { Mark, Studio } from "./studio.js";

/** The field's limits: a value saturates here (Int16). */
export const FIELD_MAX = 32767;
/** A stroke reaches every sample within this many millimetres beyond its brush, and no other. */
export {STROKE_MARGIN_MM} from "./district.js";
/** Samples a chunk holds along each axis: its 33 corners and one more each side, for normals. */
export const HALO = 1;

export interface ChunkKey {
  cx: number;
  cy: number;
  cz: number;
}

export const keyOf = (c: ChunkKey): string => `${c.cx},${c.cy},${c.cz}`;
export const parseKey = (k: string): ChunkKey => {
  const [cx, cy, cz] = k.split(",").map(Number) as [number, number, number];
  return { cx, cy, cz };
};

import { idiv, valueNoise } from "./noise.js";
export { idiv, valueNoise } from "./noise.js";
import { mapHeight, mapRange } from "./heightmap.js";

const clamp16 = (v: number): number => (v > FIELD_MAX ? FIELD_MAX : v < -FIELD_MAX ? -FIELD_MAX : v);

// The mesh workers also see revisions from previews, Undo and streaming.
// Limit cached control nodes per worker independently of stroke history.
// A collision discards only a recomputable value. Exact key and layer tags
// prevent aliasing across districts, seeds or branches reusing a stroke ID.
const slots=131072; // 1.5 MiB, allocated only on the first landscape
let nextLayer=0;
function nodeTable(){
  return {tags:new Uint32Array(slots),keys:new Int32Array(slots),values:new Int32Array(slots)};
}
let nodeCache:ReturnType<typeof nodeTable>|undefined;

// Every stroke sends the helpers a new copy of the whole world. A large stroke with the same text is the same layer, and what
// that layer alone adds at a place never changes, whatever comes before or after it. So it is remembered by layer and place;
// what all of them do together is still added up from the list of the very world that is asked about.
const byText=new Map<string,Layer>(), placesOf=new Map<number,Map<string,readonly [number,number]>>();
/** So many places at most, all layers together, and so many layers beside those of the world at hand, for Undo and the stroke in hand. */
const PLACES=65536, SPARE=8;
/** `worked`: how often it was worked out what one layer adds at one place. `places`, `layers`: what is remembered now. */
export const lifting={worked:0, places:0, get layers(){return byText.size;}};
export function forgetLifts() { byText.clear();placesOf.clear();lifting.places=0; }
/** These layers are the world at hand. The least recently used of the others go, with their places. */
function handy(data:Layer[]) {
  for(const l of data){byText.delete(l.text);byText.set(l.text,l);}
  atHand=data.length;
  letGo(SPARE);
  return data;
}
let atHand=0;
function letGo(spare:number) {
  for(const [text,l] of byText){
    if(byText.size<=atHand+spare)break;
    byText.delete(text);
    lifting.places-=placesOf.get(l.tag)?.size??0;
    placesOf.delete(l.tag);
  }
}

/** No column of this stroke adds or takes more than this (mm). `columnFrom` says how much it is; its noise never passes 1. */
export function mostAdded(s:Stroke):number {
  const p=s.profile!;
  if(s.flow || p.form)return Infinity;
  if(s.op==="smooth" || p.curve==="level")return 1;
  return Math.ceil(p.height*(1+p.noise/100)*(s.op==="erode" ? s.strength!/2 : 1))+1;
}
// All pitches divide the district stride, preserving nodes at a four-way
// corner. Fine meshes, picking and distant shading share the reconstruction.
// Only the procedural seed and district are needed to project a stroke.
function latticeLayer(context:Pick<Recipe,"seed"|"district"|"boundsMm">,s:Stroke,text:string) {
  const step=s.profile!.pitchMm!, b=strokeBox(s);
  if(++nextLayer>0xffffffff){nodeCache=undefined;nextLayer=1;}
  const tag=nextLayer;
  const {tags,keys,values}=nodeCache??=nodeTable();
  // Only a few segments of a long stroke reach any one node. Find them once
  // for a block of 8 by 8 nodes, by their original numbers, so every contact
  // and tie is the one the whole stroke gives, at a cost that doesn't grow
  // with its length.
  const blocks=s.pointsMm.length<8 ? undefined : new Map<number,number[]>();
  function near(i:number,j:number) {
    if(!blocks)return;
    const a=i>>3,b=j>>3,key=(a<<16)|(b&65535);
    let ids=blocks.get(key);
    if(!ids){
      if(blocks.size>=1024)blocks.clear();
      blocks.set(key,ids=profileSegments(s,a*8*step,b*8*step,7*step));
    }
    return ids;
  }
  function node(i:number,j:number) {
    // Within a stroke box both indices fit comfortably in 16 signed bits.
    const key=(i<<16)|(j&65535);
    const at=(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(tag,83492791))&(slots-1);
    if(tags[at]===tag && keys[at]===key)return values[at];
    const c=profileColumn(context,s,i*step,j*step,near(i,j));
    const delta=c ? Math.round(-c.delta*c.weight) : 0;
    tags[at]=tag;keys[at]=key;values[at]=delta;
    return delta;
  }
  function sample(x:number,z:number) {
    if (x<b[0] || x>b[3] || z<b[2] || z>b[5]) return 0;
    const i=Math.floor(x/step),j=Math.floor(z/step), u=x-i*step,v=z-j*step;
    // Compute in mm with integer weights and only one rounding step.
    const a=node(i,j)*(step-u)+node(i+1,j)*u;
    const d=node(i,j+1)*(step-u)+node(i+1,j+1)*u;
    return Math.round((a*(step-v)+d*v)/(step*step));
  }
  function range(x:number,z:number,X:number,Z:number):readonly [number,number] {
    if (x>X || z>Z || x>b[3] || X<b[0] || z>b[5] || Z<b[2]) return [0,0];
    x=Math.max(x,b[0]);z=Math.max(z,b[2]);X=Math.min(X,b[3]);Z=Math.min(Z,b[5]);
    const place=x+","+z+","+X+","+Z, known=placesOf.get(tag)?.get(place);
    if(known)return known;
    lifting.worked++;
    let min=Infinity,max=-Infinity;
    // A bilinear patch attains its extrema on the clipped corners.
    for(let j=z;;j=Math.min(Z,(Math.floor(j/step)+1)*step)){
      for(let i=x;;i=Math.min(X,(Math.floor(i/step)+1)*step)){
        const v=sample(i,j);
        min=Math.min(min,v);max=Math.max(max,v);
        if(i>=X)break;
      }
      if(j>=Z)break;
    }
    if(lifting.places>=PLACES){placesOf.clear();lifting.places=0;}
    let mine=placesOf.get(tag);
    if(!mine)placesOf.set(tag,mine=new Map());
    const answer=[min,max] as const;
    mine.set(place,answer);lifting.places++;
    return answer;
  }
  return {s,b,tag,text,sample,range,most:mostAdded(s)};
}
type Layer = ReturnType<typeof latticeLayer>;
const lattices=new WeakMap<Stroke,{seed:number;dx:number;dz:number;half:number;layer:Layer}>();
function layer(r:Recipe,s:Stroke) {
  const seed=r.seed,dx=r.district?.[0]??0,dz=r.district?.[1]??0,half=r.boundsMm[3];
  const saved=lattices.get(s);
  if(saved && saved.seed===seed && saved.dx===dx && saved.dz===dz && saved.half===half) return saved.layer;
  const text=JSON.stringify([seed,dx,dz,r.boundsMm,s]);
  let next=byText.get(text);
  // A copy of the stroke: the one in hand may still grow.
  if(!next)byText.set(text,next=latticeLayer({seed,district:r.district,boundsMm:r.boundsMm},JSON.parse(text)[4] as Stroke,text));
  letGo(8*SPARE);
  lattices.set(s,{seed,dx,dz,half,layer:next});
  return next;
}
// Grow bucket width for broad histories instead of losing the entire
// index after a handful of island strokes. Bound the references per reader,
// preserve stroke order and keep out-of-district samples (normal halos).
function columnIndex<T extends {b:number[]}>(entries:T[],initial:number) {
  let span=initial;
  const key=(x:number,z:number)=>x*16384+z;
  for(;span<=512000;span*=2){
    let refs=0;
    for(const {b} of entries){
      refs+=(idiv(b[3],span)-idiv(b[0],span)+1)*(idiv(b[5],span)-idiv(b[2],span)+1);
      if(refs>16384)break;
    }
    if(refs>16384)continue;
    const columns=new Map<number,T[]>();
    for(const entry of entries){
      const {b}=entry;
      const x1=idiv(b[3],span),z1=idiv(b[5],span);
      for(let x=idiv(b[0],span);x<=x1;x++)for(let z=idiv(b[2],span);z<=z1;z++){
        const id=key(x,z),list=columns.get(id);
        if(list)list.push(entry);
        else columns.set(id,[entry]);
      }
    }
    return (x:number,z:number)=>columns.get(key(idiv(x,span),idiv(z,span)));
  }
  return ()=>entries;
}

const layers=new WeakMap<Recipe,{length:number;last?:Stroke;data:Layer[]}>();
// A stroke in hand makes a new recipe for each of its pictures. With the same broad strokes over the same ground the list
// stays the same one, and with it everything that was worked out for it.
let latest:{terrain:Recipe["terrain"];seed:number;district:Recipe["district"];bounds:string;data:Layer[]}|undefined;
function sameLayers(r:Recipe,data:Layer[]) {
  const bounds=String(r.boundsMm);
  if(latest && latest.terrain===r.terrain && latest.seed===r.seed && latest.district===r.district && latest.bounds===bounds &&
     latest.data.length===data.length && data.every((l,i)=>l===latest!.data[i]))return latest.data;
  latest={terrain:r.terrain,seed:r.seed,district:r.district,bounds,data};
  return data;
}
function landscape(r:Recipe) {
  const saved=layers.get(r),length=r.edits.length,last=r.edits[length-1];
  if(saved && saved.length===length && saved.last===last)return saved.data;
  const data=handy(sameLayers(r,r.edits.filter(s=>s.profile?.pitchMm).map(s=>layer(r,s))));
  layers.set(r,{length,last,data});
  return data;
}
const localLayers=new WeakMap<Layer[],ReturnType<typeof columnIndex<Layer>>>();
const noLayers:Layer[]=[];
function layersAt(r:Recipe,x:number,z:number){
  const all=landscape(r);
  if(all.length<12)return all;
  let lookup=localLayers.get(all);
  if(!lookup)localLayers.set(all,lookup=columnIndex(all,32000));
  return lookup(x,z)??noLayers;
}
function baseReach(r:Recipe) {
  const {map,heightMm}=r.terrain;
  if(!map)return Math.ceil(heightMm*5/8);
  return map.curve || map.regions ? heightMm*2+2 : heightMm;
}
function clipHeight(r:Recipe,height:number) {
  return Math.max(r.boundsMm[1]+250,Math.min(r.boundsMm[4]-250,height));
}
// What the broad strokes add at the column asked for last. Every older stroke over it asks for the same column, and one
// list of layers belongs to one recipe, so the list itself says whether the answer still holds.
const risen:{all?:Layer[];x:number;z:number;rises:number[];lifts:number[]}={x:0,z:0,rises:[],lifts:[]};
// Fine operations retain their original frame. Moving the ground a second
// time moves the previous detail (including caves) by the same local amount.
export function laterLift(r:Recipe,s:Stroke,x:number,z:number) {
  if (r.boundsMm[1]!==-128000) return 0;
  const all=layersAt(r,x,z),n=all.length;
  if(!n || all[n-1]!.s.id<=s.id)return 0;
  if(risen.all!==all || risen.x!==x || risen.z!==z){
    risen.all=all;risen.x=x;risen.z=z;risen.lifts.length=0;
    for(let i=0;i<n;i++)risen.rises[i]=all[i]!.sample(x,z);
  }
  // The first layer that is newer than this stroke. All strokes between the same two layers rise alike.
  let first=n-1;
  while(first && all[first-1]!.s.id>s.id)first--;
  return risen.lifts[first]??=liftFrom(r,first,n,x,z);
}
function liftFrom(r:Recipe,first:number,n:number,x:number,z:number) {
  let before=0,after=0;
  for(let i=0;i<first;i++)before+=risen.rises[i]!;
  for(let i=first;i<n;i++)after+=risen.rises[i]!;
  if (!after) return 0;
  // Only pay for extra noise at the ceiling or floor. A saturated lift
  // moves fine detail by the actual rise, never the unclipped brush height.
  const mid=r.terrain.baseMm+before,reach=baseReach(r);
  if(mid+Math.min(0,after)-reach>=r.boundsMm[1]+250 &&
     mid+Math.max(0,after)+reach<=r.boundsMm[4]-250)return after;
  const initial=baseHeight(r,x,z)+before;
  return clipHeight(r,initial+after)-clipHeight(r,initial);
}
const liftedBoxes=new WeakMap<Layer[],WeakMap<Stroke,ReturnType<typeof strokeBox>>>();
export function liftedBox(r:Recipe,s:Stroke):ReturnType<typeof strokeBox> {
  if(r.boundsMm[1]!==-128000 || s.profile?.pitchMm)return strokeBox(s);
  const all=landscape(r);
  let cache=liftedBoxes.get(all);
  if(!cache) liftedBoxes.set(all,cache=new WeakMap());
  const prior=cache.get(s);
  if(prior)return prior;
  const b=strokeBox(s);
  if(all.length && all[all.length-1].s.id>s.id){
    const reach=baseReach(r), under=(l:Layer)=>l.range(Math.max(b[0],r.boundsMm[0]-16000),Math.max(b[2],r.boundsMm[2]-16000),
      Math.min(b[3],r.boundsMm[3]+16000),Math.min(b[5],r.boundsMm[5]+16000));
    let low=r.terrain.baseMm-reach, high=r.terrain.baseMm+reach, min=0,max=0, most=0;
    for(const l of all) {
      if(l.s.id>s.id){const [a,d]=under(l);min+=a;max+=d;}
      else if(l.b[0]<=b[3] && l.b[3]>=b[0] && l.b[2]<=b[5] && l.b[5]>=b[2])most+=l.most;
    }
    const clips=()=>low+Math.min(0,min)<r.boundsMm[1]+250 || high+Math.max(0,max)>r.boundsMm[4]-250;
    // What lies below only matters for the clipping. Where the most it can add stays far from the ends, nobody has to look.
    low-=most;high+=most;
    if(clips()){
      low=r.terrain.baseMm-reach;high=r.terrain.baseMm+reach;
      for(const l of all)if(l.s.id<=s.id){const [a,d]=under(l);low+=a;high+=d;}
    }
    if(clips()){
      // Clipping can only shrink a shift towards zero. Intersect with
      // the envelope of all differences of clipped endpoint heights.
      min=Math.max(Math.min(0,min),clipHeight(r,low+min)-clipHeight(r,high));
      max=Math.min(Math.max(0,max),clipHeight(r,high+max)-clipHeight(r,low));
    }
    b[1]+=min;b[4]+=max;
  }
  cache.set(s,b);
  return b;
}

// Conservative elevation envelope in mm, over a patch specified in metres.
export function hillRange(r:Recipe,x:number,z:number,span:number):[number,number] {
  const reach=Math.ceil(r.terrain.heightMm*5/8);
  let min=r.terrain.baseMm-reach,max=r.terrain.baseMm+reach;
  if (r.terrain.map) {
    const [dx,dz]=r.district ?? [0,0];
    const [low,high]=mapRange(r.terrain.map,r.seed,r.terrain.heightMm,
      x*1000+dx*DISTRICT_MM,z*1000+dz*DISTRICT_MM,span*1000);
    min=clipHeight(r,r.terrain.baseMm+low);max=clipHeight(r,r.terrain.baseMm+high);
  }
  if (r.boundsMm[1]!==-128000) return [min,max];
  for(const l of landscape(r)){
    const [a,b]=l.range(x*1000,z*1000,(x+span)*1000,(z+span)*1000);
    min+=a;max+=b;
  }
  return [clipHeight(r,min),clipHeight(r,max)];
}

/** The rolling hills' height at (x, z) mm: two octaves of noise over the base. */
export function hillsHeight(r: Recipe, x: number, z: number): number {
  let lift=0;
  if(r.boundsMm[1]===-128000)for(const l of layersAt(r,x,z))lift+=l.sample(x,z);
  const base=baseHeight(r,x,z);
  return r.boundsMm[1]===-128000 ? clipHeight(r,base+lift) : base;
}
function baseHeight(r:Recipe,x:number,z:number) {
  const { baseMm, heightMm } = r.terrain;
  if(r.district){x+=r.district[0]*DISTRICT_MM;z+=r.district[1]*DISTRICT_MM;}
  if(r.terrain.map)return clipHeight(r,baseMm+mapHeight(r.terrain.map,r.seed,heightMm,x,z));
  const broad = valueNoise(r.seed, x, z, 16000, 0);
  const fine = valueNoise(r.seed, x, z, 5000, 1);
  return baseMm + idiv(broad * heightMm, 65535) + idiv(fine * idiv(heightMm, 4), 65535) - idiv(heightMm * 5, 8);
}

/** A stroke's box (min and max corners, mm), its brush and margin included: it reaches samples inside, and no others. */
export const verticalReach=(s:Stroke)=>s.op==="smooth"&&s.profile?smoothReach(s.radiusMm):s.radiusMm;
export function strokeBox(s: Stroke): [number, number, number, number, number, number] {
  // Erosion has zero weight outside its radius. The halo for normals is
  // included by the chunk intersection, independently of this brush bound.
  const reach = strokeReach(s);
  const box: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of s.pointsMm) {
    for (let k = 0; k < 3; k++) {
      const span=k===1 && s.profile ? verticalReach(s) : reach;
      box[k] = Math.min(box[k]!, p[k]! - span);
      box[k + 3] = Math.max(box[k + 3]!, p[k]! + span);
    }
  }
  return box;
}

/** How far (mm, rounded to whole) a point is from a stroke's surface: below 0 inside its brush. */
export function strokeDistance(s: Stroke, x: number, y: number, z: number, near?: readonly number[]): number {
  const pts = s.pointsMm;
  let best = Infinity;
  if (pts.length === 1) {
    const [ax, ay, az] = pts[0]!;
    best = (x - ax) * (x - ax) + (y - ay) * (y - ay) + (z - az) * (z - az);
  }
  for (let q = near ? 0 : 1, count = near?.length ?? pts.length; q < count; q++) {
    const n = near ? near[q]! : q;
    if (!n) continue;
    const [ax, ay, az] = pts[n - 1]!;
    const [bx, by, bz] = pts[n]!;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const px = x - ax, py = y - ay, pz = z - az;
    const len2 = ux * ux + uy * uy + uz * uz;
    let t = (px * ux + py * uy + pz * uz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.round(Math.sqrt(best)) - s.radiusMm;
}

const saturate = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Shared with the inspector. Distance is a fraction of the outer radius. */
export function influence(distance: number, core: number, curve: string) {
  const t = saturate((1 - distance) / (1 - core / 100));
  return curve === "ridge" ? t*t : curve === "linear" ? t : ease(t);
}

type Column = { target: number; weight: number; delta: number };

// One stamp for the nearest part of the swept path. On a switchback,
// interpolate between the two closest passes where their shoulders meet.
// Count local minima along the path, not every recorded pointer sample:
// subdividing a straight line must not bias it towards the denser side.
export function contact(s: Stroke, x: number, z: number, segments?: number[]) {
  const p = s.profile!, pts = s.pointsMm, radius = s.radiusMm, r2 = radius * radius;
  let best = r2, target = 0, side = (x-pts[0]![0])/radius;
  let second = r2, otherY = 0, otherSide = 0;
  for (let q = 0, count = segments?.length ?? pts.length; q < count; q++) {
    const n = segments ? segments[q]! : q;
    if (!n && pts.length > 1) continue;
    const a = pts[n ? n-1 : 0]!, b = pts[n]!;
    const dx = b[0]-a[0], dz = b[2]-a[2], px = x-a[0], pz = z-a[2];
    const len2 = dx*dx+dz*dz;
    const u = saturate((px*dx+pz*dz)/(len2 || 1));
    if (!u && n > 1) continue;
    const dist = (px-u*dx)**2 + (pz-u*dz)**2;
    if (dist >= second) continue;
    const next = pts[n+1];
    if (u === 1 && next && (x-b[0])*(next[0]-b[0])+(z-b[2])*(next[2]-b[2]) > 0) continue;
    const height = a[1] + (b[1]-a[1])*u;
    const offset = p.form && len2 ? (px*dz-pz*dx)/(radius*Math.sqrt(len2)) : (x-pts[0]![0])/radius;
    if (dist < best) {
      second = best;
      otherY = target;
      otherSide = side;
      best = dist;
      target = height;
      side = offset;
    } else {
      second = dist;
      otherY = height;
      otherSide = offset;
    }
  }
  if (best >= r2) return;
  if (second < r2 && (target !== otherY || side !== otherSide)) {
    // Leave separate floors alone and protect the centre of each pass.
    // The second path contributes nothing at its rim and half at a tie.
    const ratio = second ? (best/second)*((r2-second)/(r2-best)) : 1;
    const share = ratio/(1+ratio)*ease(saturate(2-2*Math.abs(target-otherY)/radius));
    target += (otherY-target)*share;
    side += (otherSide-side)*share;
  }
  return {target,weight:influence(Math.sqrt(best)/radius,p.core,p.curve),side,best};
}
export function profileColumn(r: Pick<Recipe,"seed"|"district"|"boundsMm">, s: Stroke, x: number, z: number, segments?: number[]): Column | undefined {
  const hit=contact(s,x,z,segments);
  return hit && columnFrom(r,s,hit,x,z);
}

/** The noise of the last spacing asked for at one place: strokes of the same grain share it. */
export type Waves = { seed?:number; size:number; x:number; z:number; warp:number; wide:number; grain:number };
export type Contact = NonNullable<ReturnType<typeof contact>>;
/** What a brush does in one column, once it is known how near its path is. */
export function columnFrom(r: Pick<Recipe,"seed"|"district"|"boundsMm">, s: Stroke, hit: Contact, x: number, z: number, waves?: Waves): Column | undefined {
  const {target,weight,side,best}=hit,p=s.profile!,radius=s.radiusMm;
  if(s.flow){
    const delta=-displacement(s,x,z,r.boundsMm[3]);
    return Math.abs(delta)<.5 ? undefined : {target,weight,delta};
  }
  if (p.curve === "level") return {target:s.pointsMm[0]![1], weight, delta:0};
  if (s.op === "smooth") return {target, weight:weight*s.strength!/3, delta:0};
  // A wavelength shorter than a pair of control cells aliases into spikes.
  const size = featureSize(p.scale,p.pitchMm);
  let relief = 1;
  if (s.op === "erode" || p.noise || p.form) {
    if(r.district){x+=r.district[0]*DISTRICT_MM;z+=r.district[1]*DISTRICT_MM;}
    const seed = layersBuild ? (s as Partial<LayerStroke>).reliefSeed ?? r.seed : r.seed;
    const wave = (a:number, b:number, length:number, octave:number) =>
      valueNoise(seed, Math.round(a), Math.round(b), Math.round(length), octave)/32768 - 1;
    const known = waves?.size===size && waves.x===x && waves.z===z && (!layersBuild || waves.seed===seed);
    const warp = known ? waves.warp : wave(x,z,size*1.5,5)*size*.38;
    const wide = known ? waves.wide : wave(x+warp,z-warp,size,6);
    const grain = known ? waves.grain : wave(x,z,Math.max(500,size*.36),7);
    if(waves && !known){if(layersBuild)waves.seed=seed;waves.size=size;waves.x=x;waves.z=z;waves.warp=warp;waves.wide=wide;waves.grain=grain;}
    const noise = p.noise/100;
    if (s.op === "erode") {
      // Seeded channels and beds stay registered across neighbouring passes.
      const ridge = (w:number) => (1-Math.abs(w))**2;
      const channel = s.pattern === "strata" ? ridge(wave(x*.35, 2*target+(x-z)*.22+warp*.35,size,8))
        : s.pattern === "gullies" ? ridge(wave(x*1.8+warp,z*.38,size,9))**2
        : s.pattern === "scree" ? Math.abs(grain)*.7 + Math.abs(wide)*.3
        : ridge(wide);
      relief = (.14 + .86*channel) * (1 + noise*.65*grain) * s.strength!/2;
    } else if(p.form){
      const fracture=wave(x+warp,z*.51-warp,size*.61,11);
      relief=shape(p.form,Math.sqrt(best)/radius,side,wide,grain,fracture,noise);
    } else relief += noise*(.7*wide + .3*grain);
  }
  const delta = Math.min(p.pitchMm ? Math.min(320000,radius) : radius*.45,p.height*relief) * (s.op === "add" ? -1 : 1);
  return {target, weight, delta};
}

export function applyProfile(s: Stroke, col: Column, f: number, y: number, wear?: Uint8Array, at = 0) {
  // Fade with the farther of the sample and the existing ground. The
  // field is a signed offset, so dy-f estimates where that ground lies
  // relative to the stroke. A strong pass grazing a cliff used to move
  // the air above the slope more than the slope itself, creating a
  // detached shelf (or a sealed void with Dig). Keep the same fade for
  // the whole gap. Smooth also reaches above and below a narrow stroke.
  const dy = y-col.target;
  const reach = Math.max(Math.abs(dy), Math.abs(dy-f));
  const w = col.weight * ease(saturate(2 - 2*reach/verticalReach(s)));
  if (!w) return f;
  const blend = s.op === "smooth" || s.profile!.curve === "level";
  const next = clamp16(Math.round(f + w*(blend ? dy-f : col.delta)));
  if (s.shapeOnly) return next;
  if (wear && s.op === "erode") wear[at] = Math.max(0,Math.min(255, wear[at]! + Math.round(s.flow ? (next-f)*1.25 : w*140 + (next-f)*.4)));
  else if (wear && next !== f) wear[at] = 0;
  return next;
}

/** The ball on a wall or a ceiling: as on a floor, with the way its surface faces in place of up. */
function smoothAlong(s: Stroke, along: NonNullable<Stroke["along"]>, f: number, x: number, y: number, z: number, near?: readonly number[]): number {
  let best = s.radiusMm**2, i = -1, part = 0;
  for (let q = 0, count = near?.length ?? s.pointsMm.length; q < count; q++) {
    const n = near ? near[q]! : q;
    const [a,b,c] = s.pointsMm[Math.max(0,n-1)]!, [u,v,w] = s.pointsMm[n]!, dx = u-a, dy = v-b, dz = w-c;
    const t = Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy+(z-c)*dz)/(dx*dx+dy*dy+dz*dz||1)));
    const dist = (x-a-t*dx)**2+(y-b-t*dy)**2+(z-c-t*dz)**2;
    if (dist < best) { best = dist; i = n; part = t; }
  }
  if (i < 0) return f;
  const j = Math.max(0,i-1), [a,b,c] = s.pointsMm[j]!, [u,v,w] = s.pointsMm[i]!, d = along[j]!, e = along[i]!;
  const p = d[0]+(e[0]-d[0])*part, q = d[1]+(e[1]-d[1])*part, r = d[2]+(e[2]-d[2])*part;
  const out = ((x-a-(u-a)*part)*p+(y-b-(v-b)*part)*q+(z-c-(w-c)*part)*r)/Math.sqrt(p*p+q*q+r*r);
  const t = 1-Math.sqrt(best)/s.radiusMm;
  return clamp16(Math.round(f+(out-f)*t*t*(3-2*t)*s.strength!/3));
}

/** So many samples along each side of a block that is asked at once which parts of a stroke matter to it. */
const BLOCK = 8;
/**
 * The parts of a stroke that can be the nearest one somewhere in this box (mm), by their original numbers: whoever asks only
 * these gets, to the bit, what the whole stroke gives. A part whose own box is farther away than another part is at most is
 * never the nearest. `of`: only these are looked at. Smoothing measures how far beside its path a spot is by the ground alone,
 * so its most is worked out that way, which is never less. Where a brush ends at its radius, nothing beyond that is given.
 */
function nearestParts(s: Stroke, lo: readonly number[], hi: readonly number[], of?: readonly number[]): number[] {
  const pts = s.pointsMm, count = of?.length ?? pts.length;
  // Surface stamps blend all overlapping contacts. Cull only disjoint
  // footprints, retaining their exact order at chunk and block seams.
  if(s.skin){
    const ids:number[]=[], r=s.radiusMm;
    for(let q=0;q<count;q++){
      const i=of?of[q]:q, p=pts[i];
      if(p[0]+r>=lo[0] && p[0]-r<=hi[0] && p[1]+r>=lo[1] && p[1]-r<=hi[1] &&
          p[2]+r>=lo[2] && p[2]-r<=hi[2])ids.push(i);
    }
    return ids;
  }
  const away = new Float64Array(count);
  let most = s.op === "smooth" || s.op === "erode" ? s.radiusMm : Infinity;
  for (let q = 0; q < count; q++) {
    const n = of ? of[q]! : q, a = pts[Math.max(0, n - 1)]!, b = pts[n]!;
    let gap = 0, farA = 0, farB = 0, up = 0;
    for (let k = 0; k < 3; k++) {
      const p = a[k]!, u = b[k]!, l = lo[k]!, h = hi[k]!, d = Math.max(0, l - Math.max(p, u), Math.min(p, u) - h);
      gap += d * d;
      const e = Math.max(Math.abs(p - l), Math.abs(p - h)), g = Math.max(Math.abs(u - l), Math.abs(u - h));
      if (k === 1) up = Math.max(e, g);
      else { farA += e * e; farB += g * g; }
    }
    away[q] = Math.sqrt(gap);
    // The first point is a part of its own only in a stroke of one.
    if (n || pts.length === 1) most = Math.min(most, Math.sqrt(Math.min(farA, farB) + up * up));
  }
  const ids: number[] = [];
  // A millimetre more than sums of this size can be off by.
  for (let q = 0; q < count; q++) if (away[q]! <= most + 1) ids.push(of ? of[q]! : q);
  return ids;
}

// A pass is evaluated once over the swept brush, independent of how long a
// hand lingered. Anchor channels and bedding in recipe space across passes.
// Legacy erosion only cuts. Baked transport can also deposit on the working layer.
function sculpt(r: Recipe, s: Stroke, f: number, x: number, y: number, z: number, wear?: Uint8Array, at = 0, near?: readonly number[]): number {
  if(s.skin){
    const delta=skinDelta(s,f,x,y,z,near);
    if(wear && delta && !s.shapeOnly)wear[at]=s.op==="erode"?Math.min(255,wear[at]+Math.abs(delta)):0;
    return clamp16(f-delta);
  }
  if (s.profile) {
    const col = profileColumn(r,s,x,z);
    return col ? applyProfile(s,col,f,y,wear,at) : f;
  }
  // Each target is a local average of the original surface sampled by the author.
  // Pin those targets into the gesture. Replaying overlapping passes never
  // recursively resamples the previous fields or reads outside a chunk halo.
  if(s.along)return smoothAlong(s,s.along,f,x,y,z,near);
  if(s.op==="smooth"){
    let best=s.radiusMm**2,target=0;
    for(let q=0,count=near?.length??s.pointsMm.length;q<count;q++){
      const i=near?near[q]!:q;
      const [a,b,c]=s.pointsMm[Math.max(0,i-1)], [u,v,w]=s.pointsMm[i];
      const dx=u-a,dy=v-b,dz=w-c;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1)));
      const h=b+dy*t;
      const dist=(x-a-t*dx)**2+(z-c-t*dz)**2+(y-h)**2;
      if(dist<best){best=dist;target=h;}
    }
    const t=1-Math.sqrt(best)/s.radiusMm;
    return clamp16(Math.round(f+(y-target-f)*t*t*(3-2*t)*s.strength!/3));
  }
  const d = strokeDistance(s, x, y, z, near);
  if (s.op !== "erode") {
    const next = clamp16(s.op === "add" ? Math.min(f, d) : Math.max(f, -d));
    if (wear && next !== f) wear[at] = 0;
    return next;
  }
  if (d >= 0) return f;
  const t = -d / s.radiusMm;
  const weight = t * t * (3 - 2 * t) * s.strength! / 3;
  const seed = layersBuild ? (s as Partial<LayerStroke>).reliefSeed ?? r.seed : r.seed;
  if(r.district){x+=r.district[0]*DISTRICT_MM;z+=r.district[1]*DISTRICT_MM;}
  const warp = idiv(valueNoise(seed, x, z, 2250, 2) - 32768, 64);
  // Runoff follows winding ridges of noise. Strata cut along gently tilted beds.
  const band = s.pattern === "strata"
    ? valueNoise(seed, x + z, 3 * y + warp + idiv(x - z, 6), 1250, 3)
    : valueNoise(seed, x + warp, z - warp, 1450, 4);
  const ridge = 1 - Math.abs(band - 32768) / 32768;
  const relief = ridge * ridge;
  if (wear && !s.shapeOnly) wear[at] = Math.min(255, wear[at]! + Math.round(weight * (270 + relief * 180)));
  // Cap the high frequency term on large brushes to avoid deep spikes.
  return clamp16(f + Math.round(weight * (s.radiusMm * 0.11 + Math.min(550, s.radiusMm * 0.18) * relief)));
}

// Pre-existing terrain must not stamp itself back onto a newly cut channel.
// Older maps have no creation sequence, so only explicitly new strokes apply.
export const follows = (m:Mark, s:Stroke) => m.after === undefined ? s.bank : s.id > m.after;
const waterCache = new WeakMap<Recipe,Studio>();
const bedCache = new WeakMap<Recipe,ReturnType<typeof basin>>();

// Use the very same height, noise, falloff, volume and erosion operations as
// the dry brush, sampled on the old bed once instead of at every voxel.
function shift(r:Recipe,s:Stroke,x:number,z:number,y:number) {
  return s.profile?.pitchMm ? layer(r,s).sample(x,z) : -sculpt(r,s,0,x,y,z);
}

// Ignore the entire pre-water history. Keep a two-metre index of only
// relevant strokes for centreline queries on long or meandering rivers.
function bankEdits(r:Recipe, marks:Mark[]) {
  let first = Infinity, legacy = false;
  for (const m of marks) {
    if (m.after === undefined) legacy = true;
    else first = Math.min(first,m.after);
  }
  return r.edits.filter(s=>s.id>first || (legacy && s.bank));
}

// A large uplift can take a channel above the water raster's ceiling,
// or leave a hanging stream below it. Keep its continuous supported reach
// and retain the original slot even when temporarily dry: waterfall rocks
// and editor selections refer to the mark's index. Sample the immutable
// base only. Later sculpt strokes are accounted for separately below.
function supportedReach(r:Recipe,m:Mark):Mark {
  if(m.followBank===undefined)return m;
  const slack=Math.max(1500,m.depth??350), high=tallWater(m);
  let from=0,start=0,length=0;
  for(let i=0;i<m.points.length;i++){
    const [x,z,h]=m.points[i],y=baseHeight(r,x,z);
    if(!high && y>24000 || Math.abs(y-h)>slack){
      from=i+1;
    }else if(i-from+1>=length){
      start=from;
      length=i-from+1;
    }
  }
  if(length===m.points.length)return m;
  if(m.kind==="river" && length<2)length=0;
  return {...m,points:m.points.slice(start,start+length)};
}

/** Render, collision and dirty tracking use this transient copy. Never feed
 * it back into the save, or the next pass would apply each stroke twice. */
export function adjustedStudio(r:Recipe): Studio | undefined {
  const source=r.studio;
  if (!source?.marks) return source;
  const cached = waterCache.get(r);
  if (cached) return cached;
  const visible=source.marks.some(m=>m.followBank!==undefined)
    ? source.marks.map(m=>supportedReach(r,m)) : source.marks;
  const input=visible===source.marks ? source : {...source,marks:visible};
  if(input!==source)waterCache.set(r,input);
  if(!r.edits.length)return input;
  const rivers = visible.filter(m=>m.kind==="river" && m.points.length);
  if (!rivers.length) return input;
  const edits = bankEdits(r,rivers);
  if (!edits.length) return input;
  const half=r.boundsMm[3], stride=Math.ceil(2*half/2000);
  const waterCell = (v:number) => Math.min(stride-1,Math.max(0,Math.floor((v+half)/2000)));
  // Store each broad pass once instead of copying a reference into
  // up to 102,400 cells. Merge by ID at each sample to preserve replay.
  type Entry={s:Stroke,b:ReturnType<typeof strokeBox>};
  const cells:Entry[][]=[], broad:Entry[]=[];
  for (const s of edits) {
    const b=strokeBox(s), entry={s,b};
    const x0=waterCell(b[0]),x1=waterCell(b[3]),z0=waterCell(b[2]),z1=waterCell(b[5]);
    if((x1-x0+1)*(z1-z0+1)>256){broad.push(entry);continue;}
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++) (cells[i+j*stride]??=[]).push(entry);
  }
  let changed = false;
  const pools = visible.filter(m=>m.kind==="pond" && m.points.length);
  const marks = visible.map(m=>{
    if (m.kind !== "river") return m;
    const ends = m.points.length>1 ? pools.filter(p=>overPool(p,m.points[0]) || overPool(p,m.points.at(-1)!)) : [];
    const depth = m.depth ?? 350, [lowest,highest] = limits(m);
    // A few intermediate samples let a short brush change the middle of a
    // long reach. Preserve the authored lip and landing of steep drops.
    const points: Mark["points"] = [];
    let moved = false, spare = 96 - m.points.length, joins = false, shore: Mark["points"][number]|undefined;
    const floor: number[] = [];
    for (let i=0;i<m.points.length;i++) {
      const [a,b,h] = m.points[Math.max(0,i-1)], [u,v,w] = m.points[i];
      const run = Math.hypot(u-a,v-b);
      const steps = h-w > run*.75 ? 1 : Math.min(spare+1, Math.max(1,Math.ceil(run/1000)));
      for (let j=1;j<=steps;j++) {
        const x=Math.round(a+(u-a)*j/steps), z=Math.round(b+(v-b)*j/steps);
        const level=Math.round(h+(w-h)*j/steps);
        // `was` is the surface without the strokes that keep water joined: it is what an older world shows.
        let y=level, was=level, joined=false;
        // Over the lake it comes from or runs into, the lake is the surface: sculpting its bed moves no water.
        const still=ends.some(p=>overPool(p,[x,z]));
        const local=cells[waterCell(x)+stride*waterCell(z)]??[];
        let left=0,right=0;
        while(left<local.length || right<broad.length){
          const {s,b}=right>=broad.length || left<local.length && local[left].s.id<broad[right].s.id
            ? local[left++] : broad[right++];
          if (!follows(m,s) || x<b[0] || x>b[3] || z<b[2] || z>b[5] || y-depth<b[1] || y-depth>b[4]) continue;
          if(s.joins && still)continue;
          // Only a direct hit on the centre moves the surface. Ponds remain level.
          const by=Math.round(Math.min(180,Math.max(-180,.2*shift(r,s,x,z,y-depth))));
          y+=by;
          if(s.joins)joined=true; else was+=by;
        }
        if(still)shore=[x,z,y];
        // Dug just outside the lake, the water runs down from the lake's edge instead of dropping off it.
        else if(joined && shore && y<was)y=Math.max(y,Math.min(was,Math.round(shore[2]-.12*Math.hypot(x-shore[0],z-shore[1]))));
        joins||=joined;
        if (j<steps && y===level) continue;
        if (j<steps) spare--;
        moved ||= y!==level;
        points.push([x,z,Math.max(lowest,Math.min(highest,y))]);
        floor.push(was);
      }
    }
    if (!moved) return m;
    // No uphill reaches even after a strong cut just above the outlet.
    for (let i=1;i<points.length;i++) {points[i][2]=Math.min(points[i][2],points[i-1][2]);floor[i]=Math.min(floor[i],floor[i-1]);}
    // Dug deeper than the lake it runs into, a reach fills from the lake. It never climbs up to it.
    const into=!joins ? [] : ends.filter(p=>overPool(p,m.points.at(-1)!)).map(p=>p.points[0][2]);
    if(into.length){
      const level=Math.max(...into);
      if(m.points[0][2]>=level)points.forEach((p,i)=>{p[2]=Math.max(p[2],Math.min(level,floor[i]));});
    }
    changed=true;
    return {...m,points};
  });
  const result = changed ? {...input,marks} : input;
  waterCache.set(r,result);
  return result;
}

// The local page worker already built this exact field for root probes.
// Structured cloning drops the weak lookup from samples to world windows.
export function restoreBed(r:Recipe,bed:Plan|null){
  if(bed){
    locateBed(bed);
    if(bed.pages)for(const page of bed.pages.values())locateBed(page);
  }
  bedCache.set(r,bed);
}

/** A change of buildings and things alone leaves every water where it was: what was worked out for `from` holds for `to`. */
export function sameWaters(from:Recipe,to:Recipe){
  const known=waterCache.get(from),bed=bedCache.get(from);
  if(known && to.studio)waterCache.set(to,known.marks===from.studio?.marks ? to.studio : {...to.studio,marks:known.marks});
  if(bed!==undefined)bedCache.set(to,bed);
}

export function sculptedBasin(r:Recipe, cache?: BasinCache) {
  const prior = bedCache.get(r);
  if (prior !== undefined) return prior;
  const studio = adjustedStudio(r);
  const adjusted = studio===r.studio ? r : {...r,studio};
  const bed = cache ? cache.read(adjusted) : basin(adjusted);
  if (!bed || (!bed.banks && !bed.pages)) {
    bedCache.set(r,bed);
    return bed;
  }
  const marks = channels(adjusted), edits=bankEdits(r,marks).map(s=>({s,b:strokeBox(s)}));
  const result=!edits.length ? bed : bed.pages ? pageIndex(sculptPages(r,bed.pages,marks,edits,cache)) : sculptPage(r,bed,marks,edits);
  bedCache.set(r,result);
  return result;
}

// Every page with the strokes over it. A page that lies on the same bed under the same strokes as in the world before is
// that page: a stroke reaches a few, and Undo, somebody else's stroke or one taken out below others is told by the text.
function sculptPages(r:Recipe,beds:Map<number,Plan>,marks:Mark[],edits:{s:Stroke;b:ReturnType<typeof strokeBox>}[],cache?:BasinCache) {
  if(!cache)return new Map([...beds].map(([key,bed])=>[key,sculptPage(r,bed,marks,edits)]));
  const world=JSON.stringify([r.seed,r.district,r.grid,r.boundsMm,r.terrain,marks.map(m=>m.after??-1)]);
  const all=edits.map(e=>({...e,text:JSON.stringify(e.s)})), was=cache.sculpted, now:NonNullable<BasinCache["sculpted"]>=new Map();
  for(const [key,bed] of beds) {
    const [x0,z0,x1,z1]=pageBox(key), over=all.filter(({b})=>b[0]<=x1 && b[3]>=x0 && b[2]<=z1 && b[5]>=z0);
    const text=world+over.map(e=>e.text).join(), old=was?.get(key);
    now.set(key,{bed,text,page:old?.bed===bed && old.text===text ? old.page : sculptPage(r,bed,marks,over)});
  }
  // The world that is open holds these pages itself: kept beside a bed that is, they cost no memory of their own.
  cache.sculpted=cache.keeps ? now : undefined;
  return new Map([...now].map(([key,{page}])=>[key,page]));
}

/**
 * The streams under a stroke still being drawn, exactly as the finished
 * stroke will cut them, but only for the pages under the patches asked for.
 * So the cost follows the brush, not the stroke's length or the map's water.
 * `r` is the open map, `base`, with the stroke added. It must serve no other patch.
 */
export function previewBasin(base:Recipe, r:Recipe, tip:Stroke, patches:{x:number;z:number;span:number}[], cache:BasinCache) {
  if(r.boundsMm[3]!==320000)return;
  const prior=sculptedBasin(base,cache);
  if(!prior)return;
  const over=(r:Recipe)=>{const studio=adjustedStudio(r);return studio===r.studio ? r : {...r,studio};};
  const before=over(base), after=over(r), marks=channels(after), raw=cache.read(before);
  // A stroke that crosses a stream moves its centre, and so the reach below.
  const same=raw?.pages && needsBanks(before,marks)===needsBanks(after,marks) && String(r.boundsMm)===String(base.boundsMm) &&
    (after.studio===before.studio || JSON.stringify(marks)===JSON.stringify(channels(before)));
  const resolved=resolveMouths(marks,r.studio?.sea), edits=bankEdits(r,marks).map(s=>({s,b:strokeBox(s)})), b=strokeBox(tip);
  const pages=new Map<number,Plan>();
  for(const key of same ? raw.pages!.keys() : bedPages(after,resolved)){
    const [x0,z0,x1,z1]=pageBox(key);
    const reaches=(x:number,z:number,X:number,Z:number)=>x<=x1 && X>=x0 && z<=z1 && Z>=z0;
    // A patch also samples its neighbours' edge, for normals and seams.
    const shown=patches.some(({x,z,span})=>{
      const halo=span*1000/8;
      return reaches(x*1000-halo,z*1000-halo,(x+span)*1000+halo,(z+span)*1000+halo);
    });
    const kept=prior.pages?.get(key);
    if(kept && (!shown || same && !reaches(b[0],b[2],b[3],b[5])))pages.set(key,kept);
    else if(shown)pages.set(key,sculptPage(r,same ? raw.pages!.get(key)! : bedPage(after,resolved,key),marks,edits));
  }
  bedCache.set(r,pageIndex(pages));
}

// A shore that was dug away becomes a sloping bank, on both sides of the water's edge. The edge alone is one sample
// wide: left standing by itself it is a thin, jagged wall. How far below the edge the ground may lie, by how far it is
// off, in mm. The reach stays inside a page's halo, so neighbouring pages agree about it.
const bankReach=1750, bankDrop=(d:number)=>.35*d+.00065*d*d;
function slopeBanks(bed:Plan,cut:Heights,fill:Heights,dug:Float32Array,edge:Uint8Array) {
  const {size,rim}=bed, far=1e6, off=new Float32Array(cut.length).fill(far), top=new Float32Array(cut.length);
  for(let i=0;i<cut.length;i++)if(edge[i]){off[i]=0;top[i]=rim![i];}
  const near=(i:number,q:number,step:number)=>{if(off[q]+step<off[i]){off[i]=off[q]+step;top[i]=top[q];}};
  for(let z=0;z<size;z++)for(let x=0;x<size;x++){
    const i=x+z*size;
    if(x)near(i,i-1,250);
    if(z){near(i,i-size,250);if(x)near(i,i-size-1,354);if(x<size-1)near(i,i-size+1,354);}
  }
  for(let z=size-1;z>=0;z--)for(let x=size-1;x>=0;x--){
    const i=x+z*size;
    if(x<size-1)near(i,i+1,250);
    if(z<size-1){near(i,i+size,250);if(x)near(i,i+size-1,354);if(x<size-1)near(i,i+size+1,354);}
    if(!off[i] || off[i]>bankReach || !dug[i] || fill[i]===32767)continue;
    // Only what was dug away is put back, fading out where the digging does: never a bank on untouched ground.
    const y=Math.round(Math.min(bed.cut[i],top[i]-bankDrop(off[i])-1500*(1-saturate(dug[i]/400))));
    if(y<=fill[i])continue;
    fill[i]=y;
    cut[i]=Math.max(cut[i],y);
  }
}
function sculptPage(r:Recipe,bed:Plan,marks:Mark[],edits:{s:Stroke;b:ReturnType<typeof strokeBox>}[]):Plan{
  if(!bed.banks)return bed;
  // The raw bed already contains its rim. Copy only when an edit
  // reaches an owned sample. Most 32 m pages are untouched by a drag.
  let cut=bed.cut,fill=bed.fill,dug:Float32Array|undefined;
  const lo = (v:number)=>Math.max(0,Math.ceil(v/250));
  const hi = (v:number)=>Math.min(bed.size-1,Math.floor(v/250));
  // Point by point, each with all its strokes in order: the strokes at a point then share the noise they have in common.
  const waves:Waves={size:-1,x:0,z:0,warp:0,wide:0,grain:0};
  const over=edits.map(({s,b})=>({s,low:b[1],high:b[4],x0:lo(b[0]-bed.minX),x1:hi(b[3]-bed.minX),z0:lo(b[2]-bed.minZ),z1:hi(b[5]-bed.minZ)})).filter(e=>e.x0<=e.x1 && e.z0<=e.z1);
  const span=over.length ? marks.map(limits) : [];
  const right=Math.max(-1,...over.map(e=>e.x1)), last=Math.max(-1,...over.map(e=>e.z1));
  for (let j=Math.min(bed.size,...over.map(e=>e.z0)); j<=last; j++) {
    const row=over.filter(e=>j>=e.z0 && j<=e.z1);
    if(row.length)for (let i=Math.min(...row.map(e=>e.x0)); i<=right; i++) {
      const id=i+j*bed.size, owner=bed.banks[id];
      if (!owner) continue;
      const mark=marks[(owner>>6)-1], [lowest,highest]=span[(owner>>6)-1], x=i*250+bed.minX, z=j*250+bed.minZ;
      // The channel already follows a fifth of a direct stroke. Keep its
      // centre supported, gradually returning full control toward dry land.
      const width=(owner&63)/63;
      const weight=.2+.8*ease(saturate((width-.25)/.7));
      for (const {s,low:bottom,high,x0,x1} of row) {
        if (i<x0 || i>x1 || !follows(mark,s)) continue;
        // How the brush lies over this point is the same at every height: asked once for the bed and its support.
        let col:Column|undefined|null=null;
        const moved=(y:number)=>{
          if(y<bottom || y>high)return 0;
          if(!s.profile || s.profile.pitchMm)return shift(r,s,x,z,y);
          if(col===null){const hit=contact(s,x,z);col=hit && columnFrom(r,s,hit,x,z,waves);}
          return col ? -applyProfile(s,col,0,y) : 0;
        };
        // Out on the shoulder the support lies near the ground and the ceiling far above it. Each follows the brush at its
        // own height: judged by the ceiling, a brush would dig the land around and leave the shoulder standing as a ridge.
        const y=cut[id], low=fill && fill[id]!==32767 ? fill[id] : y;
        const delta=moved(y), under=low===y || !s.joins ? delta : moved(low);
        if(!delta && !under)continue;
        if(cut===bed.cut){cut=cut.slice();fill=fill?.slice();}
        if(s.joins && bed.rim && (dug || under<0)){dug??=new Float32Array(cut.length);dug[id]=Math.max(0,dug[id]-under);}
        cut[id]=aside(Math.max(lowest+250,Math.min(highest, y+Math.round(weight*delta))));
        if(fill && fill[id]!==32767){
          fill[id]=aside(Math.max(lowest,Math.min(highest,low+Math.round(weight*under))));
          if(s.joins)cut[id]=Math.max(cut[id],fill[id]);
        }
      }
    }
  }
  if(cut===bed.cut)return bed;
  // Lowered banks can widen a channel up to its last drawn corner.
  // Reapply the minimum after sculpting so the sheet cannot float.
  if (bed.rim && fill) {
    let edge:Uint8Array|undefined;
    for(let i=0;i<cut.length;i++) {
      const y=bed.rim[i];
      if(y===32767)continue;
      if(dug?.[i] && cut[i]<y)(edge??=new Uint8Array(cut.length))[i]=1;
      cut[i]=Math.max(cut[i],y);
      fill[i]=Math.max(fill[i],y);
    }
    if(edge)slopeBanks(bed,cut,fill,dug!,edge);
  }
  const plan={cut,fill,minX:bed.minX,minZ:bed.minZ,size:bed.size};
  locateBed(plan);
  return plan;
}

/** One chunk's samples, its halo included: (n + 1 + 2·HALO)³ Int16 values, x fastest, then y, then z. */
export interface ChunkField {
  key: string;
  /** Samples along each axis. */
  size: number;
  /** The global sample index of this array's first sample along each axis (the halo's). */
  origin: [number, number, number];
  values: Int16Array;
  /** Optional exposure at corners. Only the mesher needs this, never the walking sampler. */
  wear?: Uint8Array;
  /** Whether any sample is solid and any is air: whether there is a surface to mesh. */
  crosses: boolean;
}

/** The samples a chunk spans, as global indices: [lo, hi] along each axis, halo included. */
export function chunkSpan(r: Recipe, c: ChunkKey): { origin: [number, number, number]; size: number } {
  const n = r.grid.chunkCells;
  return { origin: [c.cx * n - HALO, c.cy * n - HALO, c.cz * n - HALO], size: n + 1 + 2 * HALO };
}

// A column invalidation uses cy=0 as its key. The streaming planner
// independently resolves the actual occupied layers of that column.
function dirtyBox(r:Recipe,s:Stroke) {
  const b=liftedBox(r,s);
  if(s.profile?.pitchMm)b[1]=b[4]=r.grid.chunkCells*r.grid.cellMm/2;
  return b;
}

/** Whether a chunk (or landscape column) must be refreshed, halo included. */
export function strokeTouches(r: Recipe, s: Stroke, c: ChunkKey): boolean {
  const { origin, size } = chunkSpan(r, c);
  const cell = r.grid.cellMm;
  const b = dirtyBox(r,s);
  for (let k = 0; k < 3; k++) if (origin[k]! * cell > b[k + 3]! || (origin[k]! + size - 1) * cell < b[k]!) return false;
  return true;
}

/** Every chunk inside the recipe's bounds whose samples a stroke reaches. */
export function chunksTouched(r: Recipe, s: Stroke, streamed=false): ChunkKey[] {
  const span = r.grid.chunkCells * r.grid.cellMm;
  // The streaming planner only consumes cx and cz. Do not build (and
  // transfer) up to 64 copies of one column for a broad surface edit.
  // Use a fresh box so the cached vertical bounds stay valid for meshing.
  if(streamed && s.profile && s.radiusMm>=span){
    const box=strokeBox(s);
    box[1]=box[4]=span/2;
    return alongPath(r,s,boxChunks(r,box,span),span);
  }
  return alongPath(r,s,boxChunks(r,dirtyBox(r,s),span),span);
}

/**
 * How many the whole rectangle around a stroke holds. In a shared session every page counts a stroke, and all must come to the
 * same answer: this is how pages from before `alongPath` count.
 */
export const chunksAround = (r: Recipe, s: Stroke): number => boxChunks(r,dirtyBox(r,s),r.grid.chunkCells*r.grid.cellMm).length;

/** Without those that only the rectangle around the stroke holds: seen from above, its brush never came near them. */
function alongPath(r:Recipe,s:Stroke,all:ChunkKey[],span:number):ChunkKey[] {
  if(all.length<3 || s.pointsMm.length<2 || s.profile?.pitchMm)return all;
  // A tunnel writes how far away it is into the samples around it. On a steep slope one of those can still be beside the ground,
  // and tilt its light: a metre more, and what is left out is the same surface.
  const beyond=s.profile || s.op==="smooth" || s.op==="erode" ? 0 : 1000;
  const reach=strokeReach(s)+HALO*r.grid.cellMm+1+beyond, columns=new Map<number,boolean>();
  return all.filter(({cx,cz})=>{
    const key=cx*4096+cz;
    let near=columns.get(key);
    if(near===undefined)columns.set(key,near=pathMeets(s.pointsMm,cx*span,cz*span,(cx+1)*span,(cz+1)*span,reach));
    return near;
  });
}

/** Whether a path, seen from above, comes as near as `reach` to this rectangle (mm). */
export function pathMeets(pts:Stroke["pointsMm"],x0:number,z0:number,x1:number,z1:number,reach:number):boolean {
  const most=reach*reach;
  const outside=(x:number,z:number)=>Math.max(x0-x,0,x-x1)**2+Math.max(z0-z,0,z-z1)**2;
  for(let i=pts.length>1?1:0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)]!,b=pts[i]!;
    if(Math.max(a[0],b[0])<x0-reach || Math.min(a[0],b[0])>x1+reach || Math.max(a[2],b[2])<z0-reach || Math.min(a[2],b[2])>z1+reach)continue;
    if(outside(a[0],a[2])<=most || outside(b[0],b[2])<=most)return true;
    const dx=b[0]-a[0],dz=b[2]-a[2],len=dx*dx+dz*dz;
    if(!len)continue;
    // Two shapes without a corner inside each other: one of the rectangle's corners is the nearest, or they cross.
    let side=0;
    for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]] as const){
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/len));
      if((x-a[0]-t*dx)**2+(z-a[2]-t*dz)**2<=most)return true;
      side|=dx*(z-a[2])-dz*(x-a[0])>0?1:2;
    }
    if(side===3 && Math.max(a[0],b[0])>=x0 && Math.min(a[0],b[0])<=x1 && Math.max(a[2],b[2])>=z0 && Math.min(a[2],b[2])<=z1)return true;
  }
  return false;
}

export function foundationChunks(r:Recipe,pads=foundations(r)){
  return pads.flatMap(p=>boxChunks(r,p.box,r.grid.chunkCells*r.grid.cellMm));
}

function boxChunks(r:Recipe,b:number[],span:number){
  const out: ChunkKey[] = [];
  // The last sample at (chunk + 1) * span + halo is inclusive, even at a negative border.
  const halo = HALO * r.grid.cellMm;
  const lo = (k: number) => Math.max(idiv(r.boundsMm[k]!, span), idiv(b[k]! - halo - 1, span));
  const hi = (k: number) => Math.min(idiv(r.boundsMm[k + 3]!, span) - 1, idiv(b[k + 3]! + halo, span));
  for (let cz = lo(2); cz <= hi(2); cz++) for (let cy = lo(1); cy <= hi(1); cy++) for (let cx = lo(0); cx <= hi(0); cx++) {
    out.push({ cx, cy, cz });
  }
  return out;
}

function heightTile(r: Recipe, origin: number[], size: number, cell = r.grid.cellMm): Int32Array {
  const heights = new Int32Array(size * size);
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) {
    heights[i + k * size] = hillsHeight(r, (origin[0]! + i) * cell, (origin[2]! + k) * cell);
  }
  return heights;
}

/** Only the immutable hills are shared across revisions. One bounded cache per worker. */
export class HillCache {
  private readonly tiles = new Map<string, Int32Array>();
  private base = "";
  private erosion?:string;
  private map?:Recipe["terrain"]["map"];
  private adjustment="";
  hits = 0;
  get(r: Recipe, origin: number[], size: number): Int32Array {
    if(r.boundsMm[1]===-128000)return heightTile(r,origin,size);
    const m=r.terrain.map, erosion=m?.erosion?.deltas;
    const base = [r.seed, r.district, r.terrain.preset, m?.kind, m?.spanMm, m?.roughness,
      r.terrain.baseMm, r.terrain.heightMm, r.grid.cellMm, size].join("/");
    if(this.map?.curve!==m?.curve || this.map?.regions!==m?.regions){
      const key=m?.curve || m?.regions ? JSON.stringify([m.curve,m.regions]) : "";
      if(this.adjustment!==key)this.tiles.clear();
      this.adjustment=key;
      this.map=m;
    }
    if (base !== this.base || this.erosion!==erosion) {
      this.erosion=erosion;
      this.tiles.clear();
      this.base = base;
    }
    const key = origin[0] + "," + origin[2];
    const existing = this.tiles.get(key);
    if (existing) {
      this.hits++;
      this.tiles.delete(key);
      this.tiles.set(key, existing);
      return existing;
    }
    const heights = heightTile(r, origin, size);
    // 64 default tiles are ~306 KiB. Bound custom grids to the same order of memory.
    const limit = Math.min(64, Math.floor(320 * 1024 / heights.byteLength));
    if (this.tiles.size >= limit) this.tiles.delete(this.tiles.keys().next().value!);
    this.tiles.set(key, heights);
    return heights;
  }
}

// The numeric part of applyProfile for indexed replay with no wear channel.
function profileSample(col: Column, f: number, y: number, far: number, blend: boolean) {
  const dy=y-col.target, distance=Math.max(Math.abs(dy),Math.abs(dy-f));
  if (distance>=far) return f;
  const w=col.weight*ease(Math.min(1,2-2*distance/far));
  const value=f+w*(blend ? dy-f : col.delta);
  // Round ties toward +infinity as in applyProfile. Test the fraction
  // instead of adding .5, which can cross a tie just below half a mm.
  const whole=Math.floor(value);
  return clamp16(whole+Number(value-whole>=.5));
}

/** Reuse one horizontal contact across a stack of cold blocks. Only the vertical
 * fade and the existing field vary with height. Preserve the order of rounding
 * in applyProfile, including the subtraction of later lifts. */
type Slab = { bottom: number; values: Int16Array; wear?: Uint8Array };
function project(r: Recipe, s: Stroke, origin: number[], size: number, cell: number, b: number[],
  slabs: Slab[], indexed: boolean, grain?: Waves[]) {
  const path = indexed ? pathContact(s, origin[0]!*cell, origin[2]!*cell, (size-1)*cell) : undefined;
  if (indexed && !path) return;
  const far = verticalReach(s), blend = s.op === "smooth" || s.profile!.curve === "level";
  const i0 = Math.max(0, Math.ceil(b[0]! / cell) - origin[0]!), i1 = Math.min(size-1, Math.floor(b[3]! / cell) - origin[0]!);
  const k0 = Math.max(0, Math.ceil(b[2]! / cell) - origin[2]!), k1 = Math.min(size-1, Math.floor(b[5]! / cell) - origin[2]!);
  const low = Math.ceil(b[1]! / cell), high = Math.floor(b[4]! / cell);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const x=(origin[0]!+i)*cell,z=(origin[2]!+k)*cell;
    const hit = path ? path(x,z) : contact(s,x,z);
    if (!hit) continue;
    const col = columnFrom(r,s,hit,x,z,grain && (grain[k*size+i] ??= {size:0,x:0,z:0,warp:0,wide:0,grain:0}));
    if (!col) continue;
    const lift=laterLift(r,s,x,z);
    // In an unpainted additive column, reach >= |y-target| and
    // ease(t) <= 3t². A displacement below half a millimetre leaves
    // every integer sample alone. Leave slack for floating point ties.
    // Keep the full support for blends, wear, transport and shaped strokes.
    let radius=far;
    if(indexed && !blend && !s.flow && !s.profile!.form && s.op!=="erode" && !slabs[0]!.wear){
      const amount=Math.abs(col.weight*col.delta);
      if(amount<.499)continue;
      radius=far*(1-Math.sqrt(.499/(12*amount)));
    }
    const lo = indexed || lift ? Math.max(low, Math.ceil((lift+col.target-radius)/cell)) : low;
    const hi = indexed || lift ? Math.min(high, Math.floor((lift+col.target+radius)/cell)) : high;
    for (let n=0; n<slabs.length; n++) {
      const { bottom, values, wear } = slabs[n]!;
      const from=Math.max(lo,bottom), to=Math.min(hi,bottom+size-1);
      let at=i+size*(from-bottom+size*k);
      if (!indexed || wear) {
        for (let j=from;j<=to;j++,at+=size) values[at]=applyProfile(s,col,values[at]!,j*cell-lift,wear,at);
      } else {
        for (let j=from;j<=to;j++,at+=size) values[at]=profileSample(col,values[at]!,j*cell-lift,far,blend);
      }
    }
  }
}

/** One chunk's field, from the recipe alone: the hills, then every stroke that reaches it, in the recipe's order. */
export function chunkField(r: Recipe, c: ChunkKey, cache?: HillCache, prefix?: ChunkField,
  start = prefix ? r.edits.length - 1 : 0, indexed = false, cell = r.grid.cellMm, end = r.edits.length): ChunkField {
  return replay(r,c,cache,prefix,start,indexed,cell,end);
}

// An unfinished checkpoint is private to BrushCache. Only a finished copy is
// handed to the mesher. An idle task may continue its own buffer between yields.
function replay(r: Recipe, c: ChunkKey, cache: HillCache | undefined, prefix: ChunkField | undefined,
  start: number, indexed: boolean, cell: number, end: number, scratch?: { waves?: Waves[]; resume: boolean }): ChunkField {
  const { origin, size } = chunkSpan(r, c);
  const values = prefix ? (scratch?.resume ? prefix.values : prefix.values.slice()) : new Int16Array(size ** 3);
  let wear = scratch?.resume ? prefix?.wear : prefix?.wear?.slice();
  if (!prefix) {
    const heights = cache && cell===r.grid.cellMm ? cache.get(r, origin, size) : heightTile(r, origin, size,cell);
    for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++)
      values[i + size * (j + size * k)] = clamp16((origin[1] + j) * cell - heights[i + k * size]!);
  }
  // Stacked terrain strokes at the same grain share their three noise samples.
  // The scratch rows live only for this block, never in a cached field.
  let waves: Waves[] | undefined = scratch?.waves;
  // A cached prefix already contains all edits except the current gesture.
  for (let e = start; e < end; e++) {
    const s = r.edits[e]!;
    if(s.profile?.pitchMm) continue;
    const b = liftedBox(r,s);
    if(origin.some((v,i)=>v*cell>b[i+3] || (v+size-1)*cell<b[i]))continue;
    if (s.op === "erode" && !s.shapeOnly) wear ??= new Uint8Array(values.length);
    if (s.profile) {
      const grain = indexed && end-start > 1 && (s.op === "erode" || s.profile.noise || s.profile.form)
        ? (waves ??= new Array<Waves>(size*size)) : undefined;
      project(r,s,origin,size,cell,b,[{bottom:origin[1],values,wear}],indexed,grain);
      continue;
    }
    const range = (axis: number) => [Math.max(0, Math.ceil(b[axis]! / cell) - origin[axis]!), Math.min(size - 1, Math.floor(b[axis + 3]! / cell) - origin[axis]!)] as const;
    const [i0, i1] = range(0), [j0, j1] = range(1), [k0, k1] = range(2);
    const localBox=r.boundsMm[1]===-128000 ? strokeBox(s) : b;
    if (i1 < i0 || j1 < j0 || k1 < k0) continue;
    if (s.pointsMm.length < 4) {
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const x=(origin[0]+i)*cell,z=(origin[2]+k)*cell,lift=laterLift(r,s,x,z);
        const lo=Math.max(j0,Math.ceil((localBox[1]+lift)/cell)-origin[1]);
        const hi=Math.min(j1,Math.floor((localBox[4]+lift)/cell)-origin[1]);
        for(let j=lo;j<=hi;j++){
          const at = i + size * (j + size * k);
          values[at] = sculpt(r, s, values[at]!, x,(origin[1]+j)*cell-lift,z, wear, at);
        }
      }
      continue;
    }
    // Every sample would ask every part of the stroke. Block by block, only those that can be the nearest are asked.
    const beyond = s.skin || s.op === "smooth" || s.op === "erode";
    let whole: number[] | undefined;
    for (let kk = k0; kk <= k1; kk += BLOCK) for (let ii = i0; ii <= i1; ii += BLOCK) {
      const kEnd = Math.min(k1, kk + BLOCK - 1), iEnd = Math.min(i1, ii + BLOCK - 1), lifts: number[] = [];
      let least = Infinity, most = -Infinity;
      for (let k = kk; k <= kEnd; k++) for (let i = ii; i <= iEnd; i++) {
        const lift = laterLift(r,s,(origin[0]+i)*cell,(origin[2]+k)*cell);
        lifts.push(lift);
        least = Math.min(least, lift);
        most = Math.max(most, lift);
      }
      for (let jj = j0; jj <= j1; jj += BLOCK) {
        const jEnd = Math.min(j1, jj + BLOCK - 1);
        const lo = [(origin[0]+ii)*cell, Math.max(localBox[1], (origin[1]+jj)*cell-most), (origin[2]+kk)*cell];
        const hi = [(origin[0]+iEnd)*cell, Math.min(localBox[4], (origin[1]+jEnd)*cell-least), (origin[2]+kEnd)*cell];
        if (lo[1]! > hi[1]!) continue;
        whole ??= nearestParts(s, [(origin[0]+i0)*cell, localBox[1], (origin[2]+k0)*cell], [(origin[0]+i1)*cell, localBox[4], (origin[2]+k1)*cell]);
        const near = nearestParts(s, lo, hi, whole);
        // Out of the brush's reach, it leaves everything as it is.
        if (beyond && !near.length) continue;
        for (let k = kk, n = 0; k <= kEnd; k++) for (let i = ii; i <= iEnd; i++) {
          const x=(origin[0]+i)*cell,z=(origin[2]+k)*cell,lift=lifts[n++]!;
          const from=Math.max(jj,Math.ceil((localBox[1]+lift)/cell)-origin[1]);
          const to=Math.min(jEnd,Math.floor((localBox[4]+lift)/cell)-origin[1]);
          for (let j = from; j <= to; j++) {
            const at = i + size * (j + size * k);
            values[at] = sculpt(r, s, values[at]!, x,(origin[1]+j)*cell-lift,z, wear, at, near);
          }
        }
      }
    }
  }
  if (scratch) {
    scratch.waves = waves;
    return { key: keyOf(c), size, origin, values, wear, crosses: false };
  }
  for(const pad of foundations(r)){
    if(origin.some((v,i)=>v*cell>pad.box[i+3]||(v+size-1)*cell<pad.box[i]))continue;
    for(let k=0;k<size;k++)for(let i=0;i<size;i++){
      const weight=padWeight(pad,(origin[0]+i)*cell,(origin[2]+k)*cell);
      if(!weight)continue;
      for(let j=0;j<size;j++){
        const at=i+size*(j+size*k);
        values[at]=grade(values[at],(origin[1]+j)*cell-pad.y,weight);
      }
    }
  }
  const bed=sculptedBasin(r);
  if(bed){
    for(let k=0;k<size;k++)for(let i=0;i<size;i++){
      const x=(origin[0]+i)*cell,z=(origin[2]+k)*cell,y=bedAt(bed.cut,x,z);
      const floor=bed.fill?bedAt(bed.fill,x,z,true):undefined;
      if(y===32767)continue;
      for(let j=0;j<size;j++){
        const at=i+size*(j+size*k);
        values[at]=cutBed(values[at],(origin[1]+j)*cell,y,floor);
      }
    }
  }
  // A surface only where the chunk's own corners (not its halo) hold both solid and air.
  let solid = false, air = false;
  const n = r.grid.chunkCells;
  for (let k = HALO; k <= HALO + n && !(solid && air); k++) for (let j = HALO; j <= HALO + n; j++) for (let i = HALO; i <= HALO + n; i++) {
    if (values[i + size * (j + size * k)]! < 0) solid = true;
    else air = true;
  }
  return { key: keyOf(c), size, origin, values, wear, crosses: solid && air };
}

/**
 * The chunks that may hold a surface: in each column, those the hills' heights (and a margin) reach, and every chunk a
 * stroke touches. Only these are made; the rest of the patch is solid rock or open air and costs nothing.
 */
export function candidateChunks(r: Recipe): ChunkKey[] {
  const n = r.grid.chunkCells;
  const cell = r.grid.cellMm;
  const span = n * cell;
  const [x0, y0, z0, x1, y1, z1] = r.boundsMm.map((v) => idiv(v, span)) as [number, number, number, number, number, number];
  const keys = new Map<string, ChunkKey>();
  for (let cz = z0; cz < z1; cz++) for (let cx = x0; cx < x1; cx++) {
    if (r.boundsMm[1]===-128000 || r.terrain.map) {
      const [lo,hi]=hillRange(r,cx*span/1000,cz*span/1000,span/1000);
      for(let cy=idiv(lo-1,span);cy<=idiv(hi,span);cy++)keys.set(keyOf({cx,cy,cz}),{cx,cy,cz});
      continue;
    }
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= n; k += 4) for (let i = 0; i <= n; i += 4) {
      const h = hillsHeight(r, (cx * n + i) * cell, (cz * n + k) * cell);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    // Sampled every fourth corner: a margin of a metre either side covers what lies between.
    for (let cy = Math.max(y0, idiv(lo - 1000, span)); cy <= Math.min(y1 - 1, idiv(hi + 1000, span)); cy++) keys.set(keyOf({ cx, cy, cz }), { cx, cy, cz });
  }
  for (const s of r.edits) if(!s.profile?.pitchMm) for (const c of chunksTouched(r, s)) keys.set(keyOf(c), c);
  for(const c of foundationChunks(r))keys.set(keyOf(c),c);
  for(const c of bedChunks(r))keys.set(keyOf(c),c);
  return [...keys.values()].sort((a, b) => a.cz - b.cz || a.cy - b.cy || a.cx - b.cx);
}

// A channel can intersect raised or recessed terrain. Only re-mesh
// affected horizontal columns, including both sides of every normal halo.
export function bedChunks(r:Recipe, marks=channels({ ...r, studio:adjustedStudio(r) })){
  const span=r.grid.cellMm*r.grid.chunkCells,halo=HALO*r.grid.cellMm;
  const out=new Map<string,ChunkKey>();
  for(const m of marks){
    const margin=m.radius+blendReach(m,r.terrain.baseMm)+halo;
    const footprintPoints=footprint(m);
    for(let n=0;n<footprintPoints.length;n++){
      const [x,z]=footprintPoints[n],[u,v]=footprintPoints[Math.max(0,n-1)];
      // The bed, its walls up to the ground and its bank: all that lies between the water and the hill here.
      const tall=tallWater(m), levels=!tall ? [] : m.enclosed ? [m.points[0][2]] : [m.points[n][2],m.points[Math.max(0,n-1)][2]];
      const lo=(a:number,b:number)=>Math.max(r.boundsMm[0]/span,Math.floor((Math.min(a,b)-margin-1)/span));
      const hi=(a:number,b:number)=>Math.min(r.boundsMm[3]/span-1,Math.floor((Math.max(a,b)+margin)/span));
      for(let cx=lo(x,u);cx<=hi(x,u);cx++)for(let cz=lo(z,v);cz<=hi(z,v);cz++){
        let bottom=-8000/span, top=24000/span;
        if(tall){
          const [low,high]=hillRange(r,cx*span/1000,cz*span/1000,span/1000);
          bottom=Math.max(r.boundsMm[1]/span,Math.floor((Math.min(low,...levels)-(m.depth??350)-1500)/span));
          top=Math.min(r.boundsMm[4]/span,Math.floor((Math.max(high,...levels)+1500)/span)+1);
        }
        for(let cy=bottom;cy<top;cy++){
          const c={cx,cy,cz};out.set(keyOf(c),c);
        }
      }
    }
  }
  return [...out.values()];
}

/** The value at a point (mm), read from the recipe directly: whether the visitor's head is in rock, say. */
export function fieldAt(r: Recipe, x: number, y: number, z: number): number {
  let f = clamp16(y - hillsHeight(r, x, z));
  for (const s of r.edits) {
    if(s.profile?.pitchMm)continue;
    const b = strokeBox(s);
    const local=y-laterLift(r,s,x,z);
    if (x < b[0] || local < b[1] || z < b[2] || x > b[3] || local > b[4] || z > b[5]) continue;
    f = sculpt(r, s, f, x, local, z);
  }
  f=gradeAt(foundations(r),f,x,y,z);
  const bed=sculptedBasin(r);
  return bed?cutBed(f,y,bedAt(bed.cut,x,z),bed.fill?bedAt(bed.fill,x,z,true):undefined):f;
}

/**
 * Hot point queries on a fixed revision. Bucket by ground column, preserving the order of operations.
 * A long sweep could span thousands of columns in a custom grid. Bound the index and fall back to
 * scanning precomputed boxes in that case. Include points outside the patch (aim and eye clearance).
 */
type Sample = (x: number, y: number, z: number) => number;

export function fieldReader(r: Recipe, base?: Sample) {
  const span = r.grid.chunkCells * r.grid.cellMm;
  const bed=sculptedBasin(r);
  const pads=foundations(r);
  const entries = r.edits.filter(s=>!s.profile?.pitchMm).map(s => ({ s, b: strokeBox(s) }));
  const column=columnIndex(entries,span);
  const waves: Waves = {size:-1,x:0,z:0,warp:0,wide:0,grain:0};
  const profile = (s: Stroke, x: number, z: number) => {
    const hit = contact(s,x,z);
    return hit && columnFrom(r,s,hit,x,z,waves);
  };
  const sample: Sample = (x, y, z) => {
    let f = base ? base(x, y, z) : clamp16(y - hillsHeight(r, x, z));
    const nearby = column(x, z);
    if (nearby) for (const { s, b } of nearby) {
      if(x<b[0] || z<b[2] || x>b[3] || z>b[5])continue;
      const local=y-laterLift(r,s,x,z);
      if(local<b[1] || local>b[4])continue;
      f = sculpt(r, s, f, x, local, z);
    }
    if(pads.length)f=gradeAt(pads,f,x,y,z);
    return bed?cutBed(f,y,bedAt(bed.cut,x,z),bed.fill?bedAt(bed.fill,x,z,true):undefined):f;
  };
  return Object.assign(sample, {
    /** The field along one upright line. Asked for many heights, the strokes over it are worked out once. */
    column(x: number, z: number): (y: number) => number {
      const height = hillsHeight(r, x, z), hits: { s: Stroke; b: number[]; lift: number; col?: Column }[] = [];
      for (const { s, b } of column(x, z) ?? []) {
        if (x < b[0] || z < b[2] || x > b[3] || z > b[5]) continue;
        const col = s.profile ? profile(s, x, z) : undefined;
        if (!s.profile || col) hits.push({ s, b, col, lift: laterLift(r, s, x, z) });
      }
      const cut = bed ? bedAt(bed.cut, x, z) : 32767, fill = bed?.fill ? bedAt(bed.fill, x, z, true) : undefined;
      return (y) => {
        let f = base ? base(x, y, z) : clamp16(y - height);
        for (const { s, b, col, lift } of hits) {
          const local = y - lift;
          if (local >= b[1]! && local <= b[4]!) f = col ? applyProfile(s, col, f, local) : sculpt(r, s, f, x, local, z);
        }
        if (pads.length) f = gradeAt(pads, f, x, y, z);
        return bed ? cutBed(f, y, cut, fill) : f;
      };
    },
    top(x: number, z: number) {
      const height = hillsHeight(r, x, z);
      let top = height;
      const nearby = column(x, z);
      // Sideways smoothing (`along`) adds ground anywhere in its ball, also above its points.
      if (nearby) for (const { s, b } of nearby) {
        if ((s.skin || s.flow || s.op === "add" || s.op === "smooth" || s.profile?.curve === "level") && x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]) top = Math.max(top, b[4]+laterLift(r,s,x,z) - (s.skin || s.along ? 0 : s.op==="smooth" ? verticalReach(s) : s.profile ? 0 : STROKE_MARGIN_MM));
      }
      const grades:{y:number;weight:number}[]=[];
      for(const pad of pads){
        const weight=padWeight(pad,x,z);
        if(weight)grades.push({y:pad.y,weight});
      }
      // An overlay only indexes the last stroke. Its base may contain raised ground.
      if (base) top = r.boundsMm[4];
      else {
        const baseFloor=bed?.fill?bedAt(bed.fill,x,z,true):32767;
        if(baseFloor!==32767)top=Math.max(top,baseFloor);
        for(const pad of grades)top=Math.max(top,pad.y);
        if(!nearby&&!grades.length){
          const cut=bed?bedAt(bed.cut,x,z):32767;
          return cut===32767 ? height : Math.min(top,cut);
        }
      }
      // A vertical search visits the same horizontal sample dozens of
      // times. Resolve the hills, banks and surface brush weights once.
      // Keep the original stroke order, Y clipping and half-cell search
      // for cavities, overlapping cuts and stacked surfaces.
      const cut=bed?bedAt(bed.cut,x,z):32767;
      const fill=bed?.fill?bedAt(bed.fill,x,z,true):32767;
      const hits:{s:Stroke;low:number;high:number;lift:number;col?:Column;far:number;blend:boolean}[]=[];
      // A broad brush may reach the ceiling yet raise the ground by only
      // centimetres. Bound each profile's maximum lift with upward rounding.
      // Volumetric edits, overlays and saturated base fields keep the full scan.
      let ceiling=base || (r.boundsMm[1]!==-128000 && r.boundsMm[4]-height>FIELD_MAX) ? Infinity : height;
      if(nearby)for(const {s,b} of nearby){
        if(x<b[0]||z<b[2]||x>b[3]||z>b[5])continue;
        const col=s.profile?profile(s,x,z):undefined;
        if(s.profile && !col)continue;
        const lift=laterLift(r,s,x,z);
        if(!s.profile)ceiling=Infinity;
        else if(col){
          if(s.op==="smooth" || s.profile.curve==="level")ceiling=Math.max(ceiling,Math.ceil(col.target+lift)+1);
          else ceiling+=Math.ceil(Math.max(0,-col.delta))+1;
        }
        // The shore and plant roots search the same column in half-cell
        // steps. Discard the part of a sloping path's box that this contact
        // cannot reach. Keep the exact sample sequence, including caves.
        const far=col ? verticalReach(s) : 0;
        const low=col ? Math.max(b[1]!,col.target-far) : b[1]!;
        const high=col ? Math.min(b[4]!,col.target+far) : b[4]!;
        hits.push({s,low,high,lift,col,far,blend:s.op==="smooth" || s.profile?.curve==="level"});
      }
      for(const pad of grades)ceiling=Math.max(ceiling,pad.y);
      if(fill!==32767)ceiling=Math.max(ceiling,fill);
      return terrainTop(r,y=>{
        let f=base?base(x,y,z):clamp16(y-height);
        for(let i=0;i<hits.length;i++){
          const h=hits[i]!, local=y-h.lift;
          if(local<h.low || local>h.high)continue;
          f=h.col ? profileSample(h.col,f,local,h.far,h.blend) : sculpt(r,h.s,f,x,local,z);
        }
        for(const pad of grades)if(Math.abs(y-pad.y)<2000)f=grade(f,y-pad.y,pad.weight);
        return bed?cutBed(f,y,cut,fill):f;
      },top,ceiling);
    },
  });
}

/** Planting and path supports need the highest exposed surface. The field is
 * clipped to each brush box, so its magnitude cannot safely skip empty air.
 * Raise and Smooth can put ground above the hills. Start at the highest possible
 * add in this column, then bracket the surface in half-cell steps. */
function terrainTop(r: Recipe, sample: (y:number)=>number, top: number, ceiling:number): number {
  let hi = Math.min(r.boundsMm[4], top);
  const step = Math.max(1, Math.floor(r.grid.cellMm / 2));
  // Keep the same half-cell phase, including one known air sample.
  if(hi>ceiling+step)hi-=step*Math.min(Math.floor((hi-r.boundsMm[1])/step),Math.floor((hi-ceiling-1)/step));
  if (sample(hi) <= 0) return hi;
  while (hi > r.boundsMm[1]) {
    let lo = Math.max(hi - step, r.boundsMm[1]);
    if (sample(lo) <= 0) {
      while (hi - lo > 1) {
        const mid = Math.floor((hi + lo) / 2);
        if (sample(mid) <= 0) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    hi = lo;
  }
  return NaN;
}

export function profileSegments(s: Stroke, x:number, z:number, span:number) {
  const r = s.radiusMm;
  const ids: number[] = [];
  for (let i = 0; i < s.pointsMm.length; i++) {
    const a = s.pointsMm[Math.max(0,i-1)]!, b = s.pointsMm[i]!;
    if (Math.max(a[0],b[0]) < x-r || Math.min(a[0],b[0]) > x+span+r ||
        Math.max(a[2],b[2]) < z-r || Math.min(a[2],b[2]) > z+span+r) continue;
    ids.push(i);
  }
  return ids;
}

/** How much ground of older strokes one worker keeps, and how many strokes lower it stays while one takes strokes back. */
export const KEEP_BYTES = 12 * 1024 * 1024;
const KEEP_LETTERS = 4_000_000, BACK = 8;
// The same coordinates can name an 8 m block or a 16/32 m conversion.
// Only the local cache distinguishes them. Mesh keys stay unchanged.
type FieldKey = ChunkKey & { cellMm?: number };
const fieldKey = (r:Recipe,c:FieldKey) => c.cellMm && c.cellMm !== r.grid.cellMm ? c.cellMm+":"+keyOf(c) : keyOf(c);
/** A piece of ground before water and floors. `of` names the strokes in it, in order; `asked` is how many the last question had. */
type Kept = { field: ChunkField; of: number[]; asked: number; run: number; /** Made ahead, and nobody has drawn here yet. */ guess?: boolean };
const holds = (kept: Kept, of: readonly number[]) => kept.of.length <= of.length && kept.of.every((n, i) => n === of[i]);

/**
 * What the older strokes made of each piece, so that only the newest is worked out. Only the worker uses it: chunkField
 * without options stays an independent, complete replay for comparisons and recovery. Undo and other people's strokes
 * can use a number again, so strokes are told apart by their whole text, piece by piece: a change leaves alone what it
 * doesn't reach, and a reader of an older world can't be given ground of a newer one.
 *
 * On high ground a broad stroke is part of the hills, and lifts everything sculpted before it. So ground is kept there only
 * with every broad stroke that reaches the piece in it, and is good only while no other one does.
 */
export class BrushCache {
  private readonly fields = new Map<string, Kept>();
  /** One number for each different stroke text. The texts are kept, not the strokes, which would hold on to whole old worlds. */
  private readonly names = new Map<string, number>();
  /** The same number by the stroke itself, so that its text is written out once and not for every picture. */
  private known = new WeakMap<Stroke, number>();
  private named = 0;
  /** Letters in `names`. Undo and rivers bring ever new texts, and nothing else would let the old ones go. */
  private letters = 0;
  private ground = "";
  private bytes = 0;
  private run = 0;
  private resting = false;
  /** How often everything was let go: a piece begun before that must not come back. */
  private gone = 0;
  private readonly hills = new HillCache();
  get hits() { return this.hills.hits; }
  get kept() { return this.bytes; }
  get lettersKept() { return this.letters; }
  checkpointHits = 0;
  constructor(private readonly budget = KEEP_BYTES, private readonly texts = KEEP_LETTERS,
    private readonly reserved?: () => number) {}
  private get limit() { return this.budget - (this.reserved?.() ?? 0); }
  private clear() { this.gone++; this.fields.clear(); this.names.clear(); this.known = new WeakMap(); this.bytes = this.letters = 0; }
  /** Gives the memory back. Nothing is kept again before the next change to the ground. */
  forget() { this.clear(); this.resting = true; }
  /** The number of a stroke that is under the piece. Without `add`, 0 for one nobody has asked about: the one in hand changes all the time. */
  private name(s: Stroke, add = true) {
    let n = this.known.get(s);
    if (n !== undefined) return n;
    const text = JSON.stringify(s);
    n = this.names.get(text);
    if (n === undefined) {
      if (!add) return 0;
      this.names.set(text, (n = ++this.named));
      this.letters += text.length;
    }
    this.known.set(s, n);
    return n;
  }
  /** With `keep` false nothing is kept. Only a settled worker request can
   * keep the very last stroke. In a preview that stroke is still moving. */
  prepare(r: Recipe, keep = true, checkpoint = r.edits.length, batch?: readonly ChunkKey[], settled = false) {
    if (!keep) this.forget();
    if (!r.edits.length || !keep) return (c: FieldKey) => chunkField(r, c, this.hills, undefined, 0, true, c.cellMm);
    this.land(r);
    const run = ++this.run, start = settled ? r.edits.length : r.edits.length - 1;
    const base = { ...r, studio: undefined, edits: settled ? r.edits : r.edits.slice(0, start) };
    const all = this.reaches(r), ground = this.ground;
    // Converting a surface to a tunnel asks for several exact blocks in one
    // column. Share the old surface history only. Replay cuts, wear, pending
    // strokes, foundations and water through the ordinary per-block path.
    const columns = batch && new Map<string, ChunkKey[]>();
    let end = 0;
    if (batch && columns) {
      while (end < Math.min(start, checkpoint) && all[end]!.s.profile && all[end]!.s.op !== "erode") end++;
      if (end >= 16 && !all.slice(end).some(o => o.broad)) for (const c of batch) {
        const id = c.cx + "," + c.cz;
        const group = columns.get(id) ?? [];
        group.push(c);
        columns.set(id, group);
      }
    }
    return (c: FieldKey) => {
      const cell = c.cellMm ?? r.grid.cellMm, span = cell * r.grid.chunkCells;
      // Finished ground is made piece by piece, and the hand may be on another map by now: a late piece is made whole and not kept.
      if (this.ground !== ground) return chunkField(r, c, this.hills, undefined, 0, true, cell);
      const { origin, size } = chunkSpan(r, c);
      if ([c.cx,c.cy,c.cz].some((v,i) => v*span < r.boundsMm[i]! || v*span >= r.boundsMm[i+3]!)) return chunkField(r, c, this.hills, undefined, 0, false, cell);
      const over = all.filter(({ b }) => !origin.some((v, i) => v*cell > b[i+3]! || (v+size-1)*cell < b[i]!));
      const newest = over.at(-1)?.at === start ? over.pop() : undefined;
      // A broad stroke moves all of it, and reaches far more pieces than there is room for.
      if (newest?.broad) return chunkField(r, c, this.hills, undefined, 0, true, cell);
      if (!over.length) return chunkField(r, c, this.hills, undefined, start, true, cell);
      if (columns?.size && cell === r.grid.cellMm) {
        const id = c.cx + "," + c.cz, group = columns.get(id);
        if (group) {
          columns.delete(id);
          const cold = group.filter(q => q.cy*span >= r.boundsMm[1] && q.cy*span < r.boundsMm[4] && !this.fields.has(keyOf(q)));
          if (cold.length >= 2 && cold.length <= 8 && cold.length*size**3*2 <= this.limit-this.bytes)
            this.stack(base, cold, all.slice(0,end), run);
        }
      }
      const of = over.map(({ s }) => this.name(s));
      const key = fieldKey(r,c), prior = this.fields.get(key), asked = of.length + (newest ? 1 : 0);
      const again = (kept: Kept) => { this.fields.delete(key); this.fields.set(key, kept); kept.asked = asked; kept.run = run; kept.guess = false; this.checkpointHits++; };
      // A commit can advance past the checkpoint a preview left behind.
      // Its predecessor (if still resident) also answers an immediate Undo.
      if (settled && prior && prior.of.length > of.length) {
        const undo = this.fields.get("undo:" + key);
        if (undo && undo.of.length === of.length && holds(undo, of)) {
          // Make the restored field the base for the next press too.
          this.fields.delete("undo:" + key);
          this.bytes -= fieldBytes(prior.field);
          again(undo);
          return chunkField(r, c, this.hills, undo.field, start, true, cell);
        }
      }
      // One stroke was taken back: what is kept is this very ground.
      if (prior && newest && prior.of.length === asked && holds(prior, [...of, this.name(newest.s, false)])) {
        again(prior);
        return chunkField(r, c, this.hills, prior.field, start + 1, true, cell);
      }
      const back = !!prior && asked < prior.asked;
      // Everything up to the last broad stroke stands or falls with it.
      let least = over.length;
      while (least && !over[least - 1]!.broad) least--;
      let kept = prior && prior.of.length >= least && holds(prior, of) ? prior : undefined;
      const upTo = (from: Kept | undefined, n: number) =>
        chunkField(base, c, this.hills, from?.field, from ? over[from.of.length - 1]!.at + 1 : 0, true, cell, over[n - 1]!.at + 1);
      if (kept) again(kept);
      // Going back stroke by stroke, a piece is kept a little below, so that the next step back needs a few strokes and not all.
      // A preview can be several edits ahead of a commit still in flight. Keep
      // their shared prefix in the single cache slot. Replay the short tail only
      // for this answer. Never split off a broad lift, already in the hills.
      let shared = of.length;
      while (shared > least && over[shared - 1]!.at >= checkpoint) shared--;
      const count = Math.max(kept?.of.length ?? 0, least, 1, back ? Math.min(shared, of.length - BACK) : shared);
      if (!kept || (kept.of.length < count && !back)) {
        const from = kept;
        kept = { field: upTo(from, count), of: of.slice(0, count), asked, run };
        this.keep(key, kept, from ?? prior);
        if (settled && from && count === from.of.length + 1 && this.bytes + fieldBytes(from.field) <= this.limit) {
          const undo = "undo:" + key;
          this.keep(undo, from, this.fields.get(undo));
        }
      }
      const from = kept.of.length === of.length ? start : over[kept.of.length]!.at;
      return chunkField(r, c, this.hills, kept.field, from, true, cell);
    };
  }
  /** Only requested blocks, each in its normal cache slot. No tall temporary
   * volume or per-stroke contact table, even in a 640 m district. */
  private stack(r: Recipe, keys: ChunkKey[], history: ReturnType<BrushCache["reaches"]>, run: number) {
    const { origin, size } = chunkSpan(r,keys[0]!), cell = r.grid.cellMm;
    const near = history.filter(({b}) => origin[0]*cell <= b[3]! && (origin[0]+size-1)*cell >= b[0]! &&
      origin[2]*cell <= b[5]! && (origin[2]+size-1)*cell >= b[2]!);
    if (near.length < 16) return;
    const heights = this.hills.get(r,origin,size);
    const slabs = keys.map(c => {
      const {origin} = chunkSpan(r,c), values = new Int16Array(size**3);
      for (let k=0;k<size;k++) for (let j=0;j<size;j++) for (let i=0;i<size;i++)
        values[i+size*(j+size*k)] = clamp16((origin[1]+j)*cell-heights[i+k*size]!);
      return { bottom:origin[1], of:[] as number[], origin, values, key:keyOf(c) };
    });
    const waves = new Array<Waves>(size*size);
    for (const {s,b,broad} of near) {
      const hit = slabs.filter(q => q.bottom*cell <= b[4]! && (q.bottom+size-1)*cell >= b[1]!);
      if (!hit.length) continue;
      const name = this.name(s);
      for (const q of hit) q.of.push(name);
      if (!broad) project(r,s,origin,size,cell,b,hit,true,waves);
    }
    for (const {origin,values,key,of} of slabs) if (of.length)
      this.keep(key,{field:{key,origin,values,size,crosses:false},of,asked:of.length,run});
  }
  private land(r: Recipe) {
    const ground = JSON.stringify([r.seed, r.district, r.grid, r.boundsMm, r.terrain]);
    if (ground !== this.ground) forgetLifts();
    if (ground !== this.ground || this.letters > this.texts) this.clear();
    this.ground = ground;
    this.resting = false;
  }
  private reaches(r: Recipe) {
    return r.edits.map((s, at) => {
      const broad = !!s.profile?.pitchMm, b = broad ? strokeBox(s) : liftedBox(r, s);
      return { s, at, broad, b: broad ? [b[0], -Infinity, b[2], b[3], Infinity, b[5]] : b };
    });
  }
  /** Makes a piece of the strokes that are there, a few at a time, so that the next stroke finds it. Between two parts anything else may be asked. */
  *ahead(r: Recipe, c: FieldKey, settled = false): Generator<undefined, void> {
    const { origin, size } = chunkSpan(r, c), cell = c.cellMm ?? r.grid.cellMm, span = cell * r.grid.chunkCells;
    if (!r.edits.length || [c.cx,c.cy,c.cz].some((v,i) => v*span < r.boundsMm[i]! || v*span >= r.boundsMm[i+3]!)) return;
    // An aim must not flush another revision's checkpoints or name table.
    if (settled && this.fields.size && (this.letters > this.texts ||
        this.ground !== JSON.stringify([r.seed,r.district,r.grid,r.boundsMm,r.terrain]))) return;
    this.land(r);
    const over = this.reaches(r).filter(({ b }) => !origin.some((v, i) => v*cell > b[i+3]! || (v+size-1)*cell < b[i]!));
    const of = over.map(({ s }) => this.name(s)), key = fieldKey(r,c), prior = this.fields.get(key), gone = this.gone, run = ++this.run;
    const from = prior && holds(prior, of) && !over.slice(prior.of.length).some((o) => o.broad) ? prior : undefined;
    // The next moving tip is not in a settled world. Its predecessor is
    // already real, even when this block last saw it as the moving tip.
    if (!of.length || (from && from.of.length >= of.length - (settled ? 0 : 1))) return;
    if (settled) {
      if (prior && !prior.guess && !from) return;
      const need = size**3 * (over.some(o => o.s.op==="erode" && !o.s.shapeOnly) ? 3 : 2);
      if (this.bytes + need - (prior ? fieldBytes(prior.field) : 0) > this.limit) return;
    }
    const base = { ...r, studio: undefined };
    // A broad stroke is always in the initial hills.
    let least = over.length;
    while (least && !over[least - 1]!.broad) least--;
    const count = settled ? of.length : Math.max(1, least, of.length - 1);
    let last = prior, have = from;
    const scratch = {resume:false};
    for (let n = have?.of.length ?? 0; n < count;) {
      const next = Math.min(count, n + (settled && !over[n]!.s.profile ? 1 : 4));
      // Detach the buffer before changing it. Even a failed speculative
      // slice must not leave a half-updated checkpoint in the cache.
      if (scratch.resume && last === have && last) {
        this.fields.delete(key);
        this.bytes -= fieldBytes(last.field);
      }
      const field = replay(base, c, this.hills, have?.field, n ? over[n - 1]!.at + 1 : 0, true, cell, over[next - 1]!.at + 1, scratch);
      scratch.resume = true;
      have = { field, of: of.slice(0, next), asked: of.length, run, guess: !last || last.guess };
      // Somebody who can't wait goes on from here. Not before the last broad stroke is named: it has lifted this ground already.
      if (next >= least) {
        this.keep(key, have, last);
        last = have;
      }
      n = next;
      if (n < count) yield;
      // Let go meanwhile, no room for it, or taken over by somebody.
      if (this.gone !== gone || this.fields.get(key) !== last || (last === have && last.run !== run)) return;
    }
  }
  private keep(key: string, kept: Kept, prior?: Kept) {
    if (prior && this.fields.delete(key)) this.bytes -= fieldBytes(prior.field);
    const size = fieldBytes(kept.field);
    if (this.resting || size > this.limit) return;
    // The longest unused goes first, but never one drawn on by the same stroke: one piece too many would cost all of them.
    // What is made ahead gets a third of the room at most, so ground somebody drew on always keeps the rest.
    const most = this.limit / 3;
    let guesses = size;
    if (kept.guess) for (const old of this.fields.values()) if (old.guess) guesses += fieldBytes(old.field);
    if (kept.guess && size > most) return;
    for (const [k, old] of this.fields) {
      const over = !!kept.guess && guesses > most;
      if (this.bytes + size <= this.limit && !over) break;
      if (!old.guess && (kept.guess || old.run === kept.run)) continue;
      this.fields.delete(k);
      this.bytes -= fieldBytes(old.field);
      if (old.guess) guesses -= fieldBytes(old.field);
    }
    if (this.bytes + size > this.limit) return;
    this.fields.set(key, kept);
    this.bytes += size;
  }
}
function fieldBytes(f: ChunkField) {
  return f.values.byteLength + (f.wear?.byteLength ?? 0);
}
