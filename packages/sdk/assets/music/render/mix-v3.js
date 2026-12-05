// v3 choir mix ("And the Glory of the Lord" v3 / Glory v3 defaults) as deterministic pure JS (browser + Node).
// Port of v3/mix/render_mix_v3.py + v3/vocals/render_choir.py mix_gain_db + the SoX 14.4.2 chain
// `highpass 150 reverb -w 62 50 100 100 25 0 lowpass 6500` (biquads, freeverb-style reverb, int32 sample path).
// No Web Audio. Every sample op is an explicit float32 (Math.fround) or float64 op in the same order as the
// numpy / C original. Transcendentals use the fdlibm ports below (pure IEEE double arithmetic), never Math.sin/exp/
// log/pow, so every JS engine produces the same bits. See MIX-SPEC.md / MIX-REPORT.md.
// Memory: stems are folded into chunked part buses as they arrive (ChoirMixer.addStem) and every later stage streams in
// 64 Ki-frame blocks; output is bit-identical to the earlier whole-array version.

export const PART_ORDER = ['S', 'A', 'T', 'B'];
export const PART_CC11_KEY = { S: 'vcanto', A: 'valto', T: 'vtenore', B: 'vbasso' };
const f = Math.fround;

// ---------------------------------------------------------------- controls (Advanced panel)
// Each control: { value, unit, desc, [min, max] }. defaultParams() flattens to plain values.
export const DEFAULTS = {
  rate: { value: 48000, unit: 'Hz', desc: 'Sample rate of stems, orchestra and output (fixed by the Chimera render).' },
  minInputFrames: { value: 8623498, unit: 'frames', desc: 'Pad the mix to at least this length before the tail (v3: orchestra length 179.656 s). Actual = max(this, longest shifted stem, orchestra).' },
  parts: {
    S: { enabled: { value: true, desc: 'Soprano on/off.' }, gainDb: { value: -2.89, unit: 'dB', min: -24, max: 12, desc: 'Soprano part gain (v3: make_ab A/B constant).' }, basePressure: { value: 6.5, desc: 'Soprano base Chimera pressure (from choir.json); the gain curve subtracts what pressure automation already adds.' } },
    A: { enabled: { value: true, desc: 'Alto on/off.' }, gainDb: { value: -1.99, unit: 'dB', min: -24, max: 12, desc: 'Alto part gain (v3: A/B constant).' }, basePressure: { value: 6.5, desc: 'Alto base pressure.' } },
    T: { enabled: { value: true, desc: 'Tenor on/off.' }, gainDb: { value: -3.58, unit: 'dB', min: -24, max: 12, desc: 'Tenor part gain (v3: A/B constant).' }, basePressure: { value: 6.5, desc: 'Tenor base pressure.' } },
    B: { enabled: { value: true, desc: 'Bass on/off.' }, gainDb: { value: 0.38240666703272275, unit: 'dB', min: -24, max: 12, desc: 'Bass part gain (v3: whole-piece RMS match to v2, because it differed from the A/B constant 1.58 dB by > 1 dB).' }, basePressure: { value: 7.0, desc: 'Bass base pressure.' } },
  },
  singers: {
    value: [
      { id: 'S1', part: 'S', pan: -0.43, onsetMs: -11 }, { id: 'S2', part: 'S', pan: -0.29, onsetMs: 13 }, { id: 'S3', part: 'S', pan: -0.36, onsetMs: 2 },
      { id: 'A1', part: 'A', pan: -0.19, onsetMs: 8 }, { id: 'A2', part: 'A', pan: -0.06, onsetMs: -14 }, { id: 'A3', part: 'A', pan: -0.12, onsetMs: 4 },
      { id: 'T1', part: 'T', pan: 0.05, onsetMs: 12 }, { id: 'T2', part: 'T', pan: 0.19, onsetMs: -9 }, { id: 'T3', part: 'T', pan: 0.12, onsetMs: -1 },
      { id: 'B1', part: 'B', pan: 0.28, onsetMs: -13 }, { id: 'B2', part: 'B', pan: 0.42, onsetMs: 10 }, { id: 'B3', part: 'B', pan: 0.35, onsetMs: 1 },
    ],
    desc: 'Singers in summing order: pan (-1..1, constant-power, theta=(pan+1)*pi/4) and whole-stem onset shift (ms, rounded to samples). From choir.json.',
  },
  dynamics: {
    enabled: { value: true, desc: 'Apply the CC11 loudness curve (off = flat unity gain per singer).' },
    cc11Reference: { value: 104, desc: 'CC11 value that maps to 0 dB (pooled median of all voices, v2).' },
    smoothingMs: { value: 15, unit: 'ms', desc: 'Moving-average length of the step-held (cc/ref)^2 gain (samples = round(ms*rate/1000) | 1).' },
    levelPerPressureUnitDb: { value: 1.3, unit: 'dB', desc: 'Level that one unit of Chimera pressure already adds; subtracted so pressure + gain give the v2 contour.' },
    pressureMin: { value: 5.0, desc: 'Pressure-map lower clamp.' },
    pressureMax: { value: 8.0, desc: 'Pressure-map upper clamp; the loudest CC11 of the piece maps here.' },
  },
  reverb: {
    enabled: { value: true, desc: 'Reverb send on/off.' },
    sendPeak: { value: 0.25, desc: 'Dry bus is scaled to this sample peak before the reverb and scaled back after (v3 SoX headroom).' },
    highpassHz: { value: 150, unit: 'Hz', desc: 'Send high-pass (SoX 2-pole biquad).' },
    lowpassHz: { value: 6500, unit: 'Hz', desc: 'Return low-pass (SoX 2-pole biquad).' },
    filterQ: { value: Math.SQRT1_2, desc: 'Q of both send filters (SoX default Butterworth 0.7071).' },
    reverberance: { value: 62, unit: '%', min: 0, max: 100, desc: 'SoX reverb reverberance (tail length; 62% gives ~2.4 s).' },
    hfDamping: { value: 50, unit: '%', min: 0, max: 100, desc: 'High-frequency damping.' },
    roomScale: { value: 100, unit: '%', min: 0, max: 100, desc: 'Room scale (comb lengths).' },
    stereoDepth: { value: 100, unit: '%', min: 0, max: 100, desc: 'Stereo depth (second filter bank with offset delays).' },
    preDelayMs: { value: 25, unit: 'ms', min: 0, max: 500, desc: 'Pre-delay.' },
    wetGainDb: { value: 0, unit: 'dB', min: -10, max: 10, desc: 'SoX internal wet gain.' },
    wetOnly: { value: true, desc: 'SoX -w: reverb output is wet only (dry added outside).' },
    returnGain: { value: 0.4059567925281977, desc: 'Linear return gain of the wet signal (v2 value; wet about -13 dB RMS vs dry).' },
  },
  orchestraGain: { value: 7.399160004975069, desc: 'Linear gain on the stereo orchestra stem (v2 orchestra_bus); gives choir about +4 dB RMS over the orchestra.' },
  tailS: { value: 4.0, unit: 's', desc: 'Appended tail with a raised-cosine fade to zero.' },
  master: {
    gain: { value: null, desc: 'Fixed linear master gain; null = v2 rule below. v3 choir-only used the full mix gain 0.18921363407040762.' },
    peakDbfs: { value: -1.5, unit: 'dBFS', desc: 'Normalise the sample peak to this level (one linear scale, no limiter).' },
    truePeakMaxDbtp: { value: -1.0, unit: 'dBTP', desc: 'If true peak after normalisation exceeds this, reduce gain to (this - backoff).' },
    truePeakBackoffDb: { value: 0.1, unit: 'dB', desc: 'Extra margin for the true-peak reduction.' },
  },
};

