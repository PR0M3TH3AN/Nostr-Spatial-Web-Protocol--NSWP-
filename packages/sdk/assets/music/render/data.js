// Decoder for the compact render data (render.json "format": 2 + data.json), written by tools/render_data.py.
// Lossless by construction: no rounding, numbers are the shortest float64 round-trip text; only the structure is
// packed. decodeData(manifest, data) returns exactly the objects the format-1 files parsed to (checked bitwise by
// tools/tests/js/render-data.mjs against the archive sources):
//   { choir, curves, events, singers: { <singer id>: object } }
// Packed forms (recursive):  {"$t":[keys],"c":[cols]} list of objects, {"$c":[cols]} list of equal-length lists,
// {"$d":[first,deltas...]} non-decreasing ints, {"$r":[value,count,...]} runs; singers per part {keys, shared, own}.
export function decode(x) {
  if (Array.isArray(x)) return x.map(decode);
  if (x === null || typeof x !== 'object') return x;
  if ('$t' in x) {
    const keys = x.$t, cols = x.c.map(decode), n = cols.length ? Math.min(...cols.map((c) => c.length)) : 0, out = new Array(n);
    for (let i = 0; i < n; i++) { const o = {}; for (let j = 0; j < keys.length; j++) o[keys[j]] = cols[j][i]; out[i] = o; }
    return out;
  }
  if ('$c' in x) {
    const cols = x.$c.map(decode), n = cols.length ? Math.min(...cols.map((c) => c.length)) : 0, out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = cols.map((c) => c[i]);
    return out;
  }
  if ('$d' in x) { const d = x.$d, out = new Array(d.length); let acc = 0; for (let i = 0; i < d.length; i++) { acc = i ? acc + d[i] : d[i]; out[i] = acc; } return out; }
  if ('$r' in x) { const r = x.$r, out = []; for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) out.push(r[i]); return out; }
  const o = {}; for (const k of Object.keys(x)) o[k] = decode(x[k]); return o;
}

export function decodeSingers(part) {
  const shared = {}; for (const k of Object.keys(part.shared)) shared[k] = decode(part.shared[k]);
  const out = {};
  for (const id of Object.keys(part.own)) { const own = part.own[id], o = {}; for (const k of part.keys) o[k] = k in shared ? structuredClone(shared[k]) : decode(own[k]); out[id] = o; }
  return out;
}

export function decodeData(manifest, data) {
  if (data?.format !== 2) throw new Error('data.json format ' + data?.format + ' not supported');
  const ch = manifest.choir, out = { choir: null, curves: null, events: null, singers: {} };
  if (ch) {
    out.choir = decode(data.choir); out.curves = decode(data.curves);
    for (const p of ch.parts) { const d = decodeSingers(data.singers[p.id]); for (const s of p.singers) { if (!d[s.id]) throw new Error('singer ' + s.id + ' not in data.json'); out.singers[s.id] = d[s.id]; } }
  }
  if (manifest.orchestra) out.events = decode(data.events);
  return out;
}
