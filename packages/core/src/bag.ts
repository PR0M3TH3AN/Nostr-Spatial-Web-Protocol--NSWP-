/**
 * What a person has: their bag (protocol/17-items.md, "A visitor's bag").
 *
 * A bag is a list of items, by their coordinates, kept by the person whose it is: ones they made, ones they took
 * up from someone else's site, ones a world gave them. It is one note, signed by their key, and public: what
 * someone carries is on show anyway.
 *
 * Like a follow list (people.ts), it is replaced whole each time. So it is changed the same careful way: from the
 * newest that can be found, one line at a time, keeping everything else, and never written from nothing unless
 * the person has said they have none.
 *
 * Nothing here signs anything or talks to a relay.
 */
import { isHex64, verifyEvent, type EventTemplate, type NostrEvent } from "./event.js";
import { decodeNaddr } from "./nip19.js";
import { ITEM_KIND } from "./layout.js";
import { SITE_MARKS } from "./rating.js";

/** A person's bag: addressable, one for each person. Experimental; not allocated by the NIPs process. */
export const BAG_KIND = 37308;
/** The one name a bag is kept under. */
export const BAG_D = "bag";

export const BAG_LIMITS = {
  /** No more than this many items are read from a bag. */
  items: 200,
} as const;

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** An item's coordinate as it may be used: `37303:<maker>:<name>`. "" for anything else. */
export function itemCoordinate(input: unknown): string {
  if (typeof input !== "string" || input.length > 200) return "";
  const [kind, maker, ...rest] = input.split(":");
  const d = rest.join(":");
  return kind === String(ITEM_KIND) && isHex64(maker) && NAME.test(d) ? `${ITEM_KIND}:${maker}:${d}` : "";
}

/** The items a bag names, in its order, each once. Empty for anything that isn't one. */
export function bagIn(event: Pick<NostrEvent, "tags"> | null | undefined): string[] {
  if (!event || !Array.isArray(event.tags)) return [];
  const seen = new Set<string>();
  for (const t of event.tags) {
    if (!Array.isArray(t) || t[0] !== "a") continue;
    const item = itemCoordinate(t[1]);
    if (item && seen.size < BAG_LIMITS.items) seen.add(item);
  }
  return [...seen];
}

/** The newest bag by this person among what relays returned, or null. Whose it is, is checked here. */
export function newestBag(events: readonly NostrEvent[], pubkey: string): NostrEvent | null {
  return (
    events
      .filter((e) => e.kind === BAG_KIND && e.pubkey === pubkey && Array.isArray(e.tags) && e.tags.some((t) => t[0] === "d" && t[1] === BAG_D))
      .sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1))[0] ?? null
  );
}

/**
 * A bag with one item put in or taken out, ready to be signed by its owner. Null when there is nothing to sign:
 * no change asked for, something that isn't an item, one already there, one that isn't, or no bag to change
 * unless `fromNothing` says the person truly has none. Everything else in it is kept as it was.
 */
/**
 * The colours a person chose for the things in their bag, where they chose any: for each item, its tints by name.
 * They are part of how they carry it, so they are in the bag: a `tint` line naming the item, then
 * `<slot>=#rrggbb` for each. Only for items that are in the bag.
 */
export function bagTints(event: Pick<NostrEvent, "tags"> | null | undefined): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!event || !Array.isArray(event.tags)) return out;
  const has = new Set(bagIn(event));
  for (const t of event.tags) {
    if (!Array.isArray(t) || t[0] !== "tint") continue;
    const item = itemCoordinate(t[1]);
    if (!item || !has.has(item) || out[item]) continue;
    const tints: Record<string, string> = {};
    for (const word of t.slice(2, 6)) {
      const [slot, color] = typeof word === "string" ? word.split("=") : [];
      if (slot && /^[a-z][a-z0-9-]{0,23}$/.test(slot) && /^#[0-9a-f]{6}$/.test(color ?? "")) tints[slot] = color!;
    }
    out[item] = tints;
  }
  return out;
}

/**
 * A bag with the colours of one thing in it changed, ready to be signed by its owner. Null when there is nothing
 * to sign: no bag, a thing that isn't in it, or the colours it already has. Everything else is kept as it was.
 */
