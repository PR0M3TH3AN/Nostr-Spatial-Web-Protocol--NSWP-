import { StressPulse } from "./stress-pulse.js";

export const AREAS = ["falls", "village", "forest", "fires", "pass", "other"] as const;
export type SceneArea = (typeof AREAS)[number];

// Only classify the public fixture. Never retain coordinates, visit order or a route.
export function sceneArea(x: number, z: number): SceneArea {
  if (x >= -16 && x <= 0 && z >= -27 && z <= -4) return "falls";
  if (x >= 90 && x <= 115 && z >= 46 && z <= 94) return "pass";
  if (Math.abs(x) >= 17 && z >= -64 && z <= -16) return "forest";
  if (x >= 18 && x < 100 && z >= -12 && z <= 19) return "village";
  if (Math.abs(x) < 18 && z >= -16 && z <= 12) return "fires";
  return "other";
}

export type Reading = {
  peakMs: number;
  triangles: number;
  calls: number;
  detail?: { saved?: number | null; plants?: { high: number; mid: number; low: number } };
};

class Summary {
  private meter = new StressPulse(0);
  private saved = 0;
  private known = 0;
  private plants = 0;
  private reduced = 0;

  sample(ms: number, fps: number, hz: number | undefined, reading: Reading) {
    this.meter.sample(ms, fps, hz, reading);
    const terrain = reading.detail?.saved,
      plants = reading.detail?.plants;
    if (typeof terrain === "number" && Number.isFinite(terrain)) {
      this.saved += Math.max(0, Math.min(100, terrain));
      this.known++;
    }
    if (plants) {
      this.plants += plants.high + plants.mid + plants.low;
      this.reduced += plants.mid + plants.low;
    }
  }

  finish() {
    const { activeMs, medianFps, peakMs, maxTriangles, maxCalls } = this.meter.report();
    return {
      medianFps,
      peakMs,
      maxTriangles,
      maxCalls,
      terrainSavedPct: this.known ? Math.round(this.saved / this.known) : null,
      plantsReducedPct: this.plants ? Math.round((100 * this.reduced) / this.plants) : null,
      activeMs: Math.round(activeMs),
    };
  }
}

export type RunResult = ReturnType<StressRun["finish"]>;
export class StressRun {
  private summary = new Summary();
  private areas = new Map<SceneArea, StressPulse>();
  private rate?: number;
  elapsed = 0;

  sample(ms: number, fps: number, hz: number | undefined, reading: Reading, area: SceneArea) {
    if (!(ms > 0 && fps >= 0 && Number.isFinite(ms + fps))) return;
    if (this.rate !== hz) {
      this.rate = hz;
      this.elapsed = 0;
      this.areas.clear();
      this.summary = new Summary();
    }
    this.elapsed += ms;
    this.summary.sample(ms, fps, hz, reading);
    let local = this.areas.get(area);
    if (!local) this.areas.set(area, (local = new StressPulse(0)));
    local.sample(ms, fps, hz, reading);
  }

  finish() {
    const areas: Partial<Record<SceneArea, { fps: number; peakMs: number }>> = {};
    for (const key of AREAS) {
      const part = this.areas.get(key)?.report();
      if (part && part.activeMs >= 2000) areas[key] = { fps: part.medianFps, peakMs: part.peakMs };
    }
    return { ...this.summary.finish(), hz: this.rate ? Math.round(this.rate) : null, areas };
  }
}
