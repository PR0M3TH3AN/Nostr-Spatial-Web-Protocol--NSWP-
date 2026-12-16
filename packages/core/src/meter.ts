/**
 * The headset meter: one fixed run of a world's VR frames, measured in the page and reported by itself. Off unless the
 * page's address asks for it (`?meter`, or `?meter=180` for 180 seconds), so a visitor never meets it.
 *
 * It counts every frame the page's VR session asks for, whatever draws them (three, Godot, a game's own engine): the
 * time between frames (median, p95, p99, the worst), frames missed at the session's own rate (an interval k display
 * periods long missed k − 1), the page's own script time inside its frame callbacks, long tasks, and the GPU's time
 * where the browser gives a timer query. It starts 5 s after VR begins, counts for the run's length in 30-s parts with a
 * short buzz on the controllers at each part and at the end, and stops early, saying so, if VR ends first.
 *
 * The report, which names no one (the browser, the page's address without its query, the frame rate, the device's cores
 * and memory, the eye buffer's size), goes to the console as one line, `NSWP-METER {...}`, and to
 * `globalThis.__nswpMeter`. With `meterTo=<address on this network>` in the address too, a "Send meter report" button
 * opens that address's `/meter` page with the report after its "#" (a test laptop's drop page, which saves it): a
 * visit, which an https page may make to a computer on the same network where it may not send to one.
 *
 * One line turns it on in any world: `startMeter({ label: "my-world" })` before VR starts. The kit's worlds do already.
 *
 * In a browser that takes it (BitBrowser: `window.nswp.can("meter")`), every visit is metered without being asked, for
 * the browser's own test log: nothing on screen, no buzz, no console report. When the page is hidden or left, the
 * visit's summary (its start-up track and each VR run, the one going on ended there) is handed to `nswp.meter` as one
 * line of JSON, `nswp-meter-visit/1`, at most 60,000 bytes. The page sends nothing anywhere itself.
 *
 * Where the time goes, by the world's own phases (Astra's lessons from the COMBATRIG port, 2026-12-14): a world names
 * each phase as it begins, `meterPhase("briefing")`, any name it likes. The report then has a start-up track (every
 * phase's and the kit's own marks, VR's start, its first frame and its first input, each with its time from the page's
 * start and the long tasks until the next) and each phase's VR frames, the first included: the steady run (5 s on, in
 * 30-s parts) hides early hitches and mixes a briefing with play. Without `?meter`, `meterPhase` does nothing.
 *
 * Its frame times are the page's own frame callbacks: how often the page was asked for a frame and how long it took.
 * What the headset delivered (frames shown, stale or dropped by the compositor) isn't seen from a page; BitBrowser's
 * own trace says that. A rate the session doesn't give is assumed (`hzSource: "assumed"`), and a GPU time not given is
 * `"not given"`, never a guess. Each run has an id of its own, made up on the spot, to match it with the device's trace.
 *
 * Draws against the kit's budget (`DRAW_BUDGET`: 50 draw calls and 100,000 triangles an eye at a world's arrival,
 * docs/backlog/quest-performance-kit.md item 3): where the engine gives its counts (`stats`, the kit's three worlds do),
 * every part and phase has its draws' and triangles' median and most (`drawsP50`, `drawsMax`, `trisP50`, `trisMax`, a
 * frame's, both eyes), and the report the views a frame drew (`views`: 2 in a headset that draws each eye apart). With
 * `?meter=live` the counts are handed on each VR frame (`onLive`) as well: the kit's three worlds show them in the
 * headset, on a small card in view, red where over. Plain `?meter` stays a clean run, with no card drawn in it.
 */

/** The meter's fixed numbers. */
export const METER = {
  /** Frames from VR's first this long are not counted: the session settling, the first uploads. */
  warmupMs: 5000,
  /** A run's length when `?meter` names none. */
  defaultSeconds: 120,
  leastSeconds: 10,
  mostSeconds: 600,
  /** Each part of a run, with a buzz at its start. */
  partSeconds: 30,
  /** The display's rate where the session doesn't say (Quest 3S's own). */
  assumedHz: 72,
  /** Seen, then reported, this long after the run ends: long tasks are told a little late. */
  settleMs: 600,
  /** Marks kept in a page (the world's phases and the kit's own), and a phase's name's length. */
  mostMarks: 64,
  nameChars: 40,
  /** Long tasks kept for the start-up track. */
  mostLongTasks: 4000,
  /** A run's length in a visit the browser meters (`nswp.can("meter")`): the most of a play test, in 60 parts. */
  visitSeconds: 1800,
  /** A visit's summary handed to the browser, in UTF-8 bytes (the laptop's drop page takes 64 KB at a time). */
  visitBytes: 60_000,
  /**
   * Reports kept in the tab until sent, with `meterTo`: the newest this many, and this many characters in all (the
   * laptop's drop page takes 64 KB a visit).
   */
  keptReports: 10,
  keptChars: 60_000,
} as const;

export const METER_FORMAT = "nswp-meter/1";

/**
 * The kit's draw budget, the one place it is written (the meter's live card and the trials' `expectDrawBudget` both read
 * it): at a world's arrival, at most 50 draw calls and 100,000 triangles a frame for each eye. Per eye is per view: a
 * headset that draws each eye apart (three's WebGLRenderer has no multiview) makes twice that a frame. Draw calls are
 * what cost: each one costs the main thread in three.js and the browser whatever its size (Cyberspace's arrival drew
 * 196 a frame, 24.5k triangles, with the GPU at 1.2 ms; COMBATRIG's contract 2010 drew 1,668–1,988, their submission
 * about 23 ms of a 30–35 ms frame). The kit's own HUD and menus count in it, as the world's own things do.
 */
export const DRAW_BUDGET = { draws: 50, tris: 100_000, per: "eye", at: "arrival" } as const;

