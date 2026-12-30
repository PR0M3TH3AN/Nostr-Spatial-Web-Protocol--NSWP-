// Adaptive terrain. All coordinates here are metres in the recipe frame.
// A patch is a column of 32-cell cubes. Resolve detail before sampling.
import { profileHeight } from "./profile-height.js";
import type { KeptHeights } from "./kept-heights.js";
import { foundationChunks,bedChunks,chunkField, parseKey, strokeBox, hillRange, liftedBox, FIELD_MAX, mostAdded, pathMeets, verticalReach } from "./field.js";
import { meshChunk, type ChunkMesh } from "./mc.js";
import type { Recipe, Stroke } from "./recipe.js";

// `far`: the whole map is in view (Fit or further). Detail stays under the
// brush only, and the rest of a 640 m map uses the coarsest overview.
export type Focus = { x: number; z: number; radius?: number; minSpan?: number; far?: true };
export type Patch = {
  x: number; z: number; span: number;
  // Common edge sample spacing for west, east, north, south.
  edges: number[];
  // Coarse columns containing real 3D edits still need marching cubes.
  volume?: true;
  // A tall, single-valued surface can use a direct grid even at 25 cm.
  surface?: true;
  cells?: 8 | 16;
};
type Rect = { x: number; z: number; span: number };
const base = 8;
const ranges = [0,16,40,80,160];
function children({x,z,span}: Rect) {
  const s = span/2;
  return [0,s].flatMap(dx => [0,s].map(dz=>({x:x+dx,z:z+dz,span:s})));
}

// Cache the expensive spatial dependency scan once per immutable revision.
// A mixed edge can only be stitched as a height profile where no
// overhang crosses it. Index the affected 8 m segments, including one
// coarse normal sample, so a split propagates only through that feature.
function dependencies(r:Recipe) {
  const blends=new Set<number[]>();
  const boxes = r.edits.map(s=>{
    const b=liftedBox(r,s);
    if(!s.profile || s.radiusMm<16000 || r.boundsMm[4]===24000 ||
       (s.op!=="smooth" && s.profile.curve!=="level"))return b;
    // Smooth and Level are convex blends toward a target. Outside the
    // envelope of the old surface and the targets neither can reverse
    // the field sign. Keep later landscape shifts from liftedBox.
    const range=b.slice();
    range[1]+=s.radiusMm;
    range[4]-=s.radiusMm;
    blends.add(range);
    return range;
  });
  const volumes=boxes.filter((_,i)=>!r.edits[i].profile);
  const pinned:typeof boxes=[];
  const limits=new Map<number,number>();
  const west=new Set<number>(),north=new Set<number>();
  const lo=(axis:number,v:number)=>Math.max(r.boundsMm[axis]/8000,Math.floor((v-1001)/8000));
  const hi=(axis:number,v:number)=>Math.min(r.boundsMm[axis+3]/8000-1,Math.floor((v+1000)/8000));
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i],s=r.edits[i];
    if(s.profile)continue;
    // Protect tunnel paths and buried cuts. Surface craters can stream
    // without a change of detail when another stroke is added elsewhere.
    if(s.op==="dig" && (s.pointsMm.length>1 || s.pointsMm[0][1]+s.radiusMm<r.terrain.baseMm)) pinned.push(b);
    // Keep at least a sample per radius, two for metre-scale relief.
    const cap=s.radiusMm<500?8:s.radiusMm<2000?16:32;
    for(let x=lo(0,b[0]);x<=hi(0,b[3]);x++)for(let z=lo(2,b[2]);z<=hi(2,b[5]);z++){
      const key=x*128+z;
      limits.set(key,Math.min(cap,limits.get(key)??32));
      if(x*8000>=b[0]-1000)west.add(key);
      if(z*8000>=b[2]-1000)north.add(key);
    }
  }
  const contacts = new Set<number>();
  const footings = new Map<number,Set<number>>();
  // Water up to 24 m keeps the whole old band. Higher water needs only the layers between its bed and the hill.
  const beds = new Map<number,Set<number>>();
  for(const {cx,cy,cz} of bedChunks(r)){
    const id=cx*128+cz, layers=beds.get(id);
    if(layers)layers.add(cy); else beds.set(id,new Set([cy]));
  }
  for(const {cx,cy,cz} of foundationChunks(r)){
    const id=cx*128+cz;
    const levels=footings.get(id);
    if(levels)levels.add(cy);
    else footings.set(id,new Set([cy]));
  }
  for(const id of beds.keys())contacts.add(id);
  for(const id of footings.keys())contacts.add(id);
  // Preserve a small village or waterfall in full. For an extensive lake
  // or town use at most 1 m spacing over distant contacts. Otherwise a
  // single wide stroke could force all 25,600 voxel cubes into the worker.
  if(contacts.size<=24)for(const id of contacts){
    const cx=Math.round(id/128),cz=id-cx*128;
    pinned.push([cx*8000,r.boundsMm[1],cz*8000,(cx+1)*8000,r.boundsMm[4],(cz+1)*8000]);
  }
  const converted=new Map<number,number[]>();
  return {blends,boxes:boxes.filter((_,i)=>!r.edits[i].profile?.pitchMm),pinned,contacts,footings,beds,volumes,limits,west,north,converted};
}
const revisions=new WeakMap<Recipe,ReturnType<typeof dependencies>>();
function index(r:Recipe) {
  let data=revisions.get(r);
  if(!data) revisions.set(r,data=dependencies(r));
  return data;
}

