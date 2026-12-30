import { waterSaid, type WaterShows } from "./water-reflections.js";
import type { TestMap } from "./test-maps.js";
// One readout for Forge's two speed tests (the nine views of Bellwater
// 640 m and "this map"), so a headset screenshot or
// file and a laptop run can be set side by side for a frame-time ratio.
// The saved shape is the one agreed with BitPulse ("forge-readout" v1):
// plain, flat field names; ms rounded to 2 places; no positions, timestamps
// or raw frames. Nothing here sends anything (speed-report.ts does, on a press).

export type Session = "xr" | "xr-emulated" | "desktop-flat";

export type Refreshes = [number, number, number, number];
export type ReadoutRow = {
  name: string;
  frames: number;
  /** Frames ÷ measured seconds. */
  fps: number;
  /** From the start of one frame to the start of the next. */
  p50Ms: number;
  p95Ms: number;
  peakMs: number;
  /** The app's own time per frame, frame callback to the end of the main render: median and p95. */
  workMs: number | null;
  workP95Ms: number | null;
  /** The median of the sampled GPU timer queries (four a second at most) of the main render, or null. */
  gpuMs: number | null;
  /** Median per-frame totals across all eyes. */
  calls: number;
  triangles: number;
  /** Intervals over 1500/72 ms, benchmark.ts's rule. */
  slowFrames: number;
  /** Frames that took 1, 2, 3, and 4 or more refreshes of the headset's screen; left out when its rate isn't known. */
  refreshes?: Refreshes;
  /** Bellwater only: the worst interval from the landing to the measured window. */
  transitionPeakMs?: number;
};

export type Readout = {
  kind: "forge-readout";
  version: 1;
  test: "map" | TestMap | "steps";
  /** The public sample's slug (stress-share.ts `maps`), or null for any other map. */
  mapName: string | null;
  /** The first 8 hex of the running build, or null when the page is unstamped. */
  build: string | null;
  /** The first 8 hex of the recipe's state root, or null for an unsaved map. */
  map: string | null;
  session: Session;
  /** Views rendered per frame: 2 in a stereo headset, 1 at a desk. */
  eyes: number;
  hz: number | null;
  /** Where the browser doesn't say: `measured` from the frames, or `declared`, what BitBrowser asks for (speed-report.ts, `knownRate`). */
  hzSource: "session" | "measured" | "declared" | null;
  /** The frame governor's level (0 full detail … 2 lowest), held for the whole test. */
  level: number;
  /** The streamed rings' reach in metres, held for the whole test; null when the map doesn't stream. */
  reach: number | null;
  /** Seconds discarded before measuring (per view for Bellwater). */
  warmupS: number;
  /** Seconds measured (per view for Bellwater). */
  seconds: number;
  /** Whether the test's own settings held (test-settings.ts). */
  settings?: "set" | "partly";
  /** What stood in the water's reflections (water-reflections.ts): only ever told here, on this device. */
  water?: WaterShows;
  /** In how many of the measured pictures the water really had trees and shore in it, 0 to 1. Its drawing is then in their time and counts. */
  mirrored?: number;
  rows: ReadoutRow[];
};

const two = (n: number) => +n.toFixed(2);
export const slowMs = 1500 / 72;

/** The nearest-rank quantile of the finite values (sorts a copy), or null when there are none. */
export function quantile(xs: ArrayLike<number>, p: number): number | null {
  const sorted = Array.from(xs).filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return two(sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]);
}

