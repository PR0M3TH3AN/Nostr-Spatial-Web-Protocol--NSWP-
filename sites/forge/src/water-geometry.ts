import * as T from "three";
import { Landscape, type ChannelPage, DRY } from "./landscape.js";
import { shoreLift, waterCorner } from "./voxel/basins.js";
import { besideSea } from "./sea-reach.js";
import type { OwnBodies } from "./own-bodies.js";

// Spread white water down the pool from the foot of a drop. This mask
// lives only during mesh construction. No per-frame water simulation.
function landings(plan: ChannelPage) {
  const N=plan.side;
  if (!plan.reach) return;
  const {grade,flow,levels,bank}=plan;
  const foam=new Uint8Array(N*N);
  for(let i=0;i<grade.length;i++){
    if(grade[i]<140 || bank[i]>185)continue;
    const dx=flow[2*i]/100, dz=flow[2*i+1]/100;
    const x=i%N,z=Math.floor(i/N),u=x+Math.round(dx),w=z+Math.round(dz);
    if(u<0||w<0||u>=N||w>=N)continue;
    const j=u+w*N;
    if(levels[j]===DRY||grade[j]>110||levels[i]-levels[j]<90)continue;
    const strength=Math.min(1,(levels[i]-levels[j])/450+.28);
    for(let b=Math.max(0,w-6);b<=Math.min(N-1,w+6);b++)
      for(let a=Math.max(0,u-6);a<=Math.min(N-1,u+6);a++){
        const k=a+b*N;
        if(Math.abs(levels[k]-levels[j])>420)continue;
        const along=(a-u)*dx+(b-w)*dz, side=(a-u)*dz-(b-w)*dx;
        const falloff=1-((along-1)/5)**2-(side/3)**2;
        if (falloff>0) foam[k]=Math.max(foam[k],Math.round(255*strength*falloff));
      }
  }
  return foam;
}

/** The level where the whole map is one still sea, drawn as one even grid. */
export function openSea(plan: Landscape, swell: boolean) {
  const sea = plan.channels.get(0)?.levels[0]??DRY;
  if ((swell || plan.side===2560) && sea !== DRY && plan.channels.size===(plan.side/(plan.channels.get(0)?.width??1))**2 &&
      [...plan.channels.values()].every(p=>p.sea===sea || (p.levels.every(y=>y===sea)&&!p.flow.some(Boolean)))) return sea;
  return undefined;
}
export const seaSquares = (plan: Landscape) => plan.side===2560?160:64;
/** Cells of 25 cm between the points of a long strip of water that has waves. */
const stripCells = (world: number) => world===256?4:world===2560?16:20;
const moving = (plan: ChannelPage, i: number) => plan.flow[2*i] !== 0 || plan.flow[2*i+1] !== 0;
/** So many cells from a current, still water has its own waves in full. Within it a river's waves turn into them: no step at a mouth. */
const EASE = 8;
const eased = new WeakMap<ChannelPage, Uint8Array | null>();
/**
 * For each corner of a page's cells, how much of a river's waves it has: 255 in the current and where still water meets it,
 * 0 from two metres on. A river that runs metres above a sea doesn't meet it. Null without a current.
 */
