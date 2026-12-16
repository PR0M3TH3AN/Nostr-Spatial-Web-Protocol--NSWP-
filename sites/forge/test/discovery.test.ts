import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { catalog, publisher } from "../src/doors.js";
import { listed, results, scan } from "../src/discovery.js";
import { defaults, signs } from "../src/signs.js";
import { Circuits } from "../src/circuits.js";
import { studio } from "../src/voxel/studio.js";
import { stateRoot, newRecipe } from "../src/voxel/recipe.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { Library } from "../src/library.js";
const sign = { ...defaults, id: "123456abcdef", next: "Open", action: "toggle" as const };
it("verifies and ranks signed posts, keeps revisions distinct by creator, and isolates travel", async () => {
  const events = catalog.map((r) =>
    JSON.parse(readFileSync(new URL("../door/posts/" + r.post + ".json", import.meta.url), "utf8")),
  );
  const rows = await scan(
    [...events, events[0], { ...events[0], created_at: events[0].created_at + 1 }],
    catalog,
    () => true,
  );
  expect(rows.length).toBe(catalog.length);
  expect(rows.every((r) => r.door?.post === r.post)).toBe(true);
  expect((await scan(events, [], () => true)).every((r) => !r.door)).toBe(true);
  const older = rows[0],
    newer = { ...older, date: older.date + 1, name: "New", door: undefined, post: "b".repeat(64) };
  const other = { ...older, author: "a".repeat(64), door: undefined };
  const all = [...rows, other, newer];
  expect(results(all, "Official", null, "New", "")[0]).toBe(newer);
  expect(results(all, "Community", null, "", "").length).toBe(rows.length + 1);
  expect(results(all, "My posts", other.author, "", "")).toEqual([other]);
  expect(results(all, "My posts", null, "", "")).toEqual([]);
  expect(results(all, "Official", publisher, "", "Doors").length).toBe(rows.length - 1);
  expect(results(listed(), "Community", null, "#forge woodland", "Orchard").map(r => r.name).sort())
    .toEqual(["Woodland", "Woodland Dive"]);
  expect(results(all, "Community", null, "", "", (r) => (r === older ? 5 : r === other ? 4 : 0))[0]).toBe(other);
});
it("rejects malformed panels, free URLs, duplicate ids and excessive atlas use", () => {
  for (const update of [
    { action: "run" },
    { id: "" },
    { font: "url(x)" },
    { action: "level", level: "https://bad" },
    { width: 0 },
    { text: "x".repeat(97) },
    { channel: 17 },
    { color: -1 },
  ]) {
    expect(() => signs([{ ...sign, ...update } as typeof sign])).toThrow();
  }
  expect(() => signs([sign, sign])).toThrow();
  expect(() => signs(Array(17).fill(sign))).toThrow();
});
it("preserves the scene through co-op, triggers the pinned Director, then restores it", async () => {
  const base = { ...newRecipe(1), studio: studio() },
    next = { ...base.studio, signs: [sign] };
  const r = applyEdit(base, difference(base.studio, next));
  const root = await stateRoot(r);
  expect(r.studio?.signs).toEqual([sign]);
  const logic = new Circuits();
  logic.configure([sign]);
  const events: unknown[] = [];
  logic.onSignal((event) => events.push(event));
  logic.press(sign);
  expect(logic.active(1)).toBe(true);
  expect(logic.active(2)).toBe(false);
  expect(events).toEqual([{ source: sign.id, action: "toggle", channel: 1, on: true }]);
  logic.press(sign);
  expect(logic.active(1)).toBe(false);
  logic.send(1, true);
  expect(logic.active(1)).toBe(true);
  logic.reset();
  expect(logic.active(1)).toBe(false);
  expect(await stateRoot(r)).toBe(root);
  expect(applyEdit(r, difference(next, base.studio))).toEqual(base);
});
it("recovers a guest draft only once and only in the original namespace", async () => {
  const r = { ...newRecipe(4), studio: { ...studio(), signs: [sign] } },
    root = await stateRoot(r);
  const map = new Map([
    ["forge:last", root],
    ["forge:" + root, JSON.stringify(r)],
  ]);
  const store = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  const lib = new Library(store, null);
  await lib.recoverDraft();
  await lib.recoverDraft();
  expect(lib.list()).toHaveLength(1);
  expect((await lib.get(lib.list()[0]))?.recipe).toEqual(r);
  expect(new Library(store, publisher).list()).toEqual([]);
});
