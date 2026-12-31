import { drawingOf, type Drawing } from "./drawn-by.js";
import { speedPath, speedTests } from "./speed-flag.js";
import { isTestMap } from "./test-maps.js";
import { runningBuild } from "nswp-sdk/three";
import { loadTest, partsOf, vrOf, workAdded, type Parts, type Steps } from "./added-load.js";
import type { Order } from "./ground-order.js";
import { costSent, type CostPart } from "./costs.js";
import { shadowsSent, type ShadowPart } from "./shadow-test.js";
import { sizeSent, type SizePart } from "./size-test.js";
import { HeadsetLoad, soon, type Load } from "./headset-load.js";
import { here, inBitBrowser, loadLine, quests, ranLine, type Quest, type Ran } from "./ran.js";
import type { UiAction } from "nswp-sdk/ui";
import { settingsTaken } from "./test-settings.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { asksQuest, atHome, canSend, forget, keep, nextQuest, ranAs, send, sentBefore, status, unseen, type Result } from "./outbox.js";
import { sharing } from "./share-tests.js";
import { publicSampleUrl, speedMaps, type Sample } from "./stress-share.js";
import { emulatedXR, type Readout, type ReadoutRow } from "./test-readout.js";

// One report for both speed tests (the nine views and "this map"), built from the numbers on screen. It goes by itself
// when a test has run to its end, unless sharing is switched off or the browser asks not to be tracked (share-tests.ts).

/** How the headset's picture was drawn: which layer, one eye's size, its smoothing and what drew it. */
export type Drawn = {
  route: "base" | "projection" | null;
  width: number | null;
  height: number | null;
  samples: 1 | 2 | 4 | null;
  backend: "opengles" | "vulkan" | "other" | null;
  /** Where the smoothing is worked out: inside the graphics chip, or with a copy of the picture. Missing where nobody said. */
  resolve?: "inPlace" | "copy";
};
/** One view's graphics chip, from a browser that can read it (BitBrowser). */
type Chip = { gpuMs: number | null; busy: number | null; MHz: number | null; stale: number | null; /** One-second readings it comes from. */ seconds: number | null };
export type Measured = { drawn: Drawn; graphics: "page" | "bitbrowser" | null; chips: (Chip | null)[]; visit: Visit; load: Load | null; /** BitBrowser's switch for overlapped frames. Null is "not known", never "off". */ overlap?: boolean | null; /** How wide the headset draws the picture, in degrees from the middle of the left eye: left, right, up, down. */ angles?: Angles | null; /** The added-load test only. */ steps?: Steps };
/** What the page knows of the visit a test ran in, as it began. */
export type Visit = {
  /** How much softer the page asked for the edges of the view, 0 to 100; null where the browser has no such setting. */
  foveationAsked: number | null;
  /** Whole minutes in VR on this page before the test, to 240: a warm headset runs slower. Null outside VR. */
  vrMinutes: number | null;
  /** Which of this page's speed tests it was, to 99, stopped ones too: the first also makes the shaders. */
  runInVisit: number;
  /** The browser offers the cheap way to smooth edges (WEBGL_multisampled_render_to_texture). */
  tileSmoothing: boolean;
};

const nothing: Drawn = { route: null, width: null, height: null, samples: null, backend: null };
const oneOf = <T>(list: readonly T[], x: unknown) => (list.includes(x as T) ? (x as T) : null);
const within = (x: unknown, max: number, min = 0) => (typeof x === "number" && x >= min && x <= max ? x : null);
const whole = (x: unknown, max: number, min = 0) => within(typeof x === "number" ? Math.round(x) : x, max, min);

