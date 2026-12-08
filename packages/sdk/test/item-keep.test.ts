import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildItem, finalizeEvent, getPublicKey, type Filter, type NostrEvent, type QueryResult } from "@nswp/core";
import { createItemKeep, ITEM_KEEP_LIMITS, noteFor } from "../src/item-keep.js";
import { createItemStore, ITEM_ASK_AGAIN, ITEM_ASK_WAIT_MS } from "../src/item-store.js";
import { forgetItemsSwitch, setShowsItems } from "../src/items.js";

/**
 * What the device keeps of items (docs/backlog/item-pictures-fast.md, PR A): a kept note shows an item at once, the
 * first valid note from a relay is taken the moment it comes, a newer one replaces it, never an older one, and a
 * maker's deletion drops it.
 */
const MAKER = sha256(utf8ToBytes("nswp item keep test maker"));
const OTHER = sha256(utf8ToBytes("nswp item keep test someone else"));
const maker = getPublicKey(MAKER);
const LANTERN = `37303:${maker}:brass-lantern`;
const hash = "a".repeat(64);
const note = (title: string, at: number, key = MAKER) => finalizeEvent(buildItem({ d: "brass-lantern", title, model: { url: "https://items.example/a.glb", sha256: hash }, size: [0.2, 0.4, 0.2], now: at })!, key);
const deletion = (at: number) => finalizeEvent({ kind: 5, created_at: at, tags: [["a", LANTERN]], content: "" }, MAKER);

/** Relays that answer as told: each note handed over as it comes (`onEvent`) after `ms`, and the whole after `endMs`. */
const relays = (o: { notes: NostrEvent[]; ms?: number; endMs?: number; deletions?: NostrEvent[] }) => ({
  asked: 0,
  query(_relays: string[], filter: Filter, _timeout?: number, each?: { onEvent?: (e: NostrEvent) => void }): Promise<QueryResult> {
    this.asked++;
    const events = filter.kinds?.includes(5) ? (o.deletions ?? []) : o.notes;
    setTimeout(() => events.forEach((e) => each?.onEvent?.(e)), o.ms ?? 0);
    return new Promise((ok) => setTimeout(() => ok({ events, relays: { "wss://one.example": "eose" } }), o.endMs ?? o.ms ?? 0));
  },
});
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

afterEach(() => {
  setShowsItems(true);
  forgetItemsSwitch();
});

describe("what the device keeps of items", () => {
  it("keeps a note only if it checks out for the item, and checks it again as it is read", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepNote(LANTERN, note("Brass lantern", 100));
    expect((await keep.note(LANTERN))?.tags.find((t) => t[0] === "title")?.[1]).toBe("Brass lantern");
    // Signed by someone else under the maker's coordinate, or not the item's kind: never kept, never believed.
    expect(noteFor(LANTERN, note("Forged", 200, OTHER))).toBe(false);
    expect(noteFor(LANTERN, { ...note("Tampered", 200), content: "changed" })).toBe(false);
    expect(noteFor(LANTERN, deletion(200))).toBe(false);
    await keep.keepNote(LANTERN, null);
    expect(await keep.note(LANTERN)).toBeNull();
  });
  it("keeps nothing and reads nothing while items are off, and is cleared whole", async () => {
    let on = true;
    const keep = createItemKeep({ memory: true, allowed: () => on });
    await keep.keepNote(LANTERN, note("Brass lantern", 100));
    on = false;
    expect(await keep.note(LANTERN)).toBeNull();
    await keep.keepFile("b".repeat(64), new Uint8Array([1, 2, 3]));
    on = true;
    expect(await keep.file("b".repeat(64))).toBeNull();
    await keep.clear();
    expect(await keep.note(LANTERN)).toBeNull();
  });
  it("lets the least recently used go first past its bounds: stills by number, files by bytes", async () => {
    let t = 0;
    const keep = createItemKeep({ memory: true, now: () => ++t });
    const picture = new Blob([new Uint8Array([1])]);
    for (let i = 0; i <= ITEM_KEEP_LIMITS.stills; i++) await keep.keepStill(`m${i}`, {}, picture);
    expect(await keep.still("m0", {})).toBeNull();
    expect(await keep.still(`m${ITEM_KEEP_LIMITS.stills}`, {})).not.toBeNull();
    // Used just now, so last to go.
    expect(await keep.still("m1", {})).not.toBeNull();
    await keep.keepStill("one-more", {}, picture);
    expect([await keep.still("m1", {}) !== null, await keep.still("m2", {})]).toEqual([true, null]);
    // A still in other tints is another still.
    expect(await keep.still("m1", { cone: "#ff0000" })).toBeNull();
    const big = new Uint8Array(ITEM_KEEP_LIMITS.files * 0.6);
    await keep.keepFile("c".repeat(64), big);
    await keep.keepFile("d".repeat(64), big);
    expect([await keep.file("c".repeat(64)), (await keep.file("d".repeat(64)))?.length]).toEqual([null, big.length]);
  });
});

