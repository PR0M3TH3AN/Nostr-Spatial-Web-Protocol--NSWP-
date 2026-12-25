/**
 * Selling a thing of your own through a platform (docs/plans/selling-a-paid-item-and-skin.md, "What a maker is told";
 * BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md`, sections 2 and 3.1; NSWP-10, "A maker's own note as the listing").
 *
 * A platform says once, in a note signed by its own key, on what terms makers' things are sold through it: its rate, the
 * selling service it binds to, and the most a world may be offered (`bitunlock:platform-terms:v1`). A maker sells a
 * thing by adding the sale's tags to the thing's own note and signing it as they already do: its price, the service's
 * binding, each platform it may be sold through at that platform's rate, and the shares (the platform's, a world's where
 * they offer one, and their own, the rest). The maker is the seller; a platform is where it is sold through. Every
 * number here is read, from the platforms' own terms and the service's own policy, and never fixed in the kit.
 *
 * `readPlatformTerms` reads a platform's note and `readServiceCharge` the service's; `saleFromTerms` makes a sale from
 * them, a price, and a term and a world's share where given; `thingForSaleTags` writes exactly the tags
 * `readThingForSale` reads, for the maker who signs. Nothing here sells anything: a note so signed is for sale only once
 * it is registered with the service.
 */
import { isHex64, verifyEvent, type NostrEvent } from "./event.js";
import { RECEIPT_ISSUERS, type ReceiptIssuer } from "./receipt.js";
import { PLATFORM_TAG, SHARE_LIMITS, SHARE_PLACE, SHARE_PLATFORM, SHARE_TAG, SHARE_WORDS, splitPrice, type PlatformRate, type Share } from "./shares.js";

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
  /** The most a world's share may be, in parts (`br:place-max`); null where the maker chooses. */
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

/** The selling service's own policy note: application data, under its own name, signed by the service. */
export const SERVICE_POLICY_NAME = "bitunlock:service-policy:v1";

/** What a selling service takes of a sale: `bps` in ten thousand of the price, rounded down, never under `least` or over `most`. */
export interface ServiceCharge {
  readonly bps: number;
  readonly least: number;
  readonly most: number;
}

export type ServiceChargeRead = { readonly ok: true; readonly charge: ServiceCharge; readonly service: ReceiptIssuer } | { readonly ok: false; readonly why: "not-a-policy" | "not-signed" | "unknown-service" };

/**
 * Read what a selling service charges from its own signed policy note (`feePolicy` in its content; BitUnlock serves the
 * note at `<its address>/.well-known/bitunlock.json`, as `event`). Signed by a service the kit believes (`issuers`,
 * left out, the kit's own), and in force (`br:status` `active`). A number that isn't there is never guessed.
 */
