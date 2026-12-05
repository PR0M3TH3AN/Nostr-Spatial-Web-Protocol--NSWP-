// Persistent caches for the render library.
//
// StemStore (IndexedDB 'tms-render' v2; in-memory fallback for Node / blocked IndexedDB):
//   - 'parts'  : one small header per saved stem (what the UI lists): { key, work, part, kind, singer, label, channels,
//                frames, blockFrames, blocks, codec, bytes (stored), rawBytes (float32), settingsHash, settings, savedAt }
//   - 'chunks' : the samples, `${key}#${k}` -> ArrayBuffer, one 65,536-frame block each, losslessly compressed.
//   - 'jobs'   : the unfinished generate() of each work, so a closed tab / crash / reboot can resume it.
//   - 'stems'  : the v1 store (whole float32 stems). Still readable; migrated to v2 blocks when first used.
// A stem is written in ONE readwrite transaction (header + all blocks), so a crash never leaves a half stem visible.
// Compression / decompression runs where the store is used: the render and mix workers. The main thread only reads
// headers.
//
// Codec 'f32-ds1' (lossless): per block and channel, the uint32 bit pattern of each sample minus the previous sample's
// (mod 2^32), the 4 byte planes split (all low bytes, ..., all high bytes), then zlib 'deflate' (CompressionStream, or
// node:zlib). Measured on the Glory stems: choir 1.72-1.80x, orchestra 1.50-2.34x (plain float32 deflate: 1.12-1.84x).
// Codec 'f32' = uncompressed fallback when no CompressionStream exists.
const DB = 'tms-render', VER = 2;
export const BLOCK_FRAMES = 1 << 16;
const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('IndexedDB write aborted (storage full?)')); });

// ---------------------------------------------------------------- codec
let zlibMod;
async function zlibNode() { if (zlibMod === undefined) { try { zlibMod = await import('node:zlib'); } catch { zlibMod = null; } } return zlibMod; }
async function viaStream(Ctor, u8) {
  const s = new Ctor('deflate'), w = s.writable.getWriter();
  w.write(u8).catch(() => {}); w.close().catch(() => {});
  return new Uint8Array(await new Response(s.readable).arrayBuffer());
}
export const CODEC = globalThis.CompressionStream || globalThis.process?.versions?.node ? 'f32-ds1' : 'f32';
async function deflate(u8) { const z = globalThis.process?.versions?.node ? await zlibNode() : null; return z ? new Uint8Array(z.deflateSync(u8)) : viaStream(CompressionStream, u8); }
async function inflate(u8) { const z = globalThis.process?.versions?.node ? await zlibNode() : null; return z ? new Uint8Array(z.inflateSync(u8)) : viaStream(DecompressionStream, u8); }
function dsEncode(f32, ch) { // delta (per channel, uint32 bits) + byte-plane split
  const u = new Uint32Array(f32.buffer, f32.byteOffset, f32.length), n = u.length, o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const d = (u[i] - (i >= ch ? u[i - ch] : 0)) >>> 0; o[i] = d & 255; o[n + i] = (d >>> 8) & 255; o[2 * n + i] = (d >>> 16) & 255; o[3 * n + i] = d >>> 24; }
  return o;
}
function dsDecode(b, ch) {
  const n = b.length >> 2, u = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const d = (b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16) | (b[3 * n + i] << 24)) >>> 0; u[i] = (d + (i >= ch ? u[i - ch] : 0)) >>> 0; }
  return new Float32Array(u.buffer);
}
export async function encodeBlock(f32, ch, codec = CODEC) {
  if (codec === 'f32') return f32.slice().buffer;
  const z = await deflate(dsEncode(f32, ch)); return z.byteOffset === 0 && z.byteLength === z.buffer.byteLength ? z.buffer : z.slice().buffer;
}
export async function decodeBlock(buf, ch, codec) {
  if (codec === 'f32') return new Float32Array(buf.slice(0));
  return dsDecode(await inflate(new Uint8Array(buf)), ch);
}

