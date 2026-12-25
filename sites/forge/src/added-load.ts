// The added-load test: three views of Bellwater, each measured four times. As it is, with more of the page's own work,
// with more graphics, and as it is again. What lengthens a frame, and what doesn't, tells where its time goes.
import * as T from "three";
import type { Order } from "./ground-order.js";
import type { ReadoutRow, TestClock } from "./test-readout.js";

export const loadViews = ["fires", "forest", "tower"] as const;
export const loadSteps = ["as it is", "more page work", "more graphics", "as it is again"] as const;
/** Hundredths of a millisecond of page work added to every frame of the second step. */
export const workAdded = 300;
/**
 * For a browser that can't time graphics: the amount BitBrowser measured on the same headset, so both draw the same.
 * Nobody has measured one yet, so there the test doesn't start.
 */
export const fixedLoops: number | null = null;
/**
 * Offered only in a made-up headset, and never sent: no Quest has run it yet.
 * Turning on `send` is a decision of its own.
 */
export const loadTest = { offered: (emulated: boolean) => emulated, send: false };

type Pair = [number, number];
/** How the headset was set over the whole test, from BitBrowser. In BitPulse's names and order. */
export type Vr = {
  hz: number;
  foveationLevel: number | null;
  cpuLevel: number | null;
  gpuLevel: number | null;
  /** [lowest, middle] */
  cpuMHz: Pair | null;
  /** [middle, highest] */
  busiestCorePct: Pair | null;
  /** The browser's switch for overlapped frames as this visit to VR began. Null is "not known", never "off". */
  overlapFrames: boolean | null;
  /** From reading the head and hands to when the headset expects to show the picture: [middle, 95th percentile, average]. */
  positionAgeMs: [number, number, number] | null;
};
/**
 * One step's frames, then [middle, 95th percentile] of six times in hundredths of a millisecond: `partNames`. 13 numbers,
 * and from a browser that knows them two more places, `wakesMs` and `paceMs`: a pair each, or null for both.
 */
export type Parts = (number | Pair | null)[];
const partNames = ["frameMs", "pageMs", "commandsMs", "copyMs", "askMs", "waitMs"] as const;
const vrNames = ["hz", "foveationLevel", "cpuLevel", "gpuLevel", "cpuMHz", "busiestCorePct", "overlapFrames", "positionAgeMs"] as const;

/** `loops`: how much graphics was added at each of the three places. `drawOrders`: part two (ground-order.ts), null where it didn't run. */
export type Steps = { loops: number[]; loopsFrom: "measured" | "fixed"; vr: Vr | null; frameParts: (Parts | null)[] | null; drawOrders: Order[] | null };

const number = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const numbers = (x: unknown, n: number) => (Array.isArray(x) && x.length === n && x.every((v) => number(v) !== null) ? (x as number[]) : null);
/** All eight, or nothing: a browser that leaves one out is an older one, and a gap is never filled in here. */
export function vrOf(said: unknown): Vr | null {
  if (!said || typeof said !== "object") return null;
  const v = said as Record<string, unknown>, hz = number(v.hz);
  if (hz === null || vrNames.some((k) => !Object.hasOwn(v, k))) return null;
  const age = numbers(v.positionAgeMs, 3);
  return {
    hz, foveationLevel: number(v.foveationLevel), cpuLevel: number(v.cpuLevel), gpuLevel: number(v.gpuLevel),
    cpuMHz: numbers(v.cpuMHz, 2) as Pair | null, busiestCorePct: numbers(v.busiestCorePct, 2) as Pair | null,
    overlapFrames: typeof v.overlapFrames === "boolean" ? v.overlapFrames : null,
    // One figure that can't be right spoils all three.
    positionAgeMs: age?.every((n) => Number.isInteger(n) && n >= 1 && n <= 65535) ? (age as [number, number, number]) : null,
  };
}
export function partsOf(said: unknown): Parts | null {
  if (!said || typeof said !== "object") return null;
  const p = said as Record<string, unknown>, frames = number(p.frames), pairs = partNames.map((k) => numbers(p[k], 2));
  if (frames === null || pairs.includes(null)) return null;
  // Both or neither, never one alone: an older browser has neither, and "didn't measure" is null for both.
  const within = [p.wakesMs, p.paceMs].map((x) => (x === null ? null : numbers(x, 2)?.every((n) => Number.isInteger(n) && n >= 0 && n <= 65535) ? (x as Pair) : undefined));
  const both = within.every((x) => x) || within.every((x) => x === null);
  return [frames, ...pairs.flatMap((x) => x!), ...(both ? (within as (Pair | null)[]) : [])];
}

