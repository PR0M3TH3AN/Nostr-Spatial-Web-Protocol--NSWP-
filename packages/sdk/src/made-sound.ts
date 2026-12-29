/**
 * Sounds reckoned from sine waves and noise, with no recording in them: what bullet-sounds.ts makes the kit's own from,
 * and scripts/rifle-sounds.mjs the rifle's. Plain numbers in and out, so the same runs in a page and in Node. The same
 * seed gives the same sound.
 */

/** Noise that is the same each time: a small counting generator. From -1 to 1. */
export const madeNoise = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};

type Through = (x: number) => number;
/** One filter of the second order (the usual cookbook's): what lies below, or above, a pitch in hertz. */
const second = (kind: "low" | "high", hz: number, rate: number, q = Math.SQRT1_2): Through => {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const [c, a] = [Math.cos(w), Math.sin(w) / (2 * q)];
  const b1 = kind === "low" ? 1 - c : -(1 + c);
  const b0 = Math.abs(b1) / 2;
  const n = 1 + a;
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x) => {
    const y = (b0 * x + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - a) * y2) / n;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  };
};
const between = (from: number, to: number, rate: number): Through => {
  const [lo, hi] = [second("high", from, rate), second("low", to, rate)];
  return (x) => hi(lo(x));
};

/** Something reckoned a piece at a time: each step is short, and what it comes to is there with the last. */
export type Making<T> = Generator<void, T, void>;
/** All of it now. */
export function madeAtOnce<T>(making: Making<T>): T {
  for (;;) {
    const step = making.next();
    if (step.done) return step.value;
  }
}

export interface MadeSound {
  /** A pressure wave: up at once, down through nothing after `long` seconds and a little below, as an explosion's is. */
  blast(at: number, o: { long: number; gain: number }): MadeSound;
  /** Noise between two pitches that comes in `rise` seconds and dies away: `fade` is the time to fall to a third. */
  noise(at: number, o: { from: number; to: number; fade: number; gain: number; rise?: number }): MadeSound;
  /** A tone that slides from one pitch to another as it dies. */
  drop(at: number, o: { from: number; to: number; slide: number; fade: number; gain: number; rise?: number }): MadeSound;
  /** Something that rings: each of its pitches with how loud and how long. */
  ring(at: number, tones: readonly (readonly [hz: number, gain: number, fade: number])[], gain?: number): MadeSound;
  /** A small hard thing struck: a few pitches that don't belong together, the higher ones gone sooner, and a click. */
  clack(at: number, o: { pitch: number; gain: number; fade?: number; dull?: number }): MadeSound;
  /** One thing slid along another: noise that comes and goes, with a grain to it. */
  slide(at: number, long: number, o: { from: number; to: number; gain: number; grain?: number }): MadeSound;
  /** `n` small bits falling between two times, fewer and quieter as they go. */
  crumbs(from: number, to: number, n: number, o: { low: number; high: number; gain: number; fade?: number; ring?: boolean }): MadeSound;
  /** All of it so far heard again off something: `[seconds later, how loud, the highest pitch that comes back]` each. */
  back(echoes: readonly (readonly [number, number, number])[]): MadeSound;
  /** Everything so far pressed together, as a thing too loud for the air and the ear is: louder within, never past 1. */
  press(drive: number): MadeSound;
  /** Only what lies between two pitches stays. */
  only(from: number, to: number): MadeSound;
  /** Its loudest moment set (0 to 1), and its last hundredth of a second let down to nothing. */
  done(peak: number): Float32Array;
  /** The same, a piece at a time: for a page, which has pictures to draw meanwhile. */
  steps(peak: number): Making<Float32Array>;
}

/** So many numbers of a sound are reckoned at a time: a fraction of a millisecond's work. */
const PIECE = 256;