// ---------------------------------------------------------------- store
export class StemStore {
  static async open({ name = DB, memory = false } = {}) {
    const s = new StemStore();
    if (globalThis.indexedDB && !memory) {
      try {
        const r = indexedDB.open(name, VER);
        r.onupgradeneeded = () => { const db = r.result; for (const st of ['parts', 'chunks', 'jobs']) if (!db.objectStoreNames.contains(st)) db.createObjectStore(st); };
        s.db = await req2p(r);
        s.db.onversionchange = () => s.db.close();
      } catch (e) { s.db = null; s.error = String(e); }
    }
    if (!s.db) s.mem = { parts: new Map(), chunks: new Map(), jobs: new Map(), stems: new Map() };
    await s.refresh();
    return s;
  }
  // Reload headers (a few hundred bytes per stem). Call after another worker saved something.
  async refresh() {
    this.headers = new Map(); this.legacy = new Set();
    if (this.mem) { for (const [k, h] of this.mem.parts) this.headers.set(k, h); for (const k of this.mem.stems.keys()) this.legacy.add(k); return; }
    const hasV1 = this.db.objectStoreNames.contains('stems'), tx = this.db.transaction(hasV1 ? ['parts', 'stems'] : ['parts']);
    const [keys, vals] = await Promise.all([req2p(tx.objectStore('parts').getAllKeys()), req2p(tx.objectStore('parts').getAll())]);
    keys.forEach((k, i) => this.headers.set(String(k), vals[i]));
    if (hasV1) for (const k of await req2p(tx.objectStore('stems').getAllKeys())) if (!this.headers.has(String(k))) this.legacy.add(String(k));
  }
  noteHeader(h) { if (h && h.key) { this.headers.set(h.key, h); this.legacy.delete(h.key); } }
  has(key) { return this.headers.has(key) || this.legacy.has(key); }
  info(key) { return this.headers.get(key) || null; }

  // Save a whole stem (Float32Array; interleaved when channels = 2). meta: { work, part, kind, singer, label,
  // settingsHash, settings }. Returns the header. Compression runs here, so call it from a worker.
  async putStem(key, f32, meta = {}, { channels = meta.channels || 1, codec = CODEC } = {}) {
    const step = BLOCK_FRAMES * channels, blocks = Math.ceil(f32.length / step), chunks = [];
    let bytes = 0;
    for (let k = 0; k < blocks; k++) { const b = await encodeBlock(f32.subarray(k * step, Math.min(f32.length, (k + 1) * step)), channels, codec); chunks.push(b); bytes += b.byteLength; }
    const h = { ...meta, key, channels, frames: f32.length / channels, blockFrames: BLOCK_FRAMES, blocks, codec, bytes, rawBytes: f32.byteLength, savedAt: Date.now() };
    if (this.mem) { this.mem.parts.set(key, h); chunks.forEach((c, k) => this.mem.chunks.set(key + '#' + k, c)); this.mem.stems.delete(key); }
    else {
      const v1 = this.legacy.has(key), tx = this.db.transaction(v1 ? ['parts', 'chunks', 'stems'] : ['parts', 'chunks'], 'readwrite');
      tx.objectStore('parts').put(h, key); chunks.forEach((c, k) => tx.objectStore('chunks').put(c, key + '#' + k));
      if (v1) tx.objectStore('stems').delete(key);
      await txDone(tx);
    }
    this.noteHeader(h); return h;
  }
  async _legacyGet(key) {
    if (this.mem) { const v = this.mem.stems.get(key); return v ? { data: v.data || v, meta: v.meta || {} } : null; }
    const v = await req2p(this.db.transaction('stems').objectStore('stems').get(key));
    return v ? { data: new Float32Array(v.data), meta: v.meta || {} } : null;
  }
  // Re-save a v1 stem as compressed v2 blocks. meta adds work/part attribution.
  async migrateLegacy(key, meta = {}) {
    const v = await this._legacyGet(key); if (!v) return null;
    const m = { ...v.meta, ...meta }; delete m.frames;
    return this.putStem(key, v.data, m, { channels: m.channels || (m.kind === 'orchestra' ? 2 : 1) });
  }
  // Block k of several stems in one transaction -> [Float32Array | null] (null = past the end of that stem).
  async readBlock(keys, k) {
    const hs = keys.map((key) => { const h = this.headers.get(key); if (!h) throw new Error('stem not saved: ' + key); return h; });
    let raw;
    if (this.mem) raw = keys.map((key, i) => (k < hs[i].blocks ? this.mem.chunks.get(key + '#' + k) : null));
    else { const st = this.db.transaction('chunks').objectStore('chunks'); raw = await Promise.all(keys.map((key, i) => (k < hs[i].blocks ? req2p(st.get(key + '#' + k)) : null))); }
    return Promise.all(raw.map((b, i) => (b ? decodeBlock(b, hs[i].channels, hs[i].codec) : k < hs[i].blocks ? Promise.reject(new Error('stem block missing: ' + keys[i] + '#' + k)) : null)));
  }
  // Whole stem as one Float32Array (tests, raw stem export).
  async get(key) {
    const h = this.headers.get(key);
    if (!h) { const v = this.legacy.has(key) ? await this._legacyGet(key) : null; return v ? v.data : null; }
    const out = new Float32Array(h.frames * h.channels), step = h.blockFrames * h.channels;
    for (let k = 0; k < h.blocks; k++) out.set((await this.readBlock([key], k))[0], k * step);
    return out;
  }
  put(key, f32, meta = {}) { return this.putStem(key, f32, meta); }

