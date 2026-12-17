// Scale lab only. All coordinates here are metres in the recipe frame.
// A patch is a column of 32-cell cubes. Resolve detail before sampling.
import { chunkField, hillsHeight, strokeBox } from "./field.js";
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
      side>320 || side%base || !focus.length || r.studio ||
      r.terrain.heightMm!==4000 || r.terrain.baseMm!==4000 || r.boundsMm[1]!==-8000 || r.boundsMm[4]!==24000)
    throw Error("Scale trial requires one bare, square landscape up to 320 m");
  // Never resample edited volumes or their neighbours. Includes the full
  // normal halo around holes, overhangs and strokes on negative borders.
  const boxes = r.edits.map(strokeBox);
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
function border(r:Recipe,p:Patch,m:ChunkMesh) {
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

export function generatePatch(r:Recipe,p:Patch) {
  const cellMm = p.span*1000/32;
  const coarse = {...r,grid:{...r.grid,cellMm}, edits:p.span===base?r.edits:[]};
  const out: ChunkMesh[]=[];
  const lo = Math.floor(r.boundsMm[1]/1000/p.span), hi = Math.ceil(r.boundsMm[4]/1000/p.span);
  for (let cy=lo;cy<hi;cy++) {
    // Skip empty layers for the default 1.5–6.5 m hills.
    if (cy!==0 && !coarse.edits.length) continue;
    const field=chunkField(coarse,{cx:p.x/p.span,cy,cz:p.z/p.span});
    if (!field.crosses) continue;
    const mesh=meshChunk(field,cellMm);
    if (!mesh.indices.length) continue;
    mesh.key=p.span+"/"+mesh.key;
    if (p.edges.some(e=>e>.25)) border(r,p,mesh);
    out.push(mesh);
  }
  return out;
}
