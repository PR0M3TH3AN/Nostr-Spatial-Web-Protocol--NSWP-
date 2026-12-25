import type { Mesh, BufferGeometry } from "three";
import type { Tile } from "./voxel/residency.js";

// Look up soil in the triangles actually displayed. The continuous brush field
// can leave tiny ledges that never make it into the 25 cm marching-cubes grid.
// Index a chunk only when something needs support. The index dies with the mesh.
const columns = new WeakMap<BufferGeometry, { first: Int32Array; next: Int32Array }>();

function surface(g: BufferGeometry, x: number, z: number, cell: number, count: number, ceiling:number) {
  const p = g.getAttribute("position").array,
    indices = g.index!.array;
  let bins = columns.get(g);
  if (!bins) {
    const first = new Int32Array(count * count).fill(-1),
      next = new Int32Array((g.userData.fullCount ?? indices.length) / 3);
    for (let i = 0; i < next.length * 3; i += 3) {
      const a = 3 * indices[i],
        b = 3 * indices[i + 1],
        c = 3 * indices[i + 2];
      // Each triangle belongs to exactly one cube. A nonvertical triangle's
      // centroid lies inside that cell even when a vertex is on the edge.
      const col = Math.floor((p[a] + p[b] + p[c]) / (3 * cell)) & (count - 1);
      const row = Math.floor((p[a + 2] + p[b + 2] + p[c + 2]) / (3 * cell)) & (count - 1);
      const k = col + count * row;
      next[i / 3] = first[k];
      first[k] = i / 3;
    }
    bins = { first, next };
    columns.set(g, bins);
  }
  const bin = (Math.floor(x / cell) & (count - 1)) + count * (Math.floor(z / cell) & (count - 1));
  let top = -Infinity;
  for (let i = bins.first[bin]; i >= 0; i = bins.next[i]) {
    const a = 3 * indices[3 * i],
      b = 3 * indices[3 * i + 1],
      c = 3 * indices[3 * i + 2];
    const u = p[b] - p[a],
      v = p[b + 2] - p[a + 2],
      w = p[c] - p[a],
      t = p[c + 2] - p[a + 2];
    const det = u * t - v * w;
    if (det >= 0) continue; // skip walls and undersides
    const dx = x - p[a],
      dz = z - p[a + 2];
    const s = (dx * t - dz * w) / det,
      r = (dz * u - dx * v) / det;
    if (s >= -1e-6 && r >= -1e-6 && r + s <= 1.000001)
    {
      const h = p[a + 1] + s * (p[b + 1] - p[a + 1]) + r * (p[c + 1] - p[a + 1]);
      if(h<=ceiling)top=Math.max(top,h);
    }
  }
  return top;
}

// Index occupied layers in descending order, including tall volumes. Cache it for
// this immutable residency plan so placing many plants is linear in the
// patch count plus the number of roots, even at the far edge of a world.
const patchKeys=new WeakMap<ReadonlyMap<string,Tile>, {half:number;lookup:Map<number,string[]>}>();
function patchIndex(tiles:ReadonlyMap<string,Tile>) {
  let cached=patchKeys.get(tiles);
  if(!cached){
    // The plan covers the entire square, including distant proxy columns.
    // Derive the clamp once so the final positive edge samples its last cell.
    const lookup=new Map<number,string[]>();
    let half=0;
    for(const [name,p] of tiles) {
      half=Math.max(half,p.x+p.span,p.z+p.span);
      for(let x=p.x/8;x<(p.x+p.span)/8;x++)for(let z=p.z/8;z<(p.z+p.span)/8;z++){
        const k=x*128+z;
        let layers=lookup.get(k);
        if(!layers)lookup.set(k,layers=[]);
        layers.push(name);
      }
    }
    for(const layers of lookup.values())if(layers.length>1)layers.sort((a,b)=>tiles.get(b)!.cy-tiles.get(a)!.cy);
    patchKeys.set(tiles,cached={half,lookup});
  }
  return cached;
}

// The overview uses 16 cells per side. All other patches use 32.
// Preview tombstones deliberately shadow the original geometry.
// `finest`: a height only where the ground is drawn with cells no wider than this, in metres.
export function soil(meshes: ReadonlyMap<string, Mesh>, preview: ReadonlyMap<string, Mesh | null>,
  xMm: number, zMm: number, ceilingMm=Infinity, tiles?:ReadonlyMap<string,Tile>, finest=Infinity) {
  const index=tiles&&patchIndex(tiles), half=index?.half??32;
  if (Math.max(Math.abs(xMm), Math.abs(zMm)) > half*1000) return NaN;
  const x = Math.min(xMm / 1000, half-1e-7),
    z = Math.min(zMm / 1000, half-1e-7);
  const cx = Math.floor(x / 8),
    cz = Math.floor(z / 8);
  const layers=index?.lookup.get(cx*128+cz);
  for (let i=0; i<(layers?.length??4); i++) {
    const key = layers ? layers[i] : cx + "," + (2-i) + "," + cz;
    if(!key)continue;
    const m = preview.has(key) ? preview.get(key) : meshes.get(key);
    if (!m) continue;
    const tile=layers ? tiles!.get(key) : undefined;
    const count=tile?.cells??32;
    if((tile?.span??8)/count>finest)return NaN;
    const y = surface(m.geometry, x, z, (tile?.span??8)/count, count,ceilingMm/1000);
    if (Number.isFinite(y)) return Math.round(y * 1000);
  }
  return NaN;
}
