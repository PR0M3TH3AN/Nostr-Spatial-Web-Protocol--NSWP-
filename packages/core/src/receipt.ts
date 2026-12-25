/**
 * A receipt: proof that someone bought something (docs/plans/paying-for-things.md; protocol/10-identity.md,
 * "Buying, and receipts").
 *
 * A world sells nothing itself. A selling service does (BitUnlock), and signs a note saying which key bought which
 * listing, and until when. That note is the receipt, and it is the only thing a world believes: never a flag in an
 * address, never the visitor's say-so, and never the word "bought" from anyone but the note itself. This file reads
 * one and checks it, the same way for every world and every client, with no call to anyone.
 *
 * What it can't tell is whether a receipt was taken back since it was signed (a refund, a seller's decision). That
 * is a fact from after the signature, and only the service that signed it knows: BitUnlock answers it for anyone at
 * `<its address>/entitlements/<the receipt's fulfillment>/status`.
 *
 * Two things a caller should know. Someone who bought a thing for a time more than once holds more than one
 * receipt for it, each with its own end: any one that has not run out is enough. And a receipt for something the
 * seller gave away (a voucher) reads here exactly as one that was paid for: it is a receipt.
 */
import { isHex64, verifyEvent, type NostrEvent } from "./event.js";

/** The kind a receipt is: application data, addressed by its own name. */
export const RECEIPT_KIND = 30078;
/**
 * The two forms of receipt this reads, by how each one's own name begins, at the one service that signs them today.
 * One that says anything else is not read at all.
 * - The first (`v1`): a thing sold by its seller, who is the key in its listing's coordinate.
 * - The second (`v2`, BitUnlock main 60b05ed, `schemas/entitlement-v2.schema.json`): how it was come by (`bought` or
 *   `granted`), who has it (`holderPubkey`), what paid (`lightning` or `ecash`), and for a sale through a platform the
 *   maker (`makerPubkey`, `platformTerms`), its coordinate then being the maker's own note. Such a sale names the
 *   platform that sold it as `shopPubkey`, its seller being the maker; one signed before that field names the platform
 *   as its seller. Both read the same here (`maker`, `shop`). It may name the very note that was bought
 *   (`listingEventId`).
 */
const RECEIPT_FORMS = { 1: "bitunlock:entitlement:v1", 2: "bitunlock:entitlement:v2" } as const;
const RECEIPT_PROTOCOL = "seller-unlock-service-v1";

/** A service whose receipts are believed: its name for people, its address, and the key it signs with. */
export interface ReceiptIssuer {
  readonly name: string;
  readonly service: string;
  readonly pubkey: string;
}
/**
 * The services whose receipts the kit believes. A list, and a short one: BitUnlock, whose key was read from its own
 * signed policy at `/.well-known/bitunlock.json` on 2026-11-21. Another service that signs receipts the same way is
 * one more line here, and adding a line is the owner's decision, not a world's.
 */
export const RECEIPT_ISSUERS: readonly ReceiptIssuer[] = Object.freeze([
  Object.freeze({ name: "BitUnlock", service: "https://api.bitunlock.network", pubkey: "66be61cf5b8d286391f7b1a72ffa7c799ec2dc49eff0830c40df1cc964e6787d" }),
]);

/**
 * A listing's coordinate, as it may be asked about: `30078:<the seller's key>:<its name>`. "" for anything else.
 * The seller's key is in it, which is what lets anyone see whose thing was sold with no call to anyone.
 */
export function cleanListing(input: unknown): string {
  if (typeof input !== "string" || input.length > 400) return "";
  // As the selling service takes one (BitUnlock, `src/nostr/product.ts`): a name of 1 to 256 characters on one
  // line, that doesn't begin with a colon. Narrower here and a listing it sold would have a receipt this refused;
  // wider, and a name could be asked about that it would never register. A carriage return ends a line as a line
  // feed does. This is the one place the rule is written: everything that reads a listing's coordinate comes here.
  return /^30078:[0-9a-f]{64}:[^:\r\n][^\r\n]{0,255}$/.test(input) ? input : "";
}
/**
 * A thing sold through a platform, by its own coordinate: `<its kind>:<the maker's key>:<its name>`, any addressable
 * kind (30000 to 39999: an item 37303, a world 37300, a listing 30078, later a skill). Under a platform the maker's own
 * note for the thing is the listing (protocol/10-identity.md, "A maker's own note as the listing"), so a receipt for a
 * hat names the hat itself. "" for anything else. The name follows `cleanListing`'s rule.
 */
export function cleanThingSold(input: unknown): string {
  if (typeof input !== "string" || input.length > 400) return "";
  return /^3[0-9]{4}:[0-9a-f]{64}:[^:\r\n][^\r\n]{0,255}$/.test(input) ? input : "";
}

/** The key that sells a listing: the one in its coordinate. "" where it isn't one. */
export function listingSeller(listing: unknown): string {
  return cleanListing(listing).slice(6, 70);
}

