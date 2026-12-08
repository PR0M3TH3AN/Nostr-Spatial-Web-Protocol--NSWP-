import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildItem, finalizeEvent, getPublicKey, type Filter, type NostrEvent, type QueryResult } from "@nswp/core";
import { createItemStore, ITEM_ASK_TOGETHER } from "../src/item-store.js";
import { forgetItemsSwitch } from "../src/items.js";
import { forgetRelays } from "../src/relay-book.js";

/**
 * Items asked for in the same turn go to the relays together, one filter each in one REQ (`ITEM_ASK_TOGETHER` at most):
 * Cyberspace's halls asked 78 REQs for items, one item each. Each item hears only its own notes.
 */
const MAKER = sha256(utf8ToBytes("nswp item ask together maker"));
const OTHER = sha256(utf8ToBytes("nswp item ask together other maker"));
const coord = (key: Uint8Array, d: string) => `37303:${getPublicKey(key)}:${d}`;
const note = (key: Uint8Array, d: string) => finalizeEvent(buildItem({ d, title: `Hat ${d}`, model: { url: "https://items.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.2, 0.2], now: 100 })!, key);
const filtersOf = (filter: Filter | Filter[]) => (Array.isArray(filter) ? filter : [filter]);

/** A relay that has the notes given, and answers each filter as a relay would; every query it is asked kept. */
const relay = (notes: NostrEvent[]) => {
  const asked: Filter[][] = [];
  const query = async (_r: string[], filter: Filter | Filter[], _t?: number, each?: { onEvent?: (e: NostrEvent) => void }): Promise<QueryResult> => {
    const fs = filtersOf(filter);
    asked.push(fs);
    const matches = (f: Filter, e: NostrEvent) => (f.kinds ?? []).includes(e.kind) && (f.authors ?? []).includes(e.pubkey) && e.tags.some((t) => t[0] === "d" && (f["#d"] ?? []).includes(t[1]!));
    const events = notes.filter((e) => fs.some((f) => matches(f, e)));
    events.forEach((e) => each?.onEvent?.(e));
    return { events, relays: { "wss://one.example": "eose" } };
  };
  return { asked, query };
};

beforeEach(() => {
  forgetItemsSwitch();
  forgetRelays();
});
afterEach(() => forgetRelays());

describe("items asked for together", () => {
  it("in one turn: one REQ of a filter each, and each item given only its own note", async () => {
    const r = relay([note(MAKER, "hat-a"), note(OTHER, "hat-b"), note(MAKER, "hat-b-mine")]);
    const store = createItemStore({ relays: ["wss://one.example"], query: r.query, viewer: () => null, keep: null });
    const [a, b, none] = await Promise.all([store.describe(coord(MAKER, "hat-a")), store.describe(coord(OTHER, "hat-b")), store.describe(coord(MAKER, "hat-z"))]);
    expect(r.asked.length).toBe(1);
    expect(r.asked[0]).toEqual([
      { kinds: [37303], authors: [getPublicKey(MAKER)], "#d": ["hat-a"], limit: 4 },
      { kinds: [37303], authors: [getPublicKey(OTHER)], "#d": ["hat-b"], limit: 4 },
      { kinds: [37303], authors: [getPublicKey(MAKER)], "#d": ["hat-z"], limit: 4 },
    ]);
    expect([a?.title, b?.title, none]).toEqual(["Hat hat-a", "Hat hat-b", null]);
  });

  it("at most ITEM_ASK_TOGETHER in one REQ; one alone asked as it always was", async () => {
    const r = relay([]);
    const store = createItemStore({ relays: ["wss://one.example"], query: r.query, viewer: () => null, keep: null });
    const many = Array.from({ length: ITEM_ASK_TOGETHER + 1 }, (_, i) => coord(MAKER, `h${i}`));
    await Promise.all(many.map((c) => store.describe(c)));
    expect(r.asked.map((fs) => fs.length)).toEqual([ITEM_ASK_TOGETHER, 1]);
    // Asked in a later turn: not held for others, asked at once on its own.
    await store.describe(coord(MAKER, "later"));
    expect(r.asked.at(-1)).toEqual([{ kinds: [37303], authors: [getPublicKey(MAKER)], "#d": ["later"], limit: 4 }]);
  });

  it("a query that fails fails each item asked with it, as it did alone", async () => {
    const query = async (): Promise<QueryResult> => {
      throw new Error("no relay");
    };
    const store = createItemStore({ relays: ["wss://one.example"], query, viewer: () => null, keep: null });
    expect(await Promise.all([store.describe(coord(MAKER, "x")), store.describe(coord(MAKER, "y"))])).toEqual([null, null]);
  });
});
