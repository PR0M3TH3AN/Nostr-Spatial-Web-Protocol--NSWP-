import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { thumbnail, type Entry } from "../src/library.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { largeStore } from "./device-large.js";
import { memory } from "./device-memory.js";

// Two tabs of one browser whose small store is full: what they still have to send stands in the large store. Each tab is a
// module of its own over the same two stores.
type Tab = { near: typeof import("../src/device.js").near; moveOld: typeof import("../src/device.js").moveOld; want(n: number): void };
const KEY = "forge:user:" + "a".repeat(64) + ":sending";
let small: ReturnType<typeof memory>, large: ReturnType<typeof largeStore>, full: boolean, talk: typeof BroadcastChannel;
beforeEach(() => {
  talk = globalThis.BroadcastChannel;
  small = memory(); large = largeStore(undefined, true); full = true;
  const set = small.store.setItem;
  small.store.setItem = (k, v) => { if (full) throw new DOMException("full", "QuotaExceededError"); set(k, v); };
  vi.stubGlobal("localStorage", small.store); vi.stubGlobal("indexedDB", large.indexedDB); vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  // Tabs that hear nothing of each other, unless a test says so: a message can be late.
  vi.stubGlobal("BroadcastChannel", undefined);
});
afterEach(() => vi.unstubAllGlobals());
async function tab(): Promise<Tab> {
  vi.resetModules();
  const { near, moveOld } = await import("../src/device.js"), { Unsent } = await import("../src/sending.js");
  await near.ready;
  const recipe = newRecipe(7, 64), list = new Unsent(near, KEY);
  return { near, moveOld, want: (n) => {
    const info = { world: String(n).repeat(24), root: String(n).repeat(64), name: "Build " + n, seed: 7, parent: null, date: 1000 + n, thumb: thumbnail([], recipe), count: 1 } as unknown as Entry;
    expect(list.want({ info, over: [] })).toBe(true);
  } };
}
const waiting = async () => {
  const { near } = await tab();
  return (JSON.parse(near.getItem(KEY) ?? "[]") as { info: { name: string } }[]).map((r) => r.info.name).sort();
};

