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

export interface MadeSound {
  readonly wave: Float32Array;
  readonly rate: number;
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
}

export function madeSound(seconds: number, seed: number, rate = 48000): MadeSound {
  const wave = new Float32Array(Math.round(seconds * rate));
  const chance = madeNoise(seed);
  const each = (at: number, long: number, f: (t: number) => number): void => {
    const from = Math.round(at * rate);
    const n = Math.min(wave.length - from, Math.round(long * rate));
    for (let i = Math.max(0, -from); i < n; i++) wave[from + i]! += f(i / rate);
  };
  const me: MadeSound = {
    wave,
    rate,
    blast(at, { long, gain }) {
      each(at, long * 9, (t) => gain * (1 - t / long) * Math.exp((-1.1 * t) / long));
      return me;
    },
    noise(at, { from, to, fade, gain, rise = 0.0003 }) {
      const through = between(from, to, rate);
      each(at, rise + fade * 7, (t) => through(chance()) * gain * Math.min(1, t / rise) * Math.exp(-Math.max(0, t - rise) / fade));
      return me;
    },
    drop(at, { from, to, slide, fade, gain, rise = 0.0008 }) {
      let turn = 0;
      each(at, fade * 7, (t) => {
        turn += (2 * Math.PI * (to + (from - to) * Math.exp(-t / slide))) / rate;
        return Math.sin(turn) * gain * Math.min(1, t / rise) * Math.exp(-t / fade);
      });
      return me;
    },
    ring(at, tones, gain = 1) {
      for (const [hz, loud, fade] of tones) {
        const start = chance() * Math.PI;
        each(at, fade * 7, (t) => Math.sin(2 * Math.PI * hz * t + start) * gain * loud * Math.min(1, t / 0.00025) * Math.exp(-t / fade));
      }
      return me;
    },
    clack(at, { pitch, gain, fade = 0.018, dull = 1 }) {
      me.ring(at, [1, 1.62, 2.41, 3.77, 5.2].map((k, i) => [pitch * k, 0.5 * Math.exp(-i * 0.35 * dull), fade / (1 + i * 0.7)] as const), gain);
      return me.noise(at, { from: pitch * 0.7, to: 9000 / dull, fade: 0.0035, gain: gain * 1.5 });
    },
    slide(at, long, { from, to, gain, grain = 90 }) {
      const through = between(from, to, rate);
      each(at, long, (t) => through(chance()) * gain * Math.sin((Math.PI * t) / long) ** 0.7 * (0.7 + 0.3 * Math.sin(2 * Math.PI * grain * t)));
      return me;
    },
    crumbs(from, to, n, { low, high, gain, fade = 0.004, ring }) {
      for (let i = 0; i < n; i++) {
        const f = ((i + 0.5 + chance() * 0.45) / n) ** 1.5;
        const hz = low * (high / low) ** ((chance() + 1) / 2);
        const loud = gain * (1 - 0.8 * f) * (0.6 + 0.4 * chance());
        if (ring) me.ring(from + (to - from) * f, [[hz, 1, fade], [hz * 1.71, 0.5, fade * 0.6]], loud);
        else me.noise(from + (to - from) * f, { from: hz * 0.6, to: hz * 1.6, fade, gain: loud * 2 });
      }
      return me;
    },
    back(echoes) {
      const first = wave.slice();
      for (const [later, gain, top] of echoes) {
        const through = second("low", top, rate, 0.6);
        const from = Math.round(later * rate);
        for (let i = 0; from + i < wave.length; i++) wave[from + i]! += gain * through(first[i]!);
      }
      return me;
    },
    press(drive) {
      for (let i = 0; i < wave.length; i++) wave[i] = Math.tanh(wave[i]! * drive);
      return me;
    },
    only(from, to) {
      const through = between(from, to, rate);
      for (let i = 0; i < wave.length; i++) wave[i] = through(wave[i]!);
      return me;
    },
    done(peak) {
      let most = 1e-9;
      for (const x of wave) most = Math.max(most, Math.abs(x));
      const last = rate * 0.01;
      for (let i = 0; i < wave.length; i++) wave[i]! *= (peak / most) * Math.min(1, (wave.length - 1 - i) / last);
      return wave;
    },
  };
  return me;
}
