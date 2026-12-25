// Selling a thing through a platform (selling-terms.ts): every case in `vectors/selling.json` read here as it was
// written, and what a description's `sale` does when it is signed (item.ts).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildItem, chargeOn, itemProblems, leastSalePrice, readPlatformTerms, readServiceCharge, readThingForSale, saleFromTerms, saleWords, thingForSaleTags, type ItemSale, type NostrEvent, type ReceiptIssuer, type ServiceCharge } from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const v = JSON.parse(readFileSync(join(root, "vectors/selling.json"), "utf8")) as {
  keys: { platform: { pubkey: string }; maker: { pubkey: string }; service: ReceiptIssuer };
  terms: { name: string; event: NostrEvent; expect: Record<string, unknown> }[];
  charges: { name: string; event: NostrEvent; expect: { ok: boolean; charge?: ServiceCharge; why?: string } }[];
  chargedOn: { sats: number; expect: number }[];
  through: { name: string; coordinate: string; event: NostrEvent; platform?: string; expect: Record<string, unknown> }[];
  making: { name: string; terms: string[]; ask: { sats: number; days?: number; placePercent?: number }; expect: { ok: boolean; sale?: ItemSale; tags?: string[][]; words?: string; leastPrice?: number; why?: string } }[];
  notes: { name: string; coordinate: string; event: NostrEvent; expect: Record<string, unknown> }[];
};
const issuers = [{ name: v.keys.service.name, service: v.keys.service.service, pubkey: v.keys.service.pubkey }];
const MAKER = v.keys.maker.pubkey;
const termsOf = (name: string) => {
  const r = readPlatformTerms(v.terms.find((t) => t.name === name)!.event, { issuers });
  if (!r.ok) throw new Error(name);
  return r.terms;
};

describe("selling a thing through a platform", () => {
  it.each(v.terms)("reads terms: $name", ({ event, expect: want }) => {
    const r = readPlatformTerms(event, { issuers });
    expect(r.ok ? { ok: true, platform: r.terms.platform, rate: r.terms.rate, placeMax: r.terms.placeMax, service: r.terms.service.pubkey, policy: r.terms.policy } : r).toEqual(want);
  });

  it.each(v.making)("makes a sale: $name", ({ terms, ask, expect: want }) => {
    const charge = v.charges[0]!.expect.charge!;
    const made = saleFromTerms(terms.map(termsOf), { ...ask, charge });
    if (!want.ok) return void expect(made).toEqual(want);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.sale).toEqual(want.sale);
    expect(thingForSaleTags(made.sale, MAKER)).toEqual(want.tags);
    expect(saleWords(made.sale)).toBe(want.words);
    expect(leastSalePrice(made.sale, charge)).toBe(want.leastPrice);
  });

  it.each(v.notes)("reads a maker's note for sale as a buyer's kit does: $name", ({ coordinate, event, expect: want }) => {
    const r = readThingForSale(event, coordinate, { issuers });
    expect(r.ok).toBe(true);
    if (r.ok) expect({ sats: r.thing.sats, term: r.thing.term, platforms: r.thing.platforms, maker: r.thing.maker, shares: r.thing.shares }).toEqual(want);
  });

  it.each(v.charges)("reads what a service charges: $name", ({ event, expect: want }) => {
    const r = readServiceCharge(event, { issuers });
    expect(r.ok ? { ok: true, charge: r.charge } : r).toEqual(want);
  });

  it("works out a charge on a price, never under its least nor over its most", () => {
    for (const c of v.chargedOn) expect(chargeOn(c.sats, v.charges[0]!.expect.charge!), String(c.sats)).toBe(c.expect);
  });

  it.each(v.through)("reads one note for whoever sells through one shop: $name", ({ coordinate, event, platform, expect: want }) => {
    const r = readThingForSale(event, coordinate, { issuers, ...(platform ? { platform } : {}) });
    expect(r.ok ? { ok: true, sats: r.thing.sats, platform: r.thing.platform, platforms: r.thing.platforms } : r).toEqual(want);
  });

  it("asks about the very price, not only whether it is under the least", () => {
    const charge = v.charges[0]!.expect.charge!;
    const at = (rate: number) => ({ platforms: [{ key: "1".repeat(64), rate }] });
    const failing = (rate: number) => {
      const least = leastSalePrice(at(rate), charge);
      let n = 0;
      for (let sats = least; sats < least + 20_000; sats++) if (leastSalePrice(at(rate), charge, sats) !== sats) n++;
      return [least, n];
    };
    expect(failing(110)).toEqual([9091, 414]);
    expect(failing(150)).toEqual([1867, 34]);
    for (const rate of [200, 500, 800]) expect(failing(rate)[1], String(rate)).toBe(0);
  });

  it("makes a sale without the service's charge, and then says nothing of the least price", () => {
    expect(saleFromTerms(termsOf("terms"), { sats: 1 }).ok).toBe(true);
  });

  it("believes no test service out of the box", () => {
    expect(readServiceCharge(v.charges[0]!.event)).toEqual({ ok: false, why: "unknown-service" });
    expect(readPlatformTerms(v.terms[0]!.event)).toEqual({ ok: false, why: "unknown-service" });
  });

  it("signs a description's sale only under the signer's own key, and refuses one this kit wouldn't write", () => {
    const sale = v.making.find((m) => m.name === "with_a_world")!.expect.sale!;
    const input = { d: "a-hat", title: "A hat", model: { url: "https://files.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.2, 0.2] as [number, number, number], sale };
    expect(itemProblems(input).errors).toEqual([]);
    // No signer's key: never signed without its sale.
    expect(buildItem({ ...input, now: 1 })).toBeNull();
    const made = buildItem({ ...input, now: 1, maker: MAKER })!;
    expect(made.tags.filter((t) => t[0] === "nswp:share")).toEqual([
      ["nswp:share", "platform", "800", "platform"],
      ["nswp:share", "place", "1000", "world"],
      ["nswp:share", MAKER, "8200", "maker"],
    ]);
    // A sale that leaves the maker nothing, or names no service's address: not a sale, and said why.
    expect(itemProblems({ ...input, sale: { ...sale, place: 9200 } }).errors.map((e) => e.code)).toEqual(["not-a-sale"]);
    expect(itemProblems({ ...input, sale: { ...sale, service: "http://unlock.test" } }).errors.map((e) => e.code)).toEqual(["not-a-sale"]);
    // Without a sale, an item is as it always was.
    const { sale: _gone, ...plain } = input;
    expect(buildItem({ ...plain, now: 1 })!.tags.some((t) => t[0] === "price")).toBe(false);
  });
});