export function terrainPlan(r: Recipe, focus: Focus[]) {
  const [x0,,z0,x1,,z1] = r.boundsMm.map(n=>n/1000);
  const side = x1-x0;
  if (r.grid.cellMm!==250 || r.grid.chunkCells!==32 || side!==z1-z0 ||
      side>640 || side%base || x0%base || z0%base || !focus.length ||
      !(r.boundsMm[1]===-8000 && r.boundsMm[4]===24000 || r.boundsMm[1]===-128000 && r.boundsMm[4]===384000))
    throw Error("Adaptive detail requires a square landscape up to 640 m");
  const {pinned:boxes,contacts,limits,west,north}=index(r);
  function required(x:number,z:number,span:number) {
    let cap=Infinity;
    for(let i=x/8;i<(x+span)/8;i++)for(let j=z/8;j<(z+span)/8;j++){
      const key=i*128+j;
      if(contacts.has(key) && span>32)return 32;
      cap=Math.min(cap,limits.get(key)??Infinity);
      if(cap<span)return cap;
    }
    return cap;
  }
  let leaves: Rect[] = [];
  function visit(p: Rect) {
    const {x,z,span} = p;
    if (x>=x1 || z>=z1) return;
    const ring = ranges[Math.log2(span/base)];
    const refine = x+span>x1 || z+span>z1 || required(x,z,span)<span ||
      focus.some(f => span>(f.minSpan??base) && Math.hypot(Math.max(x-f.x,f.x-x-span,0), Math.max(z-f.z,f.z-z-span,0)) <= (f.far?0:ring)+(f.radius??0)) ||
      boxes.some(b => b[0] <= (x+span+base)*1000 && b[3] >= (x-base)*1000 &&
                      b[2] <= (z+span+base)*1000 && b[5] >= (z-base)*1000);
    if (span>base && refine) children(p).forEach(visit);
    else leaves.push(p);
  }
  for (let x=x0;x<x1;x+=128) for (let z=z0;z<z1;z+=128) visit({x,z,span:128});

  // Balance the quadtree using a dense, bounded owner grid (max 80²).
  const stride = side/base;
  const owner = new Uint8Array(stride*stride);
  function size(x:number,z:number) {
    if (x<x0 || x>=x1 || z<z0 || z>=z1) return 0;
    return owner[(x-x0)/base + stride*(z-z0)/base];
  }
  function adjacent({x,z,span}:Rect,d:number) {
    return [size(x-base,z+d),size(x+span,z+d),size(x+d,z-base),size(x+d,z+span)];
  }
  for (;;) {
    for (const p of leaves) for (let i=0;i<p.span;i+=base) for (let j=0;j<p.span;j+=base)
      owner[(p.x+i-x0)/base + stride*(p.z+j-z0)/base] = p.span;
    const balanced = leaves.flatMap(p=>{
      for (let d=0;d<p.span;d+=base) {
        const key=p.x/8*128+p.z/8;
        if (adjacent(p,d).some((n,i)=>{
          if (!n || n>=p.span) return false;
          if (2*n<p.span) return true;
          return i<2 ? west.has(key+d/8+i*p.span/8*128)
                     : north.has(key+d/8*128+(i-2)*p.span/8);
        })) return children(p);
      }
      return [p];
    });
    if (balanced.length===leaves.length) break;
    leaves = balanced;
  }
  // Only reduce the interior of whole overview pages. Keep the original
  // subdivision beside detail, paint, water and volume constraints.
  const overview=focus.every(f=>(f.minSpan??base)>=128 || f.far);
  // Fully zoomed out on the largest map, a 16 m overview: a quarter of the samples.
  const sparseCells=side===640 && focus.every(f=>f.far) ? 8 : 16, sparseStep=128/sparseCells;
  const sparse=new Set<number>();
  const key=(x:number,z:number)=>x*1024+z;
  if(overview)for(const p of leaves){
    if(p.span!==128 || required(p.x,p.z,p.span)<Infinity)continue;
    let safe=true;
    for(let d=0;d<p.span;d+=8)if(adjacent(p,d).some(n=>n && n<128))safe=false;
    if(safe)sparse.add(key(p.x,p.z));
  }
  return leaves.map((p):Patch=>{
    const constrained=required(p.x,p.z,p.span)<Infinity;
    const volume=p.span>base && constrained;
    const surface=p.span===base && r.boundsMm[4]>24000 && !constrained && !contacts.has(p.x/8*128+p.z/8);
    const cells=sparse.has(key(p.x,p.z))?sparseCells:undefined;
    const edges=adjacent(p,0).map((n,i)=>{
      const across=key(p.x+(i===0?-128:i===1?128:0),p.z+(i===2?-128:i===3?128:0));
      return cells || (n===128 && sparse.has(across)) ? sparseStep : Math.max(p.span,n)/32;
    });
    return {...p,...(volume?{volume:true}:{}),...(surface?{surface:true}:{}),...(cells?{cells}:{}),edges};
  });
}

