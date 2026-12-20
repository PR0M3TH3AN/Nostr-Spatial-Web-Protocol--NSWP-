// Adaptive terrain. All coordinates here are metres in the recipe frame.
// A patch is a column of 32-cell cubes. Resolve detail before sampling.
import { profileHeight } from "./profile-height.js";
import { foundationChunks,bedChunks,chunkField, parseKey, strokeBox } from "./field.js";
import { meshChunk, type ChunkMesh } from "./mc.js";
import type { Recipe, Stroke } from "./recipe.js";

export type Focus = { x: number; z: number; radius?: number; minSpan?: number };
export type Patch = {
  x: number; z: number; span: number;
  // Common edge sample spacing for west, east, north, south.
  edges: number[];
  // Coarse columns containing real 3D edits still need marching cubes.
  volume?: true;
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
  const boxes = r.edits.map(strokeBox);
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
  const contactBoxes:typeof boxes=[];
  for (const {cx,cz} of [...bedChunks(r), ...foundationChunks(r)]) {
    const id=cx*128+cz;
    if(contacts.has(id)) continue;
    contacts.add(id);
    contactBoxes.push([cx*8000,-8000,cz*8000,(cx+1)*8000,24000,(cz+1)*8000]);
  }
  // Preserve a small village or waterfall in full. For an extensive lake
  // or town use at most 1 m spacing over distant contacts. Otherwise a
  // single wide stroke could force all 25,600 voxel cubes into the worker.
  if(contacts.size<=24) pinned.push(...contactBoxes);
  // Which stroke boxes reach each 32 m cell (with a 4 m margin), so a patch
  // tests the strokes near it and not the whole history.
  const cells=new Map<number,number[]>();
  const cell=(v:number)=>Math.floor(v/32000);
  boxes.forEach((b,i)=>{
    for(let x=cell(b[0]-4001);x<=cell(b[3]+4001);x++)for(let z=cell(b[2]-4001);z<=cell(b[5]+4001);z++){
      const key=x*4096+z, list=cells.get(key);
      if(list)list.push(i); else cells.set(key,[i]);
    }
  });
  return {boxes,pinned,contacts,volumes,limits,west,north,cells};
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
      r.boundsMm[1]!==-8000 || r.boundsMm[4]!==24000)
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
    const distance = ranges[Math.log2(span/base)];
    const refine = x+span>x1 || z+span>z1 || required(x,z,span)<span ||
      focus.some(f => span>(f.minSpan??base) && Math.hypot(Math.max(x-f.x,f.x-x-span,0), Math.max(z-f.z,f.z-z-span,0)) <= distance+(f.radius??0)) ||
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
  return leaves.map((p):Patch=>{
    const volume=p.span>base && required(p.x,p.z,p.span)<Infinity;
    return {...p,...(volume?{volume:true}:{}),edges:adjacent(p,0).map(n=>Math.max(p.span,n)/32)};
  });
}

// On mixed-resolution borders both meshes follow
// one piecewise-linear profile, including extra horizontal crossings.
// Preserve all vertical crossings on the matching volumetric edges.
export function border(r:Recipe,p:Patch,m:ChunkMesh) {
  const sampleHeight=profileHeight(r,p.x,p.z,p.span);
  const h = (x:number,z:number)=>sampleHeight(Math.round(x*1000),Math.round(z*1000))/1000;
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
export function hillGrid(r:Recipe,p:Patch):ChunkMesh {
  const step=p.span/32, n=33, stride=n+2;
  const sampleHeight=profileHeight(r,p.x,p.z,p.span);
  const h=new Float64Array(stride*stride);
  for(let z=-1;z<=n;z++) for(let x=-1;x<=n;x++)
    h[(z+1)*stride+x+1]=sampleHeight((p.x+x*step)*1000,(p.z+z*step)*1000);
  const positions=new Float32Array(n*n*3), normals=new Float32Array(n*n*3);
  const relief=new Uint8Array(n*n*2), indices=new Uint16Array(32*32*6);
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
    if(x<32 && z<32){
      indices[k++]=i; indices[k++]=i+n; indices[k++]=i+1;
      indices[k++]=i+1; indices[k++]=i+n; indices[k++]=i+n+1;
    }
  }
  const m={positions,normals,indices,relief,wear:new Uint8Array(n*n),key:[p.x/p.span,0,p.z/p.span].join()};
  border(r,p,m);
  return m;
}

// Sample the original edit stack at a coarser stride. Keep the recipe
// itself (and its cached water and foundation data) at authoring precision.
export function volumeField(r:Recipe,p:Patch,cy:number) {
  return chunkField(r,{cx:p.x/p.span,cy,cz:p.z/p.span},undefined,undefined,0,true,p.span*1000/32);
}

