/**
 * Making an item from a model, wherever its maker is: at a terminal (`nswp make-item`) or on a page (the Forge,
 * docs/backlog/forge-makes-items-and-looks.md). One set of checks for both: the model read against the budget every
 * world counts it against (a worn thing's against a hat's), measured, no side over four metres, a name from its
 * title, one box to bump into, and the colours left to whoever holds it. Nothing here fetches, signs or publishes:
 * what comes back is the description by its parts (NSWP-17's `ItemInput`, its files apart) and the files' bytes with
 * their hashes (its model, a picture, a script), for a signer that saves the files and writes the tags itself (BitLogin's `item` ask), or for a maker
 * who serves the files themselves (`itemWithFiles`).
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { MODEL_BUDGET, measureGlb, readGlb, type GlbCount, type GlbRead, type ModelBudget } from "./glb.js";
import { howHeld } from "./held.js";
import { buildItem, HAT_BUDGET, itemProblems, parseItem, type Item, type ItemFile, type ItemInput } from "./item.js";
import { SCRIPT_LIMITS } from "./play.js";

/** What an item made from a model is for: held in a hand, placed in a room, or worn on the head. */
export const MADE_KINDS = ["held", "placed", "worn"] as const;
export type MadeKind = (typeof MADE_KINDS)[number];

/** The most an item's own small picture (`thumb`) may weigh, in bytes: a world fetches no more of one. */
export const ITEM_THUMB_MOST = 200_000;

/** The pictures an item's `thumb` may be. */
export const THUMB_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ThumbType = (typeof THUMB_TYPES)[number];

/** The longest side an item may have, in metres: as NSWP-17 says. */
const LONGEST_SIDE = 4;

/** A file of a made item: its bytes, their hash, and what it is. */
export interface MadeFile {
  bytes: Uint8Array;
  sha256: string;
  type: string;
}

/** A made item's files: its model, and a picture and a script where it has them. */
export interface MadeFiles {
  model: MadeFile;
  thumb?: MadeFile;
  script?: MadeFile;
}

/** An item's description by its parts, its files apart: what a signer that saves them and writes the tags takes. */
export type MadeDescription = Omit<ItemInput, "model" | "thumb" | "script">;

export interface MakeItemOptions {
  title: string;
  /** Its name among its maker's items. Left out, made from its title; from its model's hash where the title has no letters for one. */
  d?: string;
  summary?: string;
  /** Left out, held. */
  kind?: MadeKind;
  /** Its own small picture, shown until its model is drawn. */
  thumb?: { bytes: Uint8Array; type: string };
  /** Which animation in the model goes with which moment. */
  clips?: ItemInput["clips"];
  /**
   * What it does of its own (protocol/17-items.md, "An item's own logic"): a script, its text, run only on the device
   * of whoever carries it, shut away from all but its own item, and only once they have said yes to it. At most
   * `SCRIPT_LIMITS.bytes`, as every world fetches one. Only a held thing's: a kit runs a script only while its item
   * is in a hand, so on a placed or worn thing it would never run, and is refused rather than published to sit idle.
   */
  script?: Uint8Array | string;
}

/** Why a model doesn't make an item: `readGlb`'s word, or one of these. */
export type MakeItemRefusal = Extract<GlbRead, { ok: false }>["why"] | "no-shape" | "too-large" | "over-hat" | "thumb" | "script" | "item";

export type MadeItem =
  | {
      ok: true;
      item: MadeDescription;
      files: MadeFiles;
      /** What its model measured, and what it counts. */
      size: [number, number, number];
      count: GlbCount;
      /** What its maker is told of it, none of it a refusal: how it is held where that is a guess. */
      notes: string[];
    }
  | { ok: false; why: MakeItemRefusal; words: string };

/** Why a file can't be an item's model, as `readGlb` says it, in words for its maker. */
export function modelWhy(why: Extract<GlbRead, { ok: false }>["why"], budget: ModelBudget = MODEL_BUDGET): string {
  switch (why) {
    case "not-glb":
      return "it isn't a binary glTF (.glb). Export it as one: in Godot, Scene → Export As → glTF 2.0, with the .glb ending; in Blender, File → Export → glTF 2.0, Format: glTF Binary";
    case "too-big":
      return `it is over ${budget.bytes / 1_000_000} MB`;
    case "outside":
      return "it names a file outside itself (a buffer or a picture at an address). Export it with everything packed inside";
    case "needs-more":
      return "it needs something a plain reader doesn't have (a compression such as Draco or Meshopt, or a picture that isn't PNG, JPEG or WebP). Export it without";
    case "over-budget":
      return `it is over the budget every world counts a carried model against: ${budget.triangles} triangles, ${budget.meshes} meshes, ${budget.materials} materials, pictures ${budget.texture} on a side`;
    case "unreadable":
      return "its contents couldn't be read";
  }
}