/** The two loads, in place only for this test. The page's part is spent by the test's own clock as each frame starts. */
export class AddedLoad {
  private readonly mesh: T.Mesh<T.BufferGeometry, T.RawShaderMaterial>;
  private loops = 0;
  constructor(private readonly scene: T.Scene, private readonly clock: Pick<TestClock, "added">) {
    const geometry = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    // Over the whole of each eye, last. It adds exactly nothing to the picture, in a way the compiler can't foresee.
    this.mesh = new T.Mesh(geometry, new T.RawShaderMaterial({
      name: "forge-added-load", glslVersion: T.GLSL3, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      uniforms: { loops: { value: 0 }, over: { value: 2 } },
      vertexShader: "in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `precision highp float; precision highp int;
uniform int loops; uniform float over; out vec4 color;
void main() {
  vec4 v = fract(gl_FragCoord.xyxy * vec4(.13, .17, .19, .23));
  for (int i = 0; i < loops; i++) v = fract(v * 1.37 + v.yzwx * .61 + .11);
  color = vec4(max(vec3(0.), v.xyz - over), 0.);
}`,
    }));
    this.mesh.name = "forge-added-load";
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 1e9;
    this.mesh.onBeforeRender = (renderer) => {
      // Reflections and other side pictures stay as they are.
      this.mesh.material.uniforms.loops.value = renderer.xr.isPresenting && renderer.xr.enabled ? this.loops : 0;
      this.mesh.material.uniformsNeedUpdate = true;
    };
    scene.add(this.mesh);
  }
  set(step: number, loops: number) {
    this.clock.added = step === 1 ? workAdded / 100 : 0;
    this.graphics(step === 2 ? loops : 0);
  }
  graphics(loops: number) {
    this.loops = loops;
    this.mesh.visible = loops > 0;
  }
  dispose() {
    this.set(0, 0);
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const aim = 3, most = 4096;
/**
 * How many loops add about 3 ms of graphics at this place, now. `measure` draws with that many for a while and gives
 * the graphics time. Found with the load running, as its step begins: a graphics chip changes its clock with what it is
 * given, so an amount found once, or between plain pictures, can cost several times more or less when it is used.
 * Without a perfect fit it is the nearest one tried; the result gives what the step really cost.
 */
export async function findLoops(measure: (loops: number) => Promise<number | null>, from = 16, tries: [number, number][] = [], goal = aim): Promise<number> {
  const timed = async (loops: number) => {
    const ms = await measure(loops);
    if (ms === null) throw Error("Graphics time didn't come");
    return ms;
  };
  const plain = await timed(0);
  let loops = from, best = from, off = Infinity;
  for (let i = 0; i < 6; i++) {
    const grew = await timed(loops) - plain, wrong = Math.abs(grew - goal);
    tries.push([loops, +grew.toFixed(2)]);
    if (wrong < off) [best, off] = [loops, wrong];
    if (wrong <= 0.5) break;
    // Too little to tell from chance: a big step. Otherwise in proportion.
    const next = Math.min(most, Math.max(1, Math.round(loops * (grew < 0.4 ? 6 : Math.min(6, goal / grew)))));
    if (next === loops) break;
    loops = next;
  }
  if (off >= goal) throw Error("Graphics time didn't settle");
  return best;
}

/** What a run's load belongs to: anywhere else the same drawing is another load. */
export type Where = { build: string; map: string | null; device: string };
const LAST = "forge:last-load", kept = ["build", "map", "device"] as const;
/** Kept on this device only, for a second run to compare with. */
export function keepLoad(loops: readonly number[], where: Where) {
  try {
    localStorage.setItem(LAST, JSON.stringify({ ...where, loops }));
  } catch {
    /* Then the next run finds its own. */
  }
}
/** The last finished run's load, and what has changed since if it can't be used again. Null: there was none. */
export function lastLoad(now: Where): { loops: number[]; why: string } | null {
  try {
    const last = JSON.parse(localStorage.getItem(LAST) ?? "null") as (Where & { loops: number[] }) | null;
    if (!last || !numbers(last.loops, loadViews.length)?.every((n) => Number.isInteger(n) && n >= 1 && n <= most)) return null;
    const words = { build: "Forge has changed", map: "the map has changed", device: "it was on another headset" };
    // A headset nobody has named yet is no other headset.
    const why = kept.filter((k) => last[k] !== now[k] && (k !== "device" || ![last.device, now.device].includes("unspecified"))).map((k) => words[k]).join(", ");
    return { loops: last.loops, why };
  } catch {
    return null;
  }
}

/** A frame's time over a whole step, which shows less than a refresh; the middle frame only moves by whole ones. */
const average = (r: ReadoutRow) => 1000 / r.fps;
const f1 = (n: number) => n.toFixed(1);
const views = (rows: readonly ReadoutRow[]) => loadViews.map((name, i) => {
  const four = rows.slice(i * 4, i * 4 + 4), ms = four.map(average), gpu = four.map((r) => r.gpuMs);
  // What the added graphics really cost here: a chip runs its clock by its load, so the same drawing costs more at one place than another.
  const drew = gpu[0] === null || gpu[2] === null || gpu[3] === null ? null : gpu[2] - (gpu[0] + gpu[3]) / 2;
  return { name, ms, drew, holds: Math.abs(ms[3] - ms[0]) <= 1, plain: (ms[0] + ms[3]) / 2 };
});
/** "3 ms more page work made a frame 2.9 ms longer. 3.1 ms more graphics made it 0.1 ms longer.", over the views that held still. */
export function stepsVerdict(rows: readonly ReadoutRow[]) {
  const good = views(rows).filter((v) => v.holds);
  if (!good.length) return "No answer: every view changed by itself while it was measured. Let the headset cool and try again.";
  const longer = (step: number) => {
    const ms = good.reduce((a, v) => a + v.ms[step] - v.plain, 0) / good.length;
    return f1(Math.abs(ms)) + " ms " + (ms < 0 ? "shorter" : "longer");
  };
  const drew = good.every((v) => v.drew !== null) ? f1(good.reduce((a, v) => a + v.drew!, 0) / good.length) + " ms" : "About 3 ms";
  return "3 ms more page work made a frame " + longer(1) + ". " + drew + " more graphics made it " + longer(2) + "." +
    (good.length < 3 ? " From " + good.map((v) => v.name).join(" and ") + " only." : "");
}
/** "fires: 22.1 ms a frame · more page work 25.0 · more graphics 22.3 · as it is again 22.0" */
export const stepsLines = (rows: readonly ReadoutRow[]) => views(rows).map(({ name, ms, drew, holds }) =>
  name + ": " + f1(ms[0]) + " ms a frame · " + ms.slice(1).map((n, i) => loadSteps[i + 1] + " " + f1(n)).join(" · ") +
  (drew === null ? "" : " · graphics added " + f1(drew) + " ms") + (holds ? "" : " · doesn't count, it changed by itself"));

/** What the headset said of itself. The average age of the hands comes first: the middle only moves by whole refreshes. */
export function vrLine(v: Vr | null) {
  if (!v) return "";
  const known = (n: number | null) => (n === null ? "not known" : n), age = v.positionAgeMs?.map((n) => n / 100);
  return [
    age ? "Hands and head were " + Math.round(age[2]) + " ms old when shown, on average. Middle " + f1(age[0]) + ", 95th percentile " + f1(age[1]) :
      "How old hands and head were when shown: not known",
    "overlapped frames " + (v.overlapFrames === null ? "not known" : v.overlapFrames ? "on" : "off"),
    v.hz + " Hz",
    "softer edges level " + known(v.foveationLevel),
    "processor level " + known(v.cpuLevel) + ", graphics level " + known(v.gpuLevel),
    "processor clock " + (v.cpuMHz ? v.cpuMHz[1] + " MHz, " + v.cpuMHz[0] + " at the lowest" : "not known"),
    "busiest core " + (v.busiestCorePct ? v.busiestCorePct[0] + "%, " + v.busiestCorePct[1] + "% at most" : "not known"),
  ].join(" · ");
}
/** Where one step's frames went. Middles over many frames, so they don't add up to one. */
export function partsLine(rows: readonly ReadoutRow[], parts: Steps["frameParts"]) {
  const i = parts?.findIndex((p) => p) ?? -1;
  if (i < 0) return "";
  const words = ["whole frame", "the page", "drawing orders", "copying", "asking for the next", "handing over"], p = parts![i]!, [wakes, pace] = p.slice(13);
  return rows[i].name + ", middle of " + p[0] + " frames (not to be added up): " + words.map((w, k) => w + " " + f1((p[1 + 2 * k] as number) / 100)).join(" · ") + " ms" +
    (Array.isArray(wakes) && Array.isArray(pace) ? ". Parts of handing over: waking up " + f1(wakes[0] / 100) + ", the headset's own wait " + f1(pace[0] / 100) + " ms" : "");
}
/** In BitBrowser a step without a graphics time may have had a menu open. */
export function disturbedLine(rows: readonly ReadoutRow[], bitbrowser: boolean) {
  const without = bitbrowser ? rows.filter((r) => r.gpuMs === null) : [];
  return without.length ? "No graphics time in " + without.map((r) => r.name).join(", ") + ". A menu or panel may have been open there." : "";
}