export function defaultParams() {
  const plain = (o) => (o && typeof o === 'object' && 'value' in o ? structuredCloneSafe(o.value)
    : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, plain(v)])));
  return plain(DEFAULTS);
}
function structuredCloneSafe(v) { return Array.isArray(v) ? v.map((x) => ({ ...x })) : v; }
export function mergeParams(over = {}, base = defaultParams()) {
  const out = Array.isArray(base) ? base : { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) ? mergeParams(v, base[k]) : v;
  }
  return out;
}

// ---------------------------------------------------------------- deterministic math (fdlibm 5.3 ports)
const _b = new ArrayBuffer(8), _d = new Float64Array(_b), _u = new Int32Array(_b);
const LE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1, HI = LE ? 1 : 0, LO = LE ? 0 : 1;
const hiw = (x) => { _d[0] = x; return _u[HI]; };
const low = (x) => { _d[0] = x; return _u[LO]; };
const setHi = (x, h) => { _d[0] = x; _u[HI] = h; return _d[0]; };
const ln2_hi = 6.93147180369123816490e-01, ln2_lo = 1.90821492927058770002e-10, two54 = 1.80143985094819840000e+16;
const Lg1 = 6.666666666666735130e-01, Lg2 = 3.999999999940941908e-01, Lg3 = 2.857142874366239149e-01, Lg4 = 2.222219843214978396e-01,
  Lg5 = 1.818357216161805012e-01, Lg6 = 1.531383769920937332e-01, Lg7 = 1.479819860511658591e-01;
export function dlog(x) {
  let hx = hiw(x); const lx = low(x); let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity;
    if (hx < 0) return NaN;
    k -= 54; x *= two54; hx = hiw(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023; hx &= 0x000fffff;
  let i = (hx + 0x95f64) & 0x100000;
  x = setHi(x, hx | (i ^ 0x3ff00000)); k += (i >> 20);
  const fx = x - 1.0;
  if ((0x000fffff & (2 + hx)) < 3) {
    if (fx === 0) { if (k === 0) return 0; const dk = k; return dk * ln2_hi + dk * ln2_lo; }
    const R = fx * fx * (0.5 - 0.33333333333333333 * fx);
    if (k === 0) return fx - R; const dk = k; return dk * ln2_hi - ((R - dk * ln2_lo) - fx);
  }
  const s = fx / (2.0 + fx), dk = k, z = s * s; i = hx - 0x6147a; const w = z * z; const j = 0x6b851 - hx;
  const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7))); i |= j; const R = t2 + t1;
  if (i > 0) {
    const hfsq = 0.5 * fx * fx;
    if (k === 0) return fx - (hfsq - s * (hfsq + R)); return dk * ln2_hi - ((hfsq - (s * (hfsq + R) + dk * ln2_lo)) - fx);
  }
  if (k === 0) return fx - s * (fx - R); return dk * ln2_hi - ((s * (fx - R) - dk * ln2_lo) - fx);
}
const ivln10 = 4.34294481903251816668e-01, log10_2hi = 3.01029995663611771306e-01, log10_2lo = 3.69423907715893078616e-13;
export function dlog10(x) {
  let hx = hiw(x); const lx = low(x); let k = 0;
  if (hx < 0x00100000) { if (((hx & 0x7fffffff) | lx) === 0) return -Infinity; if (hx < 0) return NaN; k -= 54; x *= two54; hx = hiw(x); }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  const i = (k >>> 31); hx = (hx & 0x000fffff) | ((0x3ff - i) << 20);
  const y = k + i; x = setHi(x, hx);
  const z = y * log10_2lo + ivln10 * dlog(x);
  return z + y * log10_2hi;
}
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08, invln2 = 1.44269504088896338700e+00;
export function dexp(x) {
  let hx = hiw(x); const xsb = (hx >>> 31) & 1; hx &= 0x7fffffff;
  if (hx >= 0x40862E42) { if (x !== x) return x; if (x > 7.09782712893383973096e+02) return Infinity; if (x < -7.45133219101941108420e+02) return 0; }
  let hi = 0, lo = 0, k = 0;
  if (hx > 0x3fd62e42) {
    if (hx < 0x3FF0A2B2) { hi = xsb ? x + ln2_hi : x - ln2_hi; lo = xsb ? -ln2_lo : ln2_lo; k = 1 - xsb - xsb; }
    else { k = (invln2 * x + (xsb ? -0.5 : 0.5)) | 0; const t = k; hi = x - t * ln2_hi; lo = t * ln2_lo; }
    x = hi - lo;
  } else if (hx < 0x3e300000) { return 1 + x; }
  const t = x * x, c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2.0) - x);
  const y = 1 - ((lo - (x * c) / (2.0 - c)) - hi);
  if (k >= -1021) return setHi(y, hiw(y) + (k << 20));
  return setHi(y, hiw(y) + ((k + 1000) << 20)) * 9.33263618503218878990e-302;
}
// 10^y = exp(y*ln10) with the rounding error of y*ln10 (Dekker two-product) folded back in.
const LN10 = 2.302585092994046, LN10_LO = -2.1707562233822494e-16, SPLIT = 134217729;
export function dpow10(y) {
  const p = y * LN10;
  const ay = SPLIT * y, yh = ay - (ay - y), yl = y - yh, al = SPLIT * LN10, lh = al - (al - LN10), ll = LN10 - lh;
  const err = ((yh * lh - p) + yh * ll + yl * lh) + yl * ll + y * LN10_LO;
  const r = dexp(p); return r + r * err;
}
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06,
  S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07,
  C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
