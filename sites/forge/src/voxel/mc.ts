/**
 * Marching Cubes over a chunk's field (the owner's design, v0.2, section 7: the proof's mesher).
 *
 * The case table is built here, from one rule, not copied: on each face of a cube, walking its corners anticlockwise as
 * seen from outside the cube, each edge where the walk goes from air into solid is joined to the next edge where it
 * goes back out. On a face with two solid corners diagonally apart (the ambiguous face) that keeps the two apart; the
 * cube on the other side of that face reads the same four corners and so joins them the same way, so neighbouring cubes
 * (and chunks) always agree and the surface has no holes. The joins around a cube close into loops, each a polygon,
 * each cut into a fan of triangles.
 *
 * A vertex lies on a cube edge where the field crosses 0, placed from the edge's two samples by their global indices
 * alone, and its normal from the field's slope there (the chunk's halo gives the samples beyond its border): so a
 * vertex on a chunk's border is the same, to the bit, in both chunks that share it.
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */
import { HALO, type ChunkField } from "./field.js";

type V3 = [number, number, number];
const corner = (c: number): V3 => [c & 1, (c >> 1) & 1, (c >> 2) & 1];

/** The 12 edges of a cube, each from its lower corner to the corner one step along `axis`. */
export const EDGES: { a: number; b: number; axis: number }[] = [];
for (let a = 0; a < 8; a++) for (let axis = 0; axis < 3; axis++) if (!((a >> axis) & 1)) EDGES.push({ a, b: a | (1 << axis), axis });
const edgeOf = (p: number, q: number): number => EDGES.findIndex((e) => (e.a === p && e.b === q) || (e.a === q && e.b === p));

/** The 6 faces, each its 4 corners anticlockwise as seen from outside the cube. */
const FACES: number[][] = [];
for (let axis = 0; axis < 3; axis++) {
  for (const side of [0, 1]) {
    const [u, v] = [0, 1, 2].filter((a) => a !== axis) as [number, number];
    const at = (du: number, dv: number) => (side << axis) | (du << u) | (dv << v);
    let ring = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    // Turned round where it runs clockwise from outside: the cross of its first two steps must point outward.
    const [p0, p1, p2] = ring.map(corner) as [V3, V3, V3];
    const s1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const s2 = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
    const n = [s1[1]! * s2[2]! - s1[2]! * s2[1]!, s1[2]! * s2[0]! - s1[0]! * s2[2]!, s1[0]! * s2[1]! - s1[1]! * s2[0]!];
    if (n[axis]! * (side ? 1 : -1) < 0) ring = ring.reverse();
    FACES.push(ring);
  }
}

/** For each of the 256 cases (bit c set: corner c solid), its triangles as edge numbers, three at a time. */
function buildTable(flip: boolean): Uint8Array[] {
  const table: Uint8Array[] = [];
  for (let k = 0; k < 256; k++) {
    const solid = (c: number) => ((k >> c) & 1) === 1;
    const next = new Map<number, number>();
    for (const ring of FACES) {
      const enters: number[] = [], exits: number[] = [];
      for (let i = 0; i < 4; i++) {
        const p = ring[i]!, q = ring[(i + 1) % 4]!;
        if (!solid(p) && solid(q)) enters.push(i);
        if (solid(p) && !solid(q)) exits.push(i);
      }
      for (const i of enters) {
        // The next edge round where the walk goes back out.
        let j = (i + 1) % 4;
        while (!exits.includes(j)) j = (j + 1) % 4;
        next.set(edgeOf(ring[i]!, ring[(i + 1) % 4]!), edgeOf(ring[j]!, ring[(j + 1) % 4]!));
      }
    }
    const tris: number[] = [];
    const seen = new Set<number>();
    for (const start of [...next.keys()].sort((a, b) => a - b)) {
      if (seen.has(start)) continue;
      const loop: number[] = [];
      for (let e = start; !seen.has(e); e = next.get(e)!) {
        seen.add(e);
        loop.push(e);
      }
      for (let i = 1; i + 1 < loop.length; i++) tris.push(...(flip ? [loop[0]!, loop[i + 1]!, loop[i]!] : [loop[0]!, loop[i]!, loop[i + 1]!]));
    }
    table.push(Uint8Array.from(tris));
  }
  return table;
}

/**
 * Which way round the loops come out is a matter of the rule's direction: read once, from the case with only corner 0
 * solid, so that every triangle faces the air (its front the side the field rises towards).
 */
const TABLE: Uint8Array[] = (() => {
  const t = buildTable(false);
  const [e0, e1, e2] = [...t[1]!].map((e) => EDGES[e]!);
  const mid = (e: { a: number; b: number }): V3 => corner(e.a).map((v, i) => (v + corner(e.b)[i]!) / 2) as V3;
  const [a, b, c] = [mid(e0!), mid(e1!), mid(e2!)];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  // Corner 0 is solid and at the origin: the front must face away from it.
  return n[0]! + n[1]! + n[2]! < 0 ? buildTable(true) : t;
})();

/** The triangles (as cube edges) of a case: for tests. */
export const caseTriangles = (k: number): readonly number[] => [...TABLE[k]!];