type XR = NonNullable<ReturnType<NonNullable<WorldKit["editorXR"]>>>;
const began = new WeakMap<object, number>(), watched = new WeakSet<object>();
/** Notes when VR begins, for `vrMinutes`. A session already running when the page opened came through a door with the visitor. */
export function watchVR(xr?: XR) {
  if (!xr || watched.has(xr)) return;
  watched.add(xr);
  const running = xr.getSession();
  if (running) began.set(running, 0);
  (xr as Partial<XR>).addEventListener?.("sessionstart", () => {
    const session = xr.getSession();
    if (session) began.set(session, performance.now());
  });
}
/** How much softer the page asks for the edges of the view just now, 0 to 100; null where the browser has no such setting. */
export function askedFoveation(xr?: XR) {
  const state = xr?.getSession()?.renderState as XRRenderState | undefined;
  const layer = (state?.layers?.[0] ?? state?.baseLayer) as { fixedFoveation?: number | null } | null | undefined;
  const asked = typeof layer?.fixedFoveation === "number" ? (xr!.getFoveation?.() ?? null) : null;
  return asked === null ? null : whole(asked * 100, 100);
}
let runs = 0;
function visitNow(xr: XR | undefined, tileSmoothing: boolean): Visit {
  const session = xr?.getSession();
  const since = session ? began.get(session) : undefined;
  return {
    foveationAsked: askedFoveation(xr),
    vrMinutes: since === undefined ? null : Math.min(240, Math.max(0, Math.floor((performance.now() - since) / 60000))),
    runInVisit: Math.min(99, ++runs),
    tileSmoothing,
  };
}
const smoothed = { inPlace: "edges smoothed inside the graphics chip", copy: "edges smoothed with an extra copy of the picture" };
/** "12 minutes in VR before it · speed test 2 of this visit · …": the visit in plain words. */
export function visitLine({ visit: v, drawn, overlap, angles, steps }: Measured) {
  return [
    v.vrMinutes === null ? "" : v.vrMinutes + (v.vrMinutes === 1 ? " minute" : " minutes") + " in VR before it",
    "speed test " + v.runInVisit + " of this visit",
    v.foveationAsked === null ? "this browser has no setting for softer edges of view" : "softer edges of view asked for: " + v.foveationAsked + "%",
    // BitBrowser never offers a page the quick way, and may well use it itself: there only its own word counts.
    drawn.resolve ? smoothed[drawn.resolve] : inBitBrowser() ? "" : "quick edge smoothing " + (v.tileSmoothing ? "offered" : "not offered") + " by the browser",
    // The added-load test says it in a line of its own.
    typeof overlap === "boolean" && !steps ? "overlapped frames " + (overlap ? "on" : "off") : "",
    angles ? "picture " + (angles[0] + angles[1]) + "° wide and " + (angles[2] + angles[3]) + "° high an eye" : "",
  ].filter(Boolean).join(" · ");
}

/** What the page itself can tell. A browser that knows more fills in the rest. */
export function drawnNow(xr?: XR): Drawn {
  const session = xr?.getSession();
  if (!xr || !session) return nothing;
  const state = session.renderState as XRRenderState | undefined;
  const route = state?.layers?.length ? "projection" : state?.baseLayer ? "base" : null;
  const view = xr.getCamera?.()?.cameras?.[0]?.viewport;
  const width = whole(view?.z, 8192, 1), height = whole(view?.w, 8192, 1);
  const sized = width !== null && height !== null;
  // The kit draws with antialias on, which three gives four samples on this route. The base layer's count is the browser's.
  return { route, width: sized ? width : null, height: sized ? height : null, samples: route === "projection" ? 4 : null, backend: null };
}

type Angles = [left: number, right: number, up: number, down: number];
/** How far the left eye's picture reaches to each side, in whole degrees, as the headset set it for this visit. */
export function viewAngles(xr?: XR): Angles | null {
  const m = xr?.getSession() ? xr.getCamera?.()?.cameras?.[0]?.projectionMatrix?.elements : undefined;
  if (!m) return null;
  const angles = [(1 - m[8]) / m[0], (1 + m[8]) / m[0], (1 + m[9]) / m[5], (1 - m[9]) / m[5]].map((t) => whole((Math.atan(t) * 180) / Math.PI, 89, 1));
  return angles.every((a) => a !== null) ? (angles as Angles) : null;
}

type Said = Record<string, unknown> | null;
/**
 * BitBrowser's reading of the graphics chip over the *next* whole seconds (its docs/gpu-time.md): it answers once they
 * have passed, has one reading open at a time, and says null for any other asked meanwhile.
 */
