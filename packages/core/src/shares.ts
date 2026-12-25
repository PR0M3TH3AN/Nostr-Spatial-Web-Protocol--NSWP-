/**
 * Shares: how the price of one thing is divided between several people (docs/plans/paying-for-things.md, section 8;
 * protocol/10-identity.md, "Shares").
 *
 * WRITTEN DOWN, AND NOT IN FORCE. Nothing in the kit, and no service, pays a share yet: a listing is paid to its
 * seller whole, as it always was. The owner asked for this to be built and tried and left switched off (2026-11-21),
 * and it stays off until they say, which waits on a lawyer's answer. This file is the one statement of the rule, so
 * that the three who must agree on it (the service that sells, the sign-in address that pays, and anything that shows
 * a price) can each be checked against the same examples (`vectors/shares.json`).
 *
 * The rule, in short. A listing carries one `nswp:share` for each person its price is divided between, its author
 * included: who, how many parts in ten thousand, and a word for what it is for. The parts add up to the whole. Each
 * person but the author is paid their parts of the price, rounded down to a whole sat; the author is paid what is left.
 *
 * The author is whoever signed the listing, and is its seller: a maker sells their own work. Three words stand where a
 * key would be, each for someone the author can't know when they sign: "platform" (the platform, a shop, that sold it),
 * "client" (whichever client brought the buyer) and "place" (the world the buyer stood in). Where a client or a place
 * isn't paid, that share is the author's.
 *
 * Made once, sold in every shop its maker allows: the note names each platform with its own rate (`nswp:platform`),
 * and only the one that sold it is paid, at most that rate. The selling service's charge comes out of that platform's
 * part, and of the author's where a listing is sold by its author alone.
 *
 * Nothing here moves money or says who a client is. It only reads and divides.
 */
import { isHex64 } from "./event.js";

/** The tag a share is written in, on a listing. */
export const SHARE_TAG = "nswp:share";
/**
 * Who a share is for when it is for the platform that sold the thing: this word, where a key would be. A note naming
 * several platforms has one such share, at the highest of their rates, and whatever the one that sold it doesn't take
 * is the author's.
 */
export const SHARE_PLATFORM = "platform";
/** Who a share is for when it is for whichever client brought the buyer: this word, where a key would be. */
export const SHARE_CLIENT = "client";
/**
 * Who a share is for when it is for the world the buyer stood in when they bought: this word, where a key would be. Not
 * `client`: a client and a world can differ. Paid only where the selling service says the place may be (the platform's
 * terms allow it, it stocks the thing (stock.ts), and it is none of the buyer, the author and the platform that sold
 * it).
 */
export const SHARE_PLACE = "place";
/**
 * The words a kit writes on the shares of a thing sold through a platform: the platform's, the maker's, and a world's.
 * Only words, shown to the buyer: the rule doesn't depend on them.
 */
export const SHARE_WORDS = { platform: "platform", maker: "maker", place: "world" } as const;
/**
 * The tag on a maker's own note naming a platform that may sell it, one tag for each, with its rate in parts in ten
 * thousand: `["nswp:platform", <its key>, "800"]`. The maker's signature is the yes to that rate, and it is the most
 * that platform may ever take of this thing. A note with none is sold by nobody but its author.
 */
export const PLATFORM_TAG = "nswp:platform";
/**
 * The limits. `most`: how many shares a listing may have, the author's among them (each is its own payment, from
 * its own place, and a buyer waits for every one: four to begin, at the selling service's asking). `platforms`: how
 * many platforms a note may name.
 * `whole`: what the parts add up to. `least`: the least any one payment may be, in sats (a smaller one costs more to
 * send than it carries). `label`: the longest a share's word may be.
 */
export const SHARE_LIMITS = { most: 4, platforms: 16, whole: 10_000, least: 10, label: 32 } as const;

