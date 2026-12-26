// One world, drawn on here and saved on another device: both versions are kept, and each choice can be taken back.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { id, living, thumbnail } = await import("../src/library.js");
const prefix = "forge:user:" + pubkey + ":", empty = newRecipe(1);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
let date = 0;
const world = async (n: number, of = id(), parent: string | null = null) => { const recipe = strokes(n); return { recipe, info: { world: of, root: await stateRoot(recipe), name: "Harbor", seed: 5, parent, date: (date += 60_000), thumb: thumbnail([]), count: n } }; };
const other = async () => { const { Cloud } = await import("../src/cloud.js"), c = new Cloud(signer as any); c.waits = [0, 1, 1, 1]; return c; };
const save = async (w: Awaited<ReturnType<typeof world>>) => { const c = await other(); return c.save(w as any, await c.index()); };
const list = async () => { const c = await other(), rows = await c.index(); return { rows: living(rows, c.marks), kept: c.older?.kept ?? [] }; };
const counts = async (of: string) => (await list()).rows.filter((r) => r.world === of).map((r) => r.count);
type Page = Awaited<ReturnType<typeof open>>;
const said = (page: Page) => page.f.keeping.said();
const two = "Harbor was changed on two devices. Both are kept.", going = "Going on with this one. The other is in My Worlds, Harbor, Version history.";
const idle = (page: Page) => page.until(() => !/…$/.test(page.line()));

beforeEach(async () => { await open(empty, true); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); date = Date.now() - 900_000; vi.spyOn(console, "warn").mockImplementation(() => {}); });

/** Harbor with one stroke is open here, and has two by now. Another device has saved three meanwhile. */
async function both() {
  const first = await world(1), mine = await stateRoot(strokes(2));
  await save(first);
  const page = await open(empty);
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  expect(await page.until(() => page.f.strokes === 1)).toBe(true);
  await page.draw(strokes(2));
  const theirs = await world(3, first.info.world, first.info.root);
  await save(theirs);
  await page.press("fg-refresh");
  expect(await page.until(() => said(page)?.line === "Changed on two devices"), JSON.stringify([said(page), page.line()])).toBe(true);
  return { page, of: first.info.world, mine, theirs: theirs.info.root };
}
/** By a hand: the presses don't count in the first moment after they have changed. */
const choose = async (page: Page, p: string) => { await page.until(() => false, 520); expect(page.f.keeping.press(p)).not.toBe(false); };
async function sees(page: Page, n: number) {
  await choose(page, "see-other");
  // Until the other one is there, and for a moment after, no press chooses.
  expect(page.f.keeping.press("go-on-this")).toBe(false);
  expect(await page.until(() => page.f.strokes === n), JSON.stringify([page.said, page.warned])).toBe(true);
  await idle(page);
}

test("both stand side by side, it is said once, and a press goes there and back without a loss", async () => {
  const { page, of, mine, theirs } = await both();
  expect(said(page)).toMatchObject({ name: "Harbor", more: two, warn: false, presses: ["see-other", "go-on-this", "keep-both"] });
  expect(said(page).two.map((s: any) => s.label)).toEqual(["On screen now", "The other one"]);
  expect(said(page).two[0].small).toMatch(/^saved on this device, /);
  expect(said(page).two[1].small).toMatch(/^saved on another device, /);
  expect(await page.until(() => page.said.includes("Harbor was also changed on another device. Both are kept."))).toBe(true);
  await sees(page, 3);
  expect(page.root()).toBe(theirs);
  // Looked at: from now on the choice is the first press, and the places are the other way round.
  expect(said(page)).toMatchObject({ line: "Changed on two devices", presses: ["go-on-this", "see-other", "keep-both"] });
  expect(said(page).two[0].small).toMatch(/^saved on another device, /);
  expect(said(page).two[1].small).toMatch(/^saved on this device, /);
  await sees(page, 2);
  expect(page.root()).toBe(mine);
  expect(said(page).two[0].small).toMatch(/^saved on this device, /);
  await page.press("fg-refresh");
  await idle(page);
  expect(page.said.filter((s) => /also changed/.test(s))).toHaveLength(1);
  // Nothing was chosen, and nothing went anywhere.
  expect(await counts(of)).toEqual([3, 1]);
}, 60_000);