async function ask(seconds: number): Promise<Said> {
  const nswp = (globalThis as { nswp?: { can?: (what: string) => unknown; gpuTime?: (seconds: number) => Promise<Said> } }).nswp;
  try {
    return nswp?.can?.("gpuTime") === true && nswp.gpuTime ? ((await nswp.gpuTime(seconds)) ?? null) : null;
  } catch {
    return null;
  }
}
export { ask as askGraphics };
/** The browser's graphics figures over the next seconds, the time in milliseconds, or null: made-up headsets have none. */
export async function graphicsFigures(seconds: number, emulated = emulatedXR()) {
  const said = emulated ? null : await soon(ask(seconds), seconds * 1000 + 3000);
  return said && {
    gpuMs: typeof said.gpuMs === "number" ? within(said.gpuMs / 100, 600) : null,
    MHz: whole(said.gpuMHz, 2000, 1), busy: whole(said.gpuPct, 100), seconds: whole(said.seconds, 60),
  };
}
/** Whether this browser times graphics at all. One that does can still have nothing to say: a panel was up, or another reading was open. */
export const timesGraphics = () => (globalThis as { nswp?: { can?: (what: string) => unknown } }).nswp?.can?.("gpuTime") === true;
/** So many seconds always hold the two whole readings that an answer needs. Two seconds hardly ever do. */
export const askS = 4;
export const graphicsTime = async (seconds: number, emulated = emulatedXR()) => (await graphicsFigures(seconds, emulated))?.gpuMs ?? null;

/**
 * One step's graphics time and clock that belong together: each second's time beside the clock of that very second. The
 * clock is the mean over those seconds, and the time is weighted by it, so that the two multiplied are the mean work of a
 * second, also where the clock moved within the step. Nothing from a browser that doesn't give its seconds.
 */
export function pairedOf(said: Said): { gpuMs: number; MHz: number; seconds: number } | null {
  const all = Array.isArray(said?.readings) ? (said.readings as Record<string, unknown>[]) : [];
  const pairs = all.map((r) => [r?.gpuMs, r?.gpuMHz] as const).filter((p): p is readonly [number, number] => typeof p[0] === "number" && p[0] >= 0 && p[0] <= 60000 && typeof p[1] === "number" && p[1] > 0 && p[1] <= 2000);
  if (!pairs.length) return null;
  const clocks = pairs.reduce((a, [, MHz]) => a + MHz, 0);
  return { gpuMs: pairs.reduce((a, [ms, MHz]) => a + ms * MHz, 0) / clocks / 100, MHz: clocks / pairs.length, seconds: pairs.length };
}

const known = (d: Drawn) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null)) as Partial<Drawn>;
/** The two views' drawing as one, or a stop where it changed. One missed answer is no change: only two known values that differ are. */
function same(was: Drawn | undefined, now: Drawn): Drawn {
  if (!was) return now;
  for (const k of ["route", "width", "height"] as const) if (was[k] !== null && now[k] !== null && was[k] !== now[k]) throw Error("Drawing changed");
  return { ...now, ...known(was) };
}

/** What the browser itself says of the picture, with its graphics figures. */
function toldOf(said: NonNullable<Said>): Drawn {
  const samples = oneOf([1, 2, 4] as const, said.samples), resolve = oneOf(["inPlace", "copy"] as const, said.resolve);
  return {
    route: oneOf(["base", "projection"] as const, said.route),
    width: whole(said.width, 8192, 1),
    height: whole(said.height, 8192, 1),
    samples,
    backend: oneOf(["opengles", "vulkan", "other"] as const, said.backend),
    // One sample leaves nothing to smooth.
    ...(resolve && samples !== 1 && { resolve }),
  };
}
/** Only seconds wholly inside the call count, and under two of them the browser says null: one second alone was never answered. */
const wordSeconds = 4;
/** What the browser itself says of the picture over the next four seconds, or null. It has one such reading open at a time. */
export async function pictureSaid(emulated = emulatedXR()): Promise<Partial<Drawn> | null> {
  return (await pictureAndEdges(emulated)).told;
}
/** The same one answer, with how sharp the edges of the view are drawn. */
export async function pictureAndEdges(emulated = emulatedXR()): Promise<{ told: Partial<Drawn> | null; drawing: Drawing | null }> {
  const said = emulated ? null : await soon(ask(wordSeconds), wordSeconds * 1000 + 3000);
  return { told: said && known(toldOf(said)), drawing: drawingOf(said) };
}
/** The picture as it is drawn now, once: what the browser says of it goes before what the page can tell. */
export async function pictureNow(xr?: XR, emulated = emulatedXR()): Promise<Drawn> {
  const page = drawnNow(xr), said = page.route ? await pictureSaid(emulated) : null;
  return { ...page, ...said };
}

