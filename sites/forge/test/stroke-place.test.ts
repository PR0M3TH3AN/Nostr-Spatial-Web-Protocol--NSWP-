import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BlossomTiles } from "../src/blossom-tiles.js";
import { largeStore } from "./device-large.js";
import { memory } from "./device-memory.js";

// Two tabs of one browser in one shared world. Each is a module of its own over the same two stores.
const AT = "forge:regions:" + "c".repeat(64) + ":", ids = (raw: unknown) => (JSON.parse(String(raw ?? "[]")) as { id: number }[]).map((s) => s.id);
let small: ReturnType<typeof memory>, large: ReturnType<typeof largeStore>, full: boolean;
beforeEach(() => {
  small = memory(); large = largeStore(undefined, true); full = false;
  const set = small.store.setItem;
  small.store.setItem = (k, v) => { if (full) throw new DOMException("full", "QuotaExceededError"); set(k, v); };
  vi.stubGlobal("localStorage", small.store); vi.stubGlobal("indexedDB", large.indexedDB); vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("BroadcastChannel", undefined);
});
afterEach(() => vi.unstubAllGlobals());
async function tab() {
  vi.resetModules();
  const { keepStrokes } = await import("../src/stroke-place.js"), { device } = await import("../src/device.js");
  const stream = { index: { info: { root: "c".repeat(64), name: "Bellwater" } }, map: "bellwater640", postKept: "", stands: "[]", overlay: [] as { id: number }[], home: undefined as string | undefined, draftKey: (p: string) => p + "regions:" + "c".repeat(64) + ":" };
  return { stream, builds: (id: number) => { stream.overlay = [...stream.overlay, { id }]; return keepStrokes(stream as unknown as BlossomTiles, "forge:"); },
    kept: async (home: string) => { await device.prepare(stream.draftKey(home)); return ids(device.getItem(stream.draftKey(home) + "last")); }, asides: () => device.asides("forge:") };
}
for (const [name, isFull] of [["the small store", false], ["the large store, as the small one is full", true]] as const) it("two tabs draw in turn: both keep all they drew, in " + name, async () => {
  full = isFull;
  const one = await tab(), other = await tab();
  await one.builds(100); await other.builds(200); await one.builds(101); await other.builds(201);
  expect([one.stream.home ?? "forge:", await one.kept("forge:")]).toEqual(["forge:", [100, 101]]);
  expect(await other.kept(other.stream.home!)).toEqual([200, 201]);
  expect(await other.asides()).toEqual([{ home: other.stream.home, root: "c".repeat(64) }]);
});
it("the small store fills up while two tabs draw: what either drew is still there", async () => {
  const one = await tab(), other = await tab();
  await one.builds(100); full = true;
  await other.builds(200); await one.builds(101); await other.builds(201);
  expect([await one.kept(one.stream.home ?? "forge:"), await one.kept(other.stream.home ?? "forge:")]).toEqual([[100, 101], [200, 201]]);
  expect(one.stream.home).not.toBe(other.stream.home);
});
it("both write at the same moment: one of them goes aside", async () => {
  full = true;
  const one = await tab(), other = await tab();
  const said = await Promise.all([one.builds(100), other.builds(200)]);
  expect(said.filter((s) => s.apart !== undefined)).toHaveLength(1);
  expect([await one.kept(one.stream.home ?? "forge:"), await one.kept(other.stream.home ?? "forge:")]).toEqual([[100], [200]]);
});
it("a write that failed halfway is written again in the same place", async () => {
  const one = await tab();
  await one.builds(100);
  // It got into the store, and this tab never heard so.
  one.stream.stands = "[]";
  small.raw.set(AT + "last", JSON.stringify([{ id: 100 }, { id: 101 }]));
  expect((await one.builds(101)).apart).toBeUndefined();
});
