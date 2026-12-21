import { sampleView } from "./scene-benchmark.js";
export { sampleView };
import { submit, type Sample } from "./stress-share.js";
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import stops from "./benchmark-route.json";
import {
  holdDetail, identityLine, perfLog, readoutRow, sessionOf, short, verdictLine, viewLine, worstLine, type Readout, type ReadoutRow,
} from "./test-readout.js";

// Each view of a report (BitPulse's fixed shape), and of a local comparison: longer, as the headset's own log
// gives graphics time only once a second.
const sentSeconds = 3, localSeconds = 6;
const route = stops as [string, number, number, number][];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Row = ReturnType<typeof sampleView>;
// Discarded before each view: 450 ms after landing, then 250 ms once
// loading is idle and the head is in place (that wait itself varies).
const warmupS = 0.7;
/** One view's frames ([interval, calls, triangles, app work]) as the shared readout's row. */
export function viewRow(name: string, frames: number[][], split: number, gpuMs: number | null): ReadoutRow {
  const steady = frames.slice(split);
  const column = (k: number) => steady.map((f) => f[k] ?? NaN);
  return {
    ...readoutRow(name, column(0), column(1), column(2), column(3), gpuMs),
    transitionPeakMs: sampleView(name, frames, split).transitionPeakMs,
  };
}
export function comparisonReport(build: string, hz: number, refreshSource: "declared" | "session", rows: Row[]) {
  if (
    !/^[a-f0-9]{32}$/.test(build) ||
    !Number.isSafeInteger(hz) ||
    hz < 1 ||
    hz > 500 ||
    (refreshSource === "declared" && hz !== 72) ||
    rows.length !== route.length
  )
    throw Error("Incomplete comparison");
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  // Fixed stop indices and hundredths of a millisecond. Do not forward raw frames or a world object.
  const views = rows.map((r, i) => {
    if (r.name !== route[i][0]) throw Error("Unexpected stop");
    return [
      r.frames,
      ...[r.p50Ms, r.p95Ms, r.peakMs, r.transitionPeakMs].map((n) => Math.round(n * 100)),
      r.calls,
      r.triangles,
      Math.round((r.slowPct * r.frames) / 100),
    ];
  });
  return {
    v: 3 as const,
    project: "forge",
    test: "bellwater640-1",
    synthetic: false,
    nonce,
    device: "quest_3s",
    build,
    seconds: sentSeconds,
    refreshSource,
    metrics: { hz },
    views,
  };
}
export type ComparisonReport = ReturnType<typeof comparisonReport>;