/** One row of measured frames, from columns of equal length: intervals, draws, triangles, app work (NaN when unseen). */
export function readoutRow(
  name: string,
  gaps: ArrayLike<number>,
  calls: ArrayLike<number>,
  triangles: ArrayLike<number>,
  work: ArrayLike<number>,
  gpuMs: number | null,
): ReadoutRow {
  const n = gaps.length;
  let elapsed = 0,
    slow = 0;
  for (let i = 0; i < n; i++) {
    if (!calls[i] || !triangles[i]) throw Error("Incomplete view");
    elapsed += gaps[i];
    if (gaps[i] > slowMs) slow++;
  }
  if (n < 3 || !(elapsed > 0)) throw Error("Incomplete view");
  return {
    name,
    frames: n,
    fps: +((1000 * n) / elapsed).toFixed(1),
    p50Ms: quantile(gaps, 0.5)!,
    p95Ms: quantile(gaps, 0.95)!,
    peakMs: quantile(gaps, 1)!,
    workMs: quantile(work, 0.5),
    workP95Ms: quantile(work, 0.95),
    gpuMs: gpuMs === null ? null : two(gpuMs),
    calls: quantile(calls, 0.5)!,
    triangles: quantile(triangles, 0.5)!,
    slowFrames: slow,
  };
}

/** How frames were paced: each interval as the nearest whole number of refreshes. */
export function refreshCounts(gaps: ArrayLike<number>, hz: number | null): Refreshes | undefined {
  if (hz === null) return;
  const counts: Refreshes = [0, 0, 0, 0];
  for (let i = 0; i < gaps.length; i++) counts[Math.min(4, Math.max(1, Math.round((gaps[i] * hz) / 1000))) - 1]++;
  return counts;
}
/** "in fires: frames held for 1 refresh: 12, 2: 190, 3: 8, 4 or more: 0": the slowest view's. */
export function pacedLine(rows: readonly ReadoutRow[]) {
  const w = worstView(rows);
  if (!w?.refreshes) return "";
  const [a, b, c, d] = w.refreshes;
  return (rows.length > 1 ? "in " + w.name + ": " : "") + "frames held for 1 refresh: " + a + ", 2: " + b + ", 3: " + c + ", 4 or more: " + d;
}

export const short = (hex?: string | null) => (hex && /^[0-9a-f]{8}/i.test(hex) ? hex.slice(0, 8).toLowerCase() : null);

export function sessionOf(xr: boolean, emulated = emulatedXR()): Session {
  return !xr ? "desktop-flat" : emulated ? "xr-emulated" : "xr";
}

/** IWER in a trial (it installs `__xr`) or the kit's `?xr=emulate`. Read once per test, never per frame. */
export function emulatedXR() {
  try {
    return "__xr" in globalThis || new URLSearchParams(globalThis.location?.search ?? "").get("xr") === "emulate";
  } catch {
    return false;
  }
}

export function validHz(hz: unknown) {
  return typeof hz === "number" && Number.isFinite(hz) && hz > 0 && hz <= 500 ? hz : null;
}

type Rated = {
  frameRate?: number;
  supportedFrameRates?: ArrayLike<number>;
  updateTargetFrameRate?(hz: number): Promise<void>;
};
/**
 * Ask the headset for 72 Hz, the rate the answer is about: at 90 Hz slightly late frames drop a world to 45 FPS that
 * would hold 72. Resolves to what puts the old rate back, or nothing where there is nothing to
 * put back. A headset that never answers is waited for 2 s; the tests read the rate it then says it runs at.
 */
export async function ask72(session: Rated) {
  const before = validHz(session.frameRate);
  if (before === null || before === 72 || !session.updateTargetFrameRate || !Array.from(session.supportedFrameRates ?? []).includes(72)) return;
  try {
    await Promise.race([session.updateTargetFrameRate(72), new Promise((resolve) => setTimeout(resolve, 2000))]);
  } catch {
    return;
  }
  return () => session.updateTargetFrameRate!(before);
}

const ms = (n: number) => String(two(n));

// GPU time is always named: a slow frame on a Quest is mostly the GPU's, so a readout that leaves it out unsaid
// reads as if the app's own work were the whole story.
const gpuWords = (g: number | null) => (g === null ? "gpu not reported" : "gpu " + ms(g) + " ms");

