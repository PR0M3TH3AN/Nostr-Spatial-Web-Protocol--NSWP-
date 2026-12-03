/**
 * Selling a thing of your own through a platform (docs/plans/selling-a-paid-item-and-skin.md, "What a maker is told";
 * BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md`, sections 2 and 3.1; NSWP-10, "A maker's own note as the listing").
 *
 * A platform says once, in a note signed by its own key, on what terms it sells makers' things: its rate, the selling
 * service it binds to, and the most a shop may be offered (`bitunlock:platform-terms:v1`). A maker sells a thing by
 * adding the sale's tags to the thing's own note and signing it as they already do: its price, the service's binding,
 * the platform that may sell it, and the shares (the platform's at its rate, a shop's where they offer one, and their
 * own, the rest). Everything here is taken from the platform's own terms, never fixed in the kit.
 *
 * `readPlatformTerms` reads that note; `saleFromTerms` makes a sale from it, a price, and a term and a shop's share
 * where given; `thingForSaleTags` writes exactly the tags `readThingForSale` reads, for the maker who signs. Nothing
 * here sells anything: a note so signed is for sale only once it is registered with the service.
 */
import { isHex64, verifyEvent, type NostrEvent } from "./event.js";
import { RECEIPT_ISSUERS, type ReceiptIssuer } from "./receipt.js";
import { PLATFORM_TAG, SHARE_LIMITS, SHARE_PLACE, SHARE_TAG, SHARE_WORDS, splitPrice, type Share } from "./shares.js";

/** A platform's terms note: application data, under its own name. */
export const PLATFORM_TERMS_KIND = 30078;
export const PLATFORM_TERMS_NAME = "bitunlock:platform-terms:v1";
/** How a thing is delivered when it is bought: access to it, through the selling service. */
const DELIVERY = "seller-unlock-service-v1";

/** A platform's terms, as checked. */
export interface PlatformTerms {
  /** The platform: the key that signed its terms, named on a note it may sell (`nswp:platform`). */
  readonly platform: string;
  /** Its rate: the parts in ten thousand its own share must be (`br:platform-rate`). */
  readonly rate: number;
  /** The most a shop's share may be, in parts (`br:place-max`); null where the maker chooses. */
  readonly placeMax: number | null;
  /** The selling service it binds to, as the kit believes it. */
  readonly service: ReceiptIssuer;
  /** The service's policy it accepted (`br:unlock-policy`). */
  readonly policy: string;
  readonly eventId: string;
}

export type PlatformTermsRefusal = "not-terms" | "not-signed" | "unknown-service" | "withdrawn";
export type PlatformTermsRead = { readonly ok: true; readonly terms: PlatformTerms } | { readonly ok: false; readonly why: PlatformTermsRefusal };

const only = (tags: string[][], name: string): string[] | undefined => {
  const found = tags.filter((t) => t[0] === name);
  return found.length === 1 ? found[0] : undefined;
};
const parts = (v: unknown): number | null => (typeof v === "string" && /^[1-9][0-9]{0,4}$/.test(v) && Number(v) < SHARE_LIMITS.whole ? Number(v) : null);

/**
 * Read a platform's terms note and check it: signed by the platform, under the terms' own name, binding a selling
 * service the kit believes (`issuers`, left out, the kit's own), with its rate in parts. One withdrawn (`status`
 * `withdrawn`) takes no new things.
 */