export interface ChunkMesh {
  key: string;
  /** Metres, world space. */
  positions: Float32Array;
  normals: Float32Array;
  wear: Uint8Array;
  /** Two bytes per vertex while baking, packed into the worker's paint buffer. */
  relief?: Uint8Array;
  indices: Uint16Array | Uint32Array;
}

/** The chunk's surface: its cells' triangles, a vertex shared by every cell that meets its edge. */
export function meshChunk(f: ChunkField, cellMm: number, bake=false, boundsMm?:readonly number[]): ChunkMesh {
  const S = f.size;
  const n = S - 1 - 2 * HALO;
  const v = f.values;
  const at = (i: number, j: number, k: number) => v[i + S * (j + S * k)]!;
  // Cells advance in z. Only the current slice and the shared far face can be reused.
  const slice = S * S * 3;
  const vertexOf = new Int32Array(slice * 2).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const exposure: number[] | undefined = f.wear ? [] : undefined;
  const relief:number[]|undefined=bake?[]:undefined;
  // Six-direction local occlusion estimate. A plane has zero curvature.
  // Sample identical neighbours in the existing halo on both sides of a seam.
  const bend=(a:number)=>6*v[a]!-v[a+1]!-v[a-1]!-v[a+S]!-v[a-S]!-v[a+S*S]!-v[a-S*S]!;
  const m = cellMm / 1000;
  const slope = (i: number, j: number, k: number): V3 => [at(i + 1, j, k) - at(i - 1, j, k), at(i, j + 1, k) - at(i, j - 1, k), at(i, j, k + 1) - at(i, j, k - 1)];
  const vertex = (i: number, j: number, k: number, axis: number): number => {
    const slot = (i + S * j) * 3 + (k & 1) * slice + axis;
    const had = vertexOf[slot]!;
    if (had >= 0) return had;
    const d: V3 = [0, 0, 0];
    d[axis] = 1;
    const f0 = at(i, j, k), f1 = at(i + d[0], j + d[1], k + d[2]);
    const t = f0 / (f0 - f1);
    if (exposure && f.wear) {
      const a = i + S * (j + S * k);
      const b = a + (axis === 0 ? 1 : axis === 1 ? S : S * S);
      exposure.push(Math.round(f.wear[a]! + (f.wear[b]! - f.wear[a]!) * t));
    }
    const g = [f.origin[0] + i, f.origin[1] + j, f.origin[2] + k];
    pos.push((g[0]! + (axis === 0 ? t : 0)) * m, (g[1]! + (axis === 1 ? t : 0)) * m, (g[2]! + (axis === 2 ? t : 0)) * m);
    const s0 = slope(i, j, k), s1 = slope(i + d[0], j + d[1], k + d[2]);
    const nx = s0[0] + (s1[0] - s0[0]) * t, ny = s0[1] + (s1[1] - s0[1]) * t, nz = s0[2] + (s1[2] - s0[2]) * t;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nor.push(nx / len, ny / len, nz / len);
    const index = pos.length / 3 - 1;
    if(relief){
      const a=i+S*(j+S*k),b=a+(axis===0?1:axis===1?S:S*S);
      const curve=(bend(a)*(1-t)+bend(b)*t)/Math.max(cellMm,len);
      const cavity=Math.min(1,Math.max(0,curve*1.35));
      // Concave, upward facing spots hold more moisture than exposed ridges.
      const retention=Math.max(0,Math.min(1,(.24+curve)*ny/len));
      relief.push(Math.round(255*cavity),Math.round(255*retention));
    }
    vertexOf[slot] = index;
    return index;
  };
  // Adjacent cells share four samples. Reuse the previous right face as the next left face.
  // Coarse columns can straddle the bottom and top of the authored grid.
  const low=boundsMm?Math.max(HALO,boundsMm[1]/cellMm-f.origin[1]):HALO;
  const high=boundsMm?Math.min(HALO+n,boundsMm[4]/cellMm-f.origin[1]):HALO+n;
  const plane = S * S;
  const face = (p: number) => (v[p]! < 0 ? 1 : 0) | (v[p + S]! < 0 ? 4 : 0)
    | (v[p + plane]! < 0 ? 16 : 0) | (v[p + plane + S]! < 0 ? 64 : 0);
  for (let k = HALO; k < HALO + n; k++) {
    const far = ((k + 1) & 1) * slice;
    vertexOf.fill(-1, far, far + slice);
    for (let j = low; j < high; j++) {
      let p = HALO + S * (j + S * k);
      let left = face(p);
      for (let i = HALO; i < HALO + n; i++) {
        const right = face(++p);
        const c = left | (right << 1);
        left = right;
        if (c === 0 || c === 255) continue;
        for (const e of TABLE[c]!) {
          const { a, axis } = EDGES[e]!;
          idx.push(vertex(i + (a & 1), j + ((a >> 1) & 1), k + ((a >> 2) & 1), axis));
        }
      }
    }
  }
  // Keep the all-ones index reserved. Dense chunks can still use the full 32-bit range.
  const indices = pos.length / 3 <= 65535 ? Uint16Array.from(idx) : Uint32Array.from(idx);
  return { ...(relief?{relief:Uint8Array.from(relief)}:{}), key: f.key, positions: Float32Array.from(pos), normals: Float32Array.from(nor), wear: exposure ? Uint8Array.from(exposure) : new Uint8Array(pos.length / 3), indices };
}