/** One share, as a listing gives it. */
export interface Share {
  /** Whose it is: a key, `platform`, `client` or `place`. */
  readonly to: string;
  /** How much: parts in ten thousand of the price. */
  readonly parts: number;
  /** What it is for, in a word or two, as the buyer is shown it. */
  readonly label: string;
}

/** A platform a maker's note names as one that may sell it, and the most it may take: its signed rate, in parts. */
export interface PlatformRate {
  readonly key: string;
  readonly rate: number;
}

export type PlatformsRefusal = "not-a-platform" | "too-many-platforms" | "platform-twice";
export type PlatformsRead = { readonly ok: true; readonly platforms: readonly PlatformRate[] } | { readonly ok: false; readonly why: PlatformsRefusal };

export type SharesRefusal = PlatformsRefusal | "platform-rate" | "not-a-share" | "too-many" | "twice" | "not-whole" | "no-author";
export type SharesRead =
  | { readonly ok: true; readonly shares: readonly Share[]; readonly platforms: readonly PlatformRate[] }
  | { readonly ok: false; readonly why: SharesRefusal };

/** A share's word, as one: a line of at most `SHARE_LIMITS.label` characters with nothing unseen in it, or "". */
export function cleanShareLabel(input: unknown): string {
  if (typeof input !== "string") return "";
  const text = input.trim();
  // Nothing a reader can't see: no line breaks, no control characters, none of the marks that hide or reorder text.
  if (!text || text.length > SHARE_LIMITS.label || /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/.test(text)) return "";
  return text;
}

/** Parts in ten thousand as a tag writes them, `most` at most: digits, no leading zero, no fraction. Null for anything else. */
const sharePartsOf = (v: unknown, most: number): number | null => (typeof v === "string" && /^[1-9][0-9]{0,4}$/.test(v) && Number(v) <= most ? Number(v) : null);

/**
 * The platforms a maker's own note names as ones that may sell it (`nswp:platform`), each with its rate, in the order
 * given; none where it names none. They are all right or none is read: each exactly
 * `["nswp:platform", <64 lowercase hex>, <1 to 9999, in digits>]`, nobody twice, `SHARE_LIMITS.platforms` at most. One
 * with no rate is refused like any other that isn't right, so a note never pays a platform its maker gave no number.
 */
export function readPlatforms(tags: unknown): PlatformsRead {
  const no = (why: PlatformsRefusal): PlatformsRead => ({ ok: false, why });
  if (!Array.isArray(tags)) return no("not-a-platform");
  const platforms: PlatformRate[] = [];
  for (const t of tags) {
    if (!Array.isArray(t) || t[0] !== PLATFORM_TAG) continue;
    const rate = sharePartsOf(t[2], SHARE_LIMITS.whole - 1);
    if (t.length !== 3 || !isHex64(t[1]) || rate === null) return no("not-a-platform");
    const key: string = t[1];
    if (platforms.some((p) => p.key === key)) return no("platform-twice");
    if (platforms.length === SHARE_LIMITS.platforms) return no("too-many-platforms");
    platforms.push({ key, rate });
  }
  return { ok: true, platforms };
}

/**
 * The shares a listing's tags give, for a listing signed by `author`, and the platforms it names. A listing with
 * neither has none (`shares` is empty: the author is paid everything). One with any must have them all right, or the
 * listing can't be sold with shares at all: nothing is guessed, dropped or made to fit.
 *
 * Right means: each is exactly `["nswp:share", <a key, "platform", "client" or "place">, <parts: 1 to 10000, in
 * digits>]` with, if it likes, a word after; at most `SHARE_LIMITS.most` of them; nobody twice; the author among them;
 * adding up to the whole. And the platforms read (`readPlatforms`), with a share for the word `platform` exactly where
 * any is named, at the highest of their rates (`platform-rate`): the note says that number twice, and both must agree.
 */