export function readServiceCharge(event: unknown, o: { issuers?: readonly ReceiptIssuer[] } = {}): ServiceChargeRead {
  const no = (why: "not-a-policy" | "not-signed" | "unknown-service"): ServiceChargeRead => ({ ok: false, why });
  const e = event as NostrEvent | null;
  if (!e || typeof e !== "object" || e.kind !== PLATFORM_TERMS_KIND || typeof e.content !== "string" || e.content.length > 64_000) return no("not-a-policy");
  if (!Array.isArray(e.tags) || !e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string"))) return no("not-a-policy");
  if (only(e.tags, "d")?.[1] !== SERVICE_POLICY_NAME || only(e.tags, "br:status")?.[1] !== "active") return no("not-a-policy");
  const service = (o.issuers ?? RECEIPT_ISSUERS).find((i) => i.pubkey === e.pubkey);
  if (!service) return no("unknown-service");
  let signed = false;
  try {
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  let fee: { feeBps?: unknown; minimumSats?: unknown; maximumSats?: unknown } | null | undefined;
  try {
    fee = (JSON.parse(e.content) as { feePolicy?: typeof fee } | null)?.feePolicy;
  } catch {
    fee = null;
  }
  const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  if (!fee || !whole(fee.feeBps) || fee.feeBps > SHARE_LIMITS.whole || !whole(fee.minimumSats) || !whole(fee.maximumSats) || fee.maximumSats < fee.minimumSats) return no("not-a-policy");
  return { ok: true, charge: { bps: fee.feeBps, least: fee.minimumSats, most: fee.maximumSats }, service };
}

/** What a service's charge comes to on one price, in whole sats. */
export function chargeOn(price: number, charge: ServiceCharge): number {
  return Math.min(Math.max(Math.floor((price * charge.bps) / SHARE_LIMITS.whole), charge.least), charge.most);
}

/**
 * A sale, as a thing's description carries it (`ItemInput.sale`), whole: everything its tags need but the maker's own
 * key, which is the signer's. Made by `saleFromTerms`.
 */
export interface ItemSale {
  /** Its price, in whole sats: one, wherever it is sold. */
  sats: number;
  /** How long it lasts once bought, in seconds; left out, for good. */
  term?: number;
  /** The share of the world it is bought in, in parts in ten thousand; left out, none. */
  place?: number;
  /** The platforms it may be sold through, each with its rate in parts: the most it may ever take of this thing. */
  platforms: PlatformRate[];
  /** The selling service: its address and its key, and the policy accepted. */
  service: string;
  servicePubkey: string;
  policy: string;
}

export type SaleRefusal = "not-a-price" | "not-a-term" | "not-a-place" | "place-over-terms" | "no-platform" | "platform-twice" | "too-many-platforms" | "services-differ" | "no-maker-share" | "too-small";
export type SaleMade = { ok: true; sale: ItemSale } | { ok: false; why: Exclude<SaleRefusal, "too-small"> } | { ok: false; why: "too-small"; least: number };

/**
 * A thing's sale, from the terms of every platform it is to be sold through, its price in whole sats, and a term in days
 * and a world's percent where given. All of them sell through one service: the note names one.
 *
 * With the service's `charge` (`readServiceCharge`), a price it can't be sold at is refused (`too-small`: somebody's
 * part comes out too small), with the next one up that it can (`least`). Left out, that isn't looked at: whoever calls says so, and never guesses it.
 */
export function saleFromTerms(terms: PlatformTerms | readonly PlatformTerms[], o: { sats: number; days?: number; placePercent?: number; charge?: ServiceCharge }): SaleMade {
  const all: readonly PlatformTerms[] = "platform" in terms ? [terms] : terms;
  const first = all[0];
  if (!first) return { ok: false, why: "no-platform" };
  if (all.length > SHARE_LIMITS.platforms) return { ok: false, why: "too-many-platforms" };
  if (new Set(all.map((t) => t.platform)).size !== all.length) return { ok: false, why: "platform-twice" };
  if (all.some((t) => t.service.pubkey !== first.service.pubkey || t.service.service !== first.service.service || t.policy !== first.policy)) return { ok: false, why: "services-differ" };
  if (!Number.isSafeInteger(o.sats) || o.sats < 1 || o.sats > 999_999_999_999) return { ok: false, why: "not-a-price" };
  if (o.days !== undefined && (!Number.isSafeInteger(o.days) || o.days < 1 || o.days > 36_500)) return { ok: false, why: "not-a-term" };
  let place: number | undefined;
  if (o.placePercent !== undefined) {
    const p = Math.round(o.placePercent * 100);
    if (!Number.isFinite(o.placePercent) || Math.abs(o.placePercent * 100 - p) > 1e-9 || p < 1) return { ok: false, why: "not-a-place" };
    if (all.some((t) => t.placeMax !== null && p > t.placeMax)) return { ok: false, why: "place-over-terms" };
    place = p;
  }
  const platforms = all.map((t) => ({ key: t.platform, rate: t.rate }));
  if (highestRate(platforms) + (place ?? 0) >= SHARE_LIMITS.whole) return { ok: false, why: "no-maker-share" };
  const sale: ItemSale = { sats: o.sats, ...(o.days !== undefined ? { term: o.days * 86_400 } : {}), ...(place !== undefined ? { place } : {}), platforms, service: first.service.service, servicePubkey: first.service.pubkey, policy: first.policy };
  if (o.charge) {
    const least = leastSalePrice(sale, o.charge, o.sats);
    if (least !== o.sats) return { ok: false, why: "too-small", least };
  }
  return { ok: true, sale };
}

/** The highest of some platforms' rates: what the one share for the word `platform` is written at. */
const highestRate = (platforms: readonly PlatformRate[]): number => platforms.reduce((most, p) => Math.max(most, p.rate), 0);

/** Whether a sale, as written in a description, is one this kit would write. Says why not, in words for a maker. */
export function saleProblem(sale: unknown): string | null {
  const s = sale as Partial<ItemSale> | null;
  if (!s || typeof s !== "object" || Array.isArray(s)) return "must be { sats, platforms, service, servicePubkey, policy }, as make-item --price writes it";
  if (!Number.isSafeInteger(s.sats) || (s.sats as number) < 1) return "sats must be a whole number of sats, 1 or more";
  if (s.term !== undefined && (!Number.isSafeInteger(s.term) || (s.term as number) < 1 || (s.term as number) > 9_999_999_999)) return "term must be whole seconds";
  if (!Array.isArray(s.platforms) || !s.platforms.length) return "platforms must name the platforms it may be sold through, each { key, rate }";
  if (s.platforms.length > SHARE_LIMITS.platforms) return `platforms can be ${SHARE_LIMITS.platforms} at most`;
  if (!s.platforms.every((p) => p && typeof p === "object" && isHex64(p.key))) return "each platform's key must be 64 lowercase hex";
  if (new Set(s.platforms.map((p) => p.key)).size !== s.platforms.length) return "names a platform twice";
  if (!s.platforms.every((p) => Number.isSafeInteger(p.rate) && p.rate >= 1 && p.rate < SHARE_LIMITS.whole)) return "each platform's rate must be its parts in ten thousand";
  if (!isHex64(s.servicePubkey)) return "servicePubkey must be a key, 64 lowercase hex";
  if (s.place !== undefined && (!Number.isSafeInteger(s.place) || (s.place as number) < 1)) return "place must be a world's parts in ten thousand";
  if (highestRate(s.platforms) + (s.place ?? 0) >= SHARE_LIMITS.whole) return "leaves the maker nothing: a platform's and a world's shares are the whole";
  if (typeof s.service !== "string" || !/^https:\/\/[^\s]{1,300}$/.test(s.service)) return "service must be the selling service's https address";
  if (typeof s.policy !== "string" || !s.policy || /[\r\n]/.test(s.policy) || s.policy.length > 400) return "policy must be the service policy's coordinate";
  return null;
}

/** A sale's shares, for the maker who signs it: the platform's at the highest rate, a world's, and the maker's, the rest. */
function sharesOfSale(sale: Pick<ItemSale, "place" | "platforms">, maker: string): Share[] {
  const rate = highestRate(sale.platforms);
  return [
    { to: SHARE_PLATFORM, parts: rate, label: SHARE_WORDS.platform },
    ...(sale.place !== undefined ? [{ to: SHARE_PLACE, parts: sale.place, label: SHARE_WORDS.place }] : []),
    { to: maker, parts: SHARE_LIMITS.whole - rate - (sale.place ?? 0), label: SHARE_WORDS.maker },
  ];
}

/** A sale's tags on a thing's own note, for the maker who signs it: exactly what `readThingForSale` reads. */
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
    ...sale.platforms.map((p) => [PLATFORM_TAG, p.key, String(p.rate)]),
    ...sharesOfSale(sale, maker).map((s) => [SHARE_TAG, s.to, String(s.parts), s.label]),
  ];
}

