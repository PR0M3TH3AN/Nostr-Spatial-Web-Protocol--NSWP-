import { afterEach, expect, it, vi } from "vitest";
import { addressOf, chooseEye, chooseRoute, entries, installFrameCost, layerOf, LeaveOut, readAt, skips, stepS, settleS, switchOff, type Step } from "../src/frame-cost.js";
import { perfLog } from "../src/test-readout.js";

afterEach(() => vi.restoreAllMocks());

it("runs the ten agreed steps in five entries, inside five minutes with loading", () => {
  expect(entries.map((e) => [e.today, e.eye, e.steps.join()])).toEqual([
    [true, 1, "projection-full"],
    [false, 1, "base-full,no-shadow,no-water,no-plants,no-particles,base-full"],
    [false, 0.7, "eye-0.7"],
    [false, 0.5, "eye-0.5"],
    [true, 1, "projection-full"],
  ]);
  let total = 0;
  for (const e of entries) e.steps.forEach((s, i) => { total += stepS + settleS(s, e.steps[i - 1]); });
  expect(total).toBeLessThanOrEqual(130); // leaves 34 s an entry for the page and its landing
});

it("keeps the run and the entry in the address, and reads nothing else", () => {
  expect(readAt(addressOf({ run: "1a2b3c4d", entry: 3 }).slice(1))).toEqual({ run: "1a2b3c4d", entry: 3 });
  for (const s of ["", "?example=stress640", "?cost=1a2b3c4d-6", "?cost=1a2b3c4d-0", "?cost=xyz-1", "?cost=1a2b3c4d-1<b>"]) expect(readAt(s)).toBeNull();
});

it("turns off three's own targets only for the entries that ask", () => {
  const scope = () => { class B { createProjectionLayer() {} } return { XRWebGLBinding: B }; };
  const has = (entry: number | null) => {
    const s = scope();
    chooseRoute(entry ? { run: "1a2b3c4d", entry } : null, s);
    return "createProjectionLayer" in s.XRWebGLBinding.prototype;
  };
  expect([null, 1, 2, 3, 4, 5].map(has)).toEqual([true, true, false, false, false, true]);
  // What the browser offered is told before the route is taken away.
  expect(chooseRoute({ run: "1a2b3c4d", entry: 2 }, scope())).toBe(true);
  expect(chooseRoute({ run: "1a2b3c4d", entry: 2 }, {})).toBe(false);
  const set = vi.fn();
  chooseEye(null, { setFramebufferScaleFactor: set });
  expect(set).not.toHaveBeenCalled();
  for (const entry of [1, 3, 4]) chooseEye({ run: "1a2b3c4d", entry }, { setFramebufferScaleFactor: set });
  expect(set.mock.calls.flat()).toEqual([1, 0.7, 0.5]);
});

it("says what the session really got, whichever layer it has", () => {
  expect(layerOf({ renderState: { baseLayer: { framebufferWidth: 2352, framebufferHeight: 1232, antialias: true } } })).toEqual({ route: "webgl-layer", width: 1176, height: 1232, antialias: true });
  // One eye's size either way: both eyes in one texture, or a texture array with a slice for each.
  for (const texture of [{ textureWidth: 3360, textureArrayLength: 1 }, { textureWidth: 3360 }, { textureWidth: 1680, textureArrayLength: 2 }])
    expect(layerOf({ renderState: { baseLayer: null, layers: [{ ...texture, textureHeight: 1760 }] } })).toEqual({ route: "projection-layer", width: 1680, height: 1760, antialias: null });
  expect(layerOf({ renderState: {} })).toBeNull();
});

it("leaves out only the step's own kind of thing", () => {
  const thing = (name: string, userData = {}) => ({ name, userData });
  const all = [thing("forge-water"), thing("forge-ribbons"), thing("forge-particles"), thing("forge-weather"), thing("", { formKey: "pine", detail: 1 }), thing("room", { detail: 0 })];
  const left = (s: Step) => all.map((o) => +skips(s, o)).join("");
  expect(left("no-water")).toBe("110000");
  expect(left("no-particles")).toBe("001100");
  expect(left("no-plants")).toBe("000010");
  for (const s of ["projection-full", "base-full", "no-shadow", "eye-0.7"] as const) expect(left(s)).toBe("000000");
});

