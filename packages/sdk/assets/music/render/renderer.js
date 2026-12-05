// Thesaurus Musicae Sacrae — browser render library (no UI). Full reference: docs/RENDER-API.md.
//
//   const r = await Renderer.open({ workBase: 'data/works/<id>/render/', engineBase: 'engine/' });
//   r.parts / r.controls / r.defaults() / r.estimate({ parts }, settings)         (unchanged)
//   const out = await r.generate({ parts, settings }, (p) => ...)
//     p = { phase, label, done, total, etaSec, step, fraction }   step: 'render' | 'read+sum' | 'reverb' | 'hash' | 'master' | 'encode' | 'done'
//     out.wav (Blob, 16-bit stereo 48 kHz), await out.wavFloat(), await out.encode('opus'), out.durationSec, out.sha256Premaster
//   r.cancel(), r.dispose()
//   r.listSaved(workId?), r.deletePart(partId), r.deleteWork(workId?), r.storageEstimate(), r.pendingJob, r.resume(onProgress)
//   r.exportPart(partId, opts), r.exportPractice(partId, opts), r.exportPracticeZip(opts), r.formats()
//
// Engine v2: choir stems are saved compressed in IndexedDB (store.js, written by the mix worker); orchestra stems live
// only in the mix worker's memory for this session (re-rendering them takes seconds). The mix streams the stems block
// by block from the store (mix-session.js) inside mix-worker.js, which also hashes, masters and encodes: the main
// thread only orchestrates and receives { step, fraction } progress and the final Blob.
import { mergeParams, sha256Hex, paramsFromWork, buildControls, splitSettings, stemKey, orchKey, estimateSeconds, CALIBRATION, applyOverrides, setSetting, getSetting, voiceKeyPart, PART_ORDER } from './core.js';
import { StemStore, fetchVerified, fetchJson, fetchText } from './store.js';
import { decodeData } from './data.js';
import { selectChimeraEngine } from './engine-selection.js';
import { WorkerPool, defaultPoolSize } from './pool.js';
import { FORMAT_INFO, formats } from './export.js';

const abs = (u, base) => new URL(u, base).href;
const dir = (u) => (u.endsWith('/') ? u : u + '/');
const clone = (o) => JSON.parse(JSON.stringify(o));
const abortErr = () => Object.assign(new Error('render cancelled'), { name: 'AbortError' });
const MIX_LABEL = { 'read+sum': 'Mixing', reverb: 'Reverb', hash: 'Checksum', master: 'Mastering', encode: 'Encoding' };
export const MEM_BUDGET = 512 * 2 ** 20;

export { setSetting, getSetting };

// Practice / solo mix plan (pure). focus part at its normal level; the other parts in `choir` / `orch` at `level` dB
// ('mute' = left out). split: focus hard left, the rest hard right (choir via pan -1 / +1, orchestra folded to mono).
export function practicePlan({ params, choir, orch, keys, focus, level = -12, split = false }) {
  const P = clone(params), mute = level === 'mute' || level == null || level === -Infinity, g = mute ? 0 : 10 ** (level / 20);
  const singers = [], orchestra = [], focusIds = new Set();
  for (const p of choir) {
    const isF = p.id === focus; if (!isF && mute) continue;
    if (!isF) P.parts[p.id] = { ...P.parts[p.id], gainDb: (P.parts[p.id]?.gainDb || 0) + level };
    for (const s of p.singerList) { singers.push({ id: s.id, key: keys.singer[s.id] }); if (isF) focusIds.add(s.id); }
  }
  if (split) { const inc = new Set(singers.map((s) => s.id)); P.singers = P.singers.map((s) => (inc.has(s.id) ? { ...s, pan: focusIds.has(s.id) ? -1 : 1 } : s)); }
  for (const p of orch) { const isF = p.id === focus; if (!isF && mute) continue; orchestra.push({ key: keys.orch[p.id], gain: isF ? 1 : g, side: split ? (isF ? 'L' : 'R') : null }); }
  return { params: P, singers, orchestra };
}