describe("an item described with a kept note", () => {
  it("is shown at once from the kept note, and a newer note from a relay replaces it and says so", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepNote(LANTERN, note("Brass lantern", 100));
    const net = relays({ notes: [note("Brass lantern, polished", 200)], ms: 200 });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    const changed: string[] = [];
    store.onChange((c) => changed.push(c));
    const started = Date.now();
    const item = await store.describe(LANTERN);
    expect(Date.now() - started).toBeLessThan(100);
    expect(item?.title).toBe("Brass lantern");
    await wait(300);
    expect([store.known(LANTERN)?.title, changed]).toEqual(["Brass lantern, polished", [LANTERN]]);
    expect((await keep.note(LANTERN))?.created_at).toBe(200);
  });
  it("never puts an older note over a newer one", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepNote(LANTERN, note("New", 300));
    const net = relays({ notes: [note("Old", 100)], ms: 20 });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    const changed: string[] = [];
    store.onChange((c) => changed.push(c));
    expect((await store.describe(LANTERN))?.title).toBe("New");
    await wait(80);
    expect([store.known(LANTERN)?.title, changed, (await keep.note(LANTERN))?.created_at]).toEqual(["New", [], 300]);
  });
  it("drops a kept note its maker has deleted", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepNote(LANTERN, note("Brass lantern", 100));
    const net = relays({ notes: [], ms: 20, deletions: [deletion(150)] });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    const changed: string[] = [];
    store.onChange((c) => changed.push(c));
    expect((await store.describe(LANTERN))?.title).toBe("Brass lantern");
    await wait(80);
    expect([store.known(LANTERN), changed, await keep.note(LANTERN)]).toEqual([null, [LANTERN], null]);
  });
});

describe("an item described with nothing kept", () => {
  it("takes the first valid note the moment it comes, without waiting for the slowest relay", async () => {
    const keep = createItemKeep({ memory: true });
    const net = relays({ notes: [note("Brass lantern", 100)], ms: 30, endMs: 2000 });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    const started = Date.now();
    expect((await store.describe(LANTERN))?.title).toBe("Brass lantern");
    expect(Date.now() - started).toBeLessThan(500);
    // And kept for next time.
    expect((await keep.note(LANTERN))?.created_at).toBe(100);
  });
  it("asks the relays at once, never waiting for the device's read", async () => {
    const memory = createItemKeep({ memory: true });
    // A device whose read is slow (a busy page): the relay's note shows the item first.
    const keep = { ...memory, note: async (c: string) => (await wait(300), memory.note(c)) };
    const net = relays({ notes: [note("Brass lantern", 100)], ms: 20, endMs: 40 });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    const started = Date.now();
    expect((await store.describe(LANTERN))?.title).toBe("Brass lantern");
    expect([net.asked, Date.now() - started < 250]).toEqual([1, true]);
  });
  it("takes no note that doesn't check out, from a relay either, and keeps nothing with items off", async () => {
    const keep = createItemKeep({ memory: true, allowed: () => false });
    const net = relays({ notes: [note("Forged", 200, OTHER)], ms: 5, endMs: 10 });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), viewer: () => null, keep });
    expect(await store.describe(LANTERN)).toBeNull();
    const good = relays({ notes: [note("Brass lantern", 100)], ms: 5, endMs: 10 });
    const store2 = createItemStore({ relays: ["wss://one.example"], query: good.query.bind(good), viewer: () => null, keep });
    expect((await store2.describe(LANTERN))?.title).toBe("Brass lantern");
    expect(await createItemKeep({ memory: true }).note(LANTERN)).toBeNull();
  });
});

describe("an item that wasn't found", () => {
  afterEach(() => vi.useRealTimers());
  it("is asked for again on its own a little later, and whoever shows it is told when it comes (the live portal, 0.103.0)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    // The first time, its only relay with the note was too late to be heard; the next time it answers.
    let asked = 0;
    const query = async (_r: string[], filter: Filter, _t?: number, each?: { onEvent?: (e: NostrEvent) => void }): Promise<QueryResult> => {
      if (filter.kinds?.includes(5)) return { events: [], relays: {} };
      asked++;
      const events = asked === 1 ? [] : [note("Tin mug", 100)];
      events.forEach((e) => each?.onEvent?.(e));
      return { events, relays: { "wss://one.example": "eose" } };
    };
    const store = createItemStore({ relays: ["wss://one.example"], query, viewer: () => null, keep: null });
    const changed: string[] = [];
    store.onChange((c) => changed.push(c));
    // Asked once its moment to be asked together with others has passed (`ITEM_ASK_WAIT_MS`).
    const first = store.describe(LANTERN);
    await vi.advanceTimersByTimeAsync(ITEM_ASK_WAIT_MS);
    expect(await first).toBeNull();
    expect(store.known(LANTERN)).toBeNull();
    await vi.advanceTimersByTimeAsync(ITEM_ASK_AGAIN.ms + ITEM_ASK_WAIT_MS + 10);
    expect([asked, store.known(LANTERN)?.title, changed]).toEqual([2, "Tin mug", [LANTERN]]);
  });
  it("is asked again only a few times, where it really isn't there", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let asked = 0;
    const query = async (): Promise<QueryResult> => (asked++, { events: [], relays: { "wss://one.example": "eose" } });
    const store = createItemStore({ relays: ["wss://one.example"], query, viewer: () => null, keep: null });
    const first = store.describe(LANTERN);
    await vi.advanceTimersByTimeAsync(ITEM_ASK_WAIT_MS);
    expect(await first).toBeNull();
    await vi.advanceTimersByTimeAsync(ITEM_ASK_AGAIN.ms * 10);
    expect(asked).toBe(1 + ITEM_ASK_AGAIN.times);
  });
});