it("skips draws in the headset's view only, and gives the renderer back every frame", () => {
  const eye = {}, camera = { cameras: [eye] }, drawn: string[] = [];
  const draw = (...p: unknown[]) => void drawn.push((p[4] as { name: string }).name);
  const renderer = { xr: { isPresenting: true, getCamera: () => camera }, renderBufferDirect: draw, getContext: () => ({ SAMPLES: 1, getParameter: () => 4 }) };
  const scene = { onBeforeRender() {}, onAfterRender() {} };
  const { onBeforeRender, onAfterRender } = scene;
  const out = new LeaveOut(scene as never);
  const frame = () => {
    (scene.onBeforeRender as (...a: unknown[]) => void)(renderer, scene, camera);
    for (const c of [eye, {}]) for (const name of ["ground", "forge-water"]) renderer.renderBufferDirect(c, scene, null, null, { name, userData: {} });
    (scene.onAfterRender as (...a: unknown[]) => void)(renderer, scene, camera);
    expect(renderer.renderBufferDirect).toBe(draw);
  };
  frame();
  expect(drawn).toHaveLength(4);
  expect(out.samples).toBe(4);
  out.step = "no-water";
  drawn.length = 0;
  frame();
  expect(drawn).toEqual(["ground", "ground", "forge-water"]); // the other camera's (a shadow's, a probe's) stays
  expect(out.skipped).toBe(1);
  out.dispose();
  expect([scene.onBeforeRender, scene.onAfterRender]).toEqual([onBeforeRender, onAfterRender]);
});

it("prints the agreed lines: one run through every entry, and the size on each start", () => {
  const said = vi.spyOn(console, "info").mockImplementation(() => {});
  const log = perfLog("xr", "1a2b3c4d");
  log.start("eye-0.7", "1176x1232"); log.end("eye-0.7");
  expect(said.mock.calls.flat()).toEqual(["FORGE-PERF start 1a2b3c4d eye-0.7 1176x1232", "FORGE-PERF end 1a2b3c4d eye-0.7"]);
});

it("stops at once, and says which switch to turn off, where there is no projection layer to compare", async () => {
  const lines = vi.spyOn(console, "info").mockImplementation(() => {});
  const rows = new Map<string, { label: string | (() => string); hidden?: () => boolean; act(): void }>(), said: string[] = [];
  const session = new EventTarget();
  const kit = {
    editorXR: () => ({ isPresenting: true, getSession: () => session }),
    controls: { add: (...a: { id: string }[]) => a.forEach((r) => rows.set(r.id, r as never)), say: (t: string) => said.push(t) },
  };
  const forge = { ready: true, stream: { bundled: true }, blockout: { atmosphere: {} }, testClock: { gpu: { stop() {} } } };
  vi.stubGlobal("document", new EventTarget());
  try {
    installFrameCost(kit as never, forge as never, { run: "1a2b3c4d", entry: 1 }, false);
    await vi.waitFor(() => expect(said).toEqual([switchOff]));
    expect(lines.mock.calls.flat()).toEqual(["FORGE-COST stopped 1a2b3c4d 1 no createProjectionLayer"]);
    // And before a run is begun, nothing is opened at all.
    said.length = 0;
    installFrameCost(kit as never, forge as never, null, false);
    // Not offered in a real headset, where the page can't tell what a step cost.
    expect(rows.get("forge-cost")!.hidden!()).toBe(true);
    rows.get("forge-cost")!.act();
    expect(said).toEqual([]);
    vi.stubGlobal("__xr", {});
    expect(rows.get("forge-cost")!.hidden!()).toBe(false);
    rows.get("forge-cost")!.act();
    expect(said).toEqual([switchOff]);
    expect((rows.get("forge-cost-status")!.label as () => string)()).toBe(switchOff);
  } finally { vi.unstubAllGlobals(); }
});

it("stops and says how far it got when an entry doesn't get into VR", async () => {
  vi.useFakeTimers();
  const rows = new Map<string, { label: () => string; hidden?: () => boolean }>(), said: string[] = [];
  const kit = {
    editorXR: () => ({ isPresenting: false, getSession: () => null }),
    controls: { add: (...a: { id: string }[]) => a.forEach((r) => rows.set(r.id, r as never)), say: (t: string) => said.push(t) },
  };
  const row = { name: "projection-full", fps: 40, p95Ms: 30, peakMs: 40, workMs: 5, gpuMs: null, size: "1680x1760", entry: 1 };
  vi.stubGlobal("sessionStorage", { getItem: () => JSON.stringify({ run: "1a2b3c4d", rows: [row] }), setItem() {} });
  vi.stubGlobal("document", new EventTarget());
  try {
    installFrameCost(kit as never, { ready: true, stream: { bundled: true }, blockout: { atmosphere: {} }, testClock: { gpu: { stop() {} } } } as never, { run: "1a2b3c4d", entry: 2 }, true);
    await vi.advanceTimersByTimeAsync(31000);
    expect(said).toEqual(["Part 2 of 5 stopped · VR didn't carry over · 1 of 10 steps measured · Enter VR and press to start again"]);
    expect(rows.get("forge-cost-row-0")!.hidden!()).toBe(false);
    expect(rows.get("forge-cost-row-0")!.label()).toContain("1680x1760 · projection-full 40 FPS");
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});
