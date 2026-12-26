// Two devices of one account that write at the same moment: nothing either of them was told is saved gets lost.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { account, signer, slotOf } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Changed, Cloud } from "../src/cloud.js";
import { SavedHere } from "../src/saved-here.js";
import { id, indexSlot, living, slot, thumbnail, type Document, type Entry } from "../src/library.js";
import { keptSlot, keptName, thisDevice, SETTLED } from "../src/older.js";
import { Late, Newer } from "../src/sending.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";

const epoch = 1_800_000_000_000;
let now = epoch;
beforeEach(() => {
  now = epoch;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  account.reset();
  forgetRelays();
});
afterEach(() => vi.restoreAllMocks());

async function drawing(seed: number, parent?: Document, date = now): Promise<Document> {
  const recipe = newRecipe(seed);
  return { recipe, info: { seed, count: 0, name: "Island", date, thumb: thumbnail([]),
    root: await stateRoot(recipe), parent: parent?.info.root ?? null, world: parent?.info.world ?? id() } };
}

type Before = (name: string, data: string) => Promise<void>;
function page(before?: Before) {
  const cloud = new Cloud({ ...signer, state: "unlocked", async save(name, data) {
    await before?.(name, data);
    return signer.save(name, data);
  } });
  cloud.waits = [0];
  cloud.lateYes = 0;
  return cloud;
}

async function pair() {
  const a = await drawing(2), b = await drawing(3, a, now + 1);
  const rows = await page().save(b, await page().save(a, []));
  return { a, b, rows, world: a.info.world };
}

const seeds = (rows: Entry[]) => rows.map(r => r.seed);

test("both devices can find their confirmed revisions after overlapping saves", async () => {
  const { b, rows } = await pair();
  const c = await drawing(4, b, now + 2), d = await drawing(5, b, now + 3);
  let other: Entry[] = [];
  const second = page(async name => {
    if (name === slot(b.info.world)) other = await page().save(c, rows);
  });
  const result = await second.save(d, rows).catch(e => {
    if (!(e instanceof Newer || e instanceof Late)) throw e;
  });
  expect(seeds(other)).toContain(4);
  const after = await page().index();
  expect(seeds(after)).toContain(4);
  if (result) expect(seeds(after)).toContain(5);
});

test("a library update preserves another world's intervening save", async () => {
  const first = await drawing(2), second = await drawing(3);
  let acknowledged = false;
  const pending = page(async name => {
    if (name === indexSlot) acknowledged = (await page().save(first, [])).some(r => r.seed === 2);
  });
  await pending.save(second, []).catch(e => { if (!(e instanceof Late)) throw e; });
  expect(acknowledged).toBe(true);
  expect(seeds(await page().index())).toContain(2);
});

test("a version saved after a deletion starts remains available", async () => {
  const { b, world, rows } = await pair();
  const c = await drawing(4, b, now + 3);
  let saved = false;
  const removing = page(async name => {
    if (name === slot(world)) saved = (await page().save(c, rows))[0]!.seed === c.info.seed;
  });
  await removing.remove(world, rows).catch(e => { if (!(e instanceof Newer || e instanceof Late)) throw e; });
  expect(saved).toBe(true);
  const next = page(), live = await next.index();
  const accessible = live.length ? live : await next.restore(world);
  expect(seeds(accessible)).toContain(4);
});

test("bringing a world back resumes with its history at the library write", async () => {
  const { world, rows } = await pair();
  await page().remove(world, rows);
  const restoring = page(name => {
    if (name === indexSlot) restoring.stop();
    return Promise.resolve();
  });
  await expect(restoring.restore(world)).rejects.toBeInstanceOf(Late);
  expect(seeds(await page().restore(world))).toEqual([3, 2]);
});

test("saving the same drawing after an interrupted deletion refreshes its head", async () => {
  const { b, world, rows } = await pair();
  const removing = page(async name => { if (name === indexSlot) removing.stop(); });
  await expect(removing.remove(world, rows)).rejects.toBeInstanceOf(Late);
  await page().save(b, rows);
  expect(JSON.parse(account.read(slot(world))!).gone).toBeUndefined();
});

test("the latest version can be deleted after a restore with a corrected clock", async () => {
  const { world, rows } = await pair();
  now += 60_000;
  await page().remove(world, rows);
  const restored = await page().restore(world);
  now -= 30_000;
  const removing = page();
  await removing.remove(world, restored);
  expect(removing.marks.find(m => m.world === world)?.name).toBe("Island");
});

