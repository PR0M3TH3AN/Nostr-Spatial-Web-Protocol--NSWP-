// Plants that cover the ground, grown like the trees in plant-recipe.ts from a few numbers and a seed, with the same
// leaf picture and the same material. They stand by the thousand, so every triangle counts: a leaf is one bent strip,
// and farther away there are fewer and wider ones. Lengths are in metres, angles in degrees.
import * as T from "three";
import type { Detail } from "./detail.js";
import { GROWER, column, leaves, mix, shape, stream, type Vary } from "./plant-recipe.js";

type Three = readonly [far: number, middle: number, near: number];
export type LowRecipe = {
  version: typeof GROWER;
  leaf: (typeof leaves)[number];
  count: Vary; length: Vary;
  /** Half of a leaf across. */
  width: number;
  /** How wide it is at its foot, as a share of that. */
  narrow?: number;
  /** The side away from the middle is the sunny one: it is what shows of a leaf that stands up. */
  outside?: true;
  /** How far from the middle the oldest leaves stand. */
  root: number;
  /** Degrees above level of the youngest and the oldest leaf, and how much the tip hangs. */
  young: number; old: number; hang: number;
  /** Degrees that both halves fold up from the rib. A flat leaf takes half the triangles. */
  fold?: number;
  /** A leaf on a stalk of its own: how long, how thick, how it leans, and where along the leaf it holds on. */
  stalk?: { length: Vary; width: number; young: number; old: number; at: number; tone: number };
  /** Pieces along a leaf, and how many leaves are drawn at most. */
  steps: Three; most: Three;
  fresh: number; aged: number;
  /** How light it is at the ground and at the tips. */
  foot: number; tip: number;
};

export const lowRecipes = {
  // Flora Costaricensis on Nephrolepis biserrata: leaves of 20 to 220 cm, 3 to 35 cm across. This is a middling one.
  swordfern: {
    version: GROWER, leaf: "sword", count: [13, 1], length: [1.1, 0.15], width: 0.125, root: 0.05,
    young: 82, old: 40, hang: 80, steps: [1, 2, 3], most: [6, 7, 15], fresh: 0x9cc552, aged: 0x6f9a48, foot: 0.42, tip: 1.12,
  },
  // Kew's GrassBase on Imperata cylindrica: blades 3 to 100 cm long and 2 to 20 mm across, stems up to 120 cm.
  longgrass: {
    version: GROWER, leaf: "blades", count: [13, 1], length: [0.86, 0.16], width: 0.18, narrow: 0.4, outside: true, root: 0.07,
    young: 84, old: 52, hang: 78, steps: [1, 2, 3], most: [6, 9, 15], fresh: 0xb0d060, aged: 0xb8c26a, foot: 0.52, tip: 1.22,
  },
  // NParks Flora & Fauna Web on Alocasia macrorrhizos: up to 4 m, blades to 1.2 by 0.5 m on stalks to 1.3 m. This is a young one.
  elephantear: {
    version: GROWER, leaf: "ear", count: [5.4, 0.9], length: [0.84, 0.12], width: 0.29, root: 0.05,
    young: 30, old: -28, hang: 46, fold: 16, stalk: { length: [1.2, 0.22], width: 0.018, young: 86, old: 48, at: 0.2, tone: 0x8fae5c },
    steps: [1, 2, 3], most: [4, 6, 6], fresh: 0x86b552, aged: 0x6d9a48, foot: 0.5, tip: 1.05,
  },
} as const satisfies Record<string, LowRecipe>;
export type LowName = keyof typeof lowRecipes;

