import type { Mesh, BufferGeometry } from "three";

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

// Forge's checked grid is fixed at 32 cells per chunk and four vertical
// layers. Preview tombstones deliberately shadow the original geometry.
export function soil(meshes: ReadonlyMap<string, Mesh>, preview: ReadonlyMap<string, Mesh | null>, xMm: number, zMm: number, ceilingMm=Infinity) {
  if (Math.max(Math.abs(xMm), Math.abs(zMm)) > 32000) return NaN;
  const x = Math.min(xMm / 1000, 31.9999999),
    z = Math.min(zMm / 1000, 31.9999999);
  const cx = Math.floor(x / 8),
    cz = Math.floor(z / 8);
  for (let cy = 2; cy >= -1; cy--) {
    const key = cx + "," + cy + "," + cz;
    const m = preview.has(key) ? preview.get(key) : meshes.get(key);
    if (!m) continue;
    const y = surface(m.geometry, x, z, 0.25, 32,ceilingMm/1000);
    if (Number.isFinite(y)) return Math.round(y * 1000);
  }
  return NaN;
}
