/**
 * A comment made in a place (protocol/19-spatial-comments.md): a spot or lines drawn in a world, and a few words, on
 * their way to an agent of the visitor's.
 *
 * A world only lays one ready. It carries no command, no conversation, no model and no permission, and nobody can
 * prove from what is inside it who made it: whoever reads one shows it whole, as text, and sends it only at the
 * visitor's own press.
 *
 * This file is the pure part: the one form, a strict reader of it, and how it goes in a few private messages to
 * oneself where it has to. Nothing here signs, asks a relay or touches a page.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { cleanMessage, WRAP_KIND, type Message } from "./message.js";

/** Whole millimetres, y up, right-handed. */
export type Mm = [number, number, number];
export type CommentMarkMode = "surface" | "tip" | "plane";
export interface CommentMark {
  mode: CommentMarkMode;
  pointsMm: Mm[];
}

export interface SpatialComment {
  type: "spatial-comment";
  version: 1;
  /** 24 hex. The same comment sent twice has the same id; a changed one has a new id. */
  id: string;
  /** When it was made, in seconds. */
  created: number;
  /** The site it says it is from, as an origin. Proved only where a browser gave the same origin with it. */
  site: string;
  world: { name: string; id?: string; address?: string; revision?: string };
  /** What zero is: "recipe-mm-y-up" in the Forge, "world-mm-y-up" elsewhere. */
  frame: string;
  /** The first point of the first mark. */
  anchorMm: Mm;
  /** Where it was seen from: `projection` is the camera's matrix, sixteen numbers, column by column. */
  view: { positionMm: Mm; xyzw: [number, number, number, number]; projection: number[]; scale: number; xr: boolean };
  marks: CommentMark[];
  /** "#ffbb32" */
  color: string;
  weight: 1 | 2;
  /** Plain words. May be empty where a line was drawn; a spot alone needs words. */
  text: string;
  /** What was pointed at, only where the world really knows. */
  object?: { name: string; id?: string };
}

/** The world a comment was made in, told apart from it: its site, and the name, id and address a comment has them by. */
export interface CommentedWorld {
  site: string;
  name: string;
  id?: string;
  address?: string;
}

/** Such a world as another program gives it, read as in a comment; null for anything else. */
export function readCommentedWorld(raw: unknown): CommentedWorld | null {
  if (!isBag(raw)) return null;
  const site = siteOf(own(raw, "site"));
  const called = name(own(raw, "name"));
  const rest = tokens(raw, ["id", "address"]);
  return site && called && rest ? { site, name: called, ...rest } : null;
}

export const COMMENT_LIMITS = {
  /** The most characters of the words. */
  text: 500,
  /** The most characters of a name: the world's, or the thing's. */
  name: 100,
  /** The most characters of an id, an address or a revision. */
  token: 300,
  marks: 12,
  /** The most points in one mark. */
  points: 384,
  /** No coordinate is further from zero than this, in millimetres. */
  mm: 1_000_000_000,
  /** The most characters of a comment written out. A full one is under it. */
  chars: 240_000,
  /** The most private messages one comment goes in. */
  parts: 4,
  /** The most characters of packed data in one of them. */
  partChars: 1880,
  /** How many days a relay is asked to keep one. */
  keptDays: 7,
} as const;

/**
 * Who a comment that goes by private message is addressed to: an address nobody holds the key of, so that every
 * client can tell these messages and keep them out of its conversations. The comment itself is read from the copy
 * the writer's signer seals to the writer. It is the first of sha256("<COMMENTS_PHRASE>:0"), ":1" and on that is a
 * point of the curve (":0" is); the tests work it out again.
 */
export const COMMENTS_ADDRESS = "41629a7d5301b67fb2c271c242c1ed6f883451c77a5825898b5bab1ea158bb34";
export const COMMENTS_PHRASE = "NSWP spatial comments, version 1: nobody holds the key of this address";
/** The label on the outer wrap of a comment, for a reader to ask by. It tells a relay that this is a comment. */
export const COMMENTS_LABEL = "nswp.comment";

const MODES: readonly unknown[] = ["surface", "tip", "plane"];
const ID = /^[0-9a-f]{24}$/;
const FRAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** An id, an address or a revision: visible ASCII, no spaces. */
const TOKEN = /^[\x21-\x7e]+$/;
/** Later than the year 5000: milliseconds, taken for seconds. */
const LATEST = 100_000_000_000;
const DAY = 24 * 3600;

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null && !Array.isArray(v);
/** Only what the object itself holds: nothing a prototype lends it. */
const own = (o: Bag, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined);

