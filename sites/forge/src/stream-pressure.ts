// Track only known terrain buffers and decoded pages. This soft target
// cannot measure the headset's total RAM, JS heap or GPU allocations.
export const terrainBudgetBytes = 64 * 1024 * 1024;
type Buffers = { bytes: number; maskBytes?: number; terrainBatches?: { bytes:number }; horizon?: { bytes:number }; stream?: { bytes: number } };
type FrameWindow = { fps: number; hz?: number };

export function trackedTerrainBytes(reading: Buffers) {
  return reading.bytes + (reading.terrainBatches?.bytes ?? 0) + (reading.horizon?.bytes ?? 0) + (reading.maskBytes ?? 0) + (reading.stream?.bytes ?? 0);
}

// Sample when the snapped focus changes. Never schedule extra work while
// standing still. Only the outer page rings move, leaving the 48 m region
// around the viewer, pinned dependencies and editor sweeps intact.
export class StreamPressure {
  private level = 0;
  private slow = 0;
  private cool = 0;
  private previous?: FrameWindow;
  private held = false;

  // A local performance test keeps the outer rings' reach for its whole run,
  // whether or not the kit's monitor is giving frame windows.
  hold(on: boolean) {
    this.held = on;
    this.slow = this.cool = 0;
    this.previous = undefined;
  }

  get reach() {
    return 80000 - 16000 * this.level;
  }
  // Keep three 8 m focus steps between fetch and eviction boundaries.
  get hold() {
    return this.reach + 24000;
  }

  sample(reading: Buffers, frame?: FrameWindow) {
    if (this.held) return;
    const load = trackedTerrainBytes(reading) / terrainBudgetBytes;
    // A kit window lasts ~500 ms. A rapid movement or a retry must not
    // count it more than once, or turn a single miss into sustained load.
    const fresh = frame && frame !== this.previous;
    this.previous = frame;
    const ratio = frame ? frame.fps / Math.min(72, frame.hz || 72) : 1;
    if (!frame || ratio >= 0.85) this.slow = 0;
    else if (fresh) this.slow++;
    const target = load >= 1.25 || this.slow >= 4 ? 2 : load >= 1 || this.slow >= 2 ? 1 : 0;
    if (target > this.level) {
      this.level = target;
      this.cool = 0;
    } else if (this.level > target && load < (this.level === 2 ? 1 : 0.8) && ratio >= 0.95) {
      // Returning detail is deliberately slower. Drop one tier only after
      // three healthy transitions, and never reuse an old timing window.
      if ((!frame || fresh) && ++this.cool >= 3) {
        this.level--;
        this.cool = 0;
      }
    } else this.cool = 0;
  }
}