/** Gathers what drew a run, view by view. A picture that changes size or layer half way makes it two tests, so it stops. */
export class DrawnRun {
  // What the page can tell and what the browser told, each compared only with itself: they needn't count alike.
  private page?: Drawn;
  private told?: Drawn;
  private readonly chips: (Chip | null)[] = [];
  private asked?: Promise<Said>;
  /** The step just read, second by second. */
  paired: ReturnType<typeof pairedOf> = null;
  private readonly working = new HeadsetLoad();
  private load: Load | null = null;
  private readonly visit: Visit;
  private readonly parts: (Parts | null)[] = [];
  private under = false;
  private angles?: Angles | null;
  /** Make it as the test begins. With `loops`, each view is a step of the added-load test, and its frames' parts are asked for too. */
  constructor(private readonly xr: XR | undefined, tileSmoothing = false, private readonly emulated = emulatedXR(), private readonly loops?: Pick<Steps, "loops" | "loopsFrom">) {
    this.visit = visitNow(xr, tileSmoothing);
  }
  /** Call as a view's frames start to be counted, with the whole seconds they are counted for. */
  start(seconds: number) {
    // Once, with the first view: a headset keeps it for the whole visit.
    this.angles ??= viewAngles(this.xr);
    const headset = !!this.xr?.getSession() && !this.emulated;
    this.asked = headset ? ask(seconds) : undefined;
    if (!headset) return;
    // What came between two steps belongs to neither.
    if (this.loops && this.under) void this.working.step();
    this.working.start();
    this.under = true;
  }
  /** Call once after the last view's `read`, and when a test is stopped: the browser reads the headset until then. */
  async end() {
    this.load = await this.working.end();
  }
  /** Call once they are no longer counted. */
  async read() {
    const page = drawnNow(this.xr);
    // At once: every frame from here on is no longer this step's.
    const parts = this.loops ? this.working.step() : undefined;
    const said = this.asked ? await soon(this.asked) : null;
    if (parts) this.parts.push(partsOf(await parts));
    this.asked = undefined;
    this.paired = pairedOf(said);
    this.page = same(this.page, page);
    if (said) this.told = same(this.told, toldOf(said));
    this.chips.push(said && {
      // Hundredths of a millisecond, as it says them.
      gpuMs: typeof said.gpuMs === "number" ? within(said.gpuMs / 100, 600) : null, busy: whole(said.gpuPct, 100), MHz: whole(said.gpuMHz, 2000), stale: whole(said.stale, 4000), seconds: whole(said.seconds, 60),
    });
  }
  /** The chip in the part just read, or null where the browser said nothing. */
  get chip() {
    return this.chips.at(-1) ?? null;
  }
  /** Whether the browser overlapped its frames, once `end` was called. Null is "not known". */
  get overlap() {
    return vrOf(this.working.vr)?.overlapFrames ?? null;
  }
  /** One clock for the whole run: the browser's if it measured anything, with nothing where it didn't, else the page's own. */
  finish(rows: ReadoutRow[]): { rows: ReadoutRow[]; more: Measured } {
    const drawn = { ...(this.page ?? nothing), ...known(this.told ?? nothing) }, { visit, load, overlap, angles = null } = this;
    const steps = this.loops && { steps: { ...this.loops, vr: vrOf(this.working.vr), frameParts: this.parts.some((p) => p) ? this.parts : null, drawOrders: null } };
    // How long it listened is no figure of the chip's.
    if (this.chips.some((c) => c && [c.gpuMs, c.busy, c.MHz, c.stale].some((v) => v !== null)))
      return {
        rows: rows.map((r, i) => ({ ...r, gpuMs: this.chips[i]?.gpuMs ?? null })),
        more: { drawn, graphics: "bitbrowser", chips: this.chips, visit, load, overlap, angles, ...steps },
      };
    return { rows, more: { drawn, graphics: rows.some((r) => r.gpuMs !== null) ? "page" : null, chips: rows.map(() => null), visit, load, overlap, angles, ...steps } };
  }
}

const rates = [72, 80, 90, 120] as const;
/**
 * The refresh rate the frames themselves show, for a browser that won't say: a headset shows each frame for a whole
 * number of refreshes, so the rate is the one whose single refresh enough of them (a fifth) took. Null when none stands out.
 */
