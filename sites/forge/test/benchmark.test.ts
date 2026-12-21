import { afterEach, expect, it, vi } from "vitest";
import { installBenchmark } from "../src/benchmark.js";
import route from "../src/benchmark-route.json";
import { FrameBudget } from "../src/frame-budget.js";
import { StreamPressure } from "../src/stream-pressure.js";
import { TestClock } from "../src/test-readout.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "a".repeat(32) }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(frameRate?: number) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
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
  const eligible = vi.fn(() => forge.performanceSample as typeof forge.performanceSample | undefined);
  const running = installBenchmark(kit as never, forge as never, () => false, save, eligible);
  const item = (suffix = "") => entries["forge-route" + suffix];
  const press = (suffix = "") => {
    expect(item(suffix).hidden()).toBe(false);
    item(suffix).act();
  };
  setInterval(() => forge.benchmarkFrame?.(performance.now(), 123, 2000, 5.5), 14);
  press();
  return { item, press, save, running, kit, forge, session, eligible };
}

it.each([
  [72, false, 72, "session"],
  [90, false, 90, "session"],
  [undefined, true, 72, "declared"],
  [undefined, false, null, "unknown"],
  [0, false, null, "unknown"],
] as const)("records session %s and declaration %s without guessing", async (frameRate, declare, hz, refreshSource) => {
  const { item, press, save, forge, running } = setup(frameRate);
  expect(item("-send").hidden()).toBe(true);
  expect(item("-start72").hidden()).toBe(!!frameRate);
  press(declare ? "-start72" : "-start");
  expect(running()).toBe(true);
  await vi.advanceTimersByTimeAsync(63000);
  expect(running()).toBe(false);
  expect(forge.benchmarkLanding.mock.calls.map((args) => args.slice(0, 3))).toEqual(route.map((r) => r.slice(1)));
  expect(save).not.toHaveBeenCalled();
  press("-save");
  const report = save.mock.calls[0][0];
  expect(report).toMatchObject({ hz, refreshSource });
  expect(report.rows.map((r: { name: string }) => r.name)).toEqual(route.map((r) => r[0]));
  press("-discard");
  expect(item("-save").hidden()).toBe(true);
});

it("keeps the tree preference and blocks exporting low-poly under the default profile", () => {
  const { item, running, forge } = setup();
  forge.blockout.planting.lowPoly = true;
  expect(item("-profile").hidden()).toBe(false);
  for (const id of ["-start", "-start72"]) {
    expect(item(id).hidden()).toBe(true);
    item(id).act();
    expect(running()).toBe(false);
  }
  expect(forge.blockout.planting.lowPoly).toBe(true);
});

