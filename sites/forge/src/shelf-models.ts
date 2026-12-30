import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { assetId } from "./studio-assets.js";
import { onShelf } from "./studio-limits.js";
import type { Model } from "./studio-model.js";

/** What has been read from the shelf, or stood in a level here already, by its hash. */
const read = new Map<string, Model>();
const entry = (hash: string) => onShelf.find((p) => p.hash === hash);
export const shelfHas = (hash: string) => !!entry(hash);
export const fromShelf = (hash: string) => read.get(hash);
export function keepShelved(hash: string, model: Model) { if (entry(hash)) read.set(hash, model); }

/** A piece as this Forge's own build wrote it down. It comes from this page's address, never from what somebody says. */
export async function loadShelved(hash: string): Promise<Model> {
  const known = read.get(hash), piece = entry(hash);
  if (known) return known;
  if (!piece) throw Error("This piece isn't in this Forge's Library.");
  const answer = await fetch(new URL("./shelf/" + piece.id + ".json", document.baseURI), { credentials: "omit", signal: AbortSignal.timeout(8000) });
  if (!answer.ok) throw Error("This piece couldn't be opened. Try again.");
  const model = await answer.json() as Model;
  if (assetId(model) !== hash) throw Error("This piece couldn't be opened. Reload the page and try again.");
  read.set(hash, model);
  return model;
}

/**
 * What a page says in co-op when it has these very pieces on its shelf: most of them are far too large for one change, so there they
 * go by name. A later shelf is another number, and whoever has another one is told to reload.
 */
export const SHELVED = onShelf.length ? 2 ** 20 + parseInt(bytesToHex(sha256(new TextEncoder().encode(onShelf.map((p) => p.hash).sort().join()))).slice(0, 8), 16) : undefined;
