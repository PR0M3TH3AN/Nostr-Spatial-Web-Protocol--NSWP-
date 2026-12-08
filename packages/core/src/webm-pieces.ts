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