/**
 * Hills alone, with no river, floor or tunnel in or right beside them: what a preview makes of these is all there is to make. A
 * river is cut anew for the whole of a stroke.
 */
export function onlyHills(r:Recipe,t:Tile) {
  return (!solid(t) || (t.span===base && t.edges.every(e=>e===.25))) && alone(r,t,true);
}
/** Solid ground at full detail, with no river or floor in or right beside it. A tunnel may run through: later hills lift it as a whole. */
export function solidAlone(r:Recipe,t:Tile) {
  return t.span===base && !t.surface && t.edges.every(e=>e===.25) && alone(r,t,false);
}
function alone(r:Recipe,t:Tile,hills:boolean) {
  const {contacts,limits}=index(r);
  for(let i=t.x/base-1;i<=(t.x+t.span)/base;i++)for(let j=t.z/base-1;j<=(t.z+t.span)/base;j++)
    if(contacts.has(i*128+j) || (hills && limits.has(i*128+j)))return false;
  return true;
}
/** Whether a piece is made of blocks in layers. The others are one height for each place. */
export const solid=(t:Patch)=>!t.surface && (t.span===base || !!t.volume);
/** How far beside its own ground a piece can still see a stroke (mm): one sample for the light, two at a seam to a coarser one. */
export const pieceHalo=(t:Patch,s:Stroke)=>t.span*1000/32*(t.edges.some(e=>e>.25)?2:1)+(s.profile || s.op==="smooth" || s.op==="erode"?0:1000);