/** A frame's draws and triangles for each eye (each view), and whether either is over `DRAW_BUDGET`. */
export function drawsPerEye(calls: number, triangles: number, views = 1): { draws: number; tris: number; over: { draws: boolean; tris: boolean } } {
  const n = Number.isFinite(views) && views >= 1 ? Math.round(views) : 1;
  const draws = Math.round(calls / n);
  const tris = Math.round(triangles / n);
  return { draws, tris, over: { draws: draws > DRAW_BUDGET.draws, tris: tris > DRAW_BUDGET.tris } };
}

/** One part of a run, or the whole of it. Times in ms; null where nothing was given. */
export interface MeterPart {
  part?: number;
  frames: number;
  medianMs: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  worstMs: number | null;
  missed: number;
  missedPct: number | null;
  scriptMedianMs: number | null;
  scriptP95Ms: number | null;
  longTasks: number;
  longTaskMs: number;
  gpuMedianMs: number | null;
  gpuP95Ms: number | null;
  /** A frame's draw calls and triangles, both eyes: the median (`calls` and `drawsP50` are the same), and the most. */
  calls: number | null;
  triangles: number | null;
  drawsP50: number | null;
  drawsMax: number | null;
  trisP50: number | null;
  trisMax: number | null;
}

/** A mark on the start-up track: a world's phase or one of the kit's own, its time from the page's start, and the long tasks from it until the next mark. */
export interface MeterMark {
  name: string;
  by: "world" | "kit";
  atMs: number;
  longTasks: number;
  longTaskMs: number;
}

/** A world's phase and its VR frames (the first frame on, warm-up included): the same numbers as a part. */
export interface MeterPhase extends MeterPart {
  name: string;
  atMs: number;
}

export interface MeterReport {
  format: typeof METER_FORMAT;
  /** This run's own id, made up when it began: nothing about who or where. */
  run: string;
  label: string;
  /** The world's or the game's own version, where it gives one. */
  version?: string;
  /** What the link that opened the page called this run (`&meterNote`): a build's name, say. */
  note?: string;
  /** "BitBrowser", "Quest Browser" or another browser's short name. */
  browser: string;
  userAgent: string;
  /** The page's address without its query or "#". */
  page: string;
  kit?: string;
  hz: number;
  hzSource: "session" | "assumed";
  /** The run's length as asked, and what was counted. */
  asked: number;
  seconds: number;
  endedEarly: boolean;
  /** "left": the page was hidden or left with VR still on (a visit the browser meters). */
  endReason: "time" | "vr-ended" | "stopped" | "left";
  /** Times the session was hidden (the headset's own menu): those gaps are not counted as frames. */
  hidden: number;
  gpu: "given" | "not given";
  device: { cores?: number; memoryGb?: number; eyeWidth?: number; eyeHeight?: number; foveation?: number; frameRates?: number[] };
  /** The most views a frame drew, where the engine says (2 in a headset that draws each eye apart): draws ÷ views is an eye's, as `DRAW_BUDGET` counts. */
  views?: number;
  parts: MeterPart[];
  whole: MeterPart;
  /** What the frame times are: the page's own frame callbacks, not the frames the headset delivered. */
  cadence: "page";
  /** The kit's marks and the world's phases, in time order. */
  startup: MeterMark[];
  /** Each of the world's phases that had VR frames or long tasks in the run. */
  phases: MeterPhase[];
}

/**
 * What `?meter`, `?meterTo` and `?meterNote` ask for, or null when the meter isn't asked for. `?meter=live` is a run of
 * the usual length with the live counter as well (`live`).
 */
export function meterAsked(search: string): { seconds: number; to: string | null; note: string | null; live: boolean } | null {
  const q = new URLSearchParams(search);
  if (!q.has("meter")) return null;
  const given = q.get("meter") ?? "";
  const live = given === "live";
  const n = given === "" || given === "1" || live ? METER.defaultSeconds : Number(given);
  if (!Number.isFinite(n) || n <= 0) return null;
  const seconds = Math.round(Math.min(METER.mostSeconds, Math.max(METER.leastSeconds, n)));
  return { seconds, to: meterAddress(q.get("meterTo")), note: meterNote(q.get("meterNote")), live };
}

/**
 * A run's name from its link (`&meterNote=B optimised`), carried into the report: letters, digits, spaces and
 * `. , : _ + -` only, the rest left out, 40 characters at most. Null for none.
 */
export function meterNote(given: string | null): string | null {
  const kept = String(given ?? "")
    .replace(/[^A-Za-z0-9 .,:_+-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, METER.nameChars)
    .trim();
  return kept || null;
}

/**
 * A `meterTo` address, if it is a computer on this network (a private or loopback IPv4 address, or a `.local` name,
 * with a port or not), else null. Anyone can write a link, so a report is never offered to a public address.
 */
export function meterAddress(given: string | null): string | null {
  if (!given) return null;
  const m = /^([a-z0-9.-]+?)(?::(\d{1,5}))?$/i.exec(given.trim());
  if (!m) return null;
  const host = m[1]!.toLowerCase();
  const port = m[2] ? Number(m[2]) : null;
  if (port !== null && (port < 1 || port > 65535)) return null;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  let near = false;
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([v4[1], v4[2], v4[3], v4[4]].some((x) => Number(x) > 255)) return null;
    near = a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  } else near = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$/.test(host);
  return near ? (port !== null ? `${host}:${port}` : host) : null;
}

interface PartSamples {
  intervals: number[];
  script: number[];
  gpu: number[];
  calls: number[];
  triangles: number[];
  missed: number;
  longTasks: number;
  longTaskMs: number;
}

const emptyPart = (): PartSamples => ({ intervals: [], script: [], gpu: [], calls: [], triangles: [], missed: 0, longTasks: 0, longTaskMs: 0 });

const quantile = (sorted: number[], q: number): number | null =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]! : null;
const round1 = (x: number | null): number | null => (x === null ? null : Math.round(x * 10) / 10);

