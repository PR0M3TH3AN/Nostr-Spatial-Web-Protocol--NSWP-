import { isTestMap } from "./test-maps.js";
import { runningBuild } from "nswp-sdk/three";
import { arrivesUnseen } from "nswp-sdk/menu";
import { loadTest, partsOf, vrOf, workAdded, type Parts, type Steps } from "./added-load.js";
import { HeadsetLoad, soon, type Load } from "./headset-load.js";
import { here, inBitBrowser, loadLine, namedQuest, quests, ranLine, whatRan, type Quest, type Ran } from "./ran.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { asksNotToBeTracked, sharing } from "./share-tests.js";
import { inbox, maps, post, publicSampleUrl, type Sample } from "./stress-share.js";
import { emulatedXR, type Readout, type ReadoutRow } from "./test-readout.js";

// One report for both speed tests (the nine views and "this map"), built from the numbers on screen. It goes by itself
// when a test has run to its end, unless sharing is switched off or the browser asks not to be tracked (share-tests.ts).

export const speedMaps: Record<string, string> = {
  ...maps,
  "lantern-tarn": "Lantern Tarn",
  "pump-house": "Pump House",
  ferry: "Ferry",
  "split-falls": "Split Falls",
  "oak-grove": "Oak Grove",
};

/** How the headset's picture was drawn: which layer, one eye's size, its smoothing and what drew it. */
export type Drawn = {
  route: "base" | "projection" | null;
  width: number | null;
  height: number | null;
  samples: 1 | 2 | 4 | null;
  backend: "opengles" | "vulkan" | "other" | null;
};
/** One view's graphics chip, from a browser that can read it (BitBrowser). */
type Chip = { gpuMs: number | null; busy: number | null; MHz: number | null; stale: number | null };
export type Measured = { drawn: Drawn; graphics: "page" | "bitbrowser" | null; chips: (Chip | null)[]; visit: Visit; load: Load | null; /** The added-load test only. */ steps?: Steps };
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
let runs = 0;
function visitNow(xr: XR | undefined, tileSmoothing: boolean): Visit {
  const session = xr?.getSession(), state = session?.renderState as XRRenderState | undefined;
  const layer = (state?.layers?.[0] ?? state?.baseLayer) as { fixedFoveation?: number | null } | null | undefined;
  const asked = typeof layer?.fixedFoveation === "number" ? (xr!.getFoveation?.() ?? null) : null;
  const since = session ? began.get(session) : undefined;
  return {
    foveationAsked: asked === null ? null : whole(asked * 100, 100),
    vrMinutes: since === undefined ? null : Math.min(240, Math.max(0, Math.floor((performance.now() - since) / 60000))),
    runInVisit: Math.min(99, ++runs),
    tileSmoothing,
  };
}
/** "12 minutes in VR before it · speed test 2 of this visit · …": the visit in plain words. */
export function visitLine({ visit: v }: Measured) {
  return [
    v.vrMinutes === null ? "" : v.vrMinutes + (v.vrMinutes === 1 ? " minute" : " minutes") + " in VR before it",
    "speed test " + v.runInVisit + " of this visit",
    v.foveationAsked === null ? "this browser has no setting for softer edges of view" : "softer edges of view asked for: " + v.foveationAsked + "%",
    "quick edge smoothing " + (v.tileSmoothing ? "offered" : "not offered") + " by the browser",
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
/** The browser's graphics figures over the next seconds, the time in milliseconds, or null: made-up headsets have none. */
export async function graphicsFigures(seconds: number, emulated = emulatedXR()) {
  const said = emulated ? null : await soon(ask(seconds), seconds * 1000 + 3000);
  return said && {
    gpuMs: typeof said.gpuMs === "number" ? within(said.gpuMs / 100, 600) : null,
    MHz: whole(said.gpuMHz, 2000, 1), busy: whole(said.gpuPct, 100), seconds: whole(said.seconds, 60),
  };
}
export const graphicsTime = async (seconds: number, emulated = emulatedXR()) => (await graphicsFigures(seconds, emulated))?.gpuMs ?? null;

const known = (d: Drawn) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null)) as Partial<Drawn>;
/** The two views' drawing as one, or a stop where it changed. One missed answer is no change: only two known values that differ are. */
function same(was: Drawn | undefined, now: Drawn): Drawn {
  if (!was) return now;
  for (const k of ["route", "width", "height"] as const) if (was[k] !== null && now[k] !== null && was[k] !== now[k]) throw Error("Drawing changed");
  return { ...now, ...known(was) };
}

