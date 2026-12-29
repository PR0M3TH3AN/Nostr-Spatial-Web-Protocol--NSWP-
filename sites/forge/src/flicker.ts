// Flicker for a lamp: named patterns and one a builder types, worked out from the clock alone, so that everybody whose
// clock is right sees the same lamp do the same thing. A level multiplies the lamp's brightness: 1 is the lamp as built.
//
// Light that flashes fast over the whole view can make people ill. So a visitor starts with the gentle version, no level
// ever swings more than three times in a second whatever a builder types, and with the kit's Motion off a lamp is steady.

export const flickers = ["steady", "tube", "candle", "pulse", "own"] as const;
export type Flicker = (typeof flickers)[number];
export const comforts = ["gentle", "full", "off"] as const;
/** The visitor's choice. */
export type Comfort = (typeof comforts)[number];

/** A typed pattern goes through its letters at this pace: a is dark, m the lamp as built, z twice that. */
export const LETTERS_A_SECOND = 10;
export const MAX_LETTERS = 120;
/** A lamp that goes quite out counts as switched off, and its shadows would be worked out anew. */
export const LEAST = .02;
/** Mostly well, then two short stutters and a long one. Twelve seconds. */
const TUBE = "mmmmmmmmmmmmmmmmmmmmmmhfmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmkdbbfmmhmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmjcbabbbcbbdgmmmm";
/** Everything repeats after a minute, so a clock that has run for years stays exact. */
const LOOP_S = 60;

/** What a builder typed, as it is used: small letters only, and nothing typed is a steady lamp. */
export const cleanPattern = (typed: string) => typed.toLowerCase().replace(/[^a-z]/g, "").slice(0, MAX_LETTERS) || "m";
const letter = (p: string, i: number) => {
  const v = p.charCodeAt(((i % p.length) + p.length) % p.length) - 97;
  return v <= 12 ? v / 12 : 1 + (v - 12) / 13;
};
/** The mean of the letters over `width` seconds round `t`: exact, so no letter is missed between two frames. */
function letters(p: string, t: number, width: number) {
  const from = (t - width / 2) * LETTERS_A_SECOND, to = (t + width / 2) * LETTERS_A_SECOND;
  let sum = 0;
  for (let i = Math.floor(from); i < to; i++) sum += letter(p, i) * (Math.min(i + 1, to) - Math.max(i, from));
  return sum / (to - from);
}
const wave = (t: number, turns: number, at = 0) => Math.sin((t * turns * 2 * Math.PI) / LOOP_S + at);

/** A third of a second holds a whole swing at three a second. Averaged over it, whatever is faster all but goes. A pattern that flashes too fast is averaged over more. */
const CALM_S = 1 / 3, SLOW_S = .5;
const quick = new Map<string, boolean>();
/** Whether a typed pattern swings by a fifth or more over three times in some second: then it is only ever shown smoothed. */
export function tooFast(typed: string) {
  const p = cleanPattern(typed), known = quick.get(p);
  if (known !== undefined) return known;
  const turns: number[] = [];
  let low = letter(p, 0), high = low, rising: boolean | undefined;
  // Three times round, so that the way from its end to its beginning counts too.
  for (let i = 1; i < 3 * Math.max(p.length, LETTERS_A_SECOND); i++) {
    const v = letter(p, i);
    if (rising !== true && v - low >= .2) { turns.push(i); rising = true; high = v; }
    else if (rising !== false && high - v >= .2) { turns.push(i); rising = false; low = v; }
    if (rising === true) { high = Math.max(high, v); low = high; } else if (rising === false) { low = Math.min(low, v); high = low; }
    else { low = Math.min(low, v); high = Math.max(high, v); }
  }
  // A flash is there and back.
  const fast = turns.some((at, i) => i + 6 < turns.length && turns[i + 6]! - at <= LETTERS_A_SECOND);
  if (quick.size > 64) quick.clear();
  quick.set(p, fast);
  return fast;
}

/** How bright the lamp is at `seconds` of the clock. `comfort` is the visitor's. */
export function flickerLevel(kind: Flicker, seconds: number, comfort: Comfort = "gentle", typed = "m") {
  if (kind === "steady" || comfort === "off" || !Number.isFinite(seconds)) return 1;
  const t = kind === "own" ? seconds : ((seconds % LOOP_S) + LOOP_S) % LOOP_S, gentle = comfort === "gentle";
  let level: number;
  if (kind === "candle") level = 1 + .09 * wave(t, 67) + .07 * wave(t, 109, 1.3) + .05 * wave(t, 173, 4) - .1 * Math.max(0, wave(t, 23, 2)) ** 3;
  else if (kind === "pulse") level = .7 + .3 * wave(t, 15);
  else {
    const p = kind === "tube" ? TUBE : cleanPattern(typed);
    // The clock is long. Only where it stands in the pattern counts.
    const at = t % (p.length / LETTERS_A_SECOND);
    level = letters(p, at, tooFast(p) ? SLOW_S : gentle ? CALM_S : .06);
    // Typed letters can ask for a flash at the very pace that the mean lets through. It keeps a third.
    if (tooFast(p)) level = 1 + (level - 1) / 3;
  }
  if (gentle) level = 1 + (level - 1) * .6;
  return Math.max(LEAST, level);
}

/** The clock everybody shares, in seconds. */
export const sharedClock = () => Date.now() / 1000;

type Lamp = { intensity: number };
/** Turns lamps up and down after the Forge has set them for a frame. What it wrote itself it recognises, and never multiplies twice. */
export class LampLevels {
  private readonly wrote = new WeakMap<Lamp, { now: number; from: number }>();
  set(lamp: Lamp, level: number) {
    const was = this.wrote.get(lamp), from = was && was.now === lamp.intensity ? was.from : lamp.intensity;
    lamp.intensity = from * level;
    if (was) { was.now = lamp.intensity; was.from = from; } else this.wrote.set(lamp, { now: lamp.intensity, from });
  }
}