// On mixed-resolution borders both meshes follow
// one piecewise-linear profile, including extra horizontal crossings.
// Preserve all vertical crossings on the matching volumetric edges.
export function border(r:Recipe,p:Patch,m:ChunkMesh,sampleHeight?:(x:number,z:number)=>number) {
  if(p.edges.every(e=>e===.25))return;
  sampleHeight??=profileHeight(r,p.x,p.z,p.span);
  // Neighbouring points of a seam ask for the same few places.
  const seen=new Map<number,number>();
  const h = (x:number,z:number)=>{
    const u=Math.round(x*1000),v=Math.round(z*1000),at=(u+1048576)*2097152+v+1048576;
    let y=seen.get(at);
    if(y===undefined)seen.set(at,y=sampleHeight!(u,v)/1000);
    return y;
  };
  const {positions:a,normals:n} = m;
  const volumes=p.volume ? index(r).volumes.filter(b=>
    b[0]<=(p.x+p.span+1)*1000 && b[3]>=(p.x-1)*1000 &&
    b[2]<=(p.z+p.span+1)*1000 && b[5]>=(p.z-1)*1000) : undefined;
  for (let i=0;i<a.length;i+=3) {
    const x=a[i],z=a[i+2];
    const edge = x===p.x ? 0 : x===p.x+p.span ? 1 : z===p.z ? 2 : z===p.z+p.span ? 3 : -1;
    if (edge<0 || p.edges[edge]===.25) continue;
    if(volumes?.some(b=>b[0]<=(x+1)*1000 && b[3]>=(x-1)*1000 &&
                        b[2]<=(z+1)*1000 && b[5]>=(z-1)*1000))continue;
    const step=p.edges[edge], u=edge<2?z:x, start=Math.floor(u/step)*step;
    const t=(u-start)/step;
    const sample = (dx:number,dz:number) => {
      const at = (v:number)=>h((edge<2?x:v)+dx,(edge<2?v:z)+dz);
      return t ? (1-t)*at(start)+t*at(start+step) : at(start);
    };
    a[i+1]=sample(0,0);
    const nx=sample(-.25,0)-sample(.25,0), nz=sample(0,-.25)-sample(0,.25);
    const len=Math.hypot(nx,.5,nz);
    n[i]=nx/len; n[i+1]=.5/len; n[i+2]=nz/len;
  }
}

// A distant profile is a height field. A direct grid avoids 35³ density
// samples and extra marching-cubes vertices on distant hills. A one-sample
// halo supplies gradients. Use the shared profile at all four edges.
/** Fills what is kept of a surface piece before anybody draws there, a row at a time. Between two rows anything else may be asked. */
export function* heightsAhead(r:Recipe,p:Patch,keep:KeptHeights):Generator<undefined,void> {
  const n=(p.cells??32)+1, step=p.span/(n-1)*1000;
  let height:ReturnType<typeof profileHeight>|undefined, piece=keep.last, of:readonly number[]|undefined;
  for(let z=-1;z<=n;z++){
    // Somebody else asked for this piece meanwhile, with other strokes: its columns are looked at anew.
    if(!height || piece!.of!==of){
      height=profileHeight(r,p.x,p.z,p.span,keep,true);
      piece=keep.last;
      if(!piece)return;
      of=piece.of;
    }
    for(let x=-1;x<=n;x++)height(p.x*1000+x*step,p.z*1000+z*step);
    if(z<n)yield;
  }
}

export function hillGrid(r:Recipe,p:Patch,keep?:KeptHeights):ChunkMesh {
  const cells=p.cells??32, step=p.span/cells, n=cells+1, stride=n+2;
  const sampleHeight=profileHeight(r,p.x,p.z,p.span,keep);
  const h=new Float64Array(stride*stride);
  for(let z=-1;z<=n;z++) for(let x=-1;x<=n;x++)
    h[(z+1)*stride+x+1]=sampleHeight((p.x+x*step)*1000,(p.z+z*step)*1000);
  const positions=new Float32Array(n*n*3), normals=new Float32Array(n*n*3);
  const relief=new Uint8Array(n*n*2), indices=new Uint16Array(cells*cells*6);
  let k=0;
  for(let z=0;z<n;z++) for(let x=0;x<n;x++){
    const i=z*n+x,j=(z+1)*stride+x+1;
    positions[3*i]=p.x+step*x;
    positions[3*i+1]=h[j]/1000;
    positions[3*i+2]=p.z+step*z;
    const dx=h[j-1]-h[j+1],dz=h[j-stride]-h[j+stride],dy=2000*step;
    const len=Math.sqrt(dx*dx+dy*dy+dz*dz);
    normals[3*i]=dx/len;
    normals[3*i+1]=dy/len;
    normals[3*i+2]=dz/len;
    // Match the quarter-metre curvature scale even at coarser spacing.
    const curve=(h[j-1]+h[j+1]+h[j-stride]+h[j+stride]-4*h[j])*.25/(step*len);
    relief[i*2]=Math.round(255*Math.max(0,Math.min(1,curve*1.35)));
    relief[i*2+1]=Math.round(255*Math.max(0,Math.min(1,(.24+curve)*dy/len)));
    if(x<cells && z<cells){
      indices[k++]=i; indices[k++]=i+n; indices[k++]=i+1;
      indices[k++]=i+1; indices[k++]=i+n; indices[k++]=i+n+1;
    }
  }
  const m={positions,normals,indices,relief,wear:new Uint8Array(n*n),key:[p.x/p.span,0,p.z/p.span].join()};
  border(r,p,m,sampleHeight);
  return m;
}

