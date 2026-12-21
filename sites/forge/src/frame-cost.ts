// "What costs a frame here": one press, five entries to VR, one thing changed at a time, at one spot on Bellwater 640.
// No page can time a Quest's GPU, and frame times alone don't answer: a step that keeps up reads 13.9 ms whatever it
// costs. So it's offered only in a made-up headset, where the page has a timer, until a real one's browser hands the
// page its graphics time (BitBrowser's `nswp.gpuTime`, agreed 2026-12-21, not built) and the steps here ask for it.
// Nothing is sent, and nothing about the visitor is printed.
import type * as T from "three";
import { buildArrivalUrl } from "@nswp/core";
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import stops from "./benchmark-route.json" with { type: "json" };
import { emulatedXR, holdDetail, perfLog, readoutRow, saveJSON, sessionOf, short, viewLine, type ReadoutRow } from "./test-readout.js";

export type Step = "projection-full" | "base-full" | "no-shadow" | "no-water" | "no-plants" | "no-particles" | "eye-0.7" | "eye-0.5";
type Entry = { /** three's own multisampled targets with a copy each frame (as today), or the browser's layer. */ today: boolean; eye: number; steps: readonly Step[] };
export const entries: readonly Entry[] = [
  { today: true, eye: 1, steps: ["projection-full"] },
  { today: false, eye: 1, steps: ["base-full", "no-shadow", "no-water", "no-plants", "no-particles", "base-full"] },
  { today: false, eye: 0.7, steps: ["eye-0.7"] },
  { today: false, eye: 0.5, steps: ["eye-0.5"] },
  { today: true, eye: 1, steps: ["projection-full"] },
];
export const stepS = 10, vrWithinS = 30;
/** A step's settling: longer where the shadows change, which makes the lit materials' programs again. */
export const settleS = (step: Step, before?: Step) => (step === "no-shadow" || before === "no-shadow" ? 4 : 2);

export type At = { run: string; entry: number };
const param = "cost", kept = "forge-frame-cost";
export function readAt(search: string): At | null {
  const m = /^([0-9a-f]{8})-([1-9])$/.exec(new URLSearchParams(search).get(param) ?? "");
  return m && +m[2]! <= entries.length ? { run: m[1]!, entry: +m[2]! } : null;
}
export const addressOf = (at: At) => `/?example=stress640&${param}=${at.run}-${at.entry}`;

/**
 * Before the headset session begins: this entry's render route. three asks for a projection layer, with a 4x target of
 * its own and a copy each frame, wherever the browser offers one, and decides as the session starts.
 */
export function chooseRoute(at: At | null, scope: { XRWebGLBinding?: { prototype: object } } = globalThis as never) {
  const offered = offersLayers(scope);
  if (at && !entries[at.entry - 1]!.today && scope.XRWebGLBinding)
    delete (scope.XRWebGLBinding.prototype as { createProjectionLayer?: unknown }).createProjectionLayer;
  return offered;
}
const offersLayers = (scope: { XRWebGLBinding?: { prototype: object } } = globalThis as never) =>
  !!scope.XRWebGLBinding && "createProjectionLayer" in scope.XRWebGLBinding.prototype;
/** Without a projection layer to compare, entries 1 and 2 would be the same thing measured twice. */
export const switchOff = "Turn off “Faster drawing in VR worlds” in BitBrowser's Developer options, restart BitBrowser, then run this again.";
/** And its eye size. The renderer takes it only before a session. */
export function chooseEye(at: At | null, xr?: Pick<T.WebXRManager, "setFramebufferScaleFactor">) {
  if (at) xr?.setFramebufferScaleFactor(entries[at.entry - 1]!.eye);
}

type Layer = { antialias?: boolean; framebufferWidth?: number; framebufferHeight?: number; textureWidth?: number; textureHeight?: number; textureArrayLength?: number };
/** What the session really got, whatever was asked. */
export function layerOf(session: { renderState: { baseLayer?: unknown; layers?: readonly unknown[] } }) {
  const base = session.renderState.baseLayer as Layer | null | undefined;
  const layer = base ?? (session.renderState.layers?.[0] as Layer | undefined);
  const both = base ? base.framebufferWidth : layer?.textureWidth, height = base ? base.framebufferHeight : layer?.textureHeight;
  // One eye's size, so the two kinds of layer compare: the eyes share one picture side by side, or have a slice each.
  const width = both && (!base && layer?.textureArrayLength === 2 ? both : Math.round(both / 2));
  return width && height ? { route: base ? "webgl-layer" as const : "projection-layer" as const, width, height, antialias: base?.antialias ?? null } : null;
}

