/**
 * A made part in pieces (protocol/18-performances.md, "Parts a world serves made"): where `nswp music make` cuts a
 * part's WebM so a visitor's device can play its opening before the rest has come, and the file so far as a browser
 * decodes it.
 *
 * A piece ends only where a cluster ends (`webm-opus.ts` writes one every five seconds), so the file up to any piece's
 * end is the header and whole clusters. Its first piece holds the header and the first `MADE_PART_FIRST_PIECE_S`
 * seconds; each piece after it doubles the music so far, to the end. Each is pinned with its own SHA-256 in parts.json,
 * so nothing is played before it is checked.
 */

/** The first piece's music, in seconds: enough to begin on while the next comes. */
export const MADE_PART_FIRST_PIECE_S = 10;
/** The most pieces a part is cut into (doubling from 10 s, 4 hours is 12). */
export const MADE_PART_MOST_PIECES = 24;

const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const DURATION = 0x4489;
const CLUSTER = 0x1f43b675;
const CLUSTER_TIME = 0xe7;
const TIMESCALE = 0x2ad7b1;
/** A size EBML reads as "unknown": to the end of what there is. */
const UNKNOWN_SIZE = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];

interface Element {
  id: number;
  at: number;
  /** Where its body begins. */
  body: number;
  /** Where it ends: Infinity for an unknown size. */
  end: number;
}

/** An element at `at`, or null where its head runs past the bytes or isn't EBML. */
function element(b: Uint8Array, at: number): Element | null {
  const vint = (from: number, keepMarker: boolean): { v: number; len: number; unknown: boolean } | null => {
    const first = b[from];
    if (first === undefined || first === 0) return null;
    let len = 1;
    while (!(first & (0x80 >> (len - 1)))) len++;
    if (from + len > b.length) return null;
    const mask = 0xff >> len;
    let v = keepMarker ? first : first & mask;
    let unknown = (first & mask) === mask;
    for (let i = 1; i < len; i++) {
      v = v * 256 + b[from + i]!;
      if (b[from + i] !== 0xff) unknown = false;
    }
    return { v, len, unknown };
  };
  const id = vint(at, true);
  if (!id || id.len > 4) return null;
  const size = vint(at + id.len, false);
  if (!size) return null;
  const body = at + id.len + size.len;
  return { id: id.v, at, body, end: size.unknown ? Number.POSITIVE_INFINITY : body + size.v };
}

const uintOf = (b: Uint8Array, e: Element): number => {
  let v = 0;
  for (let i = e.body; i < e.end; i++) v = v * 256 + b[i]!;
  return v;
};

/** The file's EBML header, its Segment, and the Segment's children read so far (the last may be cut short). */
function segmentOf(b: Uint8Array): { segment: Element; children: Element[] } | null {
  const ebml = element(b, 0);
  if (!ebml || ebml.id !== 0x1a45dfa3 || !Number.isFinite(ebml.end)) return null;
  const segment = element(b, ebml.end);
  if (!segment || segment.id !== SEGMENT) return null;
  const children: Element[] = [];
  for (let at = segment.body; at < Math.min(b.length, segment.end); ) {
    const e = element(b, at);
    if (!e || !Number.isFinite(e.end)) break;
    children.push(e);
    at = e.end;
  }
  return { segment, children };
}

/**
 * Where to cut a part's file: the end of each piece, in bytes, the last the file's own end. The first piece ends with
 * the first cluster that reaches `firstSeconds`; each after it ends with the first cluster that reaches twice the music
 * before it. One piece (the whole file) where the file isn't the WebM `nswp music make` writes, or is too short to cut.
 */