function currents(plan: ChannelPage) {
  if (plan.sea!==undefined) return null;
  const known=eased.get(plan);
  if (known!==undefined) return known;
  const N=plan.side, M=N+1, h=plan.levels, far=3*EASE, inside: number[] = [];
  let near: Uint8Array | null = null, meets=false;
  for (let a=0;a<N*N;a++) if (h[a]!==DRY && moving(plan,a)) {
    near ??= new Uint8Array(M*M).fill(far);
    const x=a%N, z=(a-x)/N;
    for (let v=0;v<2;v++) for (let u=0;u<2;u++) {
      const k=x+u+(z+v)*M;
      let still=false, meet=false;
      for (let j=Math.max(z+v-1,0);j<=Math.min(N-1,z+v);j++) for (let i=Math.max(x+u-1,0);i<=Math.min(N-1,x+u);i++) {
        const b=i+j*N;
        if (h[b]===DRY || moving(plan,b)) continue;
        still=true; meet ||= Math.abs(h[b]-h[a])<150;
      }
      if (meet) { near[k]=0; meets=true; } else if (!still) inside.push(k);
    }
  }
  if (near) {
    // Thirds of a cell, along the sides and across the corners, there and back.
    const step=(k:number,o:number,cost:number)=>{ const d=near![o]!+cost; if (d<near![k]!) near![k]=d; };
    if (meets) {
      for (let z=0;z<M;z++) for (let x=0;x<M;x++) {
        const k=x+z*M;
        if (x) step(k,k-1,3);
        if (z) { step(k,k-M,3); if (x) step(k,k-M-1,4); if (x<N) step(k,k-M+1,4); }
      }
      for (let z=N;z>=0;z--) for (let x=N;x>=0;x--) {
        const k=x+z*M;
        if (x<N) step(k,k+1,3);
        if (z<N) { step(k,k+M,3); if (x<N) step(k,k+M+1,4); if (x) step(k,k+M-1,4); }
      }
    }
    for (const k of inside) near[k]=0;
    for (let k=0;k<near.length;k++) { const t=1-near[k]!/far; near[k]=Math.round(255*t*t*(3-2*t)); }
  }
  eased.set(plan,near);
  return near;
}
/** Whether a river's waves still reach one of this cell's corners. */
function easing(plan: ChannelPage, i: number, near: Uint8Array | null) {
  if (!near) return false;
  const k=i+Math.floor(i/plan.side), M=plan.side+1;
  return !!(near[k] || near[k+1] || near[k+M] || near[k+M+1]);
}
// Keep both ends of an optimized strip away from non-uniform corners.
// Even a single shore or current value at the tip of a long triangle
// would otherwise smear diagonally over tens of metres of still sea.
function transition(plan: ChannelPage, i: number, foam?: Uint8Array) {
  if (i<0 || i>=plan.side**2) return false;
  return moving(plan,i) || plan.bank[i]>120 || !!foam?.[i];
}
function varied(plan: ChannelPage, i: number, near: Uint8Array | null, foam?: Uint8Array) {
  const N=plan.side, h=plan.levels;
  // A change of level along the parallel row also changes shared
  // vertices. Keep the strip short here to avoid a gap along the bank.
  return easing(plan,i,near) || transition(plan,i,foam) || transition(plan,i-N,foam) || transition(plan,i+N,foam)
    || (i>=N && h[i-N]!==h[i]) || (i+N<N*N && h[i+N]!==h[i]);
}
/** Where the strip of water that begins at this cell ends. The drawing and whatever floats both ask here. */
function stripEnd(plan: ChannelPage, world: number, swell: boolean, i: number, j: number, near: Uint8Array | null, foam?: Uint8Array, beside?: Uint8Array, own?: OwnBodies) {
  const N=plan.side, h=plan.levels, a=i+j*N, begin=plan.halo, limit=plan.width+begin;
  let end = i + 1;
  const id = own?.parted(plan) ? own.of(i-begin+plan.x,j-begin+plan.z) : undefined;
  // A pond's two outer vertices both carry the bank fade. Do not
  // interpolate that fade over its entire interior on a long strip.
  if (!varied(plan,a,near,foam) && (!i || (h[a-1]===h[a] && !varied(plan,a-1,near,foam)))) {
    while (end < limit && (!swell || (end-begin+plan.x) % stripCells(world) !== 0) && h[j * N + end] === h[a] && !moving(plan, j * N + end)) {
      const next = j * N + end;
      // Beside a rolling sea a point every metre: the surface follows its waves there.
      if (beside && !((end-begin+plan.x)%4)) break;
      if (id !== undefined && own!.of(end-begin+plan.x,j-begin+plan.z)!==id) break;
      if (varied(plan,next,near,foam) || (end+1<N && (h[next+1]!==h[a] || varied(plan,next+1,near,foam)))) break;
      end++;
    }
  }
  return end;
}
/** What one corner of a cell says about the water's waves: how much they are a river's, and whether it has any where it meets a bank. */
function cornerWaves(plan: ChannelPage, x: number, z: number) {
  const N=plan.side, h=plan.levels;
  const river=(currents(plan)?.[x+z*(N+1)]??0)/255;
  let low=Infinity, high=-Infinity, steep=0, samples=0;
  for (let j=Math.max(z-1,0); j<=Math.min(N-1,z); j++)
    for (let l=Math.max(x-1,0); l<=Math.min(N-1,x); l++) {
      const a=l+j*N;
      if (h[a]===DRY) return { river, calm: 1 };
      low=Math.min(low,h[a]); high=Math.max(high,h[a]);
      samples++;
      if (plan.grade[a]===255) steep++;
    }
  const held = high!==low && shoreLift(h,plan.flow,x,z)>0;
  return { river, calm: held ? 1 : Math.max(0,2*steep/samples-1) };
}
/** Whether a rolling sea leaves this cell to the river's or the lake's own surface. */
const drawnBeside = (page: ChannelPage, world: number, beside: Uint8Array, i: number, j: number) =>
  !!beside[((page.x+i-page.halo)>>2) + (world>>2)*((page.z+j-page.halo)>>2)];