test("version names from two devices both stand after confirmation", async () => {
  const { rows } = await pair(), [a, b] = rows.map(r => r.event!);
  const first = page(async name => { if (name === keptSlot) await page().keep(a!, "Harbour"); });
  await first.keep(b!, "Dunes");
  const next = page();
  await next.index();
  expect([keptName(next.older, a), keptName(next.older, b)]).toEqual(["Harbour", "Dunes"]);
});

async function history() {
  let current = await drawing(2), rows: Entry[] = [];
  const device = thisDevice(memory().store, "local:")!;
  for (let i = 0; i < 6; i++) {
    if (i) current = await drawing(i + 2, current, ++now);
    const p = page();
    p.most.chars = 200;
    rows = await p.save(current, rows);
  }
  return { current, rows, device, oldest: rows.at(-1)!.event! };
}

test("a name confirmed during cleanup stays on a reachable version", async () => {
  const { oldest, device } = await history();
  const naming = page(async name => {
    if (name !== keptSlot) return;
    const other = page();
    other.device = device;
    await other.makeRoom(new Set([oldest]));
  });
  await naming.keep(oldest, "Harbour").catch(e => {
    if (!/made room/.test(String(e))) throw e;
  });
  const viewer = page(), list = await viewer.index();
  if (keptName(viewer.older, oldest)) expect(list.some(r => r.event === oldest)).toBe(true);
}, 15_000);

test("a save from a still-open tab retains the named versions of a restored world", async () => {
  const { world, b, rows } = await pair();
  const first = rows[1]!.event!;
  await page().keep(first, "Harbour");
  now += 60_000;
  await page().remove(world, rows);
  const doc = await drawing(4, b, ++now);
  const saved = await page().save(doc, rows).catch(e => {
    if (!(e instanceof Newer || e instanceof Late)) throw e;
  });
  const viewer = page();
  const visible = saved ? await viewer.index() : await viewer.restore(world);
  expect(keptName(viewer.older, first)).toBe("Harbour");
  expect(visible.map(r => r.event)).toContain(first);
});


/* What slipped through all the same: the device that saved it puts it back. */
const HOUR = 3600_000;
const memoryOf = (d: { raw: Map<string, string> }) => memory(d.raw).store;
/** A device: its pages come and go, what it noted stays. `clock`: how far its clock is off. */
function device(clock = 0) {
  const { store, raw } = memory(), key = "forge:user:" + "a".repeat(64) + ":saved-here";
  const visit = (before?: Before) => Object.assign(page(before), { here: new SavedHere(store, key), kept: [] as { event: string; at: number; name: string | null }[] });
  /** On this device's clock. */
  const at = async <T>(work: () => Promise<T>): Promise<T> => { now += clock; try { return await work(); } finally { now -= clock; } };
  return {
    raw, key,
    visit,
    save: (doc: Document) => at(async () => { const c = visit(); return c.save(doc, await c.index()); }),
    /** It opens the Forge: the list is read, then compared. */
    open: () => at(async () => { const c = visit(), rows = await c.mend(await c.index()); return { rows, told: c.crossed, marks: c.marks }; }),
    remove: (world: string, before?: Before) => at(async () => { const c = visit(before); return { rows: await c.remove(world, await c.index()), told: c.crossed }; }),
    at,
  };
}
/** The list as it stood is written over the one that stands now, as by a device that had looked before. */
const shelf = () => account.read(indexSlot)!;

test("a version whose list was written over goes back in when its device opens again, once", async () => {
  const a = device(), b = device(), first = await drawing(2);
  await a.save(first);
  const old = shelf(), second = await drawing(3, first, ++now);
  await a.save(second);
  account.write(indexSlot, old);
  expect(seeds((await b.open()).rows)).toEqual([2]);
  expect(seeds((await a.open()).rows)).toEqual([3, 2]);
  expect(seeds((await b.open()).rows)).toEqual([3, 2]);
  const writes = account.signed.length;
  for (let i = 0; i < 3; i++) await a.open();
  expect(account.signed.length).toBe(writes);
});

