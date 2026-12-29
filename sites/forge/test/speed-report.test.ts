import { Matrix4 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeadsetLoad, loadOf } from "../src/headset-load.js";
import { orderViews, threeWays, waysSent } from "../src/ground-order.js";
import { chipLine, DrawnRun, drawnLine, knownRate, orderReport, pictureNow, rateOf, speedAllowed, speedReport, stepsReport, SpeedShare, viewAngles, visitLine, watchVR, type Measured } from "../src/speed-report.js";
import { loadSteps, loadTest, loadViews, type Steps } from "../src/added-load.js";
import type { Ran } from "../src/ran.js";
import { sentBefore } from "../src/outbox.js";
import route from "../src/benchmark-route.json";
import type { Readout, ReadoutRow } from "../src/test-readout.js";

const unseen = vi.hoisted(() => ({ on: false }));
const build = "b".repeat(32);
vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => unseen.on }));

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  unseen.on = false;
  const page = {};
  vi.stubGlobal("window", Object.assign(page, { top: page }));
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=stress640"));
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const row = (name: string): ReadoutRow => ({
  name, frames: 430, fps: 71.9, p50Ms: 13.89, p95Ms: 14.02, peakMs: 25.55, workMs: 6.1, workP95Ms: 7.8, gpuMs: null,
  calls: 125, triangles: 230123, slowFrames: 2, transitionPeakMs: 33,
});
const views: Readout = {
  kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "bbbbbbbb", map: "cab96b0b", session: "xr",
  eyes: 2, hz: 72, hzSource: "session", level: 0, reach: 80, warmupS: 0.7, seconds: 6, rows: route.map((r) => row(r[0] as string)),
};
const plain: Measured = {
  drawn: { route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles" }, graphics: null, chips: route.map(() => null),
  visit: { foveationAsked: 100, vrMinutes: 12, runInVisit: 2, tileSmoothing: true }, load: null,
};
const chip = { gpuMs: 10.2, busy: 87, MHz: 492, stale: 3 };
const bitAgent = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-21-engine Wolvic/1.5";
const ran: Ran = {
  browser: "bitbrowser", browserVersion: "1.5", engineVersion: 150, browserBuild: "2026-12-21-engine", device: "quest_3s", deviceFrom: "person", os: null, kit: "0.172.0", day: "2026-12-22",
};
/** As BitBrowser answers for a whole test, in BitPulse's order: its page says these two are never known. */
const worked = {
  seconds: 88, gpuPct: [88, 97], cpuPct: [41, 55], gpuMHz: [492, 545], gpuMs: [1310, 1590], ramUsedMiB: null, ramFreeMiB: 2210,
  heat: "light", slowed: null, battery: 70, charging: false, stale: 12, dropped: null,
};
const no = { ran, keep: false };

it("builds the report from fixed fields and whole numbers", () => {
  const more: Measured = { ...plain, graphics: "bitbrowser", chips: route.map(() => chip) };
  const body = speedReport({ ...views, rows: views.rows.map((r) => ({ ...r, gpuMs: 10.2, refreshes: [400, 28, 2, 0] as [number, number, number, number] })) }, more, { ran, keep: true }, build)!;
  expect(body).toEqual({
    v: 4, project: "forge", test: "views", map: "bellwater640", mapRoot: "cab96b0b", synthetic: false, nonce: expect.stringMatching(/^[0-9a-f]{32}$/),
    ran, load: null, session: "xr", build, eyes: 2, level: 0, reach: 80, hz: 72, refreshSource: "session",
    route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles", warmupS: 7, seconds: 6, graphics: "bitbrowser", keep: true,
    viewAngles: null, foveationAsked: 100, vrMinutes: 12, runInVisit: 2, tileSmoothing: true,
    rows: route.map(() => [430, 1389, 1402, 2555, 610, 780, 1020, 87, 492, 3, 125, 230123, 2, 3300, [400, 28, 2, 0]]),
  });
  expect(Object.keys(body).slice(-10)).toEqual(["viewAngles", "foveationAsked", "tileSmoothing", "warmupS", "vrMinutes", "runInVisit", "seconds", "graphics", "keep", "rows"]);
  const { transitionPeakMs: _, ...one } = row("map");
  const map = speedReport({ ...views, test: "map", mapName: "ferry", warmupS: 3, seconds: 30, hz: null, hzSource: null, rows: [{ ...one, workMs: null, workP95Ms: null }] }, { ...plain, chips: [null] }, no, build)!;
  expect(map).toMatchObject({ test: "map", map: "ferry", hz: null, refreshSource: null, warmupS: 30, seconds: 30, graphics: null });
  expect(map.rows).toEqual([[430, 1389, 1402, 2555, null, null, null, null, null, null, 125, 230123, 2, null, null]]);
  // A person's own map, a desk and an unstamped page have no report.
  expect(speedReport({ ...views, mapName: null }, plain, no, build)).toBeUndefined();
  expect(speedReport({ ...views, mapName: "constructor" }, plain, no, build)).toBeUndefined();
  expect(speedReport({ ...views, session: "desktop-flat" }, plain, no, build)).toBeUndefined();
  expect(speedReport(views, plain, no, "dev")).toBeUndefined();
});

it("works out the refresh rate only where enough frames took a single refresh", () => {
  const every = (ms: number, n: number) => Array.from({ length: n }, () => ms);
  expect(rateOf([every(13.9, 300), every(14.1, 100)])).toBe(72);
  expect(rateOf([every(11.1, 90), every(22.2, 340)])).toBe(90);
  expect(rateOf([every(8.3, 500)])).toBe(120);
  expect(rateOf([every(11.1, 80), every(22.2, 340)])).toBeNull();
  expect(rateOf([every(16.7, 400)])).toBeNull();
  expect(rateOf([every(13.9, 200), every(12.5, 200)])).toBeNull();
  expect(rateOf([])).toBeNull();
});

it("counts a slow run in BitBrowser against the 72 it asks for, and guesses nowhere else", () => {
  const every = (ms: number, n: number) => Array.from({ length: n }, () => ms), slow = [every(28.6, 200)];
  const bit = "Mozilla/5.0 (Linux; Android 14; Quest 3S) Chrome/140 BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u", meta = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/40.0";
  expect(knownRate(null, slow, "xr", bit)).toEqual({ hz: 72, hzSource: "declared" });
  // What the headset says, then what the frames show, both come before it.
  expect(knownRate(90, slow, "xr", bit)).toEqual({ hz: 90, hzSource: "session" });
  expect(knownRate(null, [every(11.1, 200)], "xr", bit)).toEqual({ hz: 90, hzSource: "measured" });
  for (const [session, agent] of [["xr", meta], ["xr", bit.replace("3S", "2")], ["xr", bit.replace("3S", "Pro")], ["xr-emulated", bit], ["desktop-flat", bit]] as const)
    expect(knownRate(null, slow, session, agent)).toEqual({ hz: null, hzSource: null });
});

const xr = (viewport: object, state: object = { baseLayer: {} }, session = { renderState: state }) =>
  ({ getSession: () => session, getCamera: () => ({ cameras: [{ viewport }] }) }) as never;
/** BitBrowser's call as it works (its docs/gpu-time.md): the seconds after the call, one at a time, hundredths of a ms. */
function says(...answers: (object | null)[]) {
  let open = false;
  const gpuTime = vi.fn((seconds: number) => {
    if (open) return Promise.resolve(null);
    open = true;
    return new Promise<object | null>((done) => setTimeout(() => { open = false; done(answers.shift() ?? null); }, seconds * 1000 + 600));
  });
  vi.stubGlobal("nswp", { can: (n: string) => n === "gpuTime", gpuTime });
  return gpuTime;
}
const answer = { gpuMs: 2380, gpuMHz: 492, gpuPct: 87.4, stale: 3, route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles" };

it("asks for enough seconds that the browser can answer about the picture", async () => {
  vi.useFakeTimers();
  try {
    // Only whole seconds inside the call count, one fewer than were asked for, and under two of them it says null.
    const gpuTime = vi.fn((seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000 + 600, seconds - 1 < 2 ? null : answer)));
    vi.stubGlobal("nswp", { can: (n: string) => n === "gpuTime", gpuTime });
    const said = pictureNow(xr({ z: 1680, w: 1760 }), false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await said).toMatchObject({ route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles" });
    // Beside a turn of five seconds, and answered within it.
    expect(gpuTime.mock.calls[0]![0]).toBeLessThan(5);
  } finally { vi.useRealTimers(); }
});
/** One view as the tests run it: asked as its frames start to count, read once they have. */
async function view(run: DrawnRun, seconds = 6) {
  run.start(seconds);
  await vi.advanceTimersByTimeAsync(seconds * 1000);
  const read = run.read();
  read.catch(() => {});
  await vi.advanceTimersByTimeAsync(3000);
  await read;
}

it("asks the browser as each view starts and waits for its answer, in hundredths of a millisecond", async () => {
  vi.useFakeTimers();
  const two = [row("fires"), { ...row("falls"), gpuMs: 9 }], asked = says({ ...answer, seconds: 5 }, { ...answer, gpuMs: 1020, gpuMHz: null });
  const headset = xr({ z: 1000, w: 1100 });
  watchVR(headset);
  const run = new DrawnRun(headset, true, false);
  await view(run);
  await view(run);
  const { rows, more } = run.finish(two);
  expect(asked.mock.calls).toEqual([[6], [6]]);
  expect(rows.map((r) => r.gpuMs)).toEqual([23.8, 10.2]);
  expect([more.graphics, more.drawn.width, more.chips[0]]).toEqual(["bitbrowser", 1680, { gpuMs: 23.8, busy: 87, MHz: 492, stale: 3, seconds: 5 }]);
  expect(chipLine(rows, more)).toBe("Graphics time from BitBrowser. In fires: graphics chip 87% busy · 492 MHz · 3 stale frames");
  expect(drawnLine(more)).toBe("base layer · 1680 × 1760 an eye · 4x smoothing · OpenGL ES");
  const sent = speedReport({ ...views, rows: route.map((r) => ({ ...rows[0], name: r[0] as string })) }, { ...more, chips: route.map(() => more.chips[0]) }, no, build)!;
  expect(sent.rows[0].slice(6, 10)).toEqual([2380, 87, 492, 3]);
});

it("keeps the views a browser answered for when it missed one, and the page's own time only when it answered for none", async () => {
  vi.useFakeTimers();
  const two = [row("fires"), { ...row("falls"), gpuMs: 9 }];
  // The page counts an eye differently from the browser: a missed answer is no change of picture.
  for (const answers of [[answer, null], [null, answer]]) {
    says(...answers);
    const run = new DrawnRun(xr({ z: 1000, w: 1100 }), true, false);
    await view(run);
    await view(run);
    const { rows, more } = run.finish(two), at = answers.indexOf(answer);
    expect(rows.map((r) => r.gpuMs)).toEqual(answers.map((a) => (a ? 23.8 : null)));
    expect([more.graphics, more.drawn.width, more.chips[1 - at]]).toEqual(["bitbrowser", 1680, null]);
    expect(chipLine(rows, more)).toBe("Graphics time from BitBrowser. In " + two[at].name + ": graphics chip 87% busy · 492 MHz · 3 stale frames");
  }
  // An answer with no figure in it measured nothing, however long it listened.
  const blank = { ...answer, seconds: 6, gpuMs: null, gpuMHz: null, gpuPct: null, stale: null };
  for (const answers of [[null, null], [blank, null]]) {
    says(...answers);
    const run = new DrawnRun(xr({ z: 1680, w: 1760 }), true, false);
    await view(run);
    await view(run);
    const { rows, more } = run.finish(two);
    // A figure from the page's clock must never pass for the browser's.
    expect([rows, more.graphics, more.chips, chipLine(rows, more)]).toEqual([two, "page", [null, null],
      "BitBrowser gave no graphics figures. Keep its menu closed, or update it. Graphics time from the page's own timer."]);
    vi.unstubAllGlobals();
    expect(chipLine(rows, more)).toBe("Graphics time from the page's own timer.");
    expect(chipLine(rows, { ...more, graphics: null })).toBe("");
  }
});

it("says how long VR had been on, which run it was, and what was asked of the browser, in plain words", () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  let start = () => {};
  const session: { renderState: object } = { renderState: { baseLayer: { fixedFoveation: 1 } } };
  let current: object | null = null;
  const manager = { getSession: () => current, getFoveation: () => 0.5, addEventListener: (_: string, f: () => void) => { start = f; } } as never;
  watchVR(manager);
  watchVR(manager);
  vi.advanceTimersByTime(5 * 60000);
  current = session;
  start();
  vi.advanceTimersByTime(12.9 * 60000);
  const first = new DrawnRun(manager, true, false).finish([]).more, second = new DrawnRun(manager, false, false).finish([]).more;
  expect(first.visit).toMatchObject({ foveationAsked: 50, vrMinutes: 12, tileSmoothing: true });
  expect(second.visit.runInVisit).toBe(first.visit.runInVisit + 1);
  expect(visitLine({ ...first, visit: { ...first.visit, runInVisit: 2 } })).toBe(
    "12 minutes in VR before it · speed test 2 of this visit · softer edges of view asked for: 50% · quick edge smoothing offered by the browser");
  const said = (more: object, drawn: object = {}) => visitLine({ ...first, ...more, drawn: { ...first.drawn, ...drawn } }).split(" · ").slice(3);
  expect(said({ overlap: true }, { resolve: "inPlace" })).toEqual(["edges smoothed inside the graphics chip", "overlapped frames on"]);
  expect(said({ overlap: false }, { resolve: "copy" })).toEqual(["edges smoothed with an extra copy of the picture", "overlapped frames off"]);
  vi.stubGlobal("navigator", { userAgent: bitAgent });
  expect([said({ overlap: null }), said({ overlap: true, steps: {} })]).toEqual([[], []]);
  // A browser without the setting gives null there, whatever three was told.
  session.renderState = { baseLayer: { fixedFoveation: null } };
  vi.advanceTimersByTime(400 * 60000);
  expect(new DrawnRun(manager, false, false).finish([]).more.visit).toMatchObject({ foveationAsked: null, vrMinutes: 240 });
  // At a desk the page has been open for hours and nobody was in VR: it says nothing of it, and there is no report.
  current = null;
  const desk = new DrawnRun(manager, false, false).finish([]).more;
  expect([desk.visit.vrMinutes, visitLine(desk).startsWith("speed test ")]).toEqual([null, true]);
  expect(speedReport(views, plain, no, build)).toBeDefined();
  expect(speedReport(views, { ...plain, visit: desk.visit }, no, build)).toBeUndefined();
});

it("asks a browser nothing in a made-up headset, and doesn't wait for ever for one", async () => {
  vi.useFakeTimers();
  const gpuTime = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal("nswp", { can: () => true, gpuTime });
  const made = new DrawnRun(xr({ z: 1680, w: 1760 }, { layers: [{}] }), true, true);
  await view(made);
  expect(gpuTime).not.toHaveBeenCalled();
  expect(made.finish([row("map")]).more).toMatchObject({ drawn: { route: "projection", width: 1680, height: 1760, samples: 4, backend: null }, graphics: null, chips: [null] });
  const real = new DrawnRun(xr({ z: 1680, w: 1760 }), true, false);
  await view(real);
  expect(real.finish([row("map")]).more.drawn).toMatchObject({ route: "base", samples: null, backend: null });
});

it("says how BitBrowser smooths edges, only in its own words and only where there is something to smooth", async () => {
  vi.useFakeTimers();
  const measured = async (...more: object[]) => {
    says(...more.map((m) => ({ ...answer, ...m })));
    const run = new DrawnRun(xr({ z: 1680, w: 1760 }), false, false);
    for (const _ of more) await view(run);
    return run.finish(more.map(() => row("fires"))).more;
  };
  expect((await measured({ resolve: "inPlace" })).drawn).toMatchObject({ samples: 4, resolve: "inPlace" });
  // One missed word is no change.
  expect((await measured({ samples: 2 }, { samples: 2, resolve: "copy" })).drawn).toMatchObject({ samples: 2, resolve: "copy" });
  for (const none of [{}, { resolve: null }, { resolve: "tile" }, { resolve: "inPlace", samples: 1 }]) expect((await measured(none)).drawn).not.toHaveProperty("resolve");
});

it("sends the smoothing with every report and overlapped frames with a speed test, and leaves out what isn't known", () => {
  const more: Measured = { ...plain, drawn: { ...plain.drawn, resolve: "copy" }, overlap: false };
  // As a real run at a known rate has them: BitPulse takes no such report without its frames' refreshes.
  const paced = { ...views, rows: views.rows.map((r) => ({ ...r, refreshes: [428, 2, 0, 0] as [number, number, number, number] })) }, sent = speedReport(paced, more, no, build)!;
  expect(sent).toMatchObject({ resolve: "copy", overlapFrames: false });
  expect(sent.rows.map((r) => r.at(-1))).toEqual(route.map(() => [428, 2, 0, 0]));
  for (const [m, r] of [[plain, ran], [{ ...plain, overlap: null }, ran], [more, { ...ran, browser: "meta_quest" as never }], [more, { ...ran, device: "desktop" as never }]] as const) {
    const body = speedReport(views, m, { ran: r, keep: false }, build)!;
    expect(["resolve" in body, "overlapFrames" in body]).toEqual([false, false]);
  }
  const steps = orderViews.flatMap(([place]) => threeWays.map((way) => ({ place, ...way, frames: 576, calls: 120, triangles: 230000, gpuMs: 10.2, MHz: 492, busy: 87, seconds: 7 })));
  const order = orderReport({ ...views, rows: [] }, { ...more, graphics: "bitbrowser" }, waysSent(steps), no, build)!;
  expect([order.resolve, "overlapFrames" in order]).toEqual(["copy", false]);
});

it("reads once how wide the headset draws the picture, as the first view starts, and sends it with a speed test and the added load only", async () => {
  vi.useFakeTimers();
  // A Quest's left eye: further out than in, and further down than up.
  const t = (deg: number) => Math.tan((deg * Math.PI) / 180), near = 0.1, eye = (left: number, right: number, up: number, down: number) => ({ projectionMatrix: new Matrix4().makePerspective(-near * t(left), near * t(right), near * t(up), -near * t(down), near, 1000) });
  let sides = eye(54, 40, 44, 55);
  const camera = () => ({ cameras: [{ ...sides, viewport: { z: 1000, w: 1100 } }] }), headset = Object.assign(xr({ z: 1000, w: 1100 }), { getCamera: camera }) as unknown as Parameters<typeof watchVR>[0];
  watchVR(headset);
  const run = new DrawnRun(headset, true, true);
  await view(run);
  sides = eye(20, 20, 20, 20);
  await view(run);
  const { more } = run.finish([row("fires"), row("falls")]);
  expect(more.angles).toEqual([54, 40, 44, 55]);
  expect(visitLine(more)).toContain("picture 94° wide and 99° high an eye");
  const sent = { ...plain, angles: more.angles };
  expect(speedReport(views, sent, no, build)!.viewAngles).toEqual([54, 40, 44, 55]);
  expect(stepsReport(twelve, { ...loaded, angles: more.angles }, { ran }, build)!.viewAngles).toEqual([54, 40, 44, 55]);
  const steps = orderViews.flatMap(([place]) => threeWays.map((way) => ({ place, ...way, frames: 576, calls: 120, triangles: 230000, gpuMs: 10.2, MHz: 492, busy: 87, seconds: 7 })));
  expect("viewAngles" in orderReport({ ...views, rows: [] }, { ...sent, graphics: "bitbrowser" }, waysSent(steps), no, build)!).toBe(false);
  // Outside VR, or where a side can't be told, it is not known.
  expect(viewAngles(undefined)).toBeNull();
  sides = { projectionMatrix: new Matrix4().makeScale(0, 0, 0) };
  expect(viewAngles(headset)).toBeNull();
});

it("stops where the picture changes size between views", async () => {
  vi.useFakeTimers();
  says(answer, { ...answer, width: 1400 });
  const run = new DrawnRun(xr({ z: 1680, w: 1760 }), true, false);
  await view(run);
  await expect(view(run)).rejects.toThrow("Drawing changed");
});

const sample = { test: "bellwater640" };
const forge = () => ({ ready: true, published: true, performanceSample: sample as { test: string } | undefined, stream: {}, busyDrawing: false });

it("allows only an unchanged public map, on Forge's own page or in BitPortal", () => {
  const f = forge();
  expect(speedAllowed(f as never, sample)).toBe(true);
  expect(speedAllowed(f as never, { ...sample })).toBe(false);
  expect(speedAllowed(f as never, undefined)).toBe(false);
  for (const change of [{ ready: false }, { busyDrawing: true }, { team: { active: true } }, { stream: { editing: true } }, { performanceSample: undefined }])
    expect(speedAllowed({ ...f, ...change } as never, sample)).toBe(false);
  unseen.on = true;
  expect(speedAllowed(f as never, sample)).toBe(false);
  unseen.on = false;
  kept.set("nswp:unseen", "1");
  expect(speedAllowed(f as never, sample)).toBe(false);
  kept.clear();
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=stress640&draft=1"));
  expect(speedAllowed(f as never, sample)).toBe(false);
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=stress640&xr=emulate"));
  expect(speedAllowed(f as never, sample)).toBe(true);
  vi.stubGlobal("window", { top: {} });
  expect(speedAllowed(f as never, sample)).toBe(false);
  // Inside our own BitPortal, and nothing around that.
  const inside = (...above: string[]) => { vi.stubGlobal("location", Object.assign(new URL("https://forge.bitblocks.network/?example=stress640"), { ancestorOrigins: above })); return speedAllowed(f as never, sample); };
  expect([inside("https://bitportal.network"), inside("https://example.com"), inside("https://bitportal.network", "https://example.com")]).toEqual([true, false, false]);
});

function sharing(...statuses: number[]) {
  const post = vi.fn(async (_url: string, _init: RequestInit) => {
    const status = statuses.shift();
    if (!status) throw Error("offline");
    return { status };
  });
  vi.stubGlobal("fetch", post);
  const controls = { add: vi.fn(), say: vi.fn() }, share = new SpeedShare({ controls } as never, forge() as never);
  const rows = Object.fromEntries([...share.rows("s", "t", () => false), ...share.details("s", "t", () => false)].map((r) => [r.id.slice(8), r]));
  const answered = () => new Promise((done) => setTimeout(done));
  const press = async (id: string) => { expect(rows[id].hidden!()).toBe(false); rows[id].act(); await answered(); };
  const offer = async (...run: Parameters<typeof share.offer>) => { share.offer(...run); await answered(); };
  const label = (id: string) => { const l = rows[id].label; return typeof l === "string" ? l : l(); };
  const shown = () => Object.keys(rows).filter((id) => !rows[id].hidden!());
  return { share, offer, shown, rows, press, label, post, controls, body: (i: number) => String(post.mock.calls[i][1].body) };
}

/** What this browser still keeps of results that weren't sent. */
const unsent = () => JSON.parse(kept.get("forge:unsent-tests") ?? "[]") as { body: { nonce: string; map: string }; state: string }[];
const inbox = "https://collect.relay.bitblocks.network/v1/automatic";

it("sends once, by itself, as soon as the test ends, and shows the receipt", async () => {
  vi.stubGlobal("navigator", { userAgent: bitAgent });
  const { offer, shown, press, label, post, body } = sharing(204, 204);
  expect([shown(), sentBefore()]).toEqual([[], false]);
  await offer(views, { ...plain, load: loadOf(worked)! }, sample);
  // BitBrowser doesn't name the Quest. Nobody is asked: it is taken for a 3S, and the result says that nobody said so.
  expect(label("ran")).toMatch(/^BitBrowser 1\.5 \(2026-12-21-engine\) · engine 150 · Quest 3S, assumed · /);
  const sent = JSON.parse(body(0)), { seconds, ...rest } = worked;
  expect(post.mock.calls[0]).toEqual([inbox, expect.objectContaining({ keepalive: true, credentials: "omit", referrerPolicy: "no-referrer" })]);
  // A person's run is never marked as ours, and what the headset said of itself is in it.
  expect(sent).toMatchObject({ v: 4, synthetic: false, keep: false, ran: { browser: "bitbrowser", device: "quest_3s", deviceFrom: null }, load: { seconds, ...rest } });
  expect(label("status")).toBe("Done and sent. BitPulse has it · " + sent.nonce.slice(0, 10));
  // On this device alone: that it happened, not when or what.
  expect([sentBefore(), kept.get("forge:speed-sent"), unsent()]).toEqual([true, "1", []]);
  // What it held stays there to read, with nothing left to press but the headset's name.
  expect(shown()).toEqual(["status", "ran", "load", "what", "names", "worked", "when", "quest"]);
  // The next one asks nothing.
  await offer(views, plain, sample);
  expect(JSON.parse(body(1))).toMatchObject({ ran: { device: "quest_3s" }, load: null });
  expect([post.mock.calls.length, JSON.parse(body(1)).nonce === sent.nonce]).toEqual([2, false]);
});

it("keeps a result here when sharing is off, with a Send for this one, and sends nothing for who asks not to be tracked", async () => {
  const one = sharing(204);
  kept.set("forge:share-tests", "0");
  await one.offer(views, plain, sample);
  expect(one.label("status")).toBe("Done. Sharing test results is off, so nothing was sent. Kept here.");
  // Switched on later, it is for the next result: this one still waits for a press.
  kept.set("forge:share-tests", "1");
  expect([one.shown().slice(0, 2), one.label("send"), one.post.mock.calls.length, unsent().length]).toEqual([["status", "send"], "Send this one", 0, 1]);
  await one.press("send");
  expect([one.label("status").startsWith("Done and sent."), unsent()]).toEqual([true, []]);
  for (const signal of [{ globalPrivacyControl: true }, { doNotTrack: "1" }, { doNotTrack: "yes" }]) {
    vi.stubGlobal("navigator", signal);
    const two = sharing(204);
    await two.offer(views, plain, sample);
    // Not by itself, and not by a press either.
    two.rows.send.act();
    await two.offer(views, plain, sample);
    expect([two.shown().includes("send"), two.label("status"), two.post.mock.calls.length]).toEqual([false, "Your browser asks not to be tracked, so nothing is sent.", 0]);
  }
  // Asked for after a failure: the second try doesn't go either.
  vi.stubGlobal("navigator", {});
  const late = sharing(503);
  await late.offer(views, plain, sample);
  expect(late.shown()).toContain("send");
  vi.stubGlobal("navigator", { doNotTrack: "1" });
  late.rows.send.act();
  expect([late.shown().includes("send"), late.post.mock.calls.length]).toEqual([false, 1]);
});

it("sends nothing from a frame, another address or an unseen visit", async () => {
  for (const other of [
    () => vi.stubGlobal("window", { top: {} }),
    () => vi.stubGlobal("location", new URL("https://example.com/?example=stress640")),
    () => { unseen.on = true; },
  ]) {
    other();
    const { offer, shown, post } = sharing(204);
    await offer(views, plain, sample);
    expect([shown(), post.mock.calls.length, unsent()]).toEqual([[], 0, []]);
    const page = {};
    vi.stubGlobal("window", Object.assign(page, { top: page }));
    vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=stress640"));
    unseen.on = false;
  }
});

it("lets them correct the headset for the next one, where the browser may not know it", async () => {
  const at = async (userAgent: string, session: Readout["session"] = "xr") => {
    vi.stubGlobal("navigator", { userAgent });
    const { offer, shown, label } = sharing(204);
    await offer({ ...views, session }, plain, sample);
    return [shown().includes("quest"), label("ran").match(/Quest [^,·]+, as[^·]+|a computer|headset not named/)?.[0].trim()];
  };
  const meta = (model: string) => "Mozilla/5.0 (X11; Linux x86_64; " + model + ") OculusBrowser/158.0.0.43 Chrome/158.0.0.0 VR";
  expect(await at(meta("Quest 3S"))).toEqual([false, "Quest 3S, as the browser says"]);
  expect(await at(meta("Quest 3"))).toEqual([true, "Quest 3, as the browser says"]);
  expect(await at(bitAgent)).toEqual([true, "Quest 3S, assumed"]);
  kept.set("forge:speed-quest", "quest_3s");
  expect(await at(bitAgent)).toEqual([true, "Quest 3S, as you said"]);
  expect(await at(meta("Quest 3"))).toEqual([true, "Quest 3S, as you said"]);
  expect(await at(meta("Quest 2"))).toEqual([false, "Quest 2, as the browser says"]);
  expect(await at("Mozilla/5.0 (X11; Linux x86_64) Chrome/146.0.0.0 Safari/537.36")).toEqual([false, "a computer"]);
  vi.stubGlobal("navigator", { userAgent: bitAgent });
  const { offer, press, label, body } = sharing(204, 204);
  await offer(views, plain, sample);
  expect(label("quest")).toBe("Headset: Quest 3S · change it for the next test");
  await press("quest");
  await offer(views, plain, sample);
  expect([JSON.parse(body(0)).ran.device, JSON.parse(body(1)).ran.device]).toEqual(["quest_3s", "quest_3"]);
});

it("offers Send again after a failure only, with the same report, and says what came of each", async () => {
  const { share, offer, shown, press, label, body, post } = sharing(0, 507, 503, 404, 429, 400, 204);
  await offer(views, plain, sample);
  const said = [];
  for (let i = 0; i < 6; i++) {
    said.push(label("status"));
    expect([shown().slice(0, 2), label("send"), unsent().length]).toEqual([["status", "send"], "Send again", 1]);
    await press("send");
    expect(body(i + 1)).toBe(body(0));
  }
  const not = "Done. Not sent yet. Kept here. ", later = not + "BitPulse can't take it right now. Try again later.";
  expect(said).toEqual([
    not + "Couldn't reach BitPulse.", later, later, not + "Couldn't reach BitPulse.",
    not + "BitPulse is full right now. Try again in a few minutes or tomorrow.", not + "BitPulse doesn't take this result yet."]);
  expect([label("status").startsWith("Done and sent. BitPulse has it · "), shown().includes("send"), post.mock.calls.length, unsent()]).toEqual([true, false, 7, []]);
  // A map that can't be shared: nothing to say and nothing sent.
  await offer(views, plain, undefined);
  expect([shown(), post.mock.calls.length]).toEqual([[], 7]);
  // Run again keeps what wasn't sent. "Clear this result" doesn't.
  await offer(views, plain, sample);
  share.clear();
  expect([shown(), unsent().length]).toEqual([[], 1]);
  await offer(views, plain, sample);
  share.forget();
  expect([shown(), unsent().length]).toEqual([[], 1]);
});

it("asks for the headset's load once a test, from the first counted view to the last, and ends a stopped one", async () => {
  vi.useFakeTimers();
  const calls: string[] = [], can = vi.fn((n: string) => n === "load");
  const load = vi.fn(async (what: string) => { calls.push(what); return what === "start" ? true : { browserBuild: "x", load: { ...worked, place: "home" }, vr: { hz: 72 }, frameParts: {} }; });
  vi.stubGlobal("nswp", { can, load });
  const run = new DrawnRun(xr({ z: 1680, w: 1760 }), true, false);
  expect(calls).toEqual([]);
  await view(run);
  await view(run);
  await run.end();
  // The figures alone: nothing else the browser says goes any further.
  expect([calls, run.finish([row("fires"), row("falls")]).more.load]).toEqual([["start", "end"], worked]);
  await run.end();
  expect(calls).toEqual(["start", "end"]);
  // Never for our made-up headset, at a desk, or by a test that never counted a frame.
  for (const other of [new DrawnRun(xr({ z: 1680, w: 1760 }), true, true), new DrawnRun(undefined, true, false)]) {
    other.start(6);
    await other.end();
  }
  await new DrawnRun(xr({ z: 1680, w: 1760 }), true, false).end();
  expect(calls).toEqual(["start", "end"]);
});

it("leaves the load unknown when the browser can't, won't or never answers, and keeps an odd figure as it came", async () => {
  vi.useFakeTimers();
  const ends = async (nswp: object | undefined) => {
    vi.stubGlobal("nswp", nswp);
    const l = new HeadsetLoad();
    l.start();
    const end = l.end();
    await vi.advanceTimersByTimeAsync(3000);
    return end;
  };
  const can = () => true, never = () => new Promise(() => {});
  expect(await ends(undefined)).toBeNull();
  expect(await ends({ can: () => false, load: never })).toBeNull();
  expect(await ends({ can, load: async () => null })).toBeNull();
  expect(await ends({ can, load: async () => { throw Error("closed"); } })).toBeNull();
  expect(await ends({ can, load: never })).toBeNull();
  expect(await ends({ can, load: async (w: string) => (w === "start" ? true : { load: null }) })).toBeNull();
  const odd = await ends({ can, load: async (w: string) => (w === "start" ? true : { load: { ...worked, gpuPct: [88, 140], heat: "melting", battery: "70", cpuPct: [1, null] } }) });
  expect(odd).toEqual({ ...worked, gpuPct: [88, 140], heat: null, battery: null, cpuPct: null });
});

const parts = [360, 1390, 1490, 600, 700, 300, 400, 20, 120, 10, 110, 200, 300];
const steps: Steps = {
  loops: [220, 180, 204], loopsFrom: "measured", drawOrders: Array.from({ length: 8 }, () => [860, 1300, 545]), frameParts: Array.from({ length: 12 }, (_, i) => (i === 4 ? null : parts)),
  vr: { hz: 72, foveationLevel: 2, cpuLevel: 4, gpuLevel: 4, cpuMHz: [1382, 1382], busiestCorePct: [70, 95], overlapFrames: false, positionAgeMs: [5560, 6950, 6812] },
};
const twelve: Readout = {
  ...views, test: "steps", warmupS: 1, seconds: 5,
  rows: loadViews.flatMap((v) => loadSteps.map((s) => ({ ...row(v + ", " + s), gpuMs: 10.2, refreshes: [400, 28, 2, 0] as [number, number, number, number] }))),
};
const loaded: Measured = { ...plain, graphics: "bitbrowser", chips: twelve.rows.map(() => chip), load: worked as never, steps };

it("builds the added-load report from the speed test's fields and its own, in their order", () => {
  const body = stepsReport(twelve, loaded, { ran }, build)!;
  expect(body).toMatchObject({ v: 5, test: "steps", map: "bellwater640", synthetic: true, seconds: 5, warmupS: 10, workAdded: 300, loops: [220, 180, 204], loopsFrom: "measured", ran, load: worked });
  expect(Object.keys(body)).toEqual([
    ...Object.keys(speedReport(views, plain, no, build)!).slice(0, -2), "workAdded", "loops", "loopsFrom", "vr", "rows", "frameParts", "drawOrders"]);
  expect(body.drawOrders).toEqual(steps.drawOrders);
  expect(body.vr).toEqual(steps.vr);
  expect(body.rows).toEqual(twelve.rows.map(() => [430, 1389, 1402, 2555, 610, 780, 1020, 87, 492, 3, 125, 230123, 2, [400, 28, 2, 0]]));
  expect([body.frameParts?.length, body.frameParts?.[0], body.frameParts?.[4]]).toEqual([12, parts, null]);
  // What only BitBrowser on a Quest can say is never sent for anything else, whatever the page held.
  for (const other of [{ ...ran, browser: "meta_quest" as never }, { ...ran, device: "desktop" as never }])
    expect(stepsReport(twelve, loaded, { ran: other }, build)).toMatchObject({ vr: null, frameParts: null, drawOrders: null, load: null });
  // An amount nobody could have measured, a run cut short, another map, or a speed test make no report.
  expect(stepsReport(twelve, { ...loaded, graphics: null }, { ran }, build)).toBeUndefined();
  expect(stepsReport(twelve, { ...loaded, graphics: null, steps: { ...steps, loopsFrom: "fixed" } }, { ran }, build)).toMatchObject({ graphics: null, loopsFrom: "fixed" });
  expect(stepsReport({ ...twelve, rows: twelve.rows.slice(1) }, loaded, { ran }, build)).toBeUndefined();
  expect(stepsReport({ ...twelve, mapName: "ferry" }, loaded, { ran }, build)).toBeUndefined();
  expect(stepsReport(views, plain, { ran }, build)).toBeUndefined();
});

it("builds the drawing-order report from the speed test's fields and its twelve steps", () => {
  const twelveSteps = (more: object = {}) => orderViews.flatMap(([place]) => threeWays.map((way) => ({ place, ...way, frames: 576, calls: 120, triangles: 230000, gpuMs: 10.2, MHz: 492, busy: 87, seconds: 7, ...more })));
  const run: Readout = { ...views, rows: [], seconds: 8, warmupS: 1 }, timed: Measured = { ...plain, graphics: "bitbrowser", chips: [] };
  // A step with too few readings has no time that counts.
  const steps = twelveSteps(); steps[3] = { ...steps[3], seconds: 5 };
  const body = orderReport(run, timed, waysSent(steps), { ran }, build)!;
  expect(body).toMatchObject({ v: 8, test: "order", map: "bellwater640", seconds: 8, warmupS: 10, graphics: "bitbrowser", synthetic: false });
  expect(body.drawOrders).toEqual(Array.from({ length: 12 }, (_, i) => [576, i === 3 ? null : 1020, 492]));
  expect(Object.keys(body)).toEqual([...Object.keys(speedReport(views, plain, { ran, keep: false }, build)!).filter((k) => !["keep", "rows", "viewAngles"].includes(k)), "drawOrders"]);
  // Nothing goes where nothing can be told: no graphics time, something else changed, a run cut short, another map or browser.
  expect(waysSent(twelveSteps({ gpuMs: null }))).toBeNull();
  expect(waysSent(twelveSteps({ seconds: null }))).toBeNull();
  expect(waysSent(steps.map((s, i) => (i ? s : { ...s, triangles: 260000 })))).toBeNull();
  expect(waysSent(steps.slice(1))).toBeNull();
  expect(orderReport(run, timed, null, { ran }, build)).toBeUndefined();
  expect(orderReport(run, { ...timed, graphics: "page" }, waysSent(steps), { ran }, build)).toBeUndefined();
  expect(orderReport({ ...run, mapName: "palmbay640" }, timed, waysSent(steps), { ran }, build)).toBeUndefined();
});

it("keeps the added-load result here while its switch is off, and later unless this browser has sent a speed test", async () => {
  vi.stubGlobal("navigator", { userAgent: bitAgent });
  kept.set("forge:speed-quest", "quest_3s");
  const { offer, shown, post, body, label } = sharing(204);
  await offer(twelve, loaded, sample);
  const quiet = () => expect([shown().filter((id) => id !== "quest"), post.mock.calls.length]).toEqual([[], 0]);
  quiet();
  const was = loadTest.send;
  loadTest.send = true;
  try {
    // Not from a browser that never sent a speed test, switch or no switch.
    await offer(twelve, loaded, sample);
    quiet();
    kept.set("forge:speed-sent", "1");
    vi.stubGlobal("navigator", { userAgent: bitAgent, doNotTrack: "1" });
    await offer(twelve, loaded, sample);
    expect([shown().slice(0, 1), label("status"), post.mock.calls.length]).toEqual([["status"], "Your browser asks not to be tracked, so nothing is sent.", 0]);
    vi.stubGlobal("navigator", { userAgent: bitAgent });
    await offer(twelve, loaded, sample);
    expect(label("worked")).toMatch(/how old your hands and head were when shown/);
    const sent = JSON.parse(body(0));
    expect([sent.v, sent.ran.device, "keep" in sent, unsent()]).toEqual([5, "quest_3s", false, []]);
  } finally {
    loadTest.send = was;
  }
});
