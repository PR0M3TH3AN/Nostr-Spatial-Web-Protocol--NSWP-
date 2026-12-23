import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { arrive, carry } from "../src/carried-test.js";
import { changedSince, drawFull, drawsSmall, drawSmall, partsBefore, sizeLines, sizeSaves, sizeSent, sizeVerdict, sizeViews, type SizePart } from "../src/size-test.js";
import { sizeReport, type Measured } from "../src/speed-report.js";
import type { Readout } from "../src/test-readout.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
beforeEach(() => vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=stress640")));
afterEach(() => { vi.unstubAllGlobals(); });

const build = "b".repeat(32), visit = { foveationAsked: 100, vrMinutes: 3, runInVisit: 1, tileSmoothing: true };
/** One part. `ms`: the graphics time in each of its views. */
const part = (ms: number, more: Partial<SizePart> = {}, step: object = {}): SizePart => ({
  build, map: "cab96b0b", session: "xr", level: 0, reach: 80, timed: true, visit, overlap: false,
  drawn: { route: "projection", width: 1680, height: 1760, samples: 4, backend: "opengles" },
  steps: sizeViews.map((place) => ({ place, frames: 430, calls: 125, triangles: 230000, gpuMs: ms, MHz: 500, seconds: 9, ...step })), ...more,
});
const lesser = { drawn: { ...part(0).drawn, width: 1260, height: 1320 } };
const run = (a: number, b: number, c: number) => [part(a), part(b, lesser), part(c)];

it("says how much is pixels by the limits set before any run, and the clock counts", () => {
  expect(sizeVerdict(run(20, 15, 20))).toBe("Mostly pixels: 44% fewer of them take 25% less graphics work at the fires.");
  expect(sizeVerdict(run(20, 15.02, 20))).toMatch(/^Partly pixels: /);
  expect(sizeVerdict(run(20, 18, 20))).toMatch(/^Partly pixels: .* 10% less/);
  expect(sizeVerdict(run(20, 18.02, 20))).toMatch(/^Not the pixels: /);
  expect(sizeVerdict(run(20, 21, 20))).toBe("Not the pixels: 44% fewer of them take 5% more graphics work at the fires.");
  // The same time at a slower clock is less work: time alone would hide it.
  expect(sizeSaves([part(20), part(20, lesser, { MHz: 400 }), part(20)], "fires")).toBe(20);
  expect(sizeLines(run(26, 17.2, 26))).toEqual([
    ...["Fires", "Falls", "Return"].map((p) => p + ": 26.0, 17.2 and 26.0 ms at 500, 500 and 500 MHz · 34% less graphics work"),
    "Pictures: 1680 × 1760, 1260 × 1320 and 1680 × 1760",
  ]);
});

it("gives no answer where something else could be it, and meets every limit exactly", () => {
  const says = (...parts: SizePart[]) => sizeVerdict(parts), [a, b, c] = run(20, 15, 20), drawn = (p: SizePart, d: object) => ({ ...p, drawn: { ...p.drawn, ...d } });
  const steps = (p: SizePart, s: object) => ({ ...p, steps: p.steps.map((x) => ({ ...x, ...s })) });
  // The two full pictures may be 5% of their average apart, the triangles 10% of the most.
  expect(says(part(20.5), b, part(19.5))).toMatch(/^Mostly/);
  expect(says(part(20.52), b, part(19.5))).toBe("No answer: at the fires, the two full pictures differ by 5%.");
  expect(says(a, steps(b, { triangles: 207000 }), c)).toMatch(/^Mostly/);
  expect(says(a, steps(b, { triangles: 206999 }), c)).toMatch(/more than the picture's size changed/);
  // Draws are shown, never judged.
  expect(says(a, steps(b, { calls: 400 }), c)).toMatch(/^Mostly/);
  expect(says(a, steps(b, { seconds: 7 }), c)).toMatch(/too few readings/);
  expect(says(a, steps(b, { MHz: null }), c)).toMatch(/graphics time or clock isn't known/);
  expect(says(a, steps(b, { gpuMs: null }), c)).toMatch(/graphics time or clock isn't known/);
  expect(says(a, a, c)).toMatch(/middle picture wasn't three quarters/);
  expect(says(a, drawn(b, { width: 1248 }), c)).toMatch(/^Mostly/);
  expect(says(a, drawn(b, { width: 1247 }), c)).toMatch(/middle picture wasn't/);
  expect(says(drawn(a, { width: 1679 }), b, c)).toMatch(/a full picture wasn't 1680 × 1760/);
  expect(says(a, drawn(b, { samples: 2 }), c)).toMatch(/edge smoothing changed/);
  expect(says(a, drawn(b, { samples: null }), c)).toMatch(/edge smoothing isn't known/);
  expect(says(a, drawn(b, { route: "base" }), c)).toMatch(/way to the screen changed/);
  // Overlapped frames: not known in all three still counts, and is said; known in some only doesn't.
  const over = (p: SizePart, overlap: boolean | null) => ({ ...p, overlap });
  expect(says(over(a, null), over(b, null), over(c, null))).toMatch(/^Mostly.*Overlapped frames not known\.$/);
  expect(says(a, over(b, null), c)).toMatch(/overlapped frames changed/);
  expect(says(a, over(b, true), c)).toMatch(/overlapped frames changed/);
});

it("sends nine steps in the agreed form, or nothing", () => {
  const parts = run(20, 15, 20), sent = sizeSent(parts)!;
  expect(sent.parts).toEqual([[1680, 1760, 4, "projection", false], [1260, 1320, 4, "projection", false], [1680, 1760, 4, "projection", false]]);
  expect(sent.sizeSteps).toEqual([2000, 1500, 2000].flatMap((ms) => Array(3).fill([430, ms, 500, 9, 125, 230000])));
  // A listening browser that gave no reading gave no time either.
  expect(sizeSent([part(20, {}, { seconds: null }), ...parts.slice(1)])!.sizeSteps[0]).toEqual([430, null, 500, 0, 125, 230000]);
  expect(sizeSent(parts.slice(1))).toBeNull();
  expect(sizeSent([part(20, { timed: false }), ...parts.slice(1)])).toBeNull();
  expect(sizeSent(parts.map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s, gpuMs: null })) })))).toBeNull();
  for (const [other, why] of [[{ build: "c".repeat(32) }, "Forge was updated"], [{ level: 1 }, "the detail changed"], [{ reach: 60 }, "the detail changed"], [{ map: "other" }, "the map changed"],
    [{ visit: { ...visit, foveationAsked: 50 } }, "the softer edges of view changed"], [{ visit: { ...visit, tileSmoothing: false } }, "the quick edge smoothing changed"],
    [{ drawn: { ...part(0).drawn, backend: "vulkan" } }, "the way the browser draws changed"]] as const) {
    expect(changedSince(parts, part(20, other))).toBe(why);
    expect(sizeSent([parts[0], parts[1], part(20, other)])).toBeNull();
  }
  expect(changedSince(parts, part(20, { drawn: { ...part(0).drawn, backend: null } }))).toBe("");
});

it("builds the report from its first part, without the fields that aren't its own", () => {
  const readout: Readout = { kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "bbbbbbbb", map: "cab96b0b", session: "xr", eyes: 2, hz: 72, hzSource: "session", level: 0, reach: 80, warmupS: 1, seconds: 10, rows: [] };
  const last: Measured = { drawn: { ...part(0).drawn, width: 1000 }, graphics: "bitbrowser", chips: [], visit: { ...visit, vrMinutes: 9 }, load: { seconds: 30 } as never };
  const ran = { browser: "bitbrowser", device: "quest_3s", day: "2026-12-23" } as never;
  const body = sizeReport(readout, last, run(20, 15, 20), { ran }, build)!;
  expect(body).toMatchObject({ v: 9, test: "size", map: "bellwater640", graphics: "bitbrowser", seconds: 10, warmupS: 10, load: null, width: 1680, height: 1760, samples: 4, route: "projection", vrMinutes: 3 });
  for (const no of ["keep", "rows", "viewAngles", "drawOrders", "overlapFrames"]) expect(body).not.toHaveProperty(no);
  expect(JSON.stringify(body).length).toBeLessThan(3072);
  expect(sizeReport({ ...readout, mapName: "palmbay640" }, last, run(20, 15, 20), { ran }, build)).toBeUndefined();
  expect(sizeReport(readout, last, run(20, 15, 20).slice(1), { ran }, build)).toBeUndefined();
});

it("hands the parts to the next page once, and any other press leaves none behind", () => {
  const kept = new Map<string, string>(), s = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const parts = run(20, 15, 20).slice(0, 2);
  carry("size", s, 1000, parts);
  const came = arrive(s, 2000);
  expect([came?.test, partsBefore(came?.parts)]).toEqual(["size", parts]);
  expect(arrive(s, 2000)).toBeUndefined();
  carry("size", s, 1000, parts);
  carry("speed", s, 1500);
  expect(arrive(s, 2000)).toEqual({ test: "speed" });
  carry("size", s, 1000, parts);
  expect(arrive(s, 1000 + 180_001)).toBeUndefined();
  expect(kept.size).toBe(0);
  s.setItem("forge:quest-test", "size 1000 [broken");
  expect(arrive(s, 1001)).toBeUndefined();
  for (const odd of [undefined, "x", [{}], run(20, 15, 20)]) expect(partsBefore(odd)).toEqual([]);
});

it("puts the full picture back in every ending: at once outside VR, or when VR ends", () => {
  const ends: (() => void)[] = [], xr = { isPresenting: false, setFramebufferScaleFactor: vi.fn(), addEventListener: (_: string, f: () => void) => void ends.push(f) };
  drawSmall(xr);
  expect([drawsSmall(), xr.setFramebufferScaleFactor.mock.calls]).toEqual([true, [[.75]]]);
  drawFull();
  expect([drawsSmall(), xr.setFramebufferScaleFactor.mock.lastCall]).toEqual([false, [1]]);
  drawSmall(xr);
  xr.isPresenting = true;
  drawFull();
  drawFull();
  // Still small to look at, so still no page for another test.
  expect([drawsSmall(), ends.length, xr.setFramebufferScaleFactor.mock.lastCall]).toEqual([true, 1, [.75]]);
  ends[0]();
  expect([drawsSmall(), xr.setFramebufferScaleFactor.mock.lastCall]).toEqual([false, [1]]);
});
