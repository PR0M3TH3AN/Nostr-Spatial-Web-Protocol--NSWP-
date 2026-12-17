// One tick per completed scene render, after both eyes. Never use the
// simulation step (clamped), head pose, or an independent window RAF.
export class FrameWindow {
  private start?: number;
  private previous = 0;
  private frames = 0;
  private longest = 0;

  reset() {
    this.start = undefined;
    this.frames = this.longest = 0;
  }

  tick(now: number) {
    if (this.start === undefined) {
      this.start = this.previous = now;
      return;
    }
    this.longest = Math.max(this.longest, now - this.previous);
    this.previous = now;
    this.frames++;
    const elapsed = now - this.start;
    if (elapsed < 500) return;
    const result = { elapsed, fps: this.frames * 1000 / elapsed, peakMs: Math.round(this.longest) };
    this.reset();
    this.start = now;
    return result;
  }
}
