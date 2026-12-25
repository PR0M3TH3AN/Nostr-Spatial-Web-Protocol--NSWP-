// What stands beside the open world's name, asked of My Worlds itself (worlds-page.ts). The words for each state are standing.test.ts's.
import { beforeEach, expect, test, vi } from "vitest";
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
const ready = async (guest = false) => { const page = await open(empty, guest); await page.until(() => /account revisions|Local only/.test(page.line())); return page; };
const line = (page: Awaited<ReturnType<typeof open>>) => { const s = page.f.keeping.said(); return s && [s.name, s.line, s.presses.join(" ")]; };

beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a guest: nothing built, built, and the whole sentence once in this browser", async () => {
  let page = await open(empty, true);
  expect(line(page)).toEqual(["New world", "", ""]);
  expect(page.f.keeping.once()).toBe(false);
  await page.draw(strokes(1));
  expect(line(page)!.slice(1)).toEqual(["Only in this browser", "sign-in"]);
  expect(line(page)![0]).toMatch(/^[A-Z][a-z]+day (morning|afternoon|evening|night)$/);
  expect(page.f.keeping.once()).toBe(true);
  page.f.keeping.once(true);
  expect(page.f.keeping.once()).toBe(false);
  page = await open(empty, true);
  await page.draw(strokes(2));
  expect(page.f.keeping.once()).toBe(false);
}, 30_000);

test("signed in: only here, saved, drawn on since, and back again by undo", async () => {
  const page = await ready();
  await page.draw(strokes(1));
  expect(line(page)!.slice(1)).toEqual(["Only in this browser so far", "save"]);
  const states = new Set<string>();
  await page.press("fg-as", "Island");
  expect(await page.until(() => (states.add(line(page)![1]!), line(page)![1] === "In your account"))).toBe(true);
  expect([...states]).toContain("On its way");
  expect([...states].every((s) => ["Only in this browser so far", "On its way", "In your account"].includes(s))).toBe(true);
  await page.draw(strokes(2));
  expect(line(page)![1]).toMatch(/^In your account as of .+, the rest in this browser$/);
  expect(line(page)![2]).toBe("save");
  page.f.keeping.press("save");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  await page.draw(strokes(1));
  expect(line(page)![1]).toBe("In your account");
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
  expect(page.f.keeping.said()).toMatchObject({ warn: true, presses: ["download", "save"] });
  expect(line(page)![1]).toMatch(/^Not kept since .+ What you built before is safe\.$/);
}, 40_000);

test("a version another device saved: the newer one opens, or this stays as a world of its own", async () => {
  const { Cloud } = await import("../src/cloud.js");
  const page = await ready();
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  const cloud = new Cloud(signer as any), rows = await cloud.index(), recipe = strokes(3);
  await cloud.save({ recipe, info: { world: rows[0]!.world, root: await stateRoot(recipe), name: "Island", seed: 5, parent: rows[0]!.root, date: Date.now() + 1000, thumb: thumbnail([]), count: 3 } } as any, rows);
  await page.press("fg-refresh");
  expect(await page.until(() => line(page)![1] === "Newer on another device")).toBe(true);
  expect(line(page)![2]).toBe("open-newer keep-own");
  page.f.keeping.press("open-newer");
  expect(await page.until(async () => page.root() === await stateRoot(recipe) || page.f.strokes === 3)).toBe(true);
  expect(await page.until(() => line(page)![1] === "In your account")).toBe(true);
  // An older version of this device's own isn't "newer on another device".
  expect(line(page)).toEqual(["Island", "In your account", ""]);
}, 40_000);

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
  expect(page.f.keeping.said().more).toBe("Your BitRelay storage is full. Only public relays have this version.");
  small.raw.set(prefix + "lacking", JSON.stringify([[row.world, "ab".repeat(32), "full"]]));
  expect(page.f.keeping.said().more).toMatch(/^Saved at /);
  for (const text of [null, "{", "{}", '[["a"]]', '[["a","b","full"]]']) expect(readLacking(text)).toEqual([]);
}, 40_000);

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
  const keeping: Keeping = { said: () => ({ name: "Island", line: "x", more: "The sentence.", presses: ["sign-in"], warn: false }), press() {}, once: (now) => { if (now) left = false; return left; } };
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
