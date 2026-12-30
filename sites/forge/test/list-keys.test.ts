import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forField, keepsKeys, letGo } from "../src/list-keys.js";

// What the browser gives a field, as far as the helper goes.
class El extends EventTarget {
  dataset: Record<string, string> = {}; isContentEditable = false; opened = false; gone = 0;
  constructor(public tag: string) { super(); }
  matches(q: string) { if (q === ":open") return this.opened; return q.split(",").includes(this.tag); }
  closest(q: string) { return this.matches(q) ? this : null; }
  blur() { this.gone++; this.dispatchEvent(new Event("blur")); }
}
beforeEach(() => { vi.stubGlobal("HTMLElement", El); });
afterEach(() => { vi.unstubAllGlobals(); });
const key = (at: El, code: string, more = {}) => ({ code, ctrlKey: false, metaKey: false, composedPath: () => [at], ...more }) as unknown as KeyboardEvent;
const list = (id = "finish") => { const l = new El("select"); l.dataset.id = id; return letGo(l as unknown as HTMLSelectElement) as unknown as El; };

it("lets go of the keyboard once something is chosen with the mouse, before the panel hears of it", () => {
  const l = list(), order: string[] = [];
  l.addEventListener("blur", () => order.push("let go"));
  l.addEventListener("change", () => order.push("told"));
  l.dispatchEvent(new Event("pointerdown"));
  // Drawn anew, a panel doesn't give it the keyboard back.
  expect(keepsKeys(l as unknown as Element)).toBeUndefined();
  l.dispatchEvent(new Event("change"));
  expect(order).toEqual(["let go", "told"]);
});

it("keeps the keyboard in a list that is worked with it", () => {
  const l = list();
  l.dispatchEvent(new Event("change"));
  expect(l.gone).toBe(0);
  expect(keepsKeys(l as unknown as Element)).toBe("finish");
  for (const code of ["ArrowDown", "Home", "Enter", "KeyI"]) expect(forField(key(l, code)), code).toBe(true);
  // Undo is no list's key.
  expect(forField(key(l, "KeyZ", { ctrlKey: true }))).toBe(false);
  expect(l.gone).toBe(0);
});

it("lets go of a list that was shut with the choice it had, at the next key for a tool", () => {
  const l = list();
  l.dispatchEvent(new Event("pointerdown"));
  l.opened = true;
  expect(forField(key(l, "KeyB"))).toBe(true);
  l.opened = false;
  expect(forField(key(l, "KeyB"))).toBe(false);
  expect(l.gone).toBe(1);
});

it("leaves every key to a field somebody types in", () => {
  for (const tag of ["input", "textarea", "[role=textbox]"]) expect(forField(key(new El(tag), "KeyZ", { ctrlKey: true })), tag).toBe(true);
  expect(forField(key(new El("button"), "KeyB"))).toBe(false);
});

it("leaves letters to a pressed list where the browser can't tell whether it is open", () => {
  const l = list(), is = l.matches.bind(l);
  l.matches = (q) => { if (q === ":open") throw new SyntaxError(q); return is(q); };
  l.dispatchEvent(new Event("pointerdown"));
  expect(forField(key(l, "KeyI"))).toBe(true);
  expect(forField(key(l, "KeyZ", { ctrlKey: true }))).toBe(false);
  expect(l.gone).toBe(0);
});
