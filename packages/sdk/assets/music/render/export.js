// Output encoders for the render library (run inside mix-worker.js; pure JS, no DOM).
//   wavParts16({L,R,rate})  -> [Uint8Array]  16-bit PCM stereo (same rounding as core.encodeWav16), chunked
//   wavPartsF32({L,R,rate}) -> [Uint8Array]  32-bit float stereo (the exact mix)
//   opusOggParts({L,R,rate}, {bitrate}) -> [Uint8Array]  Opus in Ogg via WebCodecs AudioEncoder (feature-detected)
//   aacMp4: not implemented (see docs/RENDER-API.md)
//   zipParts([{ name, parts, crc, size }]) -> [Uint8Array | Blob...]  STORE-only zip (no compression: audio is already
//     incompressible or WAV deflates poorly), written here, zero dependencies, MIT like the rest of this library.
//   formats() -> which formats this browser can produce.
const CHUNK = 1 << 18; // frames per output part (1 MiB of 16-bit stereo)

function wavHeader(n, rate, fmtTag, bytesPerSample) {
  const data = n * 2 * bytesPerSample, b = new Uint8Array(44), v = new DataView(b.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + data, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, fmtTag, true);
  v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2 * bytesPerSample, true); v.setUint16(32, 2 * bytesPerSample, true); v.setUint16(34, 8 * bytesPerSample, true);
  w(36, 'data'); v.setUint32(40, data, true);
  return b;
}
const LE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
export async function wavParts16({ L, R, rate }, onFrac = null) {
  const n = L.length, parts = [wavHeader(n, rate, 1, 2)];
  for (let s = 0; s < n; s += CHUNK) {
    const e = Math.min(n, s + CHUNK), u = new Uint8Array((e - s) * 4), pcm = LE ? new Int16Array(u.buffer) : null, dv = LE ? null : new DataView(u.buffer);
    for (let i = s; i < e; i++) {
      let a = L[i], b = R[i]; a = a > 1 ? 1 : a < -1 ? -1 : a; b = b > 1 ? 1 : b < -1 ? -1 : b;
      const x = Math.sign(a) * Math.round(Math.abs(a) * 32767), y = Math.sign(b) * Math.round(Math.abs(b) * 32767), j = 2 * (i - s);
      if (pcm) { pcm[j] = x; pcm[j + 1] = y; } else { dv.setInt16(2 * j, x, true); dv.setInt16(2 * j + 2, y, true); }
    }
    parts.push(u); if (onFrac) await onFrac(e / n);
  }
  return parts;
}
export async function wavPartsF32({ L, R, rate }, onFrac = null) {
  const n = L.length, parts = [wavHeader(n, rate, 3, 4)];
  for (let s = 0; s < n; s += CHUNK) {
    const e = Math.min(n, s + CHUNK), u = new Uint8Array((e - s) * 8), dv = new DataView(u.buffer);
    for (let i = s, o = 0; i < e; i++, o += 8) { dv.setFloat32(o, L[i], true); dv.setFloat32(o + 4, R[i], true); }
    parts.push(u); if (onFrac) await onFrac(e / n);
  }
  return parts;
}

