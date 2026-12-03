import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { cleanShareLabel, getPublicKey, readPlatforms, readShares, SHARE_LIMITS, SHARE_PLACE, SHARE_WORDS, splitPrice, type Share } from "../src/index.js";

const pk = (n: number) => getPublicKey(sha256(utf8ToBytes(`nswp shares test key ${n}`)));
const SELLER = pk(1);
const MAKER = pk(2);
const CLIENT = pk(3);
const tag = (to: string, parts: string, label?: string) => ["nswp:share", to, parts, ...(label === undefined ? [] : [label])];
const THREE: Share[] = [
  { to: SELLER, parts: 8500, label: "world" },
  { to: MAKER, parts: 1000, label: "maker" },
  { to: "client", parts: 500, label: "client" },
];
const sats = (r: ReturnType<typeof splitPrice>) => (r.ok ? r.parts.map((p) => [p.to === SELLER ? "seller" : p.to === MAKER ? "maker" : p.to === CLIENT ? "client" : p.to, p.sats]) : r.why);

describe("shares: what a listing says of who its price is divided between", () => {
  it("a listing with none has none, and its seller is paid everything", () => {
    expect(readShares([["d", "a-lantern"], ["price", "500", "SAT"]], SELLER)).toEqual({ ok: true, shares: [] });
    expect(readShares([], SELLER)).toEqual({ ok: true, shares: [] });
  });

  it("reads who, how much and what for", () => {
    expect(readShares([["d", "x"], tag(SELLER, "8500", "world"), tag(MAKER, "1000", "maker"), tag("client", "500")], SELLER)).toEqual({ ok: true, shares: THREE });
  });

  it("calls a share with no word by what it is", () => {
    const r = readShares([tag(SELLER, "9000"), tag(MAKER, "500"), tag("client", "500")], SELLER);
    expect(r.ok && r.shares.map((s) => s.label)).toEqual(["seller", "share", "client"]);
  });

  it("has them all right or has none: nothing is dropped or made to fit", () => {
    const why = (tags: unknown[]) => { const r = readShares(tags, SELLER); return r.ok ? "ok" : r.why; };
    expect(why([tag(SELLER, "8500"), tag(MAKER, "1000")])).toBe("not-whole");
    expect(why([tag(SELLER, "9000"), tag(MAKER, "1001")])).toBe("not-whole");
    expect(why([tag(MAKER, "9500"), tag("client", "500")])).toBe("no-seller");
    expect(why([tag(SELLER, "8000"), tag(MAKER, "1000"), tag(MAKER, "1000")])).toBe("twice");
    expect(why([tag(SELLER, "9000"), tag("client", "500"), tag("client", "500")])).toBe("twice");
    expect(why([tag(SELLER, "6000"), ...[4, 5, 6, 7].map((n) => tag(pk(n), "1000"))])).toBe("too-many");
    // Four is the most: the seller and three others.
    expect(why([tag(SELLER, "7000"), ...[4, 5, 6].map((n) => tag(pk(n), "1000"))])).toBe("ok");
    for (const parts of ["0", "09500", "9500.5", "-1", "1e3", "10001", "", " 500", "500 "]) expect(why([tag(SELLER, "9500"), tag(MAKER, parts)]), parts).toBe("not-a-share");
    for (const to of ["alice@example.com", "CLIENT", SELLER.toUpperCase(), "", `npub1${"q".repeat(58)}`]) expect(why([tag(SELLER, "9500"), tag(to, "500")]), to).toBe("not-a-share");
    expect(why([tag(SELLER, "9500"), ["nswp:share", MAKER]])).toBe("not-a-share");
    expect(why([tag(SELLER, "9500"), [...tag(MAKER, "500", "maker"), "more"]])).toBe("not-a-share");
    expect(why([tag(SELLER, "9500"), ["nswp:share", MAKER, 500]])).toBe("not-a-share");
    expect(readShares("nswp:share", SELLER)).toEqual({ ok: false, why: "not-a-share" });
    // A listing with shares and no seller to speak of.
    expect(readShares([tag(SELLER, "10000")], "nobody")).toEqual({ ok: false, why: "no-seller" });
  });

  it("takes a word a buyer can read, and nothing they can't", () => {
    expect(cleanShareLabel("  the maker ")).toBe("the maker");
    expect(cleanShareLabel("x".repeat(SHARE_LIMITS.label))).toBe("x".repeat(SHARE_LIMITS.label));
    for (const bad of ["", "   ", "x".repeat(SHARE_LIMITS.label + 1), "two\nlines", `maker${String.fromCodePoint(0x202e)}`, `ma${String.fromCodePoint(0x200b)}ker`, "tab\there", 5, null]) expect(cleanShareLabel(bad), JSON.stringify(bad)).toBe("");
    const r = readShares([tag(SELLER, "9500"), tag(MAKER, "500", `maker${String.fromCodePoint(0x202e)}`)], SELLER);
    expect(r).toEqual({ ok: false, why: "not-a-share" });
  });
});

