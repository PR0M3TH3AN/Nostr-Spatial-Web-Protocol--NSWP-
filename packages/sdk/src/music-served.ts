/**
 * A work's singers' parts as its world serves them, made once by its builder (`nswp music make`; protocol/18-performances.md,
 * "Parts a world serves made"): `music/<work>/parts.json` lists each part's file with its SHA-256, and each file is WebM
 * holding Opus, which every browser we serve decodes with Web Audio's own `decodeAudioData`. A visitor hears the choir's
 * own voices as soon as each file comes, in place of waiting while their device makes it.
 *
 * Fetched a few at once, one voice of each section first (so a whole chord comes soonest), the nearest to the visitor
 * first where a world says how near each singer is, asked again before each fetch. Where parts.json pins a part in
 * pieces, it is read as it comes: each piece is checked against its own pin, and the file so far is decoded and handed
 * on, so the choir sings from a part's opening while the rest comes (never a byte before it is checked). Otherwise
 * each file is checked whole before it is used. Each is kept on the device as it came (by its hash) once the whole file
 * is checked, so a second visit fetches nothing. A part that can't be had, or isn't as pinned, or won't decode here is
 * left to be made on this device, as in a world without made parts.
 */
import { madePartSoFar, nextPart, parseMadeParts, type MadePart } from "@nswp/core";
import { keep, recall } from "./music-keep.js";

/**
 * Files fetched at once, at least: enough to fill a phone's connection. The first round is one of every section at once
 * (up to `SERVED_AT_ONCE_MOST`), so a whole chord never waits on another part's whole file.
 */
export const SERVED_AT_ONCE = 3;
/** The most fetched at once, however many sections a work has. */
export const SERVED_AT_ONCE_MOST = 6;

export interface ServedResult {
  /** Whether the world serves made parts for this work (a parts.json that reads). */
  listed: boolean;
  /** How many parts it lists. */
  total: number;
  /** The singers whose parts came, from the world or from what this browser kept of it. */
  got: Set<string>;
  /** Of those, how many were read from what this browser kept. */
  fromKept: number;
  /** Bytes fetched now, and kept here. */
  fetchedBytes: number;
  keptBytes: number;
  /** False once the browser refused to keep a part: it is fetched again next visit. */
  keptHere: boolean;
  /** Each part that couldn't be used, and why (it is made on the device instead). */
  failed: { singer: string; why: string }[];
  /** The singers whose opening was handed on before their whole file came (their parts pinned in pieces). */
  begunEarly: Set<string>;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array<ArrayBuffer>) => hex(await crypto.subtle.digest("SHA-256", b));
/** Whether this browser decodes a part's file so far: false once one didn't (then every part here waits for its whole file). */
let decodesSoFar = true;

/**
 * A part pinned in pieces, read as it comes. Each piece is checked against its pin as it completes; then the file so
 * far is decoded and handed to `early` (one decode at a time, the newest checked bytes each time). Resolves with the
 * whole file, checked against each piece's pin; rejects where a piece isn't as pinned or there are more bytes than pinned.
 */
async function readInPieces(res: Response, p: MadePart & { pieces: NonNullable<MadePart["pieces"]> }, early: (samples: Float32Array) => void): Promise<Uint8Array<ArrayBuffer>> {
  const file = new Uint8Array(p.bytes);
  const reader = res.body!.getReader();
  let have = 0;
  let checked = 0;
  let piece = 0;
  let decoding = false;
  let decodedTo = 0;
  const decodeNewest = async (): Promise<void> => {
    if (decoding || !decodesSoFar) return;
    decoding = true;
    try {
      while (decodedTo < checked && checked < p.bytes && decodesSoFar) {
        const upTo = checked;
        const soFar = madePartSoFar(file.subarray(0, upTo));
        if (!soFar) {
          decodesSoFar = false;
          break;
        }
        try {
          const samples = await decode(soFar.buffer as ArrayBuffer);
          // The whole file may have come while this decoded: it is handed on by then, and this is older.
          if (checked < p.bytes) early(samples);
        } catch {
          decodesSoFar = false;
        }
        decodedTo = upTo;
      }
    } finally {
      decoding = false;
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (have + value.byteLength > p.bytes) throw new Error("not the file its pin names");
      file.set(value, have);
      have += value.byteLength;
      let grew = false;
      while (piece < p.pieces.length && have >= checked + p.pieces[piece]!.bytes) {
        const end = checked + p.pieces[piece]!.bytes;
        if ((await sha256(file.slice(checked, end))) !== p.pieces[piece]!.sha256) throw new Error("not the file its pin names");
        checked = end;
        piece++;
        grew = true;
      }
      if (grew && checked < p.bytes) void decodeNewest();
    }
  } catch (e) {
    void reader.cancel().catch(() => {});
    throw e;
  }
  if (have !== p.bytes || checked !== p.bytes) throw new Error("not the file its pin names");
  return file;
}

/** A part's bytes to samples, by Web Audio at 48 kHz, its own rate. */
async function decode(bytes: ArrayBuffer): Promise<Float32Array> {
  const Offline = globalThis.OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Offline) throw new Error("no Web Audio here");
  const ctx = new Offline(1, 1, 48000);
  const b = await new Promise<AudioBuffer>((ok, no) => {
    const p = ctx.decodeAudioData(bytes.slice(0), ok, no);
    if (p && typeof (p as Promise<AudioBuffer>).then === "function") (p as Promise<AudioBuffer>).then(ok, no);
  });
  return b.getChannelData(0);
}

