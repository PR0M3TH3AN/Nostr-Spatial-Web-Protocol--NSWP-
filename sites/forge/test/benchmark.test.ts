import { afterEach, expect, it, vi } from "vitest";
import { installBenchmark } from "../src/benchmark.js";
import route from "../src/benchmark-route.json";
import { FrameBudget } from "../src/frame-budget.js";
import { StreamPressure } from "../src/stream-pressure.js";
import { TestClock } from "../src/test-readout.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "a".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(frameRate?: number, every = 14, href = "https://forge.bitblocks.network/?example=stress640") {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  const page = {}; Object.assign(page, { top: page });
  vi.stubGlobal("window", page);
  vi.stubGlobal("location", new URL(href));
  const session = Object.assign(new EventTarget(), { frameRate, visibilityState: "visible" });
  const xr = { isPresenting: true, getSession: () => session };
  type Entry = { id: string; act: () => void; hidden: () => boolean };
  const entries: Record<string, Entry> = {};
  const controls = {
    signal: vi.fn(),
    say: vi.fn(),
    add(...items: Entry[]) {
      for (const item of items) entries[item.id] = item;
    },
  };
  const head = { x: 0, z: 0 };
  const monitor = {
    active: true,
    stop() {
      this.active = false;
    },
    toggle() {
      this.active = !this.active;
    },
  };
  const kit = { head, controls, monitor, editorXR: () => xr, editingBlocked: vi.fn(() => false) };
  const forge = {
    displays: { comparison: undefined as undefined | (() => void) },
    blockout: { planting: { lowPoly: false } },
    published: true,
    ready: true,
    widenDetail: vi.fn(),
    stream: { bundled: true, pressure: new StreamPressure() },
    frameBudget: new FrameBudget(),
    testClock: new TestClock(),
    root: "9a8b7c6d5e4f",
    performanceSample: { test: "bellwater640" },
    benchmarkFrame: undefined as ((now: number, calls: number, triangles: number, work: number) => void) | undefined,
    adaptiveReading: () => ({ focus: head }),
    benchmarkLanding: vi.fn(async (x: number, z: number, yaw: number, valid: () => boolean) => {
      if (!valid()) return false;
      Object.assign(head, { x, z });
      return true;
    }),
  };
  const save = vi.fn();
  const { running, showing } = installBenchmark(kit as never, forge as never, () => false, save);
  const item = (suffix = "") => entries["forge-route" + suffix];
  const press = (suffix = "") => {
    expect(item(suffix).hidden()).toBe(false);
    item(suffix).act();
  };
  setInterval(() => forge.benchmarkFrame?.(performance.now(), 123, 2000, 5.5), every);
  press();
  return { item, press, save, running, showing, kit, forge, session };
}

it.each([
  [72, 14, 72, "session"],
  [90, 14, 90, "session"],
  [undefined, 14, 72, "measured"],
  [undefined, 11, 90, "measured"],
  [0, 17, null, "unknown"],
] as const)("records session %s, frames %s ms apart, as %s Hz (%s)", async (frameRate, every, hz, refreshSource) => {
  const { item, press, save, forge, running, showing, kit } = setup(frameRate, every);
  expect(showing()).toBe(false);
  press("-start");
  expect(running() && showing()).toBe(true);
  await vi.advanceTimersByTimeAsync(64000);
  expect([running(), showing()]).toEqual([false, true]);
  expect(forge.benchmarkLanding.mock.calls.map((args) => args.slice(0, 3))).toEqual(route.map((r) => r.slice(1)));
  // The answer is what the wearer is told, and what the menu opens on.
  expect(kit.controls.say).toHaveBeenLastCalledWith(expect.stringMatching(/^(Smooth: |The headset ran at 90 Hz)/));
  expect(kit.controls.signal).toHaveBeenLastCalledWith("show:forge-compare");
  expect(save).not.toHaveBeenCalled();
  press("-save");
  const report = save.mock.calls[0][0];
  expect(report).toMatchObject({ hz, refreshSource, device: "unspecified" });
  expect(report.rows.map((r: { name: string }) => r.name)).toEqual(route.map((r) => r[0]));
  press("-discard");
  expect(item("-save").hidden() && !showing()).toBe(true);
});

