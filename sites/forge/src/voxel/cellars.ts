import { toPlan } from "./frame.js";
import { ends, stairPlans, underside, type Rect } from "./stairs.js";
import type { Block, Studio } from "./studio.js";
import type { Recipe } from "./recipe.js";

// The ground stays out of a room that is dug in (world format 24), and out of its stairwells. The field is a volume, so this is one more
// thing taken out of it, last of all: air inside each box, whatever was sculpted, graded or cut there before. The box ends inside the
// walls, the floor and the ceiling, where nobody sees how the ground's 25 cm cells round its corners.
export type Dig = { box: number[]; x: number; z: number; cos: number; sin: number; w: number; d: number; low: number; high: number };
const behind = 150, around = 750;

export function digsFor(blocks: readonly Block[], stairs: Studio["stairs"]): Dig[] {
  if (!blocks.some((b) => b.dug)) return [];
  const digs: Dig[] = [];
  const dig = (b: Block, r: Rect, low: number, high: number) => {
    const angle = ((b.frame?.angle ?? 0) * Math.PI) / 18000, cos = Math.cos(angle), sin = Math.sin(angle), w = r.w / 2 + behind, d = r.d / 2 + behind;
    const { x, z } = toPlan(b.frame, r.x + r.w / 2, r.z + r.d / 2), ex = Math.abs(w * cos) + Math.abs(d * sin), ez = Math.abs(w * sin) + Math.abs(d * cos);
    digs.push({ x, z, cos, sin, w, d, low, high, box: [x - ex, low, z - ez, x + ex, high, z + ez].map((v, i) => Math.round(v) + (i < 3 ? -around : around)) });
  };
  for (const b of blocks) if (b.dug)
    dig(b, { x: b.x + b.thickness, z: b.z + b.thickness, w: b.w - 2 * b.thickness, d: b.d - 2 * b.thickness }, b.y - Math.min(behind, underside(b)), b.y + b.h + Math.min(200, b.lid ? b.lid / 2 : behind));
  const at = ends(blocks, stairs);
  stairPlans(blocks, stairs).forEach((p, i) => {
    const lower = blocks[at[i][0]], upper = blocks[at[i][1]];
    if (lower.dug || upper.dug) for (const r of p.holes) dig(lower, r, lower.y + lower.h - 500, upper.y + 50);
  });
  return digs;
}

const cache = new WeakMap<Recipe, Dig[]>();
export function digs(r: Recipe) {
  let list = cache.get(r);
  if (!list) cache.set(r, (list = digsFor(r.studio?.blocks ?? [], r.studio?.stairs)));
  return list;
}

/** How deep in the box a place lies, negative outside. */
const inside = (p: Dig, x: number, y: number, z: number) => {
  const u = x - p.x, v = z - p.z;
  return Math.min(p.w - Math.abs(u * p.cos + v * p.sin), p.d - Math.abs(v * p.cos - u * p.sin), y - p.low, p.high - y);
};
export function digAt(list: readonly Dig[], f: number, x: number, y: number, z: number) {
  for (const p of list) {
    const b = p.box;
    if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
    f = Math.max(f, Math.min(32767, Math.round(inside(p, x, y, z))));
  }
  return f;
}
/** Whether a place, in millimetres, is inside a dug room: no water there either. */
export function dry(list: readonly Dig[], x: number, y: number, z: number) {
  for (const p of list) if (inside(p, x, y, z) > 0) return true;
  return false;
}

/** The dug rooms that reach below the water over them. The sea's sheet goes on under the land, and would be seen in these. */
export function flooded(list: readonly Dig[], level: (x: number, z: number) => number) {
  return list.filter((p) => [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => p.low < level(p.x + p.cos * p.w * a - p.sin * p.d * b, p.z + p.sin * p.w * a + p.cos * p.d * b) + 700));
}
/** How many of them the water is cut open for. */
export const maxFlooded = 32;
/** Two vectors for each, in metres: the middle and half the size, then the turn and the height. */
export const dugValues = (list: readonly Dig[]) => list.flatMap((p) => [[p.x / 1000, p.z / 1000, p.w / 1000, p.d / 1000], [p.cos, p.sin, p.low / 1000, p.high / 1000]]);
/** For a fragment shader with the place in `p`. Compiled only in worlds that have such a room. */
export const dugGLSL = {
  head: `
      #ifdef DUG
      uniform vec4 dug[DUG*2];
      bool inDug(vec3 q){
        for(int i=0;i<DUG;i++){
          vec4 a=dug[i*2],b=dug[i*2+1];
          vec2 o=q.xz-a.xy;
          if(q.y>b.z&&q.y<b.w&&abs(o.x*b.x+o.y*b.y)<a.z&&abs(o.y*b.x-o.x*b.y)<a.w)return true;
        }
        return false;
      }
      #endif`,
  main: `
        #ifdef DUG
        if(inDug(p))discard;
        #endif`,
};
