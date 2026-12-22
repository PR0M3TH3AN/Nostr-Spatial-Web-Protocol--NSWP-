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

it("says which of the two kinds a browser is, in words", () => {
  const over = go({ own: 3, layer: 1.5, turns: false }).r, turns = go({ own: 3, layer: 1.5, turns: true }).r;
  expect(large(over)).toEqual(["Own part: 3.0 ms, with layers 3.0", "Page work held: 9 ms, with layers 9"]);
  expect(rest(over)[0]).toBe("Page work and graphics overlap (share 0.00)");
  // Seven layers of 1.5 ms held, four used: 6 ms more, where 4/7 of the 10.9 ms it had free is 6.2.
  expect([turns.layers, turns.layersOn]).toEqual([7, 4]);
  expect(large(turns)).toEqual(["Own part: 3.0 ms, with layers 9.0", "Page work held: 9 ms, with layers 3"]);
  expect(rest(turns).slice(0, 2)).toEqual(["Page work and graphics take turns (share 0.96)", "Layers: 7 held, 4 used with page work"]);
});

it("never takes one kind for the other, uneven frames or not, where the steps alone often can't tell", () => {
  let n = 7, oneStep = 0;
  const some = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const turns = i % 2 === 0, b = { own: 1 + some() * 6, layer: 0.3 + some() * 2, turns };
    const { r } = go(b, (_s, ms) => Math.max(1000 / 72, ms + (some() - 0.5) * 0.6));
    expect([turns ? "turns" : "overlap", "unclear"]).toContain(r.kind.kind);
    if (turns && r.kind.kind === "turns" && work.indexOf(r.a.held as 0) - (r.c!.held === null ? -1 : work.indexOf(r.c!.held as 0)) < 2) oneStep++;
  }
  expect(oneStep).toBeGreaterThan(50);
});

it("doesn't lose the own part to one uneven step", () => {
  const { r } = go({ own: 3, layer: 1.5, turns: false }, (s, ms) => (s.work === 15 ? ms - 1.8 : ms));
  expect(r.own.ms).toBeCloseTo(2.4);
});

it("goes by the steps where frames jump to two refreshes, and a single step down is not clear", () => {
  const over = go({ own: 4.5, layer: 1.5, turns: false, jumps: true }).r, turns = go({ own: 1, layer: 1.5, turns: true, jumps: true }).r;
  expect([over.own.ms, over.ownOn!.ms, over.kind]).toEqual([null, null, { kind: "overlap", share: null }]);
  expect(large(over)).toEqual(["Page work held: 9 ms, with layers 9", "Own part: not known"]);
  expect([turns.a.held, turns.c!.held, turns.kind.kind]).toEqual([12, 6, "turns"]);
  const one = go({ own: 3, layer: 1.5, turns: false, jumps: true }, (s, ms) => (s.part === "C" && s.work >= 9 ? 27.8 : ms)).r;
  expect([one.a.held, one.c!.held, rest(one)[0]]).toEqual([9, 6, "Not clear whether page work and graphics overlap. Run it again."]);
});

it("reads nothing from layers that are too light, or from a browser with no time left, and says which", () => {
  const light = go({ own: 3, layer: 0.05, turns: true }).r;
  expect([light.allLayers, light.kind]).toEqual([true, { kind: "light", share: null }]);
  expect(rest(light)[0]).toBe("The layers were too light to tell whether page work and graphics overlap.");
  // And nothing from a browser that needs nearly the whole frame itself. How much stands in the first large line.
  const full = go({ own: 12.8, layer: 0.5, turns: true }).r;
  expect([full.kind, rest(full)[0]]).toEqual([{ kind: "full", share: null }, "This browser had too little time left to tell whether page work and graphics overlap."]);
  expect(large(full)[0]).toMatch(/^Own part: 12\.8 ms/);
});

it("says when up and down disagree by more than a step, and not for one", () => {
  const warmer = (from: number) => go({ own: 3, layer: 1.5, turns: false }, (s, ms) => (s.part === "A" && s.way === "down" && s.work >= from ? 20 : ms)).r;
  expect(warmer(9).a).toEqual({ held: 6, up: 9, down: 6, clear: true });
  expect(large(warmer(3)).join()).toContain("Page work held: not clear (9 going up, 0 going down), with layers 9");
});

it("ends in words when a browser holds everything, or nothing", () => {
  const strong = go({ own: 0, layer: 0.01, turns: false }, () => 1000 / 72);
  expect(strong.r.allLayers && strong.r.layers === layers.at(-1)).toBe(true);
  expect(large(strong.r)[0]).toBe("Page work held: 18 ms or more, with layers 18 or more");
  const weak = go({ own: 20, layer: 1, turns: true });
  expect(layersHeld(weak.done, 72)).toBe(0);
  expect(weak.done.length).toBe(16);
  expect(large(weak.r)).toEqual(["Page work held: none, with layers not measured", "Own part: 20.0 ms, with layers not measured"]);
  expect(rest(weak.r).slice(0, 2)).toEqual(["Not clear whether page work and graphics overlap. Run it again.", "Layers: not even one held"]);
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

it("reads nothing when the processor ran at another speed in part C, and lets the other steps differ", () => {
  const { done } = go({ own: 3, layer: 1.5, turns: false }), slower = (part: string, sum: number) => read(done.map((d) => (d.part === part ? { ...d, sum } : d)), 72, true);
  expect(rest(slower("C", 0.38)).filter((_, i) => i === 0 || i === 2)).toEqual([
    "Not clear whether page work and graphics overlap. Run it again.", "Processor check: 0.30 ms, with layers 0.38. Too far apart: its speed changed",
  ]);
  expect(rest(slower("C", 0.35))[2]).toBe("Processor check: 0.30 ms, with layers 0.35");
  expect(slower("B", 0.6).kind.kind).toBe("overlap");
});
