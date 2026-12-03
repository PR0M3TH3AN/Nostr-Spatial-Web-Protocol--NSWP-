/**
 * A world's own lists of the items it takes (protocol/17-items.md, "A world's lists"), beside its rule for items
 * (`items`: `none`, `allowed` or `play`). In its world.json `items_only` and `items_refused`; in its announcement one
 * `["items-only", <entry>]` or `["items-refused", <entry>]` tag for each entry, so a door can say so before anyone
 * goes in.
 *
 * An entry is an item's coordinate (`37303:<maker>:<name>`) or a maker's key (64 lowercase hex), which names every
 * item that maker makes. One that is neither is skipped and counted: never read as "every item".
 *
 * - `none` refuses every item, whatever the lists say.
 * - `items_only`: only the items and makers it names. Present but with nothing usable in it, it lets nothing in.
 * - `items_refused`: every item but those it names.
 * - Both: a refusal beats an allowing.
 *
 * The world decides, never the item: a refused item isn't drawn on anyone, its script doesn't run, nothing it sends
 * out is taken, and its holder is told so on it. It stays in their bag, which is theirs.
 */
import { itemCoordinate, itemsOffered, offeredCoordinate } from "./bag.js";
import { cleanItemsRule } from "./constants.js";
import { isHex64 } from "./event.js";
import { ITEM_KIND } from "./layout.js";

/**
 * The most entries in either list. Each entry is at most about 140 bytes as a tag, so both lists full are about
 * 18 KB: well inside the 64 KB many relays take for one event, in an announcement every door and lobby fetches. A
 * maker's key names all of their items in one entry. Past this, `nswp sign-world` refuses to sign, and a reader
 * ignores the rest.
 */
export const ITEMS_LISTED_MOST = 64;

/** What the holder of an item a world refuses is told, on that item: the same words everywhere. */
export const ITEM_REFUSED_WORDS = "Not allowed here";

/** A world's lists: each one left out where the world didn't say it. */
export interface ItemLists {
  items_only?: string[];
  items_refused?: string[];
}

/** One entry as it may be used: an item's coordinate or a maker's key, or "" for anything else. */
const entryOf = (input: unknown): string => {
  if (typeof input !== "string") return "";
  if (/^[0-9a-f]{64}$/.test(input)) return input;
  // A maker's key in a coordinate is lowercase too, as every key is written here.
  if (!/^37303:[0-9a-f]{64}:/.test(input)) return "";
  const item = itemCoordinate(input);
  return item && item === input ? item : "";
};

/**
 * A world's lists as they may be used, from its world.json (or a parsed `World`), with how many entries were skipped
 * as malformed and how many past `ITEMS_LISTED_MOST` were left out. A list said in some other shape than a list is
 * taken as present and empty: `items_only` then lets nothing in, and `items_refused` refuses nothing.
 */
export function cleanItemLists(world: unknown): { lists: ItemLists; skipped: number; over: number } {
  const lists: ItemLists = {};
  let skipped = 0;
  let over = 0;
  const said = world && typeof world === "object" ? (world as Record<string, unknown>) : {};
  for (const key of ["items_only", "items_refused"] as const) {
    if (said[key] === undefined) continue;
    const raw = Array.isArray(said[key]) ? (said[key] as unknown[]) : [];
    if (!Array.isArray(said[key])) skipped++;
    over += Math.max(0, raw.length - ITEMS_LISTED_MOST);
    const out: string[] = [];
    for (const entry of raw.slice(0, ITEMS_LISTED_MOST)) {
      const e = entryOf(entry);
      if (!e) skipped++;
      else if (!out.includes(e)) out.push(e);
    }
    lists[key] = out;
  }
  return { lists, skipped, over };
}

/**
 * Whether a world takes this item: by its rule for items and its own lists. `world` is its world.json or a parsed
 * `World` (`items`, `items_only`, `items_refused`); `item` an item's coordinate, or an item's `maker` and `d`.
 * Something that isn't an item is never taken.
 */
export function itemAllowed(world: unknown, item: string | { maker: string; d: string } | null | undefined): boolean {
  const said = world && typeof world === "object" ? (world as { items?: unknown }) : {};
  if (cleanItemsRule(said.items) === "none") return false;
  const coordinate = typeof item === "string" ? itemCoordinate(item) : item && isHex64(item.maker) ? itemCoordinate(`${ITEM_KIND}:${item.maker}:${item.d}`) : "";
  if (!coordinate) return false;
  const maker = coordinate.split(":")[1]!;
  const { lists } = cleanItemLists(world);
  const names = (list: string[]) => list.includes(coordinate) || list.includes(maker);
  if (lists.items_refused && names(lists.items_refused)) return false;
  if (lists.items_only && !names(lists.items_only)) return false;
  return true;
}

/**
 * A world's rule for items as words for a visitor, on a door or at the Airlock: only where it is not the ordinary
 * one. A place where items are part of the game is always said, and so is one that has turned them off, for
 * whoever is carrying something; and one with lists of its own, where some items are refused. Null where they
 * simply work. `rule` is the rule's word, or the world itself (`items`, `items_only`, `items_refused`).
 */
export function itemsWords(rule: unknown): string | null {
  const world = rule && typeof rule === "object" ? rule : { items: rule };
  const r = cleanItemsRule((world as { items?: unknown }).items);
  if (r === "play") return "Items are part of play here";
  if (r === "none") return "No items here";
  const { lists } = cleanItemLists(world);
  return lists.items_only !== undefined || (lists.items_refused?.length ?? 0) > 0 ? "Only some items here" : null;
}

/**
 * What is wrong with a world's lists of items as its maker wrote them (its world.json), or null where nothing is:
 * either list too long or not a list, an entry that is neither an item nor a maker, or an item it offers
 * (`items_offered`) that its own rule or lists refuse. `nswp sign-world` and the builds refuse a world with one.
 */
export function itemListsIssue(input: unknown): string | null {
  const said = (input ?? {}) as Record<string, unknown>;
  for (const key of ["items_only", "items_refused"] as const) {
    const list = said[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) return `"${key}" must be a list of items' coordinates (37303:<maker>:<name>) and makers' keys (64 lowercase hex).`;
    if (list.length > ITEMS_LISTED_MOST) return `"${key}" names ${list.length}; a world's list of items may name at most ${ITEMS_LISTED_MOST}. A maker's key names all of their items at once.`;
  }
  const { skipped } = cleanItemLists(said);
  if (skipped) return `${skipped} entr${skipped === 1 ? "y" : "ies"} in "items_only" or "items_refused" ${skipped === 1 ? "isn't" : "aren't"} an item's coordinate (37303:<maker>:<name>) or a maker's key (64 lowercase hex).`;
  const refused = itemsOffered(said).filter((entry) => !itemAllowed(said, offeredCoordinate(entry)));
  if (refused.length) return `it offers ${refused.join(", ")} in "items_offered", which its own "items" rule or lists refuse. A world can't offer what it refuses.`;
  return null;
}