export function tintBag(newest: Pick<NostrEvent, "kind" | "created_at" | "tags"> | null, change: { item: string; tints: Record<string, string>; now: number }): EventTemplate | null {
  if (!newest || newest.kind !== BAG_KIND || !Array.isArray(newest.tags)) return null;
  const item = itemCoordinate(change.item);
  if (!item || !bagIn(newest).includes(item)) return null;
  const words = Object.entries(change.tints ?? {})
    .filter(([slot, color]) => /^[a-z][a-z0-9-]{0,23}$/.test(slot) && /^#[0-9a-f]{6}$/.test(color))
    .slice(0, 4)
    .map(([slot, color]) => `${slot}=${color}`);
  const was = bagTints(newest)[item] ?? {};
  if (JSON.stringify(Object.entries(was).map(([s, c]) => `${s}=${c}`)) === JSON.stringify(words)) return null;
  const kept = newest.tags.filter((t) => Array.isArray(t) && t.every((x) => typeof x === "string") && !SITE_MARKS.includes(t[0] ?? "") && t[0] !== "d" && t[0] !== "alt" && !(t[0] === "tint" && itemCoordinate(t[1]) === item)).map((t) => [...t]);
  return {
    kind: BAG_KIND,
    created_at: Math.max(Math.floor(change.now), newest.created_at + 1),
    tags: [["d", BAG_D], ...kept, ...(words.length ? [["tint", item, ...words]] : []), ["alt", "A bag: the items this person has"]],
    content: "",
  };
}

export function changeBag(newest: Pick<NostrEvent, "kind" | "created_at" | "tags"> | null, change: { add?: string; remove?: string; relay?: string; now: number; fromNothing?: boolean }): EventTemplate | null {
  if (newest && (newest.kind !== BAG_KIND || !Array.isArray(newest.tags))) return null;
  if (!newest && !change.fromNothing) return null;
  const add = itemCoordinate(change.add);
  const remove = itemCoordinate(change.remove);
  if ((add === "") === (remove === "")) return null;
  const which = add || remove;
  // A mark a signer put on the last one is that signer's to write again: it isn't carried along.
  const had = newest ? newest.tags.filter((t) => Array.isArray(t) && t.every((x) => typeof x === "string") && !SITE_MARKS.includes(t[0] ?? "") && t[0] !== "d" && t[0] !== "alt") : [];
  const names = (t: string[]) => t[0] === "a" && itemCoordinate(t[1]) === which;
  const has = had.some(names);
  if (add ? has : !has) return null;
  if (add && bagIn({ tags: had }).length >= BAG_LIMITS.items) return null;
  const kept = add ? [...had.map((t) => [...t]), ["a", add, ...(change.relay ? [change.relay] : [])]] : had.filter((t) => !names(t) && !(t[0] === "tint" && itemCoordinate(t[1]) === which)).map((t) => [...t]);
  return {
    kind: BAG_KIND,
    created_at: Math.max(Math.floor(change.now), newest ? newest.created_at + 1 : 0),
    tags: [["d", BAG_D], ...kept, ["alt", "A bag: the items this person has"]],
    content: "",
  };
}

// ---- A world adding one thing it offers to its visitor's bag (BitLogin's `bagAdd`; its docs/bag-add.md). A world never
// signs a bag, nor hands one over to be signed: it names one item, and the visitor's signer finds the newest bag, puts
// that item last and signs. Only what the world's own file offers (`items_offered`) is added.

/** Why a signer said no to adding one thing, where it says: the bag is full, couldn't be read, the item isn't one it may add, or too many asks. */
export const BAG_ADD_REFUSALS = ["full", "unread", "item", "slow"] as const;
export type BagAddRefusal = (typeof BAG_ADD_REFUSALS)[number];

/** The most entries of a world's `items_offered` that are read. */
export const ITEMS_OFFERED_MOST = 60;

/**
 * What a signer gave back for an added item is the visitor's bag with that item in it: a bag (kind 37308, `d` bag),
 * signed by their key, naming the item. A world never publishes or trusts an answer without this.
 */
export function isBagAdded(event: unknown, o: { pubkey: string | null; item: string }): event is NostrEvent {
  const item = itemCoordinate(o.item);
  if (!o.pubkey || !item || !verifyEvent(event) || event.pubkey !== o.pubkey || event.kind !== BAG_KIND) return false;
  if (!event.tags.some((t) => t[0] === "d" && t[1] === BAG_D)) return false;
  return bagIn(event).includes(item);
}

/** One entry of `items_offered`: an item's coordinate, or an `naddr` naming one (its relays kept for the signer). "" otherwise. */
export function offeredItem(input: unknown): string {
  if (typeof input !== "string") return "";
  const item = itemCoordinate(input);
  if (item) return item;
  if (!input.startsWith("naddr1") || input.length > 1000) return "";
  try {
    const a = decodeNaddr(input);
    return a.kind === ITEM_KIND && itemCoordinate(`${a.kind}:${a.pubkey}:${a.identifier}`) ? input : "";
  } catch {
    return "";
  }
}

/** The item an entry of `items_offered` names, by its coordinate. "" for one that names none. */
export function offeredCoordinate(entry: string): string {
  const item = itemCoordinate(entry);
  if (item) return item;
  try {
    const a = decodeNaddr(entry);
    return itemCoordinate(`${a.kind}:${a.pubkey}:${a.identifier}`);
  } catch {
    return "";
  }
}

/**
 * What a world offers to put in its visitors' bags, from its manifest (or its world.json): `items_offered`, each an
 * item's coordinate or an `naddr` naming one, the first `ITEMS_OFFERED_MOST` read, each once. Empty where it says none.
 */
export function itemsOffered(manifest: unknown): string[] {
  const list = manifest && typeof manifest === "object" ? (manifest as { items_offered?: unknown; itemsOffered?: unknown }).items_offered ?? (manifest as { itemsOffered?: unknown }).itemsOffered : undefined;
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of list.slice(0, ITEMS_OFFERED_MOST)) {
    const e = offeredItem(entry);
    const c = e ? offeredCoordinate(e) : "";
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(e);
  }
  return out;
}
