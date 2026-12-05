// Streaming mix (runs inside mix-worker.js; Node tests drive it directly).
//
// v2: no part buses and no whole-song input arrays. The mix reads the saved stems block by block (65,536 frames)
// straight from the stem store, folds each singer (onset shift -> CC11 envelope -> constant-power pan) into a
// one-block part bus, sums the parts and the orchestra into the dry bus, then runs reverb / fade / true-peak master
// exactly like mix-v3 ChoirMixer.mix (same float32 operations in the same order -> bit-identical premaster).
// Peak memory = the output L/R (2 x 4 B x N, needed by the master pass) + a few blocks.
//
// const s = new MixSession({ curves, stores: [idbStore, memStore] });
// const r = await s.mix({ params, singers: [{ id, key }], orchestra: [{ key, gain = 1, side = null }], nFrames, onProgress });
//   singers  : every singer to include (any order; summed in params.singers order within a part, as v3 does)
//   orchestra: stereo stems in summing order; gain (linear) and side ('L' | 'R': mono fold to one side) are only for
//              practice mixes; gain 1 / side null keeps the exact v3 float64 sum.
//   onProgress({ step: 'read+sum' | 'reverb' | 'hash' | 'master' , fraction }) roughly every 64 Ki frames.
// r = { rate, length, durationSec, master, sha256Premaster, truePeakBeforeDbtp, truePeakAdjustDb, enabled, timingsMs }
// s.last = { L, R, rate } (mastered float32) until s.release(); the encoders in export.js read it.
import { PART_ORDER, PART_CC11_KEY, mergeParams, defaultParams, EnvelopeStream, SoxReverbStream, dpow10, dcos, dsin, toDb, integratedLufs, BLOCK } from './mix-v3.js';
import { Sha256 } from './sha256.js';
import { BLOCK_FRAMES } from './store.js';

const f = Math.fround, PI = 3.141592653589793, CH = BLOCK, CHB = 16;
const roundHalfEven = (x) => { const r = Math.round(x); return (r - x === 0.5 && (r % 2) !== 0) ? r - 1 : r; };
if (BLOCK_FRAMES !== CH) throw new Error('store block size must equal the mixer block size');
const now = () => (globalThis.performance ? performance.now() : Date.now());
const curvesMax = (curves) => { let mx = -Infinity; for (const c of Object.values(curves)) for (const q of c) mx = Math.max(mx, q[1]); return mx; };
let TP_H = null;
function tpTable() {
  if (!TP_H) { TP_H = []; for (let ph = 0; ph < 4; ph++) { const h = new Float64Array(12); for (let j = 0; j < 12; j++) { const t = (4 * j + ph) - 23.5 + 0.5, x = t / 4, w = 0.5 - 0.5 * dcos(2 * PI * (4 * j + ph + 0.5) / 48); h[j] = (x === 0 ? 1 : dsin(PI * x) / (PI * x)) * w; } TP_H.push(h); } }
  return TP_H;
}
// mix-v3 truePeak, same arithmetic, with a progress callback and a yield point per block.
async function truePeakP(L, R, scale, onFrac) {
  const H4 = tpTable(); let pk = 0, done = 0; const buf = new Float32Array(CH + 11), tot = 2 * L.length;
  for (const X of [L, R]) {
    const n = X.length; let prevEnd = 0;
    for (let s = 0; s < n; s += CH) {
      const e = Math.min(n, s + CH), H = s === 0 ? 0 : 11;
      if (H) buf.copyWithin(0, prevEnd - 11, prevEnd);
      if (scale == null) buf.set(X.subarray(s, e), H); else { for (let i = s; i < e; i++) buf[H + i - s] = f(X[i] * scale); }
      for (let i = Math.max(11, s); i < e; i++) { const p = i - s + H; pk = Math.max(pk, Math.abs(buf[p - 6])); for (let ph = 0; ph < 4; ph++) { const h = H4[ph]; let a = 0; for (let j = 0; j < 12; j++) a += h[j] * buf[p - j]; if (a > pk) pk = a; else if (-a > pk) pk = -a; } }
      prevEnd = H + e - s; done += e - s; if (onFrac) await onFrac(done / tot);
    }
  }
  return pk;
}

