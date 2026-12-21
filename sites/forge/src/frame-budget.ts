// Measure the main stereo pass even with the diagnostic overlay turned off.
// Count late frames rather than averaging FPS so one tile upload can't
// change the entire world's detail. No allocations or GPU queries per frame.
export class FrameBudget {
  level = 0;
  pressure = 0;
  private previous = 0;
  private elapsed = 0;
  private frames = 0;
  private late = 0;
  private streak = 0;
  private frozen = false;
  private before?: { level: number; pressure: number };

  private clear() {
    this.elapsed = this.frames = this.late = 0;
  }

  freeze(on:boolean) {
    this.frozen = on || this.holding;
    this.previous = this.streak = 0;
    this.clear();
  }

  // A local performance test runs at full detail for its whole length, so
  // two runs, or a headset and a laptop, always measure the same thing: a
  // second of slow frames just before the press must not choose the level.
  // Not even a reset (leaving play or VR) moves it until the test releases
  // it and gets back the level it found.
  hold() {
    this.before ??= { level: this.level, pressure: this.pressure };
    this.level = this.pressure = 0;
    this.freeze(true);
    return this.level;
  }

  release() {
    if (this.before) Object.assign(this, this.before);
    this.before = undefined;
    this.freeze(false);
  }

  get holding() {
    return this.before !== undefined;
  }

  reset() {
    if(this.holding)return;
    this.level = this.pressure = 0;
    this.freeze(false);
  }

  frame(now:number, hz=72) {
    if(this.frozen)return;
    const gap = now - this.previous;
    const start = !this.previous;
    this.previous = now;
    if(start || gap <= 0 || gap > 250) {
      this.clear();
      this.streak = 0;
      return;
    }
    const step = Math.min(gap,40) / 800;
    this.pressure += Math.max(-step,Math.min(step,this.level/2-this.pressure));
    this.frames++;
    this.elapsed += gap;
    if(gap > 1250 / Math.min(hz || 72,72))this.late++;
    if(this.elapsed < 500 || this.frames < 8)return;
    const ratio = this.late / this.frames;
    this.clear();
    if(ratio >= .20)this.streak = Math.max(0,this.streak)+1;
    else if(ratio <= .05)this.streak = Math.min(0,this.streak)-1;
    else this.streak = 0;
    if(this.streak >= 2 || this.streak <= -6) {
      this.level = Math.max(0,Math.min(2,this.level+Math.sign(this.streak)));
      this.streak = 0;
    }
  }
}
