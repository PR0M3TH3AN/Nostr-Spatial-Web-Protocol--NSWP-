import { Atmosphere } from "../src/atmosphere.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BufferGeometry, Mesh, MeshBasicMaterial, Scene, type RawShaderMaterial } from "three";
import { lastLoad, loadTest } from "../src/added-load.js";
import { bareRow, installBenchmark, viewRow } from "../src/benchmark.js";
import route from "../src/benchmark-route.json";
import { FrameBudget } from "../src/frame-budget.js";
import { TerrainMesh } from "../src/visibility.js";
import { StreamPressure } from "../src/stream-pressure.js";
import { TestClock } from "../src/test-readout.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "a".repeat(32), deviceForms: () => ({ touch: false, mouse: true, main: "desk" }) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

/** A finished test sends its result by itself: here to nobody. */
const post = vi.fn(async (_to: string, _init: RequestInit) => ({ status: 204 }));
beforeEach(() => {
  post.mockClear();
  vi.stubGlobal("fetch", post);
});
afterEach(() => {
  vi.restoreAllMocks();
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
  const kit = { scene: new Scene(), head, controls, monitor, editorXR: () => xr, editingBlocked: vi.fn(() => false) };
  const forge = {
    displays: { comparison: undefined as undefined | (() => void) },
    startTest: undefined as undefined | ((order: boolean, size?: never) => boolean),
    blockout: { planting: { lowPoly: false }, atmosphere: { shadowsHere: undefined as boolean | undefined, holdStart: Atmosphere.prototype.holdStart } },
    published: true,
    inXR: true,
    ready: true,
    widenDetail: vi.fn(),
    stream: { bundled: true, pressure: new StreamPressure() },
    frameBudget: new FrameBudget(),
    testClock: new TestClock(),
    root: "9a8b7c6d5e4f",
    performanceSample: { test: "bellwater640" }, restGround() {},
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
  setInterval(() => {
    // The page's part is spent as the frame starts, as in the main loop.
    const began = performance.now();
    forge.benchmarkFrame?.(began, 123, 2000, 5.5 + forge.testClock.added);
  }, every);
  press();
  return { item, press, save, running, showing, kit, forge, session, entries };
}

it.each([
  [72, 14, 72, "session"],
  [90, 14, 90, "session"],
  [undefined, 14, 72, "measured"],
  [undefined, 11, 90, "measured"],
  [0, 17, null, "unknown"],
] as const)("records session %s, frames %s ms apart, as %s Hz (%s)", async (frameRate, every, hz, refreshSource) => {
  // The current engine assumes Quest 3S only for a real, unnamed BitBrowser headset.
  // The unknown-rate control stays outside BitBrowser, which declares 72 Hz as its fallback.
  if (refreshSource !== "unknown") vi.stubGlobal("navigator", { userAgent: "Chrome/145.0.0.0 BitBrowser/1.5" });
  const { item, press, save, forge, running, showing, kit } = setup(frameRate, every);
  expect(showing()).toBe(false);
  press("-start");
  expect(running() && showing()).toBe(true);
  await vi.advanceTimersByTimeAsync(64000);
  expect([running(), showing()]).toEqual([false, true]);
  expect(forge.benchmarkLanding.mock.calls.map((args) => args.slice(0, 3))).toEqual(route.map((r) => r.slice(1)));
  // The answer is what the wearer is told, with what came of sending it. Nothing opens in front of them.
  expect(kit.controls.say).toHaveBeenLastCalledWith(expect.stringMatching(/^(Smooth: |The headset ran at 90 Hz).*Done and sent\. BitPulse has it · [0-9a-f]{10}$/));
  expect(kit.controls.signal.mock.calls).toEqual([["show:forge-compare"]]);
  expect(save).not.toHaveBeenCalled();
  press("-save");
  const report = save.mock.calls[0][0];
  expect(JSON.parse(String(post.mock.calls[0][1].body)).ran).toMatchObject({device:refreshSource === "unknown" ? "unspecified" : "quest_3s", deviceFrom:null});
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

it.each(["movement", "menu", "refresh", "session", "stop", "trees", "shadows"])(
  "discards even transient %s during a view",
  async (reason) => {
    const { item, kit, session, forge, running, press } = setup();
    press("-start");
    await vi.advanceTimersByTimeAsync(1500);
    if (reason === "trees") forge.blockout.planting.lowPoly = true;
    if (reason === "shadows") forge.blockout.atmosphere.shadowsHere = true;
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
  forge.blockout.planting.lowPoly = forge.blockout.atmosphere.shadowsHere = true;
  press("-cancel");
  expect(item("-start").hidden()).toBe(true);
  forge.displays.comparison?.();
  expect(kit.controls.signal).toHaveBeenCalledWith("show:forge-compare");
  expect(running()).toBe(false);
  press("-start");
  item("-start").act();
  expect(running()).toBe(true);
  expect(kit.monitor.active || forge.blockout.planting.lowPoly).toBe(false);
  // The sun's shadows too: as a headset starts, whatever this person chose, and theirs again afterwards.
  expect(forge.blockout.atmosphere.shadowsHere).toBeUndefined();
  await vi.advanceTimersByTimeAsync(64000);
  expect(forge.blockout.atmosphere.shadowsHere).toBe(true);
  expect(change.mock.calls).toEqual([[72], [90]]);
  expect(kit.monitor.active && forge.blockout.planting.lowPoly).toBe(true);
  // Finishing sends the result, once, and leaves nothing to press.
  expect(post).toHaveBeenCalledTimes(1);
  expect(said(item("-share-status") as never)).toMatch(/^Done and sent\. BitPulse has it · [0-9a-f]{10}$/);
  expect(item("-share-send").hidden()).toBe(true);
});
it("starts without a press for a test chosen under My Worlds, and runs again from the result", async () => {
  const { forge, press, running, item, kit } = setup(72);
  press("-cancel");
  expect(item("-rerun").hidden()).toBe(false);
  expect([forge.startTest!(false), running()]).toEqual([true, true]);
  // Not a second time over the first.
  expect(forge.startTest!(false)).toBe(false);
  await vi.advanceTimersByTimeAsync(64000);
  expect([running(), post.mock.calls.length, item("-back").hidden()]).toEqual([false, 1, false]);
  expect(kit.controls.signal).toHaveBeenCalledTimes(1);
  expect(forge.startTest!(false)).toBe(false);
  expect(said(item("-rerun") as never)).toBe("Run it again · 90 s");
  // The word about Agents belongs to the smaller-picture test alone.
  expect(item("-agents").hidden()).toBe(true);
  press("-rerun");
  expect([running(), item("-verdict").hidden()]).toEqual([true, true]);
  // Stopped: nothing goes, and it says so where Run it again is.
  await vi.advanceTimersByTimeAsync(1500);
  press();
  await vi.advanceTimersByTimeAsync(3000);
  expect([running(), post.mock.calls.length]).toEqual([false, 1]);
  expect(said(item("-stopped") as never)).toMatch(/^Speed test stopped at \S+ · discarded/);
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
  expect(file).toMatchObject({ version: 1, route: "bellwater640-2", device: "unspecified", build: "a".repeat(32), hz: 72 });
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

/** A BitBrowser whose graphics take 10 ms, and `cost` hundredths of a millisecond more for each loop of the added load. */
function stepped(o: { gpu?: boolean; silent?: number; vr?: object | null; cost?: () => number } = {}) {
  vi.spyOn(loadTest, "offered").mockReturnValue(true);
  const run = setup(72), calls: string[] = [], ground = new TerrainMesh(new BufferGeometry());
  run.kit.scene.add(ground);
  const mesh = () => run.kit.scene.getObjectByName("forge-added-load") as Mesh<never, RawShaderMaterial> | undefined;
  const loops = () => {
    const m = mesh();
    if (!m?.visible) return 0;
    m.onBeforeRender({ xr: { isPresenting: true, enabled: true } } as never, ...([] as unknown as [never, never, never, never, never]));
    return m.material.uniforms.loops.value as number;
  };
  let open = false;
  const pair = (n: number) => [n, n + 100];
  const load = async (what: string) => {
    calls.push(what + (run.forge.benchmarkFrame ? "" : " after"));
    if (what === "start") return true;
    if (what === "step") return { frameParts: { frames: 360, frameMs: pair(1390), pageMs: pair(600), commandsMs: pair(300), copyMs: pair(20), askMs: pair(10), waitMs: pair(200), more: 1 } };
    return { load: { seconds: 90 }, vr: o.vr === undefined ? vr : o.vr };
  };
  let silent = o.silent ?? 0;
  const gpuTime = (s: number) => {
    if (open) return Promise.resolve(null);
    open = true;
    // As BitBrowser: two whole one-second readings have to fit, and now and then none comes at all.
    if (s < 3 || silent-- > 0) return new Promise((done) => setTimeout(() => { open = false; done(null); }, s * 1000 + 400));
    // Ground last saves 2 ms.
    const gpuMs = 1000 + Math.round(loops() * (o.cost?.() ?? 1)) - 200 * ground.renderOrder;
    return new Promise((done) => setTimeout(() => { open = false; done({ gpuMs, gpuMHz: 492, gpuPct: 87, stale: 3, seconds: s - 1, route: "base", width: 1680, height: 1760, samples: 4 }); }, s * 1000 + 400));
  };
  vi.stubGlobal("nswp", { can: (n: string) => n === "load" || (n === "gpuTime" && o.gpu !== false), load, gpuTime });
  run.press("-cancel");
  return { ...run, calls, mesh, loops, ground };
}
const vr = { hz: 72, foveationLevel: 2, cpuLevel: 4, gpuLevel: 4, cpuMHz: [1382, 1382], busiestCorePct: [70, 95], overlapFrames: false, positionAgeMs: [5560, 6950, 6812] };
const said = (e: { label?: unknown }) => { const l = e.label as string | (() => string); return typeof l === "function" ? l() : l; };

it("measures three places four times each, with only the load that step adds, and leaves nothing behind", async () => {
  // The second place's graphics clock runs at half the speed: half as much there costs the same.
  const w: ReturnType<typeof stepped> = stepped({ cost: () => (w.forge.benchmarkLanding.mock.calls.length === 2 ? 2 : 1) }), added: [number, number][] = [];
  w.entries["forge-steps"].act();
  expect(said(w.item("-about-0") as never)).toMatch(/^Three places, each measured four times/);
  const start = w.forge.testClock.gpu.take.bind(w.forge.testClock.gpu);
  vi.spyOn(w.forge.testClock.gpu, "take").mockImplementation(() => { added.push([w.forge.testClock.added, w.loops()]); return start(); });
  w.press("-start");
  await vi.advanceTimersByTimeAsync(260000);
  expect(w.running()).toBe(false);
  expect(w.forge.benchmarkLanding.mock.calls.map((a) => a.slice(0, 3))).toEqual([[0, 0, -24], [-122, -40, 0], [296, 12, 90], [0, 0, -24], [-15, -75, 180]]);
  expect([w.forge.testClock.added, w.mesh()]).toEqual([0, undefined]);
  // One reading for the whole test. Between steps one answer is thrown away; the one kept is asked as the step stops counting.
  expect(w.calls).toEqual(["start", ...Array.from({ length: 11 }, () => ["step after", "step"]).flat(), "step after", "end after"]);
  w.press("-save");
  const file = w.save.mock.calls[0][0];
  expect(w.save.mock.calls[0][1]).toBe("forge-added-load-640.json");
  const { loops } = file as { loops: number[] };
  expect(loops.map((n, i) => Math.abs(n * [1, 2, 1][i] - 300) <= 50)).toEqual([true, true, true]);
  // Each step takes the clock as it begins and as it ends. Finding the amount takes it too, with no page work, just before its step.
  for (const n of loops) expect(added.filter(([work, l]) => !work && l === n).length).toBeGreaterThanOrEqual(2);
  expect(added.filter(([work]) => work)).toEqual(Array(6).fill([3, 0]));
  // Part two's eight steps take it as well, with no load at all.
  expect(added.slice(-16)).toEqual(Array(16).fill([0, 0]));
  expect(added.slice(-20, -16)).toEqual([[0, loops[2]], [0, loops[2]], [0, 0], [0, 0]]);
  expect(file).toMatchObject({ kind: "forge-added-load", loops, loopsFrom: "measured", vr, load: { seconds: 90 }, readout: { test: "steps", seconds: 5, warmupS: 1 } });
  expect(file.readout.rows.map((r: { name: string }) => r.name).slice(0, 5)).toEqual(
    ["fires, as it is", "fires, more page work", "fires, more graphics", "fires, as it is again", "forest, as it is"]);
  expect(file.readout.rows.map((r: { workMs: number }) => r.workMs).slice(0, 4)).toEqual([5.5, 8.5, 5.5, 5.5]);
  const { drawOrders } = file as { drawOrders: number[][] };
  expect(drawOrders.map((o) => o.slice(1))).toEqual([...Array(2)].flatMap(() => [[1000, 492], [800, 492], [800, 492], [1000, 492]]));
  expect(drawOrders.every(([frames]) => Math.abs(frames - 857) < 5)).toBe(true);
  expect(said(w.item("-order-0") as never)).toBe("Ground drawn last: 2.0 ms less graphics at the fires, 2.0 ms less at the ridge. That is enough to use it.");
  expect(w.ground.renderOrder).toBe(0);
  expect(file.frameParts).toHaveLength(12);
  expect(file.frameParts[0]).toEqual([360, 1390, 1490, 600, 700, 300, 400, 20, 120, 10, 110, 200, 300]);
});

it("keeps part one when part two is stopped, puts the ground's order back, and says so", async () => {
  const w = stepped();
  w.entries["forge-steps"].act();
  w.press("-start");
  for (let i = 0; i < 2600 && !w.ground.renderOrder; i++) await vi.advanceTimersByTimeAsync(100);
  expect(w.ground.renderOrder).toBe(1);
  w.press();
  await vi.advanceTimersByTimeAsync(4000);
  expect([w.running(), w.ground.renderOrder, w.forge.benchmarkFrame]).toEqual([false, 0, undefined]);
  expect(said(w.item("-verdict") as never)).toMatch(/^3 ms more page work made a frame/);
  expect(said(w.item("-order-0") as never)).toMatch(/not measured, this part was stopped/);
  expect(w.item("-order-1").hidden()).toBe(true);
  w.press("-save");
  expect(w.save.mock.calls[0][0]).toMatchObject({ drawOrders: null, groundOrder: null });
  expect(w.save.mock.calls[0][0].readout.rows).toHaveLength(12);
});

it("compares three drawing orders by itself, with one reading of the headset, and puts today's order back", async () => {
  const w = stepped(), far = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  far.userData.detail = 1;
  w.kit.scene.add(far);
  const seen: string[] = [], take = w.forge.testClock.gpu.take.bind(w.forge.testClock.gpu);
  vi.spyOn(w.forge.testClock.gpu, "take").mockImplementation(() => { seen.push(w.ground.renderOrder + "" + far.renderOrder); return take(); });
  w.forge.displays.comparison!(true);
  expect(said(w.item("-about-0") as never)).toMatch(/^Two places, each drawn in three orders, twice\. About 2 minutes/);
  expect(said(w.item("-about-2") as never)).toMatch(/^A test's result goes to BitPulse by itself/);
  w.press("-start");
  await vi.advanceTimersByTimeAsync(125000);
  expect([w.running(), w.showing()]).toEqual([false, true]);
  expect(w.forge.benchmarkLanding.mock.calls.map((a) => a.slice(0, 3))).toEqual([[0, 0, -24], [-15, -75, 180]]);
  // The clock is taken as a step begins to count and as it ends.
  expect(seen).toEqual([...Array(2)].flatMap(() => ["00", "10", "12", "12", "10", "00"].flatMap((o) => [o, o])));
  // The headset is read once, from the first counted step to the last, and the graphics never by two at once.
  expect([w.ground.renderOrder, far.renderOrder, w.forge.benchmarkFrame, w.calls]).toEqual([0, 0, undefined, ["start", "end after"]]);
  expect(said(w.item("-verdict") as never)).toBe("Draw the ground last: 2.0 ms less graphics at the fires, 2.0 ms less at the ridge.");
  expect(said(w.item("-order-0") as never)).toBe("Fires: today 10.0 and 10.0 ms · ground last 8.0 and 8.0 · then far plants 8.0 and 8.0");
  expect(w.item("-share-send").hidden()).toBe(true);
  w.press("-save");
  expect(w.save.mock.calls[0][1]).toBe("forge-drawing-order-640.json");
  expect(w.save.mock.calls[0][0]).toMatchObject({ kind: "forge-drawing-order", seconds: 8, load: { seconds: 90 }, width: 1680, steps: Array(12).fill({ seconds: 7, MHz: 492 }) });
});

it("says why there is no answer about the drawing order: no graphics time, or stopped", async () => {
  const none = stepped({ gpu: false });
  none.forge.displays.comparison!(true);
  none.press("-start");
  await vi.advanceTimersByTimeAsync(10000);
  expect([none.running(), said(none.item("-status") as never)]).toEqual([false, "Drawing order stopped · discarded · This browser can't time graphics. Use BitBrowser"]);
  expect(none.forge.benchmarkLanding).not.toHaveBeenCalled();
  // The browser can, but nothing comes: a panel was up, say. That is another sentence, and one missing answer alone stops nothing.
  const quiet = stepped({ silent: 2 });
  quiet.forge.displays.comparison!(true);
  quiet.press("-start");
  await vi.advanceTimersByTimeAsync(12000);
  expect([quiet.running(), said(quiet.item("-status") as never)]).toEqual([false, "Drawing order stopped · discarded · No graphics times came. Close other panels, then start again"]);
  const once = stepped({ silent: 1 });
  once.forge.displays.comparison!(true);
  once.press("-start");
  await vi.advanceTimersByTimeAsync(12000);
  expect(once.running()).toBe(true);
  once.press();
  const cut = stepped();
  cut.forge.displays.comparison!(true);
  cut.press("-start");
  for (let i = 0; i < 400 && !cut.ground.renderOrder; i++) await vi.advanceTimersByTimeAsync(100);
  expect(cut.ground.renderOrder).toBe(1);
  cut.press();
  await vi.advanceTimersByTimeAsync(12000);
  expect([cut.running(), cut.ground.renderOrder, said(cut.item("-status") as never)]).toEqual([false, 0, "Drawing order stopped at fires · discarded"]);
});

it("draws the last run's load again when asked, and says why when it can't", async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  let cost = 1, told: unknown = "";
  const w = stepped({ cost: () => cost }), run = async () => { w.press("-start"); await vi.advanceTimersByTimeAsync(260000); w.press("-save"); told = w.item("-same").hidden() ? "" : said(w.item("-same") as never); w.press("-discard"); return w.save.mock.calls.at(-1)![0] as { loops: number[]; loopsFrom: string }; };
  const open = () => { w.entries["forge-steps"].act(); return [w.item("-again").hidden(), w.item("-differs").hidden()]; };
  expect(open()).toEqual([true, true]);
  const first = await run();
  expect(first.loopsFrom).toBe("measured");
  // The graphics chip is slower now: a new search would end at a third.
  cost = 3;
  expect(open()).toEqual([false, true]);
  expect(w.item("-again").on!()).toBe(false);
  w.press("-again");
  expect(await run()).toMatchObject({ loops: first.loops, loopsFrom: "fixed" });
  expect(told).toBe("Same load as the run before, so the two can be compared.");
  // The choice is for one run.
  open();
  expect(w.item("-again").on!()).toBe(false);
  const own = await run();
  expect(told).toBe("");
  expect([own.loopsFrom, own.loops[0] < first.loops[0] / 2]).toEqual(["measured", true]);
  const [key, text] = [...kept].find(([, v]) => v.includes("loops"))!;
  kept.set(key, JSON.stringify({ ...JSON.parse(text), build: "another", map: "another" }));
  expect(open()).toEqual([true, false]);
  expect(said(w.item("-differs") as never)).toBe("The last run's load can't be used again: Forge has changed, the map has changed. This run finds its own.");
  // The headset was not named in this test: naming it since is no change, two different names are.
  const at = (device: string, now: string) => { kept.set(key, JSON.stringify({ ...JSON.parse(text), device })); return lastLoad({ ...JSON.parse(text), device: now })!.why; };
  expect([at("unspecified", "quest_3s"), at("quest_3s", "quest_3s"), at("quest_3", "quest_3s")]).toEqual(["", "", "it was on another headset"]);
  kept.set(key, JSON.stringify({ ...JSON.parse(text), loops: [1, 2] }));
  expect([w.item("-again").hidden(), w.item("-differs").hidden()]).toEqual([true, true]);
});

it("shows the hands' age first, and has no Send while its switch is off", async () => {
  const w = stepped();
  w.entries["forge-steps"].act();
  w.press("-start");
  await vi.advanceTimersByTimeAsync(260000);
  expect(said(w.item("-verdict") as never)).toMatch(/^3 ms more page work made a frame [\d.]+ ms (longer|shorter)\. 3\.\d ms more graphics made it /);
  expect(said(w.item("-view-0") as never)).toMatch(/^fires: [\d.]+ ms a frame · more page work [\d.]+ · more graphics [\d.]+ · as it is again [\d.]+ · graphics added 3\.\d ms$/);
  expect(w.item("-view-3").hidden()).toBe(true);
  expect(said(w.item("-vr") as never)).toMatch(/^Hands and head were 68 ms old when shown, on average\. Middle 55\.6, 95th percentile 69\.5 · overlapped frames off · 72 Hz/);
  expect(["-share-send", "-share-what", "-share-status"].every((id) => w.item(id).hidden())).toBe(true);
  w.item("-share-send").act();
  await vi.advanceTimersByTimeAsync(1000);
  expect(post).not.toHaveBeenCalled();
});

it("says why it can't start where graphics can't be timed, and takes its load away when stopped", async () => {
  const blind = stepped({ gpu: false });
  blind.entries["forge-steps"].act();
  blind.press("-start");
  await vi.advanceTimersByTimeAsync(15000);
  expect([blind.running(), blind.forge.testClock.added, blind.mesh()]).toEqual([false, 0, undefined]);
  expect(blind.kit.controls.say).toHaveBeenLastCalledWith(expect.stringMatching(/^Added-load test stopped at fires · discarded · This browser can't time graphics/));
  const cut = stepped();
  cut.entries["forge-steps"].act();
  cut.press("-start");
  for (let i = 0; i < 400 && !cut.forge.testClock.added; i++) await vi.advanceTimersByTimeAsync(100);
  expect(cut.forge.testClock.added).toBe(3);
  cut.press();
  await vi.advanceTimersByTimeAsync(4000);
  expect([cut.running(), cut.forge.testClock.added, cut.mesh(), cut.calls.at(-1)]).toEqual([false, 0, undefined, "end after"]);
});

it("is offered to nobody in a real headset", () => {
  vi.restoreAllMocks();
  const { entries, press } = setup(72);
  press("-cancel");
  expect([entries["forge-steps"].hidden(), loadTest.offered(false), loadTest.send]).toEqual([true, false, false]);
});

/** The headset's picture as this page draws it. */
function sized(parts: unknown[] | undefined, o: { gpu?: boolean; width?: number } = {}) {
  const w = stepped({ gpu: o.gpu }), kept = new Map<string, string>(), assign = vi.fn(), reload = vi.fn();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("location", Object.assign(new URL("https://forge.bitblocks.network/?example=stress640"), { assign, reload }));
  vi.stubGlobal("history", { state: null, replaceState: vi.fn() });
  const nswp = (globalThis as unknown as { nswp: { gpuTime: (s: number) => Promise<object | null> } }).nswp, ask = nswp.gpuTime;
  nswp.gpuTime = async (s) => { const said = await ask(s); return said && { ...said, ...(o.width && { width: o.width, height: o.width * 1760 / 1680 }) }; };
  return { ...w, assign, reload, begin: () => w.forge.startTest!(false, parts as never), next: () => JSON.parse(kept.get("forge:quest-test")?.replace(/^size \d+ /, "") ?? "null") };
}

it("measures three pictures on three pages, hands each on, and answers on the last, which sends one result", async () => {
  let parts: unknown[] = [];
  for (const width of [1680, 1260]) {
    const w = sized(parts, { width });
    expect([w.begin(), said(w.item() as never)]).toEqual([true, "Stop smaller-picture test"]);
    await vi.advanceTimersByTimeAsync(45000);
    expect([w.running(), w.forge.benchmarkLanding.mock.calls.map((a) => a[2]).length, w.forge.frameBudget.holding, w.calls]).toEqual([false, 3, false, ["start", "end after"]]);
    // The next part has this page's own address: only loading it anew opens it.
    expect([w.reload.mock.calls.length, w.assign.mock.calls.length]).toEqual([1, 0]);
    expect(w.kit.controls.say).toHaveBeenLastCalledWith(width === 1680 ? "Part 1 of 3 is done. The next one opens by itself and looks blurrier on purpose." : "Part 2 of 3 is done. The next one opens by itself, sharp again.");
    parts = w.next();
    expect(parts).toHaveLength(width === 1680 ? 1 : 2);
    vi.useRealTimers();
  }
  const last = sized(parts, { width: 1680 });
  expect(last.begin()).toBe(true);
  await vi.advanceTimersByTimeAsync(45000);
  // Nobody has said which Quest this is, and nobody is asked: the one result has gone.
  expect([last.running(), last.showing(), last.reload.mock.calls.length, post.mock.calls.length, last.next()]).toEqual([false, true, 0, 1, null]);
  expect(Object.values(last.entries).some((e) => (e as unknown as { label: string }).label === "Quest 3S")).toBe(false);
  const [to, how] = post.mock.calls[0], body = JSON.parse(how.body as string);
  expect(to).toMatch(/\/v1\/automatic$/);
  expect(body).toMatchObject({ v: 9, test: "size", width: 1680, load: null, ran: { device: "quest_3s", deviceFrom: null } });
  expect([body.parts.length, body.sizeSteps.length]).toEqual([3, 9]);
  expect(said(last.item("-verdict") as never)).toBe("Not the pixels: 44% fewer of them take 0% less graphics work at the fires.");
  expect(said(last.item("-order-3") as never)).toBe("Pictures: 1680 × 1760, 1260 × 1320 and 1680 × 1760");
  expect(last.item("-disturbed").hidden()).toBe(true);
  last.press("-save");
  expect([last.save.mock.calls[0][1], last.save.mock.calls[0][0].parts.length]).toEqual(["forge-smaller-picture-640.json", 3]);
  // Again from the first page, never on this one.
  expect(said(last.item("-rerun") as never)).toBe("Run it again · 3 min");
  expect(said(last.item("-agents") as never)).toBe("Opened Agents since? Close BitBrowser completely and open it again first.");
  last.press("-rerun");
  expect([last.running(), last.reload.mock.calls.length]).toEqual([false, 1]);
});

it("hands nothing on when a part is stopped, can't be timed or no longer fits the first", async () => {
  const cut = sized([]);
  cut.begin();
  await vi.advanceTimersByTimeAsync(5000);
  cut.press();
  await vi.advanceTimersByTimeAsync(12000);
  expect([cut.running(), cut.reload.mock.calls.length, cut.next(), said(cut.item("-status") as never)]).toEqual([false, 0, null, "Smaller-picture test stopped at fires · discarded"]);
  const none = sized([], { gpu: false });
  none.begin();
  await vi.advanceTimersByTimeAsync(10000);
  expect([none.next(), said(none.item("-status") as never)]).toEqual([null, "Smaller-picture test stopped · discarded · This browser can't time graphics. Use BitBrowser"]);
  const other = sized([{ build: "c".repeat(32) }]);
  other.begin();
  await vi.advanceTimersByTimeAsync(45000);
  expect([other.next(), said(other.item("-status") as never)]).toEqual([null, "Smaller-picture test stopped · discarded · Between the parts Forge was updated"]);
});

it("takes a view without a single draw only where that is the point, and says zero", () => {
  const frames = Array.from({ length: 12 }, () => [14, 0, 0, 2]);
  expect(() => viewRow("fires", frames, 2, null)).toThrow("Incomplete view");
  expect(bareRow("fires", frames, 2)).toMatchObject({ frames: 10, calls: 0, triangles: 0, p50Ms: 14 });
  expect(bareRow("fires", frames.map(([gap, , , work]) => [gap!, 2, 9, work!]), 2)).toMatchObject({ calls: 2, triangles: 9 });
});