export function madePartPieceEnds(file: Uint8Array, firstSeconds = MADE_PART_FIRST_PIECE_S): number[] {
  const read = segmentOf(file);
  if (!read || read.segment.end !== file.length) return [file.length];
  const info = read.children.find((e) => e.id === INFO);
  let scale = 1_000_000;
  if (info) {
    for (let at = info.body; at < info.end; ) {
      const e = element(file, at);
      if (!e || e.end > info.end) break;
      if (e.id === TIMESCALE) scale = uintOf(file, e) || scale;
      at = e.end;
    }
  }
  // Each cluster's start in seconds, read from its own time.
  const clusters: { end: number; start: number }[] = [];
  for (const c of read.children) {
    if (c.id !== CLUSTER) continue;
    const t = element(file, c.body);
    if (!t || t.id !== CLUSTER_TIME || t.end > c.end) return [file.length];
    clusters.push({ end: c.end, start: (uintOf(file, t) * scale) / 1e9 });
  }
  if (!clusters.length || read.children[read.children.length - 1]!.end !== file.length) return [file.length];
  const ends: number[] = [];
  let want = firstSeconds;
  for (let i = 0; i < clusters.length - 1; i++) {
    // The music up to this cluster's end is up to where the next one starts.
    const upTo = clusters[i + 1]!.start;
    if (upTo >= want && ends.length < MADE_PART_MOST_PIECES - 1) {
      ends.push(clusters[i]!.end);
      want = upTo * 2;
    }
  }
  ends.push(file.length);
  return ends;
}

/**
 * The file so far (its first bytes, ending where a piece ends) as a browser decodes it whole: the Segment's size said
 * unknown, so it ends where the bytes do, and the work's whole length left out, so a decoder gives only what is here.
 * Null where the bytes aren't the WebM `nswp music make` writes.
 */
