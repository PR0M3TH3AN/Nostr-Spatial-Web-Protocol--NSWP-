/**
 * How loud a made part is (ITU-R BS.1770: K-weighted, gated, in LUFS) and its sample peak (dBFS), measured on the
 * visitor's device from the part itself: what `Choir` reads to bring a player's part up beside its singers (NSWP-18,
 * "Parts a world serves made"). Mono, at the part's own rate. Measured as it is fed, so a part that grows (its opening,
 * then more of it) is read once through, a slice at a time.
 */

export interface PartLoudness {
  /** Integrated loudness in LUFS; -Infinity for a part with nothing above the gate (silence). */
  lufs: number;
  /** The highest sample, in dBFS; -Infinity for silence. */
  peak: number;
}

type Biquad = { b: [number, number, number]; a: [number, number] };

/** The two K-weighting filters for a rate: a high shelf (the head), then a high pass (BS.1770's own constants). */
function kWeighting(rate: number): [Biquad, Biquad] {
  let K = Math.tan((Math.PI * 1681.974450955533) / rate);
  let Q = 0.7071752369554196;
  const Vh = 10 ** (3.999843853973347 / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b: [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0],
    a: [(2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0],
  };
  K = Math.tan((Math.PI * 38.13547087602444) / rate);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  const pass: Biquad = { b: [1, -2, 1], a: [(2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0] };
  return [shelf, pass];
}

/** A part's loudness, measured as its samples are fed (each time from where the last feed ended). */
export class LoudnessMeter {
  /** How many of the part's samples are measured so far. */
  fed = 0;
  private readonly step: number;
  private readonly k: [Biquad, Biquad];
  private readonly f = { x1: 0, x2: 0, y1: 0, y2: 0, z1: 0, z2: 0 };
  /** Each whole 100 ms step's sum of K-weighted squares, and the step being filled. */
  private readonly steps: number[] = [];
  private sum = 0;
  private inStep = 0;
  private top = 0;

  readonly rate: number;

  constructor(rate: number) {
    this.rate = rate;
    this.step = Math.max(1, Math.round(rate / 10));
    this.k = kWeighting(rate);
  }

  /** Measures `samples` from `fed` up to `upTo` (left out, its end). The same part each time: only longer. */
  feed(samples: Float32Array, upTo = samples.length): void {
    const end = Math.min(upTo, samples.length);
    this.run(samples, this.fed, end);
    this.fed = Math.max(this.fed, end);
  }

  /** Measures the part's next samples, those after the ones fed so far (a window of it at a time, as it is decoded). */
  next(samples: Float32Array): void {
    this.run(samples, 0, samples.length);
    this.fed += samples.length;
  }

  private run(samples: Float32Array, from: number, end: number): void {
    const [{ b: b1, a: a1 }, { b: b2, a: a2 }] = this.k;
    let { x1, x2, y1, y2, z1, z2 } = this.f;
    let { sum, inStep, top } = this;
    for (let i = from; i < end; i++) {
      const x = samples[i]!;
      if (Math.abs(x) > top) top = Math.abs(x);
      const y = b1[0] * x + b1[1] * x1 + b1[2] * x2 - a1[0] * y1 - a1[1] * y2;
      x2 = x1;
      x1 = x;
      const z = b2[0] * y + b2[1] * y1 + b2[2] * y2 - a2[0] * z1 - a2[1] * z2;
      y2 = y1;
      y1 = y;
      z2 = z1;
      z1 = z;
      sum += z * z;
      if (++inStep === this.step) {
        this.steps.push(sum);
        sum = 0;
        inStep = 0;
      }
    }
    Object.assign(this.f, { x1, x2, y1, y2, z1, z2 });
    Object.assign(this, { sum, inStep, top });
  }

  /** What is measured so far: 400 ms blocks overlapping by 75%, gated at -70 LUFS and then 10 LU under their mean. */
  get now(): PartLoudness {
    const { steps, step } = this;
    const peak = this.top ? 20 * Math.log10(this.top) : Number.NEGATIVE_INFINITY;
    const lufsOf = (ms: number) => -0.691 + 10 * Math.log10(ms);
    const loud: number[] = [];
    for (let s = 0; s + 4 <= steps.length; s++) {
      const z = (steps[s]! + steps[s + 1]! + steps[s + 2]! + steps[s + 3]!) / (4 * step);
      if (lufsOf(z) > -70) loud.push(z);
    }
    if (!loud.length) return { lufs: Number.NEGATIVE_INFINITY, peak };
    const mean = (xs: number[]) => xs.reduce((n, x) => n + x, 0) / xs.length;
    const gate = lufsOf(mean(loud)) - 10;
    return { lufs: lufsOf(mean(loud.filter((z) => lufsOf(z) > gate))), peak };
  }
}

/** A whole part's loudness and peak, at once. */
export function partLoudness(samples: Float32Array, rate: number): PartLoudness {
  const m = new LoudnessMeter(rate);
  m.feed(samples);
  return m.now;
}

/**
 * How loud the kit plays a choir's singers, in dB on their parts as made, for a choir of twelve: made parts are near
 * full scale (-12.4 to -24.2 LUFS each), and twelve summed came into the kit's one limiter at -10.3 LUFS from mid-nave,
 * 12 LU over the place's own music and cues, pulled down 5.7 dB at the median. At -6 dB the pull is 1.4 dB and the
 * choir still comes out 5 LU over them (trials/cathedral-band-level.mjs).
 */
export const SINGER_LEVEL = -6;

/**
 * The kit's level for each singer of a choir of `n`, in dB: `SINGER_LEVEL` at twelve, 3 dB less for each doubling past
 * it (voices not in step sum as their powers do), never above 0: a small choir is never brought over its parts as made.
 */
export function singerLevel(n: number): number {
  if (!(n > 0)) return 0;
  return Math.min(0, SINGER_LEVEL - 10 * Math.log10(n / 12));
}

/**
 * How loud the kit plays a player's part, in LUFS: about 7 LU under a choir of twelve at `SINGER_LEVEL`. The Cathedral's
 * 48 made singers' parts measure -12.4 to -24.2 LUFS; the instruments' parts come out of their engines 20 to 30 dB under
 * that (the carols' organ -40.4), so each is brought to this from its own measure. A world sets a part's own level on
 * top (`StageLayout.levels`, `Choir.setPartLevel`).
 */
export const PLAYER_LOUDNESS = -17;
/** The most the kit brings a player's part up, in dB, whatever it measures: a part near silence stays near it. */
export const PLAYER_LEVEL_MOST = 40;

/** The kit's level for a player's part, in dB, from its loudness: to `PLAYER_LOUDNESS`; 0 for silence. */
export function playerLevel(l: PartLoudness): number {
  if (!Number.isFinite(l.lufs)) return 0;
  return Math.min(PLAYER_LEVEL_MOST, PLAYER_LOUDNESS - l.lufs);
}
