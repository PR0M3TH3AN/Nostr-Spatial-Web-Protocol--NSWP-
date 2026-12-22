/**
 * An item's own picture (`thumb`, protocol/17-items.md, "An item's picture"), for whoever shows one: a world's Bag, a
 * shop's list, a shop's page for one item. Only the item's maker writes it, in the note they sign, and anyone may be a
 * maker: so it is a stranger's file, taken only if it is what the note named and small enough to be drawn safely.
 * Nothing here fetches or draws: it says where to ask, in order, and whether the bytes that came may be shown.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { FILE_HOSTS, fileAt, hintProblem, onceEachHost } from "./file-hosts.js";
import { pictureSize } from "./glb.js";
import type { ItemFile } from "./item.js";

/** The most an item's own small picture (`thumb`) may weigh, in bytes: a world fetches no more of one. */
export const ITEM_THUMB_MOST = 200_000;

/** The pictures an item's `thumb` may be. */
export const THUMB_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ThumbType = (typeof THUMB_TYPES)[number];

/** The most an item's picture may measure along either side, in pixels: a small file can unpack to a huge picture. */
export const ITEM_PICTURE_SIDE = 1024;

/** What a picture's own header says of it. */
export interface ItemPictureSize {
  type: ThumbType;
  width: number;
  height: number;
}

/** What a picture's first bytes say it is, of the three a thumb may be; null for anything else. */
export function pictureType(b: Uint8Array): ThumbType | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** A PNG's, JPEG's or WebP's type and size, from its header alone: nothing is unpacked. Null where it can't be read. */
export function itemPictureSize(bytes: Uint8Array): ItemPictureSize | null {
  const type = pictureType(bytes);
  const size = type && pictureSize(bytes);
  return size && size[0] > 0 && size[1] > 0 ? { type, width: size[0], height: size[1] } : null;
}

/** Why a file isn't shown as an item's picture: too many bytes, not the file its note named, not a picture, too many pixels. */
export type ItemPictureFault = "bytes" | "hash" | "type" | "side";

/**
 * Whether the bytes that came for an item's picture may be shown, before anything unpacks them. `ok` with its type and
 * size, or why not. Give the fetch `ITEM_THUMB_MOST` too, so that no more than that is ever read.
 */
export function checkItemPicture(bytes: Uint8Array, hash: string): ({ ok: true } & ItemPictureSize) | { ok: false; why: ItemPictureFault } {
  if (bytes.length > ITEM_THUMB_MOST) return { ok: false, why: "bytes" };
  if (bytesToHex(sha256(bytes)) !== hash) return { ok: false, why: "hash" };
  const size = itemPictureSize(bytes);
  if (!size) return { ok: false, why: "type" };
  if (size.width > ITEM_PICTURE_SIDE || size.height > ITEM_PICTURE_SIDE) return { ok: false, why: "side" };
  return { ok: true, ...size };
}

/**
 * Where to ask for an item's picture, in order: the file hosts by its hash, then the address its note gives, where that
 * may be asked at all (`hintProblem`). The hosts first, unlike a model's: a shop shows many makers' things in one list,
 * and asking ours first tells the fewest hosts who is looking. A host under two names is asked under one of them.
 */
export function itemPictureAddresses(thumb: ItemFile, hosts: readonly string[] = FILE_HOSTS): string[] {
  const own = hintProblem(thumb.url, thumb.sha256) === null ? [thumb.url] : [];
  return onceEachHost([...hosts.map((host) => fileAt(host, thumb.sha256, thumb.url)), ...own]);
}