function summarise(s: PartSamples): MeterPart {
  const iv = [...s.intervals].sort((a, b) => a - b);
  const sc = [...s.script].sort((a, b) => a - b);
  const gp = [...s.gpu].sort((a, b) => a - b);
  const dr = [...s.calls].sort((a, b) => a - b);
  const tr = [...s.triangles].sort((a, b) => a - b);
  return {
    frames: iv.length,
    medianMs: round1(quantile(iv, 0.5)),
    p95Ms: round1(quantile(iv, 0.95)),
    p99Ms: round1(quantile(iv, 0.99)),
    worstMs: round1(iv.length ? iv[iv.length - 1]! : null),
    missed: s.missed,
    missedPct: iv.length ? round1((100 * s.missed) / (iv.length + s.missed)) : null,
    scriptMedianMs: round1(quantile(sc, 0.5)),
    scriptP95Ms: round1(quantile(sc, 0.95)),
    longTasks: s.longTasks,
    longTaskMs: Math.round(s.longTaskMs),
    gpuMedianMs: round1(quantile(gp, 0.5)),
    gpuP95Ms: round1(quantile(gp, 0.95)),
    calls: quantile(dr, 0.5),
    triangles: quantile(tr, 0.5),
    drawsP50: quantile(dr, 0.5),
    drawsMax: dr.length ? dr[dr.length - 1]! : null,
    trisP50: quantile(tr, 0.5),
    trisMax: tr.length ? tr[tr.length - 1]! : null,
  };
}

export interface MeterFrame {
  /** The page's own time inside this frame's callbacks, ms. */
  scriptMs?: number;
  /** The session's frame rate, if it says. */
  hz?: number;
  calls?: number;
  triangles?: number;
}

/**
 * The counting, apart from any browser: fed each VR frame's time (the callback's own timestamp, ms), it says where the
 * run stands. Frames with the same time are one frame (two callbacks in it): their script times add up.
 */
export class MeterCount {
  readonly seconds: number;
  readonly warmupMs: number;
  readonly partMs: number;
  state: "waiting" | "warming" | "counting" | "done" = "waiting";
  endReason: MeterReport["endReason"] | null = null;
  hz: number = METER.assumedHz;
  hzSource: MeterReport["hzSource"] = "assumed";
  hidden = 0;
  private first: number | null = null;
  private countStart: number | null = null;
  private last: number | null = null;
  private lastAt: number | null = null;
  private endAt: number | null = null;
  private part = -1;
  private readonly parts: PartSamples[];
  private lastScript: { list: number[]; index: number } | null = null;
  /** The world's phases, by when each began, and the frames since VR's first in each. */
  private readonly phaseMarks: { name: string; at: number; s: PartSamples }[] = [];
  private phaseLast: number | null = null;
  private phaseLastAt: number | null = null;
  private phaseScript: { list: number[]; index: number } | null = null;

  constructor(o: { seconds: number; warmupMs?: number; partSeconds?: number }) {
    this.seconds = o.seconds;
    this.warmupMs = o.warmupMs ?? METER.warmupMs;
    this.partMs = (o.partSeconds ?? METER.partSeconds) * 1000;
    this.parts = Array.from({ length: Math.max(1, Math.ceil((this.seconds * 1000) / this.partMs)) }, emptyPart);
  }

  /** One frame. Says which part began with it (1-based), and whether the run finished with it. */
  frame(t: number, f: MeterFrame = {}): { partStarted?: number; finished?: boolean } {
    if (this.state === "done" || !Number.isFinite(t)) return {};
    if (this.first === null) {
      this.first = t;
      this.state = "warming";
    }
    if (f.hz !== undefined && Number.isFinite(f.hz) && f.hz > 0) {
      this.hz = f.hz;
      this.hzSource = "session";
    }
    this.phaseFrame(t, f);
    if (this.state === "warming") {
      if (t < this.first + this.warmupMs) return {};
      this.state = "counting";
      this.countStart = this.last = this.lastAt = t;
      this.part = 0;
      return { partStarted: 1 };
    }
    // A second callback in the same frame: its script time belongs to that frame.
    if (t === this.lastAt) {
      if (this.lastScript && f.scriptMs !== undefined) this.lastScript.list[this.lastScript.index]! += f.scriptMs;
      return {};
    }
    if (this.lastAt !== null && t < this.lastAt) return {};
    this.lastAt = t;
    // Back from hidden: this frame starts the count again, and the gap is not a frame.
    if (this.last === null) {
      this.last = t;
      return {};
    }
    const interval = t - this.last;
    this.last = t;
    const elapsed = t - this.countStart!;
    const i = Math.min(this.parts.length - 1, Math.floor(elapsed / this.partMs));
    const s = this.parts[i]!;
    s.intervals.push(interval);
    s.missed += Math.max(0, Math.round((interval * this.hz) / 1000) - 1);
    if (f.scriptMs !== undefined) {
      s.script.push(f.scriptMs);
      this.lastScript = { list: s.script, index: s.script.length - 1 };
    } else this.lastScript = null;
    if (f.calls !== undefined) s.calls.push(f.calls);
    if (f.triangles !== undefined) s.triangles.push(f.triangles);
    const out: { partStarted?: number; finished?: boolean } = {};
    if (i !== this.part) {
      this.part = i;
      out.partStarted = i + 1;
    }
    if (elapsed >= this.seconds * 1000) {
      this.finish("time", t);
      out.finished = true;
    }
    return out;
  }

  /** A world's phase began at `at` (on the frames' clock): the frames from then are its, until the next. */
  phase(name: string, at: number): void {
    if (this.phaseMarks.length >= METER.mostMarks || !Number.isFinite(at)) return;
    this.phaseMarks.push({ name, at, s: emptyPart() });
    this.phaseMarks.sort((a, b) => a.at - b.at);
  }

  /** The phase going at `t`: the last to begin by then. */
  private phaseOf(t: number): PartSamples | null {
    let found: PartSamples | null = null;
    for (const p of this.phaseMarks) if (p.at <= t) found = p.s;
    return found;
  }