export function generatePatch(r:Recipe,p:Patch) {
  const cellMm = p.span*1000/32;
  if(p.span>base && !p.volume)return [hillGrid(r,p)];
  const out: ChunkMesh[]=[];
  const lo = Math.floor(r.boundsMm[1]/1000/p.span), hi = Math.ceil(r.boundsMm[4]/1000/p.span);
  for (let cy=lo;cy<hi;cy++) {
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
  return p.span===base && p.edges.every(e=>e===.25)
    ? name : name+"/"+p.span+"/"+p.edges.join()+(p.volume?"/v":"");
}

export function tilePlan(r:Recipe, focus:Focus[]) {
  const tiles=new Map<string,Tile>();
  const {boxes,contacts,cells}=index(r);
  // A flat base exactly at a chunk edge is emitted by the lower layer.
  const reach=Math.ceil(r.terrain.heightMm*5/8);
  const seen=new Uint32Array(boxes.length);
  let stamp=0;
  for (const p of terrainPlan(r,focus)) {
    let min=0,max=0;
    if(p.span===base || p.volume) {
      const span=p.span*1000, halo=span/32;
      const top=Math.ceil(r.boundsMm[4]/span)-1;
      const layer=(h:number)=>Math.min(top,Math.max(-1,Math.floor((h-1)/span)));
      min=layer(r.terrain.baseMm-reach);
      max=layer(r.terrain.baseMm+reach);
      for(let x=p.x/8;x<(p.x+p.span)/8;x++)for(let z=p.z/8;z<(p.z+p.span)/8;z++){
        if (contacts.has(x*128+z)) { min=-1; max=top; }
      }
      // Halos are at most 4 m (a 128 m patch), inside each cell list's margin.
      stamp++;
      for(let x=Math.floor(p.x/32);x<=Math.floor((p.x+p.span)/32);x++)for(let z=Math.floor(p.z/32);z<=Math.floor((p.z+p.span)/32);z++)
        for (const i of cells.get(x*4096+z)??[]) {
          if (seen[i]===stamp) continue;
          seen[i]=stamp;
          const b=boxes[i]!;
          if (b[0]>(p.x+p.span)*1000+halo || b[3]<p.x*1000-halo ||
              b[2]>(p.z+p.span)*1000+halo || b[5]<p.z*1000-halo) continue;
          min=Math.min(min,layer(b[1]-halo));
          max=Math.max(max,layer(b[4]+halo+1));
        }
    }
    for(let cy=min;cy<=max;cy++){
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
  // 2.5–5 mm on the tabletop, keeping at least three samples per brush
  // radius. Retain a little hysteresis while pinching near a boundary.
  // This is a focus hint only. Caves, contacts and seam balancing win.
  let span=base;
  while(span<64 && (!brush || (brush.radius??0)>=3*span/16)) {
    const threshold=(prior?.minSpan??base)>span ? .00275 : .0025;
    if(scale*span/32>=threshold)break;
    span*=2;
  }
  if (focus===prior && (focus.radius??0)===radius && (focus.minSpan??base)===span) return focus;
  return {x:focus.x,z:focus.z,...(radius?{radius}:{}),...(span>base?{minSpan:span}:{})};
}

// During a drag, reuse the displayed patch partition. Planning the world
// again per point would repeatedly move every seam underneath the stroke.
// Project a segment onto whole columns with a halo for shared normals.
// New peaks or cuts can cross an unoccupied vertical layer before commit.
export function previewTiles(r:Recipe,tiles:ReadonlyMap<string,Tile>,segment:Stroke,wanted:Map<string,Tile>) {
  const [x0,y0,z0,x1,y1,z1]=strokeBox(segment);
  // tilePlan emits the layers in a column consecutively.
  let previous:Tile|undefined;
  for(const tile of tiles.values()){
    const {x,z,span}=tile;
    if(previous && previous.x===x && previous.z===z)continue;
    previous=tile;
    const stride=span*1000, step=stride/32;
    const halo=tile.edges.some(e=>e>.25)?step*2:step;
    if(x*1000>x1+halo || z*1000>z1+halo || x*1000+stride<x0-halo || z*1000+stride<z0-halo)continue;
    if(span>base && !tile.volume){
      // A height grid cannot preview an undercut. Leave it in place
      // until the atomic commit switches to the volumetric mesher.
      if(segment.profile)wanted.set(tileKey(tile,0),tile);
      continue;
    }
    const first=Math.max(Math.floor(r.boundsMm[1]/stride),Math.floor((y0-step-1)/stride));
    const last=Math.min(Math.ceil(r.boundsMm[4]/stride)-1,Math.floor((y1+step)/stride));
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