// Sample the original edit stack at a coarser stride. Keep the recipe
// itself (and its cached water and foundation data) at authoring precision.
export function volumeField(r:Recipe,p:Patch,cy:number) {
  return chunkField(r,{cx:p.x/p.span,cy,cz:p.z/p.span},undefined,undefined,0,true,p.span*1000/32);
}

export function generatePatch(r:Recipe,p:Patch) {
  const cellMm = p.span*1000/32;
  if(p.surface || (p.span>base && !p.volume))return [hillGrid(r,p)];
  const out: ChunkMesh[]=[];
  for (const cy of occupiedLayers(r,p)) {
    const field=volumeField(r,p,cy);
    if (!field.crosses) continue;
    const mesh=meshChunk(field,cellMm,false,r.boundsMm);
    if (!mesh.indices.length) continue;
    mesh.key=p.span+"/"+mesh.key;
    if (p.edges.some(e=>e>.25)) border(r,p,mesh);
    out.push(mesh);
  }
  return out;
}

// Active keys encode transition edges too. A change of neighbour requires
// a fresh border even if this patch kept its own resolution. Exact 8 m
// cubes retain the standard keys used for soil, roads and water.
export type Tile = Patch & { cy:number };
function tileKey(p:Patch,cy:number) {
  const name=[p.x/p.span,cy,p.z/p.span].join();
  return !p.surface && p.span===base && p.edges.every(e=>e===.25)
    ? name : name+"/"+p.span+"/"+p.edges.join()+(p.volume?"/v":p.surface?"/s":p.cells?"/"+p.cells:"");
}

// Do not march the empty gap between a low contact and a high ridge.
// Keep the same envelope for worker jobs, reference generation and picking.
function intervals(r:Recipe,p:Rect,add:(low:number,high:number)=>void) {
  const {boxes,contacts,beds,footings,blends}=index(r);
  let bottom=Infinity,top=-Infinity;
  const include=(lo:number,hi:number)=>{
    bottom=Math.min(bottom,lo);
    top=Math.max(top,hi);
    add(lo,hi);
  };
  const halo=p.span*1000/32;
  include(...hillRange(r,p.x,p.z,p.span));
  for(let x=p.x/8;x<(p.x+p.span)/8;x++)for(let z=p.z/8;z<(p.z+p.span)/8;z++){
    const id=x*128+z;
    if(!contacts.has(id))continue;
    // Keep legacy keys stable. A mountain footing on a tall map needs only
    // the layers it touches, even when there is also water far below it.
    const layers=beds.get(id);
    if(r.boundsMm[4]===24000 || layers && [-1,0,1,2].every(cy=>layers.has(cy)))include(-8000,24000);
    if(layers)for(const cy of layers)if(cy< -1 || cy>2 || !layers.has(-1) || !layers.has(2))include(cy*8000+1,(cy+1)*8000);
    if(r.boundsMm[4]!==24000)for(const cy of footings.get(id)??[])include(cy*8000+1,(cy+1)*8000);
  }
  for (const b of boxes) {
    if (b[0]>(p.x+p.span)*1000+halo || b[3]<p.x*1000-halo ||
        b[2]>(p.z+p.span)*1000+halo || b[5]<p.z*1000-halo) continue;
    const lo=b[1]-halo,hi=b[4]+halo+1;
    if(blends.has(b))include(Math.min(bottom,lo),Math.max(top,hi));
    else include(lo,hi);
  }
}
function occupiedLayers(r:Recipe,p:Rect){
  const span=p.span*1000;
  const top=Math.ceil(r.boundsMm[4]/span)-1, bottom=Math.floor(r.boundsMm[1]/span);
  const layer=(h:number)=>Math.min(top,Math.max(bottom,Math.floor((h-1)/span)));
  const set=new Set<number>();
  intervals(r,p,(lo,hi)=>{
    for(let i=layer(lo);i<=layer(hi);i++)set.add(i);
  });
  const sorted=[...set].sort((a,b)=>a-b);
  // Legacy columns are at most four layers and have established mesh keys.
  if(r.boundsMm[4]===24000)return Array.from({length:sorted.at(-1)!-sorted[0]+1},(_,i)=>sorted[0]+i);
  return sorted;
}