  /** A frame for its phase: every frame from VR's first, the warm-up's too. */
  private phaseFrame(t: number, f: MeterFrame): void {
    if (t === this.phaseLastAt) {
      if (this.phaseScript && f.scriptMs !== undefined) this.phaseScript.list[this.phaseScript.index]! += f.scriptMs;
      return;
    }
    if (this.phaseLastAt !== null && t < this.phaseLastAt) return;
    this.phaseLastAt = t;
    const before = this.phaseLast;
    this.phaseLast = t;
    this.phaseScript = null;
    const s = before === null ? null : this.phaseOf(t);
    if (!s || before === null) return;
    const interval = t - before;
    s.intervals.push(interval);
    s.missed += Math.max(0, Math.round((interval * this.hz) / 1000) - 1);
    if (f.scriptMs !== undefined) {
      s.script.push(f.scriptMs);
      this.phaseScript = { list: s.script, index: s.script.length - 1 };
    }
    if (f.calls !== undefined) s.calls.push(f.calls);
    if (f.triangles !== undefined) s.triangles.push(f.triangles);
  }

  /** Each of the world's phases with frames or long tasks in it, and when it began. */
  phases(): MeterPhase[] {
    return this.phaseMarks.filter((p) => p.s.intervals.length || p.s.longTasks).map((p) => ({ name: p.name, atMs: Math.round(p.at), ...summarise(p.s) }));
  }

  /** The session was hidden (its menu up): the gap until the next frame isn't counted. */
  hide(): void {
    if (this.state !== "done") this.phaseLast = null;
    if (this.state !== "counting") return;
    this.hidden++;
    this.last = null;
  }

  /** A long task (from a PerformanceObserver), timed on the same clock as the frames. */
  longTask(start: number, durationMs: number): void {
    if (this.endAt !== null && start > this.endAt) return;
    const phase = this.first !== null && start >= this.first ? this.phaseOf(start) : null;
    if (phase) {
      phase.longTasks++;
      phase.longTaskMs += durationMs;
    }
    if (this.countStart === null || start < this.countStart) return;
    const i = Math.min(this.parts.length - 1, Math.floor((start - this.countStart) / this.partMs));
    this.parts[i]!.longTasks++;
    this.parts[i]!.longTaskMs += durationMs;
  }

  /** The GPU's time for the frame at `t`, once the browser has it. */
  gpu(t: number, ms: number): void {
    if (!Number.isFinite(ms) || (this.endAt !== null && t > this.endAt)) return;
    if (this.first !== null && t >= this.first) this.phaseOf(t)?.gpu.push(ms);
    if (this.countStart === null || t < this.countStart) return;
    const i = Math.min(this.parts.length - 1, Math.floor((t - this.countStart) / this.partMs));
    this.parts[i]!.gpu.push(ms);
  }

  /** VR ended, or the world stopped the meter. Before the run's end, the report says it ended early. */
  end(reason: "vr-ended" | "stopped" | "left"): void {
    if (this.state === "done") return;
    this.finish(reason, this.lastAt);
  }

  private finish(reason: MeterReport["endReason"], at: number | null): void {
    this.state = "done";
    this.endReason = reason;
    this.endAt = at;
  }

  /** Seconds counted. */
  counted(): number {
    return this.countStart === null || this.endAt === null ? 0 : Math.round((this.endAt - this.countStart) / 100) / 10;
  }

  /** The parts that were reached, and the whole run. */
  summary(): { parts: MeterPart[]; whole: MeterPart } {
    const reached = this.part < 0 ? [] : this.parts.slice(0, this.part + 1);
    const all = emptyPart();
    for (const p of reached) {
      all.intervals.push(...p.intervals);
      all.script.push(...p.script);
      all.gpu.push(...p.gpu);
      all.calls.push(...p.calls);
      all.triangles.push(...p.triangles);
      all.missed += p.missed;
      all.longTasks += p.longTasks;
      all.longTaskMs += p.longTaskMs;
    }
    return { parts: reached.map((p, i) => ({ part: i + 1, ...summarise(p) })), whole: summarise(all) };
  }
}

/** The browser, by its own name. */
export function browserName(ua: string): string {
  if (/BitBrowser|Wolvic/i.test(ua)) return "BitBrowser";
  if (/OculusBrowser/i.test(ua)) return "Quest Browser";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Edg\//.test(ua)) return "Edge";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "other";
}

export interface MeterOptions {
  /** The world's name in the report, or how to read it when the run ends. */
  label?: string | (() => string);
  /** The kit's version, where a world has it. */
  kit?: string;
  /** The world's or the game's own version, to match reports across builds. */
  version?: string;
  /**
   * Calls and triangles drawn in the frame just ended (three: `() => renderer.info.render`), both eyes; and where the
   * engine has them cheaply, its shader programs and textures, and the views the frame drew (2 in a headset that draws
   * each eye apart). Read once a frame, only while the meter runs.
   */
  stats?: () => MeterStats | undefined;
  /**
   * With `?meter=live` only: each VR frame's counts, for a card in the headset (the kit's three worlds draw one). Not
   * called for plain `?meter`, so a measured run has nothing extra in it.
   */
  onLive?: (seen: MeterSeen) => void;
  /** The context VR draws with, for the GPU's time where the browser gives a timer query. */
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null;
  /** The page's query; `location.search` when left out. */
  search?: string;
  /** Called with the report as well as the console line. */
  onReport?: (report: MeterReport) => void;
}

/** An engine's counts for the frame just ended (`MeterOptions.stats`). Only `calls` and `triangles` are needed. */
export interface MeterStats {
  calls: number;
  triangles: number;
  programs?: number;
  textures?: number;
  views?: number;
}

/** A VR frame's counts as `?meter=live` hands them on (`MeterOptions.onLive`), with each eye's against `DRAW_BUDGET`. */
export interface MeterSeen extends MeterStats {
  views: number;
  /** The time since the frame before, ms; null on the first. */
  frameMs: number | null;
  /** Draws and triangles for each eye (each view), and whether either is over the budget. */
  eye: ReturnType<typeof drawsPerEye>;
  budget: typeof DRAW_BUDGET;
}