test("two devices that each miss something put it back and then rest, ten turns long", async () => {
  const a = device(), b = device(HOUR), start = shelfless(), mine = await drawing(2), theirs = await drawing(3);
  await a.save(mine);
  const onlyMine = shelf();
  account.db.delete([...account.db].find(([, e]) => slotOf(e) === indexSlot)![0]);
  await b.save(theirs);
  expect(start).toBe(true);
  account.write(indexSlot, onlyMine);
  const counts: number[] = [];
  for (let turn = 0; turn < 10; turn++) {
    const before = account.signed.length;
    await (turn % 2 ? a : b).open();
    counts.push(account.signed.length - before);
  }
  expect(seeds(await page().index()).sort()).toEqual([2, 3]);
  expect(counts).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
function shelfless() { return account.db.size === 0; }

for (const off of [0, HOUR, -HOUR]) {
  const words = off ? ", with the other clock an hour " + (off > 0 ? "ahead" : "behind") : "";
  test("a version let go for room stays away" + words, async () => {
    const { rows, oldest, device: dev } = await history(), a = device();
    for (const r of rows) new SavedHere(memoryOf(a), a.key).add({ world: r.world, event: r.event!, at: r.date });
    now += off;
    const cleaner = page();
    cleaner.device = dev;
    await cleaner.makeRoom(new Set([oldest]));
    now -= off;
    const writes = account.signed.length, got = await a.open();
    expect(got.rows.map((r) => r.event)).not.toContain(oldest);
    expect([account.signed.length, got.told]).toEqual([writes, []]);
    expect([...a.raw.values()].join()).not.toContain(oldest);
  }, 20_000);

  test("a world somebody deleted who had seen the version stays deleted" + words, async () => {
    const a = device(), b = device(off), first = await drawing(2);
    await a.save(first);
    await a.save(await drawing(3, first, ++now));
    await b.remove(first.info.world);
    const writes = account.signed.length, got = await a.open();
    expect([got.rows, got.told, account.signed.length]).toEqual([[], [], writes]);
    // Its own save alone says so as well, should the list have lost that.
    account.write(indexSlot, await (await import("../src/library.js")).packIndex([], []));
    expect(seeds((await a.open()).rows)).toEqual([]);
  });

  test("a deletion that crossed a save doesn't hold, and both devices say so" + words, async () => {
    const a = device(), b = device(off), first = await drawing(2), { world } = first.info;
    await a.save(first);
    const second = await drawing(3, first, ++now);
    // Saved right after the deletion had looked for the last time, before its list went out.
    let done = false;
    const got = await b.remove(world, async (name) => { if (name === indexSlot && !done) { done = true; await a.at(async () => { const c = a.visit(); await c.save(second, [], [first.info.root]); }).catch(() => {}); } });
    const late = seeds(got.rows), here = await a.open(), there = await b.open(), all = await page().index();
    expect(seeds(all)).toEqual([3, 2]);
    expect(late.length ? got.told : [...here.told, ...there.told]).toContainEqual(expect.objectContaining({ world }));
    // It is said once, and no device takes it away again.
    expect([(await a.open()).told, (await b.open()).told, seeds(await page().index())]).toEqual([[], [], [3, 2]]);
  });

  test("a deletion whose list hid a save is undone by the device that saved it" + words, async () => {
    const a = device(), b = device(off), first = await drawing(2), { world } = first.info;
    await a.save(first);
    const looked = await b.at(async () => page().index());
    await b.remove(world);
    const head = account.read(slot(world))!, list = shelf();
    // The save had been through before the deletion was written over it: head and list are the deletion's.
    await b.at(async () => page().restore(world));
    await a.save(await drawing(3, first, ++now));
    account.write(slot(world), head);
    account.write(indexSlot, list);
    expect(looked.length).toBe(1);
    const here = await a.open();
    expect([seeds(here.rows), here.told]).toEqual([[3, 2], [{ world, how: "saving" }]]);
    const there = await b.open();
    expect([seeds(there.rows), there.told]).toEqual([[3, 2], [{ world, how: "during" }]]);
  });

  test("a name taken off or changed later isn't put back" + words, async () => {
    const { rows } = await pair(), event = rows[1]!.event!, a = device();
    const naming = a.visit();
    await naming.keep(event, "Harbour");
    const mine = naming.kept.map((k) => ({ ...k }));
    now += off;
    await page().keep(event, null);
    now -= off;
    const again = a.visit(), writes = account.signed.length;
    again.kept = mine;
    await again.mend(await again.index());
    const viewer = page();
    await viewer.index();
    expect([keptName(viewer.older, event), account.signed.length]).toEqual([null, writes]);
  });
}

test("the oldest versions of a long history, which a deletion has no room to name, stay deleted with it", async () => {
  const a = device(), { packIndex } = await import("../src/library.js"), first = await drawing(2), second = await drawing(3, first, now + 1);
  await a.save(first);
  await a.save(second);
  await page().remove(first.info.world, []);
  const head = JSON.parse(account.read(slot(first.info.world))!), rows = (await (await import("../src/library.js")).unpackShelf(head.rows)).rows;
  account.write(slot(first.info.world), JSON.stringify({ ...head, rows: await packIndex(rows.filter((r) => r.seed === 3)) }));
  const got = await a.open();
  expect([got.rows, got.told]).toEqual([[], []]);
});

test("a name another device wrote over is put back", async () => {
  const { rows } = await pair(), [x, y] = rows.map((r) => r.event!), a = device();
  await page().keep(y!, "Dunes");
  const old = account.read(keptSlot)!, naming = a.visit();
  await naming.keep(x!, "Harbour");
  account.write(keptSlot, old);
  const again = a.visit();
  again.kept = naming.kept.map((k) => ({ ...k }));
  await again.mend(await again.index());
  const viewer = page();
  await viewer.index();
  expect([keptName(viewer.older, x), keptName(viewer.older, y)]).toEqual(["Harbour", "Dunes"]);
});

test("what a device notes has addresses and times, and no name", async () => {
  const a = device(), doc = await drawing(2);
  doc.info.name = "Secret garden";
  await a.save(doc);
  const text = [...a.raw.entries()].flat().join(" ");
  expect(text).toContain(doc.info.world);
  expect(text).not.toMatch(/secret|garden/i);
  expect([...a.raw.keys()]).toEqual([a.key]);
  await a.remove(doc.info.world);
  expect(JSON.parse(a.raw.get(a.key)!)).toEqual({ saved: [], gone: [[doc.info.world, expect.any(Number)]] });
});

test("a deletion takes only what the question named", async () => {
  const { b, rows, world } = await pair();
  await page().save(await drawing(4, b, now + 5), rows);
  const writes = account.signed.length;
  const e = await page().remove(world, rows).catch((e) => e);
  expect(e).toBeInstanceOf(Changed);
  expect([seeds(e.rows), account.signed.length, seeds(await page().index())]).toEqual([[4, 3, 2], writes, [4, 3, 2]]);
  // Asked again, with all of them.
  await page().remove(world, e.rows);
  expect(await page().index()).toEqual([]);
});

test("a save over a world deleted elsewhere brings it back whole, but not what was let go", async () => {
  const { rows, current, device: dev, oldest } = await history(), { world } = current.info;
  const cleaner = page();
  cleaner.device = dev;
  await cleaner.makeRoom(new Set([oldest]));
  await page().remove(world, []);
  expect(await page().index()).toEqual([]);
  const c = page(), saved = await c.save(await drawing(20, current, now - HOUR), rows);
  expect(seeds(saved)).toEqual([20, 7, 6, 5, 4, 3]);
  expect(c.revived).toEqual({ world, versions: 5 });
  expect(living(saved, c.marks)).toHaveLength(6);
}, 20_000);

test("a version no list has any more, and whose device never comes back, is found by its pieces; not one let go or deleted", async () => {
  const { rows, oldest, device: dev, current } = await history(), cleaner = page();
  cleaner.device = dev;
  await cleaner.makeRoom(new Set([oldest]));
  const dead = await drawing(30);
  await page().save(dead, []);
  await page().remove(dead.info.world, []);
  // Every one but the newest leaves the list, as when an old one is written over it.
  const c = page(), all = await c.index(), last = all.find((r) => r.seed === current.recipe.seed)!;
  account.write(indexSlot, await (await import("../src/library.js")).packIndex([last], c.marks));
  expect(await page().index()).toHaveLength(1);
  const got = await page().lookForMissing();
  expect(got.broken).toBe(0);
  expect(got.found.map((r) => r.event).sort()).toEqual(all.filter((r) => r !== last).map((r) => r.event).sort());
  expect(got.found.map((r) => r.event)).not.toContain(oldest);
  expect(seeds(await page().index())).toEqual(seeds(all));
  expect(rows.length).toBe(all.length + 1);
  expect((await page().lookForMissing()).found).toEqual([]);
}, 30_000);