it("has the browser read the headset's load once over all nine views, saves the figures, and ends it when stopped", async () => {
  const calls: string[] = [], load = { seconds: 88, gpuPct: [88, 97] };
  vi.stubGlobal("nswp", { can: (n: string) => n === "load", load: async (what: string) => { calls.push(what); return what === "start" ? true : { load }; } });
  const whole = setup(72);
  expect(calls).toEqual([]);
  whole.press("-start");
  await vi.advanceTimersByTimeAsync(64000);
  expect([whole.running(), calls]).toEqual([false, ["start", "end"]]);
  whole.press("-save");
  expect(whole.save.mock.calls[0][0]).toMatchObject({ readout: { kind: "forge-readout" }, load: { ...load, cpuPct: null, heat: null } });
  const cut = setup(72);
  cut.press("-start");
  await vi.advanceTimersByTimeAsync(1500);
  cut.press();
  await vi.advanceTimersByTimeAsync(3000);
  expect([cut.running(), calls]).toEqual([false, ["start", "end", "start", "end"]]);
});

it.each(["movement", "menu", "refresh", "session", "stop", "trees"])(
  "discards even transient %s during a view",
  async (reason) => {
    const { item, kit, session, forge, running, press } = setup();
    press("-start");
    await vi.advanceTimersByTimeAsync(1500);
    if (reason === "trees") forge.blockout.planting.lowPoly = true;
    if (reason === "movement") kit.head.z += 1.01;
    if (reason === "menu") kit.editingBlocked.mockReturnValue(true);
    if (reason === "refresh") session.frameRate = 90;
    if (reason === "session") session.dispatchEvent(new Event("end"));
    if (reason === "stop") press();
    await vi.advanceTimersByTimeAsync(18);
    kit.head.z = 0;
    kit.editingBlocked.mockReturnValue(false);
    session.frameRate = undefined;
    await vi.advanceTimersByTimeAsync(3000);
    expect(running()).toBe(false);
    expect(forge.benchmarkFrame).toBeUndefined();
    expect(kit.controls.say).toHaveBeenCalledWith(expect.stringContaining("discarded"));
    expect(item("-save").hidden()).toBe(true);
  },
);

