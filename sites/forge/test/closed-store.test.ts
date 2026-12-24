// The browser's large store refuses to open, or its connection is lost in the middle of a visit, while the small one works.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";

const small = memory(), large = largeStore(), how = { it: "open" as "open" | "refused" | "lost", opened: 0 };
const lost = () => { throw new DOMException("connection lost", "InvalidStateError"); };
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => {
  how.opened++;
  if (how.it === "open") {
    // Each connection is lost for itself: a new one works again.
    const req = large.indexedDB.open(), mine = how.opened, transaction = req.result.transaction;
    req.result.transaction = (...a: unknown[]) => (how.it === "open" && mine > gone ? transaction(...a) : lost());
    return req;
  }
  const req: Record<string, any> = { error: new DOMException("refused", "InvalidStateError"), result: { transaction: lost, createObjectStore() {} } };
  setTimeout(() => (how.it === "refused" ? req.onerror?.() : req.onsuccess?.()), 0);
  return req;
} });
let gone = 0;
const { device } = await import("../src/device.js"), { Library, id, thumbnail } = await import("../src/library.js"), { newRecipe, stateRoot } = await import("../src/voxel/recipe.js");
const { retrieve, withOurs, withTheirs, Lasting } = await import("../src/stream-open.js"), { stampOf } = await import("../src/lasting-table.js");
const own = "b".repeat(64), event = "a".repeat(64);
const world = async (seed: number) => { const recipe = newRecipe(seed); return { recipe, info: { world: id(), root: await stateRoot(recipe), name: "Little", seed, parent: null, date: 1, thumb: thumbnail([]), count: 0 } }; };
const offline = async () => { throw Error("Account relays unavailable."); };

beforeEach(() => { small.raw.clear(); large.raw.clear(); how.it = "open"; gone = how.opened; });

for (const it of ["refused", "lost"] as const) test("a world in the small store opens while the large one is " + it + ", and is never said to be gone", async () => {
  for (const who of [null, own]) {
    how.it = it;
    const { recipe, info } = await world(5), lib = new Library(device, who), text = JSON.stringify(recipe);
    small.raw.set(lib.prefix + info.root, text);
    small.raw.set(lib.prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [info] }));
    expect((await lib.get(info))!.recipe).toEqual(recipe);
    // Its own place wasn't read, so it isn't taken for a world without a table.
    expect((await lib.get(info))!.lacks).toContain("can't read all");
    for (const row of [info, { ...info, event }]) {
      const got = await withOurs(who, info.world, await retrieve(lib, row, offline));
      expect(got.recipe).toEqual(recipe);
      expect(got.shut).toBeUndefined();
      expect(got.lacks).toBeTruthy();
    }
    // This very version stands in the small store: nobody is asked before it opens.
    const sent = { ...info, event };
    small.raw.set(lib.prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [sent] }));
    const asked = vi.fn(offline);
    expect((await retrieve(lib, sent, asked)).recipe).toEqual(recipe);
    expect(asked).not.toHaveBeenCalled();
    // Not here as far as can be seen, which is not the same as gone.
    await expect(Promise.resolve(lib.get((await world(6)).info))).rejects.toThrow("can't read its storage");
    expect(await lib.plain({ ...info, event })).toBe(false);
    how.it = "open";
    gone = how.opened;
    expect((await lib.get(info))!.lacks).toBeUndefined();
    expect(await lib.get((await world(6)).info)).toBeNull();
  }
});

test("a world of today, and the large store is lost in the middle of the visit: it isn't shut", async () => {
  const base = { recipe: newRecipe(5) };
  for (const it of ["lost", "refused"] as const) {
    how.it = it;
    expect(await withOurs(own, id(), base)).toEqual(base);
    // The account answers all the same.
    expect(await withTheirs(own, id(), base, base, async () => undefined)).toBeUndefined();
  }
});

test("a world with a table, and what came after it can't be asked for: it opens, says so, and can be saved", async () => {
  const { recipe, info } = await world(5), names = await Lasting.open(recipe, undefined, { name: "Robin", kind: "person" }, false, info.world), base = { recipe, made: names.table(recipe) };
  await stampOf(recipe, base.made);
  how.it = "lost";
  const got = await withOurs(null, info.world, base);
  expect([got.shut, got.tell]).toEqual([undefined, expect.stringContaining("latest changes may be missing")]);
  expect(got.made).toEqual(base.made);
});

test("a connection that was lost is opened again", async () => {
  const { recipe, info } = await world(5), at = "forge:" + info.root;
  large.raw.set(at, JSON.stringify(recipe));
  expect(await device.body(at)).toBe(JSON.stringify(recipe));
  gone = how.opened;
  expect(await device.body(at)).toBe(JSON.stringify(recipe));
  gone = how.opened;
  await device.keep([["forge-edits:x", "1"]]);
  expect(large.raw.get("forge-edits:x")).toBe("1");
});
