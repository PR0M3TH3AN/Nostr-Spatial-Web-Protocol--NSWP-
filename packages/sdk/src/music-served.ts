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
 *
 * Handed to a player (`PartTaker`, a `Choir`), each part is held as it came, checked, and grows as its pieces come
 * (`WebmPart`): it is decoded a window at a time as it is played, never whole. Handed to a function, as before, each is
 * decoded: its opening so far, then whole.
 */
import { madePartSoFar, nextPart, parseMadeParts, type MadePart, type MadeParts } from "@nswp/core";
import { keep, recall } from "./music-keep.js";
import { decodeAt, SamplesPart, WebmPart, type HeldPart, type PartTaker } from "./music-windows.js";

/** A part handed on as samples: its singer, the music so far from the work's second 0, its rate, and whether it is only its opening. */
export type OnPartSamples = (singer: string, samples: Float32Array, rate: number, early?: boolean) => void;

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

/**
 * A work's list of the parts its world serves made (`music/<work>/parts.json`), asked for now: for a world to ask for
 * it beside the work's performance, and hand on as `list` (`fetchServedParts`) or `servedList` (`makeSingerParts`,
 * `makeParts`), which then ask for no list of their own. Asked for only when they are called, the list waits for the
 * performance to come first, and the first parts wait for the list: on a phone's link the Messiah's first parts were
 * asked for 1.2–1.4 s after a tap, a carol's 0.07 s (the worlds session, 2026-12-09). Resolves with the list, or null
 * where the world serves none, it doesn't read, or `signal` is aborted; never rejects.
 */
export function askServedList(workBase: string, o: { fetch?: typeof fetch; signal?: AbortSignal } = {}): Promise<MadeParts | null> {
  const get = o.fetch ?? fetch;
  const base = new URL(workBase, globalThis.location?.href ?? "http://localhost/");
  return (async () => {
    try {
      if (o.signal?.aborted) return null;
      const res = await get(new URL("parts.json", base).href, { cache: "no-cache", ...(o.signal ? { signal: o.signal } : {}) });
      if (!res.ok) return null;
      const read = parseMadeParts(await res.json());
      return read.ok ? read.value : null;
    } catch {
      return null;
    }
  })();
}

/**
 * How long before something is wanted to ask for it, in seconds: for a programme, how long before the work playing ends
 * to ask for the next work's parts. At least `least`; more where the link is slow: one and a half times what `bytes`
 * take at `bytesPerSecond` (measured from a work's own fetch: `MakeProgress.fetchedBytes` over the time it took). With
 * nothing measured, or nothing to fetch, `least`.
 */
export function leadFor(bytes: number, bytesPerSecond: number | null | undefined, least = 60): number {
  if (!(bytes > 0) || !bytesPerSecond || !(bytesPerSecond > 0) || !Number.isFinite(bytesPerSecond)) return least;
  return Math.max(least, (1.5 * bytes) / bytesPerSecond);
}

/** The bytes of a parts list's parts, of one kind where asked (a singer's, or an instrument's), as the world serves them. */
export function servedBytes(list: MadeParts | null | undefined, kind?: "singer" | "instrument"): number {
  let n = 0;
  for (const p of list?.parts ?? []) if (!kind || (p.kind ?? "singer") === kind) n += p.bytes;
  return n;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array<ArrayBuffer>) => hex(await crypto.subtle.digest("SHA-256", b));
/** Whether this browser decodes a part's file so far: false once one didn't (then every part here waits for its whole file). */
let decodesSoFar = true;

/**
 * A part pinned in pieces, read as it comes. Each piece is checked against its pin as it completes; then `checked` is
 * told the file's bytes checked so far (`file`, filled as it comes). Resolves with the whole file, checked against each
 * piece's pin; rejects where a piece isn't as pinned or there are more bytes than pinned.
 */
async function readInPieces(res: Response, p: MadePart & { pieces: NonNullable<MadePart["pieces"]> }, told: (file: Uint8Array<ArrayBuffer>, checked: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const file = new Uint8Array(p.bytes);
  const reader = res.body!.getReader();
  let have = 0;
  let checked = 0;
  let piece = 0;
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
      if (grew && checked < p.bytes) told(file, checked);
    }
  } catch (e) {
    void reader.cancel().catch(() => {});
    throw e;
  }
  if (have !== p.bytes || checked !== p.bytes) throw new Error("not the file its pin names");
  return file;
}

/**
 * A part's file so far decoded and handed to `early` as its checked bytes grow (one decode at a time, the newest checked
 * bytes each time; none once the whole file has come): for a function given samples.
 */
