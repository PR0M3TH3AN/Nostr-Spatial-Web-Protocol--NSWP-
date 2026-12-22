/**
 * Making a look from a model of one's own, on a page (the Forge, docs/backlog/forge-makes-items-and-looks.md), and
 * the look note a signer builds from it (NSWP-05, "Changing a look"; NSWP-10's `look`). Nothing here fetches, signs or
 * publishes: `makeLook` checks the model as every world will (`LOOK_BUDGET`) and hashes it and its picture, for a
 * page that saves them (`signer.saveFile`) and then asks the visitor's signer to sign a look naming them
 * (`signer.look`). The signer writes every tag itself; `buildLookNote` is the note it builds, by the order NSWP-05
 * gives, so a world can check that what came back signed is exactly what it asked for (`isLookAsked`).
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { cleanChest, cleanEye, LOOK_COLORS, LOOK_PARTS } from "./avatar.js";
import { AVATAR_KIND } from "./constants.js";
import type { NostrEvent } from "./event.js";
import { glbJson, LOOK_BUDGET, LOOK_HEIGHT, type LookFormat } from "./look-model.js";
import { ITEM_THUMB_MOST, pictureType, type ThumbType } from "./item-picture.js";
import { modelWhy } from "./make-item.js";
import { readGlb } from "./glb.js";

/** A look's parts as a world passes them to a signer, in the order the signer writes them: NSWP-05's, the mark never one. */
export const LOOK_ASK_PARTS = [...LOOK_COLORS, ...(Object.keys(LOOK_PARTS) as (keyof typeof LOOK_PARTS)[]), "eye", "chest"] as const;
export type LookAskPart = (typeof LOOK_ASK_PARTS)[number];
/** The parts a world asks for, each on its list (a colour as `#rrggbb`, the eye and chest one of theirs or one emoji). */
export type LookAskParts = Partial<Record<LookAskPart, string>>;

/** A look's model as a world names it in a `look` ask: where it was saved, by its hash, and its picture. */
export interface LookAskModel {
  url: string;
  format: LookFormat;
  sha256: string;
  /** Metres, to two decimals, within `LOOK_HEIGHT`. Left out, the standard height. */
  height?: number;
  thumb?: { url: string; sha256: string };
}

/** What a signer may say when it refuses a look, where the world can be told something true (NSWP-10). */
export const LOOK_REFUSALS = ["guest", "parts", "model", "slow", "files", "host"] as const;
export type LookRefusal = (typeof LOOK_REFUSALS)[number];

const HEX_COLOR = /^#[0-9a-f]{6}$/;
const HEX64 = /^[0-9a-f]{64}$/;

/** One part's value as a signer takes it, or "" for one off its list. Colours are written in lower case. */
export function lookAskValue(part: LookAskPart, value: unknown): string {
  if (typeof value !== "string") return "";
  if ((LOOK_COLORS as readonly string[]).includes(part)) return HEX_COLOR.test(value.toLowerCase()) ? value.toLowerCase() : "";
  if (part === "eye") return cleanEye(value);
  if (part === "chest") return cleanChest(value);
  return (LOOK_PARTS[part as keyof typeof LOOK_PARTS] as readonly string[]).includes(value) ? value : "";
}

/**
 * The parts a look note holds that a signer would take again, by name: what a page passes to keep someone's
 * colours and shape when only their model changes. Anything off a list is left out, never guessed.
 */
export function lookAskPartsOf(note: Pick<NostrEvent, "kind" | "tags"> | null | undefined): LookAskParts {
  const parts: LookAskParts = {};
  if (!note || note.kind !== AVATAR_KIND || !Array.isArray(note.tags)) return parts;
  for (const t of note.tags) {
    if (!Array.isArray(t) || t[0] !== "simple" || !(LOOK_ASK_PARTS as readonly string[]).includes(t[1]!)) continue;
    const value = lookAskValue(t[1] as LookAskPart, t[2]);
    if (value) parts[t[1] as LookAskPart] = value;
  }
  return parts;
}

/**
 * The look note a signer builds from a `look` ask (NSWP-05, "Changing a look"): `d` `default`, the parts in
 * `LOOK_ASK_PARTS` order, then `model`, `height` and `thumb`, then `alt`; the content empty; no site mark.
 */
export function buildLookNote(parts: LookAskParts, model: LookAskModel | undefined, createdAt: number): { kind: number; created_at: number; tags: string[][]; content: "" } {
  const tags: string[][] = [["d", "default"]];
  for (const part of LOOK_ASK_PARTS) if (parts[part] !== undefined) tags.push(["simple", part, parts[part]!]);
  if (model) {
    tags.push(["model", model.url, model.format, model.sha256]);
    if (model.height !== undefined) tags.push(["height", model.height.toFixed(2)]);
    if (model.thumb) tags.push(["thumb", model.thumb.url, model.thumb.sha256]);
  }
  tags.push(["alt", "Avatar preference"]);
  return { kind: AVATAR_KIND, created_at: Math.floor(createdAt), tags, content: "" };
}

/**
 * Whether a signed note is exactly the look that was asked for: the asker's key, kind 37301, empty content, and the
 * very tags `buildLookNote` writes from those parts and that model. Its signature is checked by whoever took it.
 */
