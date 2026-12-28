import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { guardDressing, onItsSide } from "../src/guard-dressing.js";
import { readModel } from "../src/studio-file.js";

const file = readFileSync(new URL("../rifle-trial/rifle.forge-model.json", import.meta.url), "utf8");

it("lays the trial rifle on its side, whole and on the desk", () => {
  const { model } = readModel(file), laid = onItsSide(model);
  const size = (m: typeof model) => {
    const of = (at: (p: (typeof m.parts)[number]) => number[]) => { const all = m.parts.flatMap(at); return Math.max(...all) - Math.min(...all); };
    return [of((p) => [p.x - p.width / 2, p.x + p.width / 2]), of((p) => [p.y, p.y + p.height]), of((p) => [p.z - p.depth / 2, p.z + p.depth / 2])];
  };
  // Only parts without a turn of their own can be laid down this way.
  expect(model.parts.every((p) => p.yaw === 0)).toBe(true);
  const [wide, high, long] = size(model), now = size(laid);
  expect(Math.abs(now[0]! - high!)).toBeLessThanOrEqual(1);
  expect(Math.abs(now[1]! - wide!)).toBeLessThanOrEqual(1);
  expect(now[2]).toBe(long);
  expect(Math.min(...laid.parts.map((p) => p.y))).toBe(0);
  const show = guardDressing(file), once = show([]);
  expect(once).toHaveLength(1);
  expect(show(once)).toBe(once);
});
