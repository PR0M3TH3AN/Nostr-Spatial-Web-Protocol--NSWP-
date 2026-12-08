/**
 * Opus packets, as a browser's WebCodecs `AudioEncoder` hands them out, into one WebM file (Matroska's subset for the
 * web): what `nswp music make` writes for each singer, and what every browser we serve decodes with Web Audio's own
 * `decodeAudioData`. Only what that needs: the header, the one audio track (with its Opus head, codec delay and
 * pre-roll, so a decoder trims the encoder's own delay and a part starts at the work's second 0), its length, and the
 * packets in clusters of at most five seconds. A visitor's device writes a part it made itself the same way, to hold
 * it small while it plays (SDK `music-windows.ts`). No cues: a player reads its clusters itself (`madePartIndex`) and decodes
 * them a few at a time (`madePartWindow`).
 */

/** One Opus packet: its start in microseconds from the work's second 0, and its bytes. */
export interface OpusPacket {
  timestamp: number;
  data: Uint8Array;
}

export interface OpusTrack {
  /** The Opus head (RFC 7845, "OpusHead"), as the encoder gave it; else one is written for mono at 48 kHz. */
  head?: Uint8Array | null;
  channels: number;
  rate: number;
  /** The part's length in samples at `rate`, for the file's stated duration. */
  frames: number;
  packets: OpusPacket[];
  /** Who wrote it, in the file's own header. */
  writer?: string;
}

/** Samples a libopus encoder delays its output by at 48 kHz (6.5 ms), where the encoder gave no head of its own. */
export const OPUS_PRE_SKIP = 312;
const CLUSTER_MS = 5000;

const concat = (parts: readonly Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** An element's size, in EBML's own variable-length form, as short as it can be. */
export function vint(n: number): Uint8Array {
  for (let len = 1; len <= 8; len++) {
    if (n < 2 ** (7 * len) - 1) {
      const out = new Uint8Array(len);
      let v = n;
      for (let i = len - 1; i >= 0; i--) {
        out[i] = v & 0xff;
        v = Math.floor(v / 256);
      }
      out[0]! |= 1 << (8 - len);
      return out;
    }
  }
  throw new Error("webm: an element too large");
}

const idBytes = (id: number): Uint8Array => {
  const out: number[] = [];
  for (let v = id; v > 0; v = Math.floor(v / 256)) out.unshift(v & 0xff);
  return Uint8Array.from(out);
};
const el = (id: number, ...body: Uint8Array[]): Uint8Array => {
  const data = concat(body);
  return concat([idBytes(id), vint(data.length), data]);
};
const uint = (id: number, n: number): Uint8Array => {
  const out: number[] = [];
  for (let v = n; v > 0 || !out.length; v = Math.floor(v / 256)) out.unshift(v & 0xff);
  return el(id, Uint8Array.from(out));
};
const float = (id: number, x: number): Uint8Array => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, x);
  return el(id, b);
};
const text = (id: number, s: string): Uint8Array => el(id, new TextEncoder().encode(s));

/** The Opus head for `channels` at `rate`: version 1, the usual pre-skip, no gain, one stream (mapping family 0). */
export function opusHead(channels: number, rate: number, preSkip = OPUS_PRE_SKIP): Uint8Array {
  const b = new Uint8Array(19);
  b.set(new TextEncoder().encode("OpusHead"), 0);
  const v = new DataView(b.buffer);
  v.setUint8(8, 1);
  v.setUint8(9, channels);
  v.setUint16(10, preSkip, true);
  v.setUint32(12, rate, true);
  v.setInt16(16, 0, true);
  v.setUint8(18, 0);
  return b;
}

/** The pre-skip an Opus head says, in samples at 48 kHz. */
export const preSkipOf = (head: Uint8Array): number => (head.length >= 12 && new TextDecoder().decode(head.subarray(0, 8)) === "OpusHead" ? head[10]! | (head[11]! << 8) : OPUS_PRE_SKIP);

/** The track as a WebM file. */
export function webmOpus(track: OpusTrack): Uint8Array {
  if (!track.packets.length) throw new Error("webm: a part with no packets");
  const head = track.head && track.head.length >= 19 ? track.head : opusHead(track.channels, track.rate);
  const codecDelayNs = Math.round((preSkipOf(head) / 48000) * 1e9);
  const ebml = el(0x1a45dfa3, uint(0x4286, 1), uint(0x42f7, 1), uint(0x42f2, 4), uint(0x42f3, 8), text(0x4282, "webm"), uint(0x4287, 4), uint(0x4285, 2));
  const info = el(0x1549a966, uint(0x2ad7b1, 1_000_000), text(0x4d80, "nswp"), text(0x5741, track.writer ?? "nswp music make"), float(0x4489, (track.frames / track.rate) * 1000));
  const audio = el(0xe1, float(0xb5, track.rate), uint(0x9f, track.channels));
  const entry = el(0xae, uint(0xd7, 1), uint(0x73c5, 1), uint(0x83, 2), text(0x86, "A_OPUS"), el(0x63a2, head), uint(0x56aa, codecDelayNs), uint(0x56bb, 80_000_000), audio);
  const tracks = el(0x1654ae6b, entry);
  const clusters: Uint8Array[] = [];
  let open: { at: number; blocks: Uint8Array[] } | null = null;
  const close = () => {
    if (open) clusters.push(el(0x1f43b675, uint(0xe7, open.at), ...open.blocks));
    open = null;
  };
  for (const p of track.packets) {
    const ms = Math.round(p.timestamp / 1000);
    if (!open || ms - open.at >= CLUSTER_MS) {
      close();
      open = { at: ms, blocks: [] };
    }
    const rel = ms - open.at;
    const hdr = new Uint8Array(4);
    hdr[0] = 0x81; // track 1
    new DataView(hdr.buffer).setInt16(1, rel);
    hdr[3] = 0x80; // a keyframe: every Opus packet stands alone
    open.blocks.push(el(0xa3, hdr, p.data));
  }
  close();
  return concat([ebml, el(0x18538067, info, tracks, ...clusters)]);
}