describe("shares: what a price comes to", () => {
  it("pays a seller with no shares the price, less the service's charge", () => {
    expect(splitPrice(500, [], SELLER, { charge: 10 })).toEqual({ ok: true, parts: [{ to: SELLER, sats: 490, label: "seller", seller: true }] });
    expect(sats(splitPrice(500, [], SELLER))).toEqual([["seller", 500]]);
  });

  it("pays the smallest first and the seller last, and takes the charge from the seller only", () => {
    expect(splitPrice(2100, THREE, SELLER, { client: CLIENT, charge: 21 })).toEqual({
      ok: true,
      parts: [
        { to: CLIENT, sats: 105, label: "client", seller: false },
        { to: MAKER, sats: 210, label: "maker", seller: false },
        { to: SELLER, sats: 1764, label: "world", seller: true },
      ],
    });
  });

  it("gives the client's share to the seller where no client brought the buyer", () => {
    expect(sats(splitPrice(2100, THREE, SELLER, { charge: 21 }))).toEqual([["maker", 210], ["seller", 1869]]);
    expect(sats(splitPrice(2100, THREE, SELLER, { client: SELLER, charge: 21 }))).toEqual([["maker", 210], ["seller", 1869]]);
    expect(sats(splitPrice(2100, THREE, SELLER, { client: "not a key", charge: 21 }))).toEqual([["maker", 210], ["seller", 1869]]);
  });

  it("pays someone once who is both named and the client", () => {
    expect(sats(splitPrice(2100, THREE, SELLER, { client: MAKER, charge: 21 }))).toEqual([["maker", 315], ["seller", 1764]]);
  });

  it("rounds each other part down, and the seller has what is left", () => {
    expect(sats(splitPrice(999, THREE, SELLER, { client: CLIENT, charge: 10 }))).toEqual([["client", 49], ["maker", 99], ["seller", 841]]);
  });

  it("always adds up to the price less the charge", () => {
    for (const price of [500, 501, 777, 1000, 2100, 21_000, 1_000_003]) {
      for (const charge of [0, 10, 21, 210]) {
        for (const client of [undefined, CLIENT, MAKER]) {
          const r = splitPrice(price, THREE, SELLER, { ...(client ? { client } : {}), charge });
          if (r.ok) expect(r.parts.reduce((sum, p) => sum + p.sats, 0), `${price} ${charge}`).toBe(price - charge);
        }
      }
    }
  });

  it("refuses where any one payment would be too small to be worth sending", () => {
    // 5% of 150 is 7 sats.
    expect(splitPrice(150, THREE, SELLER, { client: CLIENT, charge: 10 })).toEqual({ ok: false, why: "too-small" });
    // With nobody to pay it to, that part is the seller's, and it sells.
    expect(sats(splitPrice(150, THREE, SELLER, { charge: 10 }))).toEqual([["maker", 15], ["seller", 125]]);
    // A seller whose part doesn't cover the charge.
    const mostly: Share[] = [{ to: SELLER, parts: 1000, label: "seller" }, { to: MAKER, parts: 9000, label: "maker" }];
    expect(splitPrice(200, mostly, SELLER, { charge: 15 })).toEqual({ ok: false, why: "too-small" });
    expect(splitPrice(5, [], SELLER)).toEqual({ ok: false, why: "too-small" });
  });

  it("puts two parts of one size in the order of their keys", () => {
    const even: Share[] = [{ to: SELLER, parts: 8000, label: "seller" }, { to: MAKER, parts: 1000, label: "maker" }, { to: CLIENT, parts: 1000, label: "host" }];
    const r = splitPrice(1000, even, SELLER, { charge: 10 });
    const [first, second] = [MAKER, CLIENT].sort();
    expect(r.ok && r.parts.map((p) => p.to)).toEqual([first, second, SELLER]);
  });

  it("takes nothing that isn't a price, a charge or a seller", () => {
    for (const price of [0, -5, 1.5, Number.NaN, Infinity, "500", null, Number.MAX_SAFE_INTEGER]) expect(splitPrice(price, [], SELLER), String(price)).toEqual({ ok: false, why: "not-a-price" });
    for (const charge of [-1, 0.5, Number.NaN]) expect(splitPrice(500, [], SELLER, { charge })).toEqual({ ok: false, why: "not-a-price" });
    expect(splitPrice(500, [], "nobody")).toEqual({ ok: false, why: "no-seller" });
    expect(splitPrice(500, [{ to: MAKER, parts: 10_000, label: "maker" }], SELLER)).toEqual({ ok: false, why: "no-seller" });
  });
});

