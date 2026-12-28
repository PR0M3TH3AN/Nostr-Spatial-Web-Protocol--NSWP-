/**
 * What a world sounds like as a room: its echo (docs/backlog/game-worlds-kit-gaps.md, "A world's acoustics"). A
 * world says it in its world.json as `acoustics.reverb`, and the kit hears everything of the place through it: its
 * cues, its music and the voices of the people in it. The visitor's own music and the menu's own sounds stay dry, and
 * the visitor may turn the echo off ("Room echo", under Sound).
 *
 *   "acoustics": { "reverb": { "decay": 4.5, "wet": 0.35, "predelay": 0.03, "tone": 5000 } }
 *
 * Nothing is fetched for it: the room's answer to a clap (its impulse) is made in the page from these few numbers
 * (`roomImpulse`), the same for every visitor.
 */

/** How a room answers: how long its echo takes to die away, how much of it is heard, and how bright it is. */
export interface Reverb {
  /** Seconds for the echo to fall by 60 dB (RT60): a living room 0.4, a hall 2, a stone cathedral 4 to 6. */
  decay: number;
  /** How much of the echo is heard beside the sound itself, from 0 (none) to 1 (as loud as the sound). */
  wet: number;
  /** Seconds before the echo begins: a large room's walls are far off. */
  predelay: number;
  /** Above this many hertz the echo is dulled, as stone and cloth take the highs. */
  tone: number;
  /**
   * How it is made. "room" (the default) plays the sound through a made answer to a clap: the truest. "network" is a
   * few delays feeding each other: cheaper on a headset's processor, and a little less smooth.
   */
  way: "room" | "network";
}

export interface Acoustics {
  reverb: Reverb | null;
}

/** The bounds of each number, and what is taken where one is left out. */
export const REVERB_LIMITS = {
  decay: { least: 0.1, most: 8 },
  wet: { least: 0, most: 1, usual: 0.3 },
  predelay: { least: 0, most: 0.2, usual: 0.02 },
  tone: { least: 500, most: 16000, usual: 6000 },
} as const;

const within = (v: unknown, least: number, most: number, usual: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(most, Math.max(least, v)) : usual);

/**
 * A world's `acoustics`, as the kit takes it: a reverb only where `decay` is a number, each number held to its
 * bounds (`REVERB_LIMITS`), and anything else left out. No reverb is a dry room, as every world has been.
 */
export function cleanAcoustics(input: unknown): Acoustics {
  const raw = input && typeof input === "object" ? ((input as Record<string, unknown>).reverb as Record<string, unknown> | undefined) : undefined;
  if (!raw || typeof raw !== "object" || typeof raw.decay !== "number" || !Number.isFinite(raw.decay)) return { reverb: null };
  const L = REVERB_LIMITS;
  return {
    reverb: {
      decay: within(raw.decay, L.decay.least, L.decay.most, L.decay.least),
      wet: within(raw.wet, L.wet.least, L.wet.most, L.wet.usual),
      predelay: within(raw.predelay, L.predelay.least, L.predelay.most, L.predelay.usual),
      tone: within(raw.tone, L.tone.least, L.tone.most, L.tone.usual),
      way: raw.way === "network" ? "network" : "room",
    },
  };
}

/**
 * What `acoustics` in a world.json gets wrong, in plain words: empty where it is right or left out. For a builder's
 * check, so a number out of bounds is said rather than quietly held to them.
 */
export function acousticsProblems(input: unknown): string[] {
  if (input === undefined) return [];
  if (!input || typeof input !== "object") return ["acoustics must be an object, such as { \"reverb\": { \"decay\": 2 } }"];
  const raw = (input as Record<string, unknown>).reverb;
  if (raw === undefined || raw === null) return [];
  if (typeof raw !== "object") return ["acoustics.reverb must be an object, such as { \"decay\": 2 }"];
  const r = raw as Record<string, unknown>;
  const out: string[] = [];
  const L = REVERB_LIMITS;
  const check = (name: "decay" | "wet" | "predelay" | "tone", unit: string, needed = false) => {
    const v = r[name];
    if (v === undefined) return void (needed && out.push(`acoustics.reverb.${name} is needed: seconds for the echo to die away`));
    const { least, most } = L[name];
    if (typeof v !== "number" || !Number.isFinite(v) || v < least || v > most) out.push(`acoustics.reverb.${name} must be a number from ${least} to ${most}${unit}`);
  };
  check("decay", " seconds", true);
  check("wet", "");
  check("predelay", " seconds");
  check("tone", " hertz");
  if (r.way !== undefined && r.way !== "room" && r.way !== "network") out.push('acoustics.reverb.way must be "room" or "network"');
  return out;
}