export function rateOf(gaps: ArrayLike<number>[]) {
  const seen = rates.map(() => 0);
  let n = 0;
  for (const list of gaps)
    for (let i = 0; i < list.length; i++, n++) {
      const at = rates.findIndex((hz) => Math.abs((list[i] * hz) / 1000 - 1) <= 0.05);
      if (at >= 0) seen[at]++;
    }
  const best = seen.indexOf(Math.max(...seen)), next = Math.max(...seen.filter((_, i) => i !== best));
  return n && seen[best] >= n / 5 && seen[best] >= 2 * next ? rates[best] : null;
}

/**
 * The rate a test's frames are counted against, and how it's known: the headset's own word, else the frames themselves,
 * else 72 in BitBrowser. BitBrowser never tells a page the rate, and a run too slow for single refreshes doesn't show
 * it; but it asks the Quest 3 and 3S for 72 (its patch 0020). It doesn't on a Quest 2 or Pro, so there it stays unknown.
 */
export function knownRate(reported: number | null, gaps: ArrayLike<number>[], session: Readout["session"], agent = globalThis.navigator?.userAgent ?? ""): Pick<Readout, "hz" | "hzSource"> {
  if (reported !== null) return { hz: reported, hzSource: "session" };
  const seen = session === "desktop-flat" ? null : rateOf(gaps);
  if (seen !== null) return { hz: seen, hzSource: "measured" };
  return session === "xr" && inBitBrowser({ ...here(), agent }) && !/\bQuest (2|Pro)\b/.test(agent) ? { hz: 72, hzSource: "declared" } : { hz: null, hzSource: null };
}
/** The headset's rate before a room test begins. Its own pictures say nothing of it: a room at 24 a second shows no single refresh. */
export function rateBefore(xr: XR | undefined, session: Readout["session"]) {
  const { hz, hzSource } = knownRate(xr?.getSession()?.frameRate || null, [], session);
  return { hz, hzSource: hzSource === "declared" ? hzSource : ("session" as const) };
}

const layers = { base: "base layer", projection: "projection layer" }, drivers = { opengles: "OpenGL ES", vulkan: "Vulkan", other: "another driver" };
/** "base layer · 1680 × 1760 an eye · 4x smoothing · OpenGL ES", leaving out what nobody could tell. */
export function drawnLine({ drawn: d }: Measured) {
  return [
    d.route && layers[d.route],
    d.width && d.width + " × " + d.height + " an eye",
    d.samples && (d.samples === 1 ? "no smoothing" : d.samples + "x smoothing"),
    d.backend && drivers[d.backend],
  ].filter(Boolean).join(" · ");
}
/** Who measured the graphics time, so one clock is never read as the other, and the chip in the view that asked most of it. */
export function chipLine(rows: readonly ReadoutRow[], more: Measured) {
  if (more.graphics !== "bitbrowser")
    return [
      inBitBrowser() ? "BitBrowser gave no graphics figures. Keep its menu closed, or update it." : "",
      more.graphics === "page" ? "Graphics time from the page's own timer." : "",
    ].filter(Boolean).join(" ");
  const i = rows.reduce((a, r, b) => ((r.gpuMs ?? -1) > (rows[a].gpuMs ?? -1) ? b : a), 0), chip = more.chips[i];
  return "Graphics time from BitBrowser" + (!chip ? "" : (rows.length > 1 ? ". In " + rows[i].name + ": " : " · ") + [
    "graphics chip " + (chip.busy === null ? "load not known" : chip.busy + "% busy"),
    chip.MHz === null ? "clock not known" : chip.MHz + " MHz",
    chip.stale === null ? "" : chip.stale + " stale frames",
  ].filter(Boolean).join(" · "));
}

