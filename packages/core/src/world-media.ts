/**
 * A world's logo and its pictures and clips (protocol/01-worlds.md, "Its logo, pictures and clips"; NSWP-04 for how
 * any of a world's files is fetched and checked). Read from its signed announcement, like every other door fact, for
 * the door's title and the world's details (docs/plans/door-title-and-world-details.md).
 *
 *   ["logo", "<address>", "png" | "webp", "<sha256>", "<width>x<height>"]   a 2D logo: at most 1024 × 512, 256 KB
 *   ["logo", "<address>", "glb", "<sha256>"]                               a 3D logo: a model read as items' are, 1 MB
 *   ["media", "<address>", "webp" | "jpeg" | "png" | "mp4" | "webm", "<sha256>", "<width>x<height>", "<alt text>"]
 *
 * A picture's or a clip's size is its longer side and its shorter side, so a tall phone picture is as welcome as a
 * wide one. Its bytes are checked once fetched (`checkWorldFileBytes`): over its ceiling or with another hash, it is
 * dropped, and the label (for a logo) or nothing (for a picture) is shown. A reader never refuses a world for any of it.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { isHttpsUrl } from "./destination.js";
import { getTags, isHex64 } from "./event.js";
import { MODEL_BUDGET, readGlb, type ModelBudget } from "./glb.js";
import { Collector } from "./result.js";

export const LOGO_TYPES = ["png", "webp", "glb"] as const;
export type LogoType = (typeof LOGO_TYPES)[number];
export const MEDIA_TYPES = ["webp", "jpeg", "png", "mp4", "webm"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];
/** Which of a world's media are clips; the rest are pictures. */
export const MEDIA_VIDEO_TYPES: readonly MediaType[] = ["mp4", "webm"];

/** The ceilings (docs/plans/door-title-and-world-details.md): sizes as the longer side and the shorter, and bytes. */
export const WORLD_FILE_LIMITS = {
  /** A 2D logo, transparency allowed. */
  logo: { long: 1024, short: 512, bytes: 256 * 1024 },
  /** A picture of the world. */
  picture: { long: 1920, short: 1080, bytes: 1024 * 1024 },
  /** A clip of the world: 1080p, checked whole before it plays. */
  video: { long: 1920, short: 1080, bytes: 30 * 1024 * 1024 },
} as const;
/** A 3D logo: read and counted as an item's model is (glb.ts), within 1 MB. */
export const LOGO_MODEL_BUDGET: ModelBudget = { ...MODEL_BUDGET, bytes: 1_000_000 };
/** The most pictures and clips a world shows, in the order its announcement gives them. */
export const WORLD_MEDIA_MOST = 12;
/** The longest a picture's or a clip's words for those who can't see it may be; longer is cut. */
export const MEDIA_ALT_MOST = 300;

/** A world's logo: a 2D picture with its size, or a 3D model (`glb`), with no size until it is read. */
export interface WorldLogo {
  url: string;
  type: LogoType;
  /** SHA-256 of the file, lowercase hex. Readers check the bytes against it. */
  sha256: string;
  width?: number;
  height?: number;
}

/** One of a world's pictures or clips. */
export interface WorldMedia {
  url: string;
  type: MediaType;
  sha256: string;
  width: number;
  height: number;
  /** What it shows, for those who can't see it. "" where its maker said nothing. */
  alt: string;
}

/** Whether one of a world's media is a clip. */
export const isVideo = (m: Pick<WorldMedia, "type">): boolean => MEDIA_VIDEO_TYPES.includes(m.type);

const sizeOf = (said: string | undefined): [number, number] | null => {
  const m = said ? /^(\d{1,5})x(\d{1,5})$/.exec(said) : null;
  return m ? [Number(m[1]), Number(m[2])] : null;
};
const within = (w: number, h: number, max: { long: number; short: number }): boolean =>
  w > 0 && h > 0 && Math.max(w, h) <= max.long && Math.min(w, h) <= max.short;

/** A world's logos from its tags: at most one 2D (`logo`) and one 3D (`logoModel`). What doesn't hold up is left out, said. */
export function readLogos(c: Collector, tags: string[][]): { logo?: WorldLogo; logoModel?: WorldLogo } {
  const out: { logo?: WorldLogo; logoModel?: WorldLogo } = {};
  for (const t of getTags({ tags }, "logo")) {
    const [, url, type, hash, dims] = t;
    const drop = (code: string, message: string) => c.warn(code, "tags.logo", `${message} The logo is left out, and the world's name shown.`);
    if (!url || !isHttpsUrl(url)) {
      drop("url_not_https", "A logo needs an https address.");
      continue;
    }
    if (!type || !(LOGO_TYPES as readonly string[]).includes(type)) {
      drop("unknown_value", `Unknown logo type "${type ?? ""}": png, webp or glb.`);
      continue;
    }
    if (!isHex64(hash)) {
      drop("logo_hash_missing", "A logo needs the SHA-256 of its file.");
      continue;
    }
    const model = type === "glb";
    if (model ? out.logoModel : out.logo) {
      drop("duplicate_tag", `Only the first ${model ? "3D" : "2D"} logo is used.`);
      continue;
    }
    if (model) {
      out.logoModel = { url, type, sha256: hash };
      continue;
    }
    const size = sizeOf(dims);
    if (!size) {
      drop("logo_dimensions_invalid", "A 2D logo needs its size, like 1024x512.");
      continue;
    }
    if (!within(size[0], size[1], WORLD_FILE_LIMITS.logo)) {
      drop("logo_too_large", `A 2D logo may be at most ${WORLD_FILE_LIMITS.logo.long}x${WORLD_FILE_LIMITS.logo.short}.`);
      continue;
    }
    out.logo = { url, type: type as LogoType, sha256: hash, width: size[0], height: size[1] };
  }
  return out;
}

