// Pure render-library logic shared by renderer.js (browser) and tools/tests/js/render.mjs (Node, no Workers):
// work params from choir.json, the control list, voice (Chimera) overrides, cache keys, orchestra summing, WAV encoding
// and time estimates. No DOM, no Workers, no IndexedDB here.
import { DEFAULTS, PART_ORDER, PART_CC11_KEY, defaultParams, mergeParams, ChoirMixer, encodeWavF32 } from './mix-v3.js';
import { Sha256, sha256Hex } from './sha256.js';

export { PART_ORDER, ChoirMixer, encodeWavF32, Sha256, sha256Hex, mergeParams, defaultParams };

// ---- Chimera per-singer controls that may be changed at render time -------------------------------------------------
// Applied as offsets to each singer's own global value (keeps the per-singer variety of choir.json), clamped to the
// CONTROLS.md safe range. 0 everywhere = the shipped input JSON byte-for-byte (same cache key as the reference stem).
export const VOICE_CONTROLS = [
  { field: 'tension', label: 'Tension', min: -0.3, max: 0.3, step: 0.01, unit: '', safe: [0, 1.5], desc: 'Added to every singer\'s vocal-fold tension (choir range 0.3-0.8). Higher = brighter, less harmonic. Re-renders all selected singers.' },
  { field: 'breathiness', label: 'Breathiness', min: -0.2, max: 0.3, step: 0.01, unit: '', safe: [0, 1.0], desc: 'Added to every singer\'s breathiness (choir range 0.1-0.6). Higher = airier and a little quieter. Re-renders.' },
  { field: 'brightness', label: 'Brightness', min: -0.15, max: 0.45, step: 0.01, unit: '', safe: [0, 2], desc: 'Added to every singer\'s brightness (choir range 0-0.6; per-note brightness on high notes still wins). Re-renders.' },
  { field: 'vibrato', label: 'Vibrato depth', min: -20, max: 25, step: 1, unit: 'cents', safe: [0, 200], desc: 'Added to every singer\'s vibrato depth (choir range 15-60 c). Re-renders.' },
  { field: 'vibrato_rate', label: 'Vibrato rate', min: -1, max: 1, step: 0.05, unit: 'Hz', safe: [3, 9], desc: 'Added to every singer\'s vibrato rate (choir range 4.5-6.5 Hz). Re-renders.' },
  { field: 'drift', label: 'Pitch drift', min: -8, max: 15, step: 1, unit: '', safe: [0, 50], desc: 'Added to every singer\'s slow pitch wander (choir range 0-15). Re-renders.' },
];
export const NOT_EXPOSED = {
  pressure: 'Driven per time by the automation track (CC11 pressure map) and assumed by the mixer\'s pressure compensation (basePressure); a global change would be overridden or would break the v2 loudness contour.',
  seed: 'Per-singer random seed; kept fixed so renders are reproducible and match the reference stems.',
  body: 'Voice identity (female/male blend) per singer; changing it moves the voice out of its part\'s tested range.',
  anatomy: 'Vocal-tract scale / open phase per singer; tied to the part range, easy to push into artefacts.',
  'bpm, t0, lang, notes, syllables, automation': 'Score data, not sound controls.',
  'vibrato_delay, roughness, ...': 'Valid Chimera globals but absent from the shipped inputs (engine defaults apply); adding them changes the reference sound.',
};
export const zeroVoice = () => Object.fromEntries(VOICE_CONTROLS.map((c) => [c.field, 0]));
const r6 = (x) => Math.round(x * 1e6) / 1e6;
// Concrete override values for one singer: { field: newValue } for every non-zero offset.
export function singerOverrides(singer, voice = {}) {
  const o = {};
  for (const c of VOICE_CONTROLS) {
    const d = +voice[c.field] || 0; if (!d || typeof singer[c.field] !== 'number') continue;
    o[c.field] = r6(Math.min(c.safe[1], Math.max(c.safe[0], singer[c.field] + d)));
  }
  return o;
}
// Only the non-zero offsets, in a canonical order (cache-key material).
export function voiceKeyPart(voice = {}) { return VOICE_CONTROLS.filter((c) => +voice[c.field]).map((c) => [c.field, +voice[c.field]]); }
export function applyOverrides(text, singer, voice) {
  const o = singerOverrides(singer, voice); if (!Object.keys(o).length) return text;
  return JSON.stringify({ ...singer, ...o });
}