function ksin(x, y, iy) {
  const ix = hiw(x) & 0x7fffffff; if (ix < 0x3e400000 && (x | 0) === 0) return x;
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return iy === 0 ? x + v * (S1 + z * r) : x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
function kcos(x, y) {
  const ix = hiw(x) & 0x7fffffff; if (ix < 0x3e400000 && (x | 0) === 0) return 1;
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3FD33333) return 1 - (0.5 * z - (z * r - x * y));
  let qx; if (ix > 0x3fe90000) qx = 0.28125; else { _u[HI] = ix - 0x00200000; _u[LO] = 0; qx = _d[0]; }
  const hz = 0.5 * z - qx, a = 1 - qx; return a - (hz - (z * r - x * y));
}
const invpio2 = 6.36619772367581382433e-01, pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11,
  pio2_2 = 6.07710050630396597660e-11, pio2_2t = 2.02226624879595063154e-21, pio2_3 = 2.02226624871116645580e-21, pio2_3t = 8.47842766036889956997e-32;
const _y = [0, 0];
function remPio2(x) { // |x| <= 2^19*pi/2 only (all uses here are < 2*pi)
  const hx = hiw(x), ix = hx & 0x7fffffff;
  if (ix < 0x4002d97c) {
    if (hx > 0) { let z = x - pio2_1; if (ix !== 0x3ff921fb) { _y[0] = z - pio2_1t; _y[1] = (z - _y[0]) - pio2_1t; } else { z -= pio2_2; _y[0] = z - pio2_2t; _y[1] = (z - _y[0]) - pio2_2t; } return 1; }
    let z = x + pio2_1; if (ix !== 0x3ff921fb) { _y[0] = z + pio2_1t; _y[1] = (z - _y[0]) + pio2_1t; } else { z += pio2_2; _y[0] = z + pio2_2t; _y[1] = (z - _y[0]) + pio2_2t; } return -1;
  }
  if (ix > 0x413921fb) throw new Error('remPio2: argument too large');
  const t0 = Math.abs(x), n = (t0 * invpio2 + 0.5) | 0, fn = n;
  let r = t0 - fn * pio2_1, w = fn * pio2_1t; const j = ix >> 20;
  _y[0] = r - w; let i = j - ((hiw(_y[0]) >> 20) & 0x7ff);
  if (i > 16) {
    let t = r; w = fn * pio2_2; r = t - w; w = fn * pio2_2t - ((t - r) - w); _y[0] = r - w; i = j - ((hiw(_y[0]) >> 20) & 0x7ff);
    if (i > 49) { t = r; w = fn * pio2_3; r = t - w; w = fn * pio2_3t - ((t - r) - w); _y[0] = r - w; }
  }
  _y[1] = (r - _y[0]) - w;
  if (hx < 0) { _y[0] = -_y[0]; _y[1] = -_y[1]; return -n; } return n;
}
export function dcos(x) {
  if ((hiw(x) & 0x7fffffff) <= 0x3fe921fb) return kcos(x, 0);
  const n = remPio2(x);
  switch (n & 3) { case 0: return kcos(_y[0], _y[1]); case 1: return -ksin(_y[0], _y[1], 1); case 2: return -kcos(_y[0], _y[1]); default: return ksin(_y[0], _y[1], 1); }
}
export function dsin(x) {
  if ((hiw(x) & 0x7fffffff) <= 0x3fe921fb) return ksin(x, 0, 0);
  const n = remPio2(x);
  switch (n & 3) { case 0: return ksin(_y[0], _y[1], 1); case 1: return kcos(_y[0], _y[1]); case 2: return -ksin(_y[0], _y[1], 1); default: return -kcos(_y[0], _y[1]); }
}
const PI = 3.141592653589793;
const roundHalfEven = (x) => { const r = Math.round(x); return (r - x === 0.5 && (r % 2) !== 0) ? r - 1 : r; };

// ---------------------------------------------------------------- block processing
// Everything below streams in blocks of CH frames with all filter / reverb / cumsum state carried across blocks.
// Every per-sample operation is the same float32/float64 op in the same order as the whole-array version, so
// the output is bit-identical (checked by sha256 against the pre-chunking version, see MIX-REPORT.md).
export const BLOCK = 1 << 16;
const CH = BLOCK, CHB = 16;