export interface MeterHandle {
  readonly seconds: number;
  /** Whether the address asks for the live counter (`?meter=live`). */
  readonly live: boolean;
  /** Measures this session, if no run is on (the same session twice is one run). */
  watch(session: object): void;
  /** Ends the run now (the report says it was stopped). */
  stop(): void;
  /** The same as `meterPhase`. */
  phase(name: string): void;
}

type Pulse = { pulse?: (value: number, ms: number) => unknown };
type Rumble = { playEffect?: (kind: string, o: { duration: number; strongMagnitude: number; weakMagnitude: number }) => unknown };

/** The little of WebXR the meter uses, so that core needs no WebXR types of its own. */
interface MeterSession extends EventTarget {
  requestAnimationFrame(callback: (t: number, frame: unknown) => void): number;
  readonly frameRate?: number;
  readonly supportedFrameRates?: ArrayLike<number> | null;
  readonly visibilityState?: string;
  readonly inputSources?: Iterable<{ gamepad?: unknown }>;
  readonly renderState?: { baseLayer?: { framebufferWidth?: number; framebufferHeight?: number; fixedFoveation?: number | null } | null };
}
interface MeterXr {
  requestSession(mode: string, init?: unknown): Promise<MeterSession>;
}

/** A short buzz on every controller that has one. */
function buzz(session: MeterSession, times = 1): void {
  const once = () => {
    for (const source of session.inputSources ?? []) {
      const pad = source.gamepad as { hapticActuators?: Pulse[]; vibrationActuator?: Rumble } | null | undefined;
      try {
        if (pad?.hapticActuators?.[0]?.pulse) void pad.hapticActuators[0].pulse(0.6, 70);
        else void pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 70, strongMagnitude: 0.6, weakMagnitude: 0.6 });
      } catch {
        /* no buzz on this one */
      }
    }
  };
  once();
  for (let k = 1; k < times; k++) setTimeout(once, 180 * k);
}

/** The GPU's time per frame, through EXT_disjoint_timer_query_webgl2 where it is given. Never over a world's own query. */
function gpuTimer(gl: MeterOptions["gl"], given: (t: number, ms: number) => void) {
  const g = gl && typeof (gl as WebGL2RenderingContext).createQuery === "function" ? (gl as WebGL2RenderingContext) : null;
  const ext = g?.getExtension("EXT_disjoint_timer_query_webgl2") as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null | undefined;
  if (!g || !ext) return null;
  const pending: { q: WebGLQuery; t: number }[] = [];
  let open: { q: WebGLQuery; t: number } | null = null;
  return {
    begin(t: number) {
      if (open || pending.length >= 8) return;
      try {
        if (g.getQuery(ext.TIME_ELAPSED_EXT, g.CURRENT_QUERY)) return;
        const q = g.createQuery();
        if (!q) return;
        g.beginQuery(ext.TIME_ELAPSED_EXT, q);
        open = { q, t };
      } catch {
        open = null;
      }
    },
    end() {
      if (!open) return;
      try {
        g.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push(open);
      } catch {
        /* lost: never read */
      }
      open = null;
    },
    poll() {
      const disjoint = !!g.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length) {
        const { q, t } = pending[0]!;
        if (!g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) break;
        if (!disjoint) given(t, (g.getQueryParameter(q, g.QUERY_RESULT) as number) / 1e6);
        g.deleteQuery(q);
        pending.shift();
      }
    },
  };
}

/** The address a report is offered at: the `/meter` page of `to`, with the report after its "#". */
export function meterLink(to: string, report: MeterReport): string {
  return meterLinkFor(to, ["NSWP-METER " + JSON.stringify(report)]);
}

/** The same for several reports' lines at once, one a line: the drop page saves them together. */
export function meterLinkFor(to: string, lines: readonly string[]): string {
  return `http://${to}/meter#${encodeURIComponent(lines.join("\n"))}`;
}

// Reports not yet sent, kept in this tab (sessionStorage, this world's own) so a reload, or the next test's link back
// into the same world, doesn't lose them: one press sends them all. Only with `meterTo`, and nothing is ever sent
// without that press.
const KEPT_KEY = "nswp-meter-unsent";
function keptStore(): Storage | null {
  try {
    return (globalThis as { sessionStorage?: Storage }).sessionStorage ?? null;
  } catch {
    return null;
  }
}
/** The reports kept in this tab and not yet sent, oldest first, as their `NSWP-METER {...}` lines. */
export function keptReports(): string[] {
  try {
    const got: unknown = JSON.parse(keptStore()?.getItem(KEPT_KEY) ?? "[]");
    return Array.isArray(got) ? got.filter((l): l is string => typeof l === "string" && l.startsWith("NSWP-METER {")) : [];
  } catch {
    return [];
  }
}
function setKept(lines: string[]): void {
  try {
    if (lines.length) keptStore()?.setItem(KEPT_KEY, JSON.stringify(lines));
    else keptStore()?.removeItem(KEPT_KEY);
  } catch {
    /* a full or refused store: the report is still in this page's button */
  }
}
/** Keeps a report's line, dropping the oldest past `METER.keptReports` or `METER.keptChars`; gives what is kept. */
function keepReport(line: string): string[] {
  const lines = [...keptReports(), line];
  while (lines.length > 1 && (lines.length > METER.keptReports || lines.join("\n").length > METER.keptChars)) lines.shift();
  setKept(lines);
  return lines;
}