function openingsDecoded(early: (samples: Float32Array) => void): { told: (file: Uint8Array<ArrayBuffer>, checked: number) => void; whole: () => void } {
  let checked = 0;
  let all = false;
  let file: Uint8Array<ArrayBuffer> | null = null;
  let decoding = false;
  let decodedTo = 0;
  const decodeNewest = async (): Promise<void> => {
    if (decoding || !decodesSoFar) return;
    decoding = true;
    try {
      while (decodedTo < checked && !all && file && decodesSoFar) {
        const upTo = checked;
        const soFar = madePartSoFar(file.subarray(0, upTo));
        if (!soFar) {
          decodesSoFar = false;
          break;
        }
        try {
          const samples = await decode(soFar.buffer as ArrayBuffer);
          // The whole file may have come while this decoded: it is handed on by then, and this is older.
          if (!all) early(samples);
        } catch {
          decodesSoFar = false;
        }
        decodedTo = upTo;
      }
    } finally {
      decoding = false;
    }
  };
  return {
    told: (f, upTo) => {
      file = f;
      checked = upTo;
      void decodeNewest();
    },
    whole: () => {
      all = true;
    },
  };
}

/** A part's bytes to samples, by Web Audio at 48 kHz, its own rate. */
async function decode(bytes: ArrayBuffer): Promise<Float32Array> {
  return (await decodeAt(bytes.slice(0), 48000)).getChannelData(0);
}

/**
 * Whether this browser decodes a made part a window at a time (`WebmPart`): tried on a part's first window until one
 * does. Where none does, each part is held decoded whole, as before.
 */
let windowsDecode = false;
async function decodesWindows(part: WebmPart): Promise<boolean> {
  if (windowsDecode) return true;
  try {
    windowsDecode = (await part.decodeAsIs(0, 48000)).buffer.length > 0;
  } catch {
    /* not here */
  }
  return windowsDecode;
}

/** A served part's checked bytes as a player holds them: as they came, where this browser decodes them a window at a time. */
async function heldOf(file: Uint8Array<ArrayBuffer>, upTo: number, whole: boolean): Promise<HeldPart | null> {
  let part: WebmPart | null = null;
  try {
    part = new WebmPart(file, upTo, whole);
  } catch {
    /* not as `nswp music make` writes: decoded whole below */
  }
  if (part && (await decodesWindows(part))) return part;
  return whole ? new SamplesPart(await decode(file.subarray(0, upTo).slice().buffer), 48000) : null;
}

/**
 * Hands each served part of the work at `workBase` (its folder, ending "/") to `onPart` as it comes: a player (`Choir`:
 * its `usePart`), which holds each as it came and decodes it a window at a time; or a function, given samples. A part
 * pinned in pieces is handed on first as its opening (to a player, held as it came and growing as the rest is checked;
 * to a function, `early` true: the music so far, checked, from the work's second 0, longer each time), then whole; a part that fails after its opening was handed on is in `failed`, and is made on the device
 * like any other. Resolves once every listed part came or failed; never rejects. `distance` says how far each singer is from the visitor now, by its id.
 * `kind`: only the singers' parts, or only the instruments'; left out, every part listed. `onOpenings` is called once,
 * when each part of the first round has handed something on (its opening, or its whole file) or failed, so other
 * fetches can wait behind a first chord: at once where there is nothing to fetch, and at the latest as this resolves.
 * `signal`: once aborted, nothing more is fetched (a fetch on its way is aborted with it) and nothing more is handed
 * on, and it resolves with what came before. `list`: the work's parts list asked for already (`askServedList`), so
 * none is asked for here.
 */