export class Renderer {
  static async open({ workBase, engineBase, workId = null, poolSize = defaultPoolSize(), store = null, memBudget = MEM_BUDGET } = {}) {
    const here = globalThis.location?.href;
    const wb = dir(abs(workBase, here)), eb = dir(abs(engineBase, here));
    const [render, engines, instruments] = await Promise.all([fetchJson(wb + 'render.json'), fetchJson(eb + 'engines.json'), fetchJson(eb + 'instruments/instruments.json')]);
    if (render.format !== 1 && render.format !== 2) throw new Error('render.json format ' + render.format + ' not supported');
    if (render.mix?.engine === 'mix-no9') {
      const { Renderer: ScopedRenderer } = await import('./renderer-no9.js');
      return ScopedRenderer.open({ workBase, engineBase, workId, poolSize, store, memBudget });
    }
    const r = new Renderer(); Object.assign(r, { workBase: wb, engineBase: eb, render, engines, instruments, poolSize, memBudget });
    r.workId = workId || wb.match(/\/works\/([^/]+)\/render\/$/)?.[1] || wb;
    const ch = render.choir || null, orc = render.orchestra || null;
    r.chimeraEngine = selectChimeraEngine(render, engines);
    let choir, curves;
    r.data = null; // format 2: everything in one compact data.json (see data.js); keys still use the archive sha256s
    if (render.format === 2) {
      const text = await fetchText(wb + render.data.file);
      if (sha256Hex(text) !== render.data.sha256) throw new Error('data.json sha256 mismatch: ' + render.data.file);
      r.data = decodeData(render, JSON.parse(text));
      choir = r.data.choir; curves = r.data.curves; r.events = r.data.events; r.eventsSha = orc?.events ? orc.events_sha256 : null;
    } else {
      let eventsText;
      [choir, curves, eventsText] = await Promise.all([
        ch?.choir ? fetchJson(wb + ch.choir) : null, ch?.curves ? fetchJson(wb + ch.curves) : null, orc?.events ? fetchText(wb + orc.events) : null]);
      r.events = eventsText ? JSON.parse(eventsText) : null; r.eventsSha = eventsText ? sha256Hex(eventsText) : null;
    }
    r.choirJson = choir; r.curves = curves?.curves || curves || {};
    r.rate = render.sample_rate || 48000;
    r.P0 = paramsFromWork({ choir, events: r.events, render });
    r.choirParts = (ch?.parts || []).map((p) => ({ id: p.id, kind: 'choir', label: p.label || p.id, singers: p.singers.length, voice: p.voice ?? 0, singerList: p.singers }));
    for (const p of r.choirParts) if (!PART_ORDER.includes(p.id)) throw new Error('choir part ' + p.id + ': the v3 mixer supports S/A/T/B only');
    const known = new Set(r.P0.singers.map((s) => s.id));
    for (const p of r.choirParts) for (const s of p.singerList) if (!known.has(s.id)) throw new Error('singer ' + s.id + ' not in choir.json');
    const evIdx = new Map((r.events?.parts || []).map((p, i) => [p.id ?? p.name, i]));
    r.orchParts = (orc?.parts || []).map((p) => {
      if (!evIdx.has(p.id)) throw new Error('orchestra part ' + p.id + ' not in ' + orc.events);
      for (const i of p.instruments) if (!instruments[i]) throw new Error('instrument ' + i + ' not in instruments.json');
      return { id: p.id, kind: 'orchestra', label: p.label || p.id, singers: 0, instruments: p.instruments.slice(), evIndex: evIdx.get(p.id) };
    }).sort((a, b) => a.evIndex - b.evIndex);
    r.parts = [...r.choirParts, ...r.orchParts].map(({ id, kind, label, singers, instruments: ins }) => ({ id, kind, label, singers, ...(ins ? { instruments: ins } : {}) }));
    r.controls = buildControls(r.P0, Object.fromEntries(r.choirParts.map((p) => [p.id, p.label])))
      .filter((c) => r.choirParts.length || !/^(parts|dynamics|voice)\./.test(c.key)); // orchestra-only work: no choir controls
    r.store = store || (await StemStore.open());
    r.cal = { ...CALIBRATION };
    try { Object.assign(r.cal, JSON.parse(globalThis.localStorage?.getItem('tms-render-cal') || '{}')); } catch { /* ignore */ }
    r.inputs = new Map(); r.sf2 = new Map(); r.pool = null; r.mixRpc = null; r._busy = false; r.orchMem = new Map(); r._wl = null;
    r.pendingJob = await r.store.getJob(r.workId).catch(() => null);
    globalThis.document?.addEventListener?.('visibilitychange', () => { if (r._busy && document.visibilityState === 'visible') r._wake(true); });
    return r;
  }

