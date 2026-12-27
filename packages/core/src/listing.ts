/**
 * A listing: a thing for sale, as its seller signed it (docs/plans/paying-for-things.md, section 4;
 * protocol/10-identity.md, "A listing").
 *
 * A world sells nothing itself. Its seller signs a note saying what is for sale, for how much and for how long, and
 * naming the service that sells it; a world that is paid names such notes as what it is entered by (`access`, in its
 * announcement and its manifest: protocol/01-worlds.md). This file reads one so that its name, its price and how
 * long it lasts can be shown before anyone is asked to pay. It reads what it is given: no key, no network.
 *
 * What is shown here is only ever shown. The visitor's own sign-in address reads the listing again for itself
 * before it asks them to pay, and the selling service holds the price it registered: nothing a world shows decides
 * what is charged.
 */
import { verifyEvent, type NostrEvent } from "./event.js";
import { cleanListing, cleanThingSold, listingSeller, RECEIPT_ISSUERS, type ReceiptIssuer } from "./receipt.js";
import { PLATFORM_TAG, readPlatforms, readShares, SHARE_TAG, type Share } from "./shares.js";

/** The kind a listing is: application data, addressed by its own name. */
export const LISTING_KIND = 30078;
/**
 * The least anything is sold for, in sats (the owner, 2026-11-21: section 13, 28 and 39). The selling service
 * registers nothing under it and the sign-in address shows no purchase under it; the kit shows nothing for sale
 * under it either.
 */
export const LEAST_PRICE_SATS = 500;
/** How many listings a world may be entered by: a day, a month, a year, for good, and room for a few more. */
export const ACCESS_MOST = 8;
/** How a listing says it is sold through a service that signs receipts. */
const DELIVERY = "seller-unlock-service-v1";
/** The longest a listing's name is shown at. */
const NAME_MOST = 80;

/** What a listing says, once it has been checked. */
export interface Listing {
  /** Its coordinate: `30078:<the seller's key>:<its name>`. */
  readonly coordinate: string;
  /** Who sells it: the key that signed it. */
  readonly seller: string;
  /** What it is called, in the seller's words. Plain text, and theirs: show it as a name, never as a fact. */
  readonly name: string;
  /** What it costs, in sats. */
  readonly sats: number;
  /** How long it lasts, in seconds, or null for something bought for good. */
  readonly term: number | null;
  /** What buying it gives, where it says: the coordinate of a world or an item. "" where it doesn't. */
  readonly for: string;
  /** The service that sells it and signs its receipts: one the kit believes. */
  readonly issuer: ReceiptIssuer;
}

export type ListingRefusal = "not-a-listing" | "other-seller" | "not-signed" | "other-listing" | "not-for-sale" | "unknown-service" | "too-cheap" | "shared";
export type ListingRead = { readonly ok: true; readonly listing: Listing } | { readonly ok: false; readonly why: ListingRefusal };

const no = (why: ListingRefusal): ListingRead => ({ ok: false, why });
const only = (tags: readonly string[][], name: string): string[] | null => {
  const found = tags.filter((t) => t[0] === name);
  return found.length === 1 ? found[0]! : null;
};

/**
 * A name as it may be shown: one line of plain text, at most eighty characters, with nothing in it a reader can't
 * see. Control characters and the marks that hide or reorder text are dropped, so a name can't rearrange the line
 * it is shown on.
 */
export function cleanListingName(input: unknown): string {
  if (typeof input !== "string") return "";
  const seen = Array.from(input.normalize("NFC")).filter((ch) => {
    const c = ch.codePointAt(0)!;
    return c >= 0x20 && !(c >= 0x7f && c <= 0x9f) && !(c >= 0x200b && c <= 0x200f) && !(c >= 0x2028 && c <= 0x202f) && !(c >= 0x2060 && c <= 0x206f) && c !== 0xfeff;
  });
  return Array.from(seen.join("").trim()).slice(0, NAME_MOST).join("").trim();
}

