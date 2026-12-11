// The Forge's recipe: canonical form, defaults, and what changes its state root (sites/forge/src/voxel/).
import { describe, expect, it } from "vitest";
import { canonical } from "../src/voxel/canonical.js";
import { DEFAULTS, newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";

const stroke = (id: number, extra: Record<string, unknown> = {}) => ({ id, op: "add", radiusMm: 1500, pointsMm: [[0, 2000, 0], [4000, 2000, 0]], ...extra });

describe("canonical JSON (RFC 8785, integers only)", () => {
  it("sorts keys by code unit, at every depth, with no spaces", () => {
    expect(canonical({ b: 1, a: [3, { d: 2, c: 1 }], "é": 0, Z: 0 })).toBe('{"Z":0,"a":[3,{"c":1,"d":2}],"b":1,"é":0}');
  });
  it("writes strings as JSON does, and keeps array order", () => {
    expect(canonical(["\n", "\u2028", "a\"b"])).toBe('["\\n","\u2028","a\\"b"]');
  });
  it("refuses fractions, -0, unsafe integers, undefined and lone surrogates", () => {
    expect(() => canonical({ a: 1.5 })).toThrow(/safe integer/);
    expect(() => canonical(-0)).toThrow(/-0/);
    expect(() => canonical(2 ** 53)).toThrow(/safe integer/);
    expect(() => canonical({ a: undefined })).toThrow(/undefined/);
    expect(() => canonical("\uD800")).toThrow(/surrogate/);
  });
});

describe("the recipe", () => {
  it("writes every default out: a recipe of only its seed is the whole recipe", () => {
    const r = newRecipe(7);
    expect(r).toEqual({ ...DEFAULTS, seed: 7, edits: [] });
    expect(recipeText({ seed: 7 })).toBe(recipeText({ ...DEFAULTS, seed: 7, edits: [] }));
    expect(recipeText({ seed: 7 }).startsWith('{"boundsMm":[-32000,-8000,-32000,32000,24000,32000],"edits":[],"grid":{"cellMm":250,"chunkCells":32,"fieldEncoding":"i16-mm-v1"}')).toBe(true);
  });
  it("names a world by the SHA-256 of its canonical bytes, whatever order its keys came in", async () => {
    const a = { seed: 7, edits: [stroke(1)] };
    const b = { edits: [{ pointsMm: [[0, 2000, 0], [4000, 2000, 0]], radiusMm: 1500, op: "add", id: 1 }], seed: 7 };
    expect(await stateRoot(a)).toBe(await stateRoot(b));
    expect(await stateRoot(a)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("keeps the root for a stroke that changes nothing (radius 0, no points), and for repeated points", async () => {
    const base = await stateRoot({ seed: 7, edits: [stroke(1)] });
    expect(await stateRoot({ seed: 7, edits: [stroke(1), stroke(2, { radiusMm: 0 })] })).toBe(base);
    expect(await stateRoot({ seed: 7, edits: [stroke(1), stroke(2, { pointsMm: [] })] })).toBe(base);
    expect(await stateRoot({ seed: 7, edits: [stroke(1, { pointsMm: [[0, 2000, 0], [0, 2000, 0], [4000, 2000, 0]] })] })).toBe(base);
  });
  it("changes the root for any change that changes the world: a millimetre, the op, the order, the seed", async () => {
    const base = await stateRoot({ seed: 7, edits: [stroke(1), stroke(2, { op: "dig" })] });
    const changed = await Promise.all([
      stateRoot({ seed: 7, edits: [stroke(1, { radiusMm: 1501 }), stroke(2, { op: "dig" })] }),
      stateRoot({ seed: 7, edits: [stroke(1), stroke(2)] }),
      stateRoot({ seed: 7, edits: [stroke(1, { op: "dig" }), stroke(2, { op: "add" })] }),
      stateRoot({ seed: 8, edits: [stroke(1), stroke(2, { op: "dig" })] }),
    ]);
    for (const c of changed) expect(c).not.toBe(base);
    expect(new Set(changed).size).toBe(changed.length);
  });
  it("undo gives the earlier root back", async () => {
    const one = await stateRoot({ seed: 7, edits: [stroke(1)] });
    const two = { seed: 7, edits: [stroke(1), stroke(2, { op: "dig" })] };
    expect(await stateRoot(two)).not.toBe(one);
    expect(await stateRoot({ ...two, edits: two.edits.slice(0, 1) })).toBe(one);
  });
  it("refuses what a recipe may not hold: fractions, unknown keys, points out of bounds, ids out of order", () => {
    expect(() => normalize({ seed: 7, edits: [stroke(1, { radiusMm: 1500.5 })] })).toThrow(/whole number/);
    expect(() => normalize({ seed: 7, colour: 1 })).toThrow(/unknown key/);
    expect(() => normalize({ seed: 7, edits: [stroke(1, { pointsMm: [[40000, 0, 0]] })] })).toThrow(/whole number/);
    expect(() => normalize({ seed: 7, edits: [stroke(2), stroke(1)] })).toThrow(/rise/);
    expect(() => normalize({ seed: -1 })).toThrow(/whole number/);
  });
});