/**
 * The drawn water at a point, in metres, on the same triangles as `waterGeometry` below. `lift` is how far the waves raise
 * one corner, and is told how much of a river's waves are there. Undefined where there is no water. White water at the foot of a fall cuts strips shorter; that is left out.
 */
export function drawnWater(plan: Landscape, sea: number | undefined, x: number, z: number, lift: (x: number, z: number, river: number) => number, beside?: Uint8Array, own?: OwnBodies) {
  const half=plan.half/1000, u=x+half, v=z+half;
  if (u<0 || v<0 || u>2*half || v>2*half) return undefined;
  if (sea!==undefined) {
    const step=2*half/seaSquares(plan), i=Math.min(seaSquares(plan)-1,Math.floor(u/step)), j=Math.min(seaSquares(plan)-1,Math.floor(v/step));
    const at=(a:number,b:number)=>lift(a*step-half,b*step-half,0);
    return sea/1000+onSquare(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1),u/step-i,v/step-j,false);
  }
  const column=Math.min(plan.side-1,Math.floor(u*4)), row=Math.min(plan.side-1,Math.floor(v*4));
  const page=plan.channel(column+row*plan.side);
  if (!page) return undefined;
  if (page.sea!==undefined && !beside && !own?.parted(page)) {
    const step=page.width*.25/8, left=page.x*.25, top=page.z*.25, i=Math.floor((u-left)/step), j=Math.floor((v-top)/step);
    const at=(a:number,b:number)=>lift(left+a*step-half,top+b*step-half,0);
    return page.sea/1000+onSquare(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1),(u-left)/step-i,(v-top)/step-j,true);
  }
  const N=page.side, i=column-page.x+page.halo, j=row-page.z+page.halo;
  if (page.levels[i+j*N]===DRY) return undefined;
  // The strip this cell belongs to: walk from where one has to begin.
  const near=currents(page);
  let start=i;
  if (beside && !drawnBeside(page,plan.side,beside,i,j)) return undefined;
  const first=Math.max(page.halo,i-(column%(beside?4:stripCells(plan.side))));
  while (start>first && page.levels[start-1+j*N]!==DRY) start--;
  let end=stripEnd(page,plan.side,true,start,j,near,undefined,beside,own);
  while (end<=i) { start=end; end=stripEnd(page,plan.side,true,start,j,near,undefined,beside,own); }
  const at=(a:number,b:number)=>{
    const {river,calm}=cornerWaves(page,a,b);
    return waterCorner(page.levels,page.flow,a,b,(a===end?a-1:a)+(b>j?b-1:b)*N)/1000
      + (calm<1 ? (1-calm)*lift((a-page.halo+page.x)*.25-half,(b-page.halo+page.z)*.25-half,river) : 0);
  };
  return onSquare(at(start,j),at(end,j),at(start,j+1),at(end,j+1),(u*4-(start-page.halo+page.x))/(end-start),v*4-row,true);
}
/** Height inside a square of two flat triangles, from its corners. `falling` says which way it is cut. */
function onSquare(a: number, b: number, c: number, d: number, u: number, v: number, falling: boolean) {
  if (falling) return u>v ? a+u*(b-a)+v*(d-b) : a+v*(c-a)+u*(d-c);
  return u+v<1 ? a+u*(b-a)+v*(c-a) : d+(1-u)*(c-d)+(1-v)*(b-d);
}

