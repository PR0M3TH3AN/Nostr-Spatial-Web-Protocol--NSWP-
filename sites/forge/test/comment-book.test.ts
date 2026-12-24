import { expect, it } from "vitest";
import * as T from "three";
import { Notebook, room, versionWords } from "../src/comment-book.js";
import { DRAWING_ONLY, viewpoint, type Comment, type Mark } from "../src/comments.js";
import { memory } from "./device-memory.js";

const world = "b".repeat(24), v1 = "1".repeat(64), v2 = "2".repeat(64), v3 = "3".repeat(64);
const view = viewpoint(new T.Group(), new T.PerspectiveCamera(), true);
const pin: Mark = { mode: "surface", pointsMm: [[12, 55, 197]] };
let n = 0;
const note = (root: string, text: string, more: Partial<Comment> = {}): Comment => ({
  id: (++n).toString(16).padStart(24, "0"), root, world, created: 1_760_000_000_000 + n * 1000, ink: "Amber", weight: 1, view, marks: [pin], text, ...more,
});
const oldKey = (root: string, w: string | null = world) => "forge:comments:v1:" + (w ?? "local") + ":" + root;
const page = (saved: Comment[], draft: Comment | null = null) => JSON.stringify({ draft, saved });
const words = (b: Notebook) => b.saved.map((c) => c.text);

it("carries the comments of every version over, newest first, and leaves the old records as they are", () => {
  const { raw, store } = memory();
  const a = note(v1, "Porch"), b = note(v2, "Pond"), open = note(v3, "", { marks: [pin, pin] }), begun = note(v1, "");
  raw.set(oldKey(v1), page([a], begun));
  raw.set(oldKey(v2), page([b]));
  raw.set(oldKey(v3), page([], open));
  // Nobody else's.
  raw.set(oldKey(v1, "c".repeat(24)), page([note(v1, "Another world", { world: "c".repeat(24) })]));
  raw.set("forge:user:alice:comments:v1:" + world + ":" + v1, page([note(v1, "Alice's")]));
  const before = new Map(raw), book = new Notebook(store, "forge:", v3, world);
  // The drawing of this version goes on. One left in another version stands in the list.
  expect(book.draft).toEqual(open);
  expect(words(book)).toEqual([DRAWING_ONLY, "Pond", "Porch"]);
  expect(book.saved[2]).toEqual(a);
  for (const [k, v] of before) expect(raw.get(k)).toBe(v);
  // They stand under the world now, and a second look finds the same.
  expect(raw.get("forge:comments:v2:" + world + ":" + a.id)).toBe(JSON.stringify(a));
  const again = new Notebook(store, "forge:", v1, world);
  expect([words(again), again.draft]).toEqual([words(book), open]);
});

it("shows one comment found in two versions once, and two different ones under one id both", () => {
  const { raw, store } = memory();
  const local = note(v1, "Made before the first save", { world: null });
  raw.set(oldKey(v1, null), page([local]));
  // The same drawing, saved: a tab wrote it again under the new place.
  const first = new Notebook(store, "forge:", v1, world);
  expect(words(first)).toEqual([local.text]);
  raw.set(oldKey(v2, null), page([]));
  expect(words(new Notebook(store, "forge:", v2, world, { versions: [v1] }))).toEqual([local.text]);

  const a = note(v1, "One"), b = note(v2, "Two", { id: a.id });
  raw.set(oldKey(v1), page([a]));
  raw.set(oldKey(v2), page([b]));
  const book = new Notebook(store, "forge:", v2, world, { versions: [v1] });
  expect(words(book).sort()).toEqual([local.text, "One", "Two"].sort());
  expect(new Set(book.saved.map((c) => c.id)).size).toBe(3);
  expect(new Notebook(store, "forge:", v1, world).saved).toEqual(book.saved);
});

it("keeps a deleted comment and a taken back drawing away, and touches nothing else in the old record", () => {
  const { raw, store } = memory();
  const a = note(v1, "Keep"), b = note(v1, "Go"), d = note(v1, "");
  raw.set(oldKey(v1), page([a, b], d));
  const book = new Notebook(store, "forge:", v1, world);
  book.undo();
  book.remove(b);
  const again = new Notebook(store, "forge:", v1, world);
  expect([words(again), again.draft]).toEqual([["Keep"], null]);
  // Deleted from this device means from the old place too.
  expect(raw.get(oldKey(v1))).toBe(page([a], d));
  expect([...raw.values()].join()).not.toContain('"Go"');
  // One that was finished here and deleted right away.
  raw.set(oldKey(v2), page([], note(v2, "")));
  const c = new Notebook(store, "forge:", v2, world);
  c.remove(c.save("Done"));
  const last = new Notebook(store, "forge:", v2, world);
  expect([words(last), last.draft]).toEqual([["Keep"], null]);
});