/** "72 FPS · p95 13.9 ms · peak 41.2 ms · work 6.1 ms · gpu 9.4 ms" (work only when known). */
export function timingLine(t: Pick<ReadoutRow, "fps" | "p95Ms" | "peakMs" | "workMs" | "gpuMs">) {
  return [
    t.fps + " FPS",
    "p95 " + ms(t.p95Ms) + " ms",
    "peak " + ms(t.peakMs) + " ms",
    t.workMs === null ? "" : "work " + ms(t.workMs) + " ms",
    gpuWords(t.gpuMs),
  ]
    .filter(Boolean)
    .join(" · ");
}

const mirroredWords = (share?: number) => share === undefined ? "" : !share ? ", none in view" : share > 0.995 ? ", in every picture" : ", in " + Math.min(99, Math.max(1, Math.round(100 * share))) + " % of the pictures";

/** "2 eyes · 72 Hz · level 0 held · build abcd1234 · map 1234abcd · xr" */
export function identityLine(r: Pick<Readout, "eyes" | "hz" | "hzSource" | "level" | "build" | "map" | "session" | "water" | "mirrored">) {
  return [
    r.eyes === 1 ? "1 view" : r.eyes + " eyes",
    r.hz === null ? "refresh rate isn't known" : r.hzSource === "measured" ? "about " + r.hz + " Hz, from the frame times" : two(r.hz) + (r.hzSource === "declared" ? " Hz asked for by BitBrowser, not confirmed" : " Hz"),
    "level " + r.level + " held",
    "build " + (r.build ?? "?"),
    "map " + (r.map ?? "?"),
    r.session,
    ...(r.water ? ["reflections in water: " + waterSaid[r.water].toLowerCase() + (r.water === "shore" ? mirroredWords(r.mirrored) : "")] : []),
  ].join(" · ");
}

/** "D draws · T triangles · " + the identity line: Test this map's second wrist line. */
export function sceneLine(r: Readout) {
  const row = r.rows[0];
  return row.calls + " draws · " + row.triangles + " triangles · " + identityLine(r);
}

/** "fires 71.9 FPS · p95 14.2 · peak 22.1 · work 6.3 · gpu 9.1 ms": one compact wrist row per view. */
export function viewLine(r: ReadoutRow) {
  return (
    r.name + " " + r.fps + " FPS · p95 " + ms(r.p95Ms) + " · peak " + ms(r.peakMs) +
    (r.workMs === null ? "" : " · work " + ms(r.workMs)) + " · " + (r.gpuMs === null ? "gpu ?" : "gpu " + ms(r.gpuMs)) + " ms" +
    (r.refreshes ? " · held 1, 2, 3, 4+ refreshes: " + r.refreshes.join(", ") : "")
  );
}

/** The view with the highest p95 (then the highest peak). */
export function worstView<R extends Pick<ReadoutRow, "p95Ms" | "peakMs">>(rows: readonly R[]) {
  let worst: R | undefined;
  for (const r of rows)
    if (!worst || r.p95Ms > worst.p95Ms || (r.p95Ms === worst.p95Ms && r.peakMs > worst.peakMs)) worst = r;
  return worst;
}

export function worstLine(rows: readonly ReadoutRow[]) {
  const w = worstView(rows);
  return w ? "worst view: " + w.name + " " + timingLine(w) : "";
}

/**
 * A made-up headset's test on the console, for our own trials to read. A real headset's results go nowhere but by Send
 * (speed-report.ts). A test that stops early prints no result.
 */
export function perfLog(session: Readout["session"]) {
  const run = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
  const say = (what: string, rest: string) => {
    if (session === "xr-emulated") console.info("FORGE-PERF " + what + " " + run + " " + rest);
  };
  return {
    start: (view: string) => say("start", view),
    end: (view: string) => say("end", view),
    /** The added-load test: how many loops added how many milliseconds of graphics, try by try. */
    tries: (t: readonly (readonly [number, number])[]) => say("tries", JSON.stringify(t)),
    result: (r: Readout) => say("result", JSON.stringify(r)),
  };
}