/**
 * Read a listing a relay gave, as the one asked for. Good only if all of these hold, and refused with the first
 * that doesn't:
 *
 * - it is a note of the listing's kind, and `coordinate` is a listing's coordinate;
 * - it was signed by the seller the coordinate names (`other-seller`: nobody prices what isn't theirs), and the
 *   signature is real (`not-signed`);
 * - its own name is the one in the coordinate (`other-listing`);
 * - it is for sale now, through a service that signs receipts (`not-for-sale`);
 * - it has one price, in whole sats, and, if it lasts a time, says so once and properly (`not-a-listing`);
 * - the service it names is one whose receipts the kit believes (`unknown-service`): a purchase anywhere else
 *   would end in a receipt nothing here could take;
 * - it costs at least `LEAST_PRICE_SATS` (`too-cheap`);
 * - its price is not divided between several people (`shared`): shares are written down and not in force, and
 *   selling such a listing with them ignored would pay the seller what they wrote was someone else's.
 *
 * `issuers` is for a test or a trial against a service on one machine. Nothing in the kit lets a page pass it.
 */
export function readListing(event: unknown, coordinate: string, o: { issuers?: readonly ReceiptIssuer[] } = {}): ListingRead {
  const wanted = cleanListing(coordinate);
  const e = event as NostrEvent | null;
  if (!wanted || !e || typeof e !== "object" || e.kind !== LISTING_KIND || typeof e.content !== "string" || e.content.length > 8000) return no("not-a-listing");
  if (!Array.isArray(e.tags) || !e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string"))) return no("not-a-listing");
  if (e.pubkey !== listingSeller(wanted)) return no("other-seller");
  let signed = false;
  try {
    // A copy is checked: checking must never change what the caller holds.
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  const d = only(e.tags, "d");
  if (!d || `${LISTING_KIND}:${e.pubkey}:${d[1] ?? ""}` !== wanted) return no("other-listing");
  if (only(e.tags, "status")?.[1] !== "active" || only(e.tags, "br:delivery")?.[1] !== DELIVERY) return no("not-for-sale");
  const price = only(e.tags, "price");
  if (!price || price[2] !== "SAT" || !/^[1-9][0-9]{0,11}$/.test(price[1] ?? "")) return no("not-a-listing");
  const sats = Number(price[1]);
  // How long it lasts: said once, in whole seconds, or not said at all (bought for good). A term that doesn't
  // read is never taken as "for good".
  const terms = e.tags.filter((t) => t[0] === "nswp:term");
  if (terms.length > 1 || (terms.length === 1 && (terms[0]!.length !== 2 || !/^[1-9][0-9]{0,9}$/.test(terms[0]![1] ?? "")))) return no("not-a-listing");
  const term = terms.length ? Number(terms[0]![1]) : null;
  const issuer = (o.issuers ?? RECEIPT_ISSUERS).find((i) => i.service === only(e.tags, "br:unlock-service")?.[1] && i.pubkey === only(e.tags, "br:unlock-service-pubkey")?.[1]);
  if (!issuer) return no("unknown-service");
  if (sats < LEAST_PRICE_SATS) return no("too-cheap");
  if (e.tags.some((t) => t[0] === SHARE_TAG)) return no("shared");
  let words: { title?: unknown; name?: unknown } = {};
  try {
    const parsed: unknown = JSON.parse(e.content || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) words = parsed as typeof words;
  } catch {
    words = {};
  }
  // Its name: the seller's own, from the tag or the words inside, and failing those the name it is filed under.
  const name = cleanListingName(only(e.tags, "title")?.[1]) || cleanListingName(words.title) || cleanListingName(words.name) || cleanListingName(d[1]);
  const said = only(e.tags, "nswp:for")?.[1] ?? "";
  return { ok: true, listing: { coordinate: wanted, seller: e.pubkey, name, sats, term, for: /^3730[0-9]:[0-9a-f]{64}:[^\s]{1,200}$/.test(said) ? said : "", issuer } };
}

/**
 * A thing for sale through a platform: the maker's own note for it (an item, a skin, a world), which is its listing
 * (protocol/10-identity.md, "A maker's own note as the listing"). Read as a buyer's kit reads one, to show its price.
 */
export interface ThingForSale {
  /** Its own coordinate, which is also what a receipt for it names: a hat's `37303:<the maker's key>:<its name>`. */
  readonly coordinate: string;
  /** Who made it: the key that signed it. */
  readonly maker: string;
  /** The platform that sells it here, among those its note names: the seller of record, paid last. */
  readonly platform: string;
  /** Every platform its note names (`nswp:platform`), in order. */
  readonly platforms: readonly string[];
  /** What it is called, in the maker's words. Plain text, and theirs: show it as a name, never as a fact. */
  readonly name: string;
  /** What it costs, in sats. */
  readonly sats: number;
  /** How long it lasts, in seconds, or null for something bought for good. */
  readonly term: number | null;
  /** How its price is divided (`readShares`), for "Who gets what". */
  readonly shares: readonly Share[];
  /** The service that sells it and signs its receipts: one the kit believes. */
  readonly issuer: ReceiptIssuer;
  /** The note it was read from, by its event id: a sale holds to the one registered, and a changed note isn't it. */
  readonly eventId: string;
}

/**
 * Whether a thing's own note says anything of a sale: a price other than nothing, a platform, a share, a term, or any
 * of the selling service's own words (`br:`). A thing whose note does is never free, whether or not this kit can read
 * the sale (`readThingForSale`), sells anything itself, or knows the service: a note may be written by rules newer
 * than the kit that reads it. It says only that, and never who may have the thing: a receipt does.
 */
export function saysForSale(event: unknown): boolean {
  const tags = (event as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags)) return false;
  return tags.some((t) => {
    const name: unknown = Array.isArray(t) ? t[0] : null;
    if (typeof name !== "string") return false;
    if (name === "price") return !/^0+(\.0+)?$/.test(String(t[1] ?? ""));
    return name === PLATFORM_TAG || name === SHARE_TAG || name === "nswp:term" || name.startsWith("br:");
  });
}

export type ThingForSaleRefusal = "not-a-listing" | "other-seller" | "not-signed" | "other-listing" | "not-for-sale" | "unknown-service" | "no-platform" | "shares";
export type ThingForSaleRead = { readonly ok: true; readonly thing: ThingForSale } | { readonly ok: false; readonly why: ThingForSaleRefusal };

/**
 * Whether a maker's own note says its thing is for sale through a platform, and at what price. Good only if:
 * - it is the note at `coordinate`, of the coordinate's own kind, really signed by the key in it (`other-seller`,
 *   `not-signed`, `other-listing`);
 * - it is for sale: `["br:status", "active"]` (BitUnlock's own word on a thing's note, never the thing's own
 *   `status`), sold through a selling service (`br:delivery`), at a price in whole sats (`not-for-sale`,
 *   `not-a-listing`);
 * - its service is one the kit believes (`unknown-service`);
 * - it names a platform (`nswp:platform`), and the one asked for where `o.platform` is given (`no-platform`);
 * - its shares read (`readShares`) with that platform as the seller, and the maker has a share of their own
 *   (`shares`).
 *
 * There is no least price here: under a platform the platform's rate sets it, and the selling service refuses one
 * too small to pay. Whether the note read is the one registered is the selling service's to say, at a quote.
 *
 * `issuers` is for a test or a trial against a service on one machine. Nothing in the kit lets a page pass it.
 */
export function readThingForSale(event: unknown, coordinate: string, o: { issuers?: readonly ReceiptIssuer[]; platform?: string } = {}): ThingForSaleRead {
  const no = (why: ThingForSaleRefusal): ThingForSaleRead => ({ ok: false, why });
  const wanted = cleanThingSold(coordinate);
  const e = event as NostrEvent | null;
  if (!wanted || !e || typeof e !== "object" || typeof e.content !== "string" || e.content.length > 64_000) return no("not-a-listing");
  if (!Array.isArray(e.tags) || !e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string"))) return no("not-a-listing");
  const [kind, maker, d] = [Number(wanted.slice(0, 5)), wanted.slice(6, 70), wanted.slice(71)];
  if (e.kind !== kind) return no("not-a-listing");
  if (e.pubkey !== maker) return no("other-seller");
  let signed = false;
  try {
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  if (only(e.tags, "d")?.[1] !== d) return no("other-listing");
  if (only(e.tags, "br:status")?.[1] !== "active" || only(e.tags, "br:delivery")?.[1] !== DELIVERY) return no("not-for-sale");
  const price = only(e.tags, "price");
  if (!price || price[2] !== "SAT" || !/^[1-9][0-9]{0,11}$/.test(price[1] ?? "")) return no("not-a-listing");
  const terms = e.tags.filter((t) => t[0] === "nswp:term");
  if (terms.length > 1 || (terms.length === 1 && (terms[0]!.length !== 2 || !/^[1-9][0-9]{0,9}$/.test(terms[0]![1] ?? "")))) return no("not-a-listing");
  const issuer = (o.issuers ?? RECEIPT_ISSUERS).find((i) => i.service === only(e.tags, "br:unlock-service")?.[1] && i.pubkey === only(e.tags, "br:unlock-service-pubkey")?.[1]);
  if (!issuer) return no("unknown-service");
  const platforms = readPlatforms(e.tags);
  const platform = o.platform !== undefined ? (platforms.includes(o.platform) ? o.platform : "") : (platforms[0] ?? "");
  if (!platform) return no("no-platform");
  const shares = readShares(e.tags, platform);
  if (!shares.ok || !shares.shares.some((x) => x.to === maker)) return no("shares");
  let words: { title?: unknown; name?: unknown } = {};
  try {
    const parsed: unknown = JSON.parse(e.content || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) words = parsed as typeof words;
  } catch {
    words = {};
  }
  const name = cleanListingName(only(e.tags, "title")?.[1]) || cleanListingName(words.title) || cleanListingName(words.name) || cleanListingName(d);
  return { ok: true, thing: { coordinate: wanted, maker, platform, platforms, name, sats: Number(price[1]), term: terms.length ? Number(terms[0]![1]) : null, shares: shares.shares, issuer, eventId: typeof e.id === "string" ? e.id : "" } };
}

/**
 * How long something lasts, in words to put after a price: "for 30 days", "for 1 hour", and "once" for something
 * bought for good. In the largest whole unit that says it exactly.
 */
export function termWords(term: number | null): string {
  if (term === null || !Number.isSafeInteger(term) || term < 1) return "once";
  for (const [unit, seconds] of [["day", 86_400], ["hour", 3600], ["minute", 60]] as const) {
    if (term % seconds === 0) return `for ${term / seconds} ${unit}${term === seconds ? "" : "s"}`;
  }
  return `for ${term} second${term === 1 ? "" : "s"}`;
}

/** A listing's price and how long it lasts, in words: "500 sats, for 30 days". */
export function priceWords(listing: Pick<Listing, "sats" | "term">): string {
  return `${listing.sats} sats, ${termWords(listing.term)}`;
}

/**
 * What a world's page may reach beyond itself and relays because it is paid: the address of each service whose
 * receipts the kit believes, by name, so its gate can ask whether a receipt was taken back. For a world that names
 * no listing: nothing at all. A free world's rules must not change because paid worlds exist.
 */
export function paidWorldReaches(access: unknown): string[] {
  return cleanAccess(access).length ? RECEIPT_ISSUERS.map((i) => i.service) : [];
}

/**
 * What a world may say it is entered by: listings' coordinates, each once, at most `ACCESS_MOST`, and, where
 * `sellers` is given, only those sold by one of those keys. Anything else is dropped. Empty means free.
 */
export function cleanAccess(input: unknown, sellers?: readonly string[]): string[] {
  const out: string[] = [];
  for (const said of Array.isArray(input) ? input : [input]) {
    const listing = cleanListing(said);
    if (!listing || out.includes(listing) || (sellers && !sellers.includes(listingSeller(listing)))) continue;
    if (out.length < ACCESS_MOST) out.push(listing);
  }
  return out;
}