export function readShares(tags: unknown, author: unknown): SharesRead {
  const no = (why: SharesRefusal): SharesRead => ({ ok: false, why });
  if (!Array.isArray(tags)) return no("not-a-share");
  const named = readPlatforms(tags);
  if (!named.ok) return named;
  const platforms = named.platforms;
  const mine = tags.filter((t): t is unknown[] => Array.isArray(t) && t[0] === SHARE_TAG);
  if (mine.length === 0) return platforms.length ? no("platform-rate") : { ok: true, shares: [], platforms };
  if (!isHex64(author)) return no("no-author");
  if (mine.length > SHARE_LIMITS.most) return no("too-many");
  const shares: Share[] = [];
  for (const t of mine) {
    const [, to, said, label] = t;
    const parts = sharePartsOf(said, SHARE_LIMITS.whole);
    if (t.length < 3 || t.length > 4 || parts === null) return no("not-a-share");
    const forSomeone = to === SHARE_PLATFORM || to === SHARE_CLIENT || to === SHARE_PLACE;
    if (!forSomeone && !isHex64(to)) return no("not-a-share");
    const word = label === undefined ? (forSomeone ? to : to === author ? "seller" : "share") : cleanShareLabel(label);
    if (!word) return no("not-a-share");
    if (shares.some((s) => s.to === to)) return no("twice");
    shares.push({ to: to as string, parts, label: word });
  }
  if (!shares.some((s) => s.to === author)) return no("no-author");
  if (shares.reduce((sum, s) => sum + s.parts, 0) !== SHARE_LIMITS.whole) return no("not-whole");
  if ((shares.find((s) => s.to === SHARE_PLATFORM)?.parts ?? 0) !== platforms.reduce((most, p) => Math.max(most, p.rate), 0)) return no("platform-rate");
  return { ok: true, shares, platforms };
}

/**
 * The rate a platform sells a thing at: its rate `now` where that is lower than the one the maker `signed` for it, and
 * never more than the signed one. One exception, so that a platform which became cheaper doesn't lose what it sells:
 * where the lower rate would leave it under the least payment after the service's `charge`, the signed rate counts.
 */
export function platformRateFor(price: number, o: { signed: number; now: number; charge: number }): number {
  if (o.now >= o.signed) return o.signed;
  return Math.floor((price * o.now) / SHARE_LIMITS.whole) - o.charge < SHARE_LIMITS.least ? o.signed : o.now;
}

/** One payment a price comes to. */
export interface SharePart {
  /** Who is paid: a key. */
  readonly to: string;
  /** How much, in sats. */
  readonly sats: number;
  /** What it is for, as the buyer is shown it. */
  readonly label: string;
  /** Whether this is the author's: the listing's seller, who is paid what is left, and paid last. */
  readonly author: boolean;
  /** Whether the service's charge came out of this one: the platform's that sold it, or, sold with none, the author's. */
  readonly charged: boolean;
}

export type SplitRefusal = "not-a-price" | "no-author" | "no-platform" | "not-the-rate" | "too-small";
export type SplitRead = { readonly ok: true; readonly parts: readonly SharePart[] } | { readonly ok: false; readonly why: SplitRefusal };

/**
 * What a price comes to, person by person, in the order it is to be paid: the smallest first and the author last, so
 * that a payment cut short leaves as little astray as it can.
 *
 * `shares` and `platforms` are what `readShares` gave (`shares` empty for a listing with none), and `author` is the key
 * that signed the listing. The author is paid what is left: their own parts, whatever share wasn't paid, whatever the
 * platform didn't take, and what rounding down left over. Everyone else is paid exactly their parts rounded down.
 *
 * `platform` is the key of the platform that sold it, one the note names, and `rate` the rate it took, as the purchase
 * names it (`platformRateFor`; left out, its signed rate): never over the signed one (`not-the-rate`). No other platform
 * the note names is paid. A note that names platforms is sold through one of them and not without (`no-platform`), and a
 * listing that names none through none.
 *
 * `charge` is what the selling service takes, in sats: out of the platform's part, or the author's where no platform
 * sold it. An author who is that platform is one person, paid once, with the charge out of it.
 *
 * `client` is the key of the client that brought the buyer, where one did and can be paid. `place` is the key of the
 * world the buyer stood in, where the selling service says it may be paid. Neither is paid where it is the `buyer`, the
 * author or the platform that sold it: that share is then the author's. So nobody buys from themselves for less, and a
 * platform takes no second share in its own worlds. A key named twice (a client who is also named in the listing) is one
 * person, paid once.
 *
 * Whether a client or a place can be paid is the selling service's to say. So for one listing there are several right
 * answers, with and without each of them, and whoever checks the service's plan against the listing takes any of
 * those, and nothing else.
 *
 * Refused, and so not to be sold this way, where any one payment would be under `SHARE_LIMITS.least`.
 */