// A first tunnel replaces the *whole* height grid. Keep even distant old
// surfaces, but not blocks whose own corners are provably all solid or all
// air (the crosses test in chunkField). Every surviving block still builds
// its own independent halo. Never narrow the finished plan or its keys.
function conversionLayers(r:Recipe,p:Tile) {
  if(p.span!==base || !alone(r,p,false))return occupiedLayers(r,p);
  const cache=index(r).converted, key=p.x*1024+p.z, known=cache.get(key);
  if(known)return known;
  const layers=occupiedLayers(r,p);
  const [bottom,top]=hillRange(r,p.x,p.z,base);
  const x=p.x*1000,z=p.z*1000,span=base*1000;
  const near:{s:Stroke;b:ReturnType<typeof liftedBox>}[]=[];
  for(const s of r.edits){
    if(s.profile?.pitchMm)continue; // already in hillRange
    const b=liftedBox(r,s);
    if(b[0]>x+span || b[3]<x || b[2]>z+span || b[5]<z)continue;
    if(!s.profile || s.flow || s.profile.form)return layers;
    near.push({s,b});
  }
  const kept=layers.filter(cy=>{
    const y=cy*span,Y=y+span;
    let low=Math.min(FIELD_MAX,Math.max(-FIELD_MAX,y-top)),high=Math.min(FIELD_MAX,Math.max(-FIELD_MAX,Y-bottom));
    // Each bound also includes an untouched sample. Once they straddle
    // zero no later stroke can prove the entire layer empty this way.
    for(const {s,b} of near){
      if(low<0 && high>=0)return true;
      if(b[1]>Y || b[4]<y)continue;
      // Invert strokeBox to bound y - target, including any later lifts.
      const far=verticalReach(s), lo=y-(b[4]-far), hi=Y-(b[1]+far);
      if(s.op==="smooth" || s.profile!.curve==="level"){
        low=Math.min(low,lo);
        high=Math.max(high,hi);
      }else{
        // applyProfile fades with at least |y - target|. Bound the
        // change even at full horizontal weight, rounding outwards.
        const t=Math.max(0,Math.min(1,2-2*Math.max(0,lo,-hi)/far));
        const delta=Math.ceil(mostAdded(s)*t*t*(3-2*t));
        if(s.op==="add")low-=delta;
        else high+=delta;
      }
    }
    return low<0 && high>=0;
  });
  cache.set(key,kept);
  return kept;
}

const ceilings=new WeakMap<Recipe,Map<number,number>>();
// Distance to the next column face or first possible hit, whichever is nearer.
// The caller rounds down to the existing ray step and retains its bisection.
export function airDistance(r:Recipe,x:number,y:number,z:number,d:{x:number;y:number;z:number}){
  const col=(v:number,dir:number)=>dir<0?Math.ceil(v/base)-1:Math.floor(v/base);
  const i=col(x,d.x),j=col(z,d.z),key=i*128+j;
  let map=ceilings.get(r);
  if(!map)ceilings.set(r,map=new Map());
  let high=map.get(key);
  if(high===undefined){
    let max=-Infinity;
    intervals(r,{x:i*base,z:j*base,span:base},(_,hi)=>{max=Math.max(max,hi);});
    high=max/1000+.25;
    map.set(key,high);
  }
  if(y<=high)return 0;
  const exit=(v:number,c:number,dir:number)=>dir===0?Infinity:((c+(dir>0?1:0))*base-v)/dir;
  return Math.min(exit(x,i,d.x),exit(z,j,d.z),d.y<0?(high-y)/d.y:Infinity);
}

