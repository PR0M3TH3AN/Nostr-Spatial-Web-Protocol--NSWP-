// What was drawn on a saved world and never saved, after the page opens again: under that world's own name. My Worlds itself
// without a browser (worlds-page.ts); the Forge there writes a drawing down with the same words as the real one (forge.ts).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { finalizeEvent, getPublicKey, prepareForWorld, type NostrEvent } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { thumbnail } = await import("../src/library.js");
const flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
const mine = "forge:user:" + pubkey + ":", guests = "forge:", DAY = /^[A-Z][a-z]+day (morning|afternoon|evening|night)/;
type Page = Awaited<ReturnType<typeof open>>;
type Row = { world: string; root: string; name: string; parent: string | null; date: number; count: number; event?: string };
const kept = (prefix = mine): Row[] => JSON.parse(small.raw.get(prefix + "library") ?? '{"rows":[]}').rows ?? [];
const said = (page: Page) => page.f.keeping.said() as { name: string; line: string };
const offered = (page: Page) => (page.f.startOffer.visible() ? page.f.startOffer.name() : "");
const listed = (page: Page) => page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));

/** A stroke, written down as the Forge does after each one. */
async function draw(page: Page, n: number) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js"), recipe = strokes(n);
  await page.draw(recipe);
  await writeDrawing(device, page.f.prefix, page.root(), JSON.stringify(recipe), Date.now(), page.f.goesOnFrom());
}
async function saved(name: string, n: number) {
  const page = await open(empty);
  await listed(page);
  await page.draw(strokes(n));
  await page.press("fg-as", name);
  expect(await page.until(() => said(page).line === "In your account"), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  return page;
}
const again = (guest = false) => open(empty, guest, true);
async function goOn(page: Page, n: number) {
  page.f.startOffer.go();
  expect(await page.until(() => page.f.strokes === n), JSON.stringify([page.said, page.warned])).toBe(true);
}

afterEach(async () => { signer.state = "locked"; vi.restoreAllMocks(); await new Promise((r) => setTimeout(r, 100)); });
beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("Harbor comes back as Harbor, with changes that aren't in the account, and nothing is sent", async () => {
  let page = await saved("Harbor", 1);
  const [before] = kept(), sent = account.signed.length;
  await draw(page, 2);
  page = await again();
  expect(await page.until(() => offered(page))).toBe(true);
  await listed(page);
  expect(offered(page)).toBe("Harbor");
  await goOn(page, 2);
  expect(said(page).name).toBe("Harbor");
  expect(await page.until(() => /^In your account as of .+, the rest in this browser$/.test(said(page).line)), said(page).line).toBe(true);
  expect(kept()).toHaveLength(2);
  expect(kept().find((r) => r.count === 2)).toMatchObject({ world: before!.world, name: "Harbor", parent: before!.root });
  expect(kept().find((r) => r.count === 2)!.event).toBeUndefined();
  // As long as nobody presses Save.
  await page.until(() => false, 1000);
  expect(account.signed.length).toBe(sent);
  // Drawn further, and closed again: still Harbor, after the version in the account.
  await draw(page, 3);
  page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
  await goOn(page, 3);
  expect(kept().find((r) => r.count === 3)).toMatchObject({ world: before!.world, parent: before!.root });
  page.f.keeping.press("save");
  expect(await page.until(() => said(page).line === "In your account"), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
}, 60_000);

test("a later Harbor from another device: both stay, and the drawing doesn't count as coming from that one", async () => {
  let page = await saved("Harbor", 1);
  await draw(page, 2);
  const { Cloud } = await import("../src/cloud.js"), cloud = new Cloud(signer as any), rows = await cloud.index(), theirs = strokes(4);
  await cloud.save({ recipe: theirs, info: { world: rows[0]!.world, root: await stateRoot(theirs), name: "Harbor", seed: 5, parent: rows[0]!.root, date: Date.now() + 1000, thumb: thumbnail([]), count: 4 } } as any, rows);
  page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
  await listed(page);
  await goOn(page, 2);
  expect(await page.until(() => said(page).line === "Changed on two devices"), JSON.stringify([said(page), page.said])).toBe(true);
  expect(kept().find((r) => r.count === 2)!.parent).toBe(rows[0]!.root);
  page.f.keeping.press("see-other");
  expect(await page.until(() => page.f.strokes === 4)).toBe(true);
  expect(kept().some((r) => r.count === 2 && r.name === "Harbor")).toBe(true);
}, 60_000);

test("a comment on a saved world still stands there after a drawing on it comes back", async () => {
  const { Notebook } = await import("../src/comment-book.js"), { viewpoint } = await import("../src/comments.js"), T = await import("three");
  const { device } = await import("../src/device.js"), near = (await import("../src/device.js")).near;
  const book = (page: Page) => new Notebook(near, page.f.prefix, page.root(), page.f.reviewWorld(), { versions: page.f.reviewAbout().versions.map((v: Row) => v.root) });
  let page = await saved("Harbor", 1);
  book(page).append({ mode: "surface", pointsMm: [[12, 55, 197]] }, viewpoint(new T.Group(), new T.PerspectiveCamera(), true), "Amber");
  book(page).save("Build a hut here.");
  await draw(page, 2);
  expect(device.getItem(mine + "last")).toBe(page.root());
  page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
  await listed(page);
  await goOn(page, 2);
  expect(book(page).saved.map((c) => c.text)).toEqual(["Build a hut here."]);
}, 60_000);

test("where an agent was building, that world opens by itself, also when another device has a later one", async () => {
  let page = await saved("Harbor", 1);
  await draw(page, 2);
  const { Cloud } = await import("../src/cloud.js"), cloud = new Cloud(signer as any), rows = await cloud.index(), theirs = strokes(4), root = page.root(), world = rows[0]!.world;
  await cloud.save({ recipe: theirs, info: { world: "b".repeat(24), root: await stateRoot(theirs), name: "Orchard", seed: 5, parent: null, date: Date.now() + 1000, thumb: thumbnail([]), count: 4 } } as any, rows);
  page = await again();
  page.f.guest = { waitsIn: (r: string, w: string) => r === root || w === world };
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([offered(page), page.said, page.warned])).toBe(true);
  expect(page.f.reviewWorld()).toBe(world);
}, 60_000);

for (const why of ["gone from this device", "damaged", "deleted"]) test("the version it came from is " + why + ": a world of its own, and nothing is lost", async () => {
  let page = await saved("Harbor", 1);
  const [before] = kept();
  await draw(page, 2);
  if (why === "damaged") small.raw.set(mine + before!.root, small.raw.get(mine + before!.root)!.replace('"radiusMm":1500', '"radiusMm":1501'));
  else small.raw.set(mine + "library", JSON.stringify({ ...JSON.parse(small.raw.get(mine + "library")!), ...(why === "deleted" ? { marks: [[before!.world, Date.now() + 1000, "Harbor"]] } : { rows: [] }) }));
  page = await again();
  expect(await page.until(() => DAY.test(offered(page)) || kept().some((r) => r.count === 2))).toBe(true);
  const row = kept().find((r) => r.count === 2)!;
  expect(row.name).toMatch(DAY);
  expect([row.world === before!.world, row.parent]).toEqual([false, null]);
  expect(JSON.parse(small.raw.get(mine + row.root)!).edits).toHaveLength(2);
}, 40_000);

test("drawn on somebody else's shared world: it comes back as one's own copy, never as theirs", async () => {
  let page = await saved("Harbor", 1);
  const key = crypto.getRandomValues(new Uint8Array(32)), { eventRef, publicNote } = await import("../src/cloud.js"), recipe = strokes(5);
  const doc = { recipe, info: { name: "Lantern Tarn", world: "7".repeat(24), root: await stateRoot(recipe), seed: 5, count: 5, parent: null, thumb: thumbnail([], recipe), date: Date.now() } };
  const post = finalizeEvent(prepareForWorld(await publicNote(doc as any), "https://forge.bitblocks.network", Math.floor(Date.now() / 1000))!, key) as NostrEvent;
  account.db.set("post", post);
  await page.press("fg-reference", eventRef(post.id, getPublicKey(key), 1));
  expect(await page.until(() => page.f.strokes === 5), JSON.stringify([page.said, page.warned])).toBe(true);
  // It opened as a copy, which is a world of one's own from the start.
  expect(await page.until(() => said(page).name === "Lantern Tarn copy"), JSON.stringify(said(page))).toBe(true);
  const copy = kept().find((r) => r.name === "Lantern Tarn copy")!;
  expect(copy.world).not.toBe(doc.info.world);
  await draw(page, 6);
  // Taken down in the meantime, or not: nothing here asks for it.
  account.db.delete("post");
  page = await again();
  expect(await page.until(() => kept().some((r) => r.count === 6))).toBe(true);
  const row = kept().find((r) => r.count === 6)!;
  expect(row).toMatchObject({ name: "Lantern Tarn copy", world: copy.world });
  expect(kept().some((r) => r.world === doc.info.world)).toBe(false);
  // One that is only looked at, or open in pieces, is nobody's here: what is drawn there has no world to go back to.
  expect(page.f.goesOnFrom()).toBeUndefined();
  page.f.stream = { editing: true, overlay: [], index: { info: doc.info } };
  expect(page.f.goesOnFrom()).toBeUndefined();
}, 60_000);

test("another account, or a guest, sees neither the name nor the drawing", async () => {
  let page = await saved("Harbor", 1);
  await draw(page, 2);
  page = await open(empty, true, true);
  await page.until(() => false, 1500);
  expect(offered(page)).toBe("");
  expect(page.all().join("\n")).not.toMatch(/Harbor|1 stroke|2 strokes/);
  expect([...small.raw.keys()].filter((k) => k.startsWith(guests) && !k.startsWith("forge:user:") && /library|begun|[0-9a-f]{64}$/.test(k))).toEqual([]);
  // Somebody else's account has its own place, and nothing of this one's in it.
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js"), theirs = new Library(device, "e".repeat(64));
  await device.prepare(theirs.prefix);
  await theirs.recoverDraft();
  expect(theirs.list()).toEqual([]);
  page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
}, 40_000);

test("two tabs with two worlds: the last drawing goes back to its own world, never to the other's", async () => {
  const harbor = await saved("Harbor", 1), orchard = await saved("Orchard", 4);
  const worlds = Object.fromEntries(kept().map((r) => [r.name, r.world]));
  await draw(orchard, 5);
  await draw(harbor, 2);
  let page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
  expect(kept().find((r) => r.count === 2)!.world).toBe(worlds.Harbor);
  expect(kept().some((r) => r.count === 5)).toBe(false);
  // The note of one beside the drawing of the other belongs to neither.
  const { begunText } = await import("../src/day-names.js"), root = await stateRoot(strokes(5)), from = { world: worlds.Harbor!, root: kept().find((r) => r.count === 1)!.root, parent: null, at: Date.now() };
  small.raw.set(mine + "last", root);
  small.raw.set(mine + "begun", begunText(Date.now(), "a".repeat(64), from));
  page = await again();
  expect(await page.until(() => kept().some((r) => r.count === 5))).toBe(true);
  expect(kept().find((r) => r.count === 5)!.name).toMatch(DAY);
}, 60_000);

test("Harbor opened and left as it was makes no version, also after a second time", async () => {
  let page = await saved("Harbor", 1);
  for (let i = 0; i < 2; i++) {
    page = await again();
    expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
    await listed(page);
    await goOn(page, 1);
    await page.until(() => said(page).line === "In your account");
    expect(kept()).toHaveLength(1);
  }
  // Drawn on and taken back: what is open is the saved version again.
  await draw(page, 2);
  await draw(page, 1);
  page = await again();
  expect(await page.until(() => offered(page) === "Harbor")).toBe(true);
  await listed(page);
  expect(kept()).toHaveLength(1);
}, 60_000);

test("resumed from My Worlds instead of the offer, it is Harbor too", async () => {
  let page = await saved("Harbor", 1);
  await draw(page, 2);
  page = await open(empty);
  await listed(page);
  await page.press("fg-draft");
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await page.until(() => said(page).name === "Harbor"), JSON.stringify(said(page))).toBe(true);
}, 40_000);

