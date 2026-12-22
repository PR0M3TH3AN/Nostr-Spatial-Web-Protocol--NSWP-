import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chipLine, DrawnRun, drawnLine, knownRate, rateOf, speedAllowed, speedReport, SpeedShare, type Measured } from "../src/speed-report.js";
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
};
const chip = { gpuMs: 10.2, busy: 87, MHz: 492, stale: 3 };
const no = { quest3s: false, keep: false };

it("builds the report from fixed fields and whole numbers", () => {
  const more: Measured = { ...plain, graphics: "bitbrowser", chips: route.map(() => chip) };
  const body = speedReport({ ...views, rows: views.rows.map((r) => ({ ...r, gpuMs: 10.2 })) }, more, { quest3s: true, keep: true }, build)!;
  expect(body).toEqual({
    v: 4, project: "forge", test: "views", map: "bellwater640", mapRoot: "cab96b0b", synthetic: false, nonce: expect.stringMatching(/^[0-9a-f]{32}$/),
    device: "quest_3s", session: "xr", build, eyes: 2, level: 0, reach: 80, hz: 72, refreshSource: "session",
    route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles", warmupS: 7, seconds: 6, graphics: "bitbrowser", keep: true,
    rows: route.map(() => [430, 1389, 1402, 2555, 610, 780, 1020, 87, 492, 3, 125, 230123, 2, 3300]),
  });
  const { transitionPeakMs: _, ...one } = row("map");
  const map = speedReport({ ...views, test: "map", mapName: "ferry", warmupS: 3, seconds: 30, hz: null, hzSource: null, rows: [{ ...one, workMs: null, workP95Ms: null }] }, { ...plain, chips: [null] }, no, build)!;
  expect(map).toMatchObject({ test: "map", map: "ferry", device: "unspecified", hz: null, refreshSource: null, warmupS: 30, seconds: 30, graphics: null });
  expect(map.rows).toEqual([[430, 1389, 1402, 2555, null, null, null, null, null, null, 125, 230123, 2, null]]);
  // A made-up headset is a computer, whatever was ticked. A person's own map, a desk and an unstamped page have no report.
  expect(speedReport({ ...views, session: "xr-emulated" }, plain, { quest3s: true, keep: false }, build)!.device).toBe("desktop");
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
  const bit = "Mozilla/5.0 (Linux; Android 14; Quest 3S) Chrome/140 BitBrowser/1.5-2026-12-19u", meta = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/40.0";
  expect(knownRate(null, slow, "xr", bit)).toEqual({ hz: 72, hzSource: "declared" });
  // What the headset says, then what the frames show, both come before it.
  expect(knownRate(90, slow, "xr", bit)).toEqual({ hz: 90, hzSource: "session" });
  expect(knownRate(null, [every(11.1, 200)], "xr", bit)).toEqual({ hz: 90, hzSource: "measured" });
  for (const [session, agent] of [["xr", meta], ["xr", bit.replace("3S", "2")], ["xr", bit.replace("3S", "Pro")], ["xr-emulated", bit], ["desktop-flat", bit]] as const)
    expect(knownRate(null, slow, session, agent)).toEqual({ hz: null, hzSource: null });
});

const xr = (viewport: object, state: object = { baseLayer: {} }) =>
  ({ getSession: () => ({ renderState: state }), getCamera: () => ({ cameras: [{ viewport }] }) }) as never;
const says = (...answers: (object | null)[]) =>
  vi.stubGlobal("nswp", { can: (n: string) => n === "gpuTime", gpuTime: vi.fn(async () => answers.shift() ?? null) });
const answer = { gpuMs: 10.204, gpuMHz: 492, gpuPct: 87.4, stale: 3, route: "base", width: 1680, height: 1760, samples: 4, backend: "opengles" };

it("takes the graphics chip from a browser that answers for every view, else keeps the page's own time and no chip", async () => {
  const two = [row("fires"), { ...row("falls"), gpuMs: 9 }];
  says(answer, { ...answer, gpuMs: 12, gpuMHz: null });
  let run = new DrawnRun(xr({ z: 1000, w: 1100 }), false);
  await run.read(6);
  await run.read(6);
  let { rows, more } = run.finish(two);
  expect(rows.map((r) => r.gpuMs)).toEqual([10.2, 12]);
  expect([more.graphics, more.drawn.width, more.chips[0]]).toEqual(["bitbrowser", 1680, { gpuMs: 10.204, busy: 87, MHz: 492, stale: 3 }]);
  expect(chipLine(rows, more)).toBe("in falls: graphics chip 87% busy · clock not known · 3 stale frames");
  expect(drawnLine(more)).toBe("base layer · 1680 × 1760 an eye · 4x smoothing · OpenGL ES");
  says(answer, null);
  run = new DrawnRun(xr({ z: 1680, w: 1760 }), false);
  await run.read(6);
  await run.read(6);
  ({ rows, more } = run.finish(two));
  expect([rows, more.graphics, more.chips, chipLine(rows, more)]).toEqual([two, "page", [null, null], ""]);
});

