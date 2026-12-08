/**
 * A work's singers' parts made once by the world's builder (`nswp music make`, protocol/18-performances.md, "Parts a
 * world serves made"), so a visitor hears the choir's own voices within seconds instead of waiting while their device
 * makes each one. Kept in `music/<work>/parts/`, one file a singer, and listed with each file's SHA-256 in
 * `music/<work>/parts.json`, beside the work's own `fetched.json`.
 *
 * Each file is WebM holding Opus, mono, 48 kHz: what every browser we serve decodes with Web Audio's own
 * `decodeAudioData` (Chrome, Edge, Firefox, and Safari from 17.4 on a Mac, an iPhone and an iPad). A device that can't
 * decode one, or gets a file that doesn't match its pin, makes that part itself, as a world without made parts does.
 */
import { Collector, isPlainObject, type Result } from "./result.js";
import { MADE_PART_MOST_PIECES } from "./webm-pieces.js";

export const MADE_PARTS_FORMAT = "nswp-made-parts/0.1";
/** The one way a part is served: WebM, Opus, mono, at the engine's own 48 kHz. */
export const MADE_PARTS_CODEC = { container: "webm", codec: "opus", channels: 1, rate: 48000 } as const;
/** The bit rate `nswp music make` uses unless told otherwise, and the range it takes. A voice at 48 kbit/s is about 0.6 MB a minute. */
export const MADE_PARTS_BITRATE = { usual: 48000, least: 24000, most: 128000 } as const;

/** One singer's made part, or one instrument's. */
export interface MadePart {
  /**
   * The singer, by the work's own id for them (render.json's), as the choir knows them; for an instrument, its part's
   * id (render.json's orchestra part), which is also its one player's.
   */
  singer: string;
  /** Their section (render.json's part: S, A, T, B…), so one voice of each can be fetched first; an instrument's own id. */
  section: string;
  /** An instrument's part (the organ, a violin): left out for a singer's. A kit from before reads it as a singer's. */
  kind?: "instrument";
  /** Its file, under the work's folder: `parts/<singer>.webm`. */
  file: string;
  bytes: number;
  sha256: string;
  /** Its length in seconds, from the work's second 0. */
  seconds: number;
  /**
   * The file in pieces, each pinned, in order, their sizes adding up to `bytes` (`madePartPieceEnds`: the header and the
   * first 10 s, then each doubling the music so far): a device plays the file so far as each piece comes and is checked,
   * never a byte before. Left out, the file is fetched and checked whole before it plays. A kit from before reads only
   * the whole file's pin.
   */
  pieces?: MadePartPiece[];
}

/** One piece of a made part's file: its size and SHA-256. */
export interface MadePartPiece {
  bytes: number;
  sha256: string;
}

export interface MadeParts {
  format: typeof MADE_PARTS_FORMAT;
  /** The work's id, as its folder is named. */
  work: string;
  container: "webm";
  codec: "opus";
  channels: 1;
  rate: 48000;
  /** Bits a second each part was made at. */
  bitrate: number;
  /**
   * What they were made from: the SHA-256 of the work's render.json and data.json (as its fetched.json pins them), and
   * in `engine` the SHA-256 of the pins of the files that make its parts and no others (its Chimera engine and the
   * library's files that run it; with an orchestra, FluidSynth's and the soundfonts it names: `madeEngineOf` in the
   * CLI). `nswp music check` says when any has changed since: the parts are then stale, and are made again with
   * `nswp music make`.
   */
  from: { render: string; data: string; engine: string };
  /** The kit that made them. */
  kit: string;
  /** In the order they are best fetched: the instruments (quick, and heard at once), then one of each section. */
  parts: MadePart[];
}

const SHA = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9_.-]{1,64}$/;

