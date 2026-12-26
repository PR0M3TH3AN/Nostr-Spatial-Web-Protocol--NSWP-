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
  expect(raw.get(oldKey(v1))).toBe(page([a]));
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

// A drawing copied here, then finished with words in an older Forge.
const line: Mark = { mode: "surface", pointsMm: [[1, 2, 3], [4, 5, 6]] };
const used = (raw: Map<string, string>) => [...raw].reduce((k, [a, b]) => k + a.length + b.length, 0);
const drafts = (raw: Map<string, string>) => [...raw.keys()].filter((k) => k.includes(":draft:"));

it("shows a comment that an older Forge finished instead of the drawing copied before", () => {
  // Opened at the drawing's version it is a drawing here, at another one a comment without words.
  for (const at of [v1, v2]) {
    const { raw, store } = memory(), d = note(v1, ""), done = { ...d, text: "Lower the porch" };
    raw.set(oldKey(v1), page([], d));
    new Notebook(store, "forge:", at, world);
    const next = note(v1, "", { marks: [line] });
    raw.set(oldKey(v1), page([done], next));
    const book = new Notebook(store, "forge:", v1, world);
    expect([book.saved, book.draft]).toEqual([[done], next]);
    expect(drafts(raw)).toEqual(["forge:comments:v2:" + world + ":draft:" + next.id]);
    const again = new Notebook(store, "forge:", v1, world);
    expect([again.saved, again.draft]).toEqual([[done], next]);
    again.remove(done);
    expect(new Notebook(store, "forge:", v1, world).saved).toEqual([]);
  }
});

it("keeps both when the drawing was drawn on here as well", () => {
  const { raw, store } = memory(), d = note(v1, ""), done = { ...d, text: "Lower the porch" };
  raw.set(oldKey(v1), page([], d));
  new Notebook(store, "forge:", v1, world).append(line, view, "Amber");
  raw.set(oldKey(v1), page([done]));
  const book = new Notebook(store, "forge:", v1, world), drawn = book.draft!;
  expect([book.saved, drawn.marks]).toEqual([[done], [pin, line]]);
  expect(drawn.id).not.toBe(d.id);
  expect(drafts(raw)).toEqual(["forge:comments:v2:" + world + ":draft:" + drawn.id]);
  const again = new Notebook(store, "forge:", v1, world);
  expect([again.saved, again.draft]).toEqual([[done], drawn]);
  const mine = again.save("And the steps"), both = new Notebook(store, "forge:", v1, world);
  expect([new Set(both.saved), both.draft]).toEqual([new Set([mine, done]), null]);
  both.remove(done);
  expect(new Notebook(store, "forge:", v1, world).saved).toEqual([mine]);
});

it("keeps both when the drawing got other words here", () => {
  const { raw, store } = memory(), d = note(v1, "");
  raw.set(oldKey(v1), page([], d));
  new Notebook(store, "forge:", v1, world).save("Here");
  raw.set(oldKey(v1), page([{ ...d, text: "There" }]));
  for (let i = 0; i < 2; i++) expect(words(new Notebook(store, "forge:", v1, world)).sort()).toEqual(["Here", "There"]);
  const book = new Notebook(store, "forge:", v1, world);
  book.remove(book.saved.find((c) => c.text === "Here")!);
  for (let i = 0; i < 2; i++) expect(words(new Notebook(store, "forge:", v1, world))).toEqual(["There"]);
});

it("does the same without room, and twice over", () => {
  for (const more of [false, true]) {
    const { raw, store } = memory(), d = note(v1, ""), done = { ...d, text: "Lower the porch. " + "x".repeat(400) };
    raw.set(oldKey(v1), page([], d));
    const first = new Notebook(store, "forge:", v1, world);
    if (more) first.append(line, view, "Amber");
    raw.set(oldKey(v1), page([done]));
    const marks = more ? [pin, line] : undefined;
    // Not one character more than there is.
    for (let i = 0; i < 2; i++) {
      const book = new Notebook(memory(raw, used(raw)).store, "forge:", v1, world);
      expect([book.saved, book.draft?.marks]).toEqual([[done], marks]);
    }
    expect(drafts(raw)).toHaveLength(more ? 1 : 0);
    const roomy = new Notebook(store, "forge:", v1, world);
    expect([roomy.saved, roomy.draft?.marks]).toEqual([[done], marks]);
    expect(drafts(raw)).toHaveLength(more ? 1 : 0);
    if (more) roomy.undo();
    if (more) roomy.undo();
    const last = new Notebook(store, "forge:", v1, world);
    expect([last.saved, last.draft]).toEqual([[done], null]);
  }
});