/**
 * Words with nothing hidden in them: what is shown is all there is. A message's own cleaning (`cleanMessage`), and
 * before it every character that is never drawn, which a reader wouldn't see and an agent would read. Those that
 * make one emoji of several are kept, in their place only. Null where there are more than `most`: never cut.
 */
const seen = (text: string, most: number): string | null => {
  if (text.length > most * 8) return null;
  const bare = text.replace(/([\p{Extended_Pictographic}\p{Emoji_Modifier}0-9#*]\uFE0F?(?:\u200D(?=\p{Extended_Pictographic}))?)|[\p{Default_Ignorable_Code_Point}\p{Surrogate}]/gu, (_all, keep?: string) => keep ?? "");
  const clean = cleanMessage(bare, most * 8);
  return [...clean].length <= most ? clean : null;
};

const name = (v: unknown): string | null => (typeof v === "string" && seen(v, COMMENT_LIMITS.name)?.replace(/\n+/g, " ")) || null;
const token = (v: unknown): string | null => (typeof v === "string" && v.length <= COMMENT_LIMITS.token && TOKEN.test(v) ? v : null);

/** A secure site's origin, written exactly as a browser writes it. */
const siteOf = (v: unknown): string | null => {
  if (typeof v !== "string" || v.length > 260 || !v.startsWith("https://")) return null;
  try {
    return new URL(v).origin === v ? v : null;
  } catch {
    return null;
  }
};

const point = (v: unknown): Mm | null => {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const p: Mm = [v[0], v[1], v[2]];
  // Adding zero makes a -0 a 0.
  return p.every((n) => Number.isInteger(n) && Math.abs(n) <= COMMENT_LIMITS.mm) ? [p[0] + 0, p[1] + 0, p[2] + 0] : null;
};

const numbers = (v: unknown, length: number, most: number): number[] | null => {
  if (!Array.isArray(v) || v.length !== length) return null;
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const n: unknown = v[i];
    if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > most) return null;
    out.push(n + 0);
  }
  return out;
};

/** Those of `keys` that `from` has. Null where one is there and can't be read. */
const tokens = <K extends string>(from: Bag, keys: readonly K[]): Partial<Record<K, string>> | null => {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const v = own(from, key);
    if (v === undefined) continue;
    const t = token(v);
    if (!t) return null;
    out[key] = t;
  }
  return out;
};

const readMark = (v: unknown): CommentMark | null => {
  if (!isBag(v)) return null;
  const mode = own(v, "mode");
  const points = own(v, "pointsMm");
  if (!MODES.includes(mode) || !Array.isArray(points) || points.length < 1 || points.length > COMMENT_LIMITS.points) return null;
  const pointsMm: Mm[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = point(points[i]);
    if (!p) return null;
    pointsMm.push(p);
  }
  return { mode: mode as CommentMarkMode, pointsMm };
};

const readView = (v: unknown): SpatialComment["view"] | null => {
  if (!isBag(v)) return null;
  const positionMm = point(own(v, "positionMm"));
  const xyzw = numbers(own(v, "xyzw"), 4, 1.001);
  const projection = numbers(own(v, "projection"), 16, 1e9);
  const scale = own(v, "scale");
  const xr = own(v, "xr");
  if (!positionMm || !xyzw || !projection || typeof xr !== "boolean") return null;
  if (typeof scale !== "number" || !(scale >= 1e-6 && scale <= 1e6)) return null;
  if (Math.abs(Math.sqrt(xyzw.reduce((sum, n) => sum + n * n, 0)) - 1) > 1e-4) return null;
  return { positionMm, xyzw: xyzw as [number, number, number, number], projection, scale, xr };
};

/**
 * Read a comment from anyone: the object, or what `writeSpatialComment` wrote. Null unless every part of it is
 * there, of its kind and within its limits. What comes back is made new: nothing it doesn't know is kept, and the
 * words and names have nothing hidden left in them, so what is shown is what there is. Reading what it gave back
 * gives the same again. Never throws.
 */
