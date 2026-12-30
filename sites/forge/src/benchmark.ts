import { sampleView } from "./scene-benchmark.js";
export { sampleView };
import { AddedLoad, disturbedLine, findLoops, fixedLoops, keepLoad, lastLoad, loadSteps, loadTest, loadViews, partsLine, stepsLines, stepsVerdict, vrLine, type Steps } from "./added-load.js";
import { inBitBrowser } from "./ran.js";
import { groundIs, groundLast, orderLines, orderS, ordersSent, orderSteps, orderVerdict, orderViews, threeWays, waysLines, waysS, waysSent, waysVerdict, type OrderStep, type Way } from "./ground-order.js";
import { changedSince, drawFull, drawsSmall, sizeLines, sizes, sizeS, sizeSent, sizeVerdict, sizeViews, type SizePart } from "./size-test.js";
import { carry } from "./carried-test.js";
import { costSaves, costLines, costPages, costS, costsChanged, costSent, costVerdict, type CostPart } from "./costs.js";
import { CostSwitches } from "./cost-switches.js";
import { lateness, shadeSteps, shadowLines, shadowPages, shadowS, shadowsChanged, shadowsSent, shadowVerdict, type ShadowPart } from "./shadow-test.js";
import { askS, chipLine, DrawnRun, drawnLine, drawnNow, graphicsFigures, graphicsTime, knownRate, SpeedShare, timesGraphics, visitLine, watchVR } from "./speed-report.js";
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { openForgePage } from "./opening.js";
import { hasDevWorld } from "./dev-list.js";
import { backToForge, DEV_WORLD } from "./dev-way.js";
import { goesWhere, shareSwitch } from "./share-tests.js";
import { outboxRows } from "./outbox.js";
import { isTestMap, testMaps } from "./test-maps.js";
import { testSettings, type TestSettings } from "./test-settings.js";
import {
  emulatedXR, identityLine, pacedLine, perfLog, refreshCounts, readoutRow, sessionOf, short, verdictLine, viewLine, worstLine, type Readout, type ReadoutRow,
} from "./test-readout.js";

// Six seconds a view: a browser that can read the graphics chip does so once a second.
const viewS = 6;
/** The added-load test: a step's seconds, and how long a change of load is left to settle before it counts. */
const stepS = 5, settleS = 1;
/** "What costs what": how much the heavy wall takes, well over the 5 ms it must reach, also at a slower clock. */
const wallMs = 10;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Row = ReturnType<typeof sampleView>;
// Discarded before each view: 450 ms after landing, then 250 ms once
// loading is idle and the head is in place (that wait itself varies).
const warmupS = 0.7;
const cannotTime = "This browser can't time graphics. Use BitBrowser", nothingCame = "No graphics times came. Close other panels, then start again";
/** Before a test that is about graphics time: does it come at all? A reading can go missing once, so it is asked for twice. */
async function graphicsCome() {
  if (emulatedXR()) return;
  if (!timesGraphics()) throw Error(cannotTime);
  if (await graphicsTime(askS) === null && await graphicsTime(askS) === null) throw Error(nothingCame);
}
/** One view's frames ([interval, calls, triangles, app work]) as the shared readout's row. */
export function viewRow(name: string, frames: number[][], split: number, gpuMs: number | null): ReadoutRow {
  const steady = frames.slice(split);
  const column = (k: number) => steady.map((f) => f[k] ?? NaN);
  return {
    ...readoutRow(name, column(0), column(1), column(2), column(3), gpuMs),
    transitionPeakMs: sampleView(name, frames, split).transitionPeakMs,
  };
}
/** The same where nothing may be drawn at all: a frame without a draw is no fault there, and stays the nothing it was. */
export function bareRow(name: string, frames: number[][], split: number): ReadoutRow {
  const steady = frames.slice(split), middle = (k: number) => steady.map((f) => f[k] ?? 0).sort((a, b) => a - b)[Math.floor(steady.length / 2)] ?? 0;
  return { ...viewRow(name, frames.map(([gap, calls, triangles, work]) => [gap!, calls || 1, triangles || 1, work!]), split, null), calls: middle(1), triangles: middle(2) };
}
// These full-size pages can run in the same XR session. A smaller framebuffer
// needs a new session, so never submit these pages as the four-page v10 test.
type Automatic = {
  signal: AbortSignal;
  order?: boolean;
  shadows?: ShadowPart[];
  costPage?: 0 | 2 | 3;
};