const V = T.Vector3, up = new V(0, 1, 0), rad = Math.PI / 180, fine = 12;
/** One plant; `leafy` is how many leaves it has beside the recipe's. The seed alone decides where everything is, so nearer and farther shapes of it agree. */
export function growLow(recipe: LowRecipe, seed: number, detail: Detail, leafy = 1) {
  const roll = stream(seed), some = ([m, s]: Vary) => m + s * (roll() * 2 - 1), { stalk } = recipe;
  const { put, index, done } = shape();
  // The shader knows by the -1 that this is a low plant: it sways faster, and fades out where many stand.
  const add = (p: T.Vector3, n: T.Vector3, c: T.Color, light: number, u: number, v: number) => put(p, n, c, light, u, v, Math.min(0.2, Math.max(0, p.y) ** 2 * 0.17), -1);
  const count = Math.max(3, Math.round(some(recipe.count) * leafy)), turn = roll() * 2 * Math.PI;
  const drawn = Math.min(count, Math.round(recipe.most[detail] * Math.max(1, leafy))), steps = recipe.steps[detail];
  // A leaf in one piece is dark halfway up, where a leaf of more pieces is already light.
  const foot = recipe.foot + (steps === 1 && !stalk ? 0.14 : 0);
  const mid = column(recipe.leaf), fresh = new T.Color(recipe.fresh), aged = new T.Color(recipe.aged), green = new T.Color(stalk?.tone);
  for (let i = 0; i < count; i++) {
    const age = i / (count - 1), a = turn + i * 2.39996 + (roll() - 0.5) * 0.5, long = some(recipe.length) * mix(0.82, 1, Math.min(1, age * 3)), lift = mix(recipe.young, recipe.old, age) + (roll() - 0.5) * 16;
    const hang = recipe.hang * (0.7 + 0.6 * roll()) * mix(0.55, 1, age), tone = 0.86 + 0.28 * roll(), twist = (roll() - 0.5) * 0.9, high = stalk ? some(stalk.length) * mix(1, 0.72, age) : 0, bow = roll();
    // Far away every so many leaves are left out, evenly from young to old, and the others are wider for it.
    if (i && Math.floor((i * drawn) / count) === Math.floor(((i - 1) * drawn) / count)) continue;
    const wide = recipe.width * Math.min(1.45, (count / drawn) ** 0.7), out = new V(Math.cos(a), 0, Math.sin(a)), right = new V(-Math.sin(a), 0, Math.cos(a));
    const p = out.clone().multiplyScalar(recipe.root * (0.3 + 0.7 * age)); p.y = -0.04;
    if (stalk) {
      const lean = mix(stalk.young, stalk.old, age), pieces = detail === 2 ? 2 : 1, sides = detail === 2 ? 3 : 1, start = p.clone();
      let ring: number[] = [];
      for (let k = 0; k <= pieces; k++) {
        const t = k / pieces, e = (lean - 14 * bow * t) * rad, r = stalk.width * mix(1.25, 0.6, t);
        p.copy(start).addScaledVector(out, Math.cos(e) * high * t).addScaledVector(up, Math.sin(e) * high * t);
        const now: number[] = [];
        for (let j = 0; j <= sides; j++) {
          const b = (j / sides) * (sides > 1 ? 2 : 1) * Math.PI, n = right.clone().multiplyScalar(Math.cos(b)).addScaledVector(out, Math.sin(b));
          now.push(add(p.clone().addScaledVector(n, r * (sides > 1 ? 1 : 1.3)), n.addScaledVector(up, 0.5).normalize(), green, tone * mix(recipe.foot, 0.9, t), mid, 0.3));
        }
        if (k) for (let j = 0; j < sides; j++) { index.push(ring[j], ring[j + 1], now[j + 1]); if (detail) index.push(ring[j], now[j + 1], now[j]); }
        ring = now;
      }
    }
    // The bend is followed in small steps, so that a leaf of few pieces ends where a leaf of many does.
    const angle = (t: number) => Math.max(-80, lift - hang * t ** 1.5) * rad, line = [p.clone()];
    if (stalk) line[0].addScaledVector(out, -Math.cos(angle(0)) * long * stalk.at).addScaledVector(up, -Math.sin(angle(0)) * long * stalk.at);
    for (let k = 0; k < fine; k++) { const e = angle((k + 0.5) / fine); line.push(line[k].clone().addScaledVector(out, (Math.cos(e) * long) / fine).addScaledVector(up, (Math.sin(e) * long) / fine)); }
    const colour = fresh.clone().lerp(aged, age ** 2), fold = (recipe.fold ?? 0) * rad;
    let before = -1;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, at = line[Math.round(t * fine)], e = angle(t), along = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e));
      const flat = right.clone().applyAxisAngle(along, twist * t), face = new V().crossVectors(flat, along).normalize();
      if (face.y < 0) face.negate();
      const light = tone * mix(foot, recipe.tip, stalk ? 0.6 + 0.4 * t : Math.min(1, t * 1.7)), v = mix(0.004, 0.985, t);
      // Lit mostly from above, as the ground around it is.
      const n = (side: number) => face.clone().addScaledVector(flat, side * 0.35).addScaledVector(up, 0.7).normalize();
      const half = wide * mix(recipe.narrow ?? 1, 1, Math.min(1, t * 1.5));
      const edge = (side: number) => add(at.clone().addScaledVector(flat, side * half * Math.cos(fold)).addScaledVector(face, half * Math.sin(fold)), n(side), colour, light, mid + side * column.half, v);
      const l = edge(-1);
      if (recipe.fold && detail) {
        const c = add(at, n(0), colour, light, mid, v), r = edge(1);
        if (k) index.push(before, before + 1, c, before, c, l, before + 1, before + 2, r, before + 1, r, c);
      } else { const r = edge(1); if (k) index.push(...(recipe.outside ? [before, r, before + 1, before, l, r] : [before, before + 1, r, before, r, l])); }
      before = l;
    }
  }
  return done();
}
