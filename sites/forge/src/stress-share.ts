import { AREAS, StressRun, type Reading, type SceneArea, type RunResult } from "./stress-run.js";

type State = "local" | "review" | "recording" | "sending" | "sent" | "failed" | "quota";
export type Share = (run: RunResult, quest3s: boolean, signal: AbortSignal) => Promise<string>;

// A grant belongs to one fresh interval in this page. There is no storage,
// retry queue, initial device probe, user identifier or URL-activated grant.
export class StressShare {
  private run?: StressRun;
  private request?: AbortController;
  private skip = true;
  state: State = "local";
  quest3s = false;
  receipt = "";
  constructor(
    private allowed: () => boolean,
    private send: Share,
    private notify: (message: string) => void,
  ) {}

  get seconds() {
    return Math.floor((this.run?.elapsed ?? 0) / 1000);
  }

  review() {
    if (!this.allowed() || this.state === "sending" || this.state === "recording") return;
    this.state = "review";
    this.receipt = "";
    this.quest3s = false;
  }

  start() {
    if (this.state !== "review" || !this.allowed()) return;
    this.receipt = "";
    this.state = "recording";
    this.run = new StressRun();
    // The kit's current sampling interval may straddle the consent action.
    this.skip = true;
  }

  cancel() {
    this.request?.abort();
    this.request = undefined;
    this.run = undefined;
    this.state = "local";
    this.quest3s = false;
    this.receipt = "";
  }

  suspend() {
    if (this.state === "review" || this.state === "recording" || this.state === "sending") this.cancel();
  }

  sample(ms: number, fps: number, hz: number | undefined, reading: Reading, area: SceneArea) {
    if (!this.run) return;
    if (!this.allowed()) return this.cancel();
    if (this.skip) {
      this.skip = false;
      return;
    }
    this.run.sample(ms, fps, hz, reading, area);
    if (this.run.elapsed < 30000) return;
    const result = this.run.finish();
    this.run = undefined;
    this.state = "sending";
    const request = (this.request = new AbortController());
    void this.deliver(result, request);
    this.quest3s = false;
  }

  private async deliver(result: RunResult, request: AbortController) {
    try {
      const receipt = await this.send(result, this.quest3s, request.signal);
      if (request.signal.aborted) return;
      this.state = "sent";
      this.receipt = receipt;
    } catch (error) {
      if (request.signal.aborted) return;
      this.state = error instanceof QuotaError ? "quota" : "failed";
    }
    this.request = undefined;
    this.notify(
      this.state === "sent"
        ? "BitPulse received · " + this.receipt
        : this.state === "quota"
          ? "BitPulse limit reached. Try later."
          : "BitPulse delivery unconfirmed. No automatic retry.",
    );
  }
}

class QuotaError extends Error {}

interface Context {
  href: string;
  topLevel: boolean;
  visible: boolean;
  xr: boolean;
  globalPrivacyControl?: boolean;
  doNotTrack?: string | null;
}

export function eligible(c: Context) {
  return (
    c.href === "https://forge.bitblocks.network/?example=stress" &&
    c.topLevel &&
    c.visible &&
    c.xr &&
    !c.globalPrivacyControl &&
    c.doNotTrack !== "1" &&
    c.doNotTrack !== "yes"
  );
}

function count(n: number | null, max: number) {
  return n !== null && Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
}

// Build a new object from fixed fields, never serialize a kit reading or world.
export function reportBody(run: RunResult, quest3s: boolean) {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const areas: Partial<Record<SceneArea, { fps: number | null; peakMs: number | null }>> = {};
  for (const name of AREAS) {
    const a = run.areas[name];
    if (a) areas[name] = { fps: count(a.fps, 500), peakMs: count(a.peakMs, 60000) };
  }
  return {
    v: 1,
    project: "forge",
    test: "bellwater",
    synthetic: false,
    nonce,
    device: quest3s ? "quest_3s" : "unspecified",
    seconds: 30,
    metrics: {
      fps: count(run.medianFps, 500),
      peakMs: count(run.peakMs, 60000),
      hz: count(run.hz, 500),
      triangles: count(run.maxTriangles, 100000000),
      calls: count(run.maxCalls, 1000000),
      terrainPct: count(run.terrainSavedPct, 100),
      plantsPct: count(run.plantsReducedPct, 100),
    },
    areas,
  };
}

export const submit: Share = async (run, quest3s, signal) => {
  const body = reportBody(run, quest3s);
  const request = new AbortController();
  const abort = () => request.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 10000);
  try {
    const response = await fetch("https://collect.relay.bitblocks.network/v1/diagnostics", {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: request.signal,
    });
    if (response.status === 429) throw new QuotaError();
    if (response.status !== 204) throw new Error("Delivery unconfirmed");
    return body.nonce.slice(0, 10);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
};