/** Where a page's water lies in the surface that was built. */
type Piece = { vertex: number; vertices: number; runs: Map<number, { at: number; count: number }> };
const sizes = { position: 3, current: 4, shore: 1, impact: 1, lateral: 1, design: 2, channel: 1 };
type Attribute = keyof typeof sizes;
const built = new WeakMap<T.BufferGeometry, { swell: boolean; side: number; beside?: Uint8Array; own?: OwnBodies; pages: Map<ChannelPage, Piece> }>();
/**
 * A part of the surface with settings of its own: which entry its still water follows, and which its current. Both, because
 * a river's waves turn into the lake's over two metres. 0 for the world's.
 */
const RIVER = 4096, MIXED = 8192;
export const partOf = (still: number, current: number, where: 0 | typeof RIVER | typeof MIXED = 0) => still + 64*current + (still || current ? where : 0);
export const stillOf = (part: number) => part%64, currentOf = (part: number) => Math.floor(part/64)%64;
/** A river's own cells have its colours. Only still water within two metres of it turns from its own into them. */
export const isRiver = (part: number) => !!(part & RIVER), isMixed = (part: number) => !!(part & MIXED);
/** The parts of a surface, one for each of its groups. Undefined where all of it has the world's settings. */
export const partsOf = (g: T.BufferGeometry) => g.userData.parts as number[] | undefined;
function setParts(g: T.BufferGeometry, runs: Iterable<[number, { at: number; count: number }]>) {
  const list = [...runs];
  if (!list.some(([part]) => part)) return;
  g.userData.parts = list.map(([part]) => part);
  list.forEach(([, { at, count }], i) => g.addGroup(at,count,i));
}
/** Which settings one cell is drawn with. */
function cellPart(page: ChannelPage, own: OwnBodies, i: number, j: number, near: Uint8Array | null) {
  const N=page.side, x=page.x+i-page.halo, z=page.z+j-page.halo, a=i+j*N, river=moving(page,a), id=own.of(x,z);
  // Only where still water and a current meet does the other one's waves matter.
  if (!near || !river && !(id || own.rivers) || !river && !easing(page,a,near)) return river ? partOf(0,id,RIVER) : id;
  const far=river?1:EASE;
  let best=Infinity, other=0;
  for (let v=Math.max(0,j-far);v<=Math.min(N-1,j+far);v++) for (let u=Math.max(0,i-far);u<=Math.min(N-1,i+far);u++) {
    const d=(u-i)**2+(v-j)**2, b=u+v*N;
    if (d>=best || page.levels[b]===DRY || moving(page,b)===river) continue;
    best=d; other=own.of(x+u-i,z+v-j);
  }
  return river ? partOf(other,id,RIVER) : partOf(id,other,MIXED);
}
/** Which settings the water is drawn with at a point, in metres. */
export function partAt(plan: Landscape, own: OwnBodies, x: number, z: number) {
  const at=(m:number)=>Math.min(plan.side-1,Math.max(0,Math.floor((m+plan.half/1000)*4))), i=at(x), j=at(z), page=plan.channel(i+j*plan.side);
  if (!page || page.sea!==undefined) return own.of(i,j);
  return cellPart(page,own,i-page.x+page.halo,j-page.z+page.halo,currents(page));
}
function copy(to: Float32Array, start: number, from: ArrayLike<number>, at: number, count: number) {
  if (from instanceof Float32Array) to.set(from.subarray(at,at+count),start);
  else for (let i=0;i<count;i++) to[start+i]=from[at+i]!;
}

// One mesh, no scene refraction, depth copy, screen-space pass or simulation.
// Coalesce horizontal runs. Tall steps along a channel make a foamy spill.
/**
 * With `rolls` the sea has a sheet of its own, and only rivers, higher lakes and a strip of sea around them are built here.
 * A stroke changes a few pages of a large map. Those that are the same as in `last`, the surface built before, are copied from it.
 * With `own`, waters with settings of their own are groups of their own in it.
 */
export function waterGeometry(plan: Landscape, swell = false, rolls = false, last?: T.BufferGeometry, own?: OwnBodies) {
  const work=waterGeometrySteps(plan,swell,rolls,last,own);
  let step=work.next();
  while(!step.done)step=work.next();
  return step.value;
}

