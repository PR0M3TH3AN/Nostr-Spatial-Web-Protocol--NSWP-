// A world adding one thing it offers to its visitor's bag (BitLogin's `bagAdd`, its docs/bag-add.md): the words a
// world and a signer say, how a world checks what came back, and what a world's file offers.
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { BAG_ADD_REFUSALS, BAG_KIND, encodeNaddr, finalizeEvent, getPublicKey, isBagAdded, ITEMS_OFFERED_MOST, itemsOffered, offeredCoordinate, parseManifest, readSignerReply, readSignerRequest, SIGNER_MORE, signerMessage } from "../src/index.js";

const KEY = sha256(utf8ToBytes("nswp bag-add test key"));
const me = getPublicKey(KEY);
const maker = "a".repeat(64);
const BLASTER = `37303:${maker}:dart-blaster`;
const LANTERN = `37303:${maker}:brass-lantern`;
const T = 1_800_000_000;
const bag = (items: string[], o: { kind?: number; d?: string; key?: Uint8Array } = {}) => finalizeEvent({ kind: o.kind ?? BAG_KIND, created_at: T, tags: [["d", o.d ?? "bag"], ...items.map((i) => ["a", i])], content: "" }, o.key ?? KEY);

describe("bagAdd", () => {
  it("is asked for as `items`, with the refusals BitLogin gives", () => {
    expect(SIGNER_MORE).toContain("items");
    expect(BAG_ADD_REFUSALS).toEqual(["full", "unread", "item", "slow"]);
  });

  it("the ask: one item by its coordinate, and the bag the world found; nothing else is read", () => {
    const found = bag([LANTERN]);
    expect(readSignerRequest(signerMessage({ t: "bagAdd", id: "b1", item: BLASTER, bag: found }))).toEqual({ t: "bagAdd", id: "b1", item: BLASTER, bag: found });
    expect(readSignerRequest(signerMessage({ t: "bagAdd", id: "b2", item: BLASTER, extra: "ignored" } as never))).toEqual({ t: "bagAdd", id: "b2", item: BLASTER });
    expect(readSignerRequest(signerMessage({ t: "bagAdd", id: "b3", item: "not an item" }))).toBeNull();
    expect(readSignerRequest(signerMessage({ t: "bagAdd", id: "b4", item: `37300:${maker}:a-world` }))).toBeNull();
  });

  it("the answers: the bag signed, `had` where it was there already; or a refusal, with why where it says", () => {
    const signed = bag([LANTERN, BLASTER]);
    expect(readSignerReply(signerMessage({ t: "bagAdded", id: "b1", event: signed }))).toEqual({ t: "bagAdded", id: "b1", event: signed });
    expect(readSignerReply(signerMessage({ t: "bagAdded", id: "b1", event: signed, had: true }))).toEqual({ t: "bagAdded", id: "b1", event: signed, had: true });
    expect(readSignerReply(signerMessage({ t: "bagAdded", id: "b1", event: "nope" } as never))).toBeNull();
    for (const why of BAG_ADD_REFUSALS) expect(readSignerReply(signerMessage({ t: "refused", id: "b2", why }))).toEqual({ t: "refused", id: "b2", why });
    expect(readSignerReply(signerMessage({ t: "refused", id: "b2", why: "because" } as never))).toEqual({ t: "refused", id: "b2" });
    expect(readSignerReply(signerMessage({ t: "refused", id: "b2" }))).toEqual({ t: "refused", id: "b2" });
  });

  it("a world believes an answer only as the visitor's own bag, signed, naming the item", () => {
    expect(isBagAdded(bag([LANTERN, BLASTER]), { pubkey: me, item: BLASTER })).toBe(true);
    // Not their key, not the item, not a bag, not under `bag`, not signed: no.
    expect(isBagAdded(bag([BLASTER], { key: sha256(utf8ToBytes("someone else")) }), { pubkey: me, item: BLASTER })).toBe(false);
    expect(isBagAdded(bag([LANTERN]), { pubkey: me, item: BLASTER })).toBe(false);
    expect(isBagAdded(bag([BLASTER], { kind: 30004 }), { pubkey: me, item: BLASTER })).toBe(false);
    expect(isBagAdded(bag([BLASTER], { d: "other" }), { pubkey: me, item: BLASTER })).toBe(false);
    expect(isBagAdded({ ...bag([BLASTER]), sig: "0".repeat(128) }, { pubkey: me, item: BLASTER })).toBe(false);
    expect(isBagAdded(bag([BLASTER]), { pubkey: null, item: BLASTER })).toBe(false);
  });
});

describe("items_offered", () => {
  const naddr = encodeNaddr({ kind: 37303, pubkey: maker, identifier: "brass-lantern", relays: ["wss://relay.example"] });

  it("is coordinates and naddrs naming items, each once, the first 60", () => {
    expect(itemsOffered({ items_offered: [BLASTER, naddr, BLASTER, "junk", `37300:${maker}:a-world`, 7] })).toEqual([BLASTER, naddr]);
    expect(offeredCoordinate(naddr)).toBe(LANTERN);
    // An naddr naming the same item as a coordinate already listed: once.
    expect(itemsOffered({ items_offered: [LANTERN, naddr] })).toEqual([LANTERN]);
    const many = Array.from({ length: 80 }, (_, i) => `37303:${maker}:thing-${i}`);
    expect(itemsOffered({ items_offered: many })).toHaveLength(ITEMS_OFFERED_MOST);
    expect(itemsOffered({})).toEqual([]);
    expect(itemsOffered(null)).toEqual([]);
  });

  it("is kept from a world's manifest", () => {
    const manifest = { schema: "nswp/manifest/0.3", publishers: { [maker]: { worlds: ["w"] } }, worlds: { w: { entry: { url: "https://w.example/", modes: ["desktop"] } } }, items_offered: [BLASTER] };
    const read = parseManifest(manifest);
    expect(read.ok && read.value.itemsOffered).toEqual([BLASTER]);
    const none = parseManifest({ ...manifest, items_offered: undefined });
    expect(none.ok && none.value.itemsOffered).toBeUndefined();
  });
});
