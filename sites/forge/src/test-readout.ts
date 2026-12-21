// One readout for Forge's two local performance tests ("Test this map
// locally" and "Quest 3S · Compare locally"), so a headset screenshot or
// file and a laptop run can be set side by side for a frame-time ratio.
// The saved shape is the one agreed with BitPulse ("forge-readout" v1):
// plain, flat field names; ms rounded to 2 places; no positions, timestamps
// or raw frames. Nothing here sends anything: results stay on the device.

export type Session = "xr" | "xr-emulated" | "desktop-flat";

export type ReadoutRow = {
  name: string;
  frames: number;
  /** Frames ÷ measured seconds. */
  fps: number;
  /** Frame intervals. */
  p50Ms: number;
  p95Ms: number;
  peakMs: number;
  /** The app's own time per frame, frame callback to the end of the main render: median and p95. */
  workMs: number | null;
  workP95Ms: number | null;
  /** The median of the sampled GPU timer queries (one a second at most) of the main render, or null. */
  gpuMs: number | null;
  /** Median per-frame totals across all eyes. */
  calls: number;
  triangles: number;
  /** Intervals over 1500/72 ms, benchmark.ts's rule. */
  slowFrames: number;
  /** Bellwater only: the worst interval from the landing to the measured window. */
  transitionPeakMs?: number;
};

export type Readout = {
  kind: "forge-readout";
  version: 1;
  test: "map" | "bellwater640";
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
  hzSource: "session" | "declared" | null;
  /** The frame governor's level (0 full detail … 2 lowest), held for the whole test. */
  level: number;
  /** The streamed rings' reach in metres, held for the whole test; null when the map doesn't stream. */
  reach: number | null;
  /** Seconds discarded before measuring (per view for Bellwater). */
  warmupS: number;
  /** Seconds measured (per view for Bellwater). */
  seconds: number;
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

const ms = (n: number) => String(two(n));

/** "72 FPS · p95 13.9 ms · peak 41.2 ms · work 6.1 ms · gpu 9.4 ms" (work and gpu only when known). */
export function timingLine(t: Pick<ReadoutRow, "fps" | "p95Ms" | "peakMs" | "workMs" | "gpuMs">) {
  return [
    t.fps + " FPS",
    "p95 " + ms(t.p95Ms) + " ms",
    "peak " + ms(t.peakMs) + " ms",
    t.workMs === null ? "" : "work " + ms(t.workMs) + " ms",
    t.gpuMs === null ? "" : "gpu " + ms(t.gpuMs) + " ms",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "2 eyes · 72 Hz · level 0 held · build abcd1234 · map 1234abcd · xr" */
export function identityLine(r: Pick<Readout, "eyes" | "hz" | "level" | "build" | "map" | "session">, held = true) {
  return [
    r.eyes === 1 ? "1 view" : r.eyes + " eyes",
    (r.hz === null ? "?" : two(r.hz)) + " Hz",
    "level " + r.level + (held ? " held" : ""),
    "build " + (r.build ?? "?"),
    "map " + (r.map ?? "?"),
    r.session,
  ].join(" · ");
}

/** "D draws · T triangles · " + the identity line: Test this map's second wrist line. */
export function sceneLine(r: Readout) {
  const row = r.rows[0];
  return row.calls + " draws · " + row.triangles + " triangles · " + identityLine(r);
}

/** "fires 71.9 FPS · p95 14.2 · peak 22.1 · work 6.3 ms": one compact wrist row per view. */
export function viewLine(r: ReadoutRow) {
  return (
    r.name + " " + r.fps + " FPS · p95 " + ms(r.p95Ms) + " · peak " + ms(r.peakMs) +
    (r.workMs === null ? " ms" : " · work " + ms(r.workMs) + " ms")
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
  return w ? "worst view: " + w.name + " " + w.fps + " FPS · p95 " + ms(w.p95Ms) + " ms · peak " + ms(w.peakMs) + " ms" : "";
}

type Held = { level: number; hold(): number; release(): void };
type Reach = { reach: number; hold(on: boolean): void };

/**
 * Pin the frame governor (and the streamed rings' reach, when the map
 * streams) for one test, so the two devices measure the same detail.
 * Returns what was held and a release that is safe to call more than once.
 */
export function holdDetail(budget: Held, pressure?: Reach) {
  const level = budget.hold();
  pressure?.hold(true);
  let held = true;
  return {
    level,
    /** Metres (StreamPressure counts millimetres). */
    reach: pressure ? pressure.reach / 1000 : null,
    release() {
      if (!held) return;
      held = false;
      budget.release();
      pressure?.hold(false);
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
 * GPU time of the main render, sampled with one asynchronous timer query a
 * second at most (as BitPulse's FrameProbe does). Never waits on a result or
 * touches another owner's query. Results land in a fixed buffer: no per-frame
 * allocation.
 */
export class GpuSampler {
  private timer?: Timer | null;
  private gl?: WebGL2RenderingContext;
  private pending?: WebGLQuery;
  private active = false;
  private next = 0;
  private readonly samples = new Float64Array(64);
  private count = 0;

  begin(context: WebGLRenderingContext | WebGL2RenderingContext, now: number) {
    if (now < this.next || this.active || this.timer === null || !("createQuery" in context)) return;
    this.next = now + 1000;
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
 * The clock the two tests read each frame: the main loop stamps the start of
 * the world's frame callback, the main render's end reads the app's work time.
 */
export class TestClock {
  readonly gpu = new GpuSampler();
  private start = NaN;
  frameStart(now: number) {
    this.start = now;
  }
  /** The app's work this frame (ms), or NaN when the frame's start wasn't seen. Reads once per frame. */
  work(now: number) {
    const w = now - this.start;
    this.start = NaN;
    return w >= 0 && w < 10000 ? w : NaN;
  }
}