export function madeSound(seconds: number, seed: number, rate = 48000): MadeSound {
  const wave = new Float32Array(Math.round(seconds * rate));
  const chance = madeNoise(seed);
  // What is asked for, in order: reckoned only once all of it is, a piece at a time.
  const asked: (() => Making<void>)[] = [];
  function* each(at: number, long: number, f: (t: number) => number): Making<void> {
    const from = Math.round(at * rate);
    const n = Math.min(wave.length - from, Math.round(long * rate));
    for (let i = Math.max(0, -from); i < n; ) {
      for (const piece = Math.min(n, i + PIECE); i < piece; i++) wave[from + i]! += f(i / rate);
      yield;
    }
  }
  /** Every number of it changed to what `f` makes of it. */
  function* all(f: (x: number, i: number) => number): Making<void> {
    for (let i = 0; i < wave.length; ) {
      for (const piece = Math.min(wave.length, i + PIECE); i < piece; i++) wave[i] = f(wave[i]!, i);
      yield;
    }
  }
  type Of<K extends "noise" | "ring"> = Parameters<MadeSound[K]>;
  function* noise(at: Of<"noise">[0], { from, to, fade, gain, rise = 0.0003 }: Of<"noise">[1]): Making<void> {
    const through = between(from, to, rate);
    yield* each(at, rise + fade * 7, (t) => through(chance()) * gain * Math.min(1, t / rise) * Math.exp(-Math.max(0, t - rise) / fade));
  }
  function* ring(at: Of<"ring">[0], tones: Of<"ring">[1], gain = 1): Making<void> {
    for (const [hz, loud, fade] of tones) {
      const start = chance() * Math.PI;
      yield* each(at, fade * 7, (t) => Math.sin(2 * Math.PI * hz * t + start) * gain * loud * Math.min(1, t / 0.00025) * Math.exp(-t / fade));
    }
  }
  const then = (making: () => Making<void>): MadeSound => (asked.push(making), me);
  const me: MadeSound = {
    blast: (at, { long, gain }) => then(() => each(at, long * 9, (t) => gain * (1 - t / long) * Math.exp((-1.1 * t) / long))),
    noise: (at, o) => then(() => noise(at, o)),
    drop: (at, { from, to, slide, fade, gain, rise = 0.0008 }) =>
      then(() => {
        let turn = 0;
        return each(at, fade * 7, (t) => {
          turn += (2 * Math.PI * (to + (from - to) * Math.exp(-t / slide))) / rate;
          return Math.sin(turn) * gain * Math.min(1, t / rise) * Math.exp(-t / fade);
        });
      }),
    ring: (at, tones, gain) => then(() => ring(at, tones, gain)),
    clack: (at, { pitch, gain, fade = 0.018, dull = 1 }) =>
      then(function* () {
        yield* ring(at, [1, 1.62, 2.41, 3.77, 5.2].map((k, i) => [pitch * k, 0.5 * Math.exp(-i * 0.35 * dull), fade / (1 + i * 0.7)] as const), gain);
        yield* noise(at, { from: pitch * 0.7, to: 9000 / dull, fade: 0.0035, gain: gain * 1.5 });
      }),
    slide: (at, long, { from, to, gain, grain = 90 }) =>
      then(() => {
        const through = between(from, to, rate);
        return each(at, long, (t) => through(chance()) * gain * Math.sin((Math.PI * t) / long) ** 0.7 * (0.7 + 0.3 * Math.sin(2 * Math.PI * grain * t)));
      }),
    crumbs: (from, to, n, { low, high, gain, fade = 0.004, ring: rings }) =>
      then(function* () {
        for (let i = 0; i < n; i++) {
          const f = ((i + 0.5 + chance() * 0.45) / n) ** 1.5;
          const hz = low * (high / low) ** ((chance() + 1) / 2);
          const loud = gain * (1 - 0.8 * f) * (0.6 + 0.4 * chance());
          if (rings) yield* ring(from + (to - from) * f, [[hz, 1, fade], [hz * 1.71, 0.5, fade * 0.6]], loud);
          else yield* noise(from + (to - from) * f, { from: hz * 0.6, to: hz * 1.6, fade, gain: loud * 2 });
        }
      }),
    back: (echoes) =>
      then(function* () {
        const first = wave.slice();
        for (const [later, gain, top] of echoes) {
          const through = second("low", top, rate, 0.6);
          yield* each(Math.round(later * rate) / rate, wave.length / rate, (t) => gain * through(first[Math.round(t * rate)]!));
        }
      }),
    press: (drive) => then(() => all((x) => Math.tanh(x * drive))),
    only: (from, to) =>
      then(() => {
        const through = between(from, to, rate);
        return all(through);
      }),
    *steps(peak) {
      for (const making of asked) yield* making();
      let most = 1e-9;
      yield* all((x) => ((most = Math.max(most, Math.abs(x))), x));
      const last = rate * 0.01;
      yield* all((x, i) => x * ((peak / most) * Math.min(1, (wave.length - 1 - i) / last)));
      return wave;
    },
    done: (peak) => madeAtOnce(me.steps(peak)),
  };
  return me;
}