export class MixSession {
  constructor({ curves, stores = [], store = null }) { this.curves = curves; this.ccMax = curvesMax(curves); this.stores = store ? [store, ...stores] : stores; this.last = null; this.cancelled = false; }
  _store(key) { for (const s of this.stores) if (s.headers.has(key)) return s; return null; }
  release() { this.last = null; }
  // cooperative yield (mix-worker sets yieldFn: a macrotask turn every ~25 ms so a cancel message is seen; throws AbortError)
  _y() { return this.yieldFn ? this.yieldFn() : null; }
  // A reader over one saved stem: block j of the stored stem, cached while it is still needed.
  _reader(key) {
    const st = this._store(key); if (!st) { const e = new Error('stem not cached: ' + key); e.code = 'NOT_CACHED'; e.key = key; throw e; }
    const h = st.info(key), cache = new Map();
    return { h, frames: h.frames, block(j) { if (j >= h.blocks || j < 0) return null; if (!cache.has(j)) { cache.set(j, st.readBlock([key], j).then((a) => a[0])); for (const q of cache.keys()) if (q < j - 1) cache.delete(q); } return cache.get(j); } };
  }
  async mix({ params, singers = [], orchestra = [], nFrames = 0, measure = false, onProgress = null }) {
    this.last = null; this.cancelled = false;
    const P = mergeParams(mergeParams({}, params), defaultParams()), rate = P.rate, T = {}, prog = onProgress || (() => {});
    const inc = new Map(singers.map((s) => [s.id, s.key]));
    for (const id of inc.keys()) if (!P.singers.some((s) => s.id === id)) throw new Error('unknown singer ' + id);
    const groups = Object.fromEntries(PART_ORDER.map((p) => [p, P.singers.filter((s) => s.part === p && inc.has(s.id))]));
    const rd = {}; for (const id of inc.keys()) rd[id] = this._reader(inc.get(id));
    const orc = orchestra.map((o) => ({ ...o, r: this._reader(o.key) }));
    for (const o of orc) if (o.r.h.channels !== 2 || (nFrames && o.r.frames !== nFrames)) throw new Error('orchestra stem shape mismatch: ' + o.key);
    const enabled = PART_ORDER.filter((p) => P.parts[p].enabled && groups[p].length);
    let nVox = 0; for (const s of P.singers) if (inc.has(s.id)) nVox = Math.max(nVox, rd[s.id].frames + Math.max(0, roundHalfEven(s.onsetMs * rate / 1000)));
    const nO = orc.length ? (nFrames || orc[0].r.frames) : 0;
    const nIn = Math.max(P.minInputFrames, nVox, nO), N = nIn + roundHalfEven(P.tailS * rate), nb = Math.ceil(N / CH);
    // per-singer fold plan (mix-v3 ChoirMixer._fold)
    const plan = Object.fromEntries(enabled.map((p) => [p, groups[p].map((s) => {
      const sh = roundHalfEven(s.onsetMs * rate / 1000), th = (s.pan + 1) * PI / 4, len = rd[s.id].frames;
      const src0 = Math.max(0, -sh), dst0 = Math.max(0, sh);
      return { s, r: rd[s.id], sh, cl: f(dcos(th)), cr: f(dsin(th)), dst0, end: dst0 + Math.max(0, len - src0) };
    })]));
    const dyn = P.dynamics.enabled;
    const env = Object.fromEntries(enabled.map((p) => [p, dyn ? { es: new EnvelopeStream(this.curves[PART_CC11_KEY[p]], Infinity, { rate, basePressure: P.parts[p].basePressure, ccMax: this.ccMax, ...P.dynamics }), buf: new Float32Array(CH), last: Math.max(-1, ...plan[p].map((q) => (q.end > q.dst0 ? (q.end - 1) >> CHB : -1))) } : null]));
    const ks = enabled.map((p) => f(dpow10(P.parts[p].gainDb / 20))), og = f(P.orchestraGain);
    const need = (k) => { // promises for everything block k reads (also used as prefetch)
      const out = [];
      for (const p of enabled) for (const q of plan[p]) { const o0 = Math.max(q.dst0, k * CH), o1 = Math.min(q.end, k * CH + CH); if (o0 < o1) { out.push(q.r.block((o0 - q.sh) >> CHB)); out.push(q.r.block((o1 - 1 - q.sh) >> CHB)); } }
      for (const o of orc) out.push(o.r.block(k));
      return out;
    };
    const L = new Float32Array(N), R = new Float32Array(N), pl = new Float32Array(CH), pr = new Float32Array(CH), acc = orc.length ? new Float64Array(2 * CH) : null;
    let pkDry = 0, t = now();
    // pass 1: dry bus
    for (let k = 0, s = 0; s < N; k++, s += CH) {
      if (this.cancelled) throw abortErr(); await this._y();
      const e = Math.min(N, s + CH); await Promise.all(need(k)); for (const q of need(k + 1)) if (q) q.catch(() => {});
      for (let pi = 0; pi < enabled.length; pi++) {
        const p = enabled[pi], ev = env[p]; let eb = null;
        if (ev && k <= ev.last) eb = ev.es.fill(ev.buf, 0, CH);
        pl.fill(0); pr.fill(0);
        for (const q of plan[p]) {
          const o0 = Math.max(q.dst0, s), o1 = Math.min(q.end, s + CH); if (o0 >= o1) continue;
          const ja = (o0 - q.sh) >> CHB, jb = (o1 - 1 - q.sh) >> CHB, xa = await q.r.block(ja), xb = jb !== ja ? await q.r.block(jb) : null;
          const cut = Math.min(o1, (ja + 1) * CH + q.sh), { cl, cr } = q;
          for (const [a, b, x, j] of [[o0, cut, xa, ja], [cut, o1, xb, jb]]) {
            if (a >= b) continue; const d = -q.sh - j * CH;
            if (eb) for (let o = a; o < b; o++) { const i = o - s, y = f(x[o + d] * eb[i]); pl[i] = f(pl[i] + f(y * cl)); pr[i] = f(pr[i] + f(y * cr)); }
            else for (let o = a; o < b; o++) { const i = o - s, y = x[o + d]; pl[i] = f(pl[i] + f(y * cl)); pr[i] = f(pr[i] + f(y * cr)); }
          }
        }
        const kk = ks[pi]; for (let i = s; i < e; i++) { L[i] = f(L[i] + f(pl[i - s] * kk)); R[i] = f(R[i] + f(pr[i - s] * kk)); }
      }
      if (orc.length && s < nO) { // float64 sum in stem order (core.sumOrchestra), then f32, then * orchestraGain
        acc.fill(0);
        for (const o of orc) {
          const x = await o.r.block(k), g = o.gain ?? 1, m = Math.min(x.length, 2 * CH);
          if (!o.side) { if (g === 1) for (let j = 0; j < m; j++) acc[j] += x[j]; else for (let j = 0; j < m; j++) acc[j] += x[j] * g; }
          else { const c = o.side === 'R' ? 1 : 0; for (let j = 0; j < m; j += 2) acc[j + c] += (x[j] + x[j + 1]) * g; }
        }
        const oe = Math.min(e, nO); for (let i = s; i < oe; i++) { const j = 2 * (i - s); L[i] = f(L[i] + f(f(acc[j]) * og)); R[i] = f(R[i] + f(f(acc[j + 1]) * og)); }
      }
      for (let i = s; i < e; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > pkDry) pkDry = a; if (b > pkDry) pkDry = b; }
      prog({ step: 'read+sum', fraction: (k + 1) / nb });
    }
    for (const id in rd) delete rd[id]; orc.length = 0;
    T.sumMs = now() - t; t = now();
    // pass 2: reverb + return, tail fade, premaster peak
    const rv = P.reverb, S = rv.enabled ? new SoxReverbStream(pkDry, rv, rate) : null, rg = f(rv.returnGain), nt = N - nIn;
    let pk = 0;
    for (let k = 0, s = 0; s < N; k++, s += CH) {
      if (this.cancelled) throw abortErr();
      const e = Math.min(N, s + CH), m = e - s;
      if (S) { const [wl, wr] = S.process(L.subarray(s, e), R.subarray(s, e), m); for (let i = s; i < e; i++) { L[i] = f(L[i] + f(wl[i - s] * rg)); R[i] = f(R[i] + f(wr[i - s] * rg)); } }
      for (let i = Math.max(s, nIn); i < e; i++) { const w = f(0.5 * (1 + dcos(PI * (i - nIn) / (nt - 1)))); L[i] = f(L[i] * w); R[i] = f(R[i] * w); }
      for (let i = s; i < e; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > pk) pk = a; if (b > pk) pk = b; }
      if ((k & 3) === 3 || e === N) { prog({ step: 'reverb', fraction: e / N }); await this._y(); }
    }
    T.reverbFadeMs = now() - t; t = now();
    // premaster sha256 (L bytes then R bytes), streamed
    const h = new Sha256(), HB = 1 << 20;
    for (const [ci, X] of [[0, L], [1, R]]) { const u = new Uint8Array(X.buffer, X.byteOffset, X.byteLength); for (let o = 0; o < u.length; o += HB) { h.update(u.subarray(o, Math.min(u.length, o + HB))); await this._y(); prog({ step: 'hash', fraction: (ci + Math.min(1, (o + HB) / u.length)) / 2 }); } }
    const sha256Premaster = h.hex(); T.hashMs = now() - t; t = now();
    // pass 3: master
    let master = P.master.gain, tpBefore = null, tpAdjDb = 0;
    if (master == null) {
      master = dpow10(P.master.peakDbfs / 20) / pk;
      tpBefore = toDb(await truePeakP(L, R, f(master), async (x) => { if (this.cancelled) throw abortErr(); await this._y(); prog({ step: 'master', fraction: x }); }));
      if (tpBefore > P.master.truePeakMaxDbtp) { tpAdjDb = P.master.truePeakMaxDbtp - P.master.truePeakBackoffDb - tpBefore; master *= dpow10(tpAdjDb / 20); }
    }
    const mf = f(master); for (let i = 0; i < N; i++) { L[i] = f(L[i] * mf); R[i] = f(R[i] * mf); }
    prog({ step: 'master', fraction: 1 });
    T.masterMs = now() - t;
    const res = { rate, length: N, inputFrames: nIn, durationSec: N / rate, master, sha256Premaster, truePeakBeforeDbtp: tpBefore, truePeakAdjustDb: tpAdjDb, enabled, timingsMs: T, sendScale: S?.k };
    if (measure) { res.integratedLufs = integratedLufs(L, R, rate); res.truePeakDbtp = toDb(await truePeakP(L, R, null)); }
    this.last = { L, R, rate };
    return res;
  }
}
function abortErr() { const e = new Error('render cancelled'); e.name = 'AbortError'; return e; }