/** What a receipt says, once it has been checked. */
export interface Receipt {
  /** Who signed it. */
  readonly issuer: ReceiptIssuer;
  /** What was bought: the listing's coordinate, or, through a platform, the thing's own (a hat's `37303:…`). */
  readonly listing: string;
  /** Whose it is: who bought it, in the first form; who has it (`holderPubkey`), in the second. */
  readonly buyer: string;
  /** Who sold it, as the receipt says it. For a sale through a platform the maker, or, before `shopPubkey`, the platform. */
  readonly seller: string;
  /** Which form it is in: 1 or 2. */
  readonly form: 1 | 2;
  /** How it was come by. Always "bought" in the first form. A gift is bought, held by someone other than who paid. */
  readonly acquired: "bought" | "granted";
  /** What paid for it, in the second form: "lightning" or "ecash". Null for a grant, and in the first form. */
  readonly paidBy: "lightning" | "ecash" | null;
  /** The maker, for a sale through a platform (the second form): the key in the coordinate. Null otherwise. */
  readonly maker: string | null;
  /** The platform (the shop) it was sold through, beside `maker`. Null otherwise. Never the world: that is no part of it. */
  readonly shop: string | null;
  /** The note that was bought, by its event id, where the receipt names it (the second form). Null otherwise. */
  readonly listingEvent: string | null;
  /** The platform terms note it was sold under, by its event id, beside `maker`. Null otherwise. */
  readonly platformTerms: string | null;
  /** Who paid for a gift, only where they chose to be named. Null otherwise. */
  readonly giftFrom: string | null;
  /** Who granted it, for a grant: the account, or a world's owner for an invitation. Null otherwise. */
  readonly grantedBy: string | null;
  /** When it was signed, in seconds. */
  readonly issuedAt: number;
  /** When it stops, in seconds, or null for something bought for good. */
  readonly expiresAt: number | null;
  /** Its own name at the service: what a "was this taken back?" question is asked about. */
  readonly fulfillment: string;
}

export type ReceiptRefusal = "not-a-receipt" | "not-signed" | "unknown-issuer" | "other-listing" | "other-buyer" | "run-out";
export type ReceiptCheck = { readonly ok: true; readonly receipt: Receipt } | { readonly ok: false; readonly why: ReceiptRefusal };

const no = (why: ReceiptRefusal): ReceiptCheck => ({ ok: false, why });
const text = (v: unknown, most = 300): v is string => typeof v === "string" && v.length > 0 && v.length <= most;

/**
 * Read a receipt and check it, in either form. Good only if: it is really signed, by a service on the list; it is a
 * receipt in a form this knows, under its own right name; the key in its coordinate is the seller's (the first form,
 * and the second where no maker is named) or the maker's (a sale through a platform); and, where asked, it is for this
 * listing, it is this buyer's (holder's), and it has not run out. `now` is in seconds.
 *
 * It does not ask whether the receipt was taken back: nothing in a receipt can say.
 */
