import { expect, it } from "vitest";
import { applyProfile, contact, hillsHeight, laterLift, profileColumn, strokeBox } from "../src/voxel/field.js";
import { pathContact } from "../src/voxel/path-contact.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

let n = 1;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
function stroke(id: number, tall: boolean): Stroke {
  const kind = rnd(0, 5), pitch = tall && kind === 5, radiusMm = pitch ? 20000 : rnd(1500, 14000);
  const turns = rnd(0, 2), x = rnd(-12000, 12000), z = rnd(-12000, 12000);
  // Straight, there and back over itself, a corner, a single point and a point said twice.
  const pointsMm = Array.from({ length: [1, 2, 5, 9, 14][rnd(0, 4)]! }, (_, i) => [x + (turns === 1 ? (i % 4) * 2500 : i * 1300), rnd(-1000, 9000), z + (turns === 2 ? (i >> 1) * 1700 : i * rnd(-900, 900))]) as Stroke["pointsMm"];
  const form = kind === 3 && !pitch ? { form: "crag" as const } : {};
  const profile = { curve: (["round", "ridge", "linear"] as const)[rnd(0, 2)]!, core: rnd(0, 80), height: pitch ? 15000 : rnd(100, 2000), noise: rnd(0, 2) * 35, scale: [2000, 4000, 8000][rnd(0, 2)]!, ...(pitch ? { pitchMm: 1000 } : form) };
  if (pitch) return { id, op: rnd(0, 1) ? "add" : "dig", radiusMm, profile, pointsMm };
  if (kind === 0) return { id, op: "smooth", strength: rnd(1, 3), radiusMm, profile, pointsMm };
  if (kind === 1) return { id, op: "add", radiusMm, profile: { ...profile, curve: "level" }, pointsMm };
  if (kind === 2) return { id, op: "erode", pattern: rnd(0, 1) ? "runoff" : "strata", strength: rnd(1, 3), radiusMm, profile, pointsMm };
  return { id, op: rnd(0, 1) ? "dig" : "add", radiusMm, profile, pointsMm };
}
const allowed = (s: Stroke, r: Partial<Recipe>) => { try { normalize({ ...newRecipe(7), ...r, edits: [s] }); return true; } catch { return false; } };
const TALL = { boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000] } as Partial<Recipe>;

it("is as near to a path as `contact` says, to the last bit", () => {
  n = 31;
  let hits = 0;
  for (let k = 1; k <= 160; k++) {
    const s = stroke(k, false), near = pathContact(s, -9000, -9000, 18000);
    for (let i = 0; i < 60; i++) {
      const p = rnd(0, 5) ? undefined : s.pointsMm[rnd(0, s.pointsMm.length - 1)], x = Math.max(-9000, Math.min(9000, p ? p[0] : rnd(-36, 36) * 250)), z = Math.max(-9000, Math.min(9000, p ? p[2] : rnd(-36, 36) * 250));
      const want = contact(s, x, z), got = near?.(x, z);
      if (want) hits++;
      // Without a form the brush never looks at the side.
      expect(got && { ...got, side: s.profile!.form ? got.side : 0 }, [k, x, z].join()).toEqual(want && { ...want, side: s.profile!.form ? want.side : 0 });
    }
  }
  expect(hits).toBeGreaterThan(2000);
});

/** The height as the search has always found it: every stroke asked at every step. */
function plain(r: Recipe, u: number, v: number) {
  const base = hillsHeight(r, u, v), active = r.edits.filter((s) => s.profile && !s.profile.pitchMm).flatMap((s) => { const b = strokeBox(s); if (u < b[0] || u > b[3] || v < b[2] || v > b[5]) return []; const col = profileColumn(r, s, u, v); return col ? [{ s, col, lift: laterLift(r, s, u, v) }] : []; });
  if (!active.length) return base;
  const sample = (y: number) => active.reduce((f, { s, col, lift }) => applyProfile(s, col, f, y - lift), Math.max(-32767, Math.min(32767, y - base)));
  let lo = r.boundsMm[1], hi = r.boundsMm[4];
  while (hi - lo > 250) { const mid = (hi + lo) / 2; if (sample(mid) < 0) lo = mid; else hi = mid; }
  const a = sample(lo), b = sample(hi);
  return a >= 0 ? lo : b < 0 ? hi : lo + 250 * a / (a - b);
}
it.each([["a map of 32 m height", {}], ["a map with mountains", TALL]])("a surface piece has the same heights to the last bit: %s", (_, more) => {
  n = 77;
  const tall = "boundsMm" in more, edits = Array.from({ length: 90 }, (_, i) => stroke(i + 1, tall)).filter((s) => allowed(s, more));
  expect(edits.length).toBeGreaterThan(70);
  if (tall) expect(edits.some((s) => s.profile!.pitchMm)).toBe(true);
  const r = normalize({ ...newRecipe(7), ...more, edits });
  let moved = 0;
  for (const [x, z, span] of [[-8, -8, 8], [0, 0, 8], [8, -16, 8], [-16, 0, 16], [0, -32, 32]] as const) {
    const h = profileHeight(r, x, z, span);
    for (let i = 0; i < 150; i++) { const u = x * 1000 + rnd(-1, 33) * span * 1000 / 32, v = z * 1000 + rnd(-1, 33) * span * 1000 / 32, y = h(u, v); expect(y, [u, v].join()).toBe(plain(r, u, v)); if (y !== hillsHeight(r, u, v)) moved++; }
  }
  expect(moved).toBeGreaterThan(400);
});
