import { AREAS, StressRun, type Reading, type SceneArea, type RunResult } from "./stress-run.js";
import { FrameProbe } from "./stress-frame.js";

type Report = NonNullable<ReturnType<typeof reportBody>>;
type State = "local" | "review" | "recording" | "ready" | "sending" | "sent" | "failed" | "quota";

// Identity here is the in-memory sample instance. Never send its root or a title.
export type Sample = { test: string };
export class StressShare {
  private session?: Sample;
  private run?: StressRun;
  private request?: AbortController;
  private skip = true;
  private hz?: number;
  probe?: FrameProbe;
  body?: Report;
  state: State = "local";
  receipt = "";
  quest3s = false;
  constructor(
    private current: () => Sample | undefined,
    private notify: (message: string) => void,
    private attach: (p?: FrameProbe) => void,
    private send = submit,
  ) {}
  get seconds() {
    return Math.floor((this.run?.elapsed ?? 0) / 1000);
  }
  get busy() {
    return !!this.session;
  }
  /** Whether the running 30-second sample is out of sight: for this recording, and for a speed test and its answer. */
  aside = () => this.busy;
  review() {
    if (this.busy) return;
    this.session = this.current();
    if (!this.session) return;
    this.state = "review";
    this.receipt = "";
  }
  start() {
    if (this.state !== "review" || !this.check()) return;
    this.state = "recording";
    this.run = new StressRun();
    this.skip = true;
  }
  private detach() {
    this.probe?.dispose();
    this.probe = undefined;
    this.attach();
    this.run = undefined;
  }
  cancel() {
    this.request?.abort();
    this.request = undefined;
    this.detach();
    this.session = this.body = undefined;
    this.state = "local";
    this.quest3s = false;
    this.receipt = "";
  }
  suspend() {
    if (this.busy) this.cancel();
  }
  check() {
    if (!this.session) return false;
    if (this.session === this.current()) return true;
    this.cancel();
    this.notify("Sample changed or unavailable. Recording cleared.");
    return false;
  }
  sample(ms: number, fps: number, hz: number | undefined, reading: Reading, area: SceneArea) {
    if (!this.run || !this.check()) return;
    // Ignore the window that straddles Start. Restart all peaks on a rate change.
    if (this.skip || hz !== this.hz) {
      this.skip = false;
      this.hz = hz;
      this.probe?.dispose();
      this.probe = new FrameProbe();
      this.attach(this.probe);
      this.run = new StressRun();
      return;
    }
    this.run.sample(ms, fps, hz, reading, area);
    if (this.run.elapsed < 30000) return;
    this.body = this.probe && reportBody(this.run.finish(), this.quest3s, this.session!.test as MapKey, this.probe);
    this.detach();
    if (!this.body) {
      this.cancel();
      this.notify("No valid frame location. Nothing sent.");
      return;
    }
    this.state = "ready";
    this.notify("Report ready. Open View to review and send.");
  }
  async confirm() {
    if (this.state !== "ready" || !this.body || !this.check()) return;
    const request = (this.request = new AbortController());
    this.state = "sending";
    try {
      const receipt = await this.send(this.body, request.signal);
      if (request.signal.aborted) return;
      this.receipt = receipt;
      this.state = "sent";
    } catch (error) {
      if (request.signal.aborted) return;
      this.state = error instanceof QuotaError ? "quota" : "failed";
    }
    this.session = this.body = this.request = undefined;
    this.quest3s = false;
    this.notify(
      this.state === "sent"
        ? "BitPulse received · " + this.receipt
        : this.state === "quota"
          ? "BitPulse limit reached. Try later."
          : "Delivery unconfirmed. No automatic retry.",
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

export const maps = {
  bellwater: "Bellwater 320 m",
  bellwater640: "Bellwater 640 m",
  "palmbay640-2": "Palm Bay 640 m, with a river and a lake",
  highlands: "Bellwater Pass",
  "pump-dusk": "Pump House at dusk",
  woodland: "Woodland",
  "woodland-dive": "Woodland Dive",
  emberwick: "Emberwick",
  "signal-nine": "Signal Nine",
  afterlight: "Afterlight",
  "court-of-the-sun": "Court of the Sun",
  switchyard: "Switchyard",
};
export type MapKey = keyof typeof maps;
const examples: Partial<Record<MapKey, string>> = {
  bellwater: "stress",
  bellwater640: "stress640",
  "palmbay640-2": "palmbay640",
  highlands: "highlands",
  "pump-dusk": "pump-dusk",
};
/** Every map a speed test may name. */
export const speedMaps: Record<string, string> = {
  ...maps,
  // Results kept on a device from before the map had its river.
  palmbay640: "Palm Bay 640 m",
  "fern-falls-on": "Fern Falls · Mid-range LOD on",
  "fern-falls-off": "Fern Falls · Mid-range LOD off",
  "lantern-tarn": "Lantern Tarn",
  "pump-house": "Pump House",
  ferry: "Ferry",
  "split-falls": "Split Falls",
  "oak-grove": "Oak Grove",
};

export function publicSampleUrl(href: string, test: string, published: boolean, list: object = maps) {
  if (!Object.hasOwn(list, test)) return false;
  const example = examples[test as MapKey];
  const base = "https://forge.bitblocks.network/";
  const path = published ? base + (example ? "?example=" + example : test) : base;
  if (!published && test === "bellwater") return false;
  return href === path || (!published && !example && href === base + "?edit=" + test);
}
export function eligible(c: Context, test: string, published: boolean) {
  return (
    publicSampleUrl(c.href, test, published) &&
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
export function reportBody(run: RunResult, quest3s: boolean, test: MapKey, probe: FrameProbe) {
  const place = probe.worst;
  const peakMs = count(probe.peakMs, 60000);
  if (!place || peakMs === null || !Object.hasOwn(maps, test)) return;
  const { mode, preview, scale } = place;
  const scalePpm = Math.round(scale * 1e6);
  const x = Math.round(place.x),
    y = Math.round(place.y),
    z = Math.round(place.z);
  if (
    ![x, y, z].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 32768) ||
    !Number.isSafeInteger(scalePpm) ||
    scalePpm < 1 ||
    scalePpm > 1e8 ||
    !["editor", "explore", "player"].includes(mode) ||
    !["game", "neutral", "wire"].includes(preview)
  )
    return;
  const { cpuMs, gpuMs, heapMiB } = probe.hardware;
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const areas: Partial<Record<SceneArea, { fps: number | null; peakMs: number | null }>> = {};
  if (test === "bellwater")
    for (const name of AREAS) {
      const a = run.areas[name];
      if (a) areas[name] = { fps: count(a.fps, 500), peakMs: count(a.peakMs, 60000) };
    }
  return {
    v: 2,
    project: "forge",
    test,
    view: { mode, preview, scalePpm },
    location: { x, y, z },
    hardware: { cpuMs: count(cpuMs, 60000), gpuMs: count(gpuMs, 60000), heapMiB: count(heapMiB, 1048576) },
    synthetic: false,
    nonce,
    device: quest3s ? "quest_3s" : "unspecified",
    seconds: 30,
    metrics: {
      fps: count(run.medianFps, 500),
      peakMs,
      hz: count(run.hz, 500),
      triangles: count(run.maxTriangles, 100000000),
      calls: count(run.maxCalls, 1000000),
      terrainPct: count(run.terrainSavedPct, 100),
      plantsPct: count(run.plantsReducedPct, 100),
    },
    areas,
  };
}

export async function submit(body: Report, signal: AbortSignal) {
  const status = await post(body, signal);
  if (status === 429) throw new QuotaError();
  if (status !== 204) throw new Error("Delivery unconfirmed");
  return body.nonce.slice(0, 10);
}

/** BitPulse's inbox for what a person presses Send on (kept 7 days), and the one for the tests' own results (90 days). A result goes to one of them, never to both. */
const inbox = "https://collect.relay.bitblocks.network/v1/diagnostics", ownInbox = "https://collect.relay.bitblocks.network/v1/automatic";
/** One report to BitPulse, once: by a press, or by itself. Resolves to its answer's status; no answer in 10 s throws. */
export async function post(body: object, signal: AbortSignal, itself = false) {
  const request = new AbortController();
  const abort = () => request.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 10000);
  try {
    const response = await fetch(itself ? ownInbox : inbox, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: request.signal,
      // Sent by itself, it still arrives when they press Back to Forge at once.
      keepalive: itself,
    });
    return response.status;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
