/**
 * What is heard of a bullet besides its item's own sounds (protocol/17-items.md, "A bullet"): what it strikes, the crack
 * as it goes past, the case that falls, the shot from far off, and the place's answer to it. One set, the kit's, for every
 * item that sends bullets: made in the page from tones and noise (made-sound.ts), so nothing is fetched, and only once
 * somebody holds such an item. A long one is 20 ms of work, so they
 * are made ahead, a piece at a time (`BULLET_MAKING`), and one that isn't ready when it is wanted isn't heard.
 */
import type { MadeOf } from "./bullets.js";
import { madeAtOnce, madeSound, type Making } from "./made-sound.js";
import type { ForeignSound } from "./sound.js";

export type BulletSound = MadeOf | "past" | "case" | "case-soft" | "far" | "open" | "closed" | "switch" | "laser";

const other = (take: number, a: number, b: number): number => (take ? b : a);

/** Each by its name: how loud its loudest moment is, and its two takes. */
const MAKE: Record<BulletSound, (take: number, rate: number) => Making<Float32Array>> = {
  // ---- what it strikes: the blow itself, what the thing is, and what falls off it
  concrete: (n, rate) =>
    madeSound(0.55, 510 + n, rate)
      .blast(0, { long: 0.0004, gain: 1.1 })
      .noise(0, { from: 900, to: 8000, fade: other(n, 0.006, 0.008), gain: 2.2 })
      .noise(0.001, { from: other(n, 260, 220), to: 1900, fade: 0.024, gain: 3 })
      .drop(0, { from: other(n, 230, 200), to: 110, slide: 0.012, fade: 0.018, gain: 0.45 })
      .press(1.3)
      .crumbs(0.05, 0.48, 16, { low: 1800, high: 6500, gain: 0.16, fade: 0.0035 })
      .steps(0.62),
  metal: (n, rate) => {
    const k = other(n, 1, 1.19);
    return madeSound(0.75, 520 + n, rate)
      .blast(0, { long: 0.0003, gain: 1 })
      .noise(0, { from: 1800, to: 11000, fade: 0.005, gain: 2 })
      .ring(0, [[412 * k, 0.5, 0.05], [873 * k, 0.55, 0.11], [1467 * k, 0.5, 0.16], [2318 * k, 0.42, 0.13], [3391 * k, 0.3, 0.09], [4987 * k, 0.2, 0.06], [7120 * k, 0.12, 0.035]], 0.62)
      .press(1.2)
      .crumbs(0.03, 0.3, 7, { low: 4000, high: 9000, gain: 0.05, fade: 0.003 })
      .steps(0.58);
  },
  wood: (n, rate) => {
    const k = other(n, 1, 0.87);
    return madeSound(0.42, 530 + n, rate)
      .noise(0, { from: 500, to: 5200, fade: 0.005, gain: 2 })
      .ring(0, [[214 * k, 0.55, 0.026], [402 * k, 0.8, 0.026], [771 * k, 0.5, 0.017], [1322 * k, 0.3, 0.01]], 1)
      .noise(0.003, { from: 1200, to: 4200, fade: 0.024, gain: 0.5 })
      .press(1.3)
      .crumbs(0.03, 0.32, 9, { low: 900, high: 3200, gain: 0.12, fade: 0.005 })
      .steps(0.55);
  },
  ground: (n, rate) =>
    madeSound(0.55, 540 + n, rate)
      .drop(0, { from: other(n, 175, 155), to: 72, slide: 0.02, fade: 0.035, gain: 0.8 })
      .noise(0, { from: 130, to: 1100, fade: 0.035, gain: 4 })
      .noise(0.002, { from: 900, to: 3600, fade: 0.014, gain: 1.4 })
      .press(1.1)
      .crumbs(0.07, 0.5, 18, { low: 500, high: 2400, gain: 0.1, fade: 0.006 })
      .steps(0.5),
  water: (n, rate) =>
    madeSound(0.7, 550 + n, rate)
      .noise(0, { from: 900, to: 9000, fade: 0.014, gain: 1.5 })
      .noise(0.008, { from: 350, to: 3200, fade: 0.075, gain: 1.4, rise: 0.012 })
      // The hole closing: a pitch that climbs.
      .drop(0.055, { from: other(n, 240, 280), to: other(n, 820, 960), slide: 0.035, fade: 0.03, gain: 0.8, rise: 0.006 })
      .press(1.1)
      .crumbs(0.16, 0.62, 12, { low: 900, high: 2600, gain: 0.09, fade: 0.012, ring: true })
      .steps(0.5),
  glass: (n, rate) => {
    const k = other(n, 1, 1.13);
    return madeSound(0.75, 560 + n, rate)
      .blast(0, { long: 0.0003, gain: 0.7 })
      .noise(0, { from: 2600, to: 13000, fade: 0.012, gain: 2 })
      .ring(0, [[2210 * k, 0.5, 0.035], [3630 * k, 0.45, 0.05], [5470 * k, 0.35, 0.045], [7930 * k, 0.25, 0.03]], 0.7)
      .press(1.1)
      .crumbs(0.03, 0.66, 22, { low: 3200, high: 9500, gain: 0.13, fade: 0.018, ring: true })
      .steps(0.52);
  },
  // ---- going past: the hard double snap of something faster than sound, and the air after it
  past: (n, rate) =>
    madeSound(0.22, 570 + n, rate)
      .blast(0, { long: 0.00016, gain: 1.6 })
      .blast(other(n, 0.0005, 0.0007), { long: 0.00018, gain: -1.4 })
      .noise(0, { from: 2200, to: 14000, fade: 0.0028, gain: 1.9 })
      .press(1.5)
      .noise(0.004, { from: 1100, to: 5200, fade: 0.032, gain: 0.28, rise: 0.004 })
      .steps(0.7),
  // ---- the case: three bounces and a roll on something hard, two dull ones on the ground
  case: (n, rate) => {
    const k = other(n, 1, 1.08);
    const tones = [[3140 * k, 0.6, 0.05], [4730 * k, 0.5, 0.042], [6890 * k, 0.4, 0.03], [9210 * k, 0.25, 0.018]] as const;
    const made = madeSound(0.6, 580 + n, rate);
    for (const [at, gain] of n ? ([[0, 1], [0.128, 0.62], [0.212, 0.4], [0.262, 0.25], [0.292, 0.16]] as const) : ([[0, 1], [0.104, 0.55], [0.169, 0.42], [0.207, 0.22]] as const)) made.ring(at, tones, gain).noise(at, { from: 3500, to: 12000, fade: 0.002, gain: gain * 0.7 });
    return made.slide(0.3, 0.2, { from: 3000, to: 8000, gain: 0.05, grain: 34 }).steps(0.2);
  },
  "case-soft": (n, rate) => madeSound(0.2, 590 + n, rate).noise(0, { from: 500, to: 2600, fade: 0.007, gain: 1 }).noise(other(n, 0.09, 0.11), { from: 600, to: 2200, fade: 0.006, gain: 0.5 }).ring(0, [[3140, 0.12, 0.008]]).steps(0.09),
  // ---- the shot from far off: its thump, and the land's rumble after it
  far: (n, rate) =>
    madeSound(1.7, 600 + n, rate)
      .drop(0, { from: 150, to: 66, slide: 0.045, fade: 0.08, gain: 0.8, rise: 0.004 })
      .noise(0, { from: 80, to: other(n, 420, 380), fade: 0.1, gain: 4.5, rise: 0.004 })
      .noise(0, { from: 300, to: 1500, fade: 0.05, gain: 2, rise: 0.003 })
      .press(1.2)
      .back([[0.13, 0.4, 620], [0.29, 0.3, 480], [0.52, 0.22, 380], [0.83, 0.13, 300]])
      .steps(0.6),
  // ---- the place's answer where it says none of its own: far slopes and trees outside, near walls inside
  open: (n, rate) =>
    madeSound(2.6, 610 + n, rate)
      .noise(0.02, { from: 160, to: 2300, fade: 0.11, gain: 1.3, rise: 0.03 })
      .noise(other(n, 0.17, 0.2), { from: 130, to: 1500, fade: 0.17, gain: 1, rise: 0.05 })
      .noise(other(n, 0.43, 0.39), { from: 110, to: 950, fade: 0.25, gain: 0.85, rise: 0.09 })
      .noise(other(n, 0.86, 0.92), { from: 90, to: 620, fade: 0.36, gain: 0.6, rise: 0.16 })
      .steps(0.34),
  closed: (n, rate) => {
    const made = madeSound(0.75, 620 + n, rate).noise(0.004, { from: 220, to: 3600, fade: 0.012, gain: 1.6 }).noise(0.004, { from: 90, to: 260, fade: 0.03, gain: 1.6 });
    return made.back([[0.011, 0.7, 4200], [0.017, -0.62, 3600], [0.026, 0.55, 3100], [0.037, 0.46, 2700]]).back([[0.041, 0.6, 2400], [0.067, -0.5, 2000], [0.103, 0.42, 1700], [0.149, -0.33, 1400]]).back([[0.19, 0.4, 1200], [0.27, 0.26, 1000]]).steps(0.36);
  },
  // ---- the two on the front rail: a rubber switch, and a small firm button
  switch: (n, rate) => madeSound(0.1, 630 + n, rate).clack(0.002, { pitch: 1450, gain: 0.7, fade: 0.006, dull: 1.4 }).clack(0.021, { pitch: 2050, gain: 0.45, fade: 0.005 }).steps(0.2),
  laser: (n, rate) => madeSound(0.06, 640 + n, rate).clack(0.001, { pitch: 2700, gain: 0.6, fade: 0.004 }).clack(0.012, { pitch: 3500, gain: 0.3, fade: 0.003 }).steps(0.14),
};
export const BULLET_SOUNDS = Object.keys(MAKE) as BulletSound[];