/** What Comments shows when it opens on this page (comment-pen.ts). */
async function comments(page: Page) {
  const { Notebook } = await import("../src/comment-book.js"), { near } = await import("../src/device.js");
  return new Notebook(near, page.f.prefix, page.root(), page.f.reviewWorld(), { versions: page.f.reviewAbout().versions.map((v: Row) => v.root) });
}
async function pin(page: Page, words: string) {
  const T = await import("three"), { viewpoint } = await import("../src/comments.js"), book = await comments(page);
  book.append({ mode: "surface", pointsMm: [[12, 55, 197]] }, viewpoint(new T.Group(), new T.PerspectiveCamera(), true), "Amber");
  book.save(words);
}
for (const guest of [false, true]) test("a comment on a world nobody saved is there after three reloads, with Comments never opened in between" + (guest ? ", for a guest" : ""), async () => {
  let page = await open(empty, guest);
  if (!guest) await listed(page);
  await draw(page, 1);
  expect(page.f.reviewWorld()).toBeNull();
  await pin(page, "A hut here.");
  for (const n of [1, 2, 3]) {
    page = await again(guest);
    expect(await page.until(() => DAY.test(offered(page)))).toBe(true);
    await goOn(page, n);
    // It came back as a world of its own, and that keeps every version it was: the one with the comment, too.
    expect(page.f.reviewWorld()).not.toBeNull();
    if (n < 3) await draw(page, n + 1);
  }
  expect([...small.raw.keys()].filter((k) => k.endsWith(":roots"))).toHaveLength(1);
  // Opened for the first time since. A book that was opened earlier would have taken the comment along by itself.
  expect((await comments(page)).saved.map((c) => c.text)).toEqual(["A hut here."]);
}, 60_000);
