import { expect, it, vi } from "vitest";
import {
  GpuSampler,
  TestClock,
  holdDetail,
  identityLine,
  pacedLine,
  perfLog,
  quantile,
  readoutRow,
  refreshCounts,
  sceneLine,
  sessionOf,
  short,
  timingLine,
  ask72,
  verdictLine,
  viewLine,
  worstLine,
  type Readout,
} from "../src/test-readout.js";
import { FrameBudget } from "../src/frame-budget.js";
import { StreamPressure, terrainBudgetBytes } from "../src/stream-pressure.js";

const fill = (n: number, v: number) => Array.from({ length: n }, () => v);

it("reads frames as BitPulse's rule does: nearest rank, slow over 1500/72 ms, ms to 2 places", () => {
  const gaps = [...fill(97, 13.888), 21, 30, 50.123];
  const work = [...fill(99, 6.25), NaN];
  const row = readoutRow("map", gaps, fill(100, 120), fill(100, 90000), work, 9.4567);
  expect(row).toEqual({
    name: "map",
    frames: 100,
    fps: +((1000 * 100) / gaps.reduce((a, b) => a + b)).toFixed(1),
    p50Ms: 13.89,
    p95Ms: 13.89,
    peakMs: 50.12,
    workMs: 6.25,
    workP95Ms: 6.25,
    gpuMs: 9.46,
    calls: 120,
    triangles: 90000,
    slowFrames: 3,
  });
  expect(readoutRow("v", [10, 10, 10], [1, 1, 1], [1, 1, 1], [NaN, NaN, NaN], null)).toMatchObject({ workMs: null, gpuMs: null });
  expect(() => readoutRow("v", [10, 10], [1, 1], [1, 1], [1, 1], null)).toThrow("Incomplete view");
  expect(() => readoutRow("v", [10, 10, 10], [1, 0, 1], [1, 1, 1], [1, 1, 1], null)).toThrow("Incomplete view");
  expect(quantile([], 0.5)).toBeNull();
  expect(quantile([3, 1, 2, 4], 0.95)).toBe(4);
});

it("writes the two map lines and the Bellwater rows with every number a screenshot needs", () => {
  const row = readoutRow("map", fill(10, 13.5), fill(10, 812), fill(10, 451230), fill(10, 6.1), 9.25);
  expect(timingLine(row)).toBe("74.1 FPS · p95 13.5 ms · peak 13.5 ms · work 6.1 ms · gpu 9.25 ms");
  expect(timingLine({ ...row, workMs: null, gpuMs: null })).toBe("74.1 FPS · p95 13.5 ms · peak 13.5 ms · gpu not reported");
  const r: Readout = {
    kind: "forge-readout", version: 1, test: "map", mapName: "lantern-tarn", build: short("ABCDEF0123456789"),
    map: short("1234abcd99"), session: "xr", eyes: 2, hz: 72, hzSource: "session", level: 1, reach: 64,
    warmupS: 3, seconds: 30, rows: [row],
  };
  expect(sceneLine(r)).toBe("812 draws · 451230 triangles · 2 eyes · 72 Hz · level 1 held · build abcdef01 · map 1234abcd · xr");
  expect(identityLine({ ...r, eyes: 1, hz: null, build: null, map: null, session: "desktop-flat" })).toBe(
    "1 view · refresh rate isn't known · level 1 held · build ? · map ? · desktop-flat",
  );
  expect(identityLine({ ...r, hzSource: "measured" })).toMatch(/^2 eyes · about 72 Hz, from the frame times · /);
  expect(identityLine({ ...r, hzSource: "declared" })).toMatch(/^2 eyes · 72 Hz asked for by BitBrowser, not confirmed · /);
  // What the water showed counts for its time, so the result names it.
  expect(identityLine({ ...r, water: "sky" })).toMatch(/ · xr · reflections in water: sky only$/);
  expect(identityLine({ ...r, water: "shore" })).toMatch(/ · xr · reflections in water: trees and shore$/);
  const told = (mirrored: number | undefined, water: "shore" | "sky" = "shore") => identityLine({ ...r, water, mirrored }).split("water: ")[1];
  expect([0, 0.001, 0.336, 0.99, 1, undefined].map((v) => told(v))).toEqual([
    "trees and shore, none in view", "trees and shore, in 1 % of the pictures", "trees and shore, in 34 % of the pictures",
    "trees and shore, in 99 % of the pictures", "trees and shore, in every picture", "trees and shore",
  ]);
  expect(told(0, "sky")).toBe("sky only");
  const views = [
    { ...row, name: "fires", fps: 72, p95Ms: 14.1, peakMs: 20 },
    { ...row, name: "forest", fps: 60.2, p95Ms: 22.75, peakMs: 41.5 },
    { ...row, name: "tower", fps: 70, p95Ms: 22.75, peakMs: 30, workMs: null },
  ];
  expect(viewLine(views[0])).toBe("fires 72 FPS · p95 14.1 · peak 20 · work 6.1 · gpu 9.25 ms");
  expect(viewLine(views[2])).toBe("tower 70 FPS · p95 22.75 · peak 30 · gpu 9.25 ms");
  expect(viewLine({ ...views[0], refreshes: [12, 190, 8, 0] })).toMatch(/ · gpu 9\.25 ms · held 1, 2, 3, 4\+ refreshes: 12, 190, 8, 0$/);
  expect(viewLine({ ...views[0], gpuMs: null })).toBe("fires 72 FPS · p95 14.1 · peak 20 · work 6.1 · gpu ? ms");
  expect(worstLine(views)).toBe("worst view: forest 60.2 FPS · p95 22.75 ms · peak 41.5 ms · work 6.1 ms · gpu 9.25 ms");
  expect(short("xyz")).toBeNull();
  expect([sessionOf(false), sessionOf(true, false), sessionOf(true, true)]).toEqual(["desktop-flat", "xr", "xr-emulated"]);
});