it.each(["movement", "menu", "refresh", "session", "stop", "trees"])(
  "discards even transient %s during a view",
  async (reason) => {
    const { item, kit, session, forge, running, press } = setup();
    press("-start72");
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

it("opens the station without sending, runs once, then restores rate, trees and monitor", async () => {
  const { forge, session, kit, press, running, item } = setup(90);
  const change = vi.fn(async (n: number) => {
    session.frameRate = n;
  });
  Object.assign(session, { supportedFrameRates: [72, 90], updateTargetFrameRate: change });
  const post = vi.fn(async (_url: string, _init: RequestInit) => ({ status: 204 }));
  vi.stubGlobal("fetch", post);
  forge.blockout.planting.lowPoly = true;
  forge.displays.comparison?.();
  expect(kit.controls.signal).toHaveBeenCalledWith("show:forge-compare");
  expect(post).not.toHaveBeenCalled();
  press("-send");
  item("-send").act();
  expect(running()).toBe(true);
  expect(kit.monitor.active || forge.blockout.planting.lowPoly).toBe(false);
  // Run & send keeps its own conditions: the local tests' hold is not applied.
  expect(forge.frameBudget.holding).toBe(false);
  await vi.advanceTimersByTimeAsync(36500);
  expect(change.mock.calls).toEqual([[72], [90]]);
  expect(kit.monitor.active && forge.blockout.planting.lowPoly).toBe(true);
  expect(post).toHaveBeenCalledTimes(1);
  const init = post.mock.calls[0][1];
  expect(init).toMatchObject({
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
  });
  const body = JSON.parse(String(init.body));
  expect(body).toMatchObject({
    v: 3,
    metrics: { hz: 72 },
    test: "bellwater640-1",
    build: "a".repeat(32),
    synthetic: false,
  });
  expect(body.views).toHaveLength(9);
  expect(kit.controls.say).toHaveBeenCalledWith("BitPulse received · " + body.nonce.slice(0, 10));
});
it.each([[true, 72], [false, 90]])("a local comparison asks for 72 Hz too, puts the old rate back, and keeps the rate it got (given: %s)", async (given, hz) => {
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
it("only retries explicitly and keeps the receipt", async () => {
  const { press, item } = setup(72);
  const post = vi.fn(async (_url: string, _init: RequestInit) => ({ status: 429 }));
  vi.stubGlobal("fetch", post);
  press("-quick");
  expect(item("-start").hidden()).toBe(true);
  press("-send");
  await vi.advanceTimersByTimeAsync(60000);
  expect(post).toHaveBeenCalledTimes(1);
  expect(item("-save").hidden()).toBe(false);
  press("-retry");
  await vi.advanceTimersByTimeAsync(50);
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0][1].body).toEqual(post.mock.calls[1][1].body);
  press("-discard");
  expect(item("-retry").hidden()).toBe(true);
});
it("drops sharing when privacy changes, even if eligibility later returns", async () => {
  const { eligible, press, forge, kit, item } = setup(72);
  const post = vi.fn();
  vi.stubGlobal("fetch", post);
  forge.blockout.planting.lowPoly = true;
  press("-quick");
  expect(item("-start").hidden()).toBe(true);
  press("-send");
  await vi.advanceTimersByTimeAsync(1200);
  eligible.mockReturnValue(undefined);
  await vi.advanceTimersByTimeAsync(45);
  eligible.mockReturnValue(forge.performanceSample);
  await vi.advanceTimersByTimeAsync(36500);
  expect(post).not.toHaveBeenCalled();
  expect(item("-retry").hidden()).toBe(true);
  expect(kit.monitor.active && forge.blockout.planting.lowPoly).toBe(true);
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
    expect(label("-view-" + i)).toMatch(new RegExp("^" + name + " [\\d.]+ FPS · p95 [\\d.]+ · peak [\\d.]+ · work 5.5 · gpu \\? ms$"));
  });
  expect(label("-identity")).toBe("2 eyes · 72 Hz · level 0 held · build aaaaaaaa · map 9a8b7c6d · xr");
  press("-save");
  const file = save.mock.calls[0][0];
  // The older fields stay for compare.mjs; the agreed readout sits beside them.
  expect(file).toMatchObject({ version: 1, route: "bellwater640-1", device: "quest_3s", build: "a".repeat(32), hz: 72 });
  expect(file.rows[0]).not.toHaveProperty("workMs");
  expect(file.readout).toMatchObject({
    kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "aaaaaaaa", map: "9a8b7c6d",
    session: "xr", eyes: 2, hz: 72, hzSource: "session", level: 0, reach: 80, warmupS: 0.7, seconds: 6,
  });
  expect(file.readout.rows.map((r: { name: string }) => r.name)).toEqual(route.map((r) => r[0]));
  expect(Object.keys(file.readout.rows[0]).sort()).toEqual(
    ["calls", "fps", "frames", "gpuMs", "name", "p50Ms", "p95Ms", "peakMs", "slowFrames", "transitionPeakMs", "triangles", "workMs", "workP95Ms"],
  );
  expect(file.readout.rows[0]).toMatchObject({ workMs: 5.5, gpuMs: null, calls: 123, triangles: 2000 });
  press("-discard");
  expect(item("-worst").hidden() && item("-view-0").hidden() && item("-identity").hidden()).toBe(true);
  const said = info.mock.calls.map((c) => String(c[0]).split(" "));
  expect(said.map((w) => w[1])).toEqual([...Array.from({ length: 9 }, () => ["start", "end"]).flat(), "result"]);
  expect(said[0][3]).toBe(file.readout.rows[0].name);
  expect(JSON.parse(said.at(-1)!.slice(3).join(" "))).toEqual(file.readout);
  info.mockRestore();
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