  defaults() { return { ...clone(this.P0), voice: Object.fromEntries(this.controls.filter((c) => c.key.startsWith('voice.')).map((c) => [c.key.slice(6), 0])) }; }
  formats() { return formats(); }

  _selection(sel) {
    const ids = Array.isArray(sel) ? sel : sel?.parts ?? this.parts.map((p) => p.id);
    const set = new Set(ids);
    for (const id of set) if (!this.parts.some((p) => p.id === id)) throw new Error('unknown part ' + id);
    return { choir: this.choirParts.filter((p) => set.has(p.id)), orch: this.orchParts.filter((p) => set.has(p.id)) };
  }
  _keys(settings) {
    const { voice } = splitSettings(settings || this.defaults());
    const csha = (this.chimeraEngine || this.engines.chimera).sha256, fsha = this.engines.fluidsynth.sha256, synth = this.render.orchestra?.synth || {};
    const singer = {}; for (const p of this.choirParts) for (const s of p.singerList) singer[s.id] = stemKey(s.sha256, voice, csha);
    const orch = {}; for (const p of this.orchParts) orch[p.id] = orchKey({ eventsSha: this.eventsSha, partId: p.id, eventsName: this.render.orchestra.events, synth, instruments: p.instruments.map((i) => this.instruments[i].sha256), rate: this.rate }, fsha);
    return { singer, orch, voice };
  }
  _ctx(settings, parts) {
    const S = settings ? mergeParams(settings, this.defaults()) : this.defaults();
    const { mix, voice } = splitSettings(S);
    return { S, voice, P: mergeParams(mix, clone(this.P0)), sel: this._selection(parts), K: this._keys(S) };
  }

  estimate(selection, settings) {
    const { choir, orch } = this._selection(selection), K = this._keys(settings);
    const cached = [];
    let choirJobs = 0, orchJobs = 0;
    for (const p of choir) { const miss = p.singerList.filter((s) => !this.store.has(K.singer[s.id])).length; choirJobs += miss; if (!miss) cached.push(p.id); }
    for (const p of orch) { if (this.orchMem.has(K.orch[p.id])) cached.push(p.id); else orchJobs++; }
    return { seconds: estimateSeconds({ choirJobs, orchJobs, orchParts: this.orchParts.length, workers: this.poolSize, cal: this.cal }), cached };
  }

