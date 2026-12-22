import { expect, it } from "vitest";
import { countMs, large, layers, layersHeld, nextStep, rateOf, read, rest, settleMs, work, type Done, type Step } from "../src/room-steps.js";

/** A browser of numbers: `own` ms for itself, `layer` ms a layer, and whether page work and graphics take turns. */
type Browser = { own: number; layer: number; turns: boolean; jumps?: boolean; hz?: number };
const frame = (s: Step, { own, layer, turns, jumps, hz = 72 }: Browser) => {
  const page = s.work + own, chip = s.layers * layer, needs = turns ? page + chip : Math.max(page, chip), tick = 1000 / hz;
  return jumps ? Math.ceil(needs / tick - 1e-9) * tick : Math.max(tick, needs);
};
function go(b: Browser, bend = (_s: Step, ms: number) => ms) {
  const done: Done[] = [];
  for (let s = nextStep(done, b.hz ?? 72); s; s = nextStep(done, b.hz ?? 72)) {
    const ms = bend(s, frame(s, b));
    done.push({ ...s, ms, fps: 1000 / ms, sum: 0.3 });
    expect(done.length).toBeLessThan(60);
  }
  return { done, r: read(done, b.hz ?? 72, true) };
}

it("goes up and down with page work, up with layers until two miss, and again on half of them", () => {
  const { done, r } = go({ own: 3, layer: 1.5, turns: false });
  expect(done.slice(0, 14).map((d) => d.work)).toEqual([0, 3, 6, 9, 12, 15, 18, 18, 15, 12, 9, 6, 3, 0]);
  // 97% of 72 a second is 14.3 ms a frame. That takes nine layers of 1.5 ms: 8 hold, 10 and 12 don't.
  expect(done.filter((d) => d.part === "B").map((d) => d.layers)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 12]);
  expect(r.layers).toBe(8);
  expect(new Set(done.filter((d) => d.part === "C").map((d) => d.layers))).toEqual(new Set([4]));
  expect(done.length).toBe(38);
  expect(done.length * (settleMs + countMs)).toBeLessThan(120_000);
});

it("tells a browser whose page work and graphics take turns from one where they overlap", () => {
  const over = go({ own: 3, layer: 1.5, turns: false }).r, turns = go({ own: 3, layer: 1.5, turns: true }).r;
  expect([over.a.held, over.c!.held]).toEqual([9, 9]);
  expect([turns.a.held, turns.c!.held]).toEqual([9, 3]);
  expect(large(turns)).toEqual(["Page work: 9 ms", "With half the layers: 3 ms"]);
  // Finer than any step: four layers of 1.5 ms stand in a frame only where they take turns.
  expect([over.fixed, over.fixedOn]).toEqual([expect.closeTo(3), expect.closeTo(3)]);
  expect([turns.fixed, turns.fixedOn]).toEqual([expect.closeTo(3), expect.closeTo(9)]);
  expect(rest(turns)[0]).toBe("The browser's own part: 3.0 ms, with half the layers 9.0 ms");
});

it("gives the browser's own part only where frames grow with the work", () => {
  expect(go({ own: 4.5, layer: 1.5, turns: false }).r.fixed).toBeCloseTo(4.5);
  const jumps = go({ own: 4.5, layer: 1.5, turns: false, jumps: true }).r;
  expect(jumps.fixed).toBeNull();
  expect(jumps.a.held).toBe(9);
  expect(rest(jumps)[0]).toMatch(/not known/);
});

it("says when up and down disagree by more than a step, and not for one", () => {
  const warmer = (from: number) => go({ own: 3, layer: 1.5, turns: false }, (s, ms) => (s.part === "A" && s.way === "down" && s.work >= from ? 20 : ms)).r;
  expect(warmer(9).a).toEqual({ held: 6, up: 9, down: 6, clear: true });
  expect(large(warmer(3))[0]).toBe("Page work: not clear, 9 ms going up and 0 ms going down");
});

it("ends in words when a browser holds everything, or nothing", () => {
  const strong = go({ own: 0, layer: 0.01, turns: false }, () => 1000 / 72);
  expect(strong.r.allLayers && strong.r.layers === layers.at(-1)).toBe(true);
  expect(large(strong.r)[0]).toBe("Page work: 18 ms or more");
  const weak = go({ own: 20, layer: 1, turns: true });
  expect(layersHeld(weak.done, 72)).toBe(0);
  expect(weak.done.length).toBe(16);
  expect(large(weak.r)).toEqual(["Page work: none", "With half the layers: not measured"]);
  expect(rest(weak.r)[1]).toBe("Layers: not even one");
});

it("counts against the rate the headset really has, and says when it isn't 72", () => {
  expect(rateOf(72, 71.9)).toEqual({ rate: 72, said: true });
  expect(rateOf(undefined, 71.4)).toEqual({ rate: 72, said: false });
  // It can't hold its rate: that is a result, not another rate.
  expect(rateOf(undefined, 41)).toEqual({ rate: 72, said: false });
  expect(rateOf(90, 72)).toEqual({ rate: 90, said: true });
  expect(rateOf(undefined, 89.7)).toEqual({ rate: 90, said: false });
  // Pictures come faster than the browser says.
  expect(rateOf(72, 90)).toEqual({ rate: 90, said: false });
  const fast = go({ own: 3, layer: 1.5, turns: false, hz: 90 }).r;
  expect(fast.a.held).toBe(6);
  expect(rest(fast)[3]).toMatch(/90 pictures.*Not 72/);
});

it("says when the processor's own speed changed between steps", () => {
  const { done } = go({ own: 3, layer: 1.5, turns: false });
  const slow = done.map((d, i) => ({ ...d, sum: i > 20 ? 0.36 : 0.3 }));
  expect(rest(read(slow, 72, true))[2]).toBe("Processor check: 0.30 ms, from 0.30 to 0.36");
  expect(rest(read(done, 72, true))[2]).toBe("Processor check: 0.30 ms, steady");
  expect(work.at(-1)).toBe(18);
});
