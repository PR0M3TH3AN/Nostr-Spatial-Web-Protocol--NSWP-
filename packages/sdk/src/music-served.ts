/**
 * A work's singers' parts as its world serves them, made once by its builder (`nswp music make`; protocol/18-performances.md,
 * "Parts a world serves made"): `music/<work>/parts.json` lists each part's file with its SHA-256, and each file is WebM
 * holding Opus, which every browser we serve decodes with Web Audio's own `decodeAudioData`. A visitor hears the choir's
 * own voices as soon as each file comes, in place of waiting while their device makes it.
 *
 * Fetched a few at once, one voice of each section first (so a whole chord comes soonest), the nearest to the visitor
 * first where a world says how near each singer is, asked again before each fetch. Each file is checked against its pin
 * before it is used, and kept on the device as it came (by its hash), so a second visit fetches nothing. A part that
 * can't be had, or isn't as pinned, or won't decode here is left to be made on this device, as in a world without
 * made parts.
 */
import { nextPart, parseMadeParts, type MadePart } from "@nswp/core";
import { keep, recall } from "./music-keep.js";

/** Files fetched at once: enough to fill a phone's connection, few enough that the first of each section comes first. */
export const SERVED_AT_ONCE = 3;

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
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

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
 * Hands each served part of the work at `workBase` (its folder, ending "/") to `onPart` as it comes. Resolves once every
 * listed part came or failed; never rejects. `distance` says how far each singer is from the visitor now, by its id.
 * `kind`: only the singers' parts, or only the instruments'; left out, every part listed.
 */
export async function fetchServedParts(
  workBase: string,
  onPart: (singer: string, samples: Float32Array, rate: number) => void,
  o: { distance?: (singer: string) => number; atOnce?: number; onEach?: (r: ServedResult) => void; fetch?: typeof fetch; kind?: "singer" | "instrument" } = {},
): Promise<ServedResult> {
  const r: ServedResult = { listed: false, total: 0, got: new Set(), fromKept: 0, fetchedBytes: 0, keptBytes: 0, keptHere: true, failed: [] };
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
  const tell = () => o.onEach?.({ ...r, got: new Set(r.got), failed: [...r.failed] });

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
  const one = async (): Promise<void> => {
    for (;;) {
      const p = nextPart(left, begun, o.distance);
      if (!p) return;
      left.splice(left.indexOf(p), 1);
      begun.push(p);
      try {
        const res = await get(new URL(p.file, base).href);
        if (!res.ok) throw new Error(`the world answered ${res.status}`);
        const bytes = await res.arrayBuffer();
        if (bytes.byteLength !== p.bytes || hex(await crypto.subtle.digest("SHA-256", bytes)) !== p.sha256) throw new Error("not the file its pin names");
        const samples = await decode(bytes);
        onPart(p.singer, samples, 48000);
        r.got.add(p.singer);
        r.fetchedBytes += bytes.byteLength;
        const ok = await keep(`served:${p.sha256}`, { codec: "webm", rate: 48000, frames: samples.length, data: bytes });
        r.keptHere &&= ok;
        if (ok) r.keptBytes += bytes.byteLength;
      } catch (e) {
        r.failed.push({ singer: p.singer, why: e instanceof Error ? e.message : String(e) });
      }
      tell();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, o.atOnce ?? SERVED_AT_ONCE) }, one));
  return r;
}