const hundredths = (ms: number) => Math.round(ms * 100);
const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
/** The report as it is sent: fixed fields and whole numbers, built anew and never copied from a world or a kit reading. */
export function speedReport(r: Readout, more: Measured, choice: { ran: Ran; keep: boolean }, build = runningBuild()) {
  const map = r.mapName;
  if (!build || !/^[0-9a-f]{32}$/.test(build) || !map || !Object.hasOwn(speedMaps, map) || r.session === "desktop-flat") return;
  // Never a time in VR nobody measured.
  if (more.visit.vrMinutes === null) return;
  const views = isTestMap(r.test), emulated = r.session === "xr-emulated";
  const headset = choice.ran.browser === "bitbrowser" && choice.ran.device in quests, load = headset ? more.load : null;
  const { resolve, ...drawn } = more.drawn;
  return {
    v: 4 as const,
    project: "forge" as const,
    test: views ? ("views" as const) : ("map" as const),
    map,
    mapRoot: r.map,
    // Our own trials' headset. A person's run is never marked.
    synthetic: "__xr" in globalThis,
    nonce: hex(16),
    ran: choice.ran,
    // How hard the headset worked over the whole test: only BitBrowser on a Quest can say.
    load,
    session: r.session,
    build,
    eyes: r.eyes,
    level: r.level,
    reach: r.reach,
    hz: r.hz === null ? null : Math.round(r.hz),
    refreshSource: r.hz === null ? null : r.hzSource,
    ...drawn,
    // Both only as BitBrowser said them. Left out, they read as "not known".
    ...(headset && resolve && { resolve }),
    ...(headset && typeof more.overlap === "boolean" && { overlapFrames: more.overlap }),
    ...(settingsTaken.send && r.settings && { settings: r.settings }),
    viewAngles: more.angles ?? null,
    foveationAsked: more.visit.foveationAsked,
    tileSmoothing: more.visit.tileSmoothing,
    warmupS: Math.round(r.warmupS * 10),
    vrMinutes: more.visit.vrMinutes,
    runInVisit: more.visit.runInVisit,
    seconds: r.seconds,
    graphics: more.graphics,
    keep: choice.keep,
    rows: r.rows.map((x, i) => {
      const chip = more.chips[i];
      return [
        x.frames, hundredths(x.p50Ms), hundredths(x.p95Ms), hundredths(x.peakMs),
        ...(x.workMs === null || x.workP95Ms === null ? [null, null] : [hundredths(x.workMs), hundredths(x.workP95Ms)]),
        x.gpuMs === null ? null : hundredths(x.gpuMs),
        chip?.busy ?? null, chip?.MHz ?? null, chip?.stale ?? null,
        x.calls, x.triangles, x.slowFrames,
        views ? hundredths(x.transitionPeakMs!) : null,
        x.refreshes ?? null,
      ];
    }),
  };
}
/** The added-load test's: the same, without the year's keeping and the landing's gap, and with what was added and where the frames went. */
export function stepsReport(r: Readout, more: Measured, choice: { ran: Ran }, build = runningBuild()) {
  const whole = more.steps && speedReport(r, more, { ...choice, keep: false }, build);
  if (!whole || !more.steps || r.mapName !== "bellwater640" || r.rows.length !== 12) return;
  const { keep: _, overlapFrames: __, rows, ...top } = whole, { loops, loopsFrom, vr, frameParts, drawOrders } = more.steps;
  // An amount can only have been measured by a browser that times graphics.
  if (loopsFrom === "measured" && !more.graphics || loops.length !== 3) return;
  const headset = choice.ran.browser === "bitbrowser" && choice.ran.device in quests;
  return {
    ...top, v: 5 as const, test: "steps" as const,
    // All of them, until BitPulse says these read well.
    synthetic: true,
    workAdded, loops, loopsFrom,
    vr: headset ? vr : null,
    rows: rows.map((x) => [...x.slice(0, 13), x[14]]),
    frameParts: headset ? frameParts : null,
    drawOrders: headset ? drawOrders : null,
  };
}
/** The drawing-order test's: what a speed test says of the run, and its twelve steps. Only BitBrowser times graphics well enough. */
export function orderReport(r: Readout, more: Measured, drawOrders: Order[] | null, choice: { ran: Ran }, build = runningBuild()) {
  const whole = drawOrders && more.graphics === "bitbrowser" && r.mapName === "bellwater640" && speedReport(r, more, { ...choice, keep: false }, build);
  if (!whole) return;
  const { keep: _, rows: __, overlapFrames: ___, viewAngles: ____, ...top } = whole;
  return { ...top, v: 8 as const, test: "order" as const, map: "bellwater640" as const, graphics: "bitbrowser" as const, drawOrders };
}
/** The smaller-picture test's: what is said of its first part, then each part's picture and its three views. */
export function sizeReport(r: Readout, more: Measured, parts: readonly SizePart[], choice: { ran: Ran }, build = runningBuild()) {
  const sent = sizeSent(parts), [first] = parts;
  const whole = sent && r.mapName === "bellwater640" && speedReport(r, { ...more, drawn: first.drawn, visit: first.visit, graphics: "bitbrowser" }, { ...choice, keep: false }, build);
  if (!whole) return;
  const { keep: _, rows: __, overlapFrames: ___, viewAngles: ____, ...top } = whole;
  return { ...top, load: null as Load | null, v: 9 as const, test: "size" as const, map: "bellwater640" as const, graphics: "bitbrowser" as const, ...sent };
}
/** "What costs what": what is said of a run, then each page's picture and its 35 steps. */
export function costReport(r: Readout, more: Measured, parts: readonly CostPart[], choice: { ran: Ran }, build = runningBuild()) {
  const sent = costSent(parts), [first] = parts;
  const whole = sent && r.mapName === "bellwater640" && speedReport(r, { ...more, drawn: first!.drawn, visit: first!.visit, graphics: "bitbrowser" }, { ...choice, keep: false }, build);
  if (!whole) return;
  const { keep: _, rows: __, overlapFrames: ___, viewAngles: ____, ...top } = whole;
  return { ...top, v: 10 as const, test: "costs" as const, map: "bellwater640" as const, graphics: "bitbrowser" as const, ...sent };
}
/** "Sun shadows": what is said of a run, then each page's picture and its 18 steps. */
export function shadowReport(r: Readout, more: Measured, parts: readonly ShadowPart[], choice: { ran: Ran }, build = runningBuild()) {
  const sent = shadowsSent(parts), [first] = parts;
  const whole = sent && r.mapName === "bellwater640" && speedReport(r, { ...more, drawn: first!.drawn, visit: first!.visit, graphics: "bitbrowser" }, { ...choice, keep: false }, build);
  if (!whole) return;
  const { keep: _, rows: __, overlapFrames: ___, viewAngles: ____, ...top } = whole;
  return { ...top, v: 12 as const, test: "shadows" as const, map: "bellwater640" as const, graphics: "bitbrowser" as const, ...sent };
}
export type ShadowReport = NonNullable<ReturnType<typeof shadowReport>>;
export type CostReport = NonNullable<ReturnType<typeof costReport>>;
export type SizeReport = NonNullable<ReturnType<typeof sizeReport>>;
export type OrderReport = NonNullable<ReturnType<typeof orderReport>>;
export type SpeedReport = NonNullable<ReturnType<typeof speedReport>>;
export type StepsReport = NonNullable<ReturnType<typeof stepsReport>>;
/**
 * May a finished test of this map be sent? Only an unchanged public map, on Forge's own page or in BitPortal.
 */