it("an idle tab moves what stands there now, not what it read when it opened", async () => {
  const one = await tab();
  one.want(1); await one.near.done;
  const idle = await tab();
  one.want(2); await one.near.done;
  // An old drawing leaves the small store, and there is room again.
  small.raw.set("forge:" + "b".repeat(64), "x".repeat(800_000)); full = false;
  expect(await idle.moveOld(() => true, async () => {})).toBe(true);
  await idle.near.done;
  expect(small.raw.has(KEY)).toBe(true);
  expect(await waiting()).toEqual(["Build 1", "Build 2"]);
  expect(JSON.parse(idle.near.getItem(KEY)!)).toHaveLength(2);
});
it("an older list that is moved just then never counts as later than the one after it", async () => {
  const one = await tab();
  one.want(1); await one.near.done;
  const idle = await tab(), moving = idle.near.settle();
  // Refused in the very moment in which the other tab finds room for the one before.
  one.want(2); full = false;
  await moving; await one.near.done;
  expect(JSON.parse(one.near.getItem(KEY)!)).toHaveLength(2);
  expect(await waiting()).toEqual(["Build 1", "Build 2"]);
});
it("a tab that lets go of its own list leaves the one another tab wrote", async () => {
  const one = await tab();
  one.want(1); await one.near.done;
  const other = await tab();
  one.want(2); await one.near.done;
  // It gives up the first one it knows of, as after a send: the later list still stands.
  other.near.removeItem(KEY); await other.near.done;
  expect(await waiting()).toEqual(["Build 1", "Build 2"]);
});
it("a tab adds to the list as another tab left it", async () => {
  vi.stubGlobal("BroadcastChannel", talk);
  const one = await tab();
  one.want(1); await one.near.done;
  const other = await tab();
  one.want(2); await one.near.done;
  await vi.waitFor(() => expect(JSON.parse(other.near.getItem(KEY)!)).toHaveLength(2));
  other.want(3); await other.near.done;
  await vi.waitFor(() => expect(JSON.parse(one.near.getItem(KEY)!)).toHaveLength(3));
  expect(await waiting()).toEqual(["Build 1", "Build 2", "Build 3"]);
});
it("what no store takes stays on its page, whatever another tab says", async () => {
  vi.stubGlobal("BroadcastChannel", talk);
  const one = await tab(), other = await tab();
  large.refuse = () => true;
  one.want(1); await one.near.done;
  expect(one.near.lost).toBe(true);
  large.refuse = () => false;
  other.near.setItem(KEY + "-other", "x"); await other.near.done;
  other.near.setItem(KEY, "[]"); await other.near.done;
  await new Promise((r) => setTimeout(r, 30));
  expect(JSON.parse(one.near.getItem(KEY)!)).toHaveLength(1);
});
/** The large store refuses one, and an old drawing leaves the small store later. */
const refusedThenRoom = async (t: Tab, n: number) => {
  large.refuse = () => true;
  t.want(n); await t.near.done;
  expect(t.near.lost).toBe(true);
  large.refuse = () => false;
  small.raw.set("forge:" + "b".repeat(64), "x".repeat(800_000));
};
it("the only copy on a page moves into the small store when there is room", async () => {
  const one = await tab();
  await refusedThenRoom(one, 1); full = false;
  await one.moveOld(() => true, async () => {}); await one.near.done;
  expect(one.near.lost).toBe(false);
  expect(await waiting()).toEqual(["Build 1"]);
});
it("the only copy stays on its page, and says so, as long as there is no room", async () => {
  const one = await tab();
  one.want(1); await one.near.done;
  await refusedThenRoom(one, 2);
  await one.moveOld(() => true, async () => {}); await one.near.done;
  expect(one.near.lost).toBe(true);
  expect(JSON.parse(one.near.getItem(KEY)!)).toHaveLength(2);
  // Room at last: the newer one goes, never the one before it.
  small.raw.set("forge:" + "c".repeat(64), "x".repeat(800_000)); full = false;
  await one.moveOld(() => true, async () => {}); await one.near.done;
  expect(await waiting()).toEqual(["Build 1", "Build 2"]);
});
it("the only copy on a page never takes away what another tab has written since", async () => {
  const one = await tab();
  await refusedThenRoom(one, 1);
  const other = await tab();
  other.want(2); await other.near.done;
  full = false;
  await one.moveOld(() => true, async () => {}); await one.near.done;
  expect(one.near.lost).toBe(true);
  expect(JSON.parse(one.near.getItem(KEY)!)).toHaveLength(1);
  expect(await waiting()).toEqual(["Build 2"]);
});
/** Another tab finds room in the small store for a list that this page's only copy knows nothing of. */
const bothWrite = async () => {
  const one = await tab(), other = await tab();
  await refusedThenRoom(one, 1);
  full = false;
  other.want(2); await other.near.done;
  expect(small.raw.has(KEY)).toBe(true);
  return one;
};
const names = (raw: string | null) => (JSON.parse(raw ?? "[]") as { info: { name: string } }[]).map((r) => r.info.name).sort();
it("the only copy on a page stays there when another tab writes into the small store, and it says so", async () => {
  const one = await bothWrite();
  expect(names(one.near.getItem(KEY))).toEqual(["Build 1"]);
  expect(one.near.lost).toBe(true);
  // Nor does it go when there is room for the old drawings again.
  await one.moveOld(() => true, async () => {}); await one.near.settle(); await one.near.done;
  expect(names(one.near.getItem(KEY))).toEqual(["Build 1"]);
  expect(one.near.lost).toBe(true);
  expect(await waiting()).toEqual(["Build 2"]);
});
it("what is added to the only copy stays with it, and never goes over the other tab's list", async () => {
  const one = await bothWrite();
  one.want(3); await one.near.done;
  expect(names(one.near.getItem(KEY))).toEqual(["Build 1", "Build 3"]);
  expect(one.near.lost).toBe(true);
  expect(await waiting()).toEqual(["Build 2"]);
});
it("the only copy is done with: the other tab's list still stands, and this page goes on from there", async () => {
  const one = await bothWrite();
  one.near.removeItem(KEY); await one.near.done;
  expect(await waiting()).toEqual(["Build 2"]);
  expect(names(one.near.getItem(KEY))).toEqual(["Build 2"]);
  expect(one.near.lost).toBe(false);
});