export function readSpatialComment(raw: unknown): SpatialComment | null {
  try {
    if (typeof raw === "string") {
      if (raw.length > COMMENT_LIMITS.chars) return null;
      raw = JSON.parse(raw);
    }
    if (!isBag(raw) || own(raw, "type") !== "spatial-comment" || own(raw, "version") !== 1) return null;
    const id = own(raw, "id");
    const created = own(raw, "created");
    const site = siteOf(own(raw, "site"));
    const frame = own(raw, "frame");
    const color = own(raw, "color");
    const weight = own(raw, "weight");
    const words = own(raw, "text");
    if (typeof id !== "string" || !ID.test(id) || !site) return null;
    if (typeof created !== "number" || !Number.isInteger(created) || created <= 0 || created > LATEST) return null;
    if (typeof frame !== "string" || !FRAME.test(frame)) return null;
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color) || (weight !== 1 && weight !== 2)) return null;

    const w = own(raw, "world");
    if (!isBag(w)) return null;
    const worldName = name(own(w, "name"));
    const worldRest = tokens(w, ["id", "address", "revision"]);
    if (!worldName || !worldRest) return null;

    const view = readView(own(raw, "view"));
    const drawn = own(raw, "marks");
    if (!view || !Array.isArray(drawn) || drawn.length < 1 || drawn.length > COMMENT_LIMITS.marks) return null;
    const marks: CommentMark[] = [];
    for (let i = 0; i < drawn.length; i++) {
      const mark = readMark(drawn[i]);
      if (!mark) return null;
      marks.push(mark);
    }
    const anchorMm = point(own(raw, "anchorMm"));
    if (!anchorMm || !anchorMm.every((n, i) => n === marks[0]!.pointsMm[0]![i])) return null;

    const text = typeof words === "string" ? seen(words, COMMENT_LIMITS.text) : null;
    if (text === null || (!text && !marks.some((m) => m.pointsMm.length > 1))) return null;

    const thing = own(raw, "object");
    let object: SpatialComment["object"];
    if (thing !== undefined) {
      if (!isBag(thing)) return null;
      const objectName = name(own(thing, "name"));
      const objectRest = tokens(thing, ["id"]);
      if (!objectName || !objectRest) return null;
      object = { name: objectName, ...objectRest };
    }
    return {
      type: "spatial-comment",
      version: 1,
      id,
      created,
      site,
      world: { name: worldName, ...worldRest },
      frame,
      anchorMm,
      view,
      marks,
      color: color.toLowerCase(),
      weight,
      text,
      ...(object ? { object } : {}),
    };
  } catch {
    return null;
  }
}

/** A comment written out, always in the one order. Throws for one that its reader wouldn't take. */
export function writeSpatialComment(c: SpatialComment): string {
  const clean = readSpatialComment(c);
  if (!clean) throw new Error("This comment can't be read.");
  return JSON.stringify(clean);
}

// ---- Fewer points, where a drawing has to fit.

/** How far a point is from the straight line between two others, in millimetres. */
function offLine(p: Mm, a: Mm, b: Mm): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
  const long = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = long ? Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / long)) : 0;
  const x = ap[0] - t * ab[0];
  const y = ap[1] - t * ab[1];
  const z = ap[2] - t * ab[2];
  return Math.sqrt(x * x + y * y + z * z);
}

/** How much the shape of a line needs each of its points: the ends always, and between them the furthest out first. */
function needOf(points: readonly Mm[]): number[] {
  const need = new Array<number>(points.length).fill(0);
  need[0] = need[points.length - 1] = Infinity;
  const spans: [from: number, to: number, above: number][] = [[0, points.length - 1, Infinity]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to, above] = span;
    let furthest = -1;
    let off = -1;
    for (let i = from + 1; i < to; i++) {
      const d = offLine(points[i]!, points[from]!, points[to]!);
      if (d > off) [furthest, off] = [i, d];
    }
    if (furthest < 0) continue;
    // Never more than the point it hangs from, so that points go from the finest detail up.
    const most = Math.min(off, above);
    need[furthest] = most;
    spans.push([from, furthest, most], [furthest, to, most]);
  }
  return need;
}

/** A comment as it fits: with how many of its points it still has (`shown`), of how many. */
export interface ThinnedComment {
  comment: SpatialComment;
  shown: number;
  of: number;
}

const pointsIn = (c: SpatialComment): number => c.marks.reduce((n, m) => n + m.pointsMm.length, 0);

