import { expect, it } from "vitest";
import { besideTarn, brushes, crowd, SculptGuide, StrokeFigures, tarn, told } from "../src/sculpt-guide.js";
import { crowdedReport, sculptReport } from "../src/sculpt-report.js";
import { StrokeClock } from "../src/stroke-clock.js";

/** A hand at the table, 20 ms a frame. */
function table(radiusM = 2.5) {
  const clock = new StrokeClock(), figures = new StrokeFigures(clock), said: string[] = [], guide = new SculptGuide(figures, (t) => said.push(t));
  const w = { clock, figures, guide, said, now: 1000, radiusM, id: 0, over: false, frame, wait, line };
  function frame(drawing = false, ms = 20) {
    w.now += ms;
    clock.frame(w.now);
    w.over = guide.update({ now: w.now, drawing, radiusM: w.radiusM });
  }
  function wait(ms: number) { for (let t = 0; t < ms; t += 20) frame(); }
  /** The ground answers each point 100 ms later, and is finished 300 ms after the hand lets go. */
  function line(ms = 1500, { lands = true, takes = true, slow = 20 } = {}) {
    clock.begin(w.now);
    for (let t = 0; t < ms; t += 20) {
      if (t % 200 === 0) { clock.point(w.now); const b = clock.send(w.now, 1); for (let i = 0; i < 4; i++) frame(true); clock.drew(b, w.now, w.now, []); frame(true, slow); t += 80; }
      else frame(true);
    }
    if (takes) clock.release(++w.id, w.now);
    const let_go = w.now;
    frame();
    while (w.now < let_go + 280) frame();
    if (takes && lands) clock.land(w.id, { started: let_go, prepared: let_go, meshed: let_go }, w.now, []);
    frame();
    frame();
  }
  guide.begin(w.now);
  return w;
}

it("says one step at a time, and the next as soon as it is done", () => {
  const w = table();
  expect([w.said.length, w.guide.line]).toEqual([1, "Step 1 of 2 · Close up · Draw three lines · 0 of 3"]);
  expect(w.said[0]).toMatch(/^The green dome, about a hand wide, is your brush\. Hold the trigger and slowly draw a line/);
  w.line(); w.line();
  expect([w.said.slice(1), w.guide.line]).toEqual([["1 of 3.", "2 of 3."], "Step 1 of 2 · Close up · Draw three lines · 2 of 3"]);
  w.line();
  expect([w.said.at(-1), w.guide.line, w.guide.landed(w.now)]).toEqual(["Good. Now the whole map.", "Opening the whole map…", true]);
  // Until the whole map stands there, a line belongs to neither step.
  w.line();
  expect([w.guide.step, w.guide.made]).toEqual(["between", 0]);
  w.radiusM = 25; w.guide.opened(w.now);
  expect([w.said.at(-1), w.guide.line]).toEqual(["The whole map. The brush is still about a hand wide. Slowly draw three more lines, two hands long.", "Step 2 of 2 · The whole map · Draw three lines · 0 of 3"]);
  w.guide.opened(w.now);
  w.line(); w.line();
  expect([w.over, w.guide.made]).toEqual([false, 2]);
  w.line();
  expect([w.said.at(-1), w.over, w.said.length]).toEqual(["Good. One moment.", true, 8]);
});

it("helps in other words when nothing happens, and names the button", () => {
  const w = table();
  w.wait(12_100);
  expect(w.said.at(-1)).toMatch(/with your index finger/);
  w.wait(20_100);
  expect(w.said.at(-1)).toBe(w.said[0]);
  // An open menu is no wait.
  const n = w.said.length;
  expect(Math.max(...w.said.map((t) => t.length))).toBeLessThan(110);
  for (let i = 0; i < 2000; i++) { w.now += 20; w.guide.rest(w.now); }
  w.frame();
  expect(w.said.length).toBe(n);
});

it("draws with a brush that is about a hand wide on the table, and lines at least 2 cm high", () => {
  // Lantern Tarn, 640 m, stands 588 times smaller as a whole (overview.ts).
  for (const [scale, { radiusM, heightM }] of [[brushes.near.scale, brushes.near], [0.017 * 64 / 640, brushes.whole]] as const) {
    expect(radiusM * 2 * scale).toBeGreaterThan(0.08);
    expect(radiusM * 2 * scale).toBeLessThan(0.12);
    expect(heightM * scale).toBeGreaterThan(0.02);
  }
});

it("counts only a line the ground took, and long enough", () => {
  const w = table();
  w.line(1500, { takes: false });
  expect([w.guide.made, w.figures.strokes.length]).toEqual([0, 0]);
  w.line(900);
  expect([w.guide.made, w.said.at(-1)]).toEqual([0, "That was quick. Take about two seconds for a line."]);
  w.line();
  expect(w.guide.made).toBe(1);
});

it("doesn't wait for ever for the last line's ground", () => {
  const w = table();
  for (let i = 0; i < 3; i++) w.line();
  w.radiusM = 25; w.guide.opened(w.now);
  w.line(); w.line(); w.line(1500, { lands: false });
  w.wait(5000);
  expect([w.guide.step, w.over]).toEqual(["finish", false]);
  w.wait(5100);
  expect(w.over).toBe(true);
});

