import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildItem, finalizeEvent, getPublicKey, type Filter, type NostrEvent, type QueryResult } from "@nswp/core";
import { createItemStore, ITEM_ASK_AGAIN, ITEM_ASK_TOGETHER, ITEM_ASK_WAIT_MS } from "../src/item-store.js";
import { forgetItemsSwitch } from "../src/items.js";
import { forgetRelays } from "../src/relay-book.js";

/**
 * An item that isn't found is answered from what was kept for a while, never asked again by whatever draws it
 * (docs: ITEM_ASK_AGAIN). Before, a "not found" was forgotten at once, and "Your look", drawn every 400 ms, asked the
 * relays again for each of twelve hats for as long as the page was open (the owner's Cyberspace hitching,
 * 2026-12-03, where a relay refused).
 */
const MAKER = sha256(utf8ToBytes("nswp item not found test maker"));
const maker = getPublicKey(MAKER);
const HATS = Array.from({ length: 12 }, (_, i) => `37303:${maker}:hat-${i}`);
const note = (d: string) => finalizeEvent(buildItem({ d, title: `Hat ${d}`, model: { url: "https://items.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.2, 0.2], now: 100 })!, MAKER);

/** A query's filters: items asked for together come as several in one (`ITEM_ASK_TOGETHER`). */
const filtersOf = (filter: Filter | Filter[]) => (Array.isArray(filter) ? filter : [filter]);
/** Relays that never have the note: each query answered with nothing when its time is up, counted by the hat asked for. */
const nothing = () => {
  const asked = new Map<string, number>();
  const query = (_relays: string[], filter: Filter | Filter[], timeout = 4000): Promise<QueryResult> => {
    for (const f of filtersOf(filter)) if (!f.kinds?.includes(5)) for (const d of f["#d"] ?? []) asked.set(d, (asked.get(d) ?? 0) + 1);
    return new Promise((ok) => setTimeout(() => ok({ events: [], relays: { "wss://one.example": "eose" } }), timeout));
  };
  return { asked, query };
};
/** As "Your look" drew it before: every hat asked for, every 600 ms. */
const drawEvery = async (ask: (hat: string) => unknown, times: number, ms = 600) => {
  for (let i = 0; i < times; i++) {
    for (const hat of HATS) void ask(hat);
    await vi.advanceTimersByTimeAsync(ms);
  }
};

beforeEach(() => {
  forgetItemsSwitch();
  forgetRelays();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an item that isn't found", () => {
  it("is asked for at most 1 + ITEM_ASK_AGAIN.times in a minute, however often it is drawn: twelve hats, 100 draws", async () => {
    const relays = nothing();
    const store = createItemStore({ relays: ["wss://one.example"], query: relays.query, viewer: () => null, keep: null });
    await drawEvery((hat) => store.describe(hat), 100);
    expect(HATS.map((h) => relays.asked.get(h.split(":")[2]!) ?? 0)).toEqual(HATS.map(() => 1 + ITEM_ASK_AGAIN.times));
  });

  it("is held longer each time it isn't found again, up to ITEM_ASK_AGAIN.hold.most: five asks in ten minutes, not hundreds", async () => {
    expect(ITEM_ASK_AGAIN.hold).toEqual({ first: 30, most: 600 });
    const relays = nothing();
    const store = createItemStore({ relays: ["wss://one.example"], query: relays.query, viewer: () => null, keep: null });
    await drawEvery((hat) => store.describe(hat), 1000);
    for (const hat of HATS) expect(relays.asked.get(hat.split(":")[2]!), hat).toBeLessThanOrEqual(6);
  });

  it("is found as before where a relay has it: asked once, however often it is drawn", async () => {
    const asked = new Map<string, number>();
    let queries = 0;
    const query = async (_r: string[], filter: Filter | Filter[], _t?: number, each?: { onEvent?: (e: NostrEvent) => void }): Promise<QueryResult> => {
      const fs = filtersOf(filter).filter((f) => !f.kinds?.includes(5));
      if (!fs.length) return { events: [], relays: {} };
      queries++;
      const ds = fs.flatMap((f) => f["#d"] ?? []);
      for (const d of ds) asked.set(d, (asked.get(d) ?? 0) + 1);
      const events = ds.map(note);
      events.forEach((e) => each?.onEvent?.(e));
      return { events, relays: { "wss://one.example": "eose" } };
    };
    const store = createItemStore({ relays: ["wss://one.example"], query, viewer: () => null, keep: null });
    await drawEvery((hat) => store.describe(hat), 100);
    expect(HATS.map((h) => asked.get(h.split(":")[2]!))).toEqual(HATS.map(() => 1));
    // The twelve hats drawn at once are asked for together: two REQs, eight filters and four, not twelve.
    expect(queries).toBe(Math.ceil(HATS.length / ITEM_ASK_TOGETHER));
    for (const hat of HATS) expect(store.known(hat)?.title).toBe(`Hat ${hat.split(":")[2]}`);
  });

  it("is asked for once more at the visitor's own Look again, and is found if it came meanwhile", async () => {
    let have = false;
    let asked = 0;
    const query = async (_r: string[], filter: Filter, _t?: number, each?: { onEvent?: (e: NostrEvent) => void }): Promise<QueryResult> => {
      if (filter.kinds?.includes(5)) return { events: [], relays: {} };
      asked++;
      const events = have ? (filter["#d"] ?? []).map(note) : [];
      events.forEach((e) => each?.onEvent?.(e));
      return { events, relays: { "wss://one.example": "eose" } };
    };
    const store = createItemStore({ relays: ["wss://one.example"], query, viewer: () => null, keep: null });
    const changed: string[] = [];
    store.onChange((c) => changed.push(c));
    const hat = HATS[0]!;
    const first = store.describe(hat);
    await vi.advanceTimersByTimeAsync(ITEM_ASK_WAIT_MS);
    expect(await first).toBeNull();
    await vi.advanceTimersByTimeAsync(ITEM_ASK_AGAIN.ms * 4);
    const before = asked;
    // Drawn again and again: nothing asked, the kept answer given.
    for (let i = 0; i < 20; i++) expect(await store.describe(hat)).toBeNull();
    expect(asked).toBe(before);
    // Their press: asked once, now; it came meanwhile, and whoever shows it is told.
    have = true;
    store.lookAgain([hat]);
    await vi.advanceTimersByTimeAsync(ITEM_ASK_WAIT_MS + 10);
    expect(asked).toBe(before + 1);
    expect(store.known(hat)?.title).toBe("Hat hat-0");
    expect(changed).toEqual([hat]);
  });

  it("where its relay refuses the connection, opens a bounded number of sockets: twelve hats, 100 draws over a minute", async () => {
    // A relay that refuses every connection at once (nos.lol refusing, on the owner's evening), counted socket by socket.
    let opened = 0;
    class Refused {
      onopen: ((e: unknown) => void) | null = null;
      onmessage: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onclose: ((e: unknown) => void) | null = null;
      readyState = 0;
      constructor(public url: string) {
        opened++;
        setTimeout(() => {
          this.readyState = 3;
          this.onerror?.({ type: "error" });
          this.onclose?.({ type: "close", code: 1006 });
        }, 5);
      }
      send() {}
      close() {}
      addEventListener(type: string, fn: (e: unknown) => void) {
        (this as unknown as Record<string, unknown>)[`on${type}`] = fn;
      }
      removeEventListener() {}
    }
    vi.stubGlobal("WebSocket", Refused);
    const store = createItemStore({ relays: ["wss://refuses.example"], viewer: () => null, keep: null });
    // One hat asked once: how many sockets one asking opens, fallbacks included.
    const one = HATS[0]!;
    void store.describe(one);
    await vi.advanceTimersByTimeAsync(6000);
    const perAsk = opened;
    expect(perAsk).toBeGreaterThan(0);
    await drawEvery((hat) => store.describe(hat), 100);
    // At most 1 + ITEM_ASK_AGAIN.times asks of each hat in the minute, each opening what one asking opens.
    expect(opened).toBeLessThanOrEqual(HATS.length * (1 + ITEM_ASK_AGAIN.times) * perAsk);
  });
});