// ---------------------------------------------------------------- 1. per-part gain curve (render_choir.mix_gain_db)
// cc(t) step-held at round(t*rate) -> g=(cc/ref)^2 -> centred moving average (edge padded) -> dB
// minus levelPerPressureUnitDb * (clamp(base + slope*(interp(cc,t)-ref), pmin, pmax) - base); output float32 linear.
// Streaming: the float64 cumsum is generated sequentially into a ring of L+1 values. With n = Infinity (used for the
// part buses) the value at frame i equals the length-n value for every i + h < n; stems always end >= tailS before N.
export class EnvelopeStream {
  constructor(curve, n, { rate, basePressure, ccMax, cc11Reference: ref, smoothingMs, levelPerPressureUnitDb: lpu, pressureMin, pressureMax }) {
    const m = curve.length, xs = new Float64Array(m), ys = new Float64Array(m), idx = new Float64Array(m);
    for (let i = 0; i < m; i++) { xs[i] = curve[i][0]; ys[i] = curve[i][1]; idx[i] = Math.max(0, roundHalfEven(xs[i] * rate)); if (i && idx[i] < idx[i - 1]) throw new Error('curve times must be sorted'); }
    const L = (roundHalfEven(smoothingMs / 1000 * rate)) | 1;
    Object.assign(this, { m, xs, ys, idx, n, rate, ref, lpu, pressureMin, pressureMax, basePressure, L, h: L >> 1, slope: (pressureMax - basePressure) / (ccMax - ref) });
    this.ring = new Float64Array(L + 1); this.q = 0; this.acc = 0; this.sp = -1; this.i = 0; this.j = 0; // ring holds c[q-L..q]
  }
  _c(k) { return this.ring[k % (this.L + 1)]; }
  _gen() { // c[q+1] = c[q] + g(q-h)
    const k = this.q - this.h, kk = k < 0 ? 0 : k >= this.n ? this.n - 1 : k, { idx, m } = this;
    while (this.sp + 1 < m && idx[this.sp + 1] <= kk) this.sp++;
    const v = (this.sp < 0 ? this.ys[0] : this.ys[this.sp]) / this.ref;
    this.acc += v * v; this.q++; this.ring[this.q % (this.L + 1)] = this.acc;
  }
  fill(out, off, count) { // next `count` envelope values into out[off..]
    const { xs, ys, m, L, rate, ref, lpu, pressureMin, pressureMax, basePressure, slope } = this, x0 = xs[0], xl = xs[m - 1];
    let j = this.j;
    for (let e = 0; e < count; e++) {
      const i = this.i++;
      while (this.q < i + L) this._gen();
      const g = (this._c(i + L) - this._c(i)) / L, t = i / rate;
      let v;
      if (t < x0) v = ys[0]; else if (t >= xl) v = ys[m - 1];
      else {
        while (xs[j + 1] <= t) j++;
        if (xs[j] === t) v = ys[j];
        else { const sl = (ys[j + 1] - ys[j]) / (xs[j + 1] - xs[j]); v = sl * (t - xs[j]) + ys[j]; }
      }
      let p = basePressure + slope * (v - ref); p = p < pressureMin ? pressureMin : p > pressureMax ? pressureMax : p;
      const gdb = 20 * dlog10(g) - lpu * (p - basePressure);
      out[off + e] = f(dpow10(gdb / 20));
    }
    this.j = j; return out;
  }
}
// Whole-array form (n-exact edge padding), kept for tests.
export function gainEnvelope(curve, n, opts) { return new EnvelopeStream(curve, n, opts).fill(new Float32Array(n), 0, n); }
const curvesMax = (curves) => { let mx = -Infinity; for (const c of Object.values(curves)) for (const q of c) mx = Math.max(mx, q[1]); return mx; };
export function partEnvelope(curves, part, n, over = {}) {
  const P = mergeParams(over); return gainEnvelope(curves[PART_CC11_KEY[part]], n, { rate: P.rate, basePressure: P.parts[part].basePressure, ccMax: curvesMax(curves), ...P.dynamics });
}

