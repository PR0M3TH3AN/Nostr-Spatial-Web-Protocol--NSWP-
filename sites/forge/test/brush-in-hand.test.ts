import { describe, expect, it } from "vitest";
import { BrushInHand, drawnPitch, firstAtTable, shownErosion } from "../src/brush-in-hand.js";

const free = (_: string, v: number) => v;
const within = (key: string, v: number) => key === "height" ? Math.min(320000, Math.max(10, v)) : Math.min(160, Math.max(.5, v));

describe("a brush that keeps its size in the hand", () => {
  it("covers as much of the table after pinching in, and comes back the same", () => {
    const hand = new BrushInHand(), start = { add: 24, erode: 2.5, height: 9600 };
    let now = hand.zoom(.002, .004, start, within);
    expect(now).toEqual({ add: 12, erode: 1.25, height: 4800 });
    now = hand.zoom(.004, .017, now, within);
    expect(now.add).toBe(2.75);
    now = hand.zoom(.017, .002, now, within);
    expect(now).toEqual(start);
  });
  it("loses nothing in a thousand small pinches, nor where it met the smallest brush", () => {
    const hand = new BrushInHand(), start = { add: 24, height: 9600 };
    let now: Record<string, number> = start, scale = .002;
    const steps = Array.from({ length: 500 }, (_, i) => 1 + (i % 7) / 100);
    for (const f of [...steps, ...steps.map((f) => 1 / f).reverse()]) { now = hand.zoom(scale, scale * f, now, within); scale *= f; }
    expect(now).toEqual(start);
  });
  it("goes on from a size set by hand in between", () => {
    const hand = new BrushInHand();
    const near = hand.zoom(.002, .008, { add: 24, height: 9600 }, within);
    expect(near.add).toBe(6);
    expect(hand.zoom(.008, .002, { ...near, add: 3 }, within)).toEqual({ add: 12, height: 9600 });
  });
  it("has its own size on foot, and the table's again back at the table", () => {
    const hand = new BrushInHand(), start = { add: 1.5, height: 400 };
    const walking = hand.down(.002, { add: 24, height: 9600 }, start);
    expect(walking).toEqual(start);
    expect(hand.up(.004, { add: 1, height: 200 }, { add: 6, height: 1600 }, free)).toEqual({ add: 12, height: 4800 });
    expect(hand.down(.004, { add: 12, height: 4800 }, start)).toEqual({ add: 1, height: 200 });
  });
  it("starts at the table with one that suits it, on every map and at every zoom", () => {
    const usual = { add: 1.5, erode: 2.5, height: 400 };
    expect(firstAtTable(usual, .017, .017, within)).toEqual(usual);
    const first = firstAtTable(usual, .017, .0034, within);
    expect(first).toEqual({ add: 7.5, erode: 12.5, height: 2000 });
    expect(firstAtTable(usual, .017, .068, within)).toEqual({ add: .5, erode: .75, height: 100 });
    // Up from foot with the brush for one's own size: the table's. With a larger one: that stays.
    expect(new BrushInHand().up(.0034, { add: 1.5, height: 400 }, first, within)).toEqual({ add: 7.5, height: 2000 });
    expect(new BrushInHand().up(.0034, { add: 24, height: 400 }, first, within)).toEqual({ add: 24, height: 2000 });
    // And from then on it is the hand's own.
    const hand = new BrushInHand();
    hand.up(.0034, { add: 1.5, height: 400 }, first, within);
    expect(hand.zoom(.0034, .0068, { add: 7.5, height: 2000 }, within)).toEqual({ add: 3.75, height: 1000 });
    expect(hand.down(.0068, { add: 3.75, height: 1000 }, usual)).toEqual({ add: 1.5, height: 400 });
    expect(hand.up(.0034, { add: 1, height: 200 }, first, within)).toEqual({ add: 7.5, height: 2000 });
  });
});

describe("an Erode that only cuts what is seen", () => {
  it("is as fine as ever at one's own size", () => {
    expect(drawnPitch()).toBe(250);
    expect(drawnPitch(8)).toBe(250);
    expect(shownErosion(500, 40, 250, 32000)).toEqual({ scale: 500, noise: 40 });
  });
  it("cuts wider channels without fine grain the coarser the ground is drawn", () => {
    expect([16, 32, 64, 128].map((s) => drawnPitch(s))).toEqual([500, 1000, 2000, 4000]);
    expect([500, 1000, 2000, 4000].map((p) => shownErosion(2000, 40, p, 32000).scale)).toEqual([4000, 8000, 8000, 8000]);
    expect(shownErosion(2000, 40, 500, 2500)).toEqual({ scale: 2000, noise: 0 });
    expect(shownErosion(6000, 0, 500, 32000).scale).toBe(6000);
  });
});
