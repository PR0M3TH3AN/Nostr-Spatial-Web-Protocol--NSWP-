/**
 * An item made on a page, put to the visitor's signer to save and sign at one press (BitLogin's `item` ask; the
 * Forge, docs/backlog/forge-makes-items-and-looks.md). The world hands over the description by its parts and the
 * files' bytes (`makeItem`'s result). The signer saves the files where the person keeps theirs, writes every tag
 * itself with the addresses they were saved at, shows the item in words, signs and publishes it. `isItemAsked` is how
 * the world checks that what came back is exactly that item: the same tags `buildItem` writes from that description
 * and those files, at addresses that name the files' own hashes.
 */
import type { NostrEvent } from "./event.js";
import { buildItem, parseItem, type ItemFile } from "./item.js";
import { itemWithFiles, type MadeDescription, type MadeFiles } from "./make-item.js";

/** What a signer may say when it refuses an item, where the world can be told something true. */
export const ITEM_REFUSALS = ["guest", "item", "files", "host", "slow"] as const;
export type ItemRefusal = (typeof ITEM_REFUSALS)[number];

/** The pictures an `item` ask takes: PNG and WebP (a JPEG that `makeItem` takes is refused there). */
export const ITEM_ASK_PICTURES = ["image/png", "image/webp"] as const;

/** The `item` ask's body: the description, with a script's bytes in it, and the model's and picture's beside it. */
export interface ItemAskBody {
  item: MadeDescription & { script?: { bytes: Uint8Array } };
  model: { bytes: Uint8Array };
  thumb?: { bytes: Uint8Array };
}

/** The ask's body for a made item. */
export function itemAskOf(made: { item: MadeDescription; files: MadeFiles }): ItemAskBody {
  return {
    item: { ...made.item, ...(made.files.script ? { script: { bytes: made.files.script.bytes } } : {}) },
    model: { bytes: made.files.model.bytes },
    ...(made.files.thumb ? { thumb: { bytes: made.files.thumb.bytes } } : {}),
  };
}

/** Whether an address names a file by its hash, as a file host keeps it: its last part is the hash, with or without an extension. */
function namesHash(url: string, sha256: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) return false;
    const last = u.pathname.split("/").pop() ?? "";
    return last === sha256 || last.startsWith(`${sha256}.`);
  } catch {
    return false;
  }
}

/**
 * The files where they were saved, if a signed note is exactly the item that was asked for: the asker's key, kind
 * 37303, the very tags `buildItem` writes from that description with those files, each at an address naming its own
 * hash. Null for anything else. Its signature is checked by whoever took it.
 */
export function isItemAsked(signed: Pick<NostrEvent, "kind" | "pubkey" | "tags" | "content" | "created_at" | "id" | "sig">, asked: { pubkey: string; item: MadeDescription; files: MadeFiles }): { model: ItemFile; thumb?: ItemFile; script?: ItemFile } | null {
  if (!signed || signed.pubkey !== asked.pubkey || !Array.isArray(signed.tags)) return null;
  const read = parseItem(signed as NostrEvent);
  if (!read) return null;
  const at = (want: { sha256: string } | undefined, got: ItemFile | null): ItemFile | undefined | null => {
    if (!want) return got ? null : undefined;
    return got && got.sha256 === want.sha256 && namesHash(got.url, want.sha256) ? got : null;
  };
  const model = at(asked.files.model, read.model);
  const thumb = at(asked.files.thumb, read.thumb);
  const script = at(asked.files.script, read.script);
  if (!model || thumb === null || script === null) return null;
  const files = { model, ...(thumb ? { thumb } : {}), ...(script ? { script } : {}) };
  const built = buildItem({ ...itemWithFiles(asked.item, files), now: signed.created_at });
  if (!built || built.kind !== signed.kind || built.content !== signed.content) return null;
  return JSON.stringify(built.tags) === JSON.stringify(signed.tags) ? files : null;
}