// ---------------------------------------------------------------- 3. SoX 14.4.2 send chain, bit-faithful streaming port
const toSample = (d) => { const t = d * 2147483648.0; return t < 0 ? (t <= -2147483648.5 ? -2147483648 : Math.trunc(t - 0.5)) : (t >= 2147483647.5 ? 2147483647 : Math.trunc(t + 0.5)); };
function biquadCoefs(type, fc, q, rate) {
  const w0 = 2 * PI * fc / rate, cw = dcos(w0), alpha = dsin(w0) / (2 * q);
  let b0, b1, b2; const a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
  if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; } else { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; }
  return { b2: b2 / a0, b1: b1 / a0, b0: b0 / a0, a2: a2 / a0, a1: a1 / a0 };
}
function biquadInt(x, y, len, c, st) { // lsx_biquad_flow on int32 samples, double state st=[i1,i2,o1,o2], SOX_ROUND_CLIP_COUNT output
  const { b0, b1, b2, a1, a2 } = c; let i1 = st[0], i2 = st[1], o1 = st[2], o2 = st[3];
  for (let i = 0; i < len; i++) {
    const xi = x[i], o0 = xi * b0 + i1 * b1 + i2 * b2 - o1 * a1 - o2 * a2;
    i2 = i1; i1 = xi; o2 = o1; o1 = o0;
    y[i] = o0 < 0 ? (o0 <= -2147483648.5 ? -2147483648 : Math.trunc(o0 - 0.5)) : (o0 >= 2147483647.5 ? 2147483647 : Math.trunc(o0 + 0.5));
  }
  st[0] = i1; st[1] = i2; st[2] = o1; st[3] = o2;
}
const COMB = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], ALLP = [225, 341, 441, 556];
function filterBank(rate, scale, offset) {
  const r = rate * (1 / 44100.), comb = [], allp = [];
  for (let i = 0; i < 8; i++, offset = -offset) comb.push(Math.trunc(scale * r * (COMB[i] + 12 * offset) + .5));
  for (let i = 0; i < 4; i++, offset = -offset) allp.push(Math.trunc(r * (ALLP[i] + 12 * offset) + .5));
  return { comb, allp };
}
// freeverb bank (state carried across blocks); exact float32 op order of reverb.c
function bankState(bank) {
  return { combs: bank.comb.map((s) => new Float32Array(s)), cp: new Int32Array(8), cs: new Float64Array(8), cz: Int32Array.from(bank.comb),
    ab: bank.allp.map((s) => new Float32Array(s)), ap: new Int32Array(4), az: Int32Array.from(bank.allp) };
}
function runBank(input, out, len, S, fb, damp, gain) {
  const { combs, cp, cs, cz, ab, ap, az } = S;
  for (let t = 0; t < len; t++) {
    const inp = input[t]; let o = 0;
    for (let i = 7; i >= 0; i--) {
      const buf = combs[i]; let p = cp[i]; const output = buf[p];
      const st = f(output + f(f(cs[i] - output) * damp)); cs[i] = st;
      buf[p] = f(inp + f(st * fb));
      if (--p < 0) p += cz[i]; cp[i] = p;
      o = f(o + output);
    }
    for (let i = 3; i >= 0; i--) {
      const buf = ab[i]; let p = ap[i]; const output = buf[p];
      buf[p] = f(o + output * 0.5);
      if (--p < 0) p += az[i]; ap[i] = p;
      o = f(output - o);
    }
    out[t] = f(o * gain);
  }
}
export function reverbConstants(rv, rate) {
  const delay = Math.trunc(rv.preDelayMs / 1000 * rate + .5), scale = rv.roomScale / 100 * .9 + .1, depth = rv.stereoDepth / 100;
  const a = -1 / dlog(1 - .3), b = 100 / (dlog(1 - .98) * a + 1);
  return { delay, scale, depth, feedback: f(1 - dexp((rv.reverberance - b) / (a * b))), hfDamping: f(rv.hfDamping / 100 * .3 + .2), gain: f(dexp(rv.wetGainDb * 2.302585092994046 * 0.05) * .015) };
}
// SoX `highpass hp reverb [-w] ... lowpass lp` with v3's send scaling, as a block stream. `peak` = max |dry| over the
// whole input (known before the first block). process(Lblk, Rblk, len) returns wet [L, R] (before returnGain).
export class SoxReverbStream {
  constructor(peak, rv, rate) {
    const k = rv.sendPeak / Math.max(1e-12, peak);
    this.k = k; this.kf = f(k); this.kinv = f(1 / k);
    this.hp = biquadCoefs('hp', rv.highpassHz, rv.filterQ, rate); this.lp = biquadCoefs('lp', rv.lowpassHz, rv.filterQ, rate);
    const C = this.C = reverbConstants(rv, rate);
    this.dryMul = rv.wetOnly ? 0 : 1;
    this.hpS = [new Float64Array(4), new Float64Array(4)]; this.lpS = [new Float64Array(4), new Float64Array(4)];
    this.prev = [new Float32Array(C.delay), new Float32Array(C.delay)]; // pre-delay fifo (starts as `delay` zeros)
    if (C.depth > 0) { const nb = Math.min(2, Math.ceil(C.depth) + 1); this.banks = [0, 1].map(() => { const r = []; for (let i = 0; i < nb; i++) r.push(bankState(filterBank(rate, C.scale, i * C.depth))); return r; }); }
    else this.banks = [0, 1].map(() => [bankState(filterBank(rate, C.scale, 0))]);
    const I = () => new Int32Array(CH), F = () => new Float32Array(CH);
    this.sI = [I(), I()]; this.hI = [I(), I()]; this.dry = [F(), F()]; this.delBuf = [new Float32Array(CH + C.delay), new Float32Array(CH + C.delay)];
    this.wet = [[F(), F()], [F(), F()]]; this.oI = [I(), I()]; this.yI = [I(), I()]; this.out = [F(), F()];
  }
  process(Lin, Rin, len) {
    const { kf, kinv, C, dryMul } = this, X = [Lin, Rin], del = [null, null];
    for (let c = 0; c < 2; c++) {
      const x = X[c], s = this.sI[c], h = this.hI[c], d = this.dry[c], db = this.delBuf[c], pv = this.prev[c];
      for (let i = 0; i < len; i++) s[i] = toSample(f(x[i] * kf));
      biquadInt(s, h, len, this.hp, this.hpS[c]);
      for (let i = 0; i < len; i++) d[i] = f(h[i] * (1.0 / 2147483648.0));
      db.set(pv, 0); db.set(d.subarray(0, len), C.delay); del[c] = db; pv.set(db.subarray(len, len + C.delay));
    }
    if (C.depth > 0) { // out[w] = dry[w] + .5*(wet(ch0, bank w) + wet(ch1, bank w))
      for (let c = 0; c < 2; c++) for (let b = 0; b < this.banks[c].length; b++) runBank(del[c], this.wet[c][b], len, this.banks[c][b], C.feedback, C.hfDamping, C.gain);
      for (let w = 0; w < 2; w++) { const a = this.wet[0][w], b = this.wet[1][w], d = this.dry[w], o = this.oI[w]; for (let i = 0; i < len; i++) o[i] = toSample(f(f(dryMul * d[i]) + .5 * f(a[i] + b[i]))); }
    } else { // depth 0: one mono reverb per channel
      for (let c = 0; c < 2; c++) { const wv = this.wet[c][0]; runBank(del[c], wv, len, this.banks[c][0], C.feedback, C.hfDamping, C.gain); const d = this.dry[c], o = this.oI[c]; for (let i = 0; i < len; i++) o[i] = toSample(f(f(dryMul * d[i]) + wv[i])); }
    }
    for (let c = 0; c < 2; c++) { const y = this.yI[c], o = this.out[c]; biquadInt(this.oI[c], y, len, this.lp, this.lpS[c]); for (let i = 0; i < len; i++) o[i] = f(f(y[i] * (1.0 / 2147483648.0)) * kinv); }
    return this.out;
  }
}
// Whole-array convenience form (allocates full-length outputs).
export function soxReverb(Lin, Rin, rv, rate) {
  const n = Lin.length; let pk = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(Lin[i]), b = Math.abs(Rin[i]); if (a > pk) pk = a; if (b > pk) pk = b; }
  const S = new SoxReverbStream(pk, rv, rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let s = 0; s < n; s += CH) { const m = Math.min(CH, n - s), [a, b] = S.process(Lin.subarray(s, s + m), Rin.subarray(s, s + m), m); L.set(a.subarray(0, m), s); R.set(b.subarray(0, m), s); }
  return { L, R, sendScale: S.k };
}

