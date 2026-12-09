// What is held, in the other hand (docs/backlog/hands-everywhere-and-hand-swap.md): at a desk and on a phone, the
// "Swap hands" press draws it on the left of the view, the right's place seen in a mirror, clear of the same things.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { heldPlaceInView, SWAP_REACH } from "../src/presence.js";
import { resetForm } from "../src/form.js";

const blaster = { size: [0.075, 0.24, 0.306], aim: { at: [0, 0.217, -0.076] }, muzzle: [0, 0.2, -0.16], does: { use: "Fire" } };
const desk = { fov: 70, aspect: 16 / 9, width: 1600, height: 900 };
const r = (ns: readonly number[]) => ns.map((n) => Math.round(n * 1e6) / 1e6 + 0);

beforeEach(() => {
  resetForm();
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: /fine/.test(q) }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetForm();
});

describe("a held thing on the left of the view", () => {
  it("is the right's place seen in a mirror: across the other way, turned in the other way", () => {
    const right = heldPlaceInView(desk, blaster, { covers: [] });
    const left = heldPlaceInView(desk, blaster, { covers: [], side: "left" });
    expect(r(left.base)).toEqual(r([-right.base[0], right.base[1], right.base[2]]));
    expect(r(left.turn)).toEqual(r([right.turn[0], -right.turn[1], -right.turn[2]]));
    expect(left.hold.across).toBeCloseTo(1 - right.hold.across, 9);
    expect(left.depth).toBeCloseTo(right.depth, 9);
    // Left of the middle, where the right's is right of it.
    expect(left.base[0]).toBeLessThan(0);
    expect(right.base[0]).toBeGreaterThan(0);
  });

  it("keeps clear of what covers the left of the view, as the right's keeps clear of what covers the right", () => {
    const box = (x: number) => ({ x, y: 600, w: 420, h: 300 });
    // A cover in the right-hand corner moves the right's place; the same cover mirrored moves the left's the same.
    const right = heldPlaceInView(desk, blaster, { covers: [box(1600 - 420 - 40)] });
    const left = heldPlaceInView(desk, blaster, { covers: [box(40)], side: "left" });
    expect(left.hold.across).toBeCloseTo(1 - right.hold.across, 9);
    expect(left.hold.down).toBeCloseTo(right.hold.down, 9);
    // And a cover on the right only doesn't move the left's.
    const free = heldPlaceInView(desk, blaster, { covers: [], side: "left" });
    const rightOnly = heldPlaceInView(desk, blaster, { covers: [box(1600 - 420 - 40)], side: "left" });
    expect(rightOnly.hold).toEqual(free.hold);
  });
});

describe("the free hand taking it in a headset", () => {
  it("takes it from on it, or a finger's width off", () => {
    expect(SWAP_REACH).toBeGreaterThan(0);
    expect(SWAP_REACH).toBeLessThanOrEqual(0.1);
  });
});