it("answers first: smooth or not, and whether graphics, the app or neither holds it back", () => {
  const base = readoutRow("map", fill(10, 13.8), fill(10, 1), fill(10, 1), fill(10, 6), 9);
  const say = (...rows: object[]) => verdictLine({ session: "xr", hz: 72, rows: rows.map((r) => ({ ...base, ...r })) });
  expect(say({ fps: 72 })).toBe("Smooth: yes. 72 FPS.");
  expect(say({ fps: 48, gpuMs: 19, workMs: 6 })).toBe("Smooth: no. 48 FPS. Graphics takes 19 ms a frame, and 72 FPS allows 13.9.");
  expect(say({ fps: 66, workMs: 14.2 })).toBe("Smooth: nearly. 66 FPS. Forge's own work takes 14.2 ms a frame, and 72 FPS allows 13.9.");
  expect(say({ fps: 50 })).toBe("Smooth: no. 50 FPS. Neither graphics (9 ms) nor Forge's own work (6 ms) fills the frame, so it is something this test does not time.");
  expect(say({ fps: 50, gpuMs: null })).toBe("Smooth: no. 50 FPS. Forge's own work is 6 ms, so it's probably graphics (graphics time not recorded).");
  expect(say({ name: "fires", fps: 72 }, { name: "forest", fps: 60, gpuMs: 16 })).toBe(
    "Smooth: no. 60 FPS at the slowest view, forest. Graphics takes 16 ms a frame, and 72 FPS allows 13.9.");
  expect(say({ fps: 50, gpuMs: null, workMs: null })).toBe("Smooth: no. 50 FPS. What holds it back was not recorded.");
  expect(verdictLine({ session: "desktop-flat", hz: null, rows: [base] })).toBe("");
  // Held at one rate: the dearest of them is named, and the slowest still decides.
  expect(say({ name: "fires", fps: 36, gpuMs: 15 }, { name: "falls", fps: 36.1, gpuMs: 17 }, { name: "tower", fps: 40, gpuMs: 20 })).toBe(
    "Smooth: no. 36 FPS at the slowest view, falls. Graphics takes 17 ms a frame, and 72 FPS allows 13.9.");
  expect(say({ name: "fires", fps: 70.6 }, { name: "falls", fps: 71.2, workMs: 12 })).toMatch(/^Smooth: nearly\. 70\.6 FPS at the slowest view, falls\./);
});