/**
 * Hands each served part of the work at `workBase` (its folder, ending "/") to `onPart` as it comes. A part pinned in
 * pieces is handed on first as its opening (`early` true: the music so far, checked, from the work's second 0, longer
 * each time), then whole; a part that fails after its opening was handed on is in `failed`, and is made on the device
 * like any other. Resolves once every listed part came or failed; never rejects. `distance` says how far each singer is from the visitor now, by its id.
 * `kind`: only the singers' parts, or only the instruments'; left out, every part listed. `onOpenings` is called once,
 * when each part of the first round has handed something on (its opening, or its whole file) or failed, so other
 * fetches can wait behind a first chord: at once where there is nothing to fetch, and at the latest as this resolves.
 */
export async function fetchServedParts(
  workBase: string,
  onPart: (singer: string, samples: Float32Array, rate: number, early?: boolean) => void,
  o: { distance?: (singer: string) => number; atOnce?: number; onEach?: (r: ServedResult) => void; onOpenings?: () => void; fetch?: typeof fetch; kind?: "singer" | "instrument" } = {},
): Promise<ServedResult> {
  let opened = false;
  const openings = () => {
    if (opened) return;
    opened = true;
    o.onOpenings?.();
  };
  const r = await fetchAll(workBase, onPart, o, openings);
  openings();
  return r;
}

async function fetchAll(
  workBase: string,
  onPart: (singer: string, samples: Float32Array, rate: number, early?: boolean) => void,
  o: { distance?: (singer: string) => number; atOnce?: number; onEach?: (r: ServedResult) => void; fetch?: typeof fetch; kind?: "singer" | "instrument" },
  openings: () => void,
): Promise<ServedResult> {
  const r: ServedResult = { listed: false, total: 0, got: new Set(), fromKept: 0, fetchedBytes: 0, keptBytes: 0, keptHere: true, failed: [], begunEarly: new Set() };
  const get = o.fetch ?? fetch;
  const base = new URL(workBase, globalThis.location?.href ?? "http://localhost/");
  let parts: MadePart[];
  try {
    const res = await get(new URL("parts.json", base).href, { cache: "no-cache" });
    if (!res.ok) return r;
    const read = parseMadeParts(await res.json());
    if (!read.ok) return r;
    // Only the singers', or only the instruments', where asked: a parts.json may list both.
    parts = o.kind ? read.value.parts.filter((p) => (p.kind ?? "singer") === o.kind) : read.value.parts;
  } catch {
    return r;
  }
  r.listed = true;
  r.total = parts.length;
  const tell = () => o.onEach?.({ ...r, got: new Set(r.got), failed: [...r.failed], begunEarly: new Set(r.begunEarly) });

  // What this browser kept of them first: a second visit has every voice at once.
  const left: MadePart[] = [];
  for (const p of parts) {
    const kept = await recall(`served:${p.sha256}`);
    if (kept && kept.codec === "webm") {
      try {
        onPart(p.singer, await decode(kept.data), 48000);
        r.got.add(p.singer);
        r.fromKept++;
        r.keptBytes += kept.data.byteLength;
        tell();
        continue;
      } catch {
        /* fetched again below */
      }
    }
    left.push(p);
  }

  const begun: MadePart[] = parts.filter((p) => r.got.has(p.singer));
  const sections = new Set(left.map((p) => p.section)).size;
  const atOnce = Math.max(1, o.atOnce ?? Math.min(SERVED_AT_ONCE_MOST, Math.max(SERVED_AT_ONCE, sections)));
  // The first round: the first `atOnce` begun. Once each has handed something on, or failed, the openings are in.
  const round = Math.min(atOnce, left.length);
  const first = new Set<string>();
  const heard = new Set<string>();
  const heardFrom = (singer: string) => {
    if (!first.has(singer) || heard.has(singer)) return;
    heard.add(singer);
    if (heard.size === round) openings();
  };
  if (!round) openings();
  const one = async (): Promise<void> => {
    for (;;) {
      const p = nextPart(left, begun, o.distance);
      if (!p) return;
      left.splice(left.indexOf(p), 1);
      begun.push(p);
      if (first.size < round) first.add(p.singer);
      try {
        const res = await get(new URL(p.file, base).href);
        if (!res.ok) throw new Error(`the world answered ${res.status}`);
        const pieces = p.pieces;
        const bytes: ArrayBuffer =
          pieces && pieces.length > 1 && res.body && decodesSoFar
            ? (
                await readInPieces(res, { ...p, pieces }, (samples) => {
                  r.begunEarly.add(p.singer);
                  onPart(p.singer, samples, 48000, true);
                  heardFrom(p.singer);
                  tell();
                })
              ).buffer
            : await res.arrayBuffer();
        if (bytes.byteLength !== p.bytes || (await sha256(new Uint8Array(bytes))) !== p.sha256) throw new Error("not the file its pin names");
        const samples = await decode(bytes);
        onPart(p.singer, samples, 48000);
        heardFrom(p.singer);
        r.got.add(p.singer);
        r.fetchedBytes += bytes.byteLength;
        const ok = await keep(`served:${p.sha256}`, { codec: "webm", rate: 48000, frames: samples.length, data: bytes });
        r.keptHere &&= ok;
        if (ok) r.keptBytes += bytes.byteLength;
      } catch (e) {
        r.failed.push({ singer: p.singer, why: e instanceof Error ? e.message : String(e) });
        heardFrom(p.singer);
      }
      tell();
    }
  };
  await Promise.all(Array.from({ length: atOnce }, one));
  return r;
}
