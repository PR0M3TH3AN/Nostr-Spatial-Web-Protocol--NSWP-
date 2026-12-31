// Measure the main stereo pass even with the diagnostic overlay turned off.
// Count late frames rather than averaging FPS so one tile upload can't
// change the entire world's detail. No allocations or GPU queries per frame.
//
// A headset at a steady 65 of 72 has one late picture in nine, at 60 one in
// five. Half a second of either looks like the other now and then, so what
// is only a little late is judged over seconds: 60 takes a step, 65 gives it
// back. Where the step is what made it faster, giving it back makes it slow
// again. So each return that didn't last makes the next one wait longer.

/** Half seconds it looks back over, and how many of the last ones have to be late for a step. */
const back = 10, lately = 6;
/** Late pictures in a hundred: for a step at once (two half seconds in a row), for a step after a while, and for the way back. */
const often = 35, some = 20, few = 13;
/** Milliseconds: a world drawn before its pictures count, the shortest and longest wait for the way back, and how long that has to last. */
const warm = 3000, soon = 5000, long = 160000, lasts = 60000;

export class FrameBudget {
  constructor(private readonly adaptive = false) {}
  level = 0;
  pressure = 0;
  private previous = 0;
  private elapsed = 0;
  private frames = 0;
  private late = 0;
  private streak = 0;
  private readonly halves = new Float32Array(back * 2);
  private filled = 0;
  /** Drawn since the last step, how long the next way back waits, and whether the last step was one. */
  private since = 0;
  private wait = soon;
  private returned = false;
  private rest = 0;
  private frozen = false;
  private before?: { level: number; pressure: number };
  private session?: object | null;
  private rate = 0;
  private lightFrames = 0;
  private provenMs = 0;
  private provenFrames = 0;
  private slowFps = 0;

  /** Only suggest a trial on the next session. A slow main pass with spare
   * page time is evidence for trying fewer pixels, not a GPU measurement. */
  eyeAdvice(scale: number, choices: readonly number[]) {
    if (!this.slowFps || this.frozen) return "";
    let next = 0;
    for (const n of choices) if (n > next && n < scale) next = n;
    return next ? `${this.slowFps} fps in play · Try ${Math.round(next*100)}% next session` : "";
  }

  private clear() {
    this.elapsed = this.frames = this.late = this.lightFrames = 0;
  }

  /** What was measured before says nothing about now. */
  private forget() {
    this.streak = this.filled = this.provenMs = this.provenFrames = 0;
    this.clear();
  }

  /** Somebody has just come to a world, or to another place in it: what loads and is made there is late, and says nothing about the world. */
  arrive() {
    if(this.frozen)return;
    this.slowFps = 0;
    this.rest = warm;
    this.forget();
  }

  private percent(halves:number) {
    let late = 0, frames = 0;
    for(let i=1;i<=halves;i++){
      const at = (this.filled-i)%back*2;
      late += this.halves[at]!;
      frames += this.halves[at+1]!;
    }
    return late*100/frames;
  }

  private step(by:number) {
    const level = Math.max(0,Math.min(2,this.level+by));
    this.streak = this.filled = 0;
    if(level===this.level)return;
    if(by>0 && this.returned)this.wait = this.since<lasts ? Math.min(long,this.wait*2) : Math.max(soon,this.wait/2);
    this.returned = by<0;
    this.level = level;
    this.since = 0;
  }

  freeze(on:boolean) {
    this.frozen = on || this.holding;
    if (this.frozen) this.slowFps = 0;
    this.previous = 0;
    this.forget();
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
    this.session = undefined;
    this.rate = this.slowFps = 0;
    this.level = this.pressure = this.since = this.rest = 0;
    this.wait = soon;
    this.returned = false;
    this.freeze(false);
  }

  /** `standing`: the world is there and nothing of it is just being loaded or made. Else its pictures don't count. */
  frame(now:number, hz?:number, standing=true, pageMs=NaN, session?:object|null) {
    if(this.frozen)return;
    if (this.adaptive) {
      if (this.session !== session) {
        this.reset();
        this.session = session;
        this.arrive();
      }
      const rate = hz && Number.isFinite(hz) && hz >= 30 && hz <= 240 ? Math.min(hz,72) : 0;
      if (rate !== this.rate) {
        this.rate = rate;
        this.previous = this.slowFps = 0;
        this.forget();
      }
      // Menus and interrupted loads break the observation. Don't count the
      // first gap on returning, or erase an already measured tip in a menu.
      if (!standing || !Number.isFinite(now)) {
        this.previous = 0;
        return this.forget();
      }
    }
    const gap = now - this.previous;
    const start = !this.previous;
    this.previous = now;
    if(start || gap <= 0 || gap > 250) {
      if (!start) this.slowFps = 0;
      this.forget();
      return;
    }
    const step = Math.min(gap,40) / 800;
    this.pressure += Math.max(-step,Math.min(step,this.level/2-this.pressure));
    if(!standing)return this.clear();
    if(this.rest>0){
      this.rest -= gap;
      return;
    }
    this.since += gap;
    this.frames++;
    this.elapsed += gap;
    if (this.rate) {
      // Judge the pace over complete windows. A steady 60 fps at 72 Hz
      // misses a fifth of a period per picture yet never crosses 1.25×.
      // Early frames offset late ones. One stall costs at most one miss.
      this.late += Math.min(2,gap*this.rate/1000);
      if (this.session && this.pressure === 1 && pageMs > 0 && pageMs*this.rate <= 800) this.lightFrames++;
    } else if(gap > 1250 / Math.min(hz || 72,72))this.late++;
    if(this.elapsed < 500 || this.frames < 8)return;
    if (this.rate) {
      this.late = Math.max(0, this.late - this.frames);
      // Five continuous slow seconds at the last detail step. Missing
      // timings, expensive page work or restored cadence cancel the tip.
      if (this.late >= this.frames*.15 && this.lightFrames >= this.frames*.9) {
        this.provenMs += this.elapsed;
        this.provenFrames += this.frames;
        if (this.provenMs >= 5000) {
          this.slowFps = Math.round(1000*this.provenFrames/this.provenMs);
          this.provenMs = this.provenFrames = 0;
        }
      } else this.slowFps = this.provenMs = this.provenFrames = 0;
    }
    const at = this.filled++%back*2;
    this.halves[at] = this.late;
    this.halves[at+1] = this.frames;
    this.streak = this.late*100 >= often*this.frames ? this.streak+1 : 0;
    this.clear();
    if(this.streak >= 2 || this.filled >= lately && this.percent(lately) >= (this.rate ? 14 : some))this.step(1);
    else if(this.level && this.filled >= back && this.since >= this.wait && this.percent(back) <= (this.rate ? 6 : few))this.step(-1);
  }
}