it("gives a made-up headset its costs, never a yes or no about 72", () => {
  const base = readoutRow("map", fill(10, 33.3), fill(10, 1), fill(10, 1), fill(10, 6), 9);
  const say = (...rows: object[]) => verdictLine({ session: "xr-emulated", hz: 90, rows: rows.map((r) => ({ ...base, ...r })) });
  expect(say({ name: "tower", workMs: 11.7 }, { name: "falls", gpuMs: 13.9 })).toBe(
    "Not a real headset, so no answer about 72. The most a frame costs is 11.7 ms of Forge's own work in tower and 13.9 ms of graphics in falls.");
  expect(say({ gpuMs: null })).toBe("Not a real headset, so no answer about 72. The most a frame costs is 6 ms of Forge's own work.");
  expect(say({ gpuMs: null, workMs: null })).toBe("Not a real headset, so no answer about 72.");
});

it("marks a made-up headset's test on the console for our trials, and never a real one's", () => {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const readout = { kind: "forge-readout", rows: [] } as unknown as Readout;
  const log = perfLog("xr-emulated");
  log.start("fires");
  log.end("fires");
  log.result(readout);
  const said = info.mock.calls.map((c) => String(c[0]));
  const run = said[0].split(" ")[2];
  expect(run).toMatch(/^[0-9a-f]{8}$/);
  expect(said).toEqual(["FORGE-PERF start " + run + " fires", "FORGE-PERF end " + run + " fires", "FORGE-PERF result " + run + " " + JSON.stringify(readout)]);
  info.mockClear();
  for (const real of ["xr", "desktop-flat"] as const) perfLog(real).result(readout);
  expect(info).not.toHaveBeenCalled();
  info.mockRestore();
});

it("runs a test at full detail and full reach, and gives back what was there", () => {
  const budget = new FrameBudget(),
    pressure = new StreamPressure();
  let now = 100;
  const feed = (n: number, gap: number) => {
    for (let i = 0; i < n; i++) budget.frame((now += gap));
  };
  feed(1, 14);
  feed(40, 28);
  expect(budget.level).toBe(1);
  pressure.sample({ bytes: terrainBudgetBytes * 1.1 });
  expect(pressure.reach).toBe(64000);
  const effects = budget.pressure;
  expect(effects).toBeGreaterThan(0);
  const widened = vi.fn();
  const hold = holdDetail(budget, pressure, widened);
  expect([hold.level, hold.reach, budget.level, budget.pressure, pressure.reach, budget.holding]).toEqual([0, 80, 0, 0, 80000, true]);
  expect(widened).toHaveBeenCalledTimes(1);
  // Slow frames, a reset on leaving play and memory pressure all leave the full detail alone.
  feed(200, 40);
  budget.reset();
  pressure.sample({ bytes: terrainBudgetBytes * 1.3 });
  for (let i = 0; i < 6; i++) pressure.sample({ bytes: 0 }, { fps: 30, hz: 72 });
  expect([budget.level, budget.pressure, pressure.reach]).toEqual([0, 0, 80000]);
  hold.release();
  hold.release();
  expect([budget.holding, budget.level, budget.pressure, pressure.reach]).toEqual([false, 1, effects, 64000]);
  // Already at full reach: nothing more to read.
  holdDetail(new FrameBudget(), new StreamPressure(), widened).release();
  expect(widened).toHaveBeenCalledTimes(1);
  feed(1, 14);
  feed(40, 40);
  expect(budget.level).toBe(2);
  budget.reset();
  expect(budget.level).toBe(0);
  pressure.sample({ bytes: terrainBudgetBytes * 1.3 });
  expect(pressure.reach).toBe(48000);
  expect(holdDetail(new FrameBudget()).reach).toBeNull();
});

it("times the app's work from the frame's start once per frame", () => {
  const clock = new TestClock();
  expect(clock.work(10)).toBeNaN();
  clock.frameStart(100);
  expect(clock.started(106.5)).toBe(100);
  expect(clock.work(106.5)).toBe(6.5);
  expect(clock.work(120)).toBeNaN();
  expect(clock.started(120)).toBe(120);
});

it("counts how many refreshes each frame was held for, and says nothing without the headset's rate", () => {
  const one = 1000 / 72;
  expect(refreshCounts([one, one * 1.4, one * 1.6, one * 2, one * 3, one * 4, one * 9, 2], 72)).toEqual([3, 2, 1, 2]);
  expect(refreshCounts([one, one], null)).toBeUndefined();
  const row = (name: string, gap: number) => {
    const gaps = [gap, gap, gap], same = [1, 1, 1];
    return { ...readoutRow(name, gaps, same, same, same, null), refreshes: refreshCounts(gaps, 72) };
  };
  expect(pacedLine([row("fires", one * 2), row("forest", one)])).toBe("in fires: frames held for 1 refresh: 0, 2: 3, 3: 0, 4 or more: 0");
  expect(pacedLine([{ ...row("fires", one), refreshes: undefined }])).toBe("");
});

