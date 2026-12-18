import { terrainBudgetBytes as budgetBytes, trackedTerrainBytes } from "./stream-pressure.js";

// Local benchmark only. Restrict the snapshot to numeric aggregates, even if
// Forge also provides a player position or a streamed asset reference.
export type AdaptiveReading = {
  bytes: number;
  maskBytes?: number;
  patches?: number;
  levels: Record<number, number>;
  swaps: number;
  generationMs?: number;
  lastInstallMs?: number;
  failed: boolean;
  stream?: {
    resident: number;
    total: number;
    pinned: number;
    bytes: number;
    reads?: number;
    branches?: number;
    branchReads?: number;
    readBytes?: number;
    readMs?: number;
    reachMm?: number;
    holdMm?: number;
    failures?: number;
  };
};

function snapshot(r: AdaptiveReading) {
  const s = r.stream;
  const levels: Record<number, number> = {};
  for (let span = 8; span <= 640; span *= 2) if (r.levels[span]) levels[span] = r.levels[span];
  return {
    meshBytes: r.bytes,
    maskBytes: r.maskBytes ?? 0,
    pageBytes: s?.bytes ?? 0,
    trackedBytes: trackedTerrainBytes(r),
    patches: r.patches ?? 0,
    levels,
    swaps: r.swaps,
    generationMs: r.generationMs ?? 0,
    installMs: r.lastInstallMs ?? 0,
    failed: r.failed,
    resident: s?.resident ?? 0,
    total: s?.total ?? 0,
    pinned: s?.pinned ?? 0,
    reads: s?.reads ?? 0,
    branches: s?.branches ?? 0,
    branchReads: s?.branchReads ?? 0,
    readBytes: s?.readBytes ?? 0,
    readMs: s?.readMs ?? 0,
    reachMm: s?.reachMm,
    holdMm: s?.holdMm,
    failures: s?.failures ?? 0,
  };
}

export class StressDiagnostics {
  // 1 ms bins, final bin includes longer stalls. Keep memory bounded on long runs.
  private readonly gaps = new Uint32Array(1001);
  private last?: number;
  private frames = 0;
  private slow = 0;
  private samples = 0;
  private current?: ReturnType<typeof snapshot>;
  private peak = { trackedBytes: 0, readMs: 0, generationMs: 0, installMs: 0, resident: 0 };
  constructor(readonly sideM: 320 | 640) {}

  pause() {
    this.last = undefined;
  }
  reset() {
    this.pause();
    this.gaps.fill(0);
    this.frames = this.slow = this.samples = 0;
    this.current = undefined;
    this.peak = { trackedBytes: 0, readMs: 0, generationMs: 0, installMs: 0, resident: 0 };
  }
  frame(now: number, hz?: number) {
    const previous = this.last;
    this.last = now;
    if (previous === undefined || now <= previous) return;
    const gap = now - previous;
    this.gaps[Math.min(Math.round(gap), this.gaps.length - 1)]++;
    this.frames++;
    if (gap > 1500 / (hz || 72)) this.slow++;
  }
  sample(r: AdaptiveReading) {
    const now = (this.current = snapshot(r));
    this.samples++;
    this.peak.trackedBytes = Math.max(now.trackedBytes, this.peak.trackedBytes);
    this.peak.readMs = Math.max(now.readMs, this.peak.readMs);
    this.peak.generationMs = Math.max(now.generationMs, this.peak.generationMs);
    this.peak.installMs = Math.max(now.installMs, this.peak.installMs);
    this.peak.resident = Math.max(now.resident, this.peak.resident);
  }
  report() {
    let rank = Math.ceil(this.frames * 0.95),
      p95Ms = 0;
    while (p95Ms < this.gaps.length - 1 && (rank -= this.gaps[p95Ms]) > 0) p95Ms++;
    return {
      sideM: this.sideM,
      samples: this.samples,
      frames: this.frames,
      p95Ms: this.frames ? p95Ms : null,
      slowFramePct: this.frames ? Math.round((1000 * this.slow) / this.frames) / 10 : null,
      current: this.current,
      peak: { ...this.peak },
      budgetBytes,
      pressure: this.peak.trackedBytes >= budgetBytes,
    };
  }
}