const water = new Set(["forge-water", "forge-ribbons"]), particles = new Set(["forge-particles", "forge-spray", "forge-heat", "forge-weather"]);
export function skips(step: Step | null, object: { name: string; userData: Record<string, unknown> }) {
  return step === "no-water" ? water.has(object.name) : step === "no-particles" ? particles.has(object.name) :
    step === "no-plants" ? object.userData.formKey !== undefined : false;
}

/** Leaves out one kind of thing from the headset's view. In place for every step, so its own cost is the same in each. */
export class LeaveOut {
  step: Step | null = null;
  skipped = 0;
  /** Samples a pixel in the target really drawn to, read once. */
  samples: number | null = null;
  private stop?: () => void;
  constructor(scene: T.Scene) {
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    let r: T.WebGLRenderer | undefined, draw: T.WebGLRenderer["renderBufferDirect"], eyes: readonly T.Camera[] = [];
    const some = (...p: Parameters<typeof draw>) => {
      if (eyes.includes(p[0])) {
        if (skips(this.step, p[4])) { this.skipped++; return; }
        if (this.samples === null) {
          draw.apply(r, p);
          const gl = r!.getContext();
          this.samples = gl.getParameter(gl.SAMPLES) as number;
          return;
        }
      }
      draw.apply(r, p);
    };
    const begin: typeof before = function (this: T.Scene, ...a) {
      before.apply(this, a);
      const renderer = a[0] as T.WebGLRenderer;
      if (r || !renderer.xr.isPresenting || a[2] !== renderer.xr.getCamera()) return;
      r = renderer; draw = r.renderBufferDirect; eyes = r.xr.getCamera().cameras;
      r.renderBufferDirect = some;
    };
    const restore = () => { if (r) r.renderBufferDirect = draw; r = undefined; };
    const end: typeof after = function (this: T.Scene, ...a) {
      if (a[0] === r) restore();
      after.apply(this, a);
    };
    scene.onBeforeRender = begin;
    scene.onAfterRender = end;
    this.stop = () => {
      restore();
      if (scene.onBeforeRender === begin) scene.onBeforeRender = before;
      if (scene.onAfterRender === end) scene.onAfterRender = after;
    };
  }
  dispose() { this.stop?.(); this.stop = undefined; }
}

export type CostRow = ReadoutRow & { entry: number; route: string; size: string; samples: number | null };
const read = (run: string): CostRow[] => {
  try {
    const kept0 = JSON.parse(sessionStorage.getItem(kept) ?? "null") as { run?: string; rows?: CostRow[] } | null;
    return kept0?.run === run && Array.isArray(kept0.rows) ? kept0.rows : [];
  } catch { return []; }
};
const keep = (run: string, rows: CostRow[]) => { try { sessionStorage.setItem(kept, JSON.stringify({ run, rows })); } catch { /* no storage: this entry's own rows only */ } };

const spot = stops.find((s) => s[0] === "fires") as [string, number, number, number];
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const go = (at: At) => location.assign(buildArrivalUrl(new URL(addressOf(at), location.origin).href, { immersive: true }));

