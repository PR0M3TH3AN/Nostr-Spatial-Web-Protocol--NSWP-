import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { account, signer, slotOf } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud } from "../src/cloud.js";
import { id, indexSlot, slot, thumbnail, type Document, type Entry } from "../src/library.js";
import { keptSlot, keptName, thisDevice, SETTLED } from "../src/older.js";
import { Late, Newer, Stuck, Unsent } from "../src/sending.js";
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

test("a save can be reopened at the moment the list confirms it", async () => {
  const c = page(async name => {
    if (name === indexSlot) for (const [d, e] of account.db) if (slotOf(e).endsWith("-1")) account.db.delete(d);
  });
  c.most.chars = 300;
  const doc = await drawing(2);
  const rows = await c.save(doc, []).catch(e => { if (!(e instanceof Late)) throw e; });
  expect(account.signed.some(s => s.endsWith("-1"))).toBe(true);
  if (rows) await expect(page().exact(rows[0]!.event!)).resolves.toEqual(doc);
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

test("a smaller save is readable when cleanup is interrupted", async () => {
  const { current, device, oldest } = await history();
  const cleaner = page();
  cleaner.device = device;
  await cleaner.makeRoom(new Set([oldest]));
  now += SETTLED + 1;
  const doc = await drawing(10, current);
  const next = page(async (name, data) => {
    if (name.startsWith("fg-v-") && data === "-") next.stop();
  });
  next.device = device;
  await next.save(doc, await next.index());
  expect(next.inPlace).toBe(true);
  await next.tidy();
  expect(account.asks.filter(name => name.endsWith("-1")).length).toBeGreaterThan(6);
  for (const row of await page().index()) expect((await page().exact(row.event!)).info.seed).toBe(row.seed);
}, 15_000);

test("a save above the part limit writes no account data", async () => {
  const c = page();
  c.most = { parts: 1, chars: 100 };
  await expect(c.save(await drawing(2), [])).rejects.toBeInstanceOf(Stuck);
  expect(account.db.size).toBe(0);
});

test("a page can resume at each piece, head and library signature", async () => {
  const doc = await drawing(2);
  const trial = page();
  trial.most.chars = 200;
  await trial.save(doc, []);
  const count = account.signed.length;
  expect(count).toBeGreaterThan(3);
  for (let stop = 1; stop <= count; stop++) {
    account.reset();
    const store = memory().store;
    let at = 0;
    const interrupted = page(async () => { if (++at === stop) interrupted.stop(); });
    interrupted.most.chars = 200;
    interrupted.unsent = new Unsent(store, "sending");
    await expect(interrupted.save(doc, [])).rejects.toBeInstanceOf(Late);
    const next = page();
    next.most.chars = 200;
    next.unsent = new Unsent(store, "sending");
    expect(next.unsent.of(doc.info.world)?.info.root).toBe(doc.info.root);
    const [row] = await next.save(doc, []);
    expect(await page().exact(row!.event!)).toEqual(doc);
  }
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