/** The most points for which `fits` answers something, and its answer. The ends of every line are always kept. */
async function thinTo<T>(c: SpatialComment, fits: (c: SpatialComment) => T | null | Promise<T | null>): Promise<{ comment: SpatialComment; got: T } | null> {
  const whole = await fits(c);
  if (whole !== null) return { comment: c, got: whole };
  const order = c.marks
    .flatMap((m, mark) => needOf(m.pointsMm).map((need, at) => ({ need, mark, at, end: at === 0 || at === m.pointsMm.length - 1 })))
    .filter((p) => !p.end)
    .sort((a, b) => b.need - a.need || a.mark - b.mark || a.at - b.at);
  const thinned = (keep: number): SpatialComment => {
    const kept = c.marks.map(() => new Set<number>());
    for (const { mark, at } of order.slice(0, keep)) kept[mark]!.add(at);
    return { ...c, marks: c.marks.map((m, i) => ({ mode: m.mode, pointsMm: m.pointsMm.filter((_, at) => at === 0 || at === m.pointsMm.length - 1 || kept[i]!.has(at)) })) };
  };
  let best: { comment: SpatialComment; got: T } | null = null;
  let low = 0;
  let high = order.length - 1;
  while (low <= high) {
    const keep = (low + high) >> 1;
    const comment = thinned(keep);
    const got = await fits(comment);
    if (got !== null) {
      best = { comment, got };
      low = keep + 1;
    } else high = keep - 1;
  }
  return best;
}

/**
 * The same comment, with as many of its points as leave `writeSpatialComment` at most `chars` characters long. Those
 * its lines need least go first; never a word, the ends of a line, or the anchor. Null where it can't be read, or
 * doesn't fit even so.
 */
export async function thinComment(c: SpatialComment, chars: number): Promise<ThinnedComment | null> {
  const clean = readSpatialComment(c);
  const fit = clean && (await thinTo(clean, (one) => (JSON.stringify(one).length <= chars ? true : null)));
  return clean && fit ? { comment: fit.comment, shown: pointsIn(fit.comment), of: pointsIn(clean) } : null;
}

// ---- By private message: one comment in up to four, each a line of its own.

const PART = /^Spatial comment v1 ([0-9a-f]{64}) ([1-4])\/([1-4]) ([A-Za-z0-9+/]{1,1880}={0,2})$/;

/** gzip, or back. Stops at `most` bytes: a small message can't be made to fill a page's memory. */
async function squeeze(bytes: Uint8Array, way: "pack" | "unpack", most: number): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(way === "pack" ? new CompressionStream("gzip") : new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const pieces: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > most) {
      await reader.cancel().catch(() => undefined);
      throw new Error("Too large.");
    }
    pieces.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

async function packComment(c: SpatialComment): Promise<string> {
  const bytes = await squeeze(utf8ToBytes(JSON.stringify(c)), "pack", COMMENT_LIMITS.chars * 4);
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/**
 * The private messages a comment goes in: one to four, each whole on its own line. A drawing too large for four
 * loses points, as with `thinComment`. Throws for a comment that its reader wouldn't take, or that can't be made
 * to fit.
 */
export async function commentParts(c: SpatialComment): Promise<string[]> {
  const clean = readSpatialComment(c);
  if (!clean) throw new Error("This comment can't be read.");
  const fit = await thinTo(clean, async (one) => {
    const packed = await packComment(one);
    return packed.length <= COMMENT_LIMITS.parts * COMMENT_LIMITS.partChars ? packed : null;
  });
  if (!fit) throw new Error("This comment is too large to send.");
  const data = fit.got;
  const hash = bytesToHex(sha256(utf8ToBytes(data)));
  const n = Math.ceil(data.length / COMMENT_LIMITS.partChars);
  return Array.from({ length: n }, (_, i) => `Spatial comment v1 ${hash} ${i + 1}/${n} ${data.slice(i * COMMENT_LIMITS.partChars, (i + 1) * COMMENT_LIMITS.partChars)}`);
}

/**
 * What the outer wrap of each part says beside who it is for (`wrapSeal`, `tags`): the label to ask by, and when a
 * relay may let it go, seven days on and rounded up to a whole day, so that it doesn't say when it was sent.
 */
export const commentWrapTags = (now: number): string[][] => [
  ["L", COMMENTS_LABEL],
  ["expiration", String(Math.ceil((now + COMMENT_LIMITS.keptDays * DAY) / DAY) * DAY)],
];

/**
 * What to ask the relays in a person's inbox list for: their own comments, and nothing else of theirs. Nine days
 * back: seven that one is kept, and two that a wrap's time may be moved back.
 */
export const commentsFilter = (owner: string, now: number = Math.floor(Date.now() / 1000)): { kinds: number[]; "#p": string[]; "#L": string[]; since: number } => ({
  kinds: [WRAP_KIND],
  "#p": [owner],
  "#L": [COMMENTS_LABEL],
  since: Math.floor(now) - (COMMENT_LIMITS.keptDays + 2) * DAY,
});

/** Whether a private message is a part of a comment, and so not something to show in a conversation. */
export const isCommentMessage = (m: Pick<Message, "to">): boolean => m.to.includes(COMMENTS_ADDRESS);

/**
 * The comments in a person's opened private messages (`readMessage`, `openWrap`, or their signer's `unwrap`), the
 * earliest first. Only messages to `COMMENTS_ADDRESS` and nobody else count: a reader is given such a message only
 * where they wrote it themselves. Give `from`, the person's own key, and that is checked again here. Parts are put
 * together only from one sender, only when all are there, and only when they fit their hash; two that claim the same
 * place spoil that one. A comment sent twice is given once, as it first came. Never throws.
 */
export async function joinCommentParts(messages: readonly Pick<Message, "from" | "to" | "text" | "at">[], o: { from?: string } = {}): Promise<SpatialComment[]> {
  interface Group {
    hash: string;
    n: number;
    parts: Map<number, string>;
    at: number;
    spoilt: boolean;
  }
  const groups = new Map<string, Group>();
  for (const { from, to, text, at } of messages) {
    if (to.length !== 1 || to[0] !== COMMENTS_ADDRESS || (o.from !== undefined && from !== o.from)) continue;
    const said = PART.exec(text);
    if (!said) continue;
    const [hash, i, n, data] = [said[1]!, Number(said[2]), Number(said[3]), said[4]!];
    // Every part but the last is full.
    if (i > n || data.length > COMMENT_LIMITS.partChars || (i < n && data.length !== COMMENT_LIMITS.partChars)) continue;
    const key = `${from} ${hash}`;
    const group = groups.get(key) ?? { hash, n, parts: new Map<number, string>(), at, spoilt: false };
    if (group.n !== n || (group.parts.has(i) && group.parts.get(i) !== data)) group.spoilt = true;
    group.parts.set(i, data);
    group.at = Math.min(group.at, at);
    groups.set(key, group);
  }
  const out = new Map<string, SpatialComment>();
  for (const { hash, n, parts, spoilt } of [...groups.values()].sort((a, b) => a.at - b.at || (a.hash < b.hash ? -1 : 1))) {
    if (spoilt || parts.size !== n) continue;
    const data = Array.from({ length: n }, (_, i) => parts.get(i + 1)).join("");
    if (bytesToHex(sha256(utf8ToBytes(data))) !== hash) continue;
    try {
      const bytes = await squeeze(Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0)), "unpack", COMMENT_LIMITS.chars);
      const comment = readSpatialComment(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (comment && !out.has(comment.id)) out.set(comment.id, comment);
    } catch {
      // Not a comment: it hides no other.
    }
  }
  return [...out.values()];
}

