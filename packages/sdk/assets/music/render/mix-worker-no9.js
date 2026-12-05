// Mix worker (module). Everything heavy after the engines runs here, never on the page's main thread:
// stem compression + IndexedDB writes (choir), the in-memory orchestra stems (session only, never persisted), the
// streaming block mix (mix-session.js: read+sum, reverb, premaster sha256, true-peak master) and the encoders
// (export.js: WAV 16 / WAV 32f / Opus, zip). The result goes back as a Blob.
//
// RPC: { id, op, args } -> { id, progress: { step, fraction } }* then { id, ok: true, result } | { id, ok: false, error, name }
// { op: 'cancel' } (no reply) flags the running op; it stops at its next cooperative yield (about every 25 ms the worker
// gives the event loop a macrotask turn so the cancel message is seen) with an AbortError.
import { MixSession } from './mix-session-no9.js';
import { StemStore } from './store.js';
import { encodeParts, FORMAT_INFO, partsInfo, zipParts } from './export.js';

let session = null, idb = null, mem = null, budget = 512 * 2 ** 20, zip = [], cancelled = false, lastYield = 0;
const abortErr = () => Object.assign(new Error('render cancelled'), { name: 'AbortError' });
const now = () => (globalThis.performance ? performance.now() : Date.now());
const chan = new MessageChannel(), wake = [];
chan.port1.onmessage = () => { const r = wake.shift(); if (r) r(); };
async function coop() {
  if (now() - lastYield > 25) { await new Promise((r) => { wake.push(r); chan.port2.postMessage(0); }); lastYield = now(); }
  if (cancelled) throw abortErr();
}
const memUsed = () => { let b = 0; for (const h of mem.headers.values()) b += h.bytes; return b; };

const ops = {
  async init({ curves, memBudget }) {
    if (memBudget) budget = memBudget;
    idb = await StemStore.open(); mem = await StemStore.open({ memory: true });
    session = new MixSession({ curves, stores: [idb, mem] }); session.yieldFn = coop;
    return { persistent: !idb.mem, error: idb.error || null };
  },
  begin() { cancelled = false; lastYield = now(); return true; },
  // choir stem: compressed (f32-ds1) into IndexedDB in one transaction; returns the header for the main thread
  saveStem({ key, samples, meta = {}, channels = 1 }) { return idb.putStem(key, samples, meta, { channels }); },
  // orchestra stem: session memory only (uncompressed blocks), evicting the oldest stems not in `keep` over budget
  async holdStem({ key, samples, meta = {}, keep = [] }) {
    const keepS = new Set([...keep, key]), evicted = [];
    const drop = async (h) => { await mem.delete(h.key); evicted.push(h.key); };
    for (const h of [...mem.headers.values()].sort((a, b) => a.savedAt - b.savedAt)) { if (memUsed() + samples.byteLength <= budget) break; if (!keepS.has(h.key)) await drop(h); }
    try { await mem.putStem(key, samples, meta, { channels: 2, codec: 'f32' }); }
    catch (e) { if (!(e instanceof RangeError)) throw e; for (const h of [...mem.headers.values()]) if (h.key !== key) await drop(h); await mem.putStem(key, samples, meta, { channels: 2, codec: 'f32' }); }
    return { evicted, memBytes: memUsed() };
  },
  migrate({ key, meta }) { return idb.migrateLegacy(key, meta); },
  async refresh() { await idb.refresh(); return true; },
  async dropMem({ keys }) { await mem.delete(keys); return memUsed(); },
  mix(a, post) { return session.mix({ ...a, onProgress: post }); },
  async encode({ format = 'wav16', opts = {}, zip: name = null }, post) {
    if (!session.last) throw new Error('nothing mixed');
    const parts = await encodeParts(session.last, format, opts, async (fr) => { post({ step: 'encode', fraction: fr }); await coop(); });
    const info = FORMAT_INFO[format], blob = new Blob(parts, { type: info.type });
    if (name != null) { const { crc, size } = partsInfo(parts); zip.push({ name: name + '.' + info.ext, data: blob, crc, size }); return { size }; }
    return blob;
  },
  zipStart() { zip = []; return true; },
  zipFinish() { const b = new Blob(zipParts(zip), { type: 'application/zip' }); zip = []; return b; },
  release() { session?.release(); return true; },
};
self.onmessage = async (e) => {
  const { id, op, args } = e.data;
  if (op === 'cancel') { cancelled = true; if (session) session.cancelled = true; return; }
  const post = (progress) => self.postMessage({ id, progress });
  try { self.postMessage({ id, ok: true, result: await ops[op](args || {}, post) }); }
  catch (err) { self.postMessage({ id, ok: false, error: String((err && err.message) || err), name: err && err.name }); }
};