/** Why a hat's file is over the hat's limits, in a few plain words: "1,200 triangles of 800 at most". */
export function overHatLimits(bytes: number, count: GlbCount): string {
  const over: string[] = [];
  if (bytes > HAT_BUDGET.bytes) over.push(`${Math.ceil(bytes / 1000)} KB of ${HAT_BUDGET.bytes / 1000} KB at most`);
  if (count.triangles > HAT_BUDGET.triangles) over.push(`${count.triangles.toLocaleString("en")} triangles of ${HAT_BUDGET.triangles} at most`);
  if (count.meshes > HAT_BUDGET.meshes) over.push(`${count.meshes} parts of ${HAT_BUDGET.meshes} at most`);
  if (count.materials > HAT_BUDGET.materials) over.push(`${count.materials} materials of ${HAT_BUDGET.materials} at most`);
  if (count.texture > HAT_BUDGET.texture) over.push("a picture, which a hat may not have");
  if (count.joints > HAT_BUDGET.joints) over.push("a skeleton, which a hat may not have");
  if (count.morphs > HAT_BUDGET.morphs) over.push("shapes that morph, which a hat may not have");
  return over.join(", ") || "more than a hat may have";
}

/** How a carry worked out is said, for a maker. */
const CARRIED_AS = {
  side: "hanging from one hand as by a handle on its top",
  aimed: "round a handle under its back, the other hand cupped under it, aimed",
  front: "in two flat hands under it, before the chest",
  level: "upright before the body",
  shoulder: "at the shoulder",
} as const;

/**
 * What of how a thing that can be held is held is a guess (protocol/17-items.md, "Where it is held from"), for its
 * maker, or null where it says all of it. A warning, never a refusal: most things are held well enough by the guess.
 */
export function heldGuessed(item: Item): string | null {
  if (!(item.behaviors.includes("holdable") || item.fits.includes("hand-left") || item.fits.includes("hand-right"))) return null;
  const how = howHeld(item);
  if (!how.guessed) return null;
  const parts: string[] = [];
  if (!item.grips.length) parts.push(`says no grip: held by a guess, ${CARRIED_AS[how.carry]}`);
  else if (!item.carry) parts.push(`says no carry: carried by a guess, ${CARRIED_AS[how.carry]}`);
  if (item.sends.length && !item.muzzle) parts.push("says no muzzle: what it sends leaves from the middle of its front");
  return `${item.title} ${parts.join("; ")}. Add \`grip\` and \`carry\` (protocol/17-items.md, "Where it is held from") where it is held otherwise.`;
}

/** A name from a title: lower-case letters, digits and hyphens, at most 64. Empty where the title has none. */
export function nameFromTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");
}

/** What a picture's first bytes say it is, of the three a thumb may be; null for anything else. */
export function pictureType(b: Uint8Array): ThumbType | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

const EXT: Record<string, string> = { "model/gltf-binary": "glb", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "text/javascript": "js" };

/**
 * The description with its files at the addresses they are kept at: a maker's own host (`nswp make-item --host`), or
 * where a signer saved them. The hashes are the made files' own; an address is only a hint.
 */
export function itemWithFiles(made: MadeDescription, files: { model: ItemFile; thumb?: ItemFile; script?: ItemFile }): ItemInput {
  const { d, title, summary, ...rest } = made;
  return { d, title, ...(summary !== undefined ? { summary } : {}), model: files.model, ...(files.thumb ? { thumb: files.thumb } : {}), ...rest, ...(files.script ? { script: files.script } : {}) };
}

/** Where each made file would be under a host that keeps files by their hashes: `<host><sha256>.<ext>`. */
export function filesAt(host: string, files: MadeFiles): { model: ItemFile; thumb?: ItemFile; script?: ItemFile } {
  const base = host.endsWith("/") ? host : `${host}/`;
  const at = (f: MadeFile): ItemFile => ({ url: `${base}${f.sha256}.${EXT[f.type] ?? "bin"}`, sha256: f.sha256 });
  return { model: at(files.model), ...(files.thumb ? { thumb: at(files.thumb) } : {}), ...(files.script ? { script: at(files.script) } : {}) };
}

/**
 * An item from a model's bytes (a binary glTF), checked as every world will check it, or why it can't be one, in
 * words for its maker. Held: holdable, placed or in either hand, one box round it. Placed: in a room only, one box.
 * Worn: on the head, within a hat's far smaller limits (`HAT_BUDGET`), and nothing to bump into. A material named
 * `tint:<slot>` is a colour left to whoever has it, starting as the colour the material has.
 */