it("asks a browser nothing in a made-up headset, and waits a second at most for one", async () => {
  vi.useFakeTimers();
  const gpuTime = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal("nswp", { can: () => true, gpuTime });
  const made = new DrawnRun(xr({ z: 1680, w: 1760 }, { layers: [{}] }), true);
  await made.read(6);
  expect(gpuTime).not.toHaveBeenCalled();
  expect(made.finish([row("map")]).more).toEqual({ drawn: { route: "projection", width: 1680, height: 1760, samples: 4, backend: null }, graphics: null, chips: [null] });
  const real = new DrawnRun(xr({ z: 1680, w: 1760 }), false), read = real.read(6);
  await vi.advanceTimersByTimeAsync(1000);
  await read;
  expect(real.finish([row("map")]).more.drawn).toMatchObject({ route: "base", samples: null, backend: null });
});

it("stops where the picture changes size between views", async () => {
  says(answer, { ...answer, width: 1400 });
  const run = new DrawnRun(xr({ z: 1680, w: 1760 }), false);
  await run.read(6);
  await expect(run.read(6)).rejects.toThrow("Drawing changed");
});

const sample = { test: "bellwater640" };
const forge = () => ({ ready: true, published: true, performanceSample: sample as { test: string } | undefined, stream: {}, busyDrawing: false });

it("allows only an unchanged public map on Forge's own page, and a privacy signal doesn't stop a person's own press", () => {
  vi.stubGlobal("navigator", { globalPrivacyControl: true, doNotTrack: "1" });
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
});

function sharing(...statuses: number[]) {
  const post = vi.fn(async (_url: string, _init: RequestInit) => {
    const status = statuses.shift();
    if (!status) throw Error("offline");
    return { status };
  });
  vi.stubGlobal("fetch", post);
  const controls = { add: vi.fn(), say: vi.fn() }, share = new SpeedShare({ controls } as never, forge() as never);
  const rows = Object.fromEntries(share.rows("s", "t", () => false).map((r) => [r.id.slice(8), r]));
  const press = async (id: string) => { expect(rows[id].hidden()).toBe(false); rows[id].act(); await new Promise((done) => setTimeout(done)); };
  const label = (id: string) => { const l = rows[id].label; return typeof l === "string" ? l : l(); };
  return { share, rows, press, label, post, controls, body: (i: number) => String(post.mock.calls[i][1].body) };
}

it("sends once, on the press, and shows the receipt", async () => {
  const { share, rows, press, label, post, body } = sharing(204);
  expect(rows.send.hidden()).toBe(true);
  share.offer(views, plain, sample);
  expect(post).not.toHaveBeenCalled();
  await press("quest");
  await press("send");
  const sent = JSON.parse(body(0));
  expect(sent).toMatchObject({ v: 4, device: "quest_3s", keep: false });
  expect(label("status")).toBe("BitPulse received · " + sent.nonce.slice(0, 10));
  expect(Object.entries(rows).filter(([, r]) => !r.hidden()).map(([id]) => id)).toEqual(["status"]);
  await share.send();
  expect(post).toHaveBeenCalledTimes(1);
});

it("sends the same report again only when pressed, and offers one without the year where there is no room", async () => {
  const { share, rows, press, label, body } = sharing(0, 507, 204);
  share.offer(views, plain, sample);
  await press("keep");
  expect(kept.get("forge:speed-keep")).toBe("1");
  await press("send");
  expect([label("send"), rows.keep.hidden(), rows.quest.hidden()]).toEqual(["Send again", true, true]);
  await press("send");
  expect(body(1)).toBe(body(0));
  expect(label("send")).toBe("Send without keeping it a year");
  await press("send");
  expect(JSON.parse(body(2))).toEqual({ ...JSON.parse(body(0)), keep: false });
  expect(label("status")).toMatch(/^BitPulse received · /);
});

it("says when BitPulse won't take it, and forgets a result that changed or was cleared", async () => {
  const { share, rows, press, label } = sharing(503, 429, 400);
  share.offer(views, plain, sample);
  await press("send");
  expect(label("status")).toMatch(/^BitPulse isn't taking these yet/);
  await press("send");
  expect(label("status")).toMatch(/Try later/);
  await press("send");
  expect([label("status"), rows.send.hidden()]).toEqual(["BitPulse didn't take this result. Nothing was kept.", true]);
  share.clear();
  expect(Object.values(rows).every((r) => r.hidden())).toBe(true);
  share.offer(views, plain, undefined);
  expect(rows.send.hidden()).toBe(true);
});