// ---- cache keys -------------------------------------------------------------------------------------------------------
export const stemKey = (inputSha, voice, engineSha) => 'c-' + sha256Hex(inputSha, JSON.stringify(voiceKeyPart(voice))) + '-' + engineSha;
export const orchKey = ({ eventsSha, partId, eventsName, synth, instruments, rate }, engineSha) =>
  'o-' + sha256Hex(JSON.stringify([eventsSha, partId, eventsName, synth, instruments, rate])) + '-' + engineSha;

// ---- work parameters (v3 mixer settings) from the work's choir.json -----------------------------------------------------
// Understands the v3 choir.json (parts.<vcanto|valto|vtenore|vbasso>.{base.pressure, singers[{id,pan,onset_offset_ms}]},
// dynamics.{cc11_reference, pressure_min, pressure_max, level_per_pressure_unit_db}) and an optional choir.json "mix"
// object of mixer params; render.json mix.overrides win last. minInputFrames = orchestra n_frames when known.
export function paramsFromWork({ choir = null, events = null, render = null } = {}) {
  let P = defaultParams();
  for (const p of Object.values(P.parts)) p.gainDb = 0;
  if (choir?.parts) {
    const inv = Object.fromEntries(Object.entries(PART_CC11_KEY).map(([p, k]) => [k, p]));
    const singers = [];
    for (const p of PART_ORDER) {
      const cp = choir.parts[PART_CC11_KEY[p]] || choir.parts[p]; if (!cp) continue;
      if (typeof cp.base?.pressure === 'number') P.parts[p].basePressure = cp.base.pressure;
      for (const s of cp.singers || []) singers.push({ id: s.id, part: p, pan: +s.pan || 0, onsetMs: +(s.onset_offset_ms ?? s.onsetMs ?? 0) });
    }
    void inv;
    if (singers.length) P.singers = singers;
    const d = choir.dynamics || {};
    if (typeof d.cc11_reference === 'number') P.dynamics.cc11Reference = d.cc11_reference;
    if (typeof d.pressure_min === 'number') P.dynamics.pressureMin = d.pressure_min;
    if (typeof d.pressure_max === 'number') P.dynamics.pressureMax = d.pressure_max;
    if (typeof d.level_per_pressure_unit_db === 'number') P.dynamics.levelPerPressureUnitDb = d.level_per_pressure_unit_db;
    if (choir.mix && typeof choir.mix === 'object') P = mergeParams(choir.mix, P);
  }
  if (render && !render.choir && !choir) P.singers = []; // orchestra-only work (e.g. an overture): no choir bus
  if (events?.n_frames) P.minInputFrames = events.n_frames;
  if (render?.sample_rate) P.rate = render.sample_rate;
  if (render?.mix?.overrides) P = mergeParams(render.mix.overrides, P);
  for (const p of render?.choir?.parts || []) P.parts[p.id] ||= { enabled: true, gainDb: 0, basePressure: 7 };
  return P;
}