export function installBenchmark(
  kit: WorldKit,
  forge: Forge,
  sharing: () => boolean,
  save: (data: object, name: string) => void,
  automatic?: Automatic,
) {
  const xr = kit.editorXR?.();
  const { controls } = kit;
  watchVR(xr);
  const share = new SpeedShare(kit, forge);
  // Which test waits for Start, and whether the one under way or just finished is the added-load test.
  let confirm = false, loaded = false;
  // Or the test of three drawing orders, which has a report of its own.
  let ordering = false;
  // Or one part of the smaller-picture test: what the pages before this one measured.
  let sizing: SizePart[] | undefined;
  // Or one page of "What costs what", in the same way.
  let costing: CostPart[] | undefined;
  // Or one page of the test of the sun's shadows.
  let shading: ShadowPart[] | undefined;
  const name = () => (shading ? "Sun shadows" : costing ? "What costs what" : sizing ? "Smaller-picture test" : ordering ? "Drawing order" : loaded ? "Added-load test" : "Speed test");
  // The added-load test's choice to draw what the last run drew, and that load where it still fits.
  let same = false;
  const where = () => ({ build: runningBuild() ?? "", map: short(forge.root), device: share.ran({ readout: { session: sessionOf(true) }, when: new Date() }).device });
  const last = () => (loaded ? lastLoad(where()) : null);
  let running = false,
    status = "",
    result: ((device: string) => object) | undefined,
    // The wrist readout of the finished run: the answer, the worst view, one row per view, and where it ran.
    lines: { verdict: string; worst: string; views: string[]; identity: string; drawn: string; chip: string; paced: string; visit: string; vr?: string; parts?: string; disturbed?: string; same?: string; orders?: string[] } | undefined,
    aborted = false;
  /** The map this page tests: its views, and the names its result goes by. */
  const map = () => { const test = forge.performanceSample?.test; return isTestMap(test) ? test : undefined; };
  const available = () =>
    !!xr?.isPresenting &&
    !!forge.stream?.bundled &&
    !forge.sceneFrame &&
    (forge.published || !!automatic && forge.playing) &&
    !forge.team?.active &&
    !!map() &&
    // Part two's page draws a smaller picture: nothing else is measured there.
    (!drawsSmall() || !!sizing || !!costing) &&
    !sharing();
  let switches: CostSwitches | undefined;
  let lent: TestSettings | undefined, returning: Promise<void> | undefined;
  const stop = () => {
    if (running && !aborted) {
      aborted = true;
      // A blank or synthetic frame also masks the wrist. Release it now,
      // before the next render, even if a timed pass is still unwinding.
      switches?.set("usual");
      forge.benchmarkFrame = undefined;
      returning = lent?.release();
    }
  };
  const hide = () => {
    if (automatic ? forge.unseen : document.hidden) stop();
  };
  function refresh() {
    const hz = xr?.getSession()?.frameRate;
    return hz && Number.isFinite(hz) && hz > 0 && hz <= 500 ? hz : null;
  }
  let nextShadows: ShadowPart[] | undefined, localCost: string | undefined;
  async function start() {
    const session = xr?.getSession(),
      stream = forge.stream,
      build = runningBuild();
    const sample = forge.performanceSample;
    const tested = map();
    if (!available() || !tested || !session || running || !confirm || !build || result) return;
    const { stops: route, route: routeName } = testMaps[tested];
    confirm = false;
    running = true;
    forge.restGround();
    forge.testWaits = undefined;
    aborted = false;
    lines = undefined;
    const before = same ? last() : null, again = before && !before.why ? before.loops : null;
    const steps = loaded, ordered = ordering, earlier = sizing, priced = costing, shaded = shading, seconds = steps ? stepS : viewS, stops = steps ? loadViews.map((v) => route.find(([name]) => name === v)!) : route;
    let extra: AddedLoad | undefined, amount: Pick<Steps, "loops" | "loopsFrom"> | undefined;
    returning = undefined;
    forge.testClock.gpu.stop();
    const current = () =>
      !aborted && !automatic?.signal.aborted &&
      !(automatic ? forge.unseen : document.hidden) &&
      available() &&
      sample === forge.performanceSample &&
      stream === forge.stream &&
      xr?.getSession() === session &&
      (!session.visibilityState || session.visibilityState === "visible") &&
      !kit.editingBlocked?.() &&
      !kit.crossingActive?.();
    let view = "", drawn: DrawnRun | undefined, onward: SizePart[] | CostPart[] | ShadowPart[] | undefined;
    try {
      // The whole route at full detail and with the tests' own settings: every run measures the same thing.
      const settings = lent = testSettings(kit, forge), { level, reach } = settings;
      controls.add();
      kit.closeEditor?.();
      document.addEventListener("visibilitychange", hide);
      session.addEventListener("visibilitychange", stop);
      session.addEventListener("end", stop);
      automatic?.signal.addEventListener("abort",stop,{once:true});
      await settings.rate();
      await wait(450);
      if (!current() || !settings.same()) throw Error("Interrupted");
      const reported = refresh();
      const valid = () => current() && settings.same() && refresh() === reported;
      const guard = () => {
        if (!valid()) throw Error("Interrupted");
      };
      const log = perfLog(sessionOf(true));
      if (steps) extra = new AddedLoad(kit.scene, forge.testClock);
      else drawn = new DrawnRun(xr, forge.tileSmoothing);
      const rows: Row[] = [],
        readings: ReadoutRow[] = [],
        mirrored: number[] = [],
        gaps: number[][] = [];
      /** Lands and waits until all is still. `restart` counts frames anew, `pass` ends at once when anything interrupts. */
      const stand = async (x: number, z: number, yaw: number, limit: number) => {
        const frames: number[][] = [];
        let prev = 0,
          measuring = false;
        const inPlace = () => Math.hypot(kit.head.x - x, kit.head.z - z) <= 1;
        const deadline = performance.now() + limit;
        const restart = () => {
          frames.length = 0;
          prev = performance.now();
          forge.benchmarkFrame = (now, calls, triangles, work) => {
            if (!valid() || (measuring && !inPlace()) || frames.length >= 12000) {
              stop();
              return;
            }
            frames.push([now - prev, calls, triangles, work]);
            prev = now;
          };
        };
        restart();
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
        // In short steps, so Stop and an interruption end it at once rather than after the view.
        const pass = async (s: number) => {
          for (let left = s * 1000, from = performance.now(); left > 0; left = s * 1000 - (performance.now() - from)) {
            await wait(Math.min(100, left));
            guard();
          }
        };
        const still = () => {
          const a = forge.adaptiveReading();
          if (a.busy || a.failed || a.stream?.failures || !inPlace()) throw Error("View changed");
        };
        return { frames, restart, settle, pass, still };
      };
      /** One counted step where they stand. `run` reads the headset, where it isn't done yet. */
      const count = async (place: string, { frames, restart, settle, pass, still }: Awaited<ReturnType<typeof stand>>, s: number, run?: DrawnRun, unchanged = () => true, bare = false) => {
        restart();
        await pass(settleS);
        await settle(true);
        const split = frames.length;
        forge.testClock.gpu.take();
        // The browser has one reading open at a time, so the run's own is the step's as well.
        const asked = run ? run.start(s) : graphicsFigures(s);
        await pass(s);
        forge.benchmarkFrame = undefined;
        still();
        if (!unchanged()) throw Error("Drawing changed");
        const own = forge.testClock.gpu.take(), told = run ? (await run.read(), run.chip) : await asked, seen = bare ? bareRow(place, frames, split) : viewRow(place, frames, split, null);
        guard();
        gaps.push(frames.slice(split).map((f) => f[0]));
        return { frames: seen.frames, calls: seen.calls, triangles: seen.triangles, gpuMs: told ? told.gpuMs : emulatedXR() ? own : null, MHz: told?.MHz ?? null, busy: told?.busy ?? null, seconds: told?.seconds ?? null };
      };
      /** Both places in each of these orders, and today's order again after, whatever happened. */
      const compareOrders = async (ways: readonly Way[], s: number, run?: DrawnRun) => {
        const list: OrderStep[] = [], picture = JSON.stringify(drawnNow(xr));
        try {
          for (const [place, x, z, yaw] of orderViews) {
            view = place;
            const at = await stand(x, z, yaw, 120000);
            for (const { last, far } of ways) {
              groundLast(kit.scene, last, far);
              const step = await count(place, at, s, run, () => groundIs(kit.scene, last, far) && JSON.stringify(drawnNow(xr)) === picture);
              list.push({ place, last, ...(far && { far }), ...step });
            }
          }
          return list;
        } finally {
          groundLast(kit.scene, false);
        }
      };
      if (priced) {
        await graphicsCome();
        const page = costPages[automatic?.costPage ?? priced.length]!, list: CostPart["steps"] = [], ranIn = sessionOf(true),
          // Two calls apart lies a whole picture, whoever is called first. A headset taken off draws none: then the guard ends it.
          frame = () => Promise.race([wait(2000).then(guard), new Promise<void>((r) => { session.requestAnimationFrame(() => session.requestAnimationFrame(() => r())); })]);
        switches = new CostSwitches((m) => forge.programOf(m), kit.scene, () => forge.blockout.seaM ?? -1000);
        for (const { place, steps } of page.stops) {
          const [, x, z, yaw] = route.find(([n]) => n === place)!;
          view = place;
          const spot = await stand(x, z, yaw, 120000);
          await switches.prepare(steps, async () => { guard(); await frame(); guard(); });
          let loops = 0;
          for (const what of steps) {
            guard();
            switches.set(what);
            view = place + ", " + what;
            kit.note("forge-cost", list.length + 1 + ". " + view);
            if (what === "wall" && !loops) {
              const measure = async (n: number) => {
                switches!.heavy(n);
                await spot.pass(settleS);
                forge.testClock.gpu.take();
                const [told] = await Promise.all([graphicsTime(askS), spot.pass(askS)]), own = forge.testClock.gpu.take();
                guard();
                return told ?? own;
              };
              try { loops = await findLoops(measure, 64, undefined, wallMs); } catch (error) { guard(); if (!emulatedXR()) throw error; loops = 64; }
              switches.heavy(loops);
            }
            let held = true as boolean;
            const { busy: _, ...step } = await count(place, spot, costS(what), drawn, () => (held = switches!.inPlace(what), true), what === "hidden");
            // Time and clock of the same seconds: the two are multiplied.
            list.push({ place, what, ...step, ...(!emulatedXR() && (drawn!.paired ?? { gpuMs: null, MHz: null, seconds: null })), ...(!held && { out: true as const }) });
          }
          switches.set("usual");
        }
        await drawn!.end();
        guard();
        const { more } = drawn!.finish([]), overlap = drawn!.overlap;
        const part: CostPart = { build, map: forge.root ?? "", session: ranIn, level, reach, timed: more.graphics === "bitbrowser", drawn: more.drawn, visit: more.visit, overlap, shadows: forge.blockout.atmosphere.shadowsShown(), steps: list };
        if (automatic) {
          const names = { ground:"Ground", plants:"Trees", wall:"Wall", leaves:"Leaves", sea:"Sea" };
          localCost = page.stops.flatMap(({place,steps}) => [...new Set(steps)].flatMap(what => {
            if (!(what in names)) return [];
            const saving = costSaves(part,place,what);
            return [names[what as keyof typeof names] + " " + (typeof saving === "string" ? saving : saving.ms.toFixed(1) + " ms saved")];
          })).join(" · ");
          return;
        }
        const changed = costsChanged(priced, part), parts = [...priced, part];
        view = "";
        if (changed) throw Error("Between the parts " + changed);
        if (parts.length < costPages.length) {
          onward = parts;
          status = "Part " + parts.length + " of " + costPages.length + " is done. The next one opens by itself" + (costPages[parts.length]!.size < 1 ? " and looks blurrier on purpose." : ".");
          return;
        }
        const ran = { build: short(build), map: short(parts[0]!.map), session: ranIn, eyes: xr?.getCamera?.()?.cameras?.length || 2, ...knownRate(reported, gaps, ranIn), level };
        lines = {
          verdict: (emulatedXR() ? "Not a real headset, so this says nothing about one. " : "") + costVerdict(parts), worst: "", views: [], orders: costLines(parts),
          identity: identityLine(ran), drawn: drawnLine(more), chip: "", paced: "", visit: visitLine({ ...more, visit: parts[0]!.visit }),
          ...(!costSent(parts) && { disturbed: "Nothing is sent: BitBrowser's graphics times are missing. You can save it as a file." }),
        };
        // The load belongs to the last page, and says whether it was plugged in, how warm and how full.
        result = (device) => ({ kind: "forge-what-costs-what", version: 1, device, ...ran, build, warmupS: settleS, load: more.load, parts });
        const readout: Readout = { kind: "forge-readout", version: 1, settings: settings.word, water: settings.water, test: "bellwater640", mapName: "bellwater640", ...ran, reach, warmupS: settleS, seconds: costS("usual"), rows: [] };
        share.offer(readout, more, sample, lines.verdict, undefined, undefined, parts);
        log.result(readout);
        status = lines.verdict;
        return;
      }
      if (shaded) {
        await graphicsCome();
        const air = forge.blockout.atmosphere, page = shadowPages[shaded.length]!, list: ShadowPart["steps"] = [], ranIn = sessionOf(true);
        for (const place of page.places) {
          const [, x, z, yaw] = route.find(([n]) => n === place)!;
          view = place;
          const spot = await stand(x, z, yaw, 120000);
          // Both kinds of picture once before anything counts: with the shadows, every material needs a program of its own.
          for (const on of [true, false]) { settings.sun(on); await spot.pass(1); await spot.settle(true); }
          for (const what of shadeSteps) {
            guard();
            const on = what !== "off";
            settings.sun(on);
            view = place + ", " + what;
            kit.note("forge-shadows", list.length + 1 + ". " + view);
            let held = true as boolean, beat = 0;
            await spot.pass(.2);
            const watch = setInterval(() => {
              if (air.shadowsDrawn() !== on) held = false;
              // As a walk does it, only more often: about every 12 metres there.
              if (what === "redrawn" && ++beat % 4 === 0) air.invalidate();
            }, 250);
            let step: Awaited<ReturnType<typeof count>>;
            try { step = await count(place, spot, shadowS, drawn); } finally { clearInterval(watch); }
            // Time and clock of the same seconds: the two are multiplied.
            const { busy: _, ...told } = step;
            list.push({ place, shade: what, ...told, ...lateness(gaps.at(-1)!, reported), ...(!emulatedXR() && (drawn!.paired ?? { gpuMs: null, MHz: null, seconds: null })), ...(!held && { out: true as const }) });
          }
          settings.sun(false);
        }
        await drawn!.end();
        guard();
        const { more } = drawn!.finish([]), overlap = drawn!.overlap;
        const part: ShadowPart = { build, map: forge.root ?? "", session: ranIn, level, reach, timed: more.graphics === "bitbrowser", drawn: more.drawn, visit: more.visit, overlap, hz: reported, steps: list };
        const changed = shadowsChanged(shaded, part), parts = [...shaded, part];
        view = "";
        if (changed) throw Error("Between the parts " + changed);
        if (parts.length < shadowPages.length) {
          if (automatic) { nextShadows = parts; return; }
          onward = parts;
          status = "Part " + parts.length + " of " + shadowPages.length + " is done. The next one opens by itself.";
          return;
        }
        const ran = { build: short(build), map: short(parts[0]!.map), session: ranIn, eyes: xr?.getCamera?.()?.cameras?.length || 2, ...knownRate(reported, gaps, ranIn), level };
        lines = {
          verdict: (emulatedXR() ? "Not a real headset, so this says nothing about one. " : "") + shadowVerdict(parts), worst: "", views: [], orders: shadowLines(parts),
          identity: identityLine(ran), drawn: drawnLine(more), chip: "", paced: "", visit: visitLine({ ...more, visit: parts[0]!.visit }),
          ...(!shadowsSent(parts) && { disturbed: "Nothing is sent: BitBrowser's graphics times are missing. You can save it as a file." }),
        };
        result = (device) => ({ kind: "forge-sun-shadows", version: 1, device, ...ran, build, seconds: shadowS, warmupS: settleS, load: more.load, parts });
        const readout: Readout = { kind: "forge-readout", version: 1, settings: settings.word, water: settings.water, test: "bellwater640", mapName: "bellwater640", ...ran, reach, warmupS: settleS, seconds: shadowS, rows: [] };
        share.offer(readout, more, sample, lines.verdict, undefined, undefined, undefined, parts);
        log.result(readout);
        status = lines.verdict;
        return;
      }
      if (earlier) {
        await graphicsCome();
        const steps: SizePart["steps"] = [], session = sessionOf(true);
        for (const place of sizeViews) {
          const [, x, z, yaw] = route.find(([n]) => n === place)!;
          view = place;
          const { busy: _, ...step } = await count(place, await stand(x, z, yaw, 120000), sizeS, drawn);
          steps.push({ place, ...step });
        }
        await drawn!.end();
        guard();
        const { more } = drawn!.finish([]), overlap = drawn!.overlap;
        const part: SizePart = { build, map: forge.root ?? "", session, level, reach, timed: more.graphics === "bitbrowser", drawn: more.drawn, visit: more.visit, overlap, steps };
        const changed = changedSince(earlier, part), parts = [...earlier, part];
        view = "";
        if (changed) throw Error("Between the parts " + changed);
        if (parts.length < sizes.length) {
          onward = parts;
          status = "Part " + parts.length + " of " + sizes.length + " is done. The next one opens by itself" + (parts.length === 1 ? " and looks blurrier on purpose." : ", sharp again.");
          return;
        }
        const ran = { build: short(build), map: short(forge.root), session, eyes: xr?.getCamera?.()?.cameras?.length || 2, ...knownRate(reported, gaps, session), level };
        lines = {
          verdict: (emulatedXR() ? "Not a real headset, so this says nothing about one. " : "") + sizeVerdict(parts), worst: "", views: [], orders: sizeLines(parts),
          identity: identityLine(ran), drawn: "", chip: "", paced: "", visit: visitLine({ ...more, visit: parts[0].visit }),
        };
        result = (device) => ({ kind: "forge-smaller-picture", version: 1, device, ...ran, build, seconds: sizeS, warmupS: settleS, sizes, parts });
        if (!sizeSent(parts)) lines.disturbed = "Nothing is sent: BitBrowser's graphics times are missing. You can save it as a file.";
        const readout: Readout = { kind: "forge-readout", version: 1, settings: settings.word, water: settings.water, test: tested, mapName: tested, ...ran, reach, warmupS: settleS, seconds: sizeS, rows: [] };
        share.offer(readout, more, sample, lines.verdict, undefined, parts);
        log.result(readout);
        status = lines.verdict;
        return;
      }
      if (ordered) {
        await graphicsCome();
        const list = await compareOrders(threeWays, waysS, drawn), session = sessionOf(true);
        await drawn!.end();
        guard();
        const { more } = drawn!.finish([]);
        const ran = { build: short(build), map: short(forge.root), session, eyes: xr?.getCamera?.()?.cameras?.length || 2, ...knownRate(reported, gaps, session), level };
        lines = {
          verdict: (emulatedXR() ? "Not a real headset, so this says nothing about one. " : "") + waysVerdict(list), worst: "", views: [], orders: waysLines(list),
          identity: identityLine(ran), drawn: drawnLine(more), chip: "", paced: "", visit: visitLine(more),
        };
        result = (device) => ({ kind: "forge-drawing-order", version: 1, device, ...ran, build, seconds: waysS, warmupS: settleS, ...more.drawn, load: more.load, steps: list });
        const sent = more.graphics === "bitbrowser" ? waysSent(list) : null;
        if (!sent) lines.disturbed = "Nothing is sent: this run doesn't answer the question.";
        const readout: Readout = { kind: "forge-readout", version: 1, settings: settings.word, water: settings.water, test: tested, mapName: tested, ...ran, reach, warmupS: settleS, seconds: waysS, rows: [] };
        share.offer(readout, more, sample, lines.verdict, sent);
        status = lines.verdict;
        return;
      }
      for (const [name, x, z, yaw] of stops) {
        view = name;
        const { frames, restart, settle, pass, still } = await stand(x, z, yaw, steps ? 120000 : 45000);
        const measure = async (loops: number) => {
          extra!.graphics(loops);
          await pass(settleS);
          forge.testClock.gpu.take();
          const [told] = await Promise.all([graphicsTime(askS), pass(askS)]), own = forge.testClock.gpu.take();
          guard();
          return told ?? own;
        };
        if (extra && !amount) {
          const timed = !again && await measure(0) !== null;
          if (!again && !timed && fixedLoops === null) throw Error(timesGraphics() ? nothingCame : cannotTime);
          amount = { loops: [], loopsFrom: timed ? "measured" : "fixed" };
          drawn = new DrawnRun(xr, forge.tileSmoothing, undefined, amount);
        }
        for (let step = 0; step < (steps ? loadSteps.length : 1); step++) {
          view = steps ? name + ", " + loadSteps[step] : name;
          if (steps) {
            // The speed test's views keep what came before: their row holds the landing's longest gap.
            restart();
            extra!.set(step, 0);
            if (step === 2) {
              const tries: [number, number][] = [], { loops, loopsFrom } = amount!;
              loops.push(loopsFrom === "fixed" ? again?.[loops.length] ?? fixedLoops! : await findLoops(measure, loops.at(-1), tries));
              if (tries.length) log.tries(tries);
              extra!.set(step, loops.at(-1)!);
              restart();
            }
            await pass(settleS);
            await settle(true);
          } else await wait(250);
          guard();
          const split = frames.length;
          forge.testClock.gpu.take();
          forge.testClock.takeMirrored();
          log.start(view);
          drawn!.start(seconds);
          await pass(seconds);
          log.end(view);
          forge.benchmarkFrame = undefined;
          still();
          if (!steps) rows.push(sampleView(name, frames, split));
          readings.push(viewRow(view, frames, split, forge.testClock.gpu.take()));
          mirrored.push(forge.testClock.takeMirrored() ?? 0);
          gaps.push(frames.slice(split).map((f) => f[0]));
          await drawn!.read();
          guard();
        }
        extra?.set(0, 0);
      }
      await drawn!.end();
      guard();
      const { rows: measured, more } = drawn!.finish(readings);
      // A rate worked out from the frames is said to be that, and never stands in for one the headset reported.
      const { hz, hzSource } = knownRate(reported, gaps, sessionOf(true));
      measured.forEach((r, i) => { r.refreshes = refreshCounts(gaps[i], hz); });
      const readout: Readout = {
        settings: settings.word, water: settings.water, mirrored: mirrored.reduce((a, b) => a + b, 0) / mirrored.length,
        kind: "forge-readout",
        version: 1,
        test: steps ? "steps" : tested,
        mapName: tested,
        build: short(build),
        map: short(forge.root),
        session: sessionOf(true),
        // Views actually rendered (the kit's XR camera holds one per view).
        eyes: xr?.getCamera?.()?.cameras?.length || 2,
        hz,
        hzSource,
        level,
        reach,
        warmupS: steps ? settleS : warmupS,
        seconds,
        rows: measured,
      };
      // Part two, where graphics can be timed. If it is stopped, part one still stands.
      let orders: OrderStep[] | null = null;
      const compared = !!more.steps && (more.graphics === "bitbrowser" || emulatedXR());
      if (compared)
        try {
          orders = await compareOrders(orderSteps.map((last) => ({ last })), orderS);
          more.steps!.drawOrders = ordersSent(orders);
        } catch {
          /* Said on the panel, and null in the report. */
        }
      lines = {
        ...(more.steps
          ? {
            verdict: (emulatedXR() ? "Not a real headset, so this says nothing about one. " : "") + stepsVerdict(measured), worst: "", views: stepsLines(measured), vr: vrLine(more.steps.vr),
            parts: partsLine(measured, more.steps.frameParts), disturbed: disturbedLine(measured, !emulatedXR() && inBitBrowser()),
            same: again ? "Same load as the run before, so the two can be compared." : "",
            orders: compared ? [orderVerdict(orders), ...orderLines(orders)] : [],
          }
          : { verdict: verdictLine(readout), worst: worstLine(measured), views: measured.map(viewLine) }),
        identity: identityLine(readout),
        drawn: drawnLine(more), chip: chipLine(measured, more), paced: steps ? "" : pacedLine(measured), visit: visitLine(more),
      };
      result = (device) => (more.steps ? { kind: "forge-added-load", version: 1, device, build, readout, load: more.load, ...more.steps, groundOrder: orders } : {
        version: 1,
        route: routeName,
        // compare.mjs pairs only confirmed Quest 3S files.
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
      if (more.steps) keepLoad(more.steps.loops, where());
      share.offer(readout, more, sample, lines.verdict);
      log.result(readout);
      status = lines.verdict;
    } catch (error) {
      result = lines = undefined;
      const why = error instanceof Error && /graphics|between/i.test(error.message) ? " · " + error.message : "";
      status = name() + " stopped" + (view ? " at " + view : "") + " · discarded" + why + (drawsSmall() && xr?.isPresenting ? ". The picture stays blurrier until you go back to Forge or leave VR" : "");
    } finally {
      extra?.dispose();
      automatic?.signal.removeEventListener("abort",stop);
      switches?.dispose();
      switches=undefined;
      void drawn?.end();
      forge.benchmarkFrame = undefined;
      forge.testClock.gpu.stop();
      await (returning ?? lent?.release());
      lent = undefined;
      document.removeEventListener("visibilitychange", hide);
      session.removeEventListener("visibilitychange", stop);
      session.removeEventListener("end", stop);
      running = false;
      controls.add();
      // Said, not opened: with the hand down the menu would hang in front of their face. It opens on the result when they do.
      if (automatic) return;
      if (onward) {
        controls.say(status);
        carry(shaded ? "shadows" : priced ? "costs" : "size", undefined, undefined, onward);
        openForgePage((shaded ? shadowPages[onward.length]!.map : priced ? costPages[onward.length]!.map : "bellwater640") !== "bellwater640" ? "/?example=palmbay640" : "/?example=stress640", true);
        return;
      }
      if (earlier || priced) drawFull();
      controls.say(status + (!result ? "" : " Every view is in the Forge menu."));
    }
  }
  if (automatic) {
    const run = async () => {
      if (automatic.signal.aborted) return;
      confirm = true;
      ordering = !!automatic.order;
      shading = automatic.shadows;
      costing = automatic.costPage === undefined ? undefined : [];
      if (shading && shadowPages[shading.length]?.map !== map() ||
          automatic.costPage !== undefined && costPages[automatic.costPage]?.map !== map()) return;
      await start();
      return { nextShadows, answer: localCost ?? (result ? status : ""), result: await share.receipt() };
    };
    return { running: () => running, showing: () => running, run };
  }
  const compare = "forge-compare";
  function discard() {
    share.clear();
    sizing = shading = undefined;
    result = lines = undefined;
    status = "";
    controls.add();
  }
  controls.addSection?.({ id: compare, label: "Speed test", icon: "vr" });
  function open(steps = false, order = false) {
    if (!available()) {
      controls.say("Enter VR and finish any other test first.");
      return;
    }
    // The other two stand at places of Bellwater's own.
    if ((steps || order) && map() !== "bellwater640") return;
    if (!result) {
      confirm = true;
      loaded = steps;
      ordering = order;
      sizing = costing = shading = undefined;
      same = false;
      status = "";
      controls.add();
    }
    controls.signal("show:" + compare);
  }
  if (forge.displays) forge.displays.comparison = (order) => (running ? undefined : open(false, order));
  // A press on the test's door was the start. Here it begins with the first quiet moment on the map.
  forge.startTest = (order, size, costs, shadows) => {
    const was = [sizing, costing, shading] as const;
    sizing = size;
    costing = costs;
    shading = shadows;
    if (running || result || !available() || (order || size) && map() !== "bellwater640" || costs && map() !== costPages[costs.length]?.map || shadows && map() !== shadowPages[shadows.length]?.map) {
      [sizing, costing, shading] = was;
      return false;
    }
    confirm = true;
    loaded = same = false;
    ordering = order;
    void start();
    return running;
  };
  const prompt = () => !confirm || !available() || running || !!result;
  const unread = () => !lines || !result || running;
  const row = (id: string, label: () => string) => ({
    id: "forge-route-" + id, section: compare, kind: "line" as const, label, hidden: () => unread() || !label(), act() {},
  });
  /** How many places the speed test walks on this map. */
  const views = () => testMaps[map() ?? "bellwater640"].stops.length;
  const notice = [
    () => ordering
      ? "Two places, each drawn in three orders, twice. About 2 minutes. Stay still and look ahead. Open the menu to stop."
      : loaded
      ? "Three places, each measured four times: as it is, with more page work, with more graphics, and as it is again. Then two places with the ground drawn in another order. About 4 minutes. Stay still and look ahead. Open the menu to stop."
      : (views() === 9 ? "Nine automatic jumps and turns, about 90 seconds" : "Twelve automatic jumps and turns, about two minutes") + ". Stay still and look ahead. Open the menu to stop.",
    "The test sets everything itself and asks for 72 Hz. Your settings come back afterwards.",
    () => loaded && !loadTest.send ? "Nothing is sent. You see the result, and can save it as a file." : goesWhere,
  ];

  controls.add(
    {
      id: "forge-route",
      section: "view",
      icon: "vr",
      hidden: () => !available() && !result,
      label: () => (running ? "Stop " + (costing || shading ? "the test" : sizing || ordering ? name().toLowerCase() : "speed test") : result ? (shading || costing || sizing || ordering ? name() : "Speed test") + " · your result" : "Speed test · " + (views() === 9 ? "nine" : "twelve") + " views"),
      act() {
        if (running) stop();
        else if (result) controls.signal("show:" + compare);
        else open();
      },
    },
    {
      id: "forge-steps",
      section: "view",
      icon: "vr",
      hidden: () => !loadTest.offered(emulatedXR()) || map() !== "bellwater640" || !available() || running || !!result,
      label: "What slows a frame here · 4 min",
      act: () => open(true),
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
      id: "forge-route-differs",
      section: compare,
      kind: "line",
      hidden: () => prompt() || !last()?.why,
      label: () => "The last run's load can't be used again: " + last()?.why + ". This run finds its own.",
      act() {},
    },
    {
      id: "forge-route-again",
      section: compare,
      label: "Same load as the last run, to compare two runs",
      hidden: () => prompt() || last()?.why !== "",
      on: () => same,
      act() {
        same = !same;
        controls.add();
      },
    },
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
    { id: "forge-route-waits", section: compare, kind: "line", hidden: () => running || !forge.testWaits, label: () => forge.testWaits ?? "", act() {} },
    { id: "forge-route-goes", section: compare, kind: "line", hidden: () => running || !forge.testWaits, label: goesWhere, act() {} },
    row("verdict", () => lines?.verdict ?? ""),
    row("worst", () => lines?.worst ?? ""),
    ...share.rows(compare, "forge-route", unread),
    {
      id: "forge-route-stopped", section: compare, kind: "line",
      hidden: () => !status || running || confirm || !!result,
      label: () => status,
      act() {},
    },
    {
      id: "forge-route-agents", section: compare, kind: "line", hidden: () => running || confirm || !(sizing || costing || shading) || !available(),
      label: "Opened Agents since? Close BitBrowser completely and open it again first.", act() {},
    },
    {
      id: "forge-route-rerun", section: compare, icon: "repeat", tone: "primary",
      hidden: () => running || confirm || loaded || !available(),
      label: () => (result || status ? "Run it again" : "Run the speed test") + (shading ? " · 5 min" : costing ? " · 8 min" : sizing ? " · 3 min" : ordering || views() !== 9 ? " · 2 min" : " · 90 s"),
      act() {
        // From a fresh page: this one may draw the smaller picture.
        if (sizing || costing || shading) {
          carry(shading ? "shadows" : costing ? "costs" : "size");
          return openForgePage("/?example=stress640", forge.inXR);
        }
        const order = ordering;
        discard();
        forge.startTest?.(order);
      },
    },
    {
      id: "forge-route-dev", section: compare, icon: "door", label: "Back to Dev Worlds", hidden: () => running || !map() || !hasDevWorld(),
      act: () => openForgePage(DEV_WORLD, forge.inXR),
    },
    {
      id: "forge-route-back", section: compare, icon: "raise", label: "Back to Forge", hidden: () => running || !map(),
      act: () => openForgePage(backToForge(), forge.inXR),
    },
    ...testMaps["palmbay640-2"].stops.map((_, i) => row("view-" + i, () => lines?.views[i] ?? "")),
    ...Array.from({ length: 11 }, (_, i) => row("order-" + i, () => lines?.orders?.[i] ?? "")),
    row("same", () => lines?.same ?? ""),
    row("disturbed", () => lines?.disturbed ?? ""),
    row("vr", () => lines?.vr ?? ""),
    row("parts", () => lines?.parts ?? ""),
    row("paced", () => lines?.paced ?? ""),
    row("chip", () => lines?.chip ?? ""),
    row("drawn", () => lines?.drawn ?? ""),
    row("visit", () => lines?.visit ?? ""),
    row("identity", () => lines?.identity ?? ""),
    ...share.details(compare, "forge-route", unread),
    shareSwitch(kit, "forge-route-sharing", compare, () => running || loaded),
    ...outboxRows(kit, "forge-route-out", compare, () => running || confirm || !!result),
    {
      id: "forge-route-save",
      section: compare,
      hidden: unread,
      label: "Save as a file",
      act() {
        if (!result) return;
        const ran = share.ran({ readout: { session: sessionOf(true) }, when: new Date() });
        // This older file format has no deviceFrom to distinguish an assumption.
        save(result(ran.deviceFrom === null ? "unspecified" : ran.device), shading ? "forge-sun-shadows.json" : costing ? "forge-what-costs-what.json" : sizing ? "forge-smaller-picture-640.json" : ordering ? "forge-drawing-order-640.json" : loaded ? "forge-added-load-640.json" : "forge-quest3s-640.json");
      },
    },
    {
      id: "forge-route-discard",
      section: compare,
      hidden: unread,
      label: "Clear this result",
      act() {
        share.forget();
        discard();
      },
    },
  );
  /** Running keeps the other tests off. Its result also hides the 30-second sample, which is easily read as its answer. */
  return { running: () => running, showing: () => running || !!result || drawsSmall() };
}