/** The longest answer to a clap that is made, in seconds: past this it is far below hearing for any decay allowed. */
export const IMPULSE_MOST_SECONDS = 8;

/** A small random number maker from a seed: the same answer for the same room, everywhere. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * The room's answer to a clap, for each ear: noise that dies away by 60 dB over `decay` seconds, dulled above `tone`
 * more the later it comes (as a room's air and walls take the highs), after `predelay` of silence. The two ears'
 * noise differs, so the echo is wide. Made the same from the same numbers, so every visitor hears the same room.
 * Its energy is kept to that of a single sample at full scale, so the echo is no louder than the sound that made it
 * before `wet` is applied.
 */
export function roomImpulse(sampleRate: number, reverb: Pick<Reverb, "decay" | "predelay" | "tone">): [Float32Array, Float32Array] {
  return [roomImpulseFor(0, sampleRate, reverb), roomImpulseFor(1, sampleRate, reverb)];
}

/** One ear's half of `roomImpulse` (0 left, 1 right), for a page that makes the two with a pause between. */
export function roomImpulseFor(ear: 0 | 1, sampleRate: number, reverb: Pick<Reverb, "decay" | "predelay" | "tone">): Float32Array {
  const decay = Math.min(REVERB_LIMITS.decay.most, Math.max(REVERB_LIMITS.decay.least, reverb.decay));
  const pre = Math.round(Math.min(REVERB_LIMITS.predelay.most, Math.max(0, reverb.predelay)) * sampleRate);
  const tail = Math.round(Math.min(IMPULSE_MOST_SECONDS, decay * 1.2) * sampleRate);
  const length = pre + tail;
  // -60 dB over `decay` seconds: an amplitude falling by e^(-6.91 t / decay).
  const fall = 6.907755 / (decay * sampleRate);
  const out = new Float32Array(length);
  const next = rng(0x9e3779b9 ^ (ear * 0x85ebca6b) ^ Math.round(decay * 1000));
  let dull = 0;
  let energy = 0;
  const k0 = 1 - Math.exp((-2 * Math.PI * reverb.tone) / sampleRate);
  for (let i = 0; i < tail; i++) {
    // A one-pole low pass whose corner slides from `tone` down to a quarter of it across the tail. A lower corner
    // lets less of the noise through, so it is brought up by as much: only `decay` says how fast the echo dies.
    const corner = reverb.tone * (1 - 0.75 * (i / tail));
    const k = 1 - Math.exp((-2 * Math.PI * corner) / sampleRate);
    dull += k * (next() * 2 - 1 - dull);
    const v = dull * Math.sqrt((k0 * (2 - k)) / (k * (2 - k0))) * Math.exp(-fall * i);
    out[pre + i] = v;
    energy += v * v;
  }
  const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0;
  for (let i = pre; i < length; i++) out[i]! *= scale;
  return out;
}

/**
 * How long a made answer takes to fall by 60 dB, measured from its own energy (Schroeder's backward integration,
 * fitted between -5 and -35 dB and carried on to -60): to check that `roomImpulse`, or a room the page has built,
 * dies away as its `decay` says. In seconds, or null where it never falls 35 dB.
 */
export function measuredDecay(samples: Float32Array, sampleRate: number): number | null {
  const n = samples.length;
  const back = new Float64Array(n);
  let sum = 0;
  for (let i = n - 1; i >= 0; i--) {
    sum += samples[i]! * samples[i]!;
    back[i] = sum;
  }
  if (sum <= 0) return null;
  const db = (i: number) => 10 * Math.log10(back[i]! / sum);
  let start = -1;
  let end = -1;
  for (let i = 0; i < n; i++) {
    const d = db(i);
    if (start < 0 && d <= -5) start = i;
    if (d <= -35) {
      end = i;
      break;
    }
  }
  if (start < 0 || end <= start) return null;
  // Least squares over the points between the two.
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  let count = 0;
  for (let i = start; i <= end; i++) {
    const x = i / sampleRate;
    const y = db(i);
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
    count++;
  }
  const slope = (count * sxy - sx * sy) / (count * sxx - sx * sx);
  return slope < 0 ? -60 / slope : null;
}