// ---- From a world in its client's frame to the page above it, and back.

/** Why a client didn't keep a comment: it holds as many as it can, or the visitor takes none. */
export const COMMENT_REFUSALS = ["full", "off"] as const;
export type CommentRefusal = (typeof COMMENT_REFUSALS)[number];

/** What a world says to the page above it, at the visitor's press on Send. */
export interface CommentWord {
  nswp: "comment";
  t: "comment";
  comment: SpatialComment;
}
/** What a client answers, by the comment's id. */
export type CommentAnswer = { nswp: "comment"; t: "comment-kept"; id: string } | { nswp: "comment"; t: "comment-refused"; id: string; why: CommentRefusal };

export const commentWord = (comment: SpatialComment): CommentWord => ({ nswp: "comment", t: "comment", comment });
export const commentKept = (id: string): CommentAnswer => ({ nswp: "comment", t: "comment-kept", id });
export const commentRefused = (id: string, why: CommentRefusal): CommentAnswer => ({ nswp: "comment", t: "comment-refused", id, why });

/**
 * A comment from the page in a client's frame, or null. `origin` is what the browser gave with the message
 * (`event.origin`), and the comment must say the same site: from here on the client may say who it is from. The
 * client checks for itself that the message came from its own frame (`event.source`).
 */
export function readCommentWord(data: unknown, origin: string): SpatialComment | null {
  if (!isBag(data) || own(data, "nswp") !== "comment" || own(data, "t") !== "comment") return null;
  const comment = own(data, "comment");
  const read = isBag(comment) ? readSpatialComment(comment) : null;
  return read && read.site === origin ? read : null;
}

/** A client's answer, as a world reads it, or null. */
export function readCommentAnswer(data: unknown): CommentAnswer | null {
  if (!isBag(data) || own(data, "nswp") !== "comment") return null;
  const id = own(data, "id");
  if (typeof id !== "string" || !ID.test(id)) return null;
  const t = own(data, "t");
  if (t === "comment-kept") return commentKept(id);
  const why = own(data, "why");
  return t === "comment-refused" && (COMMENT_REFUSALS as readonly unknown[]).includes(why) ? commentRefused(id, why as CommentRefusal) : null;
}