  // ---- engines / workers -------------------------------------------------------------------------------------------
  async _chimeraModule() {
    if (!this._chimeraMod) { const e = this.chimeraEngine || this.engines.chimera; this._chimeraMod = await WebAssembly.compile(await fetchVerified(this.engineBase + e.wasm, e.sha256)); }
    return this._chimeraMod;
  }
  async _fluidWasm() {
    if (!this._fluidBytes) { const e = this.engines.fluidsynth; this._fluidBytes = await fetchVerified(this.engineBase + e.wasm, e.sha256); }
    return this._fluidBytes;
  }
  async _sf2(id) {
    if (!this.sf2.has(id)) { const i = this.instruments[id]; this.sf2.set(id, await fetchVerified(this.engineBase + 'instruments/' + i.file, i.sha256)); }
    return this.sf2.get(id);
  }
  async _input(s) {
    if (!this.inputs.has(s.id)) {
      if (this.data) { const json = this.data.singers[s.id]; this.inputs.set(s.id, { text: JSON.stringify(json), json }); return this.inputs.get(s.id); }
      const text = await fetchText(this.workBase + s.input);
      if (s.sha256 && sha256Hex(text) !== s.sha256) throw new Error('singer input sha256 mismatch: ' + s.input);
      this.inputs.set(s.id, { text, json: JSON.parse(text) });
    }
    return this.inputs.get(s.id);
  }
  _mix(op, args, transfer = [], onProgress = null) {
    if (!this.mixRpc) {
      const w = new Worker(new URL('./mix-worker.js', import.meta.url), { type: 'module' }), pend = new Map(); let seq = 0;
      w.onmessage = (e) => {
        const d = e.data, p = pend.get(d.id); if (!p) return;
        if (d.progress) { try { p.onProgress?.(d.progress); } catch { /* UI errors must not break the render */ } return; }
        pend.delete(d.id); d.ok ? p.res(d.result) : p.rej(Object.assign(new Error(d.error), { name: d.name || 'Error' }));
      };
      w.onerror = (e) => { for (const p of pend.values()) p.rej(new Error('mix worker: ' + (e.message || 'error'))); pend.clear(); this.mixRpc = null; this._mixInit = null; this.orchMem.clear(); };
      this.mixRpc = { w, call: (o, a, t, cb) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej, onProgress: cb }); w.postMessage({ id, op: o, args: a }, t); }) };
      this._mixInit = this.mixRpc.call('init', { curves: this.curves, memBudget: this.memBudget }, []);
    }
    return this._mixInit.then(() => this.mixRpc.call(op, args, transfer, onProgress));
  }
  _saveCal() { try { globalThis.localStorage?.setItem('tms-render-cal', JSON.stringify(this.cal)); } catch { /* ignore */ } }
  _persistOnce() { if (!this._persistAsked) { this._persistAsked = true; StemStore.persist().then((x) => { this.persisted = x; }, () => {}); } }
  async _wake(on) {
    try {
      if (on && !this._wl && globalThis.navigator?.wakeLock && globalThis.document?.visibilityState !== 'hidden') {
        const wl = await navigator.wakeLock.request('screen'); this._wl = wl; wl.addEventListener?.('release', () => { if (this._wl === wl) this._wl = null; });
        if (!this._busy) this._wake(false);
      } else if (!on && this._wl) { const wl = this._wl; this._wl = null; await wl.release(); }
    } catch { /* wake lock refused (battery saver, hidden tab): render anyway */ }
  }
  _choirMeta(p, s, voice) { const vk = voiceKeyPart(voice); return { work: this.workId, part: p.id, kind: 'choir', singer: s.id, label: p.label, voice: p.voice, settingsHash: sha256Hex(JSON.stringify(vk)).slice(0, 16), settings: Object.fromEntries(vk) }; }

  // One render/export at a time; persistent storage asked on the first one; screen kept awake while it runs.
  async _run(fn, { job = false } = {}) {
    if (this._busy) throw new Error('a render is already running');
    this._busy = true; const token = (this._token = { job });
    const check = () => { if (this._token !== token || token.cancelled) throw abortErr(); };
    this._persistOnce(); this._wake(true);
    try { await this._mix('begin'); check(); return await fn(check, token); }
    catch (e) {
      if (token.cancelled) { if (job) { await this.store.deleteJob(this.workId).catch(() => {}); this.pendingJob = null; } throw abortErr(); }
      throw e;
    } finally { if (this._token === token) { this._busy = false; this._wake(false); } }
  }

  // Render every stem of the selection that is not saved (choir) / held (orchestra). tick(phase, label) per stem.
  async _ensureStems({ sel, K, voice, P }, check, tick) {
    if (!this.pool) this.pool = new WorkerPool(this.poolSize);
    for (const p of sel.choir) for (const s of p.singerList) {
      const key = K.singer[s.id];
      if (!this.store.info(key) && this.store.legacy.has(key)) { const h = await this._mix('migrate', { key, meta: this._choirMeta(p, s, voice) }); if (h) this.store.noteHeader(h); }
    }
    check();
    const keep = sel.orch.map((p) => K.orch[p.id]);
    const orchJobs = sel.orch.filter((p) => !this.orchMem.has(K.orch[p.id])).map(async (p) => {
      const [wasm, sf2s] = await Promise.all([this._fluidWasm(), Promise.all(p.instruments.map((i) => this._sf2(i)))]);
      check();
      const ev = this.events.parts[p.evIndex];
      const res = await this.pool.run('fluid', (meta) => {
        meta.sent = meta.sent || new Set(); const sf2 = {};
        p.instruments.forEach((i, k) => { if (!meta.sent.has(i)) { sf2[i] = sf2s[k]; meta.sent.add(i); } });
        const msg = { engineJs: this.engineBase + this.engines.fluidsynth.js, sf2, instruments: p.instruments, events: ev.events, nFrames: this.events.n_frames, rate: this.rate, synth: this.render.orchestra.synth || {} };
        if (!meta.init) { msg.wasm = wasm; meta.init = true; }
        return { msg };
      });
      check();
      const key = K.orch[p.id], bytes = res.stem.byteLength;
      const r2 = await this._mix('holdStem', { key, samples: res.stem, meta: { work: this.workId, part: p.id, kind: 'orchestra', label: p.label }, keep }, [res.stem.buffer]);
      for (const k of r2.evicted) this.orchMem.delete(k);
      this.orchMem.set(key, { part: p.id, bytes, at: Date.now() });
      this.cal.orchestraTotal = 0.7 * this.cal.orchestraTotal + 0.3 * (res.renderMs / 1000) * this.orchParts.length;
      tick('orchestra', p.label);
    });
    const choirJobs = sel.choir.flatMap((p) => p.singerList.filter((s) => !this.store.info(K.singer[s.id])).map(async (s) => {
      const mod = await this._chimeraModule(), inp = await this._input(s);
      check();
      const jsonText = applyOverrides(inp.text, inp.json, voice);
      const res = await this.pool.run('chimera', (wm) => { const msg = { jsonText, voice: p.voice }; if (!wm.module) { msg.module = mod; wm.module = true; } return { msg }; });
      check();
      if (res.rate !== P.rate) throw new Error(`singer ${s.id}: rate ${res.rate} != ${P.rate}`);
      const h = await this._mix('saveStem', { key: K.singer[s.id], samples: res.samples, meta: this._choirMeta(p, s, voice), channels: 1 }, [res.samples.buffer]);
      this.store.noteHeader(h);
      this.cal.choirPerSinger = 0.7 * this.cal.choirPerSinger + 0.3 * (res.renderMs / 1000);
      tick('choir', s.id);
    }));
    await Promise.all([...orchJobs, ...choirJobs]); check(); this._saveCal();
  }
  async _mixEncode(plan, { format = 'wav16', opts = {}, zip = null } = {}, check, emit) {
    const m = await this._mix('mix', { ...plan, nFrames: this.events?.n_frames || 0 }, [], (p) => emit('mix', MIX_LABEL[p.step] || p.step, p.step, p.fraction));
    check();
    const out = await this._mix('encode', { format, opts, zip }, [], (p) => emit('mix', 'Encoding', 'encode', p.fraction));
    check();
    return { m, out };
  }

  // ---- generate ---------------------------------------------------------------------------------------------------
  generate({ parts, settings } = {}, onProgress = () => {}) {
    return this._run(async (check) => {
      const t0 = Date.now(), ctx = this._ctx(settings, parts), { sel, K } = ctx;
      const est = this.estimate(parts ? { parts } : undefined, ctx.S), ids = [...sel.choir, ...sel.orch].map((p) => p.id);
      const choirMissing = sel.choir.reduce((a, p) => a + p.singerList.filter((s) => !this.store.info(K.singer[s.id])).length, 0);
      const total = choirMissing + sel.orch.filter((p) => !this.orchMem.has(K.orch[p.id])).length + 1; let done = 0;
      const emit = (phase, label, step, fraction) => onProgress({ phase, label, done, total, etaSec: Math.max(0, Math.round((est.seconds - (Date.now() - t0) / 1000) * 10) / 10), step, fraction });
      emit('prepare', 'Preparing', 'render', 0);
      if (choirMissing) { this._token.job = true; this.pendingJob = { workId: this.workId, parts: ids, settings: ctx.S, singers: sel.choir.reduce((a, p) => a + p.singerList.length, 0), startedAt: Date.now() }; await this.store.putJob(this.workId, this.pendingJob).catch(() => {}); }
      await this._ensureStems(ctx, check, (phase, label) => { done++; emit(phase, label, 'render', done / total); });
      const singers = sel.choir.flatMap((p) => p.singerList.map((s) => ({ id: s.id, key: K.singer[s.id] })));
      const { m, out } = await this._mixEncode({ params: ctx.P, singers, orchestra: sel.orch.map((p) => ({ key: K.orch[p.id] })) }, { format: 'wav16' }, check, emit);
      if (this.pendingJob) { await this.store.deleteJob(this.workId).catch(() => {}); this.pendingJob = null; }
      this._lastSettings = ctx.S;
      done++; emit('done', 'Done', 'done', 1);
      return {
        wav: out, durationSec: m.durationSec, sha256Premaster: m.sha256Premaster, master: m.master, truePeakAdjustDb: m.truePeakAdjustDb, parts: ids, settings: ctx.S,
        // re-encode the last mix (valid until the next generate/export)
        wavFloat: () => this._mix('encode', { format: 'wav32f' }), encode: (format, opts = {}) => this._mix('encode', { format, opts }),
      };
    });
  }
  // Resume the unfinished generate() of this work after a closed tab / crash: saved singers are reused.
  async resume(onProgress = () => {}) {
    const j = this.pendingJob || (await this.store.getJob(this.workId).catch(() => null));
    if (!j) return null;
    const valid = (j.parts || []).filter((id) => this.parts.some((p) => p.id === id));
    return this.generate({ parts: valid, settings: j.settings }, onProgress);
  }

  // ---- exports (Blob) -----------------------------------------------------------------------------------------------
  // exportPart: that part alone. exportPractice: that part at its level, the others (opts.parts, default all) at
  // `level` dB (-12) or 'mute', `split` = part left / rest right. exportPracticeZip: one practice file per part.
  exportPart(partId, { format = 'wav16', opts = {}, settings } = {}, onProgress = () => {}) {
    return this.exportPractice(partId, { format, opts, settings, parts: [partId], level: 'mute' }, onProgress);
  }
  exportPractice(partId, { level = -12, split = false, parts, format = 'wav16', opts = {}, settings } = {}, onProgress = () => {}) {
    return this._run(async (check) => {
      const ids = [...new Set([...(parts || this.parts.map((p) => p.id)), partId])], ctx = this._ctx(settings, ids);
      const emit = (phase, label, step, fraction) => onProgress({ phase, label, step, fraction });
      await this._ensureStems(ctx, check, (phase, label) => emit(phase, label, 'render', 0));
      return (await this._mixEncode(practicePlan({ params: ctx.P, choir: ctx.sel.choir, orch: ctx.sel.orch, keys: ctx.K, focus: partId, level, split }), { format, opts }, check, emit)).out;
    });
  }
  exportPracticeZip({ focus, parts, level = -12, split = false, format = 'wav16', opts = {}, settings, name = this.workId } = {}, onProgress = () => {}) {
    return this._run(async (check) => {
      const ids = parts || this.parts.map((p) => p.id), list = focus || this.choirParts.map((p) => p.id).filter((id) => ids.includes(id));
      const ctx = this._ctx(settings, [...new Set([...ids, ...list])]);
      await this._ensureStems(ctx, check, (phase, label) => onProgress({ phase, label, step: 'render', fraction: 0, file: null, files: list.length }));
      await this._mix('zipStart');
      for (const [i, f] of list.entries()) {
        const emit = (phase, label, step, fraction) => onProgress({ phase, label: `${f}: ${label}`, step, fraction: (i + (step === 'encode' ? 0.5 + fraction / 2 : fraction / 2)) / list.length, file: f, files: list.length });
        await this._mixEncode(practicePlan({ params: ctx.P, choir: ctx.sel.choir, orch: ctx.sel.orch, keys: ctx.K, focus: f, level, split }), { format, opts, zip: `${String(name).replace(/[^\w.-]+/g, '_')}-${f}-practice` }, check, emit);
      }
      return this._mix('zipFinish');
    });
  }

  // ---- saved stems ----------------------------------------------------------------------------------------------------
  listSaved(workId = this.workId) {
    const hs = this.store.list({ work: workId }), cur = workId === this.workId ? this._keys(this._lastSettings || this.defaults()) : null, byPart = new Map();
    for (const h of hs) {
      const meta = this.parts.find((p) => p.id === h.part), e = byPart.get(h.part) || { part: h.part, label: h.label || meta?.label || h.part, kind: h.kind, singers: meta?.singers ?? null, saved: [], bytes: 0, rawBytes: 0 };
      e.saved.push({ key: h.key, singer: h.singer || null, settingsHash: h.settingsHash || null, settings: h.settings || {}, durationSec: h.frames / this.rate, bytes: h.bytes, rawBytes: h.rawBytes, codec: h.codec, savedAt: h.savedAt, current: !!cur && cur.singer[h.singer] === h.key });
      e.bytes += h.bytes; e.rawBytes += h.rawBytes; byPart.set(h.part, e);
    }
    for (const e of byPart.values()) e.complete = e.kind === 'choir' && e.singers != null && e.saved.filter((s) => s.current).length === e.singers;
    const orchestraInMemory = workId === this.workId ? [...this.orchMem.values()].map((v) => v.part) : [];
    return { workId, parts: [...byPart.values()], orchestraInMemory, bytes: hs.reduce((a, h) => a + h.bytes, 0), rawBytes: hs.reduce((a, h) => a + h.rawBytes, 0), legacyStems: this.store.legacyKeys().length, pendingJob: workId === this.workId ? this.pendingJob : null };
  }
  async _afterDelete(memKeys = []) {
    for (const k of memKeys) this.orchMem.delete(k);
    if (this.mixRpc) { if (memKeys.length) await this._mix('dropMem', { keys: memKeys }); await this._mix('refresh'); }
  }
  async deletePart(partId, { workId = this.workId } = {}) {
    if (this._busy) throw new Error('a render is running');
    const n = await this.store.delete(this.store.list({ work: workId }).filter((h) => h.part === partId).map((h) => h.key));
    const mem = workId === this.workId ? [...this.orchMem].filter(([, v]) => v.part === partId).map(([k]) => k) : [];
    await this._afterDelete(mem); return n + mem.length;
  }
  async deleteWork(workId = this.workId) {
    if (this._busy) throw new Error('a render is running');
    const n = await this.store.deleteWork(workId); await this.store.deleteJob(workId).catch(() => {});
    if (workId === this.workId) this.pendingJob = null;
    const mem = workId === this.workId ? [...this.orchMem.keys()] : [];
    await this._afterDelete(mem); return n + mem.length;
  }
  async storageEstimate() {
    const est = (await this.store.usage().catch(() => null)) || {};
    let persisted = null; try { persisted = (await globalThis.navigator?.storage?.persisted?.()) ?? null; } catch { /* ignore */ }
    const hs = this.store.list();
    return { usage: est.usage ?? null, quota: est.quota ?? null, persisted, savedStems: hs.length, savedBytes: hs.reduce((a, h) => a + h.bytes, 0), savedRawBytes: hs.reduce((a, h) => a + h.rawBytes, 0), legacyStems: this.store.legacyKeys().length, orchestraMemoryBytes: [...this.orchMem.values()].reduce((a, v) => a + v.bytes, 0) };
  }
  async clearCache() { if (this._busy) throw new Error('a render is running'); await this.store.clear(); this.pendingJob = null; await this._afterDelete([...this.orchMem.keys()]); }

  // Stops the render now: engine workers are terminated, the mix worker stops at its next yield (its in-memory
  // orchestra stems are kept). Saved stems stay saved. The pending promise rejects with an AbortError.
  cancel() {
    if (this._token) this._token.cancelled = true;
    this._token = null; this._busy = false;
    if (this.pool) this.pool.cancel();
    if (this.mixRpc) this.mixRpc.w.postMessage({ id: 0, op: 'cancel' });
    this._wake(false);
  }
  // Release workers and memory (call when leaving the page).
  dispose() { this.cancel(); if (this.mixRpc) this.mixRpc.w.terminate(); this.mixRpc = null; this._mixInit = null; this.orchMem.clear(); }
}

export { FORMAT_INFO };