export function splitPrice(
  price: unknown,
  shares: readonly Share[],
  author: unknown,
  o: { platforms?: readonly PlatformRate[]; platform?: string; rate?: number; client?: string; place?: string; buyer?: string; charge?: number } = {},
): SplitRead {
  const no = (why: SplitRefusal): SplitRead => ({ ok: false, why });
  const charge = o.charge ?? 0;
  if (typeof price !== "number" || !Number.isSafeInteger(price) || price < 1 || !Number.isSafeInteger(price * SHARE_LIMITS.whole)) return no("not-a-price");
  if (!Number.isSafeInteger(charge) || charge < 0) return no("not-a-price");
  if (!isHex64(author)) return no("no-author");
  if (shares.length > 0 && !shares.some((s) => s.to === author)) return no("no-author");
  const signed = o.platform === undefined ? undefined : o.platforms?.find((p) => p.key === o.platform);
  if (shares.some((s) => s.to === SHARE_PLATFORM) ? !signed : o.platform !== undefined) return no("no-platform");
  const rate = o.rate ?? signed?.rate ?? 0;
  if (o.rate !== undefined && (!signed || !Number.isSafeInteger(rate) || rate < 1 || rate > signed.rate)) return no("not-the-rate");
  const platform = signed?.key ?? null;
  const charged = platform ?? author;
  // Who is paid for the client's and the place's shares: nobody where they can't be, and then it is the author's.
  const payable = (key: string | undefined) => (isHex64(key) && key !== author && key !== platform && key !== o.buyer ? key : null);
  const client = payable(o.client);
  const place = payable(o.place);
  // Everyone but the author: their parts of the price, rounded down.
  const paid = new Map<string, { sats: number; label: string }>();
  for (const s of shares) {
    const to = s.to === SHARE_PLATFORM ? platform : s.to === SHARE_CLIENT ? client : s.to === SHARE_PLACE ? place : s.to;
    if (!to || to === author) continue;
    const sats = Math.floor((price * (s.to === SHARE_PLATFORM ? rate : s.parts)) / SHARE_LIMITS.whole);
    const had = paid.get(to);
    // Someone named twice (a client or a place also named in the listing) is one person, paid once.
    paid.set(to, had ? { sats: had.sats + sats, label: had.label } : { sats, label: s.label });
  }
  const given = [...paid.values()].reduce((sum, p) => sum + p.sats, 0);
  const parts: SharePart[] = [...paid].map(([to, p]) => ({ to, sats: to === charged ? p.sats - charge : p.sats, label: p.label, author: false, charged: to === charged }));
  // Smallest first, and where two are the same, in the order of their keys: so that everyone computes one order.
  parts.sort((a, b) => a.sats - b.sats || (a.to < b.to ? -1 : 1));
  parts.push({ to: author, sats: price - given - (charged === author ? charge : 0), label: shares.find((s) => s.to === author)?.label ?? "seller", author: true, charged: charged === author });
  if (parts.some((p) => p.sats < SHARE_LIMITS.least)) return no("too-small");
  return { ok: true, parts };
}