export function tilePlan(r:Recipe, focus:Focus[]) {
  const tiles=new Map<string,Tile>();
  for (const p of terrainPlan(r,focus)) {
    const layers=(p.span===base && !p.surface) || p.volume ? occupiedLayers(r,p) : [0];
    for(const cy of layers){
      tiles.set(tileKey(p,cy),{...p,cy});
    }
  }
  return tiles;
}

// A dead band around a snapped focus prevents a stationary headset's
// tracking jitter or a glance across a cell edge from starting more jobs.
export function nextFocus(x:number,z:number,prior?:Focus):Focus {
  if (prior && Math.abs(x-prior.x)<6 && Math.abs(z-prior.z)<6) return prior;
  return {
    x:prior && Math.abs(x-prior.x)<6 ? prior.x : Math.round(x/8)*8,
    z:prior && Math.abs(z-prior.z)<6 ? prior.z : Math.round(z/8)*8,
  };
}

// Snap brush and eye positions to the same dead band. The brush gets
// priority in the editor even when the user is viewing the whole table.
// A very large brush must never force all 6,400 columns to full detail.
export function activeFocus(eye:Focus,brush:Focus|undefined,prior?:Focus,scale=1):Focus {
  const {x,z}=brush??eye;
  const focus=nextFocus(x,z,prior);
  const radius=brush ? Math.min(16,Math.ceil((brush.radius??0)/4)*4) : 0;
  // A 25 cm sample is only 0.43 mm on a fitted 640 m table. Aim for
  // 2.5–5 mm on the tabletop, keeping at least six samples per brush
  // radius. Retain a little hysteresis while pinching near a boundary.
  // This is a focus hint only. Caves, contacts and seam balancing win.
  let span=base;
  while(span<64 && (!brush || (brush.radius??0)>=3*span/16)) {
    const threshold=(prior?.minSpan??base)>span ? .00275 : .0025;
    if(scale*span/32>=threshold)break;
    span*=2;
  }
  if ((!brush || (brush.radius??0)>=48) && scale<((prior?.minSpan??0)>=128 ? .0055 : .005)) span=128;
  // The whole 640 m map in view: Fit is about .0024 at a desk and .0017 in XR.
  const far=scale<(prior?.far ? .0028 : .0026);
  if (focus===prior && (focus.radius??0)===radius && (focus.minSpan??base)===span && !!focus.far===far) return focus;
  return {x:focus.x,z:focus.z,...(radius?{radius}:{}),...(span>base?{minSpan:span}:{}),...(far?{far:true}:{})};
}

// During a drag, reuse the displayed patch partition. Planning the world
// again per point would repeatedly move every seam underneath the stroke.
// Project a segment onto whole columns with a halo for shared normals.
// New peaks or cuts can cross an unoccupied vertical layer before commit.
/**
 * A flat piece can't show a tunnel. Where one reaches it, solid ones take its place, under the names they have in the finished
 * ground. `over` hears which flat piece each of them stands for, and `there` says which already stand.
 */