// ---------------------------------------------------------------- 4. loudness / true peak (measurement + master rule), streaming
// BS.1770-4 integrated loudness (K-weighting via the libebur128 analog prototypes, 400 ms blocks, 75 % overlap, -70 / -10 LU gates).
const dtan = (x) => dsin(x) / dcos(x);
export function integratedLufs(L, R, rate) {
  let K = dtan(PI * 1681.974450955533 / rate); const Vh = dpow10(3.999843853973347 / 20), Vb = dexp(0.4996667741545416 * dlog(Vh)), Q = 0.7071752369554196;
  let a0 = 1 + K / Q + K * K; const s1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  K = dtan(PI * 38.13547087602444 / rate); const Q2 = 0.5003270373238773; a0 = 1 + K / Q2 + K * K; const s2 = [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q2 + K * K) / a0];
  const blk = Math.round(0.4 * rate), hop = Math.round(0.1 * rate), n = L.length, nz = n >= blk ? Math.floor((n - blk) / hop) + 1 : 0;
  const A = new Float64Array(nz), B = new Float64Array(nz); // csq[j*hop], csq[j*hop+blk]
  const st = new Float64Array(16); // per channel: biquad1 x1,x2,y1,y2, biquad2 x1,x2,y1,y2
  const kw = (v, o) => {
    let y = s1[0] * v + s1[1] * st[o] + s1[2] * st[o + 1] - s1[3] * st[o + 2] - s1[4] * st[o + 3]; st[o + 1] = st[o]; st[o] = v; st[o + 3] = st[o + 2]; st[o + 2] = y;
    const z = s2[0] * y + s2[1] * st[o + 4] + s2[2] * st[o + 5] - s2[3] * st[o + 6] - s2[4] * st[o + 7]; st[o + 5] = st[o + 4]; st[o + 4] = y; st[o + 7] = st[o + 6]; st[o + 6] = z; return z;
  };
  let csq = 0;
  const mark = (q) => { if (q % hop === 0 && q / hop < nz) A[q / hop] = csq; if (q >= blk && (q - blk) % hop === 0 && (q - blk) / hop < nz) B[(q - blk) / hop] = csq; };
  mark(0);
  for (let i = 0; i < n; i++) { const zl = kw(L[i], 0), zr = kw(R[i], 8); csq = csq + zl * zl + zr * zr; mark(i + 1); }
  const z = []; for (let j = 0; j < nz; j++) z.push((B[j] - A[j]) / blk);
  const lk = (v) => -0.691 + 10 * dlog10(v);
  const abs = z.filter((v) => lk(v) > -70); if (!abs.length) return -Infinity;
  const rel = lk(abs.reduce((a, b) => a + b, 0) / abs.length) - 10; const g = abs.filter((v) => lk(v) > rel);
  return lk(g.reduce((a, b) => a + b, 0) / g.length);
}
// True peak: 4x oversampling, 48-tap Hann-windowed sinc polyphase interpolator (12 taps/phase); deterministic, close to BS.1770 Annex 2.
// Optional `scale`: measure f32(x*scale) without materialising the scaled signal (master rule).
let TP_H = null;
export function truePeak(L, R, scale = null) {
  if (!TP_H) { TP_H = []; for (let ph = 0; ph < 4; ph++) { const h = new Float64Array(12); for (let j = 0; j < 12; j++) { const t = (4 * j + ph) - 23.5 + 0.5, x = t / 4, w = 0.5 - 0.5 * dcos(2 * PI * (4 * j + ph + 0.5) / 48); h[j] = (x === 0 ? 1 : dsin(PI * x) / (PI * x)) * w; } TP_H.push(h); } }
  let pk = 0; const buf = new Float32Array(CH + 11);
  for (const X of [L, R]) {
    const n = X.length; let prevEnd = 0;
    for (let s = 0; s < n; s += CH) { // buf = [11 history frames | block]
      const e = Math.min(n, s + CH), H = s === 0 ? 0 : 11;
      if (H) buf.copyWithin(0, prevEnd - 11, prevEnd);
      if (scale == null) buf.set(X.subarray(s, e), H); else { for (let i = s; i < e; i++) buf[H + i - s] = f(X[i] * scale); }
      for (let i = Math.max(11, s); i < e; i++) { const p = i - s + H; pk = Math.max(pk, Math.abs(buf[p - 6])); for (let ph = 0; ph < 4; ph++) { const h = TP_H[ph]; let a = 0; for (let j = 0; j < 12; j++) a += h[j] * buf[p - j]; if (a > pk) pk = a; else if (-a > pk) pk = -a; } }
      prevEnd = H + e - s;
    }
  }
  return pk;
}
export const toDb = (v) => (v > 0 ? 20 * dlog10(v) : -Infinity);