it("goes on right after being cut off while it set a drawing apart", () => {
  const { raw, store } = memory(), d = note(v1, "", { marks: [pin, line] }), done = { ...d, marks: [pin], text: "Porch" };
  const key = "forge:comments:v2:" + world + ":";
  raw.set(key + "draft:" + d.id, JSON.stringify(d));
  raw.set(key + d.id, JSON.stringify(done));
  const book = new Notebook(store, "forge:", v1, world);
  expect([book.saved, book.draft!.marks]).toEqual([[done], [pin, line]]);
  // The first copy was still there.
  raw.set(key + "draft:" + d.id, JSON.stringify(d));
  const again = new Notebook(store, "forge:", v1, world);
  expect([again.saved, again.draft?.marks]).toEqual([[done], [pin, line]]);
});

it("deletes an old comment and takes back an old drawing in a full browser", () => {
  for (const copied of [true, false]) {
    const { raw, store } = memory(), a = note(v1, "Keep"), b = note(v1, "Go"), d = note(v1, "");
    raw.set(oldKey(v1), page([a, b], d));
    if (copied) new Notebook(store, "forge:", v1, world);
    const full = () => new Notebook(memory(raw, used(raw)).store, "forge:", v1, world), book = full();
    book.remove(b);
    expect(words(book)).toEqual(["Keep"]);
    const next = full();
    expect([words(next), next.draft]).toEqual([["Keep"], d]);
    next.undo();
    const last = full();
    expect([words(last), last.draft]).toEqual([["Keep"], null]);
    expect(raw.get(oldKey(v1))).toBe(page([a]));
    expect([...raw.keys()].filter((k) => k.endsWith(":carried"))).toEqual([]);
  }
});

it("keeps a deleted one away where its old record can't be changed, or says that it is still here", () => {
  const { raw, store } = memory(), a = note(v1, "Go"), d = note(v1, "");
  raw.set(oldKey(v1), page([a], d));
  let refuse = (key: string) => key.includes(":v1:") || key.endsWith(":carried");
  const stiff = { ...store, get length() { return raw.size; }, setItem: (key: string, value: string) => {
    if (refuse(key)) throw new DOMException("full", "QuotaExceededError");
    store.setItem(key, value);
  } };
  const book = new Notebook(stiff, "forge:", v1, world);
  expect(() => book.remove(a)).toThrow(/still here/);
  expect(() => book.undo()).toThrow(/still here/);
  expect([book.saved, book.draft, book.canRedo]).toEqual([[a], d, false]);
  const same = new Notebook(stiff, "forge:", v1, world);
  expect([same.saved, same.draft]).toEqual([[a], d]);
  // With room for the note.
  refuse = (key) => key.includes(":v1:");
  same.remove(a);
  same.undo();
  const gone = new Notebook(stiff, "forge:", v1, world);
  expect([gone.saved, gone.draft]).toEqual([[], null]);
  // Words written for the drawing later are not what was taken back.
  raw.set(oldKey(v1), page([a, { ...d, text: "Later" }]));
  expect(words(new Notebook(stiff, "forge:", v1, world))).toEqual(["Later"]);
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

it("counts a drawing as unsaved from its first line here until it is saved or taken back, not one it only finds", () => {
  const { store } = memory(), book = new Notebook(store, "forge:", v1, world);
  expect(book.touched).toBe(false);
  book.append(pin, view, "Amber");
  expect(book.touched).toBe(true);
  // The page is opened again: the drawing is still here, and leaving it alone costs nothing.
  const again = new Notebook(store, "forge:", v1, world);
  expect([!!again.draft, again.touched]).toEqual([true, false]);
  again.append(pin, view, "Amber");
  expect(again.touched).toBe(true);
  again.save("A door here");
  expect(again.touched).toBe(false);
  again.append(pin, view, "Amber");
  again.undo();
  expect([again.draft, again.touched]).toEqual([null, false]);
});
