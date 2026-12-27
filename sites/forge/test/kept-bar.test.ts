// The card beside the world's name, with both versions of a world that was changed on two devices.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keptBar } from "../src/kept-bar.js";
import { standing, type Press, type Standing } from "../src/standing.js";

const heard: Record<string, (e: unknown) => void> = {};
/** As much of an element as the card uses. */
function element() {
  const all = new Map<string, string>(), el: any = {
    children: [] as any[], style: {}, dataset: {}, hidden: false, own: "",
    get textContent() { return el.own + el.children.map((c: any) => c.textContent).join("|"); }, set textContent(t: string) { el.own = t; },
    append: (...of: any[]) => void el.children.push(...of), replaceChildren: (...of: any[]) => { el.children = of; }, querySelectorAll: () => [],
    setAttribute: (k: string, v: string) => void all.set(k, v), removeAttribute: (k: string) => void all.delete(k), toggleAttribute() {}, blur() {},
  };
  return el;
}
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("document", { createElement: element }); vi.stubGlobal("addEventListener", (what: string, f: (e: unknown) => void) => { heard[what] = f; }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const side = (label: string) => ({ label, small: "", picture: () => null as never });
function card() {
  const pressed: Press[] = [], state = { soon: false }, s: Standing = { name: "Harbor", account: true, built: true, kept: true, two: { now: side("a"), other: side("b"), looked: false } };
  const it = keptBar(element(), () => ({ said: () => standing(s), press: (p) => !state.soon && void pressed.push(p), untold: () => false, tell: () => "", picture: () => null }), () => {});
  const presses = () => (it.card as any).children[2].children as { textContent: string; onclick(): void }[];
  it.draw();
  return { s, state, pressed, draw: () => it.draw(), open: () => !it.card.hidden, bar: () => (it.bar as any).onclick(), words: () => presses().map((b) => b.textContent),
    press: (words: string) => presses().find((b) => b.textContent === words)!.onclick(), outside: () => heard.pointerdown!({ composedPath: () => [] }) };
}

it("stays there while they look at the other one, until they choose; a press that came too soon leaves it open", () => {
  const c = card(), two = c.s.two!;
  vi.advanceTimersByTime(1000);
  c.bar();
  expect([c.open(), c.words()]).toEqual([true, ["See the other one", "Go on with the one on screen", "Keep both as two worlds"]]);
  c.press("See the other one");
  // The other one is being opened: for a moment the world says something else.
  c.s.two = undefined; c.s.saved = { at: Date.now(), all: true };
  c.draw();
  expect(c.open()).toBe(false);
  vi.advanceTimersByTime(3000);
  c.s.two = { ...two, looked: true };
  c.draw();
  expect([c.open(), c.words()[0]]).toEqual([true, "Go on with the one on screen"]);
  // Too soon, or beside it: the card stays.
  c.state.soon = true;
  c.press("Go on with the one on screen");
  c.outside();
  expect([c.open(), c.pressed]).toEqual([true, ["see-other"]]);
  c.state.soon = false;
  c.press("Go on with the one on screen");
  expect([c.open(), c.pressed]).toEqual([false, ["see-other", "go-on-this"]]);
});
it("closes by a press on the name, and like any card where nobody compares", () => {
  const c = card();
  c.bar(); c.outside();
  expect(c.open()).toBe(false);
  c.bar(); c.press("See the other one"); vi.advanceTimersByTime(600);
  c.bar();
  c.s.name = "Harbor 2"; c.draw();
  expect(c.open()).toBe(false);
  // The other one couldn't be opened, or another world is there: the card doesn't come up later by itself.
  c.bar(); c.press("See the other one");
  const two = c.s.two;
  c.s.two = undefined; c.draw(); vi.advanceTimersByTime(11_000); c.draw();
  c.s.two = two; c.draw();
  expect(c.open()).toBe(false);
});
