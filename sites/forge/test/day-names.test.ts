import { expect, test } from "vitest";
import { begunAt, begunText, dayName, whole, writeDrawing } from "../src/day-names.js";
import { begunBefore, Library } from "../src/library.js";
import { studio } from "../src/voxel/studio.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30).getTime(), none = () => false;

test("a world nobody named is called by its day and time of day", () => {
  expect([5, 11, 12, 16, 17, 21, 22].map((h) => dayName(at(31, h), none))).toEqual(["Thursday morning", "Thursday morning", "Thursday afternoon",
    "Thursday afternoon", "Thursday evening", "Thursday evening", "Thursday night"]);
  // One in the morning on New Year's Day is still that night.
  expect(dayName(new Date(2027, 0, 1, 1).getTime(), none)).toBe("Thursday night");
});

test("the second of a name says its date, and more on that day are counted", () => {
  const names: string[] = [];
  for (let i = 0; i < 4; i++) names.push(dayName(at(31, 19), (n) => names.includes(n)));
  expect(names).toEqual(["Thursday evening", "Thursday evening, 31 December", "Thursday evening 2, 31 December", "Thursday evening 3, 31 December"]);
  expect(dayName(new Date(2027, 0, 1, 1).getTime(), (n) => n === "Thursday night")).toBe("Thursday night, 31 December");
  expect(names.map(whole)).toEqual([names[0], names[1], "Thursday evening\u00a02, 31 December", "Thursday evening\u00a03, 31 December"]);
  // The longest one fits a world's name.
  expect("Wednesday afternoon 99, 30 September".length).toBeLessThanOrEqual(36);
});

test("the day belongs to one drawing alone", () => {
  const root = "a".repeat(64);
  expect(begunAt(begunText(at(31, 19), root), root)).toBe(at(31, 19));
  for (const text of [null, "", "7", "null", "{}", "[1]", begunText(at(31, 19), "b".repeat(64)), JSON.stringify(["x", root]), JSON.stringify([-1, root])]) expect(begunAt(text, root)).toBeUndefined();
});

test("a drawing found again is named by the day it was begun, not the day it was found", async () => {
  const r = newRecipe(5), root = await stateRoot(r), map = new Map([["forge:last", root], ["forge:" + root, JSON.stringify(r)], ["forge:begun", begunText(at(31, 19), root)]]);
  const lib = new Library({ getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } }, null);
  await lib.recoverDraft();
  expect(lib.list().map((x) => x.name)).toEqual(["Thursday evening"]);
  // It has an entry now, so nothing is kept beside it any more.
  expect(map.get("forge:begun")).toBe("");
});

test("a ground shaped without a single stroke keeps its day over a reload, and its place in the list", async () => {
  const own = newRecipe(5), sky = normalize({ ...own, studio: { ...studio(), lights: [{ x: 0, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] } }), flat = normalize({ ...newRecipe(1), terrain: { ...own.terrain, heightMm: 0 } });
  for (const r of [own, sky]) {
    const map = new Map<string, string>(), root = await stateRoot(r);
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, async write(_: string, all: [string, string][]) { for (const [k, v] of all) map.set(k, v); } };
    await writeDrawing(store, "forge:", root, JSON.stringify(r), at(31, 19));
    // Opened again, and written down again as it stands.
    const day = begunBefore(store, "forge:", root, r);
    expect(day).toBe(at(31, 19));
    await writeDrawing(store, "forge:", root, JSON.stringify(r), day);
    const lib = new Library({ getItem: store.getItem, setItem: store.setItem }, null);
    await lib.recoverDraft();
    expect(lib.list().map((x) => x.name)).toEqual(["Thursday evening"]);
  }
  // Everything undone: the next one begins on the empty map, on its own day.
  const root = await stateRoot(flat), text = begunText(at(31, 19), root);
  expect(begunBefore({ getItem: () => text }, "forge:", root, flat)).toBeUndefined();
});

test("the day goes with its drawing: not to the next one, nor to an account that signs in later", async () => {
  const map = new Map<string, string>(), store = { getItem: (k: string) => map.get(k) ?? null, async write(_: string, all: [string, string][]) { for (const [k, v] of all) map.set(k, v); } };
  const [a, b] = ["a".repeat(64), "b".repeat(64)], mine = "forge:user:" + "c".repeat(64) + ":";
  await writeDrawing(store, "forge:", a, "{}");
  expect(map.has("forge:begun")).toBe(false);
  await writeDrawing(store, "forge:", a, "{}", at(31, 19));
  expect([begunAt(map.get("forge:begun")!, a), store.getItem(mine + "begun")]).toEqual([at(31, 19), null]);
  await writeDrawing(store, "forge:", b, "{}");
  expect([map.get("forge:last"), map.get("forge:begun")]).toEqual([b, ""]);
});

test("a full device loses the day before it loses the drawing", async () => {
  const root = "a".repeat(64), map = new Map<string, string>();
  const store = { getItem: () => null, async write(_: string, all: [string, string][]) { if (all.length > 2) throw new DOMException("full", "QuotaExceededError"); for (const [k, v] of all) map.set(k, v); } };
  await writeDrawing(store, "forge:", root, "{}", at(31, 19));
  expect([...map]).toEqual([["forge:" + root, "{}"], ["forge:last", root]]);
  // And one without room for the drawing itself says so.
  await expect(writeDrawing({ getItem: () => null, write: async () => { throw Error("full"); } }, "forge:", root, "{}", 1)).rejects.toThrow("full");
});