export function makeItem(glb: Uint8Array, o: MakeItemOptions): MadeItem {
  const kind: MadeKind = o.kind ?? "held";
  const no = (why: MakeItemRefusal, words: string): MadeItem => ({ ok: false, why, words });
  const read = readGlb(glb);
  if (!read.ok) return no(read.why, `It can't be an item's model: ${modelWhy(read.why)}.`);
  const measured = measureGlb(glb);
  if (!measured) return no("no-shape", "It can't be an item's model: it has no shape to measure.");
  if (measured.size.some((side) => side > LONGEST_SIDE))
    return no("too-large", `It is ${measured.size.join(" × ")} metres, and no side of an item may be longer than ${LONGEST_SIDE}. Scale it down where you made it: one unit is one metre.`);
  if (kind === "worn" && !readGlb(glb, HAT_BUDGET).ok) return no("over-hat", `It can't be worn: it has ${overHatLimits(glb.length, measured.count)}.`);
  let thumb: MadeFile | undefined;
  if (o.thumb) {
    const type = pictureType(o.thumb.bytes);
    if (!type || (o.thumb.type && o.thumb.type !== type)) return no("thumb", "Its picture isn't a PNG, JPEG or WebP.");
    if (o.thumb.bytes.length > ITEM_THUMB_MOST) return no("thumb", `Its picture is ${Math.ceil(o.thumb.bytes.length / 1000)} KB, and a world fetches ${ITEM_THUMB_MOST / 1000} KB at most of one.`);
    thumb = { bytes: o.thumb.bytes, sha256: bytesToHex(sha256(o.thumb.bytes)), type };
  }
  let script: MadeFile | undefined;
  if (o.script !== undefined) {
    if (kind !== "held") return no("script", `A script runs only while its item is held, and a ${kind} thing is never in a hand: make it held, or leave the script out.`);
    const bytes = typeof o.script === "string" ? new TextEncoder().encode(o.script) : o.script;
    let text = "";
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return no("script", "Its script isn't text (UTF-8).");
    }
    if (!text.trim()) return no("script", "Its script is empty.");
    if (bytes.length > SCRIPT_LIMITS.bytes) return no("script", `Its script is ${Math.ceil(bytes.length / 1000)} KB, and a world fetches ${SCRIPT_LIMITS.bytes / 1000} KB at most of one.`);
    script = { bytes, sha256: bytesToHex(sha256(bytes)), type: "text/javascript" };
  }
  const model: MadeFile = { bytes: glb, sha256: bytesToHex(sha256(glb)), type: "model/gltf-binary" };
  const [w, h, depth] = measured.size;
  const summary = o.summary?.trim();
  const item: MadeDescription = {
    d: o.d ?? (nameFromTitle(o.title) || `item-${model.sha256.slice(0, 8)}`),
    title: o.title,
    ...(summary ? { summary } : {}),
    size: measured.size,
    ...(kind === "worn" ? {} : { colliders: [{ shape: "box" as const, centre: [0, Math.round((h! / 2) * 1000) / 1000, 0] as [number, number, number], size: [w!, h!, depth!] as [number, number, number] }] }),
    ...(o.clips && Object.keys(o.clips).length ? { clips: o.clips } : {}),
    behaviors: kind === "held" ? ["holdable"] : kind === "worn" ? ["wearable"] : [],
    fits: kind === "held" ? ["place", "hand-left", "hand-right"] : kind === "worn" ? ["head"] : ["place"],
    ...(measured.tints.length ? { tints: measured.tints.map((t) => ({ slot: t.slot, label: t.slot[0]!.toUpperCase() + t.slot.slice(1), color: t.color })) } : {}),
  };
  if (!item.behaviors!.length) delete item.behaviors;
  // Checked as a signer will build it, at addresses standing in for wherever its files are kept.
  const files: MadeFiles = { model, ...(thumb ? { thumb } : {}), ...(script ? { script } : {}) };
  const whole = itemWithFiles(item, filesAt("https://files.invalid/", files));
  const problem = itemProblems(whole).errors[0];
  const built = problem ? null : buildItem({ ...whole, now: 0 });
  if (!built) return no("item", problem ? `That doesn't make an item: ${problem.message}.` : "That doesn't make an item.");
  const notes: string[] = [];
  const guessed = heldGuessed(parseItem({ ...built, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!);
  if (guessed) notes.push(guessed);
  return { ok: true, item, files, size: measured.size, count: measured.count, notes };
}
