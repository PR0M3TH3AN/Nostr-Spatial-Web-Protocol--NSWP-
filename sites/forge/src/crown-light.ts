import { leafQuads } from "./leaf-size.js";

type Mesh = { position: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; index: ArrayLike<number> };
/**
 * Light and dark in a crown whose leaves are drawn as twigs. The pieces themselves all look up, so the sun would light every one alike and the crown
 * would be one flat green. Each gets the way its place in the crown faces, a little its own, and less light the deeper inside and the lower down it is.
 */
export function roundCrown(mesh: Mesh, from: number) {
  const { position: p, normal: n, color } = mesh, pieces: { corners: Set<number>; at: number[] }[] = [];
  leafQuads(mesh, from, (corners) => pieces.push({ corners, at: [0, 1, 2].map((k) => [...corners].reduce((sum, i) => sum + p[i * 3 + k], 0) / corners.size) }));
  if (!pieces.length) return;
  const low = [0, 1, 2].map((k) => pieces.reduce((m, q) => Math.min(m, q.at[k]), Infinity)), high = [0, 1, 2].map((k) => pieces.reduce((m, q) => Math.max(m, q.at[k]), -Infinity));
  const half = low.map((v, k) => Math.max(.05, (high[k] - v) / 2));
  for (const { corners, at } of pieces) {
    const d = at.map((v, k) => (v - (low[k] + high[k]) / 2) / half[k]), out = Math.min(1, Math.hypot(...d));
    // By where it is, so that every device and every later growing gives the same.
    const own = [12.9898, 78.233, 37.719].map((k, i) => { const x = Math.sin(at[0] * k + at[1] * 4.1 * (i + 1) + at[2] * 9.7) * 43758.5453; return (x - Math.floor(x) - .5) * .9; });
    const face = d.map((v, k) => v / half[k] * Math.min(...half) * 1.1 + own[k] + (k === 1 ? .35 : 0)), long = Math.hypot(...face) || 1;
    const shade = (.72 + .28 * out ** 2) * (.9 + .1 * Math.max(-1, Math.min(1, d[1]))) * (1 + own[1] * .16);
    for (const i of corners) for (let k = 0; k < 3; k++) { n[i * 3 + k] = face[k] / long; color[i * 3 + k] *= shade; }
  }
}
