import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { guardDressing, onItsSide } from "../src/guard-dressing.js";
import { readModel } from "../src/studio-file.js";

const file = readFileSync(new URL("../rifle-trial/rifle.forge-model.json", import.meta.url), "utf8");

it("lays the trial rifle on its side, whole and on the desk", () => {
  const { model } = readModel(file), laid = onItsSide(model);
  const size = (m: typeof model) => {
    const of = (at: (p: (typeof m.parts)[number]) => number[]) => { const all = m.parts.flatMap(at); return Math.max(...all) - Math.min(...all); };
    return [of((p) => [p.x - p.width / 2, p.x + p.width / 2]), of((p) => [p.y - p.height / 2, p.y + p.height / 2]), of((p) => [p.z - p.depth / 2, p.z + p.depth / 2])];
  };
  // Only parts without a turn of their own can be laid down this way.
  expect(model.parts.every((p) => p.yaw === 0)).toBe(true);
  const [wide, high, long] = size(model), now = size(laid);
  expect(Math.abs(now[0]! - high!)).toBeLessThanOrEqual(1);
  expect(Math.abs(now[1]! - wide!)).toBeLessThanOrEqual(1);
  expect(now[2]).toBe(long);
  expect(Math.min(...laid.parts.map((p) => p.y - p.height / 2))).toBe(0);
  // Every part keeps its place among the others. The middle is what a part's place says: taken for its edge, all of them
  // slid by half their own size and lay with their upper sides in one plane, which flickered.
  const middle = (p: (typeof laid.parts)[number], q: typeof p) => [p.x - q.x, p.y - q.y, p.z - q.z];
  model.parts.forEach((p, i) => {
    const [x, y, z] = middle(p, model.parts[0]!), now = middle(laid.parts[i]!, laid.parts[0]!);
    expect(now, p.name).toEqual([0 - y! || 0, x, z]);
  });
  const show = guardDressing(file), once = show([]);
  expect(once).toHaveLength(1);
  expect(show(once)).toBe(once);
});

it("takes our own large model in the build people get, and nobody else's", async () => {
  vi.resetModules(); vi.stubGlobal("__roomFittings", false); vi.stubGlobal("__forgeLibrary", true);
  try {
    const files = await import("../src/studio-file.js"), { guardDressing } = await import("../src/guard-dressing.js");
    expect(guardDressing(file)([])).toHaveLength(1);
    expect(() => files.readModel(file)).toThrow(/too large/);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});