it("samples GPU time with four timer queries a second at most and never waits on one", () => {
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  let ready = false,
    current: object | null = null,
    created = 0,
    deleted = 0;
  const gl = {
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    CURRENT_QUERY: 5,
    createQuery: () => ({ id: ++created }),
    getExtension: () => ext,
    isContextLost: () => false,
    getParameter: () => false,
    getQuery: () => current,
    beginQuery: (_t: number, q: object) => (current = q),
    endQuery: () => (current = null),
    getQueryParameter: (_q: object, p: number) => (p === 3 ? ready : 8_500_000),
    deleteQuery: () => deleted++,
  } as unknown as WebGL2RenderingContext;
  const gpu = new GpuSampler();
  for (let t = 0; t < 250; t += 14) {
    gpu.begin(gl, t);
    gpu.end();
  }
  expect(created).toBe(1);
  gpu.begin(gl, 250);
  gpu.end();
  expect(created).toBe(1);
  ready = true;
  gpu.begin(gl, 500);
  gpu.end();
  expect([created, deleted]).toEqual([2, 1]);
  expect(gpu.take()).toBe(8.5);
  expect(gpu.take()).toBeNull();
  gpu.begin(gl, 600);
  expect(created).toBe(2);
  gpu.stop();
  expect(deleted).toBe(2);
  expect(current).toBeNull();
  const none = new GpuSampler();
  none.begin({ ...gl, getExtension: () => null } as unknown as WebGL2RenderingContext, 0);
  expect(none.take()).toBeNull();
});

it("names a rate the headset ran at instead of 72, and says no only where a frame costs more than 72 allows", () => {
  const say = (hz: number | null, row: object) => verdictLine({ session: "xr", hz, rows: [{ ...readoutRow("map", fill(10, 22.2), fill(10, 1), fill(10, 1), fill(10, 6), null), ...row }] });
  expect(say(90, { fps: 45, workMs: 6, gpuMs: null })).toBe(
    "The headset ran at 90 Hz, not 72, so no answer about 72. 45 FPS. Forge's own work is 6 ms, so it's probably graphics (graphics time not recorded).");
  expect(say(90, { fps: 45, gpuMs: 19 })).toBe(
    "Smooth: no. 45 FPS. Graphics takes 19 ms a frame, and 72 FPS allows 13.9. The headset ran at 90 Hz, not 72.");
  expect(say(90, { fps: 88 })).toBe("Smooth: yes. 88 FPS. The headset ran at 90 Hz, not 72.");
  expect(say(72, { fps: 45, gpuMs: null })).toMatch(/^Smooth: no\. 45 FPS\./);
  expect(say(null, { fps: 45, gpuMs: null })).toMatch(/^Smooth: no\. 45 FPS\./);
});

it("asks for 72 Hz only where the headset offers it, and hands back the way to the old rate", async () => {
  const headset = (frameRate: number | undefined, rates: number[], answer: () => Promise<void> = async () => {}) => {
    const s = { frameRate, supportedFrameRates: rates, updateTargetFrameRate: vi.fn((_hz: number) => answer()) };
    return s;
  };
  const at90 = headset(90, [72, 90]);
  const back = await ask72(at90);
  await back!();
  expect(at90.updateTargetFrameRate.mock.calls).toEqual([[72], [90]]);
  for (const s of [headset(72, [72, 90]), headset(undefined, [72, 90]), headset(90, [80, 90])]) {
    expect(await ask72(s)).toBeUndefined();
    expect(s.updateTargetFrameRate).not.toHaveBeenCalled();
  }
  expect(await ask72({ frameRate: 90 })).toBeUndefined();
  expect(await ask72(headset(90, [72, 90], async () => { throw Error("refused"); }))).toBeUndefined();
  vi.useFakeTimers();
  try {
    const silent = ask72(headset(90, [72, 90], () => new Promise(() => {})));
    await vi.advanceTimersByTimeAsync(2000);
    expect(await silent).toBeTypeOf("function");
  } finally { vi.useRealTimers(); }
});