// ---------------------------------------------------------------- 2+5. incremental choir mixer
// const mx = new ChoirMixer({ curves });            // curves = input/cc11-curves.json .curves
// mx.addStem('S', 0, float32Mono48k)  (or mx.addStem('S1', x)) for each of the 12 singers, any order; the stem is
//   folded (onset shift -> CC11 envelope -> constant-power pan) into its part bus immediately, so the caller can drop it.
//   Within a part, summing order must match v3 (S1,S2,S3): an early-arriving later singer is held until its predecessor arrives.
// mx.setOrchestra({ L, R } | null)                  // stereo float32 48 kHz aligned at sample 0
// mx.mix({ params, stages, measure })               // fast; re-run on any toggle (parts, gains, reverb, master, orchestra)
// Bus parameters (rate, singers, dynamics, basePressure) are fixed per mixer; changing them needs the stems again
// (new mixer, or { keepStems: true } at construction to rebuild automatically at the cost of holding all stems).
const busKey = (P) => JSON.stringify([P.rate, P.singers, P.dynamics, PART_ORDER.map((p) => P.parts[p].basePressure)]);
// Subset rendering (site copy): `singers` (array of ids, default all) selects which singers this mixer expects. Only
// selected singers are folded / waited for, mix() needs only them, and nVox counts only the stems actually added, so an
// orchestra-only or one-singer mix equals the full-v3 path with the other parts silent. setPartSingers(p, ids) changes
// one part's selection (that part is reset and must be re-added in order).
export class ChoirMixer {
  constructor({ curves, params = {}, keepStems = false, singers = null } = {}) {
    this.curves = curves; this.keepStems = keepStems; this.stems = {}; this.orchestra = null;
    this.only = singers ? new Set(singers) : null;
    this._setBus(mergeParams(params));
  }
  _sel(s) { return !this.only || this.only.has(s.id); }
  _setBus(P) {
    this.P = P; this.busKey = busKey(P); this.ccMax = curvesMax(this.curves); this.lengths = {};
    this.parts = Object.fromEntries(PART_ORDER.map((p) => [p, { part: p, singers: P.singers.filter((s) => s.part === p && this._sel(s)), next: 0, pending: new Map(), L: [], R: [], frames: 0, env: null, envStream: null }]));
  }
  setPartSingers(p, ids) {
    if (!this.only) this.only = new Set(this.P.singers.map((s) => s.id));
    for (const s of this.P.singers) if (s.part === p) this.only.delete(s.id);
    for (const id of ids) this.only.add(id);
    this.resetPart(p); this.parts[p].singers = this.P.singers.filter((s) => s.part === p && this._sel(s));
    return this;
  }
  selectedSingers() { return this.P.singers.filter((s) => this._sel(s)).map((s) => s.id); }
  _baseParams() {
    const B = defaultParams(), P = this.P; B.rate = P.rate; B.singers = P.singers; B.dynamics = P.dynamics;
    for (const p of PART_ORDER) B.parts[p] = { ...B.parts[p], basePressure: P.parts[p].basePressure };
    return B;
  }
  addStem(a, b, c) {
    let s, x;
    if (typeof b === 'number') { s = this.parts[a]?.singers[b]; x = c; } else { s = this.P.singers.find((q) => q.id === a); x = b; }
    if (!s) throw new Error('unknown singer ' + a + (typeof b === 'number' ? ' #' + b : ''));
    if (!this._sel(s)) throw new Error('singer not selected in this mixer: ' + s.id + ' (setPartSingers first)');
    const pt = this.parts[s.part], k = pt.singers.indexOf(s);
    if (k < pt.next || pt.pending.has(k)) throw new Error('stem already added: ' + s.id + ' (resetPart to replace)');
    this.lengths[s.id] = x.length; if (this.keepStems) this.stems[s.id] = x;
    pt.pending.set(k, x);
    while (pt.pending.has(pt.next)) { const y = pt.pending.get(pt.next); pt.pending.delete(pt.next); this._fold(pt, pt.singers[pt.next], y); pt.next++; }
    if (pt.next === pt.singers.length) { pt.env = null; pt.envStream = null; } // part complete: drop its envelope
    return this;
  }
  resetPart(p) { const pt = this.parts[p]; for (const s of pt.singers) delete this.lengths[s.id]; Object.assign(pt, { next: 0, pending: new Map(), L: [], R: [], frames: 0, env: null, envStream: null }); }
  setOrchestra(o) { this.orchestra = o || null; return this; }
  missing() { return this.P.singers.filter((s) => this._sel(s) && !(s.id in this.lengths)).map((s) => s.id); }
  get ready() { return PART_ORDER.every((p) => this.parts[p].next === this.parts[p].singers.length); }
  busBytes() { let b = 0; for (const p of PART_ORDER) b += (this.parts[p].L.length + this.parts[p].R.length) * CH * 4; return b; }
  _envChunk(pt, k) {
    if (!pt.envStream) { const P = this.P; pt.env = []; pt.envStream = new EnvelopeStream(this.curves[PART_CC11_KEY[pt.part]], Infinity, { rate: P.rate, basePressure: P.parts[pt.part].basePressure, ccMax: this.ccMax, ...P.dynamics }); }
    while (pt.env.length <= k) pt.env.push(pt.envStream.fill(new Float32Array(CH), 0, CH));
    return pt.env[k];
  }
  _fold(pt, s, x) { // shift -> gain -> constant-power pan, summed into the part bus (chunked, grown on demand)
    const rate = this.P.rate, sh = roundHalfEven(s.onsetMs * rate / 1000);
    const th = (s.pan + 1) * PI / 4, cl = f(dcos(th)), cr = f(dsin(th));
    const src0 = Math.max(0, -sh), dst0 = Math.max(0, sh), end = dst0 + Math.max(0, x.length - src0), dyn = this.P.dynamics.enabled;
    for (let o0 = dst0; o0 < end;) {
      const k = o0 >> CHB, base = k * CH, o1 = Math.min(end, base + CH);
      while (pt.L.length <= k) { pt.L.push(new Float32Array(CH)); pt.R.push(new Float32Array(CH)); }
      const Lb = pt.L[k], Rb = pt.R[k], e = dyn ? this._envChunk(pt, k) : null, d = src0 - dst0;
      if (e) for (let o = o0; o < o1; o++) { const q = o - base, y = f(x[o + d] * e[q]); Lb[q] = f(Lb[q] + f(y * cl)); Rb[q] = f(Rb[q] + f(y * cr)); }
      else for (let o = o0; o < o1; o++) { const q = o - base, y = x[o + d]; Lb[q] = f(Lb[q] + f(y * cl)); Rb[q] = f(Rb[q] + f(y * cr)); }
      o0 = o1;
    }
    pt.frames = Math.max(pt.frames, end);
  }
  // stages: true | { choirDry, wetRaw, premaster } -> full-length copies (debug / export). measure: LUFS + true peak of the result.
  // onPremaster(L, R, N): called synchronously with the premaster arrays just before the master gain is applied in
  // place (lets the caller hash the premaster without a 70 MB stage copy).
  mix({ params: over = {}, stages = false, measure = false, onPremaster = null } = {}) {
    let P = mergeParams(over, this._baseParams());
    if (busKey(P) !== this.busKey) {
      if (!this.keepStems) throw new Error('bus parameters (rate/singers/dynamics/basePressure) changed: create a new ChoirMixer and add the stems again');
      const st = this.stems; this._setBus(P); for (const s of P.singers) if (st[s.id] && this._sel(s)) this.addStem(s.id, st[s.id]);
    }
    const miss = this.missing(); if (miss.length) throw new Error('missing stem ' + miss.join(', '));
    const st = stages === true ? { choirDry: true, wetRaw: true, premaster: true } : stages || {};
    const rate = P.rate, T = {}, now = () => (globalThis.performance ? performance.now() : Date.now()), orch = this.orchestra;
    let t = now();
    // a part with no selected singers contributes exact zeros (L + f(0*k) == L), so skipping it is bit-identical
    const enabled = PART_ORDER.filter((p) => P.parts[p].enabled && this.parts[p].singers.length);
    let nVox = 0; for (const s of P.singers) if (s.id in this.lengths) nVox = Math.max(nVox, this.lengths[s.id] + Math.max(0, roundHalfEven(s.onsetMs * rate / 1000)));
    const nIn = Math.max(P.minInputFrames, nVox, orch ? orch.L.length : 0), N = nIn + roundHalfEven(P.tailS * rate);
    const L = new Float32Array(N), R = new Float32Array(N);
    const choirDry = st.choirDry ? { L: new Float32Array(N), R: new Float32Array(N) } : null;
    const ks = enabled.map((p) => f(dpow10(P.parts[p].gainDb / 20))), og = f(P.orchestraGain), nO = orch ? orch.L.length : 0;
    // pass 1: dry bus = sum of enabled part buses (+ orchestra), and its peak for the reverb send
    let pkDry = 0;
    for (let s = 0; s < N; s += CH) {
      const e = Math.min(N, s + CH), k = s >> CHB;
      for (let pi = 0; pi < enabled.length; pi++) {
        const pt = this.parts[enabled[pi]], bl = pt.L[k], br = pt.R[k], kk = ks[pi];
        if (bl) for (let i = s; i < e; i++) { L[i] = f(L[i] + f(bl[i - s] * kk)); R[i] = f(R[i] + f(br[i - s] * kk)); }
        else for (let i = s; i < e; i++) { L[i] = f(L[i] + f(0 * kk)); R[i] = f(R[i] + f(0 * kk)); }
      }
      if (choirDry) { choirDry.L.set(L.subarray(s, e), s); choirDry.R.set(R.subarray(s, e), s); }
      if (orch) { const oe = Math.min(e, nO); for (let i = s; i < oe; i++) { L[i] = f(L[i] + f(orch.L[i] * og)); R[i] = f(R[i] + f(orch.R[i] * og)); } }
      for (let i = s; i < e; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > pkDry) pkDry = a; if (b > pkDry) pkDry = b; }
    }
    T.sumMs = now() - t; t = now();
    // pass 2: reverb (streamed) + return, tail fade, premaster peak
    const rv = P.reverb, wetRaw = rv.enabled && st.wetRaw ? { L: new Float32Array(N), R: new Float32Array(N) } : null;
    const premaster = st.premaster ? { L: new Float32Array(N), R: new Float32Array(N) } : null;
    const S = rv.enabled ? new SoxReverbStream(pkDry, rv, rate) : null, rg = f(rv.returnGain), nt = N - nIn;
    let pk = 0;
    for (let s = 0; s < N; s += CH) {
      const e = Math.min(N, s + CH), m = e - s;
      if (S) {
        const [wl, wr] = S.process(L.subarray(s, e), R.subarray(s, e), m);
        if (wetRaw) { wetRaw.L.set(wl.subarray(0, m), s); wetRaw.R.set(wr.subarray(0, m), s); }
        for (let i = s; i < e; i++) { L[i] = f(L[i] + f(wl[i - s] * rg)); R[i] = f(R[i] + f(wr[i - s] * rg)); }
      }
      for (let i = Math.max(s, nIn); i < e; i++) { const w = f(0.5 * (1 + dcos(PI * (i - nIn) / (nt - 1)))); L[i] = f(L[i] * w); R[i] = f(R[i] * w); }
      if (premaster) { premaster.L.set(L.subarray(s, e), s); premaster.R.set(R.subarray(s, e), s); }
      for (let i = s; i < e; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > pk) pk = a; if (b > pk) pk = b; }
    }
    T.reverbFadeMs = now() - t; t = now();
    if (onPremaster) onPremaster(L, R, N);
    // pass 3: master (fixed, or v2 rule: sample peak to peakDbfs, then true-peak check on f32(x*f32(master)))
    let master = P.master.gain, tpBefore = null, tpAdjDb = 0;
    if (master == null) {
      master = dpow10(P.master.peakDbfs / 20) / pk;
      tpBefore = toDb(truePeak(L, R, f(master)));
      if (tpBefore > P.master.truePeakMaxDbtp) { tpAdjDb = P.master.truePeakMaxDbtp - P.master.truePeakBackoffDb - tpBefore; master *= dpow10(tpAdjDb / 20); }
    }
    const mf = f(master); for (let i = 0; i < N; i++) { L[i] = f(L[i] * mf); R[i] = f(R[i] * mf); }
    T.masterMs = now() - t;
    const res = { L, R, rate, length: N, inputFrames: nIn, master, truePeakBeforeDbtp: tpBefore, truePeakAdjustDb: tpAdjDb, enabled, timingsMs: T, choirDry, premaster, wetRaw, sendScale: S?.k };
    if (measure) { t = now(); res.integratedLufs = integratedLufs(L, R, rate); res.truePeakDbtp = toDb(truePeak(L, R)); T.measureMs = now() - t; }
    return res;
  }
}