export function isLookAsked(signed: Pick<NostrEvent, "kind" | "pubkey" | "tags" | "content">, asked: { pubkey: string; parts: LookAskParts; model?: LookAskModel }): boolean {
  if (!signed || signed.kind !== AVATAR_KIND || signed.pubkey !== asked.pubkey || signed.content !== "" || !Array.isArray(signed.tags)) return false;
  return JSON.stringify(signed.tags) === JSON.stringify(buildLookNote(asked.parts, asked.model, 0).tags);
}

/** Why a model can't be made into a look. */
export type MakeLookRefusal = "model" | "format" | "height" | "thumb";

/** A look's files, made: each with its hash and type, to be saved where the visitor keeps their files. */
export interface MadeLook {
  model: { bytes: Uint8Array; sha256: string; format: LookFormat; type: "model/gltf-binary" };
  /** Metres, to two decimals, within `LOOK_HEIGHT`; left out for the standard height. */
  height?: number;
  thumb?: { bytes: Uint8Array; sha256: string; type: ThumbType };
}

export interface MakeLookOptions {
  /** `vrm` or `glb`. Left out, it is read from the file: a VRM 1.0 says so (`VRMC_vrm`); anything else is a GLB. */
  format?: LookFormat;
  /** How tall to draw it, in metres: rounded to two decimals, within `LOOK_HEIGHT`. */
  height?: number;
  /** A picture of it, for panels and cards: PNG, JPEG or WebP, at most `ITEM_THUMB_MOST` bytes. */
  thumb?: { bytes: Uint8Array };
}

/**
 * A model of one's own, checked as every world will check it before drawing it (`readGlb` against `LOOK_BUDGET`),
 * and hashed with its picture: ready to save and to name in a look. Or why not, in words for whoever made it.
 */
export function makeLook(bytes: Uint8Array, o: MakeLookOptions = {}): ({ ok: true } & MadeLook) | { ok: false; why: MakeLookRefusal; words: string } {
  const no = (why: MakeLookRefusal, words: string) => ({ ok: false as const, why, words });
  const read = readGlb(bytes, LOOK_BUDGET);
  if (!read.ok) {
    const words = read.why === "over-budget"
      ? `it is over what every world draws a look at: ${LOOK_BUDGET.triangles} triangles, ${LOOK_BUDGET.meshes} meshes, ${LOOK_BUDGET.materials} materials, ${LOOK_BUDGET.joints} joints, ${LOOK_BUDGET.morphs} face shapes a mesh, pictures ${LOOK_BUDGET.texture} on a side`
      : modelWhy(read.why, LOOK_BUDGET);
    return no("model", `This model can't be worn: ${words}.`);
  }
  const used = glbJson(bytes)?.extensionsUsed;
  const isVrm = Array.isArray(used) && used.includes("VRMC_vrm");
  if (o.format !== undefined && o.format !== "vrm" && o.format !== "glb") return no("format", "A look's model is a VRM or a GLB.");
  if (o.format === "vrm" && !isVrm) return no("format", "This file isn't a VRM 1.0 (it has no VRMC_vrm): give it as a GLB, or export it as VRM 1.0.");
  const format: LookFormat = o.format ?? (isVrm ? "vrm" : "glb");
  let height: number | undefined;
  if (o.height !== undefined) {
    const h = typeof o.height === "number" && Number.isFinite(o.height) ? Math.round(o.height * 100) / 100 : NaN;
    if (!(h >= LOOK_HEIGHT.least && h <= LOOK_HEIGHT.most)) return no("height", `A look is drawn from ${LOOK_HEIGHT.least} to ${LOOK_HEIGHT.most} metres tall.`);
    height = h;
  }
  let thumb: MadeLook["thumb"];
  if (o.thumb) {
    const b = o.thumb.bytes;
    const type = b instanceof Uint8Array ? pictureType(b) : null;
    if (!type) return no("thumb", "Its picture must be a PNG, JPEG or WebP.");
    if (b.length > ITEM_THUMB_MOST) return no("thumb", `Its picture is over ${ITEM_THUMB_MOST / 1000} KB: make it smaller.`);
    thumb = { bytes: b, sha256: bytesToHex(sha256(b)), type };
  }
  return { ok: true, model: { bytes, sha256: bytesToHex(sha256(bytes)), format, type: "model/gltf-binary" }, ...(height !== undefined ? { height } : {}), ...(thumb ? { thumb } : {}) };
}

/** Whether a look's model as named is one a signer could take: an https address, a real hash, a format, a height in range. */
export function isLookAskModel(m: LookAskModel): boolean {
  const https = (u: string) => {
    try {
      const url = new URL(u);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  };
  if (!m || !https(m.url) || (m.format !== "vrm" && m.format !== "glb") || !HEX64.test(m.sha256)) return false;
  if (m.height !== undefined && !(m.height >= LOOK_HEIGHT.least && m.height <= LOOK_HEIGHT.most && Math.round(m.height * 100) === m.height * 100)) return false;
  return !m.thumb || (https(m.thumb.url) && HEX64.test(m.thumb.sha256));
}