it("carries over more than one old record could hold, and refuses a new one in words before anything is lost", () => {
  const { raw, store } = memory();
  const versions = Array.from({ length: 8 }, (_, i) => String(i + 1).repeat(64));
  for (const r of versions) raw.set(oldKey(r), page(Array.from({ length: 32 }, (_, i) => note(r, "Note " + i))));
  const book = new Notebook(store, "forge:", v1, world);
  expect(book.saved).toHaveLength(256);
  expect(256).toBeGreaterThan(room.saved);
  book.append(pin, view, "Amber");
  expect(() => book.save("One more")).toThrow(/no room/);
  const again = new Notebook(store, "forge:", v1, world);
  expect(again.draft).toEqual(book.draft);
  expect(again.saved).toHaveLength(256);
  for (const c of again.saved.slice(0, 57)) again.remove(c);
  again.save("One more");
  expect(words(new Notebook(store, "forge:", v1, world))[0]).toBe("One more");
});

it("shows old comments from their old place where the browser has no room for a copy", () => {
  const { raw } = memory();
  raw.set(oldKey(v1), page([note(v1, "Porch"), note(v1, "Pond")], note(v1, "")));
  const full = memory(raw, [...raw].reduce((k, [a, b]) => k + a.length + b.length, 0));
  const book = new Notebook(full.store, "forge:", v1, world);
  expect(words(book).sort()).toEqual(["Pond", "Porch"]);
  expect(book.draft).not.toBeNull();
  expect(raw.size).toBe(1);
  // With room again they are carried over.
  new Notebook(memory(raw).store, "forge:", v2, world);
  expect(raw.size).toBeGreaterThan(3);
});

it("leaves damaged records untouched and shows the rest", () => {
  const { raw, store } = memory();
  const bad = ["not json", page([note(v2, "Wrong version")]), page([{ ...note(v3, "x"), marks: [] }])];
  raw.set(oldKey("4".repeat(64)), bad[0]);
  raw.set(oldKey(v3), bad[1]);
  raw.set(oldKey("5".repeat(64)), bad[2]);
  raw.set("forge:comments:v2:" + world + ":" + "9".repeat(24), "{");
  raw.set(oldKey(v1), page([note(v1, "Fine")]));
  const book = new Notebook(store, "forge:", v1, world);
  expect([words(book), book.unread]).toEqual([["Fine"], 4]);
  book.append(pin, view, "Amber");
  book.save("New");
  for (const c of book.saved) book.remove(c);
  expect([raw.get(oldKey("4".repeat(64))), raw.get(oldKey(v3)), raw.get(oldKey("5".repeat(64)))]).toEqual(bad);
  expect(raw.get("forge:comments:v2:" + world + ":" + "9".repeat(24))).toBe("{");
});

it("keeps an unsaved world's comments through its versions, and takes them along when it is saved", () => {
  const { store } = memory();
  const first = new Notebook(store, "forge:", v1, null);
  first.append(pin, view, "Amber");
  first.save("Before any save");
  // The page notes the version it ends at; the next visit opens that one.
  first.seen(v2);
  const next = new Notebook(store, "forge:", v2, null);
  expect(words(next)).toEqual(["Before any save"]);
  expect(words(new Notebook(store, "forge:", v3, null))).toEqual([]);
  // Edited once more and saved in the same page: the place is handed on.
  const saved = new Notebook(store, "forge:", v3, world, { shelf: next.shelf });
  expect(words(saved)).toEqual(["Before any save"]);
  expect(words(new Notebook(store, "forge:", "4".repeat(64), world))).toEqual(["Before any save"]);
  saved.remove(saved.saved[0]);
  expect(words(new Notebook(store, "forge:", v3, world, { shelf: next.shelf }))).toEqual([]);
  expect(words(new Notebook(store, "forge:", v2, null))).toEqual([]);
});

it("says quietly on which version a comment was made", () => {
  const all = [{ root: v1, date: Date.UTC(2026, 11, 20) }, { root: v2, date: Date.UTC(2026, 11, 22) }], c = { root: v1 };
  expect(versionWords(c, v1, all)).toBe("");
  expect(versionWords(c, v2, all)).toMatch(/^Made on an earlier version · /);
  expect(versionWords(c, v3, all)).toMatch(/earlier version · /);
  expect(versionWords({ root: v2 }, v1, all)).toMatch(/a later version/);
  expect(versionWords(c, v3)).toBe("Made on an earlier version");
  expect(versionWords({ root: v3 }, v1, all)).toBe("Made on another version");
});