it("opens the station without starting, uses detailed trees and no monitor, then restores rate, trees and monitor", async () => {
  const { forge, session, kit, press, running, item } = setup(90);
  const change = vi.fn(async (n: number) => {
    session.frameRate = n;
  });
  Object.assign(session, { supportedFrameRates: [72, 90], updateTargetFrameRate: change });
  const post = vi.fn();
  vi.stubGlobal("fetch", post);
  forge.blockout.planting.lowPoly = true;
  press("-cancel");
  expect(item("-start").hidden()).toBe(true);
  forge.displays.comparison?.();
  expect(kit.controls.signal).toHaveBeenCalledWith("show:forge-compare");
  expect(running()).toBe(false);
  press("-start");
  item("-start").act();
  expect(running()).toBe(true);
  expect(kit.monitor.active || forge.blockout.planting.lowPoly).toBe(false);
  await vi.advanceTimersByTimeAsync(64000);
  expect(change.mock.calls).toEqual([[72], [90]]);
  expect(kit.monitor.active && forge.blockout.planting.lowPoly).toBe(true);
  // Finishing sends nothing: that is a press of its own.
  expect(post).not.toHaveBeenCalled();
  expect(item("-share-send").hidden()).toBe(false);
});
it.each([[true, 72], [false, 90]])("asks for 72 Hz, puts the old rate back, and keeps the rate it got (given: %s)", async (given, hz) => {
  const { session, press, item, save } = setup(90);
  const change = vi.fn(async (n: number) => {
    if (given) session.frameRate = n;
  });
  Object.assign(session, { supportedFrameRates: [72, 90], updateTargetFrameRate: change });
  press("-start");
  await vi.advanceTimersByTimeAsync(63000);
  expect(change.mock.calls).toEqual([[72], [90]]);
  expect(item("-save").hidden()).toBe(false);
  press("-save");
  expect(save.mock.calls[0][0]).toMatchObject({ hz, readout: { hz, hzSource: "session" } });
});
it("runs a local route at full detail and shows each view's numbers on the wrist", async () => {
  const { item, press, save, forge, running } = setup(72);
  forge.frameBudget.level = 2;
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  press("-start");
  await vi.advanceTimersByTimeAsync(2000);
  expect(running() && forge.frameBudget.holding).toBe(true);
  forge.frameBudget.reset();
  expect(forge.frameBudget.level).toBe(0);
  await vi.advanceTimersByTimeAsync(63000);
  expect(running()).toBe(false);
  expect([forge.frameBudget.holding, forge.frameBudget.level]).toEqual([false, 2]);
  const label = (id: string) => {
    const l = (item(id) as unknown as { label: string | (() => string) }).label;
    return typeof l === "function" ? l() : l;
  };
  expect(item("-worst").hidden()).toBe(false);
  expect(label("-worst")).toMatch(/^worst view: \w+ [\d.]+ FPS · p95 1[45](\.\d+)? ms · peak [\d.]+ ms · work 5.5 ms · gpu not reported$/);
  route.forEach(([name], i) => {
    expect(item("-view-" + i).hidden()).toBe(false);
    expect(label("-view-" + i)).toMatch(new RegExp("^" + name + " [\\d.]+ FPS · p95 [\\d.]+ · peak [\\d.]+ · work 5.5 · gpu \\? ms · held 1, 2, 3, 4\\+ refreshes: \\d+, 0, 0, 0$"));
  });
  expect(label("-identity")).toBe("2 eyes · 72 Hz · level 0 held · build aaaaaaaa · map 9a8b7c6d · xr");
  press("-save");
  const file = save.mock.calls[0][0];
  // The older fields stay for compare.mjs; the agreed readout sits beside them.
  expect(file).toMatchObject({ version: 1, route: "bellwater640-1", device: "unspecified", build: "a".repeat(32), hz: 72 });
  expect(file.rows[0]).not.toHaveProperty("workMs");
  expect(file.readout).toMatchObject({
    kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "aaaaaaaa", map: "9a8b7c6d",
    session: "xr", eyes: 2, hz: 72, hzSource: "session", level: 0, reach: 80, warmupS: 0.7, seconds: 6,
  });
  expect(file.readout.rows.map((r: { name: string }) => r.name)).toEqual(route.map((r) => r[0]));
  expect(Object.keys(file.readout.rows[0]).sort()).toEqual(
    ["calls", "fps", "frames", "gpuMs", "name", "p50Ms", "p95Ms", "peakMs", "refreshes", "slowFrames", "transitionPeakMs", "triangles", "workMs", "workP95Ms"],
  );
  expect(file.readout.rows[0]).toMatchObject({ workMs: 5.5, gpuMs: null, calls: 123, triangles: 2000 });
  press("-discard");
  expect(item("-worst").hidden() && item("-view-0").hidden() && item("-identity").hidden()).toBe(true);
  // A real headset's numbers go nowhere but by Send, not even to its own log.
  expect(info).not.toHaveBeenCalled();
  info.mockRestore();
});

it("gets BitBrowser's graphics time for all nine views, measured while each is counted", async () => {
  const { press, save, forge, running } = setup();
  // As its docs/gpu-time.md says: the seconds after the call, one call at a time, hundredths of a millisecond.
  let open = false;
  const counting: boolean[] = [];
  const gpuTime = vi.fn((s: number) => {
    counting.push(!!forge.benchmarkFrame);
    if (open) return Promise.resolve(null);
    open = true;
    return new Promise((done) => setTimeout(() => {
      open = false;
      done({ gpuMs: 2380, gpuMHz: 492, gpuPct: 87, stale: 3, route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles" });
    }, s * 1000 + 600));
  });
  vi.stubGlobal("nswp", { can: (n: string) => n === "gpuTime", gpuTime });
  press("-start");
  await vi.advanceTimersByTimeAsync(80000);
  expect(running()).toBe(false);
  expect(gpuTime.mock.calls).toEqual(route.map(() => [6]));
  expect(counting).toEqual(route.map(() => true));
  press("-save");
  expect(save.mock.calls[0][0].readout.rows.map((r: { gpuMs: number }) => r.gpuMs)).toEqual(route.map(() => 23.8));
});

it("does not stay running when the detail cannot be set", async () => {
  const { press, forge, running } = setup(72);
  vi.spyOn(forge.frameBudget, "hold").mockImplementation(() => {
    throw Error("no");
  });
  press("-start");
  await vi.advanceTimersByTimeAsync(3000);
  expect(running()).toBe(false);
});

it("releases the hold when a local run is stopped", async () => {
  const { press, forge, running } = setup(72);
  press("-start");
  await vi.advanceTimersByTimeAsync(1500);
  expect(forge.frameBudget.holding).toBe(true);
  press();
  await vi.advanceTimersByTimeAsync(150);
  expect(running() || forge.frameBudget.holding).toBe(false);
});
