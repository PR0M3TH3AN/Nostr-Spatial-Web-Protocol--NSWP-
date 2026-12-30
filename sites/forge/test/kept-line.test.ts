// What stands beside the open world's name, asked of My Worlds itself (worlds-page.ts). The words for each state are standing.test.ts's.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { readLacking } from "../src/sending.js";
import { keptBar, PAUSE_MS, type Keeping } from "../src/kept-bar.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { thumbnail } = await import("../src/library.js");
const prefix = "forge:user:" + pubkey + ":", flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
const ready = async (guest = false) => { const page = await open(empty, guest); await page.until(() => /(?:versions?|Nothing) in your account|Local only/.test(page.line())); return page; };
const line = (page: Awaited<ReturnType<typeof open>>) => { const s = page.f.keeping.said(); return s && [s.name, s.line, s.presses.join(" ")]; };

// A device without any room left: neither store takes another letter.
const put = small.store.setItem;
let full = false;
small.store.setItem = (k, v) => { if (full) throw new DOMException("full", "QuotaExceededError"); put(k, v); };
large.refuse = () => full;

// A page left behind has no account any more, so what it still had under way ends here and not in the next test.
afterEach(async () => { signer.state = "locked"; await new Promise((r) => setTimeout(r, 100)); });
beforeEach(() => { full = false; small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a guest: nothing built, built, and the whole sentence once in this browser", async () => {
  let page = await open(empty, true);
  expect(line(page)).toEqual(["New world", "", ""]);
  expect(page.f.keeping.untold()).toBe(false);
  await page.draw(strokes(1));
  expect(line(page)!.slice(1)).toEqual(["Only on this device", "sign-in"]);
  expect(line(page)![0]).toMatch(/^[A-Z][a-z]+day (morning|afternoon|evening|night)$/);
  expect(page.f.keeping.said().more).toBe("This browser may forget it. Make this your account to keep it.");
  // Asked with every picture: it reads no storage and works out no name.
  const read = vi.spyOn(small.store, "getItem"), words = vi.spyOn(Date.prototype, "toLocaleDateString");
  for (let i = 0; i < 50; i++) expect(page.f.keeping.untold()).toBe(true);
  expect(read.mock.calls.length + words.mock.calls.length).toBeLessThanOrEqual(1);
  read.mockRestore(), words.mockRestore();
  expect(page.f.keeping.tell()).toMatch(/^[A-Z][a-z]+day (morning|afternoon|evening|night) is only in this browser, which may forget it\. Make this your account to keep it\.$/);
  expect([page.f.keeping.untold(), page.f.keeping.tell()]).toEqual([false, ""]);
  // Once more at the next visit, for whoever missed it, and no more after that.
  for (const again of [true, false]) {
    page = await open(empty, true);
    await page.draw(strokes(2));
    expect(page.f.keeping.untold()).toBe(again);
    if (again) expect(page.f.keeping.tell()).toContain("which may forget it");
  }
  // A drawing begun later is another one.
  page.f.begun = 5;
  expect(page.f.keeping.untold()).toBe(true);
}, 30_000);

test("signed in: only here, saved, drawn on since, and back again by undo", async () => {
  const page = await ready();
  await page.draw(strokes(1));
  expect(line(page)!.slice(1)).toEqual(["Only on this device", "save"]);
  const states = new Set<string>();
  await page.press("fg-as", "Island");
  expect(await page.until(() => (states.add(line(page)![1]!), line(page)![1] === "In your account"))).toBe(true);
  expect([...states]).toContain("Saving to your account");
  expect([...states].every((s) => ["Only on this device", "Saving to your account", "In your account", "In your account, second copy on its way"].includes(s))).toBe(true);
  await page.draw(strokes(2));
  expect(line(page)![1]).toBe("New changes only on this device");
  expect(line(page)![2]).toBe("save");
  page.f.keeping.press("save");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  await page.draw(strokes(1));
  // It is there, too, but another device opens the newer one.
  expect(line(page)!.slice(1)).toEqual(["An older version is open", "save"]);
  await page.draw(strokes(2));
  expect(line(page)!.slice(1)).toEqual(["In your account", ""]);
}, 40_000);