export function installBenchmark(
  kit: WorldKit,
  forge: Forge,
  sharing: () => boolean,
  save: (data: object, name: string) => void,
  eligible: () => Sample | undefined = () => undefined,
) {
  const xr = kit.editorXR?.();
  const { controls } = kit;
  let confirm: "local" | "send" | undefined;
  let running = false,
    status = "",
    result: object | undefined,
    // The wrist readout of the finished run: the answer, the worst view, one row per view, and where it ran.
    lines: { verdict: string; worst: string; views: string[]; identity: string } | undefined,
    aborted = false;
  const available = () =>
    !!xr?.isPresenting &&
    !!forge.stream?.bundled &&
    !forge.sceneFrame &&
    forge.published &&
    !forge.team?.active &&
    forge.performanceSample?.test === "bellwater640" &&
    !sharing();
  const lowPoly = () => forge.blockout.planting.lowPoly;
  let pending: { body: ComparisonReport; sample: Sample; session: XRSession } | undefined;
  let request: AbortController | undefined;
  const stop = () => {
    if (running) aborted = true;
    request?.abort();
  };
  const permitted = (sample?: Sample) => !!sample && sample === forge.performanceSample && sample === eligible();
  async function deliver() {
    const run = pending;
    if (!run || request || !available() || !permitted(run.sample) || run.session !== xr?.getSession()) return;
    const controller = (request = new AbortController());
    status = "Sending comparison to BitPulse…";
    controls.add();
    try {
      const receipt = await submit(run.body, controller.signal);
      pending = undefined;
      status = "BitPulse received · " + receipt;
    } catch {
      status = "Delivery unconfirmed · Retry or save in View";
    } finally {
      request = undefined;
    }
  }

  const hide = () => {
    if (document.hidden) stop();
  };
  function refresh() {
    const hz = xr?.getSession()?.frameRate;
    return hz && Number.isFinite(hz) && hz > 0 && hz <= 500 ? hz : null;
  }
  async function start(declared = false, send = false) {
    const session = xr?.getSession(),
      stream = forge.stream,
      build = runningBuild();
    const sample = forge.performanceSample;
    if (send && (!permitted(sample) || (!refresh() && !declared))) return;
    if (
      !available() ||
      (!send && lowPoly()) ||
      !session ||
      running ||
      confirm !== (send ? "send" : "local") ||
      !build ||
      result
    )
      return;
    confirm = undefined;
    running = true;
    aborted = false;
    lines = undefined;
    let hold: ReturnType<typeof holdDetail> | undefined;
    forge.testClock.gpu.stop();
    const original = refresh(),
      simple = lowPoly(),
      monitor = kit.monitor;
    const restoreMonitor = send && monitor?.active;
    let switched = false;
    const current = () =>
      !aborted &&
      !document.hidden &&
      available() &&
      (!send || permitted(sample)) &&
      stream === forge.stream &&
      xr?.getSession() === session &&
      (!session.visibilityState || session.visibilityState === "visible") &&
      !kit.editingBlocked?.() &&
      !kit.crossingActive?.();
    let view = "";
    try {
      // A local comparison runs its whole route at full detail, as "Test this map" does. Run & send is left as it was.
      if (!send) hold = holdDetail(forge.frameBudget, stream?.pressure, () => forge.widenDetail());
      const level = hold?.level ?? forge.frameBudget.level;
      controls.add();
      kit.closeEditor?.();
      document.addEventListener("visibilitychange", hide);
      session.addEventListener("visibilitychange", stop);
      session.addEventListener("end", stop);
      if (send) {
        forge.blockout.planting.lowPoly = false;
        if (restoreMonitor) monitor.stop();
        if (original && original !== 72 && session.supportedFrameRates?.includes(72) && session.updateTargetFrameRate) {
          try {
            await session.updateTargetFrameRate(72);
            switched = true;
          } catch {
            /* Keep actual Hz if unavailable. */
          }
        }
      }
      await wait(450);
      if (!current() || lowPoly()) throw Error("Interrupted");
      // A declaration is never substituted for an observed refresh rate.
      const reported = refresh(),
        hz = reported ?? (declared ? 72 : null);
      const refreshSource = reported ? "session" : declared ? "declared" : "unknown";
      const valid = () => current() && !lowPoly() && refresh() === reported;
      const guard = () => {
        if (!valid()) throw Error("Interrupted");
      };
      const seconds = send ? sentSeconds : localSeconds,
        log = send ? undefined : perfLog(sessionOf(true));
      const rows: Row[] = [],
        readings: ReadoutRow[] = [];
      for (const [name, x, z, yaw] of route) {
        view = name;
        const frames: number[][] = [];
        let prev = performance.now(),
          measuring = false;
        const inPlace = () => Math.hypot(kit.head.x - x, kit.head.z - z) <= 1;
        const deadline = prev + 45000;
        forge.benchmarkFrame = (now, calls, triangles, work) => {
          if (!valid() || (measuring && !inPlace()) || frames.length >= 12000) {
            stop();
            return;
          }
          frames.push([now - prev, calls, triangles, work]);
          prev = now;
        };
        const settle = async (landed: boolean) => {
          for (;;) {
            guard();
            const a = forge.adaptiveReading();
            if (a.failed || a.stream?.failures || performance.now() > deadline) throw Error("Loading failed");
            if (!a.busy && (!landed || (a.focus && Math.hypot(a.focus.x - x, a.focus.z - z) < 9 && inPlace()))) return;
            await wait(60);
          }
        };
        await settle(false);
        if (!(await forge.benchmarkLanding(x, z, yaw, valid))) throw Error("Landing unavailable");
        await wait(450);
        await settle(true);
        measuring = true;
        await wait(250);
        guard();
        const split = frames.length;
        forge.testClock.gpu.take();
        log?.start(name);
        // In short steps, so Stop and an interruption end it at once rather than after the view.
        for (let left = seconds * 1000, from = performance.now(); left > 0; left = seconds * 1000 - (performance.now() - from)) {
          await wait(Math.min(100, left));
          guard();
        }
        log?.end(name);
        forge.benchmarkFrame = undefined;
        const a = forge.adaptiveReading();
        if (a.busy || a.failed || a.stream?.failures || !inPlace()) throw Error("View changed");
        rows.push(sampleView(name, frames, split));
        readings.push(viewRow(name, frames, split, forge.testClock.gpu.take()));
      }
      const readout: Readout = {
        kind: "forge-readout",
        version: 1,
        test: "bellwater640",
        mapName: "bellwater640",
        build: short(build),
        map: short(forge.root),
        session: sessionOf(true),
        // Views actually rendered (the kit's XR camera holds one per view).
        eyes: xr?.getCamera?.()?.cameras?.length || 2,
        hz,
        hzSource: refreshSource === "unknown" ? null : refreshSource,
        level,
        reach: hold?.reach ?? null,
        warmupS,
        seconds,
        rows: readings,
      };
      lines = { verdict: verdictLine(readout), worst: worstLine(readings), views: readings.map(viewLine), identity: identityLine(readout, !!hold) };
      result = {
        version: 1,
        route: "bellwater640-1",
        device: "quest_3s",
        profile: "quest3s-default",
        build,
        hz,
        refreshSource,
        seconds,
        rows,
        // The shape agreed with BitPulse (test-readout.ts), beside the older fields compare.mjs reads.
        // Run & send doesn't hold the governor, so its file carries no readout.
        ...(hold ? { readout } : {}),
      };
      log?.result(readout);
      status = "9 views complete · Save JSON in View";
      if (send && sample && hz && refreshSource !== "unknown" && valid()) {
        pending = { body: comparisonReport(build, hz, refreshSource, rows), sample, session };
      }
    } catch {
      result = lines = undefined;
      status = "Comparison stopped" + (view ? " at " + view : "") + " · discarded";
    } finally {
      forge.benchmarkFrame = undefined;
      forge.testClock.gpu.stop();
      hold?.release();
      if (send) {
        forge.blockout.planting.lowPoly = simple;
        if (restoreMonitor && xr?.getSession() === session && !monitor.active) monitor.toggle();
        if (switched && original && xr?.getSession() === session) {
          try {
            await session.updateTargetFrameRate(original);
          } catch {
            controls.say("Check the headset refresh setting.");
          }
        }
        if (pending && current()) await deliver();
        else if (pending) {
          pending = undefined;
          result = lines = undefined;
          status = "Comparison interrupted · discarded";
        }
      }
      document.removeEventListener("visibilitychange", hide);
      session.removeEventListener("visibilitychange", stop);
      session.removeEventListener("end", stop);
      running = false;
      controls.add();
      controls.say(status);
    }
  }
  const section = "view";
  const canSend = () => available() && confirm === "send" && !result && !running && permitted(forge.performanceSample);
  const compare = "forge-compare";
  controls.addSection?.({ id: compare, label: "Quest test", icon: "vr" });
  function open() {
    if (!available()) {
      controls.say("Enter VR on Quest 3S and finish any active report first.");
      return;
    }
    if (!running && !result) {
      confirm = "send";
      status = "";
      controls.add();
    }
    controls.signal("show:" + (result || running ? section : compare));
  }
  if (forge.displays) forge.displays.comparison = open;
  const prompt = () => confirm !== "send" || !available() || running || !!result;
  const notice = [
    "Bellwater 640 m · 9 automatic jumps and turns. Stay still and look ahead. Open menu to cancel.",
    "Run & send uses detailed trees, hides the monitor and requests 72 Hz if supported. Restores settings afterward.",
    "Sends this build, Quest 3S, Hz, frame timings, slow frames, draws and triangles per view to the private BitPulse operator.",
    "Cloudflare sees IP. Encrypted for 167 hours plus up to 30 days in backups. No identity or tracked position.",
  ];
  const retry = () =>
    !!pending &&
    !running &&
    !request &&
    available() &&
    permitted(pending.sample) &&
    pending.session === xr?.getSession();

  controls.add(
    {
      id: "forge-route-quick",
      section,
      icon: "vr",
      label: "Quest 3S · BitPulse comparison",
      hidden: () => !available() || running || !!result,
      act: open,
    },
    ...notice.map((label, i) => ({
      id: "forge-route-about-" + i,
      section: compare,
      kind: "line" as const,
      label,
      hidden: prompt,
      act() {},
    })),
    {
      id: "forge-route-send",
      section: compare,
      hidden: () => !canSend(),
      label: () => (refresh() ? "Quest 3S · Run & send" : "I confirm 72 Hz · Run & send"),
      act() {
        if (canSend()) void start(!refresh(), true);
      },
    },
    {
      id: "forge-route-private",
      section: compare,
      kind: "line",
      hidden: () => prompt() || canSend(),
      label: "Sharing unavailable in this session. Compare locally in View.",
      act() {},
    },
    {
      id: "forge-route-cancel",
      section: compare,
      label: "Cancel",
      hidden: prompt,
      act() {
        confirm = undefined;
        controls.add();
        kit.closeEditor?.();
      },
    },
    {
      id: "forge-route-retry",
      section,
      label: "Retry sending comparison",
      hidden: () => !retry(),
      async act() {
        if (!retry()) return;
        running = true;
        try {
          await deliver();
        } finally {
          running = false;
          controls.add();
          controls.say(status);
        }
      },
    },
    {
      id: "forge-route",
      section,
      hidden: () => !available() || !!result,
      label: () =>
        running ? "Stop comparison" : confirm === "local" ? "Cancel comparison" : "Quest 3S · Compare locally",
      act() {
        if (running) stop();
        else {
          confirm = confirm === "local" ? undefined : "local";
          status = "";
          controls.add();
        }
      },
    },
    {
      id: "forge-route-profile",
      section,
      kind: "line",
      hidden: () => !available() || confirm !== "local" || !lowPoly(),
      label: "For a matching comparison, turn off Low-poly trees in Travel.",
      act() {},
    },
    {
      id: "forge-route-notice",
      section,
      kind: "line",
      hidden: () => !available() || confirm !== "local" || lowPoly(),
      label:
        "9 automatic teleports with turns. About 90 seconds. Stay still and look ahead. Open menu to stop. Local timings and draw counts only.",
      act() {},
    },
    {
      id: "forge-route-start",
      section,
      hidden: () => !available() || confirm !== "local" || lowPoly(),
      label: () => (refresh() ? "Start on Quest 3S · " + refresh() + " Hz" : "Start · Unknown Hz, no estimate"),
      act: () => {
        void start();
      },
    },
    {
      id: "forge-route-start72",
      section,
      hidden: () => !available() || confirm !== "local" || lowPoly() || refresh() !== null,
      label: "I confirm 72 Hz · Start",
      act: () => {
        void start(true);
      },
    },
    {
      id: "forge-route-status",
      section,
      kind: "line",
      hidden: () => !status || running,
      label: () => status,
      act() {},
    },
    {
      id: "forge-route-verdict",
      section,
      kind: "line",
      hidden: () => !lines || !result || running,
      label: () => lines?.verdict ?? "",
      act() {},
    },
    {
      id: "forge-route-worst",
      section,
      kind: "line",
      hidden: () => !lines || !result || running,
      label: () => lines?.worst ?? "",
      act() {},
    },
    ...route.map(([name], i) => ({
      id: "forge-route-view-" + i,
      section,
      kind: "line" as const,
      hidden: () => !lines?.views[i] || !result || running,
      label: () => lines?.views[i] ?? name,
      act() {},
    })),
    {
      id: "forge-route-identity",
      section,
      kind: "line",
      hidden: () => !lines || !result || running,
      label: () => lines?.identity ?? "",
      act() {},
    },
    {
      id: "forge-route-save",
      section,
      hidden: () => !result || running,
      label: "Save comparison JSON",
      act() {
        if (result) save(result, "forge-quest3s-640.json");
      },
    },
    {
      id: "forge-route-discard",
      section,
      hidden: () => !result || running,
      label: "Discard comparison",
      act() {
        if (running) return;
        pending = undefined;
        result = lines = undefined;
        status = "";
        controls.add();
      },
    },
  );
  return () => running;
}
