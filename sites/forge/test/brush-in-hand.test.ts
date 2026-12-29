import { describe, expect, it } from "vitest";
import { BrushInHand, channelScale, coarseErosion, drawnPitch, firstAtTable, shownErosion, shownPitch, smallestShown, tablePitch } from "../src/brush-in-hand.js";
import { coarseWriter, erodesCoarsely } from "../src/coarse-writer.js";
import { patterns } from "../src/catalog.js";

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

describe("the smallest brush from above", () => {
  it("is four of the ground's points at this zoom, and has no limit where they are at their finest", () => {
    // A 640 m map whole in a headset and at the desk, half of it, and close by.
    const zooms = [.0017, .0035, .0071, .014, 1];
    expect(zooms.map(smallestShown)).toEqual([8, 4, 2, 0, 0]);
    for (const zoom of zooms.slice(0, 3)) expect(shownPitch(tablePitch(zoom, 32), smallestShown(zoom) * 1000)).toBe(tablePitch(zoom, 32));
    // Under a huge one the picture is coarser, and the smallest doesn't change with the brush in the hand.
    expect(tablePitch(.0035, 64)).toBe(4000);
  });
  it("gives back the small one that was held at the limit, and leaves every other as it is", () => {
    const hand = new BrushInHand(), least = (m: number) => (key: string, v: number) => (key === "height" ? v : Math.max(m, v));
    const small = { add: 1, erode: 14.25, height: 1234 };
    const held = hand.refit(small, least(4));
    expect(held).toEqual({ add: 4, erode: 14.25, height: 1234 });
    expect(hand.refit(held, least(2))).toEqual({ add: 2, erode: 14.25, height: 1234 });
    expect(hand.refit({ add: 2, erode: 14.25, height: 1234 }, least(.5))).toEqual(small);
    // Made larger by hand meanwhile: that is the brush now.
    hand.refit(small, least(4));
    expect(hand.refit({ add: 5, erode: 14.25, height: 1234 }, least(.5)).add).toBe(5);
  });
  it("comes back through a pinch out and in again", () => {
    const hand = new BrushInHand(), least = (key: string, v: number) => (key === "height" ? v : Math.max(4, v));
    const out = hand.zoom(.028, .014, { add: 1, height: 400 }, least);
    expect(out).toEqual({ add: 4, height: 800 });
    expect(hand.zoom(.014, .028, out, free)).toEqual({ add: 1, height: 400 });
  });
});

describe("a stroke as coarse as the picture", () => {
  it("has the spacing of the ground's points, and four of them to its radius", () => {
    expect([250, 500, 1000, 2000, 4000].map((drawn) => shownPitch(drawn, 32000))).toEqual([undefined, 500, 1000, 2000, 4000]);
    expect([1500, 2000, 7500, 15000].map((radius) => shownPitch(4000, radius))).toEqual([undefined, 500, 1000, 2000]);
    // Too wide for the spacing that is drawn: the closest one that it may have.
    expect(shownPitch(500, 160000)).toBe(2000);
    expect(shownPitch(2000, 160000)).toBe(2000);
  });
});

it("cuts channels six points wide, and four under a narrow brush", () => {
  expect([4000, 12000, 15000, 18000, 32000].map((radius) => channelScale(2000, 1000, radius))).toEqual([4000, 4000, 6000, 8000, 8000]);
  // Wider ones stay the person's own choice.
  expect(channelScale(7000, 1000, 4000)).toBe(7000);
});

describe("an Erode that only cuts what is seen", () => {
  it("is as coarse as the picture for channels and beds, and never for scree, water at work or worn color", () => {
    expect(patterns.filter((p) => coarseErosion(p, false))).toEqual(["runoff", "strata", "gullies"]);
    expect(patterns.filter((p) => coarseErosion(p, true))).toEqual([]);
  });
  it("opens each kind alone: Runoff and Strata so far", () => {
    const { open, erosion } = coarseWriter;
    expect(erosion).toEqual(["runoff", "strata"]);
    try {
      coarseWriter.open = true; coarseWriter.erosion = ["strata", "scree"];
      expect(patterns.filter((p) => erodesCoarsely(p, false))).toEqual(["strata"]);
      expect(erodesCoarsely("strata", true)).toBe(false);
      coarseWriter.open = false;
      expect(erodesCoarsely("strata", false)).toBe(false);
    } finally { coarseWriter.open = open; coarseWriter.erosion = erosion; }
  });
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