export async function fetchServedParts(
  workBase: string,
  onPart: PartTaker | OnPartSamples,
  o: { distance?: (singer: string) => number; atOnce?: number; onEach?: (r: ServedResult) => void; onOpenings?: () => void; fetch?: typeof fetch; kind?: "singer" | "instrument"; signal?: AbortSignal; list?: Promise<MadeParts | null> } = {},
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
  onPart: PartTaker | OnPartSamples,
  o: { distance?: (singer: string) => number; atOnce?: number; onEach?: (r: ServedResult) => void; fetch?: typeof fetch; kind?: "singer" | "instrument"; signal?: AbortSignal; list?: Promise<MadeParts | null> },
  openings: () => void,
): Promise<ServedResult> {
  const r: ServedResult = { listed: false, total: 0, got: new Set(), fromKept: 0, fetchedBytes: 0, keptBytes: 0, keptHere: true, failed: [], begunEarly: new Set() };
  const get = o.fetch ?? fetch;
  // Aborted: no more fetched, and nothing more handed on. A fetch on its way is aborted with it.
  const signal = o.signal;
  const asked = signal ? { signal } : {};
  const halt = () => {
    if (signal?.aborted) throw signal.reason ?? new Error("aborted");
  };
  const base = new URL(workBase, globalThis.location?.href ?? "http://localhost/");
  if (signal?.aborted) return r;
  // The list asked for already (beside the work's performance), else now.
  const list = await (o.list ?? askServedList(workBase, { fetch: get, ...asked }));
  if (!list || signal?.aborted) return r;
  // Only the singers', or only the instruments', where asked: a parts.json may list both.
  const parts: MadePart[] = o.kind ? list.parts.filter((p) => (p.kind ?? "singer") === o.kind) : list.parts;
  r.listed = true;
  r.total = parts.length;
  const tell = () => o.onEach?.({ ...r, got: new Set(r.got), failed: [...r.failed], begunEarly: new Set(r.begunEarly) });
  const taker = typeof onPart === "function" ? null : onPart;
  const samplesTo = typeof onPart === "function" ? onPart : null;

  // What this browser kept of them first: a second visit has every voice at once.
  const left: MadePart[] = [];
  for (const p of parts) {
    const kept = await recall(`served:${p.sha256}`);
    if (signal?.aborted) return r;
    if (kept && kept.codec === "webm") {
      try {
        if (taker) {
          const held = await heldOf(new Uint8Array(kept.data), kept.data.byteLength, true);
          if (!held) throw new Error("won't decode here");
          if (signal?.aborted) return r;
          taker.usePart(p.singer, held);
        } else {
          const samples = await decode(kept.data);
          if (signal?.aborted) return r;
          samplesTo!(p.singer, samples, 48000);
        }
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
      if (signal?.aborted) return;
      const p = nextPart(left, begun, o.distance);
      if (!p) return;
      left.splice(left.indexOf(p), 1);
      begun.push(p);
      if (first.size < round) first.add(p.singer);
      try {
        const res = await get(new URL(p.file, base).href, asked);
        if (!res.ok) throw new Error(`the world answered ${res.status}`);
        const pieces = p.pieces;
        const opened = () => {
          r.begunEarly.add(p.singer);
          heardFrom(p.singer);
          tell();
        };
        // To a player: held from its first checked piece, growing as each is checked (one hand-over; a player plays on).
        let held: HeldPart | null = null;
        let holding: Promise<void> = Promise.resolve();
        const toPlayer = (file: Uint8Array<ArrayBuffer>, checked: number) => {
          holding = holding.then(async () => {
            if (signal?.aborted) return;
            if (held instanceof WebmPart) return held.grow(checked, false);
            if (held) return;
            held = await heldOf(file, checked, false);
            if (!held || signal?.aborted) return;
            taker!.usePart(p.singer, held);
            opened();
          });
        };
        const toFunction = samplesTo
          ? openingsDecoded((samples) => {
              if (signal?.aborted) return;
              samplesTo(p.singer, samples, 48000, true);
              opened();
            })
          : null;
        const bytes: Uint8Array<ArrayBuffer> =
          pieces && pieces.length > 1 && res.body && decodesSoFar
            ? await readInPieces(res, { ...p, pieces }, taker ? toPlayer : toFunction!.told)
            : new Uint8Array(await res.arrayBuffer());
        toFunction?.whole();
        if (bytes.byteLength !== p.bytes || (await sha256(bytes)) !== p.sha256) throw new Error("not the file its pin names");
        let frames = 0;
        if (taker) {
          await holding;
          halt();
          const was = held as HeldPart | null;
          if (was instanceof WebmPart) was.grow(p.bytes, true);
          else {
            held = await heldOf(bytes, p.bytes, true);
            if (!held) throw new Error("won't decode here");
          }
          halt();
          taker.usePart(p.singer, held!);
        } else {
          const samples = await decode(bytes.buffer);
          halt();
          frames = samples.length;
          samplesTo!(p.singer, samples, 48000);
        }
        heardFrom(p.singer);
        r.got.add(p.singer);
        r.fetchedBytes += bytes.byteLength;
        // Its length in samples where it was decoded whole (a player's isn't: unused for a part kept as served).
        const ok = await keep(`served:${p.sha256}`, { codec: "webm", rate: 48000, frames, data: bytes.buffer });
        r.keptHere &&= ok;
        if (ok) r.keptBytes += bytes.byteLength;
      } catch (e) {
        // Stopped, not failed: nothing to make in its place.
        if (signal?.aborted) return;
        r.failed.push({ singer: p.singer, why: e instanceof Error ? e.message : String(e) });
        heardFrom(p.singer);
      }
      tell();
    }
  };
  await Promise.all(Array.from({ length: atOnce }, one));
  return r;
}