const budgetMs = 1000 / 72;
/**
 * The first line of a result: did it hold 72, and if not, what held it back. From the slowest view. Smooth from
 * 71 FPS, nearly from 65; a cause is named once it fills 85% of the 13.9 ms a frame has. A real headset only: at a desk
 * the screen sets the rate, and a made-up headset is held to the computer's, so that one gets its costs and no answer.
 * A headset that ran at another rate has it named, and is told "no" only where a frame costs more than 72 allows.
 */
export function verdictLine(r: Pick<Readout, "rows" | "session" | "hz">) {
  if (r.session === "desktop-flat" || !r.rows.length) return "";
  if (r.session === "xr-emulated") {
    const most = (what: "workMs" | "gpuMs", words: string) => {
      const w = r.rows.reduce((a, b) => ((b[what] ?? -1) > (a[what] ?? -1) ? b : a));
      return w[what] === null ? "" : ms(w[what]) + " ms of " + words + (r.rows.length > 1 ? " in " + w.name : "");
    };
    const costs = [most("workMs", "Forge's own work"), most("gpuMs", "graphics")].filter(Boolean).join(" and ");
    return "Not a real headset, so no answer about 72." + (costs && " The most a frame costs is " + costs + ".");
  }
  // Views the headset holds at the same rate differ by a hair of it, so among those the dearest is the one to name.
  const fps = Math.min(...r.rows.map((x) => x.fps)), cost = (x: ReadoutRow) => Math.max(x.workMs ?? 0, x.gpuMs ?? 0);
  const w = r.rows.filter((x) => x.fps <= fps + 1).reduce((a, b) => (cost(b) > cost(a) ? b : a));
  const where = r.rows.length > 1 ? " at the slowest view, " + w.name : "";
  const other = r.hz !== null && Math.abs(r.hz - 72) >= 1 ? "The headset ran at " + two(r.hz) + " Hz, not 72" : "";
  if (fps >= 71) return "Smooth: yes. " + fps + " FPS" + where + "." + (other && " " + other + ".");
  const most = Math.max(w.workMs ?? 0, w.gpuMs ?? 0), allows = " ms a frame, and 72 FPS allows 13.9.";
  const why = most >= 0.85 * budgetMs
    ? (most === w.gpuMs ? "Graphics takes " : "Forge's own work takes ") + ms(most) + allows
    : w.gpuMs === null
      // A Quest's browsers never report it (Chromium keeps the timer off on Android), so say what the rest suggests.
      ? w.workMs === null ? "What holds it back was not recorded." : "Forge's own work is " + ms(w.workMs) + " ms, so it's probably graphics (graphics time not recorded)."
      : "Neither graphics (" + ms(w.gpuMs) + " ms) nor Forge's own work" + (w.workMs === null ? "" : " (" + ms(w.workMs) + " ms)") +
        " fills the frame, so it is something this test does not time.";
  if (other && most < budgetMs) return other + ", so no answer about 72. " + fps + " FPS" + where + ". " + why;
  return "Smooth: " + (fps >= 65 ? "nearly. " : "no. ") + fps + " FPS" + where + ". " + why + (other && " " + other + ".");
}

type Held = { hold(): number; release(): void };
type Reach = { reach: number; pin(on: boolean): boolean };

/**
 * Full detail for one test: governor level 0, no effects' pressure and, when
 * the map streams, the full reach. What was there comes back on release.
 * `widened` is called when the reach grew: a visitor standing still has not
 * read those pages, so the caller must fetch them before it measures.
 */
export function holdDetail(budget: Held, pressure?: Reach, widened?: () => void) {
  const level = budget.hold();
  if (pressure?.pin(true)) widened?.();
  let held = true;
  return {
    level,
    /** Metres (StreamPressure counts millimetres). */
    reach: pressure ? pressure.reach / 1000 : null,
    release() {
      if (!held) return;
      held = false;
      budget.release();
      pressure?.pin(false);
    },
  };
}