export function readPlatformTerms(event: unknown, o: { issuers?: readonly ReceiptIssuer[] } = {}): PlatformTermsRead {
  const no = (why: PlatformTermsRefusal): PlatformTermsRead => ({ ok: false, why });
  const e = event as NostrEvent | null;
  if (!e || typeof e !== "object" || e.kind !== PLATFORM_TERMS_KIND || !isHex64(e.pubkey) || !Array.isArray(e.tags) || !e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string"))) return no("not-terms");
  if (only(e.tags, "d")?.[1] !== PLATFORM_TERMS_NAME) return no("not-terms");
  let signed = false;
  try {
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  if (only(e.tags, "status")?.[1] === "withdrawn") return no("withdrawn");
  const rate = parts(only(e.tags, "br:platform-rate")?.[1]);
  const placeTag = only(e.tags, "br:place-max");
  const placeMax = placeTag ? parts(placeTag[1]) : null;
  const policy = only(e.tags, "br:unlock-policy")?.[1] ?? "";
  if (rate === null || (placeTag && placeMax === null) || !policy) return no("not-terms");
  const service = (o.issuers ?? RECEIPT_ISSUERS).find((i) => i.pubkey === only(e.tags, "br:unlock-service-pubkey")?.[1]);
  if (!service) return no("unknown-service");
  return { ok: true, terms: { platform: e.pubkey, rate, placeMax, service, policy, eventId: typeof e.id === "string" ? e.id : "" } };
}

/**
 * A sale, as a thing's description carries it (`ItemInput.sale`), whole: everything its tags need but the maker's own
 * key, which is the signer's. Made by `saleFromTerms`.
 */
export interface ItemSale {
  /** Its price, in whole sats. */
  sats: number;
  /** How long it lasts once bought, in seconds; left out, for good. */
  term?: number;
  /** A shop's share, in parts in ten thousand; left out, none. */
  shop?: number;
  /** The platform that sells it, and its share in parts (its rate). */
  platform: string;
  rate: number;
  /** The selling service: its address and its key, and the policy accepted. */
  service: string;
  servicePubkey: string;
  policy: string;
}

export type SaleRefusal = "not-a-price" | "not-a-term" | "not-a-shop" | "shop-over-terms" | "no-maker-share";

/** A thing's sale from a platform's terms: its price in whole sats (1 or more), and a term in days and a shop's percent. */
export function saleFromTerms(terms: PlatformTerms, o: { sats: number; days?: number; shopPercent?: number }): { ok: true; sale: ItemSale } | { ok: false; why: SaleRefusal } {
  if (!Number.isSafeInteger(o.sats) || o.sats < 1 || o.sats > 999_999_999_999) return { ok: false, why: "not-a-price" };
  if (o.days !== undefined && (!Number.isSafeInteger(o.days) || o.days < 1 || o.days > 36_500)) return { ok: false, why: "not-a-term" };
  let shop: number | undefined;
  if (o.shopPercent !== undefined) {
    const p = Math.round(o.shopPercent * 100);
    if (!Number.isFinite(o.shopPercent) || Math.abs(o.shopPercent * 100 - p) > 1e-9 || p < 1) return { ok: false, why: "not-a-shop" };
    if (terms.placeMax !== null && p > terms.placeMax) return { ok: false, why: "shop-over-terms" };
    shop = p;
  }
  if (terms.rate + (shop ?? 0) >= SHARE_LIMITS.whole) return { ok: false, why: "no-maker-share" };
  return {
    ok: true,
    sale: { sats: o.sats, ...(o.days !== undefined ? { term: o.days * 86_400 } : {}), ...(shop !== undefined ? { shop } : {}), platform: terms.platform, rate: terms.rate, service: terms.service.service, servicePubkey: terms.service.pubkey, policy: terms.policy },
  };
}

/** Whether a sale, as written in a description, is one this kit would write. Says why not, in words for a maker. */
export function saleProblem(sale: unknown): string | null {
  const s = sale as Partial<ItemSale> | null;
  if (!s || typeof s !== "object" || Array.isArray(s)) return "must be { sats, platform, rate, service, servicePubkey, policy }, as make-item --price writes it";
  if (!Number.isSafeInteger(s.sats) || (s.sats as number) < 1) return "sats must be a whole number of sats, 1 or more";
  if (s.term !== undefined && (!Number.isSafeInteger(s.term) || (s.term as number) < 1 || (s.term as number) > 9_999_999_999)) return "term must be whole seconds";
  if (!isHex64(s.platform) || !isHex64(s.servicePubkey)) return "platform and servicePubkey must be keys, 64 lowercase hex";
  if (!Number.isSafeInteger(s.rate) || (s.rate as number) < 1) return "rate must be the platform's parts in ten thousand";
  if (s.shop !== undefined && (!Number.isSafeInteger(s.shop) || (s.shop as number) < 1)) return "shop must be a shop's parts in ten thousand";
  if ((s.rate as number) + (s.shop ?? 0) >= SHARE_LIMITS.whole) return "leaves the maker nothing: the platform's and a shop's shares are the whole";
  if (typeof s.service !== "string" || !/^https:\/\/[^\s]{1,300}$/.test(s.service)) return "service must be the selling service's https address";
  if (typeof s.policy !== "string" || !s.policy || /[\r\n]/.test(s.policy) || s.policy.length > 400) return "policy must be the service policy's coordinate";
  return null;
}

/**
 * A sale's tags on a thing's own note, for the maker who signs it: exactly what `readThingForSale` reads, and what
 * BitUnlock registers (its `PRODUCT_TAGS`). The maker's share is what the platform's and a shop's leave.
 */
export function thingForSaleTags(sale: ItemSale, maker: string): string[][] {
  if (saleProblem(sale) || !isHex64(maker)) return [];
  return [
    ["price", String(sale.sats), "SAT"],
    ...(sale.term !== undefined ? [["nswp:term", String(sale.term)]] : []),
    ["br:status", "active"],
    ["br:delivery", DELIVERY],
    ["br:delivery-mode", "access"],
    ["br:unlock-service", sale.service],
    ["br:unlock-service-pubkey", sale.servicePubkey],
    ["br:unlock-policy", sale.policy],
    ["br:claim-epoch", "1"],
    [PLATFORM_TAG, sale.platform],
    [SHARE_TAG, sale.platform, String(sale.rate), SHARE_WORDS.platform],
    ...(sale.shop !== undefined ? [[SHARE_TAG, SHARE_PLACE, String(sale.shop), SHARE_WORDS.shop]] : []),
    [SHARE_TAG, maker, String(SHARE_LIMITS.whole - sale.rate - (sale.shop ?? 0)), SHARE_WORDS.maker],
  ];
}

/**
 * What the selling service charges a platform's sale today (BitUnlock, `src/protocol/fees.ts` with the platform's own
 * account rate, the owner's word 2026-12-03): 1% rounded down, one sat at least. Used only to warn a maker of a price
 * too small to be sold over Lightning, never to refuse one.
 */
export const PLATFORM_SALE_FEE = { bps: 100, leastSats: 1 } as const;

/**
 * The least price a sale can be sold at over Lightning today: every one payment at least `SHARE_LIMITS.least`, the
 * platform's after the service's fee, with a shop paid where one is offered.
 */
export function leastSalePrice(sale: Pick<ItemSale, "rate" | "shop" | "platform">, fee = PLATFORM_SALE_FEE): number {
  const maker = "f".repeat(64) === sale.platform ? "e".repeat(64) : "f".repeat(64);
  const shop = "d".repeat(64);
  const shares: Share[] = [
    { to: sale.platform, parts: sale.rate, label: SHARE_WORDS.platform },
    ...(sale.shop !== undefined ? [{ to: SHARE_PLACE, parts: sale.shop, label: SHARE_WORDS.shop }] : []),
    { to: maker, parts: SHARE_LIMITS.whole - sale.rate - (sale.shop ?? 0), label: SHARE_WORDS.maker },
  ];
  for (let p = 1; p <= 1_000_000; p++) {
    const charge = Math.max(Math.floor((p * fee.bps) / 10_000), fee.leastSats);
    const split = splitPrice(p, shares, sale.platform, { author: maker, charge, ...(sale.shop !== undefined ? { place: shop } : {}) });
    if (split.ok) return p;
  }
  return Infinity;
}

/** A percent of the whole, in words: "92%", "8.5%". */
const percent = (n: number): string => `${Number((n / 100).toFixed(2))}%`;

/** A sale in words, as a reader reads it: "for sale through d011…, 1,000 sats: you keep 82%, a shop that sells it 10%". */
export function saleWords(sale: Pick<ItemSale, "sats" | "term" | "shop" | "platform" | "rate">): string {
  const sats = `${sale.sats.toLocaleString("en-US")} sat${sale.sats === 1 ? "" : "s"}`;
  const days = sale.term === undefined ? "" : ` for ${Number((sale.term / 86_400).toFixed(2))} day${sale.term === 86_400 ? "" : "s"}`;
  const keep = SHARE_LIMITS.whole - sale.rate - (sale.shop ?? 0);
  return `for sale through ${sale.platform.slice(0, 4)}…, ${sats}${days}: you keep ${percent(keep)}${sale.shop !== undefined ? `, a shop that sells it ${percent(sale.shop)}` : ""}`;
}
