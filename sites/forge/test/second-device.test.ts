// The world the empty map offers to go on with: this device's own last one, or the account's newest from another device. My
// Worlds itself without a browser (worlds-page.ts).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { thumbnail } = await import("../src/library.js");
const flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
type Page = Awaited<ReturnType<typeof open>>;
const HOUR = 3600_000, start = Date.now() - 48 * HOUR;
const line = (page: Page) => page.f.keeping.said()?.line, offered = (page: Page) => (page.f.startOffer.visible() ? page.f.startOffer.name() : "");
const arrive = (guest = false) => open(empty, guest, true);

/** Another device saves this version, `at` hours after the start. The next of the same name goes on from it. */
async function elsewhere(name: string, n: number, at: number) {
  const { Cloud } = await import("../src/cloud.js"), was = signer.state;
  signer.state = "unlocked";
  const cloud = new Cloud(signer as any), rows = await cloud.index(), recipe = strokes(n), before = rows.find((r) => r.name === name), world = before?.world ?? String(n).repeat(24);
  await cloud.save({ recipe, info: { world, root: await stateRoot(recipe), name, seed: 5, parent: before?.root ?? null, date: start + at * HOUR, thumb: thumbnail([]), count: n } } as any, rows);
  signer.state = was;
}
/** What this browser keeps from an earlier visit: this world, saved to the account or only here. */
async function own(name: string, n: number, at: number, sent = true) {
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js"), { Cloud } = await import("../src/cloud.js");
  signer.state = "unlocked";
  const lib = new Library(device, signer.pubkey), recipe = strokes(n), root = await stateRoot(recipe), row = (await new Cloud(signer as any).index()).find((r) => r.root === root);
  if (sent) await lib.put(row!, recipe, true);
  else await lib.put({ world: (row ?? (await new Cloud(signer as any).index()).find((r) => r.name === name))?.world ?? String(n).repeat(24), root, name, seed: 5, parent: null, date: start + at * HOUR, thumb: thumbnail([]), count: n }, recipe, true);
}

afterEach(async () => { signer.state = "locked"; vi.restoreAllMocks(); await new Promise((r) => setTimeout(r, 100)); });
beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a device that has nothing offers the account's newest world, and fetches it only at the press", async () => {
  await elsewhere("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  const page = await arrive(), exact = vi.spyOn((await import("../src/cloud.js")).Cloud.prototype, "exact");
  expect(await page.until(() => offered(page))).toBe(true);
  expect([offered(page), page.f.startOffer.opening()]).toEqual(["Harbor", false]);
  expect(page.f.startOffer.picture()).toBeTruthy();
  await page.until(() => !/…$/.test(page.line()));
  expect(exact).not.toHaveBeenCalled();
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  page.f.startOffer.resume();
  expect([page.f.startOffer.opening(), offered(page)]).toEqual([true, "Harbor"]);
  answer();
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
  expect(page.f.startOffer.visible()).toBe(false);
}, 30_000);

test("somebody who signs in on the open page is offered it too, unless they have begun something", async () => {
  await elsewhere("Island", 1, 1);
  let page = await arrive(true);
  expect(offered(page)).toBe("");
  page.signIn();
  expect(await page.until(() => offered(page) === "Island")).toBe(true);
  page = await arrive(true);
  await page.draw(strokes(3));
  page.signIn();
  await page.until(() => /account revisions/.test(page.line()));
  await new Promise((r) => setTimeout(r, 300));
  expect(offered(page)).toBe("");
}, 30_000);

test("of this device's last world and another device's later one, the later is offered", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  let page = await arrive();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Harbor");
  // The other way round: what was built here last.
  small.raw.clear(), large.raw.clear();
  await elsewhere("Orchard", 4, 3);
  await own("Orchard", 4, 3);
  page = await arrive();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Orchard");
}, 30_000);

test("while the account doesn't answer, this device's own stands there, and it stays once it was shown", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  const page = await arrive(), seen = new Set<string>();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Island");
  answer();
  await page.until(() => (seen.add(offered(page)), /account revisions/.test(page.line())));
  await page.until(() => (seen.add(offered(page)), false), 600);
  expect([...seen]).toEqual(["Island"]);
}, 30_000);

test("a press while the account is still being asked opens it as soon as that is done", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  const page = await arrive();
  await page.until(() => offered(page));
  page.f.startOffer.resume();
  expect(page.f.startOffer.opening()).toBe(true);
  answer();
  expect(await page.until(() => page.f.strokes === 1)).toBe(true);
}, 30_000);

test("the same world later in the account: that version opens, and this device's stays in its history", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Island", 3, 2);
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  const page = await arrive();
  await page.until(() => offered(page));
  answer();
  await page.until(() => /account revisions/.test(page.line()));
  page.f.startOffer.resume();
  expect(await page.until(() => page.f.strokes === 3), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(line(page)).toBe("In your account");
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js");
  expect(await page.until(() => new Library(device, signer.pubkey).list().map((r) => r.count).sort().join() === "1,3")).toBe(true);
}, 30_000);

test("what this device has of that world and never sent opens first, and says that there is a newer one", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 2, 1.5, false);
  await elsewhere("Island", 3, 2);
  const page = await arrive();
  expect(await page.until(() => offered(page) === "Island")).toBe(true);
  await page.until(() => /account revisions/.test(page.line()));
  page.f.startOffer.resume();
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await page.until(() => line(page) === "Newer on another device")).toBe(true);
}, 30_000);

test("one that needs a newer Forge says so once it was fetched, and one that doesn't come stays offered", async () => {
  await elsewhere("Island", 1, 1);
  const page = await arrive(), { Cloud } = await import("../src/cloud.js");
  await page.until(() => offered(page));
  const exact = vi.spyOn(Cloud.prototype, "exact").mockRejectedValue(Error("Missing account revision."));
  await page.until(() => !/…$/.test(page.line()));
  page.f.startOffer.resume();
  expect(await page.until(() => !page.f.startOffer.opening())).toBe(true);
  expect(page.warned.at(-1)).toBe("Island couldn't be fetched from your account just now. Try again in a while.");
  expect([offered(page), page.f.startOffer.newer()]).toEqual(["Island", ""]);
  exact.mockRejectedValue(Error("This world needs a newer Forge: world format 99."));
  page.f.startOffer.resume();
  expect(await page.until(() => page.f.startOffer.newer())).toBe(true);
  expect(page.f.startOffer.newer()).toBe("Island was made with a newer Forge. Reload this page to open it.");
}, 30_000);
