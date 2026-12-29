import { afterEach, expect, it, vi } from "vitest";
import { StressRun, sceneArea } from "../src/stress-run.js";
import { eligible, reportBody, StressShare, submit } from "../src/stress-share.js";

import { FrameProbe, type Place } from "../src/stress-frame.js";
const sample = { test: "bellwater" };
const place = () => ({ mode: "editor", preview: "wire", scale: 0.0034, x: 34.2, y: 2.7, z: -18.9 }) as const;
const probe = () => {
  const p = new FrameProbe();
  p.end(0, place);
  p.end(18, place);
  return p;
};
const reading = { peakMs: 18, triangles: 2000, calls: 35, detail: { saved: 55, plants: { high: 2, mid: 2, low: 1 } } };
const tick = (share: StressShare, count: number, hz = 72) => {
  for (let i = 0; i < count; i++) {
    if (share.probe && !share.probe.worst) {
      share.probe.end(0, place);
      share.probe.end(18, place);
    }
    share.sample(500, 71.7, hz, reading, "falls");
  }
};
const start = (share: StressShare) => {
  share.review();
  share.start();
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("requires the exact standalone public stress test in visible VR without privacy signals", () => {
  const context = { href: "https://forge.bitblocks.network/?example=stress", visible: true, topLevel: true, xr: true };
  expect(eligible(context, "bellwater", true)).toBe(true);
  for (const change of [
    { href: context.href + "&edit=private" },
    { href: context.href + "#room" },
    { href: "https://forge.bitblocks.network/" },
    { href: "https://forge.test/?example=stress" },
    { visible: false },
    { topLevel: false },
    { xr: false },
    { doNotTrack: "1" },
    { doNotTrack: "yes" },
    { globalPrivacyControl: true },
  ]) {
    expect(eligible({ ...context, ...change }, "bellwater", true)).toBe(false);
  }
});

it("never sends on startup, review, cancel, suspension or withdrawn eligibility", () => {
  const send = vi.fn();
  let allowed = true;
  const sharing = new StressShare(() => (allowed ? sample : undefined), vi.fn(), vi.fn(), send);
  sharing.start();
  tick(sharing, 80);
  sharing.review();
  tick(sharing, 80);
  sharing.cancel();
  for (const stop of [
    () => sharing.cancel(),
    () => sharing.suspend(),
    () => {
      allowed = false;
    },
  ]) {
    start(sharing);
    tick(sharing, 60);
    stop();
    tick(sharing, 80);
    expect(sharing.state).toBe("local");
    expect(sharing.seconds).toBe(0);
  }
  start(sharing);
  tick(sharing, 80);
  expect(send).not.toHaveBeenCalled();
});

it("shares one fresh interval at a single rate and forgets the device choice", async () => {
  const send = vi.fn(async () => "1234567890");
  const sharing = new StressShare(() => sample, vi.fn(), vi.fn(), send);
  sharing.review();
  sharing.quest3s = true;
  sharing.start();
  sharing.sample(500, 2, 72, { ...reading, peakMs: 500 }, "pass");
  tick(sharing, 59);
  expect(sharing.seconds).toBe(29);
  tick(sharing, 59, 90);
  expect(send).not.toHaveBeenCalled();
  tick(sharing, 150, 90);
  expect(send).not.toHaveBeenCalled();
  expect(sharing.state).toBe("ready");
  const reviewed = sharing.body;
  expect(reviewed).toMatchObject({
    seconds: 30,
    device: "quest_3s",
    metrics: { hz: 90, peakMs: 18, terrainPct: 55, plantsPct: 60 },
    areas: { falls: { fps: 72, peakMs: 18 } },
  });
  await sharing.confirm();
  await sharing.confirm();
  expect(sharing.state).toBe("sent");
  expect(send).toHaveBeenCalledExactlyOnceWith(reviewed, expect.any(AbortSignal));
  sharing.review();
  expect(sharing.quest3s).toBe(false);
});

it("allows only fixed area summaries, and keeps brief visits and extra values out", () => {
  expect(
    [
      [-4, -14],
      [42, 8],
      [4, 1],
      [100, 65],
      [-32, -43],
      [150, 130],
    ].map(([x, z]) => sceneArea(x, z)),
  ).toEqual(["falls", "village", "fires", "pass", "forest", "other"]);
  const run = new StressRun();
  run.sample(500, 36, 72, reading, "forest");
  for (let i = 0; i < 4; i++) run.sample(500, 60, 72, reading, "pass");
  const result = run.finish();
  const untrusted = { ...result, maxCalls: 1e8, identity: "exclude", areas: { ...result.areas, route: "exclude" } };
  const body = reportBody(untrusted, false, "bellwater", probe())!;
  expect(body).toEqual({
    v: 2,
    location: { x: 34, y: 3, z: -19 },
    view: { mode: "editor", preview: "wire", scalePpm: 3400 },
    hardware: { cpuMs: null, gpuMs: null, heapMiB: null },
    project: "forge",
    test: "bellwater",
    synthetic: false,
    device: "unspecified",
    nonce: expect.stringMatching(/^[a-f0-9]{32}$/),
    seconds: 30,
    metrics: { fps: 60, hz: 72, peakMs: 18, triangles: 2000, calls: null, terrainPct: 55, plantsPct: 60 },
    areas: { pass: { fps: 60, peakMs: 18 } },
  });
  expect(reportBody(untrusted, false, "bellwater", probe())!.nonce).not.toBe(body.nonce);
});

it("posts JSON without credentials or referrer and shows the response reference", async () => {
  const fetch = vi.fn().mockResolvedValue({ status: 204 });
  vi.stubGlobal("fetch", fetch);
  const receipt = await submit(
    reportBody(new StressRun().finish(), true, "bellwater", probe())!,
    new AbortController().signal,
  );
  expect(fetch).toHaveBeenCalledWith(
    "https://collect.relay.bitblocks.network/v1/diagnostics",
    expect.objectContaining({
      method: "POST",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
    }),
  );
  const body = JSON.parse(fetch.mock.calls[0][1].body);
  expect(receipt).toBe(body.nonce.slice(0, 10));
  expect(body.device).toBe("quest_3s");
});

it.each([
  [429, "quota"],
  [503, "failed"],
  [200, "failed"],
])("does not retry after %s", async (status, state) => {
  const fetch = vi.fn().mockResolvedValue({ status });
  vi.stubGlobal("fetch", fetch);
  const share = new StressShare(() => sample, vi.fn(), vi.fn());
  start(share);
  tick(share, 61);
  void share.confirm();
  await vi.waitFor(() => expect(share.state).toBe(state));
  tick(share, 100);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("aborts a hung request and ignores late replies after leaving VR", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(Error("timeout")));
      }),
  );
  vi.stubGlobal("fetch", fetch);
  const notify = vi.fn();
  const share = new StressShare(() => sample, notify, vi.fn());
  start(share);
  tick(share, 61);
  void share.confirm();
  await vi.advanceTimersByTimeAsync(10000);
  expect(share.state).toBe("failed");
  start(share);
  tick(share, 61);
  void share.confirm();
  share.suspend();
  await vi.advanceTimersByTimeAsync(10000);
  expect(share.state).toBe("local");
  expect(notify.mock.calls.map(([message]) => message)).toEqual([
    "Report ready. Open Report to review and send.",
    "Delivery unconfirmed. No automatic retry.",
    "Report ready. Open Report to review and send.",
  ]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("requires the original reviewed instance and erases unsent summaries on interruption", async () => {
  for (const interrupt of ["reload", "hidden", "private"]) {
    let source: typeof sample | undefined = sample;
    const send = vi.fn();
    const share = new StressShare(() => source, vi.fn(), vi.fn(), send);
    start(share);
    tick(share, 61);
    expect(share.body?.view.preview).toBe("wire");
    if (interrupt === "hidden") share.suspend();
    else source = interrupt === "private" ? undefined : { ...sample };
    await share.confirm();
    expect(send).not.toHaveBeenCalled();
    expect(share.body).toBeUndefined();
  }
});
it("matches a known fixture, rejects private routes, keeps 640 distinct and filters unsafe positions", () => {
  const c = { href: "https://forge.bitblocks.network/?example=stress640", visible: true, topLevel: true, xr: true };
  expect(eligible(c, "bellwater640", true)).toBe(true);
  expect(eligible(c, "bellwater", true)).toBe(false);
  const base = "https://forge.bitblocks.network/";
  expect(eligible({ ...c, href: base + "woodland-dive" }, "woodland-dive", true)).toBe(true);
  expect(eligible({ ...c, href: base + "?root=abc" }, "woodland-dive", false)).toBe(false);
  expect(eligible({ ...c, href: base }, "highlands", false)).toBe(true);
  expect(eligible({ ...c, href: base }, "constructor", false)).toBe(false);
  const run = new StressRun();
  for (let i = 0; i < 5; i++) run.sample(500, 60, 72, reading, "falls");
  const p = probe();
  expect(reportBody(run.finish(), false, "bellwater640", p)).toMatchObject({ test: "bellwater640", areas: {} });
  for (const n of [Infinity, NaN, -32801]) {
    p.worst = { ...place(), x: n };
    expect(reportBody(run.finish(), false, "highlands", p)).toBeUndefined();
  }
});
it("captures view, scale and virtual position at one actual worst gap, rejecting pauses", () => {
  const p = probe();
  const next: Place = { mode: "explore", preview: "game", scale: 1, x: -8, y: 1, z: 0 };
  p.pause();
  p.end(1020, () => next);
  expect(p.worst).toEqual(place());
  p.update(1041);
  p.end(1080, () => next);
  p.end(1100, place);
  expect(p.worst).toEqual(next);
  expect(p.peakMs).toBe(60);
  expect(p.hardware.cpuMs).toBe(39);
});
it("polls a single GPU query without waiting, discards disjoint results and skips another owner's query", () => {
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  let available = false,
    disjoint = false;
  const result = vi.fn(() => 3456789);
  const gl = {
    getExtension: () => ext,
    getParameter: () => disjoint,
    isContextLost: () => false,
    getQuery: vi.fn(() => null),
    createQuery: () => ({}),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    deleteQuery: vi.fn(),
    QUERY_RESULT_AVAILABLE: 3,
    getQueryParameter: (_: unknown, key: number) => (key === 3 ? available : result()),
  };
  const p = new FrameProbe();
  const step = (now: number) => {
    p.begin(gl as unknown as WebGL2RenderingContext, now);
    p.end(now + 1, place);
  };
  step(1);
  step(16);
  step(1002);
  expect(gl.beginQuery).toHaveBeenCalledOnce();
  expect(result).not.toHaveBeenCalled();
  available = true;
  disjoint = true;
  step(2003);
  expect(result).not.toHaveBeenCalled();
  disjoint = false;
  step(3004);
  step(4005);
  expect(p.hardware.gpuMs).toBeCloseTo(3.456789);
  gl.getQuery.mockReturnValueOnce({} as never);
  step(5006);
  expect(gl.beginQuery).toHaveBeenCalledTimes(3);
  expect(gl.endQuery).toHaveBeenCalledTimes(3);
  step(6007);
  p.dispose();
  expect(gl.deleteQuery).toHaveBeenCalledTimes(4);
});