/** A world's pictures and clips from its tags, in its order, at most `WORLD_MEDIA_MOST`. What doesn't hold up is left out, said. */
export function readMedia(c: Collector, tags: string[][]): WorldMedia[] {
  const out: WorldMedia[] = [];
  let over = 0;
  for (const t of getTags({ tags }, "media")) {
    const [, url, type, hash, dims, alt] = t;
    const drop = (code: string, message: string) => c.warn(code, "tags.media", `${message} It is left out.`);
    if (!url || !isHttpsUrl(url)) {
      drop("url_not_https", "A picture or clip needs an https address.");
      continue;
    }
    if (!type || !(MEDIA_TYPES as readonly string[]).includes(type)) {
      drop("unknown_value", `Unknown media type "${type ?? ""}": webp, jpeg, png, mp4 or webm.`);
      continue;
    }
    if (!isHex64(hash)) {
      drop("media_hash_missing", "A picture or clip needs the SHA-256 of its file.");
      continue;
    }
    const size = sizeOf(dims);
    if (!size) {
      drop("media_dimensions_invalid", "A picture or clip needs its size, like 1920x1080.");
      continue;
    }
    const max = MEDIA_VIDEO_TYPES.includes(type as MediaType) ? WORLD_FILE_LIMITS.video : WORLD_FILE_LIMITS.picture;
    if (!within(size[0], size[1], max)) {
      drop("media_too_large", `A ${max === WORLD_FILE_LIMITS.video ? "clip" : "picture"} may be at most ${max.long}x${max.short}.`);
      continue;
    }
    if (out.some((m) => m.sha256 === hash)) {
      drop("duplicate_tag", "The same file twice.");
      continue;
    }
    if (out.length >= WORLD_MEDIA_MOST) {
      over++;
      continue;
    }
    let words = (alt ?? "").replace(/\s+/g, " ").trim();
    if (words.length > MEDIA_ALT_MOST) {
      c.warn("media_alt_too_long", "tags.media", `A picture's words may be at most ${MEDIA_ALT_MOST} characters; the rest is cut.`);
      words = words.slice(0, MEDIA_ALT_MOST);
    }
    out.push({ url, type: type as MediaType, sha256: hash, width: size[0], height: size[1], alt: words });
  }
  if (over) c.warn("media_too_many", "tags.media", `At most ${WORLD_MEDIA_MOST} pictures and clips are shown; the ${over} after are left out.`);
  return out;
}

/** The tags for a world's logos and media, as `buildWorldEvent` writes them. */
export function worldMediaTags(w: { logo?: WorldLogo; logoModel?: WorldLogo; media?: readonly WorldMedia[] }): string[][] {
  const tags: string[][] = [];
  if (w.logo) tags.push(["logo", w.logo.url, w.logo.type, w.logo.sha256, `${w.logo.width ?? 0}x${w.logo.height ?? 0}`]);
  if (w.logoModel) tags.push(["logo", w.logoModel.url, "glb", w.logoModel.sha256]);
  for (const m of w.media ?? []) tags.push(m.alt ? ["media", m.url, m.type, m.sha256, `${m.width}x${m.height}`, m.alt] : ["media", m.url, m.type, m.sha256, `${m.width}x${m.height}`]);
  return tags;
}

/**
 * What a reader would leave out of a world's logos and media, in words, for whoever signs it (`nswp sign-world`
 * refuses to sign one a reader would drop). Null where all of it holds up.
 */
export function worldMediaIssue(w: { logo?: WorldLogo; logoModel?: WorldLogo; media?: readonly WorldMedia[] }): string | null {
  const c = new Collector();
  const tags = worldMediaTags(w);
  readLogos(c, tags);
  readMedia(c, tags);
  const said = [...c.errors, ...c.warnings].map((i) => i.message);
  if (w.logo && w.logo.type === "glb") said.push("A 3D logo goes in logoModel, not logo.");
  if (w.logoModel && w.logoModel.type !== "glb") said.push("logoModel is a 3D logo, a glb.");
  return said.length ? said.join(" ") : null;
}

export type WorldFileCheck = { ok: true } | { ok: false; code: string; message: string };

/**
 * A logo's or a picture's or a clip's bytes, as fetched, against its tag (`use`: which tag it came from): within its
 * ceiling, with its hash, and a 3D logo read and counted as an item's model is (`readGlb`, `LOGO_MODEL_BUDGET`). A clip
 * is checked whole before it plays. Where it fails, it is not shown.
 */
export function checkWorldFileBytes(file: { type: LogoType | MediaType; sha256: string }, bytes: Uint8Array, use: "logo" | "media"): WorldFileCheck {
  const max =
    file.type === "glb" ? LOGO_MODEL_BUDGET.bytes
    : use === "logo" ? WORLD_FILE_LIMITS.logo.bytes
    : MEDIA_VIDEO_TYPES.includes(file.type as MediaType) ? WORLD_FILE_LIMITS.video.bytes
    : WORLD_FILE_LIMITS.picture.bytes;
  if (bytes.length > max) return { ok: false, code: "file_too_large", message: `The file is larger than ${max} bytes.` };
  if (bytesToHex(sha256(bytes)) !== file.sha256) return { ok: false, code: "file_hash_mismatch", message: "The file doesn't match the hash in the announcement." };
  if (file.type === "glb") {
    const read = readGlb(bytes, LOGO_MODEL_BUDGET);
    if (!read.ok) return { ok: false, code: "logo_model_refused", message: `The 3D logo can't be drawn (${read.why}).` };
  }
  return { ok: true };
}