/** Bellwater 640's own page only. `at` is the entry this page is, or null before the test is started; `offered` is `chooseRoute`'s. */
export function installFrameCost(kit: WorldKit, forge: Forge, at: At | null, offered = offersLayers()) {
  const xr = kit.editorXR?.(), c = kit.controls;
  let status = "", running = false, rows: CostRow[] = at ? read(at.run) : [];
  const done = () => !!at && !running && at.entry === entries.length && status.startsWith("Done");
  const start = () => {
    if (!emulatedXR()) return;
    if (!xr?.isPresenting) return c.say("Enter VR first.");
    if (!at && !offered) { status = switchOff; c.add(); return c.say(switchOff); }
    go({ run: Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join(""), entry: 1 });
  };
  c.add({ id: "forge-cost", section: "view", icon: "vr", hidden: () => running || !emulatedXR(), label: "What costs a frame here · 5 min", act: start },
    { id: "forge-cost-status", section: "view", kind: "line", hidden: () => !status, label: () => status, act() {} },
    { id: "forge-cost-look", section: "view", kind: "line", hidden: () => !done(), label: "Which looked better on railings and far branches: part 1 or part 2?", act() {} },
    ...entries.flatMap((e) => e.steps).map((_, i) => ({
      id: "forge-cost-row-" + i, section: "view", kind: "line" as const, hidden: () => running || !rows[i],
      label: () => rows[i] ? rows[i].size + " · " + viewLine(rows[i]) : "", act() {},
    })),
    { id: "forge-cost-save", section: "view", hidden: () => running || !rows.length, label: "Save result JSON",
      act() { saveJSON({ kind: "forge-frame-cost", version: 1, run: at!.run, build: short(runningBuild()), rows }, "forge-frame-cost.json"); } });
  if (at) void entry(at);

  async function entry(at: At) {
    const here = entries[at.entry - 1]!, part = "Part " + at.entry + " of " + entries.length;
    running = true;
    status = part;
    c.add();
    let hold: ReturnType<typeof holdDetail> | undefined, leave: LeaveOut | undefined, session: XRSession | null | undefined, stop = false;
    const sky = forge.blockout.atmosphere, interrupt = () => { stop = true; };
    try {
      // VR comes with the page: the kit asks for it before the map loads. If it doesn't come, say so with what there is.
      for (const from = performance.now(); !xr?.isPresenting || !forge.ready || !forge.stream?.bundled; await wait(100)) {
        const waited = performance.now() - from;
        if (waited > vrWithinS * 1000 && !xr?.isPresenting) throw Error("VR didn't carry over");
        if (waited > 90000) throw Error("The map didn't load");
      }
      session = xr.getSession()!;
      session.addEventListener("end", interrupt);
      session.addEventListener("visibilitychange", interrupt);
      document.addEventListener("visibilitychange", interrupt);
      const log = perfLog(sessionOf(true), at.run);
      const valid = () => !stop && xr.isPresenting && !document.hidden && xr.getSession() === session && !kit.crossingActive?.();
      const guard = () => { if (!valid()) throw Error("Interrupted"); };
      const settled = async () => {
        for (const from = performance.now(); ; await wait(60)) {
          guard();
          const a = forge.adaptiveReading();
          if (a.failed || a.stream?.failures || performance.now() - from > 45000) throw Error("Loading failed");
          if (!a.busy) return;
        }
      };
      if (here.today && !offered) {
        console.info(`FORGE-COST stopped ${at.run} ${at.entry} no createProjectionLayer`);
        throw Error(switchOff);
      }
      kit.closeEditor?.();
      c.say(part + " · Stand still and look ahead.");
      hold = holdDetail(forge.frameBudget, forge.stream.pressure, () => forge.widenDetail());
      await settled();
      const [, x, z, yaw] = spot;
      if (!(await forge.benchmarkLanding(x, z, yaw, valid))) throw Error("Landing unavailable");
      await wait(450);
      await settled();
      leave = new LeaveOut(kit.scene);
      let before: Step | undefined, stepped = false;
      for (const step of here.steps) {
        leave.step = step;
        sky.shadowless = step === "no-shadow";
        await wait(settleS(step, before) * 1000);
        await settled();
        before = step;
        const layer = layerOf(session), size = layer ? layer.width + "x" + layer.height : "0x0", route = layer?.route ?? "unknown";
        // Asked beside got, so a setting the headset ignored shows as ignored.
        if (!stepped)
          console.info(`FORGE-COST entry ${at.run} ${at.entry} asked ${here.today ? "as-today" : "webgl-layer"} eye ${here.eye} got ${route} ${size} samples ${leave.samples ?? "?"} antialias ${layer?.antialias ?? "?"} offered-projection ${offered ? "yes" : "no"}`);
        stepped = true;
        const cols: number[][] = [[], [], [], []];
        let last = performance.now();
        forge.benchmarkFrame = (now, calls, triangles, work) => {
          if (Math.hypot(kit.head.x - x, kit.head.z - z) > 1 || cols[0]!.length > 12000) interrupt();
          [now - last, calls, triangles, work].forEach((v, i) => cols[i]!.push(v));
          last = now;
        };
        forge.testClock.gpu.take();
        log.start(step, size);
        for (let from = last, left = stepS * 1000; left > 0; left = stepS * 1000 - (performance.now() - from)) { await wait(Math.min(100, left)); guard(); }
        log.end(step);
        forge.benchmarkFrame = undefined;
        rows.push({ ...readoutRow(step, cols[0]!, cols[1]!, cols[2]!, cols[3]!, forge.testClock.gpu.take()), entry: at.entry, route, size, samples: leave.samples });
        keep(at.run, rows);
      }
      if (at.entry < entries.length) return go({ run: at.run, entry: at.entry + 1 });
      status = "Done · Save the result below";
    } catch (error) {
      const why = error instanceof Error ? error.message : "";
      status = why === switchOff ? why : part + " stopped" + (why && why !== "Interrupted" ? " · " + why : "") +
        " · " + rows.length + " of " + entries.flatMap((e) => e.steps).length + " steps measured · Enter VR and press to start again";
    } finally {
      running = false;
      forge.benchmarkFrame = undefined;
      forge.testClock.gpu.stop();
      sky.shadowless = false;
      leave?.dispose();
      hold?.release();
      session?.removeEventListener("end", interrupt);
      session?.removeEventListener("visibilitychange", interrupt);
      document.removeEventListener("visibilitychange", interrupt);
      c.add();
      if (!(status === part)) c.say(status);
    }
  }
}