export function speedAllowed(forge: Forge, sample?: Sample) {
  if (!sample || sample !== forge.performanceSample || !forge.ready || forge.busyDrawing || forge.hydrating ||
    forge.team?.active || forge.bench?.active || forge.stream?.editing || !atHome() || unseen()) return false;
  let href = emulatedXR() ? location.href.replace(/[?&]xr=emulate$/, "") : location.href;
  // The dedicated route opens these built-in samples in place. Keep the
  // exact production origin and never treat an arbitrary editor link as one.
  if (speedTests && forge.speedCommand && !forge.published && href === "https://forge.bitblocks.network" + speedPath &&
      ["fern-falls","bellwater640","palmbay640-2"].includes(sample.test)) href = "https://forge.bitblocks.network/";
  if (sample.test === "fern-falls") return !forge.published && href === "https://forge.bitblocks.network/";
  return publicSampleUrl(href, sample.test, forge.published, speedMaps);
}
/** A finished test's result: it goes by itself, or waits in this browser (outbox.ts), and here is what is said of it. */
export class SpeedShare {
  private run?: { readout: Pick<Readout, "session">; when: Date };
  private result?: Result;
  private delivery?: Promise<unknown>;
  async receipt() { await this.delivery; return this.result; }
  constructor(private readonly kit: WorldKit, private readonly forge: Forge) {}
  /** A test ran to its end. Its result goes at once. `orders`: the drawing-order test's steps, null where they say nothing. `answer` is the test's own, said again with what came of sending: one line shows at a time. */
  offer(readout: Readout, more: Measured, sample?: Sample, answer = "", orders?: Order[] | null, sizes?: SizePart[], costs?: CostPart[], shadows?: ShadowPart[]) {
    this.clear();
    if (!speedAllowed(this.forge, sample)) return;
    const run = { readout, when: new Date() }, ran = this.ran(run);
    // The added-load test goes nowhere until its switch is on, and then only from a browser that has sent a speed test before.
    const closed = !sizes && !costs && !shadows && !!more.steps && (!loadTest.send || !sentBefore() || !sharing.on);
    const body = closed ? undefined : shadows ? shadowReport(readout, more, shadows, { ran }) : costs ? costReport(readout, more, costs, { ran }) : sizes ? sizeReport(readout, more, sizes, { ran }) : orders !== undefined ? orderReport(readout, more, orders, { ran }) : more.steps ? stepsReport(readout, more, { ran }) : speedReport(readout, more, { ran, keep: false });
    this.run = run;
    if (!body) return;
    const result: Result = (this.result = { own: true, body, load: sizes ? null : more.load, state: sharing.on ? "unconfirmed" : "off" });
    keep(result);
    if (result.state === "unconfirmed") this.send(answer && answer + " ");
  }
  private send(lead = "") {
    const { result } = this, c = this.kit.controls;
    if (result && canSend(result)) this.delivery = send(result, () => c.add()).then(() => { if (this.result === result) c.say(lead + status(result)); });
  }
  /** Off the page. What wasn't sent stays in this browser, and what is on its way goes on. */
  clear() {
    this.run = this.result = undefined;
  }
  /** Off the page and out of this browser. */
  forget() {
    const nonce = this.result?.body.nonce;
    forget((r) => r.body.nonce === nonce);
    this.clear();
  }
  /** What a run ran in, as it would be sent. */
  ran(run: { readout: Pick<Readout, "session">; when: Date } | undefined = this.run) {
    return ranAs(run?.readout.session, run?.when);
  }
  /** What came of it, and Send again: the first things to read under the answer. */
  rows(section: string, id: string, hidden: () => boolean): UiAction[] {
    const off = () => hidden() || !this.result;
    return [
      { id: id + "-share-status", section, kind: "line", hidden: off, label: () => (this.result ? status(this.result) : ""), act() {} },
      {
        id: id + "-share-send", section, act: () => this.send(),
        label: () => (this.result?.state === "off" ? "Send this one" : "Send again"),
        hidden: () => off() || !canSend(this.result!),
      },
    ];
  }
  /** All of what a result holds when it goes, in words, and which Quest the next one says. */
  details(section: string, id: string, hidden: () => boolean): UiAction[] {
    const line = (n: string, label: () => string, no: () => boolean = () => false): UiAction =>
      ({ id: id + n, section, kind: "line", label, hidden: () => hidden() || !this.result || no(), act() {} });
    const load = () => loadLine(this.result!.body.ran, this.result!.load);
    return [
      line("-share-ran", () => ranLine(this.result!.body.ran)),
      line("-share-load", load, () => this.result!.body.v === 9 || !load()),
      line("-share-what", () => "The result holds these numbers, the map, how it was drawn and Forge's build. BitPulse's operator and the operator's own AI assistants can read it."),
      line("-share-names", () => "The result names your browser and its version, your headset and its software version, the day, how long you had been in VR and how many tests you had run."),
      line("-share-worked", () => "In BitBrowser it also holds how hard the headset worked: graphics and processor use, memory, heat and battery." +
        (this.result?.body.v === 5 ? " And how the headset was set, how old your hands and head were when shown, and where each step's frames went." : ""), () => this.result!.body.v === 9),
      line("-share-when", () => "It goes by itself when a test ends, unless you switch sharing off or your browser asks not to be tracked. Cloudflare sees your IP. BitPulse deletes it after 90 days, and its backups after up to 30 more."),
      {
        id: id + "-share-quest", section, hidden: () => hidden() || !this.run || !asksQuest(this.run.readout.session),
        label: () => "Headset: " + quests[this.ran().device as Quest] + " · change it for the next test",
        act: () => {
          nextQuest(this.ran().device as Quest);
          this.kit.controls.add();
        },
      },
    ];
  }
}
