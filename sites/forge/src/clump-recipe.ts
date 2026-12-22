// Many thin stems from one foot: bamboo. Grown like the other plants from a few numbers and a seed, with the same leaf
// picture and the same material. Lengths are in metres, angles in degrees.
import * as T from "three";
import type { Detail } from "./detail.js";
import { COLUMNS, GROWER, column, leaves, mix, shape, stream, type Vary } from "./plant-recipe.js";

export type ClumpRecipe = {
  version: typeof GROWER;
  /** How light its far picture is, set beside the near plant under the same suns. */
  far: number;
  stems: { count: Vary; height: Vary; width: number; root: number; lean: number; arch: number; young: number; old: number };
  /** The leaves around each stem: from which share of it up, and how far they reach from it. */
  plume: { leaf: (typeof leaves)[number]; from: number; width: number; fresh: number; aged: number };
};
export const clumps = {
  // PROSEA on Bambusa vulgaris: 30 to 90 stems in a clump, leaves 6 to 30 cm long. Lakpura: 15 to 20 m high, joints 20 to 45 cm apart. This is a smaller one with fewer stems.
  bamboo: {
    version: GROWER, far: 0.57,
    stems: { count: [20, 2], height: [9.2, 1.6], width: 0.036, root: 0.42, lean: 13, arch: 74, young: 0x8fb552, old: 0xb9b45c },
    plume: { leaf: "plume", from: 0.28, width: 0.85, fresh: 0xa6cc58, aged: 0x86a648 },
  },
} as const satisfies Record<string, ClumpRecipe>;
export type ClumpName = keyof typeof clumps;

const V = T.Vector3, up = new V(0, 1, 0), rad = Math.PI / 180, fine = 12;
export function growClump({ stems, plume }: ClumpRecipe, seed: number, detail: Detail, leafy = 1) {
  const roll = stream(seed), some = ([m, s]: Vary) => m + s * (roll() * 2 - 1), { put, index, done } = shape();
  const count = Math.max(3, Math.round(some(stems.count) * leafy)), tall = some(stems.height), turn = roll() * 2 * Math.PI, every = [3, 2, 1][detail];
  const sides = [1, 3, 3][detail], rings = [2, 3, 4][detail], young = new T.Color(stems.young), old = new T.Color(stems.old), fresh = new T.Color(plume.fresh), aged = new T.Color(plume.aged);
  const pieces = [2, 3, 5][detail], mid = column(plume.leaf), bend = (y: number) => Math.max(0, y / tall) ** 2 * 0.42;
  for (let i = 0; i < count; i++) {
    // The middle stems stand up, the outer ones lean out and hang over at the top.
    const from = Math.sqrt((i + 0.5) / count), a = turn + i * 2.39996 + (roll() - 0.5) * 0.5, high = tall * (0.72 + 0.34 * roll()), lean = stems.lean * from * (0.5 + roll()), arch = stems.arch * (0.55 + 0.6 * roll()) * mix(0.6, 1, from), age = roll(), tone = 0.86 + 0.26 * roll(), hue = roll(), slide = roll(), turned = (roll() - 0.5) * 1.2;
    const out = new V(Math.cos(a), 0, Math.sin(a)), right = new V(-Math.sin(a), 0, Math.cos(a)), line = [out.clone().multiplyScalar(stems.root * from).setY(-0.1)];
    const angle = (t: number) => (90 - lean - arch * t ** 1.9) * rad, stout = every ** 0.6;
    if (i % every) continue;
    for (let k = 0; k < fine; k++) { const e = angle((k + 0.5) / fine); line.push(line[k].clone().addScaledVector(out, (Math.cos(e) * high) / fine).addScaledVector(up, (Math.sin(e) * high) / fine)); }
    const colour = young.clone().lerp(old, age ** 2), green = fresh.clone().lerp(aged, hue), on = (t: number) => { const k = Math.min(fine - 1, Math.floor(t * fine)); return line[k].clone().lerp(line[k + 1], t * fine - k); };
    let ring: number[] = [];
    for (let k = 0; k <= rings; k++) {
      const t = k / rings, at = on(t), e = angle(t), back = up.clone().multiplyScalar(Math.cos(e)).addScaledVector(out, -Math.sin(e)), now: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const b = (j / sides) * (sides > 1 ? 2 : 1) * Math.PI, n = right.clone().multiplyScalar(Math.cos(b)).addScaledVector(back, Math.sin(b));
        now.push(put(at.clone().addScaledVector(n, stems.width * stout * mix(1, 0.3, t)), n, colour, tone * mix(0.6, 1, Math.min(1, t * 4)), (0.05 + (0.9 * j) / sides) / COLUMNS, (t * high) / 2.6, bend(at.y)));
      }
      if (k) for (let j = 0; j < sides; j++) index.push(ring[j], now[j + 1], ring[j + 1], ring[j], now[j], now[j + 1]);
      ring = now;
    }
    // Two strips of leaves cross on the stem. One folds down like a roof, the other hangs below it.
    for (const roof of detail ? [true, false] : [true]) {
      let before = -1;
      for (let k = 0; k <= pieces; k++) {
        const s = k / pieces, t = mix(plume.from, 1, s), at = on(t), e = angle(t), along = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e));
        const flat = right.clone().applyAxisAngle(along, turned + (roof ? 0 : Math.PI / 2)), face = new V().crossVectors(flat, along).normalize();
        if (face.y < 0) face.negate();
        const wide = plume.width * mix(1, 1.3, 1 - detail / 2) * mix(0.35, 1, Math.min(1, s * 2.2)) * mix(1, 0.5, Math.max(0, s - 0.5) * 2), light = tone * mix(0.62, 1.12, t), v = slide + (t * high) / 2.4;
        const edge = (side: number) => put(at.clone().addScaledVector(flat, side * wide).addScaledVector(up, roof ? -wide * 0.55 * Math.abs(side) : 0), face.clone().addScaledVector(flat, side * 0.6).addScaledVector(out, 0.3).addScaledVector(up, 0.5).normalize(), green, light * (side ? 1.04 : 0.9), mid + side * column.half, v, bend(at.y), 0.3 * Math.abs(side));
        const l = edge(-1);
        if (roof && detail) {
          const c = edge(0), r = edge(1);
          if (k) index.push(before, before + 1, c, before, c, l, before + 1, before + 2, r, before + 1, r, c);
        } else { const r = edge(1); if (k) index.push(before, before + 1, r, before, r, l); }
        before = l;
      }
    }
  }
  return done();
}