test("what this device couldn't write is said, unless the account has it", async () => {
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  page.f.unwritten = true;
  expect(line(page)![1]).toBe("In your account");
  page.f.keptAt = Date.now();
  await page.draw(strokes(2));
  expect(page.f.keeping.said()).toMatchObject({ warn: true, presses: ["save", "download"] });
  expect(line(page)![1]).toMatch(/^Not kept since .+ What you built before is safe\.$/);
}, 40_000);

test("no room on this device at all: one press puts it in the account, and the next one goes on in the same world", async () => {
  const page = await ready();
  const saved = async (n: number) => {
    await page.draw(strokes(n));
    page.f.unwritten = true;
    expect(page.f.keeping.said()).toMatchObject({ warn: true, presses: ["save", "download"] });
    page.f.keeping.press("save");
    expect(await page.until(() => line(page)![1] === "In your account"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
    const { Cloud } = await import("../src/cloud.js"), cloud = new Cloud(signer as any), rows = await cloud.index();
    // Every version is of one world, the newest first.
    expect(new Set(rows.map((r) => r.world)).size).toBe(1);
    expect((await cloud.exact(rows[0]!.event!)).recipe.edits).toHaveLength(n);
    return rows[0]!.world;
  };
  full = true;
  const world = await saved(1), kept = [...small.raw.keys(), ...large.raw.keys()].filter((k) => /library$/.test(k));
  expect(kept).toEqual([]);
  expect(await saved(2)).toBe(world);
  // Two presses in a row, the first still on its way.
  await page.draw(strokes(3));
  page.f.keeping.press("save");
  await page.until(() => line(page)![1] === "Saving to your account" || /Saving/.test(page.line()));
  expect(await saved(4)).toBe(world);
  // Drawn on since: safe up to the last save.
  await page.draw(strokes(5));
  expect(line(page)![1]).toMatch(/^Not kept since .+ What you built before is safe\.$/);
}, 60_000);

/** A shared world open in pieces, with strokes of one's own on top. */
async function shared(page: Awaited<ReturnType<typeof open>>, recipe: ReturnType<typeof strokes>) {
  const f = page.f, load = f.load.bind(f), root = "cd".repeat(32);
  f.load = async (r: unknown, prefix: string, valid: unknown, stream: unknown) => { f.stream = stream; await load(r, prefix); f.unwritten = full; };
  f.stream = {
    editing: true, overlay: [{ id: 4 }], spatial: true, bundled: true, allPins: [], cancel() {}, draftKey: (prefix: string) => prefix + "regions:" + root + ":", editable: async () => recipe,
    index: { info: { root, world: "ab".repeat(12), name: "Lantern Tarn", seed: 5, count: 1, date: 1, parent: null, thumb: thumbnail([]) } },
  };
  return prefix + "regions:" + root + ":last";
}
const inAccount = async () => { const { Cloud } = await import("../src/cloud.js"), cloud = new Cloud(signer as any); return Promise.all((await cloud.index()).map(async (r) => [r.name, (await cloud.exact(r.event!)).recipe.edits.length])); };

test("a shared world with the tools out and nothing built says what a copy is for, and makes one", async () => {
  const page = await ready();
  await shared(page, strokes(4));
  page.f.stream.overlay = [];
  expect(page.f.keeping.said()).toEqual({ name: "Lantern Tarn", line: "A shared world", more: "You're building on a shared world. Some tools need a copy of your own.", presses: ["full-copy"], warn: false });
  page.f.keeping.press("full-copy");
  // Open already, the copy has no name until this device has it.
  expect(await page.until(() => line(page)![0] === "Lantern Tarn copy" && line(page)![1] === "Only on this device"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  expect([line(page)![0], page.f.stream, await inAccount()]).toEqual(["Lantern Tarn copy", undefined, []]);
}, 60_000);

for (const guest of [false, true]) test("while a copy of a shared world is made" + (guest ? " by a guest" : "") + ", its name is never another world's", async () => {
  const page = guest ? await open(empty, true) : await ready(), seen: string[] = [];
  await shared(page, strokes(4));
  page.f.stream.overlay = [];
  const look = () => { const s = page.f.keeping.said(); if (s) seen.push(s.name + " · " + s.line); };
  // The two moments between the shared world and the copy: its ground stands, and it is about to be written to this device.
  const load = page.f.load, snapshot = page.f.snapshot.bind(page.f);
  let looked = 0;
  page.f.load = async (...a: unknown[]) => { await load(...a); looked++; look(); };
  page.f.snapshot = () => { const s = snapshot(); if (!page.f.stream) { looked++; look(); queueMicrotask(look); } return s; };
  // The row in My Worlds says what a press does here: it saves nothing into the shared world.
  await page.until(() => page.label("fg-save"), 2000);
  expect(page.label("fg-save")).toBe("Save a full copy");
  page.f.keeping.press("full-copy");
  expect(await page.until(() => { look(); return seen.at(-1) === "Lantern Tarn copy · " + "Only on this device" && looked > 1; }), JSON.stringify([seen, page.said, page.warned])).toBe(true);
  expect(seen.map((s) => s.split(" · ")[0]).filter((n) => n !== "Lantern Tarn" && n !== "Lantern Tarn copy")).toEqual([]);
  // Once it is the copy's, it stays the copy's.
  expect(seen.slice(seen.findIndex((s) => s.startsWith("Lantern Tarn copy"))).every((s) => s.startsWith("Lantern Tarn copy"))).toBe(true);
}, 60_000);

for (const room of [true, false]) test("strokes in a shared world " + (room ? "" : "on a full device ") + "go to the account with one press", async () => {
  const page = await ready(), at = await shared(page, strokes(4));
  small.raw.set(at, '[{"id":4}]');
  full = page.f.unwritten = !room;
  expect(page.f.keeping.said()).toMatchObject({ name: "Lantern Tarn", warn: !room });
  expect(page.f.keeping.said().presses[0]).toBe("save");
  page.f.keeping.press("save");
  expect(await page.until(() => line(page)![1] === "In your account"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  expect(line(page)![0]).toBe("Lantern Tarn copy");
  expect(await inAccount()).toEqual([["Lantern Tarn copy", 4]]);
  expect(page.f.stream).toBeUndefined();
  expect(page.said.join("\n")).toMatch(room ? /Saved to your account · Lantern Tarn copy$/m : /Saved to your account · Lantern Tarn copy · This device has no room for a copy/);
  // The strokes leave their own place only where this device has the copy.
  expect(small.raw.get(at)).toBe(room ? "[]" : '[{"id":4}]');
}, 60_000);

test("a guest whose work this device couldn't write signs in: it stays on screen, and one press puts it in the account", async () => {
  const page = await open(empty, true), drawn = strokes(3);
  await page.draw(drawn);
  full = page.f.unwritten = page.f.canUndo = true;
  expect(page.f.keeping.said()).toMatchObject({ warn: true, presses: ["download", "sign-in"] });
  const name = line(page)![0];
  page.signIn();
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
  expect(page.f.recipe()).toBe(drawn);
  expect(page.f.keeping.said()).toMatchObject({ name, warn: true, presses: ["save", "download"] });
  page.f.keeping.press("save");
  expect(await page.until(() => line(page)![1] === "In your account"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  expect(page.f.recipe()).toBe(drawn);
  const { Cloud } = await import("../src/cloud.js"), cloud = new Cloud(signer as any), rows = await cloud.index();
  expect(rows.map((r) => r.name)).toEqual([name]);
  expect((await cloud.exact(rows[0]!.event!)).recipe.edits).toHaveLength(3);
}, 60_000);

test("a version another device saved: the newer one opens, or this stays as a world of its own", async () => {
  const { Cloud } = await import("../src/cloud.js");
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  const cloud = new Cloud(signer as any), rows = await cloud.index(), recipe = strokes(3);
  await cloud.save({ recipe, info: { world: rows[0]!.world, root: await stateRoot(recipe), name: "Island", seed: 5, parent: rows[0]!.root, date: Date.now() + 1000, thumb: thumbnail([]), count: 3 } } as any, rows);
  await page.press("fg-refresh");
  expect(await page.until(() => line(page)![1] === "Newer on another device"), JSON.stringify([line(page), page.line()])).toBe(true);
  expect(line(page)![2]).toBe("open-newer keep-own");
  page.f.keeping.press("open-newer");
  expect(await page.until(async () => page.root() === await stateRoot(recipe) || page.f.strokes === 3)).toBe(true);
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  // An older version of this device's own isn't "newer on another device".
  expect(line(page)).toEqual(["Island", "In your account", ""]);
}, 40_000);

test("kept as a world of its own while no relay shows a single record: it isn't called saved, and gets there by itself once they do", async () => {
  const { Cloud } = await import("../src/cloud.js"), page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  const cloud = new Cloud(signer as any), rows = await cloud.index(), recipe = strokes(3);
  await cloud.save({ recipe, info: { world: rows[0]!.world, root: await stateRoot(recipe), name: "Island", seed: 5, parent: rows[0]!.root, date: Date.now() + 1000, thumb: thumbnail([]), count: 3 } } as any, rows);
  await page.press("fg-refresh");
  expect(await page.until(() => line(page)![1] === "Newer on another device")).toBe(true);
  account.silent = (f) => !!f.ids;
  page.f.keeping.press("keep-own");
  expect(await page.until(() => line(page)![0] === "Island copy")).toBe(true);
  expect(await page.until(() => /^Kept on this device\. Still sending Island copy to your account\./.test(page.line())), page.line()).toBe(true);
  expect(line(page)).toEqual(["Island copy", "Only on this device", "save"]);
  const pieces = () => account.signed.filter((s) => s.startsWith("fg-v-")).length, sent = pieces();
  account.silent = () => false;
  page.online();
  expect(await page.until(() => line(page)![1] === "In your account"), JSON.stringify([line(page), page.line()])).toBe(true);
  // The same pieces: nothing of it was made anew.
  expect([line(page)![0], pieces()]).toEqual(["Island copy", sent]);
  expect((await cloud.index()).map((r) => r.name)).toContain("Island copy");
}, 40_000);

for (const choice of ["see-other", "keep-both"] as const) test("strokes on top that were never saved stay on this device when " + choice + " is pressed, and open again", async () => {
  const { Cloud } = await import("../src/cloud.js");
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  const cloud = new Cloud(signer as any), rows = await cloud.index(), theirs = strokes(3), mine = strokes(2);
  await cloud.save({ recipe: theirs, info: { world: rows[0]!.world, root: await stateRoot(theirs), name: "Island", seed: 5, parent: rows[0]!.root, date: Date.now() + 1000, thumb: thumbnail([]), count: 3 } } as any, rows);
  await page.draw(mine);
  await page.press("fg-refresh");
  expect(await page.until(() => line(page)![1] === "Changed on two devices"), JSON.stringify([line(page), page.line()])).toBe(true);
  page.f.keeping.press(choice);
  const list = () => page.until(() => !/…$/.test(page.line()));
  if (choice === "keep-both") {
    expect(await page.until(() => /^Island from /.test(line(page)![0]!) && line(page)![1] === "In your account"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
    expect(page.f.strokes).toBe(2);
    const name = line(page)![0]!;
    // The other device's version is untouched, in its own world.
    const now = await cloud.index();
    expect(now.map((r) => [r.name.slice(0, 11), r.count]).sort()).toEqual([["Island from", 2], ["Island", 1], ["Island", 3]].sort());
    await page.openWorld("Island");
    expect(await page.until(() => page.f.strokes === 3)).toBe(true);
    await list();
    await page.openWorld(name);
  } else {
    expect(await page.until(() => page.f.strokes === 3)).toBe(true);
    await list();
    const row = JSON.parse(small.raw.get(prefix + "library")!).rows.find((r: any) => r.count === 2);
    expect(row).toMatchObject({ name: "Island", world: rows[0]!.world });
    // Under My Worlds, in the world's own history.
    await page.press("fg-tile-0");
    await page.press("fg-history");
    const at = [0, 1, 2, 3].filter((i) => page.label("fg-tile-" + i));
    expect(at).toHaveLength(3);
    for (const i of at) {
      await page.press("fg-tile-" + i);
      await page.press("fg-open");
      if (await page.until(() => page.f.strokes === 2, 1500)) break;
      await page.press("fg-tile-0");
      await page.press("fg-history");
    }
  }
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.line(), page.all()])).toBe(true);
  expect(page.root()).toBe(await stateRoot(mine));
}, 60_000);

for (const saved of [false, true]) test("changes on both devices, the later ones here" + (saved ? " and saved here" : "") + ": it says so, and a save goes over nothing", async () => {
  const { Cloud } = await import("../src/cloud.js");
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  // The phone saved a minute later, and this device doesn't know. Then it goes on here.
  const cloud = new Cloud(signer as any), rows = await cloud.index(), theirs = strokes(3), root = await stateRoot(theirs);
  await cloud.save({ recipe: theirs, info: { world: rows[0]!.world, root, name: "Island", seed: 5, parent: rows[0]!.root, date: rows[0]!.date + 1, thumb: thumbnail([]), count: 3 } } as any, rows);
  await new Promise((r) => setTimeout(r, 20));
  await page.draw(strokes(2));
  if (saved) page.f.keeping.press("save");
  else await page.press("fg-refresh");
  expect(await page.until(() => line(page)![1] === "Changed on two devices"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  expect(page.f.keeping.said()).toMatchObject({ presses: ["see-other", "go-on-this", "keep-both"], warn: false, more: "Island was changed on two devices. Both are kept." });
  // Pressed all the same, from My Worlds: the phone's version stays the newest there.
  await page.press("fg-save");
  await page.until(() => false, 1500);
  const now = await cloud.index();
  expect(now.find((r) => r.world === rows[0]!.world)!.root).toBe(root);
  expect(now.some((r) => r.count === 2)).toBe(false);
  expect(line(page)![1]).toBe("Changed on two devices");
  page.f.keeping.press("keep-both");
  expect(await page.until(() => /^Island from .*,In your account$/.test(line(page)!.slice(0, 2).join())), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  expect((await cloud.index()).filter((r) => r.world === rows[0]!.world).map((r) => r.count).sort()).toEqual([1, 3]);
}, 60_000);

test("which version BitRelay lacks is read from this device, and only of that version", async () => {
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  const row = JSON.parse(small.raw.get(prefix + "library")!).rows[0];
  expect(page.f.keeping.said().more).toMatch(/^Saved at /);
  small.raw.set(prefix + "lacking", JSON.stringify([[row.world, row.root, "relay"]]));
  expect(page.f.keeping.said().more).toBe("Your other devices can open this version. BitRelay doesn't have it yet.");
  small.raw.set(prefix + "lacking", JSON.stringify([[row.world, row.root, "full"]]));
  expect(page.f.keeping.said().more).toBe("Your room for worlds on BitRelay is full. Only public relays have this version.");
  small.raw.set(prefix + "lacking", JSON.stringify([[row.world, "ab".repeat(32), "full"]]));
  expect(page.f.keeping.said().more).toMatch(/^Saved at /);
  for (const text of [null, "{", "{}", '[["a"]]', '[["a","b","full"]]']) expect(readLacking(text)).toEqual([]);
}, 40_000);

test("saved in one place only: it doesn't sound whole, is copied by itself, and goes on at the next visit", async () => {
  let page = await ready();
  account.says = (url) => (url.includes("primal") ? "ok" : url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "timeout");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved")))).toBe(true);
  expect(page.said.filter((s) => s.startsWith("Saved"))).toEqual(["Saved. More copies are on their way."]);
  const notes = () => (JSON.parse(small.raw.get(prefix + "copies") ?? "[]") as [string, string, unknown[]][]).flatMap((n) => n[2]).length, all = notes(), signed = account.signed.length;
  expect(all).toBeGreaterThan(1);
  expect(line(page)!.slice(1)).toEqual(["In your account, second copy on its way", ""]);
  expect(page.f.keeping.said().more).toBe("One relay has this version so far. The Forge keeps sending it, also at your next visit.");
  // Asked with every picture: the storage is not read each time for this.
  const read = vi.spyOn(small.store, "getItem");
  for (let i = 0; i < 20; i++) page.f.keeping.said();
  expect(read.mock.calls.filter(([k]) => k.endsWith("copies"))).toEqual([]);
  read.mockRestore();
  // One at a time.
  expect(await page.until(() => notes() < all)).toBe(true);
  expect(notes()).toBe(all - 1);
  signer.state = "locked";
  // A day later, still so: it doesn't say "On its way" for ever, and names what helps.
  small.raw.set(prefix + "copies", small.raw.get(prefix + "copies")!.replace(/,(\d{13}),0\]/g, (_, at) => "," + (Number(at) - 86_400_001) + ",0]"));
  page = await ready();
  await page.openWorld("Island");
  expect(line(page)!.slice(1)).toEqual(["In your account, one copy only", "files"]);
  expect(await page.until(() => line(page)![1] === "In your account", 60_000)).toBe(true);
  expect([small.raw.has(prefix + "copies"), account.signed.length]).toEqual([false, signed]);
}, 120_000);

test("a world saved long ago is looked at by itself, once nobody builds", async () => {
  let page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  signer.state = "locked";
  page = await ready();
  // Every page loads its own copy of the code.
  Object.assign((await import("../src/copies.js")).PACE, { looks: 1, look: 1, saved: 1 });
  const seen = () => JSON.parse(small.raw.get(prefix + "copied") ?? "[]").length;
  page.online();
  // A tab nobody looks at asks for nothing.
  await new Promise((r) => setTimeout(r, 1500));
  expect(seen()).toBe(0);
  (document as { hidden: boolean }).hidden = false;
  page.online();
  expect(await page.until(() => seen() === 1, 20_000)).toBe(true);
  expect(line(page) === undefined || !/one copy/.test(line(page)![1]!)).toBe(true);
}, 60_000);

test("a world saved long ago is looked up at BitRelay by itself, and only where BitLogin sends records on", async () => {
  const first = await ready(), seen = () => JSON.parse(small.raw.get(prefix + "handed") ?? "[]").length;
  await first.draw(strokes(1));
  await first.press("fg-as", "Island");
  expect(await first.until(() => line(first)![1] === "In your account")).toBe(true);
  let asked = 0;
  const visit = async (canRelayPublish: boolean) => {
    signer.state = "locked";
    const page = await open(empty);
    Object.assign(signer, { canRelayPublish, relayPublish: async () => (asked++, { ok: true }) });
    // Every page loads its own copy of the code.
    Object.assign((await import("../src/handing.js")).HAND, { arrived: 1, next: 1, busy: 1 });
    (document as { hidden: boolean }).hidden = false;
    await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
    return page;
  };
  await visit(false);
  await new Promise((r) => setTimeout(r, 2500));
  expect(seen()).toBe(0);
  const page = await visit(true);
  expect(await page.until(() => seen() === 1, 20_000)).toBe(true);
  // BitRelay had it already, so nothing went, and nothing was said.
  expect([asked, page.said.filter((s) => /BitRelay|copies/.test(s))]).toEqual([0, []]);
}, 60_000);

test("BitRelay wants a sign-in: two others have it, and no full day is blamed", async () => {
  const page = await ready();
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved")))).toBe(true);
  expect(page.said.filter((s) => s.startsWith("Saved"))).toEqual(["Saved to your account · Island"]);
  expect([line(page)![1], small.raw.has(prefix + "copies")]).toEqual(["In your account", false]);
}, 30_000);

test("beside the map the line says it is in the account: no message says so again, and stays when the next save begins", async () => {
  const page = await ready();
  page.f.view.active = true;
  for (const n of [1, 2]) {
    await page.draw(strokes(n));
    if (n === 1) await page.press("fg-as", "Island"); else await page.press("fg-save");
    expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
    // My Worlds has no such line beside it: its own words say it.
    expect(await page.until(() => /Saved to your account · Island/.test(page.line()))).toBe(true);
  }
  expect(page.said.filter((s) => s.startsWith("Saved"))).toEqual([]);
}, 30_000);

test("BitRelay is still taking it in: said, and gone by itself once it has it", async () => {
  const page = await ready();
  let has = false;
  // BitLogin sends it on, and BitRelay takes its time.
  Object.assign(signer, { canRelayPublish: true, relayPublish: async () => { while (!has) await new Promise((r) => setTimeout(r, 50)); return { ok: true }; } });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved")), 30_000)).toBe(true);
  expect(page.said.filter((s) => s.startsWith("Saved"))).toEqual(["Saved. More copies are on their way."]);
  expect([line(page)![1], page.f.keeping.said().more]).toEqual(["In your account", "Your other devices can open this version. BitRelay doesn't have it yet."]);
  has = true;
  expect(await page.until(() => /^Saved at /.test(page.f.keeping.said().more), 20_000)).toBe(true);
}, 90_000);

test("the room at BitRelay is full: Save pressed once more, with nothing changed, signs nothing and forgets nothing", async () => {
  // Nothing older is there that could go, so it says what else helps.
  const page = await ready(), full = "Your room for worlds on BitRelay is full. Only public relays have this version. No older versions can go. Delete a world you don't need, or get more room.";
  Object.assign(signer, { canRelayPublish: true, relayPublish: async () => ({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." }) });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.f.keeping.said().more === full, 30_000)).toBe(true);
  await page.until(() => !page.f.saving?.());
  const note = small.raw.get(prefix + "full"), signed = account.signed.length, before = page.said.length;
  expect(note).toBe("10000000");
  await page.press("fg-save");
  expect(await page.until(() => page.said.slice(before).some((s) => /^Saved(?! on this)/.test(s)), 30_000)).toBe(true);
  expect([account.signed.length, small.raw.get(prefix + "full"), page.f.keeping.said().more]).toEqual([signed, note, full]);
  expect(page.said.slice(before).filter((s) => /^Saved(?! on this)/.test(s))[0]).toMatch(/room for worlds on BitRelay is full/);
}, 60_000);

test("BitLogin gave no answer for BitRelay: it is asked again on this visit, a record at a time, and stops at the first that gets none", async () => {
  const page = await ready();
  let answers = false;
  const asked: string[] = [];
  Object.assign(signer, { canRelayPublish: true, relayPublish: async (e: { id: string }) => (asked.push(e.id), answers ? { ok: true } : null) });
  Object.assign((await import("../src/copies.js")).ASK_AGAIN, { gaps: [1], busy: 1 });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved. More")), 30_000)).toBe(true);
  const signed = account.signed.length, first = asked.length;
  expect(page.f.keeping.said().more).toMatch(/BitRelay doesn't have it yet/);
  expect(await page.until(() => asked.length > first, 10_000)).toBe(true);
  // One for each round, never the whole save again.
  expect(asked.length - first).toBeLessThan(3);
  answers = true;
  expect(await page.until(() => /^Saved at /.test(page.f.keeping.said().more), 20_000)).toBe(true);
  expect([account.signed.length, small.raw.has("nswp:bitrelay-owed")]).toEqual([signed, false]);
  const through = asked.length;
  await new Promise((r) => setTimeout(r, 2500));
  expect(asked.length).toBe(through);
}, 90_000);

for (const next of ["Save is pressed again", "another world is saved"]) test("BitRelay hasn't said yet, and " + next + ": what is known of the first one stays, and it still gets there", async () => {
  const page = await ready(), lacking = () => JSON.parse(small.raw.get(prefix + "lacking") ?? "[]") as [string, string, string][];
  let answers = false;
  Object.assign(signer, { canRelayPublish: true, relayPublish: async () => (answers ? { ok: true } : null) });
  // The first round comes after the second save: the kit hands one record over three times in a visit at most.
  Object.assign((await import("../src/copies.js")).ASK_AGAIN, { gaps: [22, 1], busy: 1 });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => lacking()[0]?.[2] === "later", 30_000)).toBe(true);
  const first = lacking()[0]!, before = page.said.length;
  if (next.startsWith("Save")) await page.press("fg-save");
  else {
    await page.draw(strokes(2));
    await page.press("fg-as", "Harbor");
  }
  expect(await page.until(() => page.said.slice(before).some((s) => /^Saved(?! on this)/.test(s)), 30_000)).toBe(true);
  // Longer than the first one waits between two looks.
  await new Promise((r) => setTimeout(r, 6000));
  expect(lacking()).toContainEqual(first);
  answers = true;
  expect(await page.until(() => !lacking().some(([world]) => world === first[0]), 40_000)).toBe(true);
}, 120_000);

test("BitLogin gave no answer for BitRelay, and the world was deleted on another device meanwhile: nothing of it is handed over again", async () => {
  const page = await ready(), asked: string[] = [];
  Object.assign(signer, { canRelayPublish: true, relayPublish: async (e: { id: string }) => (asked.push(e.id), null) });
  Object.assign((await import("../src/copies.js")).ASK_AGAIN, { gaps: [3, 1], busy: 1 });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved. More")), 30_000)).toBe(true);
  const { Cloud } = await import("../src/cloud.js"), other = new Cloud({ ...signer, canRelayPublish: false } as never);
  other.waits = [0, 1, 1, 1];
  const rows = await other.index();
  await other.remove(rows[0]!.world, rows);
  const before = asked.length;
  await new Promise((r) => setTimeout(r, 6000));
  expect(asked.slice(before)).toEqual([]);
}, 90_000);

test("two saves of one world: what comes of the older one doesn't take away what the newer one says", async () => {
  const page = await ready(), lacking = () => JSON.parse(small.raw.get(prefix + "lacking") ?? "[]") as [string, string, string][];
  let has = false, full = false, came = 0;
  Object.assign(signer, { canRelayPublish: true, relayPublish: async () => {
    if (full) return { ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." };
    while (!has) await new Promise((r) => setTimeout(r, 50));
    came++;
    return { ok: true };
  } });
  account.says = (url) => (url.includes("bitblocks") ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => lacking()[0]?.[2] === "later", 30_000)).toBe(true);
  const first = lacking()[0]!;
  // The next one finds the room full, while the first is still on its way.
  full = true;
  await page.draw(strokes(2));
  await page.press("fg-save");
  expect(await page.until(() => lacking()[0]?.[2] === "full", 30_000)).toBe(true);
  const [world, root] = lacking()[0]!, words = "Your room for worlds on BitRelay is full. Only public relays have this version.";
  expect(await page.until(() => page.f.keeping.said().more.startsWith(words), 10_000)).toBe(true);
  expect([world === first[0], root === first[1]]).toEqual([true, false]);
  has = true;
  expect(await page.until(() => came > 0, 10_000)).toBe(true);
  // Longer than the first one waits between two looks.
  await new Promise((r) => setTimeout(r, 6500));
  expect(lacking()).toEqual([[world, root, "full"]]);
  expect(page.f.keeping.said().more.startsWith(words)).toBe(true);
}, 90_000);

test("Save pressed while the list is still being read goes ahead right after", async () => {
  const page = await open(empty);
  await page.draw(strokes(1));
  page.f.keeping.press("save");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
}, 30_000);

test("a test map has no such line", async () => {
  const page = await ready();
  page.f.performanceSample = { test: "bellwater640" };
  expect(line(page)).toBeUndefined();
}, 30_000);

test("the sentence waits for a pause, and isn't said while a stroke is drawn", () => {
  const el = () => ({ append() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, replaceChildren() {}, blur() {}, hidden: false, textContent: "" });
  vi.stubGlobal("document", { createElement: el });
  vi.stubGlobal("addEventListener", () => {});
  const said: string[] = [];
  let left = true;
  const keeping: Keeping = { said: () => ({ name: "Island", line: "x", more: "The sentence.", presses: ["sign-in"], warn: false }), press() {}, untold: () => left, tell: () => { left = false; return "The sentence."; } };
  const bar = keptBar(el() as any, () => keeping, (w) => said.push(w));
  bar.pause(false, false, false, 1);
  bar.pause(false, false, true, 1000);
  bar.pause(true, false, true, 1000 + PAUSE_MS);
  bar.pause(false, false, true, 5000);
  bar.pause(false, false, true, 5000 + PAUSE_MS - 1);
  expect(said).toEqual([]);
  bar.pause(false, false, true, 5000 + PAUSE_MS);
  bar.pause(false, false, true, 90000);
  bar.pause(false, false, true, 99000);
  expect(said).toEqual(["The sentence."]);
});