export function previewTiles(r:Recipe,tiles:ReadonlyMap<string,Tile>,segment:Stroke,wanted:Map<string,Tile>,over?:Map<string,string>,there?:(key:string)=>boolean) {
  const [x0,y0,z0,x1,y1,z1]=strokeBox(segment);
  const firstPoint=segment.pointsMm.length===1 && !segment.skin && !segment.flow;
  const residentOnly=segment.profile && y1-y0>32000 && r.boundsMm[4]>24000;
  // tilePlan emits the layers in a column consecutively.
  let previous:Tile|undefined;
  for(const tile of tiles.values()){
    const {x,z,span}=tile;
    if(!residentOnly && previous && previous.x===x && previous.z===z)continue;
    previous=tile;
    const stride=span*1000, step=stride/32;
    let halo=pieceHalo(tile,segment);
    if(x*1000>x1+halo || z*1000>z1+halo || x*1000+stride<x0-halo || z*1000+stride<z0-halo)continue;
    // Profile contact is radial in plan. Expand the rectangle (including
    // diagonal halo samples), not the radius. Leave recut banks, lattice
    // lifts and the signed-distance margins of tunnels to their box tests.
    if(firstPoint && segment.profile && !segment.profile.pitchMm){
      const pad=Math.max(halo,stride/(tile.cells??32));
      if(!pathMeets(segment.pointsMm,x*1000-pad,z*1000-pad,x*1000+stride+pad,z*1000+stride+pad,segment.radiusMm+1) &&
         alone(r,tile,false))continue;
    }
    if(!solid(tile)){
      const flat=tileKey(tile,0);
      if(segment.profile)wanted.set(flat,tile);
      // From far away a tunnel is thinner than the samples, and a very large sphere takes hundreds of blocks at every step:
      // those come with the finished ground.
      else if(over && segment.radiusMm<=8000 && span<=(segment.radiusMm<500?8:segment.radiusMm<2000?16:32)){
        const {surface:_,...rest}=tile, block:Tile=span>base?{...rest,volume:true}:rest, layers=new Set(conversionLayers(r,block));
        const low=Math.floor((y0-halo)/stride), high=Math.floor((y1+halo)/stride);
        for(let cy=low;cy<=high;cy++)if(cy>=Math.floor(r.boundsMm[1]/stride) && cy<Math.ceil(r.boundsMm[4]/stride))layers.add(cy);
        // The finished plan makes a flat piece solid from a metre away (`dependencies`): here the same ones. What is solid already
        // is made again as far as it can see the stroke.
        const near=x*1000<=x1+1000 && z*1000<=z1+1000 && x*1000+stride>=x0-1000 && z*1000+stride>=z0-1000;
        if(!near && ![...layers].some(cy=>there?.(tileKey(block,cy))))continue;
        for(const cy of layers){
          const key=tileKey(block,cy);
          over.set(key,flat);
          if(cy>=low && cy<=high || !there?.(key))wanted.set(key,{...block,cy});
        }
      }
      continue;
    }
    // On a first sphere strokeBox already includes the signed-distance
    // margin. An existing fine block reads just one more row. Keep the
    // extra metre for mixed seams, flat conversions and growing strokes.
    if(firstPoint && !segment.profile && halo>step && tile.edges.every(e=>e===.25) && span===base && alone(r,tile,false)){
      halo=step;
      if(x*1000>x1+halo || z*1000>z1+halo || x*1000+stride<x0-halo || z*1000+stride<z0-halo)continue;
    }
    // Never request every vertical layer of a mountain for a moving hand.
    // On release the new plan atomically replaces mixed terrain columns.
    if(segment.profile?.pitchMm)continue;
    // Smooth/Level can reach hundreds of metres past the surface. Preview
    // just the intersecting resident layers. Commit replans the entire column.
    if(residentOnly){
      if((tile.cy+1)*stride+step>=y0 && tile.cy*stride-step<=y1)wanted.set(tileKey(tile,tile.cy),tile);
      continue;
    }
    const first=Math.max(Math.floor(r.boundsMm[1]/stride),Math.floor((y0-halo-1)/stride));
    const last=Math.min(Math.ceil(r.boundsMm[4]/stride)-1,Math.floor((y1+halo)/stride));
    for(let cy=first;cy<=last;cy++)wanted.set(tileKey(tile,cy),{...tile,cy});
  }
}

// Dirty keys always refer to exact 8 m cubes. Match them to the patch
// owning that column, including coarse normal samples on the other side
// of an edge. Keep the old set visible until all replacements arrive.
export function streamedPlan(r:Recipe,focus:Focus,prior:ReadonlyMap<string,Tile>|ReadonlySet<string>|undefined,
  dirtyKeys:readonly string[],load:boolean) {
  const tiles=tilePlan(r,[focus]);
  const removed=prior ? [...prior.keys()].filter(k=>!tiles.has(k)) : [];
  const dirty=new Set<number>();
  if(!load)for(const k of dirtyKeys){
    const {cx,cz}=parseKey(k);
    dirty.add(cx*128+cz);
  }
  function touched(p:Tile) {
    if(!dirty.size)return false;
    const halo=p.span>8 || p.edges.some(n=>n>.25) ? 1 : 0;
    for(let i=p.x/8-halo;i<(p.x+p.span)/8+halo;i++)
      for(let j=p.z/8-halo;j<(p.z+p.span)/8+halo;j++)
        if(dirty.has(i*128+j)) return true;
    return false;
  }
  const keys:string[]=[];
  for (const [k,p] of tiles) if(load || !prior?.has(k) || touched(p)) keys.push(k);
  return {tiles,keys,removed};
}
