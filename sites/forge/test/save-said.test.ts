// What the box beside the world's name and My Worlds say about a save, a deletion and an account that doesn't answer.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { id, thumbnail } = await import("../src/library.js"), { quick } = await import("../src/standing.js");
const empty = newRecipe(1);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
const world = async (n: number, name = "Harbor") => { const recipe = strokes(n); return { recipe, info: { world: id(), root: await stateRoot(recipe), name, seed: recipe.seed, parent: null, count: n, date: Date.now() - 60_000, thumb: thumbnail([]) } }; };
const save = async (w: Awaited<ReturnType<typeof world>>) => { const { Cloud } = await import("../src/cloud.js"), c = new Cloud(signer as any); c.waits = [0, 1, 1, 1]; return c.save(w as any, await c.index()); };
beforeEach(async () => { await open(empty, true); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });
type Page = Awaited<ReturnType<typeof open>>;
const said = (page: Page) => page.f.keeping.said(), line = (page: Page) => said(page)?.line;
/** Harbor is in the account and open, with the map in front of them. */
async function harbor() {
  await save(await world(1));
  const page = await open(empty);
  page.f.view.active = true;
  await page.openWorld("Harbor");
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
  return page;
}

test("Undo after deleting the world on screen makes it that world again, and no second one", async () => {
  const page = await harbor(), root = page.root();
  await page.press("fg-tile-0");
  await page.press("fg-delete");
  expect(page.label("fg-meta")).toMatch(/^Last changed /);
  expect(page.label("fg-delete-ask")).toBe("Delete Harbor? It leaves My Worlds on all your devices. You can bring it back for 30 days. If it has a public door, that stays open.");
  await page.press("fg-delete-yes");
  expect([line(page), said(page)!.name === "Harbor"]).toEqual(["Only on this device", false]);
  // Undo is the first button of the list, and the only bright one: Save steps back for it.
  const list = page.all(), undo = list.indexOf("Undo · bring Harbor back");
  expect(undo).toBeGreaterThanOrEqual(0);
  expect(undo).toBeLessThan(list.findIndex((l) => l.startsWith("Save to account")));
  expect(page.bright()).toEqual(["Undo · bring Harbor back"]);
  await page.press("fg-undelete");
  expect(page.bright().some((l) => l.startsWith("Undo"))).toBe(false);
  expect([said(page)!.name, line(page), page.root()]).toEqual(["Harbor", "In your account", root]);
  // Drawn on since: it goes on as Harbor.
  await page.draw(strokes(2));
  expect(said(page)).toMatchObject({ name: "Harbor", line: "New changes only on this device", since: expect.stringMatching(/^In your account: /) });
  expect([page.label("fg-tile-0").startsWith("Harbor ·"), page.label("fg-tile-1")]).toEqual([true, ""]);
}, 40_000);

test("a headset's small tile says what is wrong first", async () => {
  const page = await harbor();
  page.f.inXR = true;
  expect(page.label("fg-tile-0")).toBe("Harbor · On screen now · In your account");
  await page.draw(strokes(2));
  page.f.unwritten = true;
  expect(line(page)).toMatch(/^Not kept/);
  expect(page.label("fg-tile-0")).toBe("Harbor · Not kept");
  page.f.inXR = false;
  expect(page.label("fg-tile-0")).toMatch(/^Harbor · On screen now · Not kept/);
}, 40_000);

test("nothing new to save: no Save to account, until there is", async () => {
  const page = await harbor();
  expect(page.label("fg-save")).toBe("");
  await page.draw(strokes(2));
  expect(page.label("fg-save")).toBe("Save to account · Harbor");
}, 40_000);

test("built on while a version is being saved: My Worlds offers Save as the box does, and both arrive", async () => {
  const page = await harbor(), sign = signer.save, world = async () => { const { Cloud } = await import("../src/cloud.js"); return (await new Cloud(signer as any).index()).filter((r) => r.name === "Harbor"); };
  let go = () => {};
  const held = new Promise<void>((done) => { go = done; });
  signer.save = async (slot: string, data: string) => { await held; return sign(slot, data); };
  await page.draw(strokes(2));
  void page.press("fg-save");
  expect(await page.until(() => line(page) === "Saving to your account")).toBe(true);
  // Just this is on its way: nothing to press.
  expect(page.label("fg-save")).toBe("");
  await page.draw(strokes(3));
  expect(quick(said(page))).toBe("Save");
  expect(page.label("fg-save")).toBe("Save to account · Harbor");
  void page.press("fg-save");
  go();
  expect(await page.until(() => line(page) === "In your account" && page.label("fg-save") === "")).toBe(true);
  expect((await world()).map((r) => r.root)).toContain(page.root());
  expect((await world()).length).toBe(3);
}, 40_000);

test("a guest who signs in to save is done with that press", async () => {
  const page = await open(empty, true);
  await page.until(() => page.f.keeping);
  await page.draw(strokes(2));
  expect(quick(said(page))).toBe("Sign in to save");
  page.f.keeping.press("sign-in");
  page.signIn();
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
}, 40_000);

test("signing in for something else saves nothing by itself", async () => {
  const page = await open(empty, true);
  await page.until(() => page.f.keeping);
  await page.draw(strokes(2));
  page.signIn();
  await page.until(() => line(page) === "Only on this device" && said(page)!.presses[0] === "save");
  await new Promise((r) => setTimeout(r, 300));
  expect([line(page), account.asks]).toEqual(["Only on this device", []]);
}, 40_000);

test("not signed: the box says it with a button, and no message says it again; the next press goes through", async () => {
  const page = await harbor();
  await page.draw(strokes(2));
  account.refuse = () => true;
  const warned = page.warned.length;
  page.f.keeping.press("save");
  expect(await page.until(() => line(page) === "Couldn't save to your account")).toBe(true);
  expect([quick(said(page)), said(page)!.since?.startsWith("In your account: "), page.warned.length]).toEqual(["Try again", true, warned]);
  account.refuse = () => false;
  page.f.keeping.press("save-again");
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
}, 40_000);

test("the account doesn't answer: one line above what this device remembers, and no message", async () => {
  await harbor();
  account.silent = () => true;
  const page = await open(empty);
  expect(await page.until(() => page.label("fg-silent"), 25_000)).toBe(true);
  expect([page.label("fg-silent"), page.warned, page.line()]).toEqual(["Your account can't be reached. This is what this device remembers.", [], ""]);
  // The list and the page of the world say the same of it.
  const tile = page.label("fg-tile-0");
  await page.press("fg-tile-0");
  expect(tile).toBe("Harbor · " + page.label("fg-meta").split(" · ")[0]);
}, 60_000);

test("in a headset a save is told once, at its end", async () => {
  const page = await harbor();
  page.f.inXR = true;
  await page.draw(strokes(2));
  const before = page.said.length;
  page.f.keeping.press("save");
  await page.until(() => line(page) === "In your account");
  await page.until(() => page.said.length > before);
  expect(page.said.slice(before)).toEqual(["Harbor is in your account"]);
}, 40_000);