// ---------------------------------------------------------------- Ogg Opus (RFC 7845)
let OGG_T = null;
function oggCrc(u) {
  if (!OGG_T) { OGG_T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i << 24; for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; OGG_T[i] = r >>> 0; } }
  let c = 0; for (let i = 0; i < u.length; i++) c = ((c << 8) ^ OGG_T[((c >>> 24) ^ u[i]) & 255]) >>> 0; return c;
}
function oggPage(packets, { granule, serial, seq, bos = false, eos = false }) {
  const segs = []; for (const p of packets) { let n = p.length; while (n >= 255) { segs.push(255); n -= 255; } segs.push(n); }
  const body = packets.reduce((a, p) => a + p.length, 0), u = new Uint8Array(27 + segs.length + body), v = new DataView(u.buffer);
  u.set([79, 103, 103, 83], 0); u[5] = (bos ? 2 : 0) | (eos ? 4 : 0);
  v.setUint32(6, granule % 4294967296, true); v.setUint32(10, Math.floor(granule / 4294967296), true); v.setUint32(14, serial, true); v.setUint32(18, seq, true);
  u[26] = segs.length; u.set(segs, 27); let o = 27 + segs.length; for (const p of packets) { u.set(p, o); o += p.length; }
  v.setUint32(22, oggCrc(u), true); return u;
}
export async function opusSupported(bitrate = 128000) {
  if (!globalThis.AudioEncoder) return false;
  try { return !!(await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate })).supported; } catch { return false; }
}
export async function opusOggParts({ L, R, rate }, { bitrate = 128000, title = '' } = {}, onFrac = null) {
  if (rate !== 48000) throw new Error('opus export needs 48 kHz');
  const packets = []; let head = null, err = null;
  const enc = new AudioEncoder({ output: (c, meta) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); packets.push({ d, dur: Math.round((c.duration || 20000) * 48 / 1000) }); const ds = meta?.decoderConfig?.description; if (ds && !head) head = new Uint8Array(ds.buffer ? ds.buffer.slice(ds.byteOffset || 0, (ds.byteOffset || 0) + ds.byteLength) : ds); }, error: (e) => { err = e; } });
  enc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate });
  const n = L.length, F = 48000;
  for (let s = 0; s < n; s += F) {
    if (err) throw err;
    const m = Math.min(F, n - s), pl = new Float32Array(2 * m); pl.set(L.subarray(s, s + m), 0); pl.set(R.subarray(s, s + m), m);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(s * 1e6 / 48000), data: pl });
    enc.encode(ad); ad.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
    if (onFrac) await onFrac(0.95 * (s + m) / n);
  }
  await enc.flush(); enc.close(); if (err) throw err;
  let preSkip = 312;
  if (head && head.length >= 19 && String.fromCharCode(...head.subarray(0, 8)) === 'OpusHead') preSkip = head[10] | (head[11] << 8);
  const oh = new Uint8Array(19), ov = new DataView(oh.buffer); oh.set([...'OpusHead'].map((c) => c.charCodeAt(0))); oh[8] = 1; oh[9] = 2; ov.setUint16(10, preSkip, true); ov.setUint32(12, 48000, true);
  const te = new TextEncoder(), vendor = te.encode('thesaurus-musicae-sacrae WebCodecs'), cm = title ? [te.encode('TITLE=' + title)] : [];
  const tl = 8 + 4 + vendor.length + 4 + cm.reduce((a, c) => a + 4 + c.length, 0), tags = new Uint8Array(tl), tv = new DataView(tags.buffer);
  tags.set([...'OpusTags'].map((c) => c.charCodeAt(0))); tv.setUint32(8, vendor.length, true); tags.set(vendor, 12); let o = 12 + vendor.length; tv.setUint32(o, cm.length, true); o += 4; for (const c of cm) { tv.setUint32(o, c.length, true); tags.set(c, o + 4); o += 4 + c.length; }
  const serial = (Math.random() * 4294967295) >>> 0, out = [oggPage([oh], { granule: 0, serial, seq: 0, bos: true }), oggPage([tags], { granule: 0, serial, seq: 1 })];
  let seq = 2, gran = preSkip, page = [], segs = 0;
  const end = preSkip + n;
  for (let i = 0; i < packets.length; i++) {
    const p = packets[i], ns = Math.floor(p.d.length / 255) + 1;
    if (segs + ns > 255 || page.reduce((a, q) => a + q.length, 0) > 48000) { out.push(oggPage(page, { granule: Math.min(gran, end), serial, seq: seq++ })); page = []; segs = 0; }
    page.push(p.d); segs += ns; gran += p.dur;
  }
  out.push(oggPage(page, { granule: end, serial, seq: seq++, eos: true }));
  if (onFrac) await onFrac(1);
  return out;
}

// ---------------------------------------------------------------- zip (STORE)
let CRC_T = null;
export function crc32(u, c = 0) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i; for (let j = 0; j < 8; j++) r = r & 1 ? (r >>> 1) ^ 0xedb88320 : r >>> 1; CRC_T[i] = r >>> 0; } }
  c = ~c >>> 0; for (let i = 0; i < u.length; i++) c = (c >>> 8) ^ CRC_T[(c ^ u[i]) & 255]; return ~c >>> 0;
}
export function partsInfo(parts) { let crc = 0, size = 0; for (const p of parts) { crc = crc32(p, crc); size += p.length; } return { crc, size }; }
// files: [{ name, data: Blob | Uint8Array[], crc, size }] -> array for new Blob(...). Sizes must stay < 4 GiB (no zip64).
export function zipParts(files, date = new Date()) {
  const te = new TextEncoder(), out = [], cd = []; let off = 0;
  const dt = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff, dd = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
  for (const fl of files) {
    const name = te.encode(fl.name), lh = new Uint8Array(30 + name.length), v = new DataView(lh.buffer);
    if (fl.size >= 0xffffffff || off >= 0xffffffff) throw new Error('zip too large (no zip64)');
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, dt, true); v.setUint16(12, dd, true);
    v.setUint32(14, fl.crc, true); v.setUint32(18, fl.size, true); v.setUint32(22, fl.size, true); v.setUint16(26, name.length, true); lh.set(name, 30);
    const c = new Uint8Array(46 + name.length), w = new DataView(c.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(12, dt, true); w.setUint16(14, dd, true);
    w.setUint32(16, fl.crc, true); w.setUint32(20, fl.size, true); w.setUint32(24, fl.size, true); w.setUint16(28, name.length, true); w.setUint32(42, off, true); c.set(name, 46);
    cd.push(c); out.push(lh); if (Array.isArray(fl.data)) out.push(...fl.data); else out.push(fl.data); off += lh.length + fl.size;
  }
  const cdSize = cd.reduce((a, c) => a + c.length, 0), e = new Uint8Array(22), ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
  return [...out, ...cd, e];
}

export const FORMAT_INFO = {
  wav16: { ext: 'wav', type: 'audio/wav', label: 'WAV 16-bit' },
  wav32f: { ext: 'wav', type: 'audio/wav', label: 'WAV 32-bit float (exact mix)' },
  opus: { ext: 'opus', type: 'audio/ogg; codecs=opus', label: 'Opus (Ogg)' },
};
export async function formats() { return { wav16: true, wav32f: true, opus: await opusSupported(), aac: false }; }
export async function encodeParts(last, format, opts = {}, onFrac = null) {
  if (format === 'wav16') return wavParts16(last, onFrac);
  if (format === 'wav32f') return wavPartsF32(last, onFrac);
  if (format === 'opus') { if (!(await opusSupported(opts.bitrate))) throw new Error('this browser cannot encode Opus (no WebCodecs AudioEncoder opus)'); return opusOggParts(last, opts, onFrac); }
  throw new Error('unknown format ' + format);
}