  // ---- listing / housekeeping
  list({ work = null } = {}) { return [...this.headers.values()].filter((h) => !work || h.work === work).sort((a, b) => String(a.work).localeCompare(String(b.work)) || String(a.part).localeCompare(String(b.part)) || String(a.singer || '').localeCompare(String(b.singer || ''))); }
  legacyKeys() { return [...this.legacy]; }
  async delete(keys) {
    keys = [].concat(keys); if (!keys.length) return 0;
    if (this.mem) for (const k of keys) { const h = this.headers.get(k); this.mem.parts.delete(k); this.mem.stems.delete(k); for (let b = 0; b < (h?.blocks || 0); b++) this.mem.chunks.delete(k + '#' + b); }
    else {
      const names = ['parts', 'chunks', ...(this.db.objectStoreNames.contains('stems') ? ['stems'] : [])], tx = this.db.transaction(names, 'readwrite');
      for (const k of keys) { tx.objectStore('parts').delete(k); tx.objectStore('chunks').delete(IDBKeyRange.bound(k + '#', k + '#\uffff')); if (names.length > 2) tx.objectStore('stems').delete(k); }
      await txDone(tx);
    }
    for (const k of keys) { this.headers.delete(k); this.legacy.delete(k); }
    return keys.length;
  }
  deleteWork(work) { return this.delete(this.list({ work }).map((h) => h.key)); }
  async clear() {
    this.headers.clear(); this.legacy.clear();
    if (this.mem) { for (const m of Object.values(this.mem)) m.clear(); return; }
    const names = [...this.db.objectStoreNames], tx = this.db.transaction(names, 'readwrite');
    for (const n of names) tx.objectStore(n).clear(); await txDone(tx);
  }
  // ---- unfinished jobs (resume after a crash / closed tab)
  async putJob(work, job) { if (this.mem) return void this.mem.jobs.set(work, job); const tx = this.db.transaction('jobs', 'readwrite'); tx.objectStore('jobs').put(job, work); await txDone(tx); }
  async getJob(work) { return this.mem ? this.mem.jobs.get(work) || null : (await req2p(this.db.transaction('jobs').objectStore('jobs').get(work))) || null; }
  async deleteJob(work) { if (this.mem) return void this.mem.jobs.delete(work); const tx = this.db.transaction('jobs', 'readwrite'); tx.objectStore('jobs').delete(work); await txDone(tx); }
  // ---- browser storage
  async usage() { return globalThis.navigator?.storage?.estimate ? navigator.storage.estimate() : null; }
  static async persist() {
    const st = globalThis.navigator?.storage; if (!st?.persist) return { supported: false, persisted: false };
    try { return { supported: true, persisted: (await st.persisted?.()) || (await st.persist()) }; } catch { return { supported: true, persisted: false }; }
  }
}

export async function sha256HexAsync(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Fetch an engine/instrument file through the Cache API (one cache per sha, so updates never mix) and verify sha256.
export async function fetchVerified(url, sha256, { cacheName = 'tms-render-assets-v1' } = {}) {
  const href = String(url);
  let cache = null; try { cache = globalThis.caches ? await caches.open(cacheName) : null; } catch { cache = null; }
  const key = sha256 ? href + '#sha256=' + sha256 : href;
  if (cache) {
    const hit = await cache.match(key);
    if (hit) { const b = await hit.arrayBuffer(); if (!sha256 || (await sha256HexAsync(b)) === sha256) return b; await cache.delete(key); }
  }
  const r = await fetch(href); if (!r.ok) throw new Error(`fetch ${href}: HTTP ${r.status}`);
  const b = await r.arrayBuffer();
  if (sha256) { const got = await sha256HexAsync(b); if (got !== sha256) throw new Error(`sha256 mismatch for ${href}: ${got} != ${sha256}`); }
  if (cache) { try { await cache.put(key, new Response(b.slice(0))); } catch { /* quota: run uncached */ } }
  return b;
}
export async function fetchJson(url) { const r = await fetch(String(url)); if (!r.ok) throw new Error(`fetch ${url}: HTTP ${r.status}`); return r.json(); }
export async function fetchText(url) { const r = await fetch(String(url)); if (!r.ok) throw new Error(`fetch ${url}: HTTP ${r.status}`); return r.text(); }