/**
 * The least price a sale can be sold at through every platform it names, each at its signed rate: every one payment at
 * least `SHARE_LIMITS.least`, the platform's after the service's `charge`, with a world paid where one is offered. 250
 * sats at 8% and a charge of 10 at least; 400 at 5%. `Infinity` where none within a million sats does.
 *
 * `from` asks from that price on: the price itself where it can be sold at, else the next that can. Asked of every
 * price, not only of the least: where a platform's rate is little more than the service's charge, rounding leaves some
 * prices above the least that can't be sold at (at 1.1%, 9,091 sats sells and 9,100 doesn't).
 */
export function leastSalePrice(sale: Pick<ItemSale, "place" | "platforms">, charge: ServiceCharge, from = 1): number {
  // Keys that are nobody's here: only that they are none of the platforms, and not each other, matters.
  const [maker, place] = ["f", "e", "d", "c"].map((c) => c.repeat(64)).concat(Array.from({ length: SHARE_LIMITS.platforms }, (_, i) => i.toString(16).padStart(64, "0"))).filter((k) => !sale.platforms.some((p) => p.key === k)) as [string, string];
  const shares = sharesOfSale(sale, maker);
  const sells = (price: number) => sale.platforms.every((p) => splitPrice(price, shares, maker, { platforms: sale.platforms, platform: p.key, charge: chargeOn(price, charge), ...(sale.place !== undefined ? { place } : {}) }).ok);
  for (let price = from; price < from + 1_000_000; price++) if (sells(price)) return price;
  return Infinity;
}

/** A percent of the whole, in words: "92%", "8.5%". */
const percent = (n: number): string => `${Number((n / 100).toFixed(2))}%`;

/**
 * A sale in words, as a reader reads it: "for sale through d011…, 1,000 sats: you keep 82%, the world it is bought in
 * 10%". Platforms of different rates are each said with what they leave: "you keep 92% through d011…, 95% through 2222…".
 */
export function saleWords(sale: Pick<ItemSale, "sats" | "term" | "place" | "platforms">): string {
  const sats = `${sale.sats.toLocaleString("en-US")} sat${sale.sats === 1 ? "" : "s"}`;
  const days = sale.term === undefined ? "" : ` for ${Number((sale.term / 86_400).toFixed(2))} day${sale.term === 86_400 ? "" : "s"}`;
  const short = (key: string) => `${key.slice(0, 4)}…`;
  const names = sale.platforms.map((p) => short(p.key));
  const through = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");
  const keep = (rate: number) => percent(SHARE_LIMITS.whole - rate - (sale.place ?? 0));
  const same = sale.platforms.every((p) => p.rate === sale.platforms[0]!.rate);
  const kept = same ? keep(highestRate(sale.platforms)) : sale.platforms.map((p) => `${keep(p.rate)} through ${short(p.key)}`).join(", ");
  return `for sale through ${through}, ${sats}${days}: you keep ${kept}${sale.place !== undefined ? `, the world it is bought in ${percent(sale.place)}` : ""}`;
}