export function readReceipt(event: unknown, expect: { listing?: string; buyer?: string; now?: number; issuers?: readonly ReceiptIssuer[] } = {}): ReceiptCheck {
  const e = event as NostrEvent | null;
  if (!e || typeof e !== "object" || e.kind !== RECEIPT_KIND || typeof e.content !== "string" || e.content.length > 8000 || !Array.isArray(e.tags) || !isHex64(e.pubkey)) return no("not-a-receipt");
  const issuer = (expect.issuers ?? RECEIPT_ISSUERS).find((i) => i.pubkey === e.pubkey);
  if (!issuer) return no("unknown-issuer");
  let signed = false;
  try {
    // A copy is checked: checking must never change what the caller holds.
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  let d: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(e.content);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return no("not-a-receipt");
    d = parsed as Record<string, unknown>;
  } catch {
    return no("not-a-receipt");
  }
  const form = d.schemaVersion === 1 ? 1 : d.schemaVersion === 2 ? 2 : 0;
  if (!form || d.protocolVersion !== RECEIPT_PROTOCOL || d.status !== "active") return no("not-a-receipt");
  // A thing sold through a platform (the second form, naming a maker) is named by its own coordinate, of its own kind.
  // Anything else is a seller's own listing, kind 30078.
  const throughPlatform = form === 2 && (d.makerPubkey !== undefined || d.platformTerms !== undefined);
  const listing = throughPlatform ? cleanThingSold(d.productCoordinate) : cleanListing(d.productCoordinate);
  const issuedAt = d.issuedAt;
  const holder = form === 1 ? d.buyerPubkey : d.holderPubkey;
  if (!listing || !isHex64(holder) || !isHex64(d.sellerPubkey) || !text(d.fulfillmentId) || typeof issuedAt !== "number" || !Number.isSafeInteger(issuedAt) || issuedAt < 1) return no("not-a-receipt");
  // The second form's own rules (its schema's): how it was come by decides what else it must and mustn't say.
  let acquired: Receipt["acquired"] = "bought";
  let paidBy: Receipt["paidBy"] = null;
  let maker: string | null = null;
  let platformTerms: string | null = null;
  let shop: string | null = null;
  let listingEvent: string | null = null;
  let giftFrom: string | null = null;
  let grantedBy: string | null = null;
  if (form === 2) {
    const marks = d.shareMarks;
    if (!Array.isArray(marks) || marks.length > 64 || !marks.every(isHex64) || new Set(marks).size !== marks.length) return no("not-a-receipt");
    const orderId = typeof d.orderId === "string" ? d.orderId : "";
    if (d.acquired === "bought") {
      if ((d.paidBy !== "lightning" && d.paidBy !== "ecash") || !orderId.startsWith("order_") || marks.length < 1 || d.grantedBy !== undefined) return no("not-a-receipt");
      paidBy = d.paidBy;
      const hashes = d.paymentHashes;
      if (paidBy === "lightning" ? !Array.isArray(hashes) || hashes.length < 1 || hashes.length > 8 || !hashes.every(isHex64) : hashes !== undefined) return no("not-a-receipt");
      if (d.giftFrom !== undefined) {
        if (!isHex64(d.giftFrom)) return no("not-a-receipt");
        giftFrom = d.giftFrom;
      }
    } else if (d.acquired === "granted") {
      if (!isHex64(d.grantedBy) || !orderId.startsWith("grant_") || marks.length !== 0 || d.paidBy !== undefined || d.paymentHashes !== undefined || d.giftFrom !== undefined || d.feeRate !== undefined) return no("not-a-receipt");
      acquired = "granted";
      grantedBy = d.grantedBy;
    } else return no("not-a-receipt");
    // A sale through a platform names the maker and the terms it was sold under, both or neither.
    if (d.makerPubkey !== undefined || d.platformTerms !== undefined) {
      if (!isHex64(d.makerPubkey) || !isHex64(d.platformTerms)) return no("not-a-receipt");
      maker = d.makerPubkey;
      platformTerms = d.platformTerms;
      shop = maker === d.sellerPubkey ? null : d.sellerPubkey;
    }
    // The platform named by itself: only beside a maker, who is then the seller.
    if (d.shopPubkey !== undefined) {
      if (!isHex64(d.shopPubkey) || !maker || d.sellerPubkey !== maker) return no("not-a-receipt");
      shop = d.shopPubkey;
    }
    if (d.listingEventId !== undefined) {
      if (!isHex64(d.listingEventId)) return no("not-a-receipt");
      listingEvent = d.listingEventId;
    }
  }
  // The key in its coordinate is whose note was sold: the maker's, for a sale through a platform, and otherwise the
  // seller's. Or it is not a receipt for that listing.
  if (listing.split(":")[1] !== (maker ?? d.sellerPubkey)) return no("not-a-receipt");
  // Its own name, as the service gives one: a receipt filed under another's name is not that receipt.
  const names = e.tags.filter((t) => t[0] === "d");
  if (names.length !== 1 || names[0]![1] !== `${RECEIPT_FORMS[form]}:${d.fulfillmentId}`) return no("not-a-receipt");
  // For good, or until a time after it was signed. Anything else is not a form this knows.
  let expiresAt: number | null = null;
  const policy = d.accessPolicy;
  if (policy !== undefined && policy !== "perpetual-v1") {
    const term = policy as { kind?: unknown; expiresAt?: unknown } | null;
    if (!term || typeof term !== "object" || term.kind !== "term-v1" || typeof term.expiresAt !== "number" || !Number.isSafeInteger(term.expiresAt) || term.expiresAt <= issuedAt) return no("not-a-receipt");
    expiresAt = term.expiresAt;
  }
  if (expect.listing !== undefined && listing !== expect.listing) return no("other-listing");
  if (expect.buyer !== undefined && holder !== expect.buyer) return no("other-buyer");
  if (expiresAt !== null && (expect.now ?? Math.floor(Date.now() / 1000)) >= expiresAt) return no("run-out");
  return { ok: true, receipt: { issuer, listing, buyer: holder, seller: d.sellerPubkey as string, issuedAt, expiresAt, fulfillment: d.fulfillmentId as string, form, acquired, paidBy, maker, shop, listingEvent, platformTerms, giftFrom, grantedBy } };
}

/** A lightning address, as one: `name@host`, lower case. "" for anything else. Public: typing or showing one gives nothing away. */
export function cleanLightningAddress(input: unknown): string {
  if (typeof input !== "string" || input.length > 200) return "";
  const address = input.trim().toLowerCase();
  return /^[a-z0-9._+-]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/.test(address) ? address : "";
}

/** The least and the most that may be asked for in one tip, in sats: what the sign-in address will take as a request at all. */
export const TIP_LIMITS = { least: 1, most: 1_000_000 } as const;
/** An amount for a tip, as one: a whole number of sats within the limits, or null. */
export function cleanTip(input: unknown): number | null {
  return typeof input === "number" && Number.isSafeInteger(input) && input >= TIP_LIMITS.least && input <= TIP_LIMITS.most ? input : null;
}
