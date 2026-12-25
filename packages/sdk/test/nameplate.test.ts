import { describe, expect, it } from "vitest";
import { plateLines } from "../src/nameplate.js";

const wide = (s: string) => [...s].length;

describe("the words on a Home's wall", () => {
  it("take as many lines as they need, and no more than they may", () => {
    expect(plateLines("Ada", 1, 10, wide)).toEqual(["Ada"]);
    expect(plateLines("small places at night", 2, 12, wide)).toEqual(["small places", "at night"]);
    expect(plateLines("small places to walk through at night", 2, 12, wide)).toEqual(["small places", "to walk thr…"]);
    expect(plateLines("", 2, 12, wide)).toEqual([]);
  });

  it("cut a word that fits no line, by whole letters", () => {
    const [line] = plateLines("🌲".repeat(20), 1, 6, wide);
    expect(line).toBe(`${"🌲".repeat(5)}…`);
    for (const l of plateLines("a-very-long-name-without-a-break and more", 2, 9, wide)) expect(wide(l)).toBeLessThanOrEqual(9);
  });
});