describe("shares under a platform: a maker's own note, sold by a platform, with a share for the place", () => {
  const PLATFORM = SELLER;
  const PLACE = pk(4);
  const BUYER = pk(5);
  const HAT: Share[] = [
    { to: PLATFORM, parts: 800, label: SHARE_WORDS.platform },
    { to: MAKER, parts: 8200, label: SHARE_WORDS.maker },
    { to: SHARE_PLACE, parts: 1000, label: SHARE_WORDS.shop },
  ];
  const named = (r: ReturnType<typeof splitPrice>) => (r.ok ? r.parts.map((p) => [p.to === PLATFORM ? "platform" : p.to === MAKER ? "maker" : p.to === PLACE ? "place" : p.to === BUYER ? "buyer" : p.to === CLIENT ? "client" : p.to, p.sats]) : r.why);

  it("reads the place's share, beside the client's, and nobody twice", () => {
    const r = readShares([tag(PLATFORM, "800", "platform"), tag(MAKER, "8200", "maker"), tag("place", "1000", "shop")], PLATFORM);
    expect(r).toEqual({ ok: true, shares: HAT });
    const left = readShares([tag(PLATFORM, "800"), tag(MAKER, "8200"), tag("place", "1000")], PLATFORM);
    expect(left.ok && left.shares.map((x) => x.label)).toEqual(["seller", "share", "place"]);
    expect(readShares([tag(PLATFORM, "800"), tag(MAKER, "7200"), tag("place", "1000"), tag("place", "1000")], PLATFORM)).toEqual({ ok: false, why: "twice" });
  });

  it("pays the hat as BitUnlock's shapes say: the shop 100, the maker 820, the platform 80 less the charge, last", () => {
    expect(named(splitPrice(1000, HAT, PLATFORM, { place: PLACE, buyer: BUYER, author: MAKER, charge: 10 }))).toEqual([["place", 100], ["maker", 820], ["platform", 70]]);
  });

  it("gives an unpaid place's share to the author, never the platform: nowhere stocked, the buyer's own world, the maker's, the platform's", () => {
    const nowhere = [["maker", 920], ["platform", 70]];
    expect(named(splitPrice(1000, HAT, PLATFORM, { buyer: BUYER, author: MAKER, charge: 10 }))).toEqual(nowhere);
    for (const place of [BUYER, MAKER, PLATFORM, "not a key"]) expect(named(splitPrice(1000, HAT, PLATFORM, { place, buyer: BUYER, author: MAKER, charge: 10 })), place).toEqual(nowhere);
  });

  it("gives an unpaid client's share to the author too, and pays both where both can be", () => {
    const four: Share[] = [{ to: PLATFORM, parts: 800, label: "platform" }, { to: MAKER, parts: 7700, label: "maker" }, { to: SHARE_PLACE, parts: 1000, label: "shop" }, { to: "client", parts: 500, label: "client" }];
    expect(named(splitPrice(1000, four, PLATFORM, { client: CLIENT, place: PLACE, buyer: BUYER, author: MAKER, charge: 10 }))).toEqual([["client", 50], ["place", 100], ["maker", 770], ["platform", 70]]);
    expect(named(splitPrice(1000, four, PLATFORM, { author: MAKER, charge: 10 }))).toEqual([["maker", 920], ["platform", 70]]);
    expect(named(splitPrice(1000, four, PLATFORM, { client: MAKER, author: MAKER, charge: 10 }))).toEqual([["maker", 920], ["platform", 70]]);
  });

  it("leaves what rounding leaves to the author: everyone else, the platform too, exactly their parts rounded down", () => {
    expect(named(splitPrice(999, HAT, PLATFORM, { place: PLACE, author: MAKER, charge: 10 }))).toEqual([["place", 99], ["maker", 821], ["platform", 69]]);
    for (const price of [250, 333, 1001, 7777, 123_457]) {
      const r = splitPrice(price, HAT, PLATFORM, { place: PLACE, author: MAKER, charge: 10 });
      expect(r.ok, String(price)).toBe(true);
      if (!r.ok) continue;
      expect(r.parts.find((p) => p.to === PLATFORM)!.sats).toBe(Math.floor((price * 800) / 10_000) - 10);
      expect(r.parts.find((p) => p.to === PLACE)!.sats).toBe(Math.floor((price * 1000) / 10_000));
      expect(r.parts.reduce((sum, p) => sum + p.sats, 0)).toBe(price - 10);
    }
  });

  it("is the rule as it always was where the author is the seller", () => {
    for (const price of [150, 999, 2100, 50_000]) for (const client of [undefined, CLIENT, MAKER, SELLER]) {
      const o = { ...(client ? { client } : {}), charge: 10 };
      expect(splitPrice(price, THREE, SELLER, { ...o, author: SELLER }), `${price} ${client}`).toEqual(splitPrice(price, THREE, SELLER, o));
    }
  });

  it("refuses an author who isn't the seller and has no share, and an author that isn't a key", () => {
    expect(splitPrice(1000, [{ to: PLATFORM, parts: 9000, label: "platform" }, { to: CLIENT, parts: 1000, label: "share" }], PLATFORM, { author: MAKER })).toEqual({ ok: false, why: "no-author" });
    expect(splitPrice(1000, [], PLATFORM, { author: MAKER })).toEqual({ ok: false, why: "no-author" });
    expect(splitPrice(1000, HAT, PLATFORM, { author: "the maker" })).toEqual({ ok: false, why: "no-author" });
  });

  it("refuses a platform's part that doesn't cover the charge and the least payment", () => {
    expect(splitPrice(100, HAT, PLATFORM, { place: PLACE, author: MAKER, charge: 10 })).toEqual({ ok: false, why: "too-small" });
  });

  it("reads which platforms a maker's own note names: keys, in order, each once, and nothing malformed", () => {
    expect(readPlatforms([["nswp:platform", PLATFORM], ["nswp:platform", CLIENT], ["nswp:platform", PLATFORM]])).toEqual([PLATFORM, CLIENT]);
    expect(readPlatforms([["nswp:platform", "BitPortal"], ["nswp:platform", PLATFORM.toUpperCase()], ["nswp:platform", PLATFORM, "more"]])).toEqual([]);
    expect(readPlatforms("nswp:platform")).toEqual([]);
  });
});