export function* waterGeometrySteps(plan:Landscape,swell:boolean,rolls:boolean,last?:T.BufferGeometry,own?:OwnBodies):Generator<void,T.BufferGeometry>{
  const half=plan.half/1000;
  let positions: number[] = [], flows: number[] = [], lists = new Map<number, number[]>(),
    designs: number[] = [], channels: number[] = [], edges:number[]=[], sides:number[]=[], impacts:number[]=[];
  // A continuous ocean can share lattice nodes in both directions. Avoid
  // building 65,536 independent vertices just to animate a level sea.
  const beside = rolls && plan.sea !== undefined ? besideSea(plan, plan.sea, own?.lakes) ?? new Uint8Array((plan.side/4)**2) : undefined;
  const sea = beside || own?.lakes ? undefined : openSea(plan, swell);
  if (sea !== undefined) {
    const subdivisions=swell?seaSquares(plan):1;
    const grid = new T.PlaneGeometry(half*2, half*2, subdivisions, subdivisions).rotateX(-Math.PI / 2).translate(0, sea / 1000, 0);
    const vertices = grid.attributes.position!.count;
    grid.deleteAttribute("normal");
    grid.deleteAttribute("uv");
    grid.setAttribute("design",new T.BufferAttribute(new Float32Array(vertices*2),2));
    grid.setAttribute("impact",new T.BufferAttribute(new Float32Array(vertices),1));
    grid.setAttribute("lateral",new T.BufferAttribute(new Float32Array(vertices),1));
    grid.setAttribute("shore",new T.BufferAttribute(new Float32Array(vertices),1));
    grid.setAttribute("channel", new T.BufferAttribute(new Float32Array(vertices), 1));
    grid.setAttribute("current", new T.BufferAttribute(new Float32Array(vertices * 4), 4));
    grid.computeBoundingSphere();
    grid.boundingSphere!.radius += 0.61;
    if (own) setParts(grid,[[own.of(0,0),{ at:0, count:grid.index!.count }]]);
    return grid;
  }
  const before = last && built.get(last), kept = before && before.swell===swell && before.side===plan.side && !before.beside===!beside && !before.own===!own ? before : undefined;
  // Whether the sea leaves the same part of this page to the river as it did.
  const sameSea=(page:ChannelPage)=>{
    if (beside) for (let z=page.z>>2;z<(page.z+page.width)>>2;z++) for (let x=page.x>>2;x<(page.x+page.width)>>2;x++)
      if (beside[x+z*(plan.side>>2)]!==kept!.beside![x+z*(plan.side>>2)]) return false;
    return true;
  };
  const held=(k:Attribute)=>last!.getAttribute(k).array;
  const was: Record<Attribute, ArrayLike<number>> | undefined = kept && { position:held("position"), current:held("current"), shore:held("shore"),
    impact:held("impact"), lateral:held("lateral"), design:held("design"), channel:held("channel") };
  const pages=new Map<ChannelPage,Piece>(), parts: { piece: Piece; from: Record<Attribute, ArrayLike<number>>; vertex: number; runs: Map<number, { index: ArrayLike<number>; at: number }> }[] = [];
  let vertices=0;
  const totals=new Map<number, number>();
  for (const page of plan.channels.values()) {
    const old=kept?.pages.get(page), piece: Piece ={ vertex:vertices, vertices:0, runs:new Map() }, runs=new Map<number, { index: ArrayLike<number>; at: number }>();
    if (old && sameSea(page) && (!own || own.same(page,kept!.own!))) {
      piece.vertices=old.vertices;
      for (const [part,{ at, count }] of old.runs) { piece.runs.set(part,{ at:0, count }); runs.set(part,{ index:last!.index!.array, at }); }
      if (runs.size) parts.push({ piece, from:was!, vertex:old.vertex, runs });
    } else {
      yield* append(page,plan.side);
      piece.vertices=positions.length/3;
      for (const [part,index] of lists) { piece.runs.set(part,{ at:0, count:index.length }); runs.set(part,{ index, at:0 }); }
      if (runs.size) parts.push({ piece, from:{ position:positions, current:flows, shore:edges, impact:impacts, lateral:sides, design:designs, channel:channels }, vertex:0, runs });
      positions=[];flows=[];lists=new Map();designs=[];channels=[];edges=[];sides=[];impacts=[];
    }
    pages.set(page,piece);
    vertices+=piece.vertices;
    for (const [part,{ count }] of piece.runs) totals.set(part,(totals.get(part)??0)+count);
  }
  function quad(part: number, ...corners: number[]) {
    let list=lists.get(part);
    if (!list) lists.set(part,list=[]);
    list.push(...corners);
  }
  function* append(plan:ChannelPage,world:number){
  if (beside) {
    let any=false;
    for (let z=plan.z>>2;z<(plan.z+plan.width)>>2&&!any;z++) for (let x=plan.x>>2;x<(plan.x+plan.width)>>2;x++) any ||= !!beside[x+z*(world>>2)];
    if (!any) return;
  }
  const N=plan.side, leftEdge=plan.minX/1000,topEdge=plan.minZ/1000;
  const begin=plan.halo,limit=plan.width+begin;
  const foam = landings(plan), near = currents(plan);
  const h = plan.levels,
    v = plan.flow,
    grade = plan.grade;
  // Still water has a single height right out to the edge. Nearby channel
  // samples share corners along gradients and between overlapping strokes.
  // The terrain support pass uses these same water heights, including
  // wet/wet cliffs, crossing streams, and adjoining pools at different levels.
  // Every property comes from the same neighbourhood of up to four cells.
  // Cache each lattice point within the page (including its far edges) so
  // neighbouring triangles can reuse the vertex and its wave calculation.
  function corner(x:number,z:number,i:number) {
      const slot=x-begin+(z-begin)*(plan.width+1);
      if(corners[slot])return corners[slot]-1;
      const vertex=positions.length/3;
      corners[slot]=vertex+1;
      positions.push(x*.25+leftEdge,waterCorner(h,v,x,z,i)*.001,z*.25+topEdge);
      let pace=0, style=0, dry=false, rim=0, low=Infinity, high=-Infinity;
      let impact=0, slope=0, steep=0, samples=0, vx=0,vz=0, side=0, count=0;
      for (let j = Math.max(z - 1, 0); j <= Math.min(N - 1, z); j++)
        for (let l = Math.max(x - 1, 0); l <= Math.min(N - 1, x); l++) {
          const a = l + j * N;
          if(h[a]===DRY){dry=true;continue;}
          low=Math.min(low,h[a]); high=Math.max(high,h[a]);
          rim=Math.max(rim,plan.bank[a]);
          if(foam)impact+=foam[a];
          if (moving(plan,a)) {
            const f=plan.rivers[(plan.reach?.[a]??0)-1]?.falls;
            pace+=(f?.rate??100)/100;
            style+=!f?0:f.style==="torrent"?1:f.style==="silk"?-1:.5;
            side+=plan.lateral?.[a]??0;
            count++;
          }
          samples++;
          slope+=grade[a];
          if(grade[a]===255)steep++;
          vx+=v[2*a]; vz+=v[2*a+1];
        }
      // Interpolate along the stream, even at bends. Keep a single
      // continuous velocity and spray value on both sides of every seam.
      samples=Math.max(1,samples);
      const spray=Math.max(0,2*steep/samples-1);
      flows.push(vx/(100*samples),vz/(100*samples),slope/(255*samples),spray);
      // Pin both sides of a raised bank to the static terrain. Don't
      // flag a submerged river mouth as shoreline or bleed it into the sea.
      const held = dry || (high !== low && shoreLift(h,v,x,z)>0);
      channels.push(held ? -1 : (near?.[x+z*(N+1)]??0)/255);
      // Legacy one-cell dabs have no interior vertex. Keep a little
      // coverage where the water's centre itself touches dry land.
      edges.push(dry ? Math.min(1, .7 + rim / 420) : 0);
      impacts.push(impact/(255*samples));
      sides.push(side/(1000*Math.max(1,count)));
      designs.push(count?pace/count:1,style/Math.max(1,count));
      return vertex;
  }
  if(plan.sea!==undefined && !beside && !own?.parted(plan)){
    // Preserve the four-metre ocean lattice around detailed shore pages.
    // A single drained cell must not promote the whole ocean to 25 cm.
    const count=swell?8:1,step=plan.width*.25/count;
    const x=plan.x*.25-half,z=plan.z*.25-half,y=plan.sea*.001,part=own?.of(plan.x,plan.z)??0;
    for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
      const k=positions.length/3;
      positions.push(x+i*step,y,z+j*step);
      flows.push(0,0,0,0);channels.push(0);edges.push(0);
      impacts.push(0);sides.push(0);designs.push(1,0);
      if(i<count&&j<count)quad(part,k,k+count+1,k+count+2,k,k+count+2,k+1);
    }
    return;
  }
  const corners = new Uint32Array((plan.width+1)**2);
  for (let j = begin; j < limit; j++) {
    if((j-begin)%16===0)yield;
    for (let i = begin; i < limit;) {
      const a = i + j * N;
      if (h[a] === DRY || beside && !drawnBeside(plan,world,beside,i,j)) {
        i++;
        continue;
      }
      const end = stripEnd(plan, world, swell, i, j, near, foam, beside, own);
      const nw=corner(i,j,a),sw=corner(i,j+1,a),
        se=corner(end,j+1,a),ne=corner(end,j,a);
      quad(own ? cellPart(plan,own,i,j,near) : 0,nw,sw,se,nw,se,ne);
      i = end;
    }
  }
  }
  yield;
  const g = new T.BufferGeometry();
  for (const [name,size] of Object.entries(sizes) as [Attribute, number][]) {
    const to=new Float32Array(vertices*size);
    for (const { piece, from, vertex } of parts) copy(to,piece.vertex*size,from[name],vertex*size,piece.vertices*size);
    g.setAttribute(name,new T.BufferAttribute(to,size));
  }
  // One group after the other, and in each of them page by page.
  const all=[...totals].sort(([a],[b])=>a-b).map(([part,count])=>[part,{ at:0, count }] as [number, { at: number; count: number }]);
  let ends=0;
  for (const [,run] of all) { run.at=ends; ends+=run.count; }
  const index=vertices>65535?new Uint32Array(ends):new Uint16Array(ends);
  for (const [part,{ at }] of all) {
    let to=at;
    for (const { piece, vertex, runs } of parts) {
      const run=piece.runs.get(part), from=runs.get(part);
      if (!run || !from) continue;
      run.at=to;
      for (let i=0;i<run.count;i++) index[to++]=from.index[from.at+i]!-vertex+piece.vertex;
    }
  }
  g.setIndex(new T.BufferAttribute(index,1));
  setParts(g,all);
  built.set(g,{ swell, side:plan.side, beside, own, pages });
  if (vertices) {
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 0.61;
  }
  return g;
}