const SEND_BOX = "nswp-meter-send";
/** The one Send button, for every report waiting (`waiting`), put up again whenever one more is kept. */
function offerSend(to: string, waiting: string[]): void {
  if (typeof document === "undefined") return;
  if (!document.body) {
    document.addEventListener("DOMContentLoaded", () => offerSend(to, waiting), { once: true });
    return;
  }
  document.getElementById(SEND_BOX)?.remove();
  if (!waiting.length) return;
  const box = document.createElement("div");
  box.id = SEND_BOX;
  box.setAttribute("style", "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:8px;font:20px system-ui,sans-serif");
  const send = document.createElement("button");
  send.textContent = waiting.length === 1 ? "Send meter report" : `Send ${waiting.length} meter reports`;
  send.setAttribute("style", "padding:16px 26px;border:0;border-radius:12px;background:#f7931a;color:#111;font:inherit;cursor:pointer");
  const close = document.createElement("button");
  close.textContent = "×";
  close.setAttribute("aria-label", "Close");
  close.setAttribute("style", "padding:16px 20px;border:0;border-radius:12px;background:#2a3140;color:#e8ecf2;font:inherit;cursor:pointer");
  // Once pressed they are no longer kept (the drop page saves what it is given), and this button can send them again.
  send.onclick = () => {
    window.open(meterLinkFor(to, waiting), "_blank", "noopener");
    setKept(keptReports().filter((l) => !waiting.includes(l)));
    send.textContent = "Sent? Send again";
  };
  close.onclick = () => box.remove();
  box.append(send, close);
  document.body.append(box);
}

export const METER_VISIT_FORMAT = "nswp-meter-visit/1";

/** A visit's summary, handed to a browser that takes it: the page's start-up track and each VR run's report. */
export interface MeterVisit {
  format: typeof METER_VISIT_FORMAT;
  label: string;
  version?: string;
  kit?: string;
  browser: string;
  /** The page's address without its query. */
  page: string;
  /** Seconds from the page's start to the summary. */
  atS: number;
  startup: MeterMark[];
  runs: MeterReport[];
  /** Runs left out, oldest first, to keep the line to `METER.visitBytes`. */
  runsLeftOut?: number;
  /** Runs whose 30-s parts were left out (their whole and phases kept), for the same reason. */
  partsLeftOut?: number;
}

/** The little of BitBrowser's `window.nswp` the meter uses. */
type MeterBridge = { can?: (name: string) => unknown; meter?: (line: string) => unknown };
/** The browser's bridge, where it takes the meter's summary of a visit (`nswp.can("meter")`); null elsewhere. */
function meterBridge(): MeterBridge | null {
  try {
    const bridge = (globalThis as { nswp?: MeterBridge }).nswp;
    return bridge && typeof bridge.meter === "function" && bridge.can?.("meter") === true ? bridge : null;
  } catch {
    return null;
  }
}

const utf8Bytes = (text: string): number => (typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length * 3);

/**
 * A visit's summary as one line, at most `METER.visitBytes`: past that, the oldest runs lose their 30-s parts first (each
 * keeps its whole and its phases), then the oldest runs go, then the start-up track's oldest marks. Null if even that
 * can't be made small enough.
 */
export function meterVisitLine(visit: MeterVisit): string | null {
  const v: MeterVisit = { ...visit, runs: [...visit.runs], startup: [...visit.startup] };
  const fits = () => utf8Bytes(JSON.stringify(v)) <= METER.visitBytes;
  for (let i = 0; i < v.runs.length && !fits(); i++) {
    if (!v.runs[i]!.parts.length) continue;
    v.runs[i] = { ...v.runs[i]!, parts: [] };
    v.partsLeftOut = (v.partsLeftOut ?? 0) + 1;
  }
  while (v.runs.length && !fits()) {
    v.runs.shift();
    v.runsLeftOut = (v.runsLeftOut ?? 0) + 1;
  }
  while (v.startup.length && !fits()) v.startup.shift();
  return fits() ? JSON.stringify(v) : null;
}

/**
 * The meter, once it is on: the one handle every caller is given, and the options it reports with, a later caller's
 * filling in what the first left out. A game that starts the meter itself and the kit that starts it for every world
 * share one run, one report, and both are told of it.
 */
let meterOn: { handle: MeterHandle; o: MeterOptions; told: ((report: MeterReport) => void)[] } | null = null;

/** What a later caller of `startMeter` adds: each option the meter is still without, and its own `onReport`. */
function fillIn(on: NonNullable<typeof meterOn>, o: MeterOptions): void {
  const into = on.o as Record<string, unknown>;
  for (const name of ["label", "kit", "version", "stats", "gl", "onLive"] as const) if (into[name] === undefined && o[name] !== undefined) into[name] = o[name];
  if (o.onReport && !on.told.includes(o.onReport)) on.told.push(o.onReport);
}

/**
 * The page's start-up track while the meter is asked for: every mark (the world's phases, the kit's own) and every long
 * task since the page began (a long-task observer's buffer gives those before it), and the run going on, if any.
 */
interface Track {
  marks: { name: string; by: "world" | "kit"; at: number }[];
  longTasks: { start: number; ms: number }[];
  observer: PerformanceObserver | null;
  run: MeterCount | null;
}
let meterTrack: Track | null = null;
/** Whether the address was read and didn't ask: nothing is kept then, and a phase costs no more than this test. */
let trackRefused = false;

function trackFor(search?: string): Track | null {
  if (meterTrack) return meterTrack;
  if (trackRefused && search === undefined) return null;
  const asked = meterWanted(search ?? (typeof location !== "undefined" ? location.search : ""));
  if (!asked) {
    if (search === undefined) trackRefused = true;
    return null;
  }
  // The page's own start is the track's first row, so a long task before any mark (a game's module body, say, which
  // begins before its first line can mark anything) is counted, under "page start", not left out.
  const t: Track = { marks: [{ name: "page start", by: "kit", at: 0 }], longTasks: [], observer: null, run: null };
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
    t.observer = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (t.longTasks.length < METER.mostLongTasks) t.longTasks.push({ start: e.startTime, ms: e.duration });
        t.run?.longTask(e.startTime, e.duration);
      }
    });
    try {
      t.observer.observe({ type: "longtask", buffered: true });
    } catch {
      t.observer = null;
    }
  }
  return (meterTrack = t);
}

/** What the address asks for, or, where it asks nothing, a visit the browser meters (`nswp.can("meter")`). */
type MeterWanted = NonNullable<ReturnType<typeof meterAsked>> & { visit: boolean };
function meterWanted(search: string): MeterWanted | null {
  const asked = meterAsked(search);
  if (asked) return { ...asked, visit: false };
  return meterBridge() ? { seconds: METER.visitSeconds, to: null, note: null, live: false, visit: true } : null;
}