it("reads the figures of each brush by itself", () => {
  const w = table();
  w.line(1500, { slow: 60 }); w.line(); w.line();
  w.radiusM = 12; w.frame(); w.line(400);
  expect(w.figures.group(false)).toEqual({ strokes: 3, radius: 25, lowestRate: expect.any(Number), longestHeld: 6000, longestAfter: 2000, behindMs: [100, 140], finishMs: [300, 300] });
  // A slow frame in every fifth: fewer than fifty pictures in its worst second.
  expect(w.figures.group(false).lowestRate).toBeGreaterThan(300);
  expect(w.figures.group(false).lowestRate).toBeLessThan(450);
  // No line of a whole second: no rate is made up.
  expect(w.figures.group(true)).toMatchObject({ strokes: 1, radius: 120, lowestRate: null, longestHeld: 2000 });
  expect(told("Narrow brush", w.figures.group(false))).toMatch(/^Narrow brush: 3 lines · ground behind your hand 100 ms, at most 140 · finished after letting go 300 ms · lowest \d\d frames a second · longest frame 60 ms$/);
});

it("puts a brush of just over eight metres where its rounded size belongs, and says nothing of a group without lines", () => {
  const w = table(8.04);
  w.line();
  expect([w.figures.group(false).radius, w.figures.group(true)]).toEqual([80, { strokes: 0, radius: null, lowestRate: null, longestHeld: null, longestAfter: null, behindMs: null, finishMs: null }]);
  expect(told("Wide brush", w.figures.group(true))).toBe("Wide brush: no lines");
  const over = table(8.06);
  over.line();
  expect(over.figures.group(true).radius).toBe(81);
});

it("sends the figures and what they ran in, and nothing of the map", () => {
  const w = table();
  w.line();
  const ran = { browser: "quest-browser", device: "quest_3s" } as never, load = { seconds: 40 } as never;
  const made = sculptReport({ ran, load, session: "xr", hz: 72.4, small: w.figures.group(false), large: w.figures.group(true) }, "c59d5a9d".repeat(4))!;
  expect(Object.keys(made)).toEqual(["v", "project", "synthetic", "nonce", "ran", "load", "session", "build", "hz", "refreshSource", "small", "large", "felt"]);
  // Only BitBrowser on a Quest says how hard the headset worked.
  expect(made).toMatchObject({ v: 7, synthetic: false, load: null, hz: 72, refreshSource: "session", small: { strokes: 1 }, large: { strokes: 0, radius: null } });
  const none = w.figures.group(true);
  expect(sculptReport({ ran, load, session: "xr", hz: null, small: none, large: none }, "c59d5a9d".repeat(4))).toBeUndefined();
});

it("keeps each place's lines apart on the crowded map, and one made with another brush out of them", () => {
  const clock = new StrokeClock(), figures = new StrokeFigures(clock);
  let now = 1000, id = 0;
  const line = (place: string, radiusM: number) => {
    clock.begin(now);
    for (let i = 0; i < 60; i++) figures.read({ now: now += 20, drawing: true, radiusM, place });
    clock.release(++id, now);
    figures.read({ now: now += 20, drawing: false, radiusM, place });
  };
  line("heapSmall", 4.5); line("heapSmall", 25); line("between", 25); line("heapLarge", 25); line("riverLarge", 25); line("riverLarge", 25);
  const groups = [figures.group(false, "heapSmall"), figures.group(true, "heapLarge"), figures.group(true, "riverLarge")] as const;
  expect(groups.map((g) => [g.strokes, g.radius])).toEqual([[1, 45], [1, 250], [2, 250]]);
  const ran = { browser: "quest-browser", device: "quest_3s" } as never, [heapSmall, heapLarge, riverLarge] = groups, about = { ran, load: null, session: "xr" as const, hz: 72 };
  const made = crowdedReport({ ...about, heapSmall, heapLarge, riverLarge }, "c59d5a9d".repeat(4))!;
  // What BitPulse checks for this kind: every field always there.
  expect(Object.keys(made)).toEqual(["v", "project", "synthetic", "nonce", "ran", "load", "session", "build", "hz", "refreshSource", "map", "heapSmall", "heapLarge", "riverLarge", "felt"]);
  expect([made.v, made.map, made.felt]).toEqual([13, "crowded-1", null]);
  const none = figures.group(true, "nowhere");
  expect(crowdedReport({ ...about, heapSmall: none, heapLarge: none, riverLarge: none }, "c59d5a9d".repeat(4))).toBeUndefined();
});

it("says how the crowded map compares, only where both were measured, and keeps every sentence short", () => {
  const g = (behindMs: [number, number] | null, finishMs: [number, number] | null) => ({ strokes: 3, radius: 45, lowestRate: null, longestHeld: null, longestAfter: null, behindMs, finishMs });
  expect(besideTarn(g([40, 90], [200, 300]), g([60, 90], [500, 900]))).toBe("Close up, crowded beside Lantern Tarn: behind your hand 1.5 times, finished after 2.5 times as long. Up to 2 is fine.");
  expect(besideTarn(g([40, 90], null), g([60, 90], [500, 900]))).toBe("Close up, crowded beside Lantern Tarn: behind your hand 1.5 times as long. Up to 2 is fine.");
  expect(besideTarn(g(null, null), g([60, 90], [500, 900]))).toBeUndefined();
  for (const { places } of [tarn, crowd]) for (const p of places) for (const text of [p.ask, p.help, p.next]) expect(text.length, text).toBeLessThan(110);
  // The pieces of the ground change size near these views.
  for (const { at } of crowd.places) for (const [from, to] of [[0.0025, 0.00275], [0.005, 0.0055]]) expect(at!.scale < from! || at!.scale > to!).toBe(true);
});
