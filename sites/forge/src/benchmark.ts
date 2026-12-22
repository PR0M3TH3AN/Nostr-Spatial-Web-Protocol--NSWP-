import { sampleView } from "./scene-benchmark.js";
export { sampleView };
import { chipLine, DrawnRun, drawnLine, knownRate, SpeedShare, visitLine, watchVR } from "./speed-report.js";
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import stops from "./benchmark-route.json";
import {
  ask72, holdDetail, identityLine, pacedLine, perfLog, refreshCounts, readoutRow, sessionOf, short, verdictLine, viewLine, worstLine, type Readout, type ReadoutRow,
} from "./test-readout.js";

// Six seconds a view: a browser that can read the graphics chip does so once a second.
const seconds = 6;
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
export function installBenchmark(
  kit: WorldKit,
  forge: Forge,
  sharing: () => boolean,
  save: (data: object, name: string) => void,
) {
  const xr = kit.editorXR?.();
  const { controls } = kit;
  watchVR(xr);
  const share = new SpeedShare(kit, forge);
  let confirm = false;
  let running = false,
    status = "",
    result: ((device: string) => object) | undefined,
    // The wrist readout of the finished run: the answer, the worst view, one row per view, and where it ran.
    lines: { verdict: string; worst: string; views: string[]; identity: string; drawn: string; chip: string; paced: string; visit: string } | undefined,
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
  const stop = () => {
    if (running) aborted = true;
  };
  const hide = () => {
    if (document.hidden) stop();
  };
  function refresh() {
    const hz = xr?.getSession()?.frameRate;
    return hz && Number.isFinite(hz) && hz > 0 && hz <= 500 ? hz : null;
  }
  async function start() {
    const session = xr?.getSession(),
      stream = forge.stream,
      build = runningBuild();
    const sample = forge.performanceSample;
    if (!available() || !session || running || !confirm || !build || result) return;
    confirm = false;
    running = true;
    aborted = false;
    lines = undefined;
    let hold: ReturnType<typeof holdDetail> | undefined;
    forge.testClock.gpu.stop();
    const simple = lowPoly(),
      monitor = kit.monitor;
    const restoreMonitor = !!monitor?.active;
    let restoreRate: Awaited<ReturnType<typeof ask72>>;
    const current = () =>
      !aborted &&
      !document.hidden &&
      available() &&
      sample === forge.performanceSample &&
      stream === forge.stream &&
      xr?.getSession() === session &&
      (!session.visibilityState || session.visibilityState === "visible") &&
      !kit.editingBlocked?.() &&
      !kit.crossingActive?.();
    let view = "", drawn: DrawnRun | undefined;
    try {
      // The whole route at full detail, as "Test this map" does, with nothing else drawn: every run measures the same thing.
      hold = holdDetail(forge.frameBudget, stream?.pressure, () => forge.widenDetail());
      const level = hold.level;
      controls.add();
      kit.closeEditor?.();
      document.addEventListener("visibilitychange", hide);
      session.addEventListener("visibilitychange", stop);
      session.addEventListener("end", stop);
      forge.blockout.planting.lowPoly = false;
      if (restoreMonitor) monitor!.stop();
      restoreRate = await ask72(session);
      await wait(450);
      if (!current() || lowPoly()) throw Error("Interrupted");
      const reported = refresh();
      const valid = () => current() && !lowPoly() && refresh() === reported;
      const guard = () => {
        if (!valid()) throw Error("Interrupted");
      };
      const log = perfLog(sessionOf(true));
      drawn = new DrawnRun(xr, forge.tileSmoothing);
      const rows: Row[] = [],
        readings: ReadoutRow[] = [],
        gaps: number[][] = [];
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
        log.start(name);
        drawn.start(seconds);
        // In short steps, so Stop and an interruption end it at once rather than after the view.
        for (let left = seconds * 1000, from = performance.now(); left > 0; left = seconds * 1000 - (performance.now() - from)) {
          await wait(Math.min(100, left));
          guard();
        }
        log.end(name);
        forge.benchmarkFrame = undefined;
        const a = forge.adaptiveReading();
        if (a.busy || a.failed || a.stream?.failures || !inPlace()) throw Error("View changed");
        rows.push(sampleView(name, frames, split));
        readings.push(viewRow(name, frames, split, forge.testClock.gpu.take()));
        gaps.push(frames.slice(split).map((f) => f[0]));
        await drawn.read();
        guard();
      }
      await drawn.end();
      guard();
      const { rows: measured, more } = drawn.finish(readings);
      // A rate worked out from the frames is said to be that, and never stands in for one the headset reported.
      const { hz, hzSource } = knownRate(reported, gaps, sessionOf(true));
      measured.forEach((r, i) => { r.refreshes = refreshCounts(gaps[i], hz); });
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
        hzSource,
        level,
        reach: hold.reach,
        warmupS,
        seconds,
        rows: measured,
      };
      lines = {
        verdict: verdictLine(readout), worst: worstLine(measured), views: measured.map(viewLine), identity: identityLine(readout),
        drawn: drawnLine(more), chip: chipLine(measured, more), paced: pacedLine(measured), visit: visitLine(more),
      };
      result = (device) => ({
        version: 1,
        route: "bellwater640-1",
        // compare.mjs pairs Quest 3S files only, so a file says so only where the person did.
        device: device === "desktop" || device === "quest_3s" ? device : "unspecified",
        profile: "quest3s-default",
        build,
        hz,
        refreshSource: hzSource ?? "unknown",
        seconds,
        rows,
        // The shape agreed with BitPulse (test-readout.ts), beside the older fields compare.mjs reads.
        readout,
        // Every figure the browser gave for the headset, as it came: what to look at if BitPulse turns a report away.
        ...(more.load && { load: more.load }),
      });
      share.offer(readout, more, sample);
      log.result(readout);
      status = lines.verdict;
    } catch {
      result = lines = undefined;
      status = "Speed test stopped" + (view ? " at " + view : "") + " · discarded";
    } finally {
      void drawn?.end();
      forge.benchmarkFrame = undefined;
      forge.testClock.gpu.stop();
      hold?.release();
      forge.blockout.planting.lowPoly = simple;
      if (restoreMonitor && xr?.getSession() === session && !monitor!.active) monitor!.toggle();
      if (restoreRate && xr?.getSession() === session) {
        try {
          await restoreRate();
        } catch {
          controls.say("Check the headset refresh setting.");
        }
      }
      document.removeEventListener("visibilitychange", hide);
      session.removeEventListener("visibilitychange", stop);
      session.removeEventListener("end", stop);
      running = false;
      controls.add();
      if (!forge.resultPanel?.()) controls.say(status);
      if (result) controls.signal("show:" + compare);
    }
  }
  const compare = "forge-compare";
  controls.addSection?.({ id: compare, label: "Speed test", icon: "vr" });
  function open() {
    if (!available()) {
      controls.say("Enter VR and finish any other test first.");
      return;
    }
    if (!result) {
      confirm = true;
      status = "";
      controls.add();
    }
    controls.signal("show:" + compare);
  }
  if (forge.displays) forge.displays.comparison = () => (running ? undefined : open());
  const prompt = () => !confirm || !available() || running || !!result;
  const unread = () => !lines || !result || running;
  const row = (id: string, label: () => string) => ({
    id: "forge-route-" + id, section: compare, kind: "line" as const, label, hidden: () => unread() || !label(), act() {},
  });
  const notice = [
    "Nine automatic jumps and turns, about 90 seconds. Stay still and look ahead. Open the menu to stop.",
    "Uses detailed trees and asks for 72 Hz. Your settings come back afterwards.",
    "Nothing is sent. You see the result first, and choose.",
  ];

  controls.add(
    {
      id: "forge-route",
      section: "view",
      icon: "vr",
      hidden: () => !available() && !result,
      label: () => (running ? "Stop speed test" : result ? "Speed test · your result" : "Speed test · nine views"),
      act() {
        if (running) stop();
        else if (result) controls.signal("show:" + compare);
        else open();
      },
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
      id: "forge-route-start",
      section: compare,
      hidden: prompt,
      label: "Start",
      act: () => {
        void start();
      },
    },
    {
      id: "forge-route-cancel",
      section: compare,
      label: "Cancel",
      hidden: prompt,
      act() {
        confirm = false;
        controls.add();
        kit.closeEditor?.();
      },
    },
    {
      id: "forge-route-status",
      section: "view",
      kind: "line",
      hidden: () => !status || running || !!result,
      label: () => status,
      act() {},
    },
    row("verdict", () => lines?.verdict ?? ""),
    row("worst", () => lines?.worst ?? ""),
    ...share.rows(compare, "forge-route", unread),
    ...route.map(([name], i) => row("view-" + i, () => lines?.views[i] ?? name)),
    row("paced", () => lines?.paced ?? ""),
    row("chip", () => lines?.chip ?? ""),
    row("drawn", () => lines?.drawn ?? ""),
    row("visit", () => lines?.visit ?? ""),
    row("identity", () => lines?.identity ?? ""),
    {
      id: "forge-route-save",
      section: compare,
      hidden: unread,
      label: "Save as a file",
      act() {
        if (result) save(result(share.ran({ readout: { session: sessionOf(true) }, when: new Date() }).device), "forge-quest3s-640.json");
      },
    },
    {
      id: "forge-route-discard",
      section: compare,
      hidden: unread,
      label: "Clear this result",
      act() {
        share.clear();
        result = lines = undefined;
        status = "";
        controls.add();
      },
    },
  );
  /** Running keeps the other tests off. Its result also hides the 30-second sample, which is easily read as its answer. */
  return { running: () => running, showing: () => running || !!result };
}