const pageNow = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

function markOn(t: Track, name: string, by: "world" | "kit", at = pageNow()): void {
  if (t.marks.length >= METER.mostMarks) return;
  const named = String(name).slice(0, METER.nameChars);
  t.marks.push({ name: named, by, at });
  if (by === "world") t.run?.phase(named, at);
  try {
    performance.mark?.(`nswp-meter:${named}`);
  } catch {
    /* a timeline mark is a nicety */
  }
}

/**
 * The world's phase from now, by any name it likes (`"briefing"`, `"Deploy"`, `"cockpit"`): the meter's report gives
 * each phase's time from the page's start and its long tasks, and its VR frames if it had any. Call it as each phase
 * begins, before VR or in it. Nothing at all unless the address asks for the meter (`?meter`).
 */
export function meterPhase(name: string): void {
  const t = trackFor();
  if (t) markOn(t, name, "world");
}

/** The start-up track's marks in time order, each with the long tasks from it until the next. */
function startupTrack(t: Track): MeterMark[] {
  const marks = [...t.marks].sort((a, b) => a.at - b.at);
  return marks.map((m, i) => {
    const until = marks[i + 1]?.at ?? Infinity;
    const tasks = t.longTasks.filter((l) => l.start >= m.at && l.start < until);
    return { name: m.name, by: m.by, atMs: Math.round(m.at), longTasks: tasks.length, longTaskMs: Math.round(tasks.reduce((n, l) => n + l.ms, 0)) };
  });
}