/** Reads a parts.json. Errors where a part can't be fetched and checked as it says; the player then makes every part itself. */
export function parseMadeParts(input: unknown): Result<MadeParts> {
  const c = new Collector();
  if (!isPlainObject(input)) {
    c.error("made_parts_not_object", "", "A parts.json is a JSON object.");
    return c.result(null as never);
  }
  if (input.format !== MADE_PARTS_FORMAT) c.error("format_unknown", "format", `A parts.json says "format": "${MADE_PARTS_FORMAT}".`);
  const work = typeof input.work === "string" && /^[a-z0-9-]{3,120}$/.test(input.work) ? input.work : "";
  if (!work) c.error("work_invalid", "work", "It names its work by the work's id, as the folder is named.");
  for (const [k, v] of Object.entries(MADE_PARTS_CODEC)) if (input[k] !== v) c.error("codec_unknown", k, `Parts are served as WebM, Opus, mono, 48 kHz: "${k}": ${JSON.stringify(v)}.`);
  const bitrate = input.bitrate;
  if (typeof bitrate !== "number" || !Number.isInteger(bitrate) || bitrate < MADE_PARTS_BITRATE.least || bitrate > MADE_PARTS_BITRATE.most) c.error("bitrate_invalid", "bitrate", `Its bit rate is a whole number of bits a second, ${MADE_PARTS_BITRATE.least} to ${MADE_PARTS_BITRATE.most}.`);
  const f = isPlainObject(input.from) ? input.from : {};
  const from = { render: String(f.render ?? ""), data: String(f.data ?? ""), engine: String(f.engine ?? "") };
  if (!SHA.test(from.render) || !SHA.test(from.data) || !SHA.test(from.engine)) c.error("from_invalid", "from", "It says what it was made from: the SHA-256 of render.json, data.json and the engine files that make it.");
  const kit = typeof input.kit === "string" ? input.kit : "";
  const partsIn = Array.isArray(input.parts) ? input.parts : [];
  if (!partsIn.length) c.error("parts_missing", "parts", "It lists at least one part.");
  const seen = new Set<string>();
  const parts: MadePart[] = [];
  partsIn.forEach((p, i) => {
    const at = `parts[${i}]`;
    if (!isPlainObject(p)) return c.error("part_invalid", at, "Each part is an object.");
    const singer = typeof p.singer === "string" && ID.test(p.singer) ? p.singer : "";
    const section = typeof p.section === "string" && ID.test(p.section) ? p.section : "";
    const file = typeof p.file === "string" && /^parts\/[A-Za-z0-9_.-]{1,64}\.webm$/.test(p.file) ? p.file : "";
    const bytes = typeof p.bytes === "number" && Number.isInteger(p.bytes) && p.bytes > 0 ? p.bytes : 0;
    const sha256 = typeof p.sha256 === "string" && SHA.test(p.sha256) ? p.sha256 : "";
    const seconds = typeof p.seconds === "number" && p.seconds > 0 && p.seconds <= 4 * 3600 ? p.seconds : 0;
    if (!singer || !section || !file || !bytes || !sha256 || !seconds) return c.error("part_invalid", at, "Each part names its singer, section, file (parts/<name>.webm), bytes, sha256 and seconds.");
    if (p.kind !== undefined && p.kind !== "instrument") return c.error("part_invalid", at, 'A part\'s "kind" is "instrument", or left out for a singer.');
    let pieces: MadePartPiece[] | undefined;
    if (p.pieces !== undefined) {
      const list = Array.isArray(p.pieces) ? p.pieces : [];
      pieces = list.map((x) => (isPlainObject(x) && typeof x.bytes === "number" && Number.isInteger(x.bytes) && x.bytes > 0 && typeof x.sha256 === "string" && SHA.test(x.sha256) ? { bytes: x.bytes, sha256: x.sha256 } : { bytes: 0, sha256: "" }));
      if (!pieces.length || pieces.length > MADE_PART_MOST_PIECES || pieces.some((x) => !x.bytes) || pieces.reduce((n, x) => n + x.bytes, 0) !== bytes)
        return c.error("pieces_invalid", `${at}.pieces`, `A part's pieces are 1 to ${MADE_PART_MOST_PIECES}, each its bytes and sha256, adding up to the file's bytes.`);
    }
    if (seen.has(singer)) return c.error("part_twice", at, `${singer} is listed twice.`);
    seen.add(singer);
    parts.push({ singer, section, ...(p.kind === "instrument" ? { kind: "instrument" as const } : {}), file, bytes, sha256, seconds, ...(pieces ? { pieces } : {}) });
  });
  return c.result({ format: MADE_PARTS_FORMAT, work, ...MADE_PARTS_CODEC, bitrate: typeof bitrate === "number" ? bitrate : 0, from, kit, parts } as MadeParts);
}

/**
 * The order to fetch parts in: from the section with the fewest begun so far (so one voice of each comes first, and a
 * whole chord soonest), the nearest of it to the visitor where `distance` says, else the work's own order. Ties between
 * sections go to the work's own order of them. Asked again before each fetch, so a visitor who walks changes what comes next.
 */
export function nextPart<P extends { singer: string; section: string }>(left: readonly P[], begun: readonly P[], distance?: (singer: string) => number): P | null {
  if (!left.length) return null;
  const sections: string[] = [];
  for (const p of [...begun, ...left]) if (!sections.includes(p.section)) sections.push(p.section);
  const count = (s: string) => begun.filter((p) => p.section === s).length;
  const open = sections.filter((s) => left.some((p) => p.section === s));
  const fewest = Math.min(...open.map(count));
  const round = left.filter((p) => count(p.section) === fewest);
  if (!distance) return round[0]!;
  let best = round[0]!;
  let near = Number.POSITIVE_INFINITY;
  for (const p of round) {
    const d = distance(p.singer);
    if (Number.isFinite(d) && d < near) [best, near] = [p, d];
  }
  return best;
}