// Compatibility wrapper (old one-shot API). stems: { [singerId]: Float32Array }; `cache` keeps the mixer (part buses)
// across calls so toggles don't refold the stems. Prefer ChoirMixer directly so stems can be dropped after addStem.
export function mixV3({ stems, curves, orchestra = null, params: over = {}, cache = {}, stages = false, measure = false }) {
  const key = busKey(mergeParams(over));
  if (!cache.mixer || cache.key !== key || cache.curves !== curves) {
    cache.key = key; cache.curves = curves; cache.mixer = new ChoirMixer({ curves, params: over });
    for (const s of cache.mixer.P.singers) { if (!stems[s.id]) throw new Error('missing stem ' + s.id); cache.mixer.addStem(s.id, stems[s.id]); }
  }
  return cache.mixer.setOrchestra(orchestra).mix({ params: over, stages, measure });
}

// Float32 stereo WAV (IEEE float, format 3) for exact downloads; 16/24-bit PCM is done by the caller/encoder.
export function encodeWavF32({ L, R, rate }) {
  const n = L.length, buf = new ArrayBuffer(44 + n * 8), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 8, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 2, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 8, true); v.setUint16(32, 8, true); v.setUint16(34, 32, true); str(36, 'data'); v.setUint32(40, n * 8, true);
  for (let i = 0, o = 44; i < n; i++, o += 8) { v.setFloat32(o, L[i], true); v.setFloat32(o + 4, R[i], true); }
  return new Uint8Array(buf);
}