// ---- controls ------------------------------------------------------------------------------------------------------
const GROUPS = { rate: 'Output', minInputFrames: 'Output', tailS: 'Output', parts: 'Choir parts', singers: 'Singers', dynamics: 'Dynamics', reverb: 'Reverb', orchestraGain: 'Orchestra', master: 'Master', voice: 'Voice (Chimera, re-renders)' };
const RANGES = { // [min, max, step] for DEFAULTS leaves without their own
  rate: [48000, 48000, 1], minInputFrames: [0, 48000 * 1800, 1], tailS: [0, 15, 0.1],
  basePressure: [5, 8, 0.1], cc11Reference: [1, 127, 1], smoothingMs: [1, 200, 1], levelPerPressureUnitDb: [0, 3, 0.05],
  pressureMin: [4, 9, 0.1], pressureMax: [4, 11, 0.1], sendPeak: [0.05, 1, 0.01], highpassHz: [20, 1000, 1], lowpassHz: [1000, 20000, 10],
  filterQ: [0.3, 2, 0.01], returnGain: [0, 2, 0.001], orchestraGain: [0, 20, 0.01], gain: [0.01, 2, 0.001],
  peakDbfs: [-12, 0, 0.1], truePeakMaxDbtp: [-6, 0, 0.1], truePeakBackoffDb: [0, 1, 0.01], gainDb: [-24, 12, 0.01],
  pan: [-1, 1, 0.01], onsetMs: [-60, 60, 1],
};
const humanize = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/ Db$/, ' (dB)');
export function buildControls(P, singerLabels = {}) {
  const out = [];
  const leaf = (key, d, def) => {
    const name = key.split('.').pop(), r = RANGES[name] || [null, null, null];
    const c = { key, label: humanize(name), group: GROUPS[key.split('.')[0]] || 'Other', type: typeof (d.value ?? def) === 'boolean' ? 'boolean' : 'number', min: d.min ?? r[0], max: d.max ?? r[1], step: r[2], unit: d.unit || '', options: null, default: def, description: d.desc || '' };
    if (c.type === 'boolean') { c.min = c.max = c.step = null; }
    if (key === 'master.gain') { c.nullable = true; c.description += ' Empty = automatic.'; }
    if (key === 'rate') { c.type = 'select'; c.options = [{ value: def, label: def + ' Hz' }]; c.readonly = true; c.min = c.max = c.step = null; }
    if (key.startsWith('parts.')) c.label = (singerLabels[key.split('.')[1]] || key.split('.')[1]) + ' ' + c.label.toLowerCase();
    out.push(c);
  };
  const walk = (d, path) => {
    for (const [k, v] of Object.entries(d)) {
      const key = path ? path + '.' + k : k;
      if (k === 'singers' && !path) {
        for (const s of P.singers) {
          out.push({ key: `singers.${s.id}.pan`, label: `${s.id} pan`, group: GROUPS.singers, type: 'number', min: -1, max: 1, step: 0.01, unit: '', options: null, default: s.pan, description: 'Constant-power pan (-1 left .. 1 right). ' + v.desc });
          out.push({ key: `singers.${s.id}.onsetMs`, label: `${s.id} onset`, group: GROUPS.singers, type: 'number', min: -60, max: 60, step: 1, unit: 'ms', options: null, default: s.onsetMs, description: 'Whole-stem time shift (ms). ' + v.desc });
        }
      } else if (v && typeof v === 'object' && 'value' in v) leaf(key, v, getSetting(P, key));
      else walk(v, key);
    }
  };
  walk(DEFAULTS, '');
  for (const id of Object.keys(P.parts)) if (!PART_ORDER.includes(id)) {
    leaf(`parts.${id}.enabled`, {}, P.parts[id].enabled);
    leaf(`parts.${id}.gainDb`, {}, P.parts[id].gainDb);
  }
  for (const s of P.singers) leaf(`singers.${s.id}.gainDb`, {}, s.gainDb ?? 0);
  for (const c of VOICE_CONTROLS) out.push({ key: 'voice.' + c.field, label: c.label, group: GROUPS.voice, type: 'number', min: c.min, max: c.max, step: c.step, unit: c.unit, options: null, default: 0, description: c.desc, rerender: true });
  return out;
}
// settings paths: 'parts.S.gainDb', 'singers.S1.pan' (singers addressed by id), 'voice.tension'
export function getSetting(S, key) {
  const k = key.split('.');
  if (k[0] === 'singers') return S.singers.find((s) => s.id === k[1])?.[k[2]];
  let o = S; for (const p of k) { if (o == null) return undefined; o = o[p]; } return o;
}
export function setSetting(S, key, value) {
  const k = key.split('.');
  if (k[0] === 'singers') { S.singers = S.singers.map((s) => (s.id === k[1] ? { ...s, [k[2]]: value } : s)); return S; }
  let o = S; for (let i = 0; i < k.length - 1; i++) { o[k[i]] = o[k[i]] && typeof o[k[i]] === 'object' ? o[k[i]] : {}; o = o[k[i]]; }
  o[k[k.length - 1]] = value; return S;
}
// Split settings into mixer params and voice offsets.
export function splitSettings(settings) { const { voice = {}, ...mix } = settings || {}; return { mix, voice: { ...zeroVoice(), ...voice } }; }
export const busSig = (P) => JSON.stringify([P.rate, P.singers, P.dynamics, PART_ORDER.map((p) => P.parts[p].basePressure)]);

