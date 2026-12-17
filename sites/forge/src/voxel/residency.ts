// Adaptive terrain. All coordinates here are metres in the recipe frame.
// A patch is a column of 32-cell cubes. Resolve detail before sampling.
import { foundationChunks,bedChunks,chunkField, hillsHeight, strokeBox } from "./field.js";
import { meshChunk, type ChunkMesh } from "./mc.js";
import type { Recipe } from "./recipe.js";

export type Focus = { x: number; z: number; radius?: number };
export type Patch = {
  x: number; z: number; span: number;
  // Common edge sample spacing for west, east, north, south.
  edges: number[];
};
type Rect = { x: number; z: number; span: number };
const base = 8;
const ranges = [0,16,40,80,160];
function children({x,z,span}: Rect) {
  const s = span/2;
  return [0,s].flatMap(dx => [0,s].map(dz=>({x:x+dx,z:z+dz,span:s})));
}

export function terrainPlan(r: Recipe, focus: Focus[]) {
  const [x0,,z0,x1,,z1] = r.boundsMm.map(n=>n/1000);
  const side = x1-x0;
  if (r.grid.cellMm!==250 || r.grid.chunkCells!==32 || side!==z1-z0 ||
      side>320 || side%base || x0%base || z0%base || !focus.length ||
      r.terrain.heightMm!==4000 || r.terrain.baseMm!==4000 || r.boundsMm[1]!==-8000 || r.boundsMm[4]!==24000)
    throw Error("Adaptive detail requires a square landscape up to 320 m");
  // Never resample edited volumes or their neighbours. Includes the full
  // normal halo around holes, overhangs and strokes on negative borders.
  const boxes = r.edits.map(strokeBox);
  // The existing authoring masks, water rasters and architecture occupy
  // the central 64 m. Keep their contact geometry exact in the demo.
  if (r.studio) boxes.push([-32000,-8000,-32000,32000,24000,32000]);
  let leaves: Rect[] = [];
  function visit(p: Rect) {
    const {x,z,span} = p;
    if (x>=x1 || z>=z1) return;
    const distance = ranges[Math.log2(span/base)];
    const refine = x+span>x1 || z+span>z1 ||
      focus.some(f => Math.hypot(Math.max(x-f.x,f.x-x-span,0), Math.max(z-f.z,f.z-z-span,0)) <= distance+(f.radius??0)) ||
      boxes.some(b => b[0] <= (x+span+base)*1000 && b[3] >= (x-base)*1000 &&
                      b[2] <= (z+span+base)*1000 && b[5] >= (z-base)*1000);
    if (span>base && refine) children(p).forEach(visit);
    else leaves.push(p);
  }
  for (let x=x0;x<x1;x+=128) for (let z=z0;z<z1;z+=128) visit({x,z,span:128});

  // Balance the quadtree using a dense, bounded owner grid (max 40²).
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
      for (let d=0;d<p.span;d+=base)
        if (adjacent(p,d).some(n=>n && 2*n<p.span)) return children(p);
      return [p];
    });
    if (balanced.length===leaves.length) break;
    leaves = balanced;
  }
  return leaves.map(p=>({...p,edges:adjacent(p,0).map(n=>Math.max(p.span,n)/32)}));
}

// On unedited mixed-resolution borders both marching-cubes runs follow
// one piecewise-linear profile, including extra horizontal crossings.
// Only used for the base hills. Caves retain the ordinary 25 cm mesher.
export function border(r:Recipe,p:Patch,m:ChunkMesh) {
  const h = (x:number,z:number)=>hillsHeight(r,Math.round(x*1000),Math.round(z*1000))/1000;
  const {positions:a,normals:n} = m;
  for (let i=0;i<a.length;i+=3) {
    const x=a[i],z=a[i+2];
    const edge = x===p.x ? 0 : x===p.x+p.span ? 1 : z===p.z ? 2 : z===p.z+p.span ? 3 : -1;
    if (edge<0 || p.edges[edge]===.25) continue;
    const step=p.edges[edge], u=edge<2?z:x, start=Math.floor(u/step)*step;
    const t=(u-start)/step;
    const sample = (dx:number,dz:number) => {
      const at = (v:number)=>h((edge<2?x:v)+dx,(edge<2?v:z)+dz);
      return (1-t)*at(start)+t*at(start+step);
    };
    a[i+1]=sample(0,0);
    const nx=sample(-.25,0)-sample(.25,0), nz=sample(0,-.25)-sample(0,.25);
    const len=Math.hypot(nx,.5,nz);
    n[i]=nx/len; n[i+1]=.5/len; n[i+2]=nz/len;
  }
}

// An unedited column is a height field. A direct grid avoids 35³ density
// samples and extra marching-cubes vertices on distant hills. A one-sample
// halo supplies gradients. Use the shared profile at all four edges.
export function hillGrid(r:Recipe,p:Patch):ChunkMesh {
  const step=p.span/32, n=33, stride=n+2;
  const h=new Int16Array(stride*stride);
  for(let z=-1;z<=n;z++) for(let x=-1;x<=n;x++)
    h[(z+1)*stride+x+1]=hillsHeight(r,(p.x+x*step)*1000,(p.z+z*step)*1000);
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

export function generatePatch(r:Recipe,p:Patch) {
  const cellMm = p.span*1000/32;
  if(p.span>base)return [hillGrid(r,p)];
  const out: ChunkMesh[]=[];
  const lo = Math.floor(r.boundsMm[1]/1000/p.span), hi = Math.ceil(r.boundsMm[4]/1000/p.span);
  for (let cy=lo;cy<hi;cy++) {
    // Skip empty layers for the default 1.5–6.5 m hills.
    if (cy!==0 && !r.edits.length && !r.studio) continue;
    const field=chunkField(r,{cx:p.x/p.span,cy,cz:p.z/p.span});
    if (!field.crosses) continue;
    const mesh=meshChunk(field,cellMm);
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
export function tilePlan(r:Recipe, focus:Focus[]) {
  const tiles=new Map<string,Tile>();
  const boxes=r.edits.map(strokeBox);
  const water=new Set([...bedChunks(r),...foundationChunks(r)].map(c=>[c.cx,c.cz].join()));
  for (const p of terrainPlan(r,focus)) {
    const exact=p.span===8 && p.edges.every(e=>e===.25);
    let min=0,max=0;
    if(exact) {
      if (water.has([p.x/8,p.z/8].join())) {
        min=-1; max=2;
      } else for (const b of boxes) {
        if (b[0]>(p.x+8)*1000+250 || b[3]<p.x*1000-250 ||
            b[2]>(p.z+8)*1000+250 || b[5]<p.z*1000-250) continue;
        min=Math.min(min,Math.max(-1,Math.floor((b[1]-251)/8000)));
        max=Math.max(max,Math.min(2,Math.floor((b[4]+250)/8000)));
      }
    }
    for(let cy=min;cy<=max;cy++){
      const name=[p.x/p.span,cy,p.z/p.span].join();
      const key=exact?name:name+"/"+p.span+"/"+p.edges.join();
      tiles.set(key,{...p,cy});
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
