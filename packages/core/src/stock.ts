/**
 * What a world stocks: the paid things it sells as a shop, so that the share a maker offers "the place" (the world the
 * buyer stood in, `place` in shares.ts) is paid to it when one is bought there (protocol/10-identity.md, "Shares";
 * docs/plans/selling-in-its-final-form.md, decision 2).
 *
 * In its world.json `stock`; in its announcement one `["stock", <entry>]` tag for each entry, beside `items-only` and
 * `items-refused`. So it is signed by the world's own key, and read wherever its announcement is.
 *
 * An entry is a thing's coordinate (`<kind>:<maker's key>:<name>`, any addressable kind: an item, a skin, later an
 * agent's skill) or a maker's key (64 lowercase hex), which names everything that maker sells. One that is neither is
 * skipped and counted: never read as "everything". A world names at most `ITEMS_LISTED_MOST`.
 *
 * It is a list of its own, not `items_only`: a world that takes every item can stock some of them without being put
 * into "only these" for everyone else. It stocks only what it takes: an item its rule or its own lists refuse is never
 * stocked, whatever `stock` says.
 *
 * Nothing in the kit pays by it. It says only whether a world stocks a thing, for the selling service and the sign-in
 * address to read the same way.
 */
import { cleanItemsRule } from "./constants.js";
import { ITEMS_LISTED_MOST, itemAllowed } from "./item-lists.js";
import { ITEM_KIND } from "./layout.js";

/** The tag a world's announcement says what it stocks in, once for each entry. */
export const STOCK_TAG = "stock";

/** One entry as it may be used: a thing's coordinate or a maker's key, or "" for anything else. */
const entryOf = (input: unknown): string => {
  if (typeof input !== "string") return "";
  if (/^[0-9a-f]{64}$/.test(input)) return input;
  // An addressable thing: a kind from 30000 to 39999, a maker's key in lowercase, and a name of at most 200 characters.
  const m = /^(3[0-9]{4}):([0-9a-f]{64}):([^\s:]{1,200})$/.exec(input);
  return m ? input : "";
};

/**
 * What a world stocks, as it may be used, from its world.json (or a parsed `World`), with how many entries were
 * skipped as malformed and how many past `ITEMS_LISTED_MOST` were left out. Left out where it named none.
 */
export function cleanStock(world: unknown): { stock?: string[]; skipped: number; over: number } {
  const said = world && typeof world === "object" ? (world as Record<string, unknown>).stock : undefined;
  if (said === undefined) return { skipped: 0, over: 0 };
  const list = Array.isArray(said) ? said : [];
  const stock: string[] = [];
  let skipped = 0;
  for (const e of list.slice(0, ITEMS_LISTED_MOST)) {
    const entry = entryOf(e);
    if (!entry) skipped++;
    else if (!stock.includes(entry)) stock.push(entry);
  }
  return { stock, skipped, over: Math.max(0, list.length - ITEMS_LISTED_MOST) };
}

/**
 * Whether a world stocks this thing: `thing` is its coordinate. It names it, or its maker; and, where it is an item,
 * the world takes it (its rule for items and its own lists). Something that isn't a coordinate is never stocked.
 */
export function stocks(world: unknown, thing: unknown): boolean {
  // A thing's coordinate, not a maker's key: a maker is never itself a thing bought.
  if (typeof thing !== "string" || !entryOf(thing) || /^[0-9a-f]{64}$/.test(thing)) return false;
  const { stock } = cleanStock(world);
  if (!stock) return false;
  const maker = thing.split(":")[1]!;
  if (!stock.includes(thing) && !stock.includes(maker)) return false;
  if (thing.startsWith(`${ITEM_KIND}:`)) return itemAllowed(world, thing);
  return true;
}

/**
 * What is wrong with what a world stocks as its maker wrote it (its world.json), or null where nothing is: not a list,
 * too long, an entry that is neither a thing nor a maker, or an item it stocks that its own rule or lists refuse.
 * For `nswp sign-world` and the builds to refuse, as they refuse a malformed list of items.
 */
export function stockIssue(input: unknown): string | null {
  const said = (input ?? {}) as Record<string, unknown>;
  if (said.stock === undefined) return null;
  if (!Array.isArray(said.stock)) return `"stock" must be a list of things' coordinates (<kind>:<maker>:<name>) and makers' keys (64 lowercase hex).`;
  if (said.stock.length > ITEMS_LISTED_MOST) return `"stock" names ${said.stock.length}; a world may stock at most ${ITEMS_LISTED_MOST}. A maker's key names everything they sell at once.`;
  const { stock = [], skipped } = cleanStock(said);
  if (skipped) return `${skipped} entr${skipped === 1 ? "y" : "ies"} in "stock" ${skipped === 1 ? "isn't" : "aren't"} a thing's coordinate (<kind>:<maker>:<name>) or a maker's key (64 lowercase hex).`;
  if (cleanItemsRule(said.items) === "none" && stock.some((e) => e.startsWith(`${ITEM_KIND}:`))) return `it stocks items, and its "items" rule is "none". A world can't stock what it refuses.`;
  const refused = stock.filter((e) => e.startsWith(`${ITEM_KIND}:`) && !itemAllowed(said, e));
  if (refused.length) return `it stocks ${refused.join(", ")}, which its own "items" rule or lists refuse. A world can't stock what it refuses.`;
  return null;
}
