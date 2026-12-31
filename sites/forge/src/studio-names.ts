/**
 * What the things made in the Studio are called. The name stands beside the model, never in it: a world keeps a model by the
 * hash of its parts, an older Forge refuses a model with a field it doesn't know, and a thing already published keeps its
 * address when it gets a name. This browser remembers the names of the last models here; the account's draft carries its own.
 */
import { onShelf } from "./studio-limits.js";
import { furnitureTitle } from "./furniture-labels.js";
import { cleanLine, ITEM_LIMITS } from "@nswp/core";
import { assetId } from "./studio-assets.js";
import type { Model } from "./studio-model.js";

export const namesKey = "forge/studio/names/1";
const MOST = 64;
export const NAME_FIRST = "Give it a name first.";

export const cleanName = (name: unknown): string => cleanLine(name, ITEM_LIMITS.title);

/** A file's name from a thing's: "Ada's lamp" is "ada-s-lamp.glb". */
export const fileName = (name: string): string =>
  (name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "studio-model") + ".glb";

function read(): [hash: string, name: string][] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(namesKey) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((row) => {
      const name = Array.isArray(row) && typeof row[0] === "string" ? cleanName(row[1]) : "";
      return name ? [[row[0], name] as [string, string]] : [];
    }).slice(0, MOST);
  } catch {
    return [];
  }
}

export function nameOf(model: Model): string {
  const hash = assetId(model);
  return read().find(([h]) => h === hash)?.[1] ?? furnitureTitle(hash) ?? onShelf.find(p => p.hash === hash)?.title ?? "";
}

/** Nothing is written for a thing without a name. Where the browser keeps nothing, the name lasts as long as the page. */
export function keepName(model: Model, name: string): void {
  if (!name) return;
  const hash = assetId(model), list = read();
  if (list[0]?.[0] === hash && list[0][1] === name) return;
  try {
    localStorage.setItem(namesKey, JSON.stringify([[hash, name], ...list.filter(([h]) => h !== hash)].slice(0, MOST)));
  } catch { /* This browser keeps nothing, or is full. */ }
}
