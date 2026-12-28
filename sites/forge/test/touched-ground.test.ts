// Only under the strokes that came or went can the ground have changed: the plants beside them keep the heights they have.
import { expect, it } from "vitest";
import { crowded } from "../src/crowded.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { landforms } from "../src/voxel/forms.js";
import { fieldReader } from "../src/voxel/field.js";
import { touchedGround } from "../src/voxel/touched.js";

let n = 5;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
const profile = { curve: "round" as const, core: 30, height: 1500, noise: 40, scale: 3000 };
const line = (id: number, more: object, radiusMm = rnd(2000, 11000)): Stroke => {
  let x = rnd(-20000, 20000), z = rnd(-20000, 20000);
  return { id, op: "add", profile, radiusMm, pointsMm: Array.from({ length: rnd(1, 9) }, () => { x = Math.max(-31000, Math.min(31000, x + rnd(-4000, 4000))); z = Math.max(-31000, Math.min(31000, z + rnd(-4000, 4000))); return [x, 5000, z]; }), ...more } as Stroke;
};
const brushes: [string, object][] = [
  ["Raise", {}], ["Lower", { op: "dig" }], ["Smooth", { op: "smooth", strength: 3 }], ["Level", { profile: { ...profile, curve: "level" } }], ["a ridge", { profile: { ...profile, curve: "ridge", noise: 100 } }],
  ...["gullies", "strata", "runoff"].map((pattern): [string, object] => [pattern, { op: "erode", pattern, strength: 3 }]),
  ...landforms.map((form): [string, object] => [form, { profile: { ...profile, form } }]),
  ["a tunnel", { op: "dig", profile: undefined, radiusMm: 3000 }], ["a ball of ground", { profile: undefined, radiusMm: 4000 }],
];
const TALL = { boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000] } as Partial<Recipe>;
const mountain = { id: 3, op: "add", radiusMm: 30000, pointsMm: [[0, 5000, 0], [9000, 5000, 4000]], profile: { ...profile, height: 20000, scale: 8000, pitchMm: 1000 } } as Stroke;

it.each(brushes)("%s changes no height beside itself, coming and going, on a low map and among mountains", (_, brush) => {
  n = 5 + brushes.findIndex(([, b]) => b === brush);
  let under = 0, moved = 0, beside = 0;
  for (const more of [{}, TALL]) for (let k = 0; k < 3; k++) {
    const older = Array.from({ length: 14 }, (_, i) => i === 3 && "boundsMm" in more ? { ...mountain, id: i + 1 } : line(i + 1, brushes[rnd(0, 4)]![1])), s = line(15, brush, "radiusMm" in brush ? brush.radiusMm as number : undefined);
    // The brush under test comes in the middle too: later ones lie over it.
    const without = normalize({ ...newRecipe(7), ...more, edits: older }), given = normalize({ ...newRecipe(7), ...more, edits: k === 1 ? [...older.slice(0, 7), s, ...older.slice(7)].map((e, i) => ({ ...e, id: i + 1 })) : [...older, s] });
    const at = k === 1 ? 7 : 14, before = { ...without, edits: given.edits.filter((_, i) => i !== at) }, after = { ...before, edits: given.edits };
    const there = touchedGround(before, after)!, back = touchedGround(after, before)!, was = fieldReader(before), is = fieldReader(after);
    for (let i = 0; i < 1200; i++) {
      const p = s.pointsMm[rnd(0, s.pointsMm.length - 1)]!, x = p[0] + rnd(-20000, 20000), z = p[2] + rnd(-20000, 20000), same = Object.is(was.top(x, z), is.top(x, z));
      expect(back(x, z)).toBe(there(x, z));
      if (there(x, z)) under++; else { beside++; expect(same, [k, x, z].join()).toBe(true); }
      if (!same) moved++;
    }
  }
  expect(Math.min(under, beside)).toBeGreaterThan(300);
  expect(moved).toBeGreaterThan(50);
});

it("can't tell when anything but a few strokes changed", () => {
  const r = crowded(), s = line(r.edits.at(-1)!.id + 1, {}), after = { ...r, edits: [...r.edits, s] };
  expect(touchedGround(r, after)).toBeTypeOf("function");
  expect(touchedGround(r, { ...after, studio: { ...r.studio! } })).toBeUndefined();
  expect(touchedGround(r, { ...after, boundsMm: r.boundsMm.map((v) => v * 2) as unknown as Recipe["boundsMm"] })).toBeUndefined();
  expect(touchedGround(r, { ...r, edits: r.edits.map((e) => ({ ...e })) })).toBeUndefined();
  expect(touchedGround(r, { ...r, edits: [r.edits[1]!, r.edits[0]!, ...r.edits.slice(2)] })).toBeUndefined();
});