/** Gathers what drew a run, view by view. A picture that changes size or layer half way makes it two tests, so it stops. */
export class DrawnRun {
  // What the page can tell and what the browser told, each compared only with itself: they needn't count alike.
  private page?: Drawn;
  private told?: Drawn;
  private readonly chips: (Chip | null)[] = [];
  private asked?: Promise<Said>;
  private readonly working = new HeadsetLoad();
  private load: Load | null = null;
  private readonly visit: Visit;
  private readonly parts: (Parts | null)[] = [];
  private under = false;
  /** Make it as the test begins. With `loops`, each view is a step of the added-load test, and its frames' parts are asked for too. */
  constructor(private readonly xr: XR | undefined, tileSmoothing = false, private readonly emulated = emulatedXR(), private readonly loops?: Pick<Steps, "loops" | "loopsFrom">) {
    this.visit = visitNow(xr, tileSmoothing);
  }
  /** Call as a view's frames start to be counted, with the whole seconds they are counted for. */
  start(seconds: number) {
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
    this.page = same(this.page, page);
    if (said)
      this.told = same(this.told, {
        route: oneOf(["base", "projection"] as const, said.route),
        width: whole(said.width, 8192, 1),
        height: whole(said.height, 8192, 1),
        samples: oneOf([1, 2, 4] as const, said.samples),
        backend: oneOf(["opengles", "vulkan", "other"] as const, said.backend),
      });
    this.chips.push(said && {
      // Hundredths of a millisecond, as it says them.
      gpuMs: typeof said.gpuMs === "number" ? within(said.gpuMs / 100, 600) : null, busy: whole(said.gpuPct, 100), MHz: whole(said.gpuMHz, 2000), stale: whole(said.stale, 4000),
    });
  }
  /** One clock for the whole run: the browser's if it measured anything, with nothing where it didn't, else the page's own. */
  finish(rows: ReadoutRow[]): { rows: ReadoutRow[]; more: Measured } {
    const drawn = { ...(this.page ?? nothing), ...known(this.told ?? nothing) }, { visit, load } = this;
    const steps = this.loops && { steps: { ...this.loops, vr: vrOf(this.working.vr), frameParts: this.parts.some((p) => p) ? this.parts : null, drawOrders: null } };
    if (this.chips.some((c) => c && Object.values(c).some((v) => v !== null)))
      return {
        rows: rows.map((r, i) => ({ ...r, gpuMs: this.chips[i]?.gpuMs ?? null })),
        more: { drawn, graphics: "bitbrowser", chips: this.chips, visit, load, ...steps },
      };
    return { rows, more: { drawn, graphics: rows.some((r) => r.gpuMs !== null) ? "page" : null, chips: rows.map(() => null), visit, load, ...steps } };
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

/**
 * No real headset had filled `load` before this build. Until BitPulse has read one back, a report that has it goes
 * marked as a test, and the person is told so before Send. Remove this once BitPulse says it reads well.
 */
export const loadIsNew = (l: Load | null) => l !== null;

const hundredths = (ms: number) => Math.round(ms * 100);
const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
/** The report as it is sent: fixed fields and whole numbers, built anew and never copied from a world or a kit reading. */
export function speedReport(r: Readout, more: Measured, choice: { ran: Ran; keep: boolean }, build = runningBuild()) {
  const map = r.mapName;
  if (!build || !/^[0-9a-f]{32}$/.test(build) || !map || !Object.hasOwn(speedMaps, map) || r.session === "desktop-flat") return;
  // Never a time in VR nobody measured.
  if (more.visit.vrMinutes === null) return;
  const views = isTestMap(r.test), emulated = r.session === "xr-emulated";
  const load = choice.ran.browser === "bitbrowser" && choice.ran.device in quests ? more.load : null;
  return {
    v: 4 as const,
    project: "forge" as const,
    test: views ? ("views" as const) : ("map" as const),
    map,
    mapRoot: r.map,
    // Our own trials' headset, or the first ones with the headset's load.
    synthetic: "__xr" in globalThis || loadIsNew(load),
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
    ...more.drawn,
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
  const { keep: _, rows, ...top } = whole, { loops, loopsFrom, vr, frameParts, drawOrders } = more.steps;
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
export type SpeedReport = NonNullable<ReturnType<typeof speedReport>>;
export type StepsReport = NonNullable<ReturnType<typeof stepsReport>>;
/**
 * May a finished test of this map be sent? Only an unchanged public map, on Forge's own page.
 */
export function speedAllowed(forge: Forge, sample?: Sample) {
  if (!sample || sample !== forge.performanceSample || !forge.ready || forge.busyDrawing || forge.hydrating ||
    forge.team?.active || forge.bench?.active || forge.stream?.editing || window.top !== window || unseen()) return false;
  const href = emulatedXR() ? location.href.replace(/[?&]xr=emulate$/, "") : location.href;
  return publicSampleUrl(href, sample.test, forge.published, speedMaps);
}
function unseen() {
  try {
    if (localStorage.getItem("nswp:unseen") === "1") return true;
  } catch {
    /* Storage unavailable: the kit's own answer stands. */
  }
  return arrivesUnseen();
}

type State = "ready" | "sending" | "sent" | "unconfirmed" | "full" | "limit" | "closed" | "refused";
const words: Record<State, string> = {
  ready: "", sending: "Sending the result to BitPulse…", sent: "Sent. BitPulse has it",
  unconfirmed: "Not confirmed. Send it again, or save it.",
  full: "BitPulse has no room just now. Try later, or save it.",
  limit: "BitPulse has had enough for now. Try later, or save it.",
  closed: "BitPulse isn't taking these yet. Save it, or try later.",
  refused: "BitPulse doesn't take this test yet. Save it, or try later.",
};
const answers: Record<number, State> = { 204: "sent", 400: "refused", 403: "refused", 404: "closed", 413: "refused", 429: "limit", 503: "closed", 507: "full" };
const QUEST = "forge:speed-quest", SENT = "forge:speed-sent";
/** BitPulse has taken a speed test from this browser before. Kept on this device alone: only that it happened, not when or what. */
export function sentBefore() {
  try {
    return localStorage.getItem(SENT) === "1";
  } catch {
    return false;
  }
}

/** A finished test's result on its way: what goes, what came of it, and the one question only the person can answer. */
export class SpeedShare {
  private run?: { readout: Readout; more: Measured; sample: Sample; when: Date };
  private body?: SpeedReport | StepsReport;
  private state: State = "ready";
  private request?: AbortController;
  /** Why this result stayed here as its test ended. Switching sharing on later is for the next one. */
  private why = "";
  /** The test's own answer, said again with what came of sending it: one line shows at a time. */
  private lead = "";
  /** Which Quest the person says this is, where the browser doesn't name it or may be a step behind. */
  private quest: Quest | null = null;
  constructor(private readonly kit: WorldKit, private readonly forge: Forge) {
    try {
      const said = localStorage.getItem(QUEST);
      if (said && Object.hasOwn(quests, said)) this.quest = said as Quest;
    } catch {
      /* Asked again, then. */
    }
  }
  /** A test ran to its end. Its result goes at once, or as soon as they have said which Quest it is. */
  offer(readout: Readout, more: Measured, sample?: Sample, answer = "") {
    this.clear();
    this.lead = answer && answer + " ";
    const run = { readout, more, when: new Date() };
    if (!sample || !this.report({ ...run, sample })) return;
    this.run = { ...run, sample };
    this.why = this.stays();
    if (!this.unanswered()) void this.send();
  }
  private report(run: NonNullable<typeof this.run>) {
    const ran = this.ran(run);
    return run.more.steps ? stepsReport(run.readout, run.more, { ran }) : speedReport(run.readout, run.more, { ran, keep: false });
  }
  /** The added-load test goes nowhere until its switch is on, and then only from a browser that has sent a speed test before. */
  private closed = () => !!this.run?.more.steps && (!loadTest.send || !sentBefore());
  clear() {
    this.request?.abort();
    this.request = this.run = this.body = undefined;
    this.state = "ready";
    this.why = "";
  }
  /** Asked in a real headset whose browser names no Quest, or only "Quest 3", which a 3S may be called too. */
  private asks = (session?: Readout["session"]) =>
    session === "xr" && [null, "quest_3"].includes(namedQuest()) && whatRan({ emulated: false, person: null }).device !== "desktop";
  /** What a run ran in, as it would be sent. */
  ran(run: { readout: Pick<Readout, "session">; when: Date } | undefined = this.run) {
    const session = run?.readout.session;
    return whatRan({ emulated: session === "xr-emulated", person: this.asks(session) ? this.quest : null, now: run?.when });
  }
  /** BitBrowser never names the Quest, and its graphics figures mean nothing without it. */
  private unanswered = () => inBitBrowser() && this.ran().device === "unspecified";
  /** It could go: a public map, and the test's own switch. */
  private open = () => !!this.run && !this.closed() && speedAllowed(this.forge, this.run.sample);
  /** Why a result that could go stays here, or nothing. */
  private stays = () => this.why ? this.why : asksNotToBeTracked() ? "Your browser asks not to be tracked, so this result stays here."
    : sharing.on ? "" : "Sharing test results is off, so this result stays here.";
  private waits = () => this.open() && !this.stays() && !this.body && this.unanswered();
  /** Once by itself. After a failure a press sends the same report again, byte for byte. */
  async send() {
    const run = this.run;
    if (!run || this.request || this.state === "sent" || !this.open() || this.stays() || !this.body && this.unanswered()) return;
    const body = (this.body ??= this.report(run));
    if (!body) return;
    const request = (this.request = new AbortController()), c = this.kit.controls;
    this.state = "sending";
    c.add();
    let state: State = "unconfirmed";
    try {
      state = answers[await post(body, request.signal, inbox.automatic)] ?? "unconfirmed";
    } catch {
      /* No answer: it may or may not have arrived. */
    }
    if (request.signal.aborted) return;
    this.request = undefined;
    this.state = state;
    if (state === "sent" && body.v === 4) {
      try {
        localStorage.setItem(SENT, "1");
      } catch {
        /* Then this browser counts as one that never sent any. */
      }
    }
    c.add();
    c.say(this.lead + this.status());
    this.lead = "";
  }
  private status = () => words[this.state] + (this.state === "sent" && this.body ? " · " + this.body.nonce.slice(0, 10) : "");
  private answer(quest: Quest) {
    this.quest = quest;
    try {
      localStorage.setItem(QUEST, quest);
    } catch {
      /* For this visit only, then. */
    }
    this.kit.controls.add();
  }
  /** What came of it, the question and Send again: the first things to read under the answer. */
  rows(section: string, id: string, hidden: () => boolean): UiAction[] {
    const c = this.kit.controls;
    const line = (n: string, label: () => string, off: () => boolean) =>
      ({ id: id + n, section, kind: "line" as const, label, hidden: () => hidden() || off(), act() {} });
    return [
      line("-share-status", this.status, () => !words[this.state]),
      line("-share-stays", this.stays, () => !this.open() || !!this.body || !this.stays()),
      line("-share-which", () => "Which Quest is this? Your browser doesn't say. The result goes as soon as you choose.", () => !this.waits()),
      ...(Object.keys(quests) as Quest[]).map((quest) => ({
        id: id + "-share-is-" + quest, section, label: quests[quest], hidden: () => hidden() || !this.waits(),
        act: () => { this.answer(quest); void this.send(); },
      })),
      {
        id: id + "-share-send", section, label: "Send again", act: () => { void this.send(); },
        hidden: () => hidden() || !this.open() || !!this.stays() || !this.body || this.state === "sending" || this.state === "sent",
      },
    ];
  }
  /** All of what a result holds when it goes, in words, and which Quest the next one says. */
  details(section: string, id: string, hidden: () => boolean): UiAction[] {
    const off = () => !this.open() || !!this.stays();
    const line = (n: string, label: () => string, no: () => boolean = () => false) =>
      ({ id: id + n, section, kind: "line" as const, label, hidden: () => hidden() || off() || no(), act() {} });
    return [
      line("-share-ran", () => ranLine(this.ran())),
      line("-share-load", () => loadLine(this.ran(), this.run?.more.load), () => !loadLine(this.ran(), this.run?.more.load)),
      line("-share-new", () => "The headset's own figures are new here, so this goes marked as a test. It is a real run, but BitPulse keeps it out of the averages and comparisons.", () => !loadIsNew(this.run?.more.load ?? null)),
      line("-share-what", () => "BitPulse's private operator gets these numbers, the map, how it was drawn and Forge's build."),
      line("-share-names", () => "The result names your browser and its version, your headset and its software version, the day, how long you had been in VR and how many tests you had run."),
      line("-share-worked", () => "In BitBrowser it also holds how hard the headset worked: graphics and processor use, memory, heat and battery." +
        (this.run?.more.steps ? " And how the headset was set, how old your hands and head were when shown, and where each step's frames went." : "")),
      line("-share-when", () => "It goes when a test ends, unless you switch sharing off or your browser asks not to be tracked. Cloudflare sees your IP. Kept up to 90 days, then up to 30 days in backups."),
      {
        id: id + "-share-quest", section, hidden: () => hidden() || !this.run || !this.asks(this.run.readout.session) || !(this.ran().device in quests),
        label: () => "Headset: " + quests[this.ran().device as Quest] + (this.body ? " · change it for the next test" : " · press to change"),
        act: () => {
          const all = Object.keys(quests) as Quest[];
          this.answer(all[(all.indexOf(this.ran().device as Quest) + 1) % all.length]);
        },
      },
    ];
  }
}
