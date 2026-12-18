import { afterEach, expect, it, vi } from "vitest";
import { StressRun, sceneArea } from "../src/stress-run.js";
import { eligible, reportBody, StressShare, submit } from "../src/stress-share.js";

const reading = { peakMs: 18, triangles: 2000, calls: 35, detail: { saved: 55, plants: { high: 2, mid: 2, low: 1 } } };
const tick = (share: StressShare, count: number, hz = 72) => {
  for (let i = 0; i < count; i++) share.sample(500, 71.7, hz, reading, "falls");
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
  expect(eligible(context)).toBe(true);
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
    expect(eligible({ ...context, ...change })).toBe(false);
  }
});

it("never sends on startup, review, cancel, suspension or withdrawn eligibility", () => {
  const send = vi.fn();
  let allowed = true;
  const sharing = new StressShare(() => allowed, send, vi.fn());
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
  const sharing = new StressShare(() => true, send, vi.fn());
  sharing.review();
  sharing.quest3s = true;
  sharing.start();
  sharing.sample(500, 2, 72, { ...reading, peakMs: 500 }, "pass");
  tick(sharing, 59);
  expect(sharing.seconds).toBe(29);
  tick(sharing, 59, 90);
  expect(send).not.toHaveBeenCalled();
  tick(sharing, 150, 90);
  await Promise.resolve();
  expect(sharing.state).toBe("sent");
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      activeMs: 30000,
      hz: 90,
      peakMs: 18,
      terrainSavedPct: 55,
      plantsReducedPct: 60,
      areas: { falls: { fps: 72, peakMs: 18 } },
    }),
    true,
    expect.any(AbortSignal),
  );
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
  const body = reportBody(untrusted, false);
  expect(body).toEqual({
    v: 1,
    project: "forge",
    test: "bellwater",
    synthetic: false,
    device: "unspecified",
    nonce: expect.stringMatching(/^[a-f0-9]{32}$/),
    seconds: 30,
    metrics: { fps: 60, hz: 72, peakMs: 18, triangles: 2000, calls: null, terrainPct: 55, plantsPct: 60 },
    areas: { pass: { fps: 60, peakMs: 18 } },
  });
  expect(reportBody(untrusted, false).nonce).not.toBe(body.nonce);
});

it("posts JSON without credentials or referrer and shows the response reference", async () => {
  const fetch = vi.fn().mockResolvedValue({ status: 204 });
  vi.stubGlobal("fetch", fetch);
  const receipt = await submit(new StressRun().finish(), true, new AbortController().signal);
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
  const share = new StressShare(() => true, submit, vi.fn());
  start(share);
  tick(share, 61);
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
  const share = new StressShare(() => true, submit, notify);
  start(share);
  tick(share, 61);
  await vi.advanceTimersByTimeAsync(10000);
  expect(share.state).toBe("failed");
  start(share);
  tick(share, 61);
  share.suspend();
  await vi.advanceTimersByTimeAsync(10000);
  expect(share.state).toBe("local");
  expect(notify).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(2);
});