test("Go on with this one: the account goes on from it, the other is kept under its day and stands first, and Undo asks again", async () => {
  const { page, of, mine, theirs } = await both();
  await choose(page, "go-on-this");
  expect(await page.until(() => page.said.includes(going))).toBe(true);
  expect(said(page)).toMatchObject({ line: "Going on with this one", more: going, presses: ["undo-choice"] });
  await page.until(() => false, 1500);
  let now = await list();
  expect(now.rows.filter((r) => r.world === of).map((r) => r.count)).toEqual([2, 3, 1]);
  // For every other device it comes from the one it goes over: only newer.
  expect(now.rows[0]).toMatchObject({ root: mine, parent: theirs });
  expect(now.kept.map((k) => k.name)).toEqual([expect.stringMatching(/^Harbor from \d+ \w+, /)]);
  await choose(page, "undo-choice");
  expect(said(page)).toMatchObject({ line: "Changed on two devices", presses: ["go-on-this", "see-other", "keep-both"] });
  await choose(page, "go-on-this");
  await page.until(() => false, 1500);
  // From the versions, the other way round.
  await page.press("fg-tile-0");
  await page.press("fg-history");
  expect(page.label("fg-tile-0")).toMatch(/^The other one · another device, \d+ \w+, /);
  // Which of them is open, once.
  expect([0, 1, 2].map((i) => / · on screen now$/.test(page.label("fg-tile-" + i)))).toEqual([false, true, false]);
  await page.press("fg-tile-0");
  expect(page.all()).toEqual(expect.arrayContaining(["Go on with this one instead", "Make it a world of its own", "Don't keep it any longer"]));
  expect(page.all()).not.toContain("Restore as a copy");
  await page.press("fg-two-instead");
  expect(await page.until(() => page.f.strokes === 3)).toBe(true);
  await page.until(() => false, 1500);
  now = await list();
  expect(now.rows.filter((r) => r.world === of)[0]).toMatchObject({ root: theirs });
  expect(now.rows.filter((r) => r.world === of).map((r) => r.count).sort()).toEqual(expect.arrayContaining([1, 2, 3]));
}, 90_000);

test("the other one chosen after a look: nothing is sent, and this device's stays among the versions", async () => {
  const { page, of } = await both();
  await sees(page, 3);
  await choose(page, "go-on-this");
  // The account never had this device's: it says so, there and at its picture.
  const here = "Going on with this one. Yours from this device is in My Worlds, Harbor, Version history, on this device only.";
  expect(await page.until(() => page.said.includes(here)), JSON.stringify(page.said)).toBe(true);
  expect(said(page).more).toBe(here);
  expect(page.said).not.toContain(going);
  await page.until(() => false, 1000);
  expect(await counts(of)).toEqual([3, 1]);
  await page.press("fg-tile-0");
  await page.press("fg-history");
  expect(page.label("fg-tile-0")).toMatch(/^The other one · on this device only, \d+ \w+, /);
  await page.press("fg-tile-0");
  // Save is pressed, in both places, while it is on screen and hasn't its name yet: nothing is saved under another one.
  const snapshot = page.f.snapshot.bind(page.f), before = (await list()).rows.map((r) => r.root), waits = "Please wait for My Worlds.";
  let early: string | undefined;
  page.f.snapshot = () => {
    if (early === undefined) {
      early = said(page).name;
      void page.press("fg-save");
      page.f.keeping.press("save");
    }
    return snapshot();
  };
  await page.press("fg-two-own");
  expect(await page.until(() => /^Harbor from /.test(said(page).name))).toBe(true);
  expect([page.f.strokes, early]).toEqual([2, expect.not.stringContaining("Harbor")]);
  expect(page.said).toContain(waits);
  await page.until(() => false, 1500);
  expect(said(page).name).toMatch(/^Harbor from /);
  const { rows } = await list();
  expect(rows.filter((r) => !before.includes(r.root) && !/^Harbor from /.test(r.name)).map((r) => r.name)).toEqual([]);
  expect(page.all().filter((l) => l.includes(early!))).toEqual([]);
}, 60_000);

for (const looked of [false, true]) test("Keep both as two worlds" + (looked ? ", with the other one on screen" : ""), async () => {
  const { page, of } = await both();
  if (looked) await sees(page, 3);
  await choose(page, "keep-both");
  expect(await page.until(() => page.said.some((s) => /^Kept as two worlds: Harbor and Harbor from \d+ \w+, .+\.$/.test(s))), JSON.stringify([page.said, page.warned])).toBe(true);
  await page.until(() => false, 2000);
  expect(page.f.strokes).toBe(looked ? 3 : 2);
  const { rows } = await list(), own = rows.filter((r) => r.world !== of);
  expect(own.map((r) => [r.name.slice(0, 12), r.count])).toEqual([["Harbor from ", 2]]);
  expect(rows.filter((r) => r.world === of).map((r) => r.count)).toEqual([3, 1]);
  expect(said(page).line).not.toBe("Changed on two devices");
}, 60_000);

test("chosen, and the other device saves once more: it is two again", async () => {
  const { page, of, theirs } = await both();
  await choose(page, "go-on-this");
  await page.until(() => false, 1500);
  // It hadn't heard of the choice, and its save was on its way.
  const late = await world(4, of, theirs), c = await other();
  late.info.date = Date.now() + 5000;
  await c.save(late as any, await c.index(), [(await list()).rows[0]!.root]);
  await page.press("fg-refresh");
  expect(await page.until(() => said(page)?.line === "Changed on two devices"), JSON.stringify(said(page))).toBe(true);
  expect(said(page).presses[0]).toBe("see-other");
}, 60_000);

test("a save the account refuses for it says that this device's is safe, and the next visit knows of both", async () => {
  const { page, of } = await both();
  await page.press("fg-save");
  expect(await page.until(() => page.warned.includes("Harbor also has changes from another device. Yours are safe here.")), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await counts(of)).toEqual([3, 1]);
  const next = await open(empty);
  expect(await next.until(() => / · changed on two devices$/.test(next.label("fg-tile-0"))), next.label("fg-tile-0")).toBe(true);
}, 60_000);
