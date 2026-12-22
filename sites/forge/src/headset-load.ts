// How hard the headset worked over a whole speed test, from the one browser that can tell: BitBrowser's nswp.load (its
// docs/headset-load.md). Asked only during a speed test somebody started, never before, after or anywhere else.

type Pair = [number, number];
const heats = ["none", "light", "moderate", "severe", "critical"] as const;
/** In BitPulse's names and order. Null is "not known", never a guess. */
export type Load = {
  /** One-second readings it comes from. */
  seconds: number | null;
  /** [middle, highest] */
  gpuPct: Pair | null;
  cpuPct: Pair | null;
  /** [lowest, middle]: a falling clock is what explains a slow run. */
  gpuMHz: Pair | null;
  /** [middle, highest], hundredths of a millisecond a frame. */
  gpuMs: Pair | null;
  ramUsedMiB: number | null;
  ramFreeMiB: number | null;
  heat: (typeof heats)[number] | null;
  slowed: boolean | null;
  battery: number | null;
  charging: boolean | null;
  stale: number | null;
  dropped: number | null;
};

type Answer = Record<string, unknown> | null | undefined;
type Browser = { can?: (what: string) => unknown; load?: (what: "start" | "step" | "end") => Promise<unknown> };
const browser = () => {
  const nswp = (globalThis as { nswp?: Browser }).nswp;
  try {
    return nswp?.can?.("load") === true && nswp.load ? nswp : undefined;
  } catch {
    return undefined;
  }
};
/** Whether this browser can say how hard the headset works. */
export const tellsLoad = () => !!browser();

const number = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const pair = (x: unknown): Pair | null => (Array.isArray(x) && x.length === 2 && x.every((n) => number(n) !== null) ? [x[0], x[1]] : null);
const yes = (x: unknown) => (typeof x === "boolean" ? x : null);
/**
 * The figures as the browser gave them, field by field, so nothing else it may say is passed on. A figure outside
 * BitPulse's limits stays as it is: BitPulse turns that report away, and the saved file shows which one it was.
 */
export function loadOf(said: unknown): Load | null {
  if (!said || typeof said !== "object") return null;
  const l = said as Record<string, unknown>;
  return {
    seconds: number(l.seconds),
    gpuPct: pair(l.gpuPct), cpuPct: pair(l.cpuPct), gpuMHz: pair(l.gpuMHz), gpuMs: pair(l.gpuMs),
    ramUsedMiB: number(l.ramUsedMiB), ramFreeMiB: number(l.ramFreeMiB),
    heat: heats.find((h) => h === l.heat) ?? null,
    slowed: yes(l.slowed), battery: number(l.battery), charging: yes(l.charging),
    stale: number(l.stale), dropped: number(l.dropped),
  };
}

/** How long the browser may take to answer; its "end" takes about 0.4 seconds. */
const lateMs = 3000;
/** The answer, or null when it takes too long. */
export async function soon<T>(asked: Promise<T>, ms = lateMs): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(resolve, ms, null); });
  const said = await Promise.race([asked, late]);
  clearTimeout(timer);
  return said;
}
/** One speed test's load: begun as its frames start to count, ended once they no longer do. */
export class HeadsetLoad {
  private begun?: Promise<unknown>;
  /** How the headset was set, as the browser said it with the last `end`. */
  vr: unknown = null;
  start() {
    this.begun ??= browser()?.load!("start").catch(() => null);
  }
  /**
   * The frame's parts since the last "step", or since "start": call it as a step begins, and leave the answer, and again
   * as it ends. Null from a browser that doesn't know it.
   */
  async step(): Promise<unknown> {
    if (!this.begun) return null;
    const asked = this.begun.then((on) => (on === true ? browser()?.load!("step") : null)).catch(() => null) as Promise<Answer>;
    return (await soon(asked))?.frameParts ?? null;
  }
  /** The browser takes one call at a time, so this waits for "start" to be answered. A stopped test ends too: it goes on reading otherwise. */
  async end(): Promise<Load | null> {
    const begun = this.begun;
    this.begun = undefined;
    if (!begun) return null;
    const asked = begun.then((on) => (on === true ? browser()?.load!("end") : null)).catch(() => null) as Promise<Answer>;
    const said = await soon(asked);
    this.vr = said?.vr ?? null;
    return loadOf(said?.load);
  }
}

const pct = (p: Pair) => p[0] + "%, " + p[1] + "% at most";
/** "Headset over the whole test: graphics chip 87%, 98% at most · … ", leaving out what isn't known. */
export function loadFigures(l: Load) {
  const figures = [
    l.gpuPct && "graphics chip " + pct(l.gpuPct),
    l.cpuPct && "processor " + pct(l.cpuPct),
    l.gpuMHz && "graphics clock " + l.gpuMHz[1] + " MHz, " + l.gpuMHz[0] + " at the lowest",
    l.gpuMs && "graphics " + (l.gpuMs[0] / 100).toFixed(1) + " ms a frame, " + (l.gpuMs[1] / 100).toFixed(1) + " at most",
    l.ramUsedMiB !== null && l.ramUsedMiB + " MiB used by the browser",
    l.ramFreeMiB !== null && l.ramFreeMiB + " MiB of memory free",
    l.heat && (l.heat === "none" ? "not hot" : "heat " + l.heat),
    l.slowed !== null && (l.slowed ? "slowed down to cool" : "not slowed down to cool"),
    l.battery !== null && "battery " + l.battery + "%" + (l.charging ? ", charging" : ""),
    l.battery === null && l.charging !== null && (l.charging ? "charging" : "not charging"),
    l.stale !== null && l.stale + " frames shown again",
    l.dropped !== null && l.dropped + " frames missed",
  ].filter(Boolean);
  return figures.length ? "Headset over the whole test: " + figures.join(" · ") : "";
}