// ---- orchestra ------------------------------------------------------------------------------------------------------
// v3: stems (interleaved stereo f32) summed in float64 in the fixed part order, then cast to float32; returns {L, R}.
// getStem(i) may be async (IndexedDB); stems are visited one at a time so only one is held besides the accumulator.
export async function sumOrchestra(count, getStem, nFrames) {
  if (!count) return null;
  const acc = new Float64Array(nFrames * 2);
  for (let i = 0; i < count; i++) {
    const s = await getStem(i); if (s.length !== acc.length) throw new Error('orchestra stem length ' + s.length + ' != ' + acc.length);
    for (let j = 0; j < acc.length; j++) acc[j] += s[j];
  }
  const L = new Float32Array(nFrames), R = new Float32Array(nFrames);
  for (let i = 0; i < nFrames; i++) { L[i] = acc[2 * i]; R[i] = acc[2 * i + 1]; }
  return { L, R };
}

// ---- output ------------------------------------------------------------------------------------------------------------
// 16-bit PCM stereo for playback: clip to [-1, 1], round half away from zero, scale 32767 (deterministic, no dither).
export function encodeWav16({ L, R, rate }) {
  const n = L.length, data = n * 4, buf = new ArrayBuffer(44 + data), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + data, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, data, true);
  const pcm = new Int16Array(buf, 44, n * 2);
  for (let i = 0; i < n; i++) {
    let a = L[i], b = R[i]; a = a > 1 ? 1 : a < -1 ? -1 : a; b = b > 1 ? 1 : b < -1 ? -1 : b;
    pcm[2 * i] = Math.sign(a) * Math.round(Math.abs(a) * 32767); pcm[2 * i + 1] = Math.sign(b) * Math.round(Math.abs(b) * 32767);
  }
  return new Uint8Array(buf);
}
// sha256 over premaster L bytes then R bytes (the prototype/bench convention).
export function hashLR(L, R) { const h = new Sha256(); h.update(new Uint8Array(L.buffer, L.byteOffset, L.byteLength)); h.update(new Uint8Array(R.buffer, R.byteOffset, R.byteLength)); return h.hex(); }

// ---- estimate ----------------------------------------------------------------------------------------------------------
// Calibration (wall-clock seconds on one core): choir about 90 s per singer, orchestra about 2.5 s for all parts.
export const CALIBRATION = { choirPerSinger: 90, orchestraTotal: 2.5, mix: 6 };
export function estimateSeconds({ choirJobs, orchJobs, orchParts, workers, cal = CALIBRATION, needMix = true }) {
  const W = Math.max(1, workers | 0);
  const choir = choirJobs ? Math.ceil(choirJobs / W) * cal.choirPerSinger : 0;
  const orch = orchJobs ? (cal.orchestraTotal * orchJobs / Math.max(1, orchParts)) / Math.min(W, orchJobs) : 0;
  return Math.round((choir + orch + (needMix ? cal.mix : 0)) * 10) / 10;
}