/** Save a result as a JSON file on this device (a download; nothing is sent). */
export function saveJSON(report: object, name: string) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  link.href = url;
  link.download = name;
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

/**
 * GPU time of the main render (shadows and both eyes with it), sampled with
 * asynchronous timer queries, four a second at most, so a 3 s view has about
 * a dozen. Never waits on a result or touches another owner's query. Results
 * land in a fixed buffer: no per-frame allocation.
 */
export class GpuSampler {
  private timer?: Timer | null;
  private gl?: WebGL2RenderingContext;
  private pending?: WebGLQuery;
  private active = false;
  private next = 0;
  private readonly samples = new Float64Array(256);
  private count = 0;

  begin(context: WebGLRenderingContext | WebGL2RenderingContext, now: number) {
    if (now < this.next || this.active || this.timer === null || !("createQuery" in context)) return;
    this.next = now + 250;
    try {
      const gl = (this.gl = context);
      const ext = (this.timer ??= gl.getExtension("EXT_disjoint_timer_query_webgl2") as Timer | null);
      if (!ext || gl.isContextLost()) return;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (this.pending) {
        if (!disjoint) {
          if (!gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)) return;
          this.add(gl.getQueryParameter(this.pending, gl.QUERY_RESULT) / 1e6);
        }
        gl.deleteQuery(this.pending);
        this.pending = undefined;
      }
      if (disjoint || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
      const q = gl.createQuery();
      if (!q) return;
      this.pending = q;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      this.active = true;
    } catch {
      this.dispose();
    }
  }
  end() {
    if (!this.active || !this.timer) return;
    this.active = false;
    try {
      this.gl!.endQuery(this.timer.TIME_ELAPSED_EXT);
    } catch {
      this.dispose();
    }
  }
  add(gpuMs: number) {
    if (!Number.isFinite(gpuMs) || gpuMs < 0) return;
    this.samples[this.count % this.samples.length] = gpuMs;
    this.count++;
  }
  /** The median of the samples since the last take, then start afresh; null when none arrived. */
  take() {
    const n = Math.min(this.count, this.samples.length);
    this.count = 0;
    return quantile(this.samples.subarray(0, n), 0.5);
  }
  /** Stop: drop an unread query and forget the samples. The next test starts clean. */
  stop() {
    const gl = this.gl;
    try {
      if (gl && this.pending) {
        if (this.active && this.timer) gl.endQuery(this.timer.TIME_ELAPSED_EXT);
        gl.deleteQuery(this.pending);
      }
    } catch {
      /* Context already gone. */
    }
    this.pending = undefined;
    this.active = false;
    this.next = this.count = 0;
  }
  private dispose() {
    this.stop();
    this.timer = null;
  }
}

/**
 * The clock the two tests read each frame: the main loop stamps the frame's
 * own start, the main render's end reads that and the app's work time.
 */
export class TestClock {
  readonly gpu = new GpuSampler();
  /** Milliseconds of page work the added-load test puts into every frame, inside what counts as the app's own. */
  added = 0;
  private start = NaN;
  private pictures = 0;
  private mirrored = 0;
  /** One picture of a test, and whether the water had trees and shore in it. */
  saw(mirror: boolean) {
    this.pictures++;
    if (mirror) this.mirrored++;
  }
  /** The share of those pictures since the last take, or null without any. */
  takeMirrored() {
    const share = this.pictures ? this.mirrored / this.pictures : null;
    this.pictures = this.mirrored = 0;
    return share;
  }
  frameStart(now: number) {
    this.start = now;
    if (this.added > 0) for (const until = performance.now() + this.added; performance.now() < until; );
  }
  /** When this frame began, or `now` when its start wasn't seen. Read it before `work`. */
  started(now: number) {
    return this.start <= now ? this.start : now;
  }
  /** The app's work this frame (ms), or NaN when the frame's start wasn't seen. Reads once per frame. */
  work(now: number) {
    const w = now - this.start;
    this.start = NaN;
    return w >= 0 && w < 10000 ? w : NaN;
  }
}
