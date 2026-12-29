import { beforeEach, expect, it, vi } from "vitest";

// The page's own order of listeners: the panel's is put on as its file is read, the level's afterwards.
const page = vi.hoisted(() => { const page = new EventTarget(); vi.stubGlobal("addEventListener", page.addEventListener.bind(page)); return page; });
const { keysGoTo } = await import("../src/library-keys.js");

const heard: string[] = [], close = vi.fn(), tab = vi.fn((_: boolean, inside: boolean) => !inside);
for (const early of [true, false]) page.addEventListener("keydown", (e) => heard.push((e as KeyboardEvent).key), early);
page.addEventListener("keyup", (e) => heard.push("up " + (e as KeyboardEvent).key));
const press = (key: string, more = {}, kind = "keydown") => { const e = Object.assign(new Event(kind, { cancelable: true }), { key, shiftKey: false, isComposing: false, ...more }); page.dispatchEvent(e); return e; };
beforeEach(() => { heard.length = 0; vi.clearAllMocks(); keysGoTo({ close, has: (e) => (e as { inside?: boolean } & Event).inside === true, tab }); });

it("keeps every key from the level behind the open Library, also with nothing in it focused", () => {
  for (const key of ["c", "z", "w", "v", "Delete", "`", " ", "ArrowLeft"]) for (const inside of [true, false]) expect(press(key, { inside }).defaultPrevented).toBe(false);
  expect(heard).toEqual([]);
  // A key that was held as it opened is let go.
  press("w", {}, "keyup");
  expect(heard).toEqual(["up w"]);
});

it("closes with Escape, from the search and from outside, but not while a word is being put together", () => {
  press("Escape", { inside: true, isComposing: true });
  expect(close).not.toHaveBeenCalled();
  for (const inside of [true, false]) expect(press("Escape", { inside }).defaultPrevented).toBe(true);
  expect(close).toHaveBeenCalledTimes(2);
  expect(heard).toEqual([]);
});

it("brings Tab into the panel, and gives the keys back once it is closed", () => {
  expect(press("Tab", { inside: false }).defaultPrevented).toBe(true);
  expect(press("Tab", { inside: true, shiftKey: true }).defaultPrevented).toBe(false);
  expect(tab.mock.calls).toEqual([[false, false], [true, true]]);
  keysGoTo();
  press("c");
  expect(heard).toEqual(["c", "c"]);
});