// Send only typed arrays and bounds across the worker boundary. The Three
// object and its GPU resources are owned exclusively by the rendering thread.
export function waterBuffers(plan:Landscape,swell:boolean,rolls=false,own?:OwnBodies){
  const g=waterGeometry(plan,swell,rolls,undefined,own), parts=partsOf(g);
  const sphere=g.boundingSphere;
  return {
    attributes:Object.entries(g.attributes).map(([name,attr])=>({name,size:attr.itemSize,data:attr.array})),
    index:g.index!.array,
    ...(parts ? { parts:parts.map((part,i)=>[part,{ at:g.groups[i]!.start, count:g.groups[i]!.count }] as [number, { at: number; count: number }]) } : {}),
    sphere:sphere && [sphere.center.x,sphere.center.y,sphere.center.z,sphere.radius],
  };
}
export type WaterBuffers=ReturnType<typeof waterBuffers>;
export function waterFromBuffers({attributes,index,parts,sphere}:WaterBuffers){
  const g=new T.BufferGeometry();
  for(const {name,size,data} of attributes)g.setAttribute(name,new T.BufferAttribute(data,size));
  g.setIndex(new T.BufferAttribute(index,1));
  if(parts)setParts(g,parts);
  if(sphere)g.boundingSphere=new T.Sphere(new T.Vector3().fromArray(sphere),sphere[3]);
  return g;
}

// A fixed surround, outside the playable square. Share the water shader and
// keep all four edges coincident without a second overlapping water plane.
export function oceanRing(half: number) {
  const geometry = new T.BufferGeometry();
  const positions = [], indices = [];
  for (const r of [half, half + 8192]) {
    positions.push(-r,0,-r, r,0,-r, r,0,r, -r,0,r);
  }
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    indices.push(i,j,j+4, i,j+4,i+4);
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  for (const [name,n] of Object.entries({design:2,current:4,channel:1,shore:1,lateral:1,impact:1})) {
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(8*n),n));
  }
  return geometry;
}