/** One of them, as plain numbers: `take` 0 or 1. */
export const makeBulletSound = (name: BulletSound, take: number, rate = 48000): Float32Array => madeAtOnce(MAKE[name](take, rate));

/** How long a page works at them at a time, in milliseconds, and how long it leaves between. */
export const BULLET_MAKING = { ms: 1.5, rest: 8 } as const;
/** What is wanted first of all: the two switches, and what a first shot brings. Then the rest, and then every other take. */
const FIRST: readonly BulletSound[] = ["switch", "laser", "closed", "case", "concrete", "open"];

/** The set, for one page's sound context. */
export function createBulletSounds(context: BaseAudioContext): {
  /** One of its two takes, not the same as the last time where both are there; null while neither is. */
  get(name: BulletSound): ForeignSound | null;
  /** Begin making them, all of them, a little at a time. */
  ready(): void;
} {
  const kept = new Map<string, ForeignSound>();
  const last = new Map<BulletSound, number>();
  let going = false;
  return {
    get(name) {
      const other = last.has(name) ? 1 - last.get(name)! : 0;
      const take = kept.has(`${name}-${other}`) ? other : 1 - other;
      const got = kept.get(`${name}-${take}`) ?? null;
      if (got) last.set(name, take);
      return got;
    },
    ready() {
      if (going) return;
      going = true;
      const names = [...FIRST, ...BULLET_SOUNDS.filter((name) => !FIRST.includes(name))];
      const waiting = [0, 1].flatMap((take) => names.map((name) => [name, take] as const));
      let making: Making<Float32Array> | null = null;
      const work = (): void => {
        const until = performance.now() + BULLET_MAKING.ms;
        do {
          making ??= MAKE[waiting[0]![0]](waiting[0]![1], context.sampleRate);
          const step = making.next();
          if (!step.done) continue;
          const buffer = context.createBuffer(1, step.value.length, context.sampleRate);
          buffer.copyToChannel(step.value as Float32Array<ArrayBuffer>, 0);
          kept.set(waiting.shift()!.join("-"), { buffer, gain: 1 });
          making = null;
        } while (waiting.length && performance.now() < until);
        if (waiting.length) setTimeout(work, BULLET_MAKING.rest);
      };
      setTimeout(work, BULLET_MAKING.rest);
    },
  };
}