/** A run's own id: random, and nothing else. */
function runId(): string {
  const bytes = new Uint8Array(8);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Turns the meter on when the page's address asks for it (`?meter`), and does nothing otherwise (null). Call it before
 * VR starts: it measures each immersive session the page starts or is offered from then on, one run each. A world that
 * is handed its sessions some other way passes each to `watch` (the kit does, for every session it begins).
 *
 * Every call gets the same handle, in whatever order: a game that calls it as well as the kit (every kit world does)
 * shares the one run. The first caller's options stand; a later caller's fill in any it left out (label, kit,
 * version, stats, gl, onLive), and every caller's `onReport` is told.
 */
export function startMeter(o: MeterOptions = {}): MeterHandle | null {
  const search = o.search ?? (typeof location !== "undefined" ? location.search : "");
  const asked = meterWanted(search);
  if (meterOn) {
    fillIn(meterOn, o);
    return meterOn.handle;
  }
  if (!asked) return null;
  const told = o.onReport ? [o.onReport] : [];
  const shared: MeterOptions = { ...o, onReport: (report) => told.forEach((tell) => tell(report)) };
  const t = trackFor(search)!;
  let current: { session: MeterSession; stop: () => void; leave: () => void } | null = null;
  const watch = (session: MeterSession) => {
    if (!session || typeof session.requestAnimationFrame !== "function" || current) return;
    markOn(t, "vr start", "kit");
    const run = meterRun(session, asked, shared, t, () => {
      if (current === run) current = null;
    });
    current = run;
  };
  const XRSystemClass = (globalThis as { XRSystem?: { prototype: MeterXr } }).XRSystem;
  const xr = (globalThis as { navigator?: { xr?: MeterXr } }).navigator?.xr;
  const target: (MeterXr & { offerSession?: MeterXr["requestSession"] }) | undefined = XRSystemClass?.prototype ?? xr;
  for (const name of ["requestSession", "offerSession"] as const) {
    const given = target?.[name];
    if (!target || typeof given !== "function") continue;
    target[name] = function (this: MeterXr, mode: string, init?: unknown) {
      return given.call(this, mode, init).then((session) => {
        if (mode !== "inline") watch(session);
        return session;
      });
    };
  }
  console.info(
    asked.visit
      ? "NSWP meter on for this browser's test log: each visit's summary goes to it when the page is hidden or left."
      : `NSWP meter on: ${asked.seconds} s from 5 s after VR starts${asked.live ? ", with the live draw counter in the headset" : ""}${asked.to ? `, report offered to ${asked.to}` : ""}${asked.note ? `, called "${asked.note}"` : ""}.`,
  );
  // A browser that takes the meter's summary is handed each visit's when the page is hidden or left.
  const bridge = meterBridge();
  if (bridge) handVisits(bridge, t, shared, () => current?.leave());
  // Reports a reload or the next link left unsent, offered again at once.
  if (asked.to) offerSend(asked.to, keptReports());
  const handle: MeterHandle = { seconds: asked.seconds, live: asked.live, watch: (session) => watch(session as MeterSession), stop: () => current?.stop(), phase: (name) => markOn(t, name, "world") };
  meterOn = { handle, o: shared, told };
  return handle;
}

function meterRun(session: MeterSession, asked: MeterWanted, o: MeterOptions, track: Track, done: () => void) {
  const count = new MeterCount({ seconds: asked.seconds });
  // A visit nobody asked to measure is never felt: no buzz.
  const feel = (times?: number) => {
    if (!asked.visit) buzz(session, times);
  };
  const run = runId();
  const timer = gpuTimer(o.gl, (t, ms) => count.gpu(t, ms));
  let reported = false;
  // The world's phases so far (the frames go to the last begun) and, through the track, the ones to come and its long tasks.
  for (const m of track.marks) if (m.by === "world") count.phase(m.name, m.at);
  track.run = count;
  let firstFrame = true;
  let firstInput = true;
  /** The most views a frame drew, and the frame before's time (for the live counter). */
  let views = 0;
  let lastT: number | null = null;
  const input = () => {
    if (!firstInput) return;
    firstInput = false;
    markOn(track, "first input", "kit");
  };
  session.addEventListener("selectstart", input);
  session.addEventListener("squeezestart", input);
  // Frame times and long tasks on one clock: the callback's timestamp is performance.now()'s.
  const raf = session.requestAnimationFrame.bind(session);
  session.requestAnimationFrame = (callback: (t: number, frame: unknown) => void) =>
    raf((t: number, frame: unknown) => {
      const s = performance.now();
      if (count.state !== "done") timer?.begin(t);
      try {
        callback(t, frame);
      } finally {
        timer?.end();
        const scriptMs = performance.now() - s;
        try {
          timer?.poll();
        } catch {
          /* read next time */
        }
        if (firstFrame) {
          firstFrame = false;
          markOn(track, "first frame", "kit", t);
        }
        const stats = o.stats?.();
        if (stats?.views && stats.views > views) views = stats.views;
        if (asked.live && o.onLive && stats) {
          const n = stats.views && stats.views >= 1 ? stats.views : 1;
          try {
            o.onLive({ ...stats, views: n, frameMs: lastT === null || t <= lastT ? null : t - lastT, eye: drawsPerEye(stats.calls, stats.triangles, n), budget: DRAW_BUDGET });
          } catch {
            /* a card that failed to draw never stops the count */
          }
        }
        if (lastT === null || t > lastT) lastT = t;
        const step = count.frame(t, {
          scriptMs,
          ...(session.frameRate ? { hz: session.frameRate } : {}),
          ...(stats ? { calls: stats.calls, triangles: stats.triangles } : {}),
        });
        if (step.finished) {
          feel(2);
          report();
        } else if (step.partStarted) feel();
      }
    });
  const onVisibility = () => {
    if (session.visibilityState !== "visible") count.hide();
  };
  session.addEventListener("visibilitychange", onVisibility);
  session.addEventListener("end", () => {
    count.end("vr-ended");
    report();
  });
  // Made a little after the run ends (long tasks are told late), or at once when the page is going.
  function report(now = false) {
    if (reported) return;
    reported = true;
    if (now) made();
    else setTimeout(made, METER.settleMs);
  }
  function made() {
    if (track.run === count) track.run = null;
    const { parts, whole } = count.summary();
    const layer = session.renderState?.baseLayer;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const ua = nav.userAgent ?? "";
    const r: MeterReport = {
      format: METER_FORMAT,
      run,
      label: (typeof o.label === "function" ? o.label() : o.label) ?? "",
      ...(o.version ? { version: String(o.version).slice(0, METER.nameChars) } : {}),
      ...(asked.note ? { note: asked.note } : {}),
      browser: browserName(ua),
      userAgent: ua.slice(0, 200),
      page: typeof location !== "undefined" ? location.origin + location.pathname : "",
      ...(o.kit ? { kit: o.kit } : {}),
      hz: count.hz,
      hzSource: count.hzSource,
      asked: asked.seconds,
      seconds: count.counted(),
      endedEarly: count.endReason !== "time",
      endReason: count.endReason ?? "stopped",
      hidden: count.hidden,
      gpu: whole.gpuMedianMs === null ? "not given" : "given",
      device: {
        ...(nav.hardwareConcurrency ? { cores: nav.hardwareConcurrency } : {}),
        ...(nav.deviceMemory ? { memoryGb: nav.deviceMemory } : {}),
        ...(layer?.framebufferWidth ? { eyeWidth: Math.round(layer.framebufferWidth / 2), eyeHeight: layer.framebufferHeight } : {}),
        ...(typeof layer?.fixedFoveation === "number" ? { foveation: layer.fixedFoveation } : {}),
        ...(session.supportedFrameRates ? { frameRates: Array.from(session.supportedFrameRates) } : {}),
      },
      ...(views ? { views } : {}),
      parts,
      whole,
      cadence: "page",
      startup: startupTrack(track),
      phases: count.phases(),
    };
    if (!asked.visit) console.info("NSWP-METER " + JSON.stringify(r));
    (globalThis as { __nswpMeter?: MeterReport }).__nswpMeter = r;
    visitRuns.push(r);
    o.onReport?.(r);
    if (asked.to) offerSend(asked.to, keepReport("NSWP-METER " + JSON.stringify(r)));
    done();
  }
  return { session, stop: () => (count.end("stopped"), report()), leave: () => (count.end("left"), report(true)) };
}

/** This page's runs, each reported once, and how many of them a browser has been handed. */
const visitRuns: MeterReport[] = [];
let visitHanded = -1;

/**
 * Hands the browser this visit's summary when the page is hidden or left: the run going on is ended there and reported
 * at once (a page going away runs no timers). Each time, the runs it hasn't had yet, with the start-up track so far; a
 * page hidden and shown again with no new run hands nothing new.
 */
function handVisits(bridge: MeterBridge, track: Track, o: MeterOptions, leave: () => void): void {
  if (typeof addEventListener !== "function") return;
  const hand = () => {
    leave();
    if (visitHanded === visitRuns.length) return;
    const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
    const line = meterVisitLine({
      format: METER_VISIT_FORMAT,
      label: (typeof o.label === "function" ? o.label() : o.label) ?? "",
      ...(o.version ? { version: String(o.version).slice(0, METER.nameChars) } : {}),
      ...(o.kit ? { kit: o.kit } : {}),
      browser: browserName(nav?.userAgent ?? ""),
      page: typeof location !== "undefined" ? location.origin + location.pathname : "",
      atS: Math.round(pageNow() / 1000),
      startup: startupTrack(track),
      runs: visitRuns.slice(Math.max(0, visitHanded)),
    });
    visitHanded = visitRuns.length;
    if (!line) return;
    try {
      bridge.meter?.(line);
    } catch {
      /* the browser didn't take it */
    }
  };
  addEventListener("pagehide", hand);
  if (typeof document !== "undefined")
    document.addEventListener?.("visibilitychange", () => {
      if (document.visibilityState === "hidden") hand();
    });
}

/** For tests: lets `startMeter` be called again. */
export function resetMeterForTests(): void {
  meterOn = null;
  visitRuns.length = 0;
  visitHanded = -1;
  meterTrack?.observer?.disconnect();
  meterTrack = null;
  trackRefused = false;
}