export function madePartSoFar(head: Uint8Array): Uint8Array | null {
  const read = segmentOf(head);
  if (!read) return null;
  const info = read.children.find((e) => e.id === INFO);
  const parts: Uint8Array[] = [head.subarray(0, read.segment.at), Uint8Array.from([0x18, 0x53, 0x80, 0x67, ...UNKNOWN_SIZE])];
  let from = read.segment.body;
  if (info) {
    // Info again, without its Duration: its children as they were, under a size written in eight bytes.
    const kept: Uint8Array[] = [];
    for (let at = info.body; at < info.end; ) {
      const e = element(head, at);
      if (!e || e.end > info.end) return null;
      if (e.id !== DURATION) kept.push(head.subarray(e.at, e.end));
      at = e.end;
    }
    const size = kept.reduce((n, k) => n + k.length, 0);
    const sizeBytes = [0x01, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 7, v = size; i >= 1; i--, v = Math.floor(v / 256)) sizeBytes[i] = v & 0xff;
    parts.push(head.subarray(from, info.at), Uint8Array.from([0x15, 0x49, 0xa9, 0x66, ...sizeBytes]), ...kept);
    from = info.end;
  }
  parts.push(head.subarray(from));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** A made part's clusters so far, for decoding it a window at a time (`madePartWindow`). */
export interface MadePartIndex {
  /** The header a decoder needs before any cluster: the Segment's size unknown, the work's length left out. */
  header: Uint8Array;
  /** Each whole cluster so far: where its bytes are, and its start in milliseconds from the work's second 0. */
  clusters: { at: number; end: number; ms: number }[];
}

const SIMPLE_BLOCK = 0xa3;
/** How far on a part's first window is moved in time when it is decoded on its own (`madePartWindow`), in ms. */
export const FIRST_WINDOW_MOVE_MS = 5000;

/**
 * The header and whole clusters of a made part's first bytes (all of it, or its file so far, ending where a piece ends):
 * null where they aren't the WebM `nswp music make` writes (a cluster with no time of its own first, or a timescale
 * other than a millisecond's).
 */
export function madePartIndex(soFar: Uint8Array): MadePartIndex | null {
  const read = segmentOf(soFar);
  if (!read) return null;
  const info = read.children.find((e) => e.id === INFO);
  if (info) {
    for (let at = info.body; at < info.end; ) {
      const e = element(soFar, at);
      if (!e || e.end > info.end) return null;
      if (e.id === TIMESCALE && uintOf(soFar, e) !== 1_000_000) return null;
      at = e.end;
    }
  }
  const first = read.children.find((e) => e.id === CLUSTER);
  const headEnd = first ? first.at : (read.children[read.children.length - 1]?.end ?? read.segment.body);
  const header = madePartSoFar(soFar.subarray(0, headEnd));
  if (!header) return null;
  const clusters: MadePartIndex["clusters"] = [];
  for (const c of read.children) {
    if (c.id !== CLUSTER || c.end > soFar.length) continue;
    const t = element(soFar, c.body);
    if (!t || t.id !== CLUSTER_TIME || t.end > c.end) return null;
    clusters.push({ at: c.at, end: c.end, ms: uintOf(soFar, t) });
  }
  return { header, clusters };
}

const sized = (id: readonly number[], body: Uint8Array): Uint8Array => {
  const out = new Uint8Array(id.length + 8 + body.length);
  out.set(id, 0);
  out[id.length] = 0x01;
  for (let i = 7, v = body.length; i >= 1; i--, v = Math.floor(v / 256)) out[id.length + i] = v & 0xff;
  out.set(body, id.length + 8);
  return out;
};

/**
 * The blocks of a cluster from `fromMs` to before `toMs` (its own time), as a cluster of their own that starts at
 * `fromMs`, and `moveMs` later: a window's pre-roll or its last moment, or a whole cluster moved. Null where the cluster
 * holds anything but simple blocks.
 */
function partOfCluster(file: Uint8Array, c: { at: number; end: number; ms: number }, fromMs: number, toMs: number, moveMs = 0): Uint8Array | null {
  const top = element(file, c.at);
  if (!top) return null;
  const blocks: Uint8Array[] = [];
  for (let at = top.body; at < top.end; ) {
    const e = element(file, at);
    if (!e || e.end > top.end) return null;
    if (e.id === SIMPLE_BLOCK) {
      // Its track (one byte, track 1), then its time from the cluster's as a signed 16-bit number.
      if (file[e.body] !== 0x81) return null;
      const rel = (((file[e.body + 1]! << 8) | file[e.body + 2]!) << 16) >> 16;
      if (rel >= fromMs && rel < toMs) {
        const body = file.slice(e.body, e.end);
        const moved = rel - fromMs;
        body[1] = (moved >> 8) & 0xff;
        body[2] = moved & 0xff;
        blocks.push(sized([SIMPLE_BLOCK], body));
      }
    } else if (e.id !== CLUSTER_TIME) return null;
    at = e.end;
  }
  const t = c.ms + fromMs + moveMs;
  const time = Uint8Array.from([0xe7, 0x84, (t >>> 24) & 0xff, (t >>> 16) & 0xff, (t >>> 8) & 0xff, t & 0xff]);
  const body = new Uint8Array(time.length + blocks.reduce((n, b) => n + b.length, 0));
  body.set(time, 0);
  let at = time.length;
  for (const b of blocks) {
    body.set(b, at);
    at += b.length;
  }
  return sized([0x1f, 0x43, 0xb6, 0x75], body);
}

/**
 * Cluster `i` of a made part as a file a browser decodes on its own, sample for sample as the whole file decodes there:
 * the header, the last `preMs` of the cluster before it (Opus's decoder takes some music to settle, and the codec's
 * delay is trimmed from the file's first sample, so the decode begins `skip` seconds before cluster `i`), the cluster,
 * and the first `postMs` of the one after (the codec's delay ends a decode a few milliseconds short of its last
 * packet's end). The first window, at the part's own start, is moved `FIRST_WINDOW_MOVE_MS` on: Chrome trims the codec
 * delay as 7 ms where it is 6.5 at a file's time 0 only (NSWP-18), and so every window decodes alike there. Null where
 * the part isn't as `nswp music make` writes it.
 */
export function madePartWindow(file: Uint8Array, index: MadePartIndex, i: number, o: { preMs: number; postMs: number }): { bytes: Uint8Array; skip: number } | null {
  const c = index.clusters[i];
  if (!c) return null;
  const pieces: Uint8Array[] = [index.header];
  let skip = 0;
  const before = index.clusters[i - 1];
  if (before && o.preMs > 0) {
    const length = c.ms - before.ms;
    const from = Math.max(0, length - o.preMs);
    const pre = from === 0 ? file.subarray(before.at, before.end) : partOfCluster(file, before, from, length);
    if (!pre) return null;
    pieces.push(pre);
    skip = (length - from) / 1000;
  }
  const move = c.ms === 0 && skip === 0 ? FIRST_WINDOW_MOVE_MS : 0;
  const self = move ? partOfCluster(file, c, 0, Number.POSITIVE_INFINITY, move) : file.subarray(c.at, c.end);
  if (!self) return null;
  pieces.push(self);
  const after = index.clusters[i + 1];
  if (after && o.postMs > 0) {
    const post = partOfCluster(file, after, 0, o.postMs, move);
    if (!post) return null;
    pieces.push(post);
  }
  const bytes = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of pieces) {
    bytes.set(p, at);
    at += p.length;
  }
  return { bytes, skip };
}
