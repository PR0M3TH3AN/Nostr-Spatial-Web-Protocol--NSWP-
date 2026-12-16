import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { keysKept } from "../src/ui/bar-keys.js";
import type { PlacedIn } from "../src/ui/rows-kept.js";

/**
 * The bar's keys across a redraw (ui/bar-keys.ts, used by ui/hud.ts). A press of the pointer was already safe:
 * drawing is held while one is being made (`pressing` in hud.ts). What was not: the key a visitor had reached with
 * Tab, and the key a controller or the wheel had chosen ("bar-next", then "bar-choose"), were each a button thrown
 * away at the bar's next change, so their next press did nothing (Performance, 2026-12-16).
 *
 * Stand-ins, as rows-kept.test.ts has them. A key is a stand-in button; the bar is a stand-in parent that does what
 * a browser does with the keys' focus: a button taken out of the page, or taken out and put back somewhere else,
 * loses it. Focus follows the element, so a key that is the same element, never taken out, keeps it: that is what
 * these check, by the element's identity and the bar's record of what it touched.
 */
interface Slot {
  key: string;
  label: string;
  on: boolean | null;
  /** What a press of it does: told the slot's label, as hud.ts's `press` is given the item. */
  act?: string;
}
class Key {
  label = "";
  pressed: string | null = null;
  /** Each time it was changed to show something. */
  patched = 0;
  constructor(
    readonly key: string,
    private readonly now: () => Slot | undefined,
    private readonly pressed_: string[],
  ) {}
  /** A press: acts on what the key is now (hud.ts reads `barKeys.now(key)` at the press). */
  click() {
    const s = this.now();
    if (s) this.pressed_.push(s.act ?? s.label);
  }
}
class Bar implements PlacedIn<Key> {
  childNodes: Key[] = [];
  /** The key that has the keys (`document.activeElement`), or null. */
  focused: Key | null = null;
  touched = new Set<Key>();
  insertBefore(node: Key, before: Key | null) {
    const from = this.childNodes.indexOf(node);
    if (from !== -1) this.take(from);
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at === -1 ? this.childNodes.length : at, 0, node);
    this.touched.add(node);
  }
  removeChild(node: Key) {
    this.take(this.childNodes.indexOf(node));
  }
  private take(i: number) {
    const [node] = this.childNodes.splice(i, 1);
    this.touched.add(node!);
    // As a browser does: a focused element taken out of the page takes the keys with it, to nowhere.
    if (node === this.focused) this.focused = null;
  }
  /** What the bar did before: every key made anew and the bar emptied (`hotbar.replaceChildren`). */
  replaceChildren(...keys: Key[]) {
    for (const k of [...this.childNodes]) this.removeChild(k);
    for (const k of keys) this.insertBefore(k, null);
  }
}

/** The bar, as hud.ts draws it: the keys by id, each patched to show its slot; the chosen key let go only if it went. */
const drawn = () => {
  const bar = new Bar();
  const pressed: string[] = [];
  const kept = keysKept<Slot, Key>(
    (s) => s.key,
    (key) => new Key(key, () => kept.now(key), pressed),
    (k, s) => {
      k.label = s.label;
      k.pressed = s.on === null ? null : String(s.on);
      k.patched++;
    },
  );
  let choice: Key | undefined;
  return {
    bar,
    pressed,
    kept,
    draw(slots: Slot[]) {
      kept.lay(bar, slots);
      if (choice && !kept.holds(choice)) choice = undefined;
    },
    /** "bar-next" as far as the key at `i`. */
    choose(i: number) {
      choice = bar.childNodes[i];
    },
    /** "bar-choose": the chosen key, if it is still on the bar, is pressed. */
    chosen() {
      const b = choice;
      choice = undefined;
      if (b && bar.childNodes.includes(b)) b.click();
    },
  };
};
const keys = (...labels: string[]): Slot[] => labels.map((label) => ({ key: label, label, on: null }));
const LEAD = keys("Enter VR", "Home", "Chat", "Mic");

describe("the bar's keys across a redraw", () => {
  it("drawn as before (every key anew, the bar emptied): the focused key is gone, and focus with it", () => {
    const bar = new Bar();
    const make = () => LEAD.map((s) => new Key(s.key, () => s, []));
    bar.replaceChildren(...make());
    bar.focused = bar.childNodes[0]!;
    bar.replaceChildren(...make());
    expect(bar.focused).toBe(null);
  });

  it("another key changes, comes, goes or moves: an unchanged key is the same element, never taken out, and keeps focus", () => {
    const d = drawn();
    d.draw(LEAD);
    const enter = d.bar.childNodes[0]!;
    d.bar.focused = enter;
    d.bar.touched.clear();
    // Another key's words change (a toggle's), one is added at the end, one at the head (Fire, taken in hand).
    d.draw([...keys("Enter VR", "Home", "Chat"), { key: "Mic", label: "Mic, on", on: true }]);
    d.draw([...LEAD, ...keys("Wave")]);
    d.draw([...keys("Fire"), ...LEAD, ...keys("Wave")]);
    // One goes; then two others change places.
    d.draw([...keys("Fire"), ...LEAD]);
    d.draw(keys("Fire", "Enter VR", "Chat", "Home", "Mic"));
    expect(d.bar.childNodes[1]).toBe(enter);
    expect(d.bar.touched.has(enter)).toBe(false);
    expect(d.bar.focused).toBe(enter);
    expect(d.bar.childNodes.map((k) => k.label)).toEqual(["Fire", "Enter VR", "Chat", "Home", "Mic"]);
  });

  it("a key changes place: only it is moved, and it is still the same element", () => {
    const d = drawn();
    d.draw(keys("a", "b", "c", "d"));
    const [a, b, c, dd] = d.bar.childNodes;
    d.bar.touched.clear();
    d.draw(keys("a", "c", "b", "d"));
    expect(d.bar.childNodes).toEqual([a, c, b, dd]);
    expect(d.bar.touched.size).toBe(1);
  });

  it("chosen with bar-next, the bar's words change, then bar-choose: the key chosen is pressed", () => {
    const d = drawn();
    d.draw(LEAD);
    d.choose(0);
    d.draw([...keys("Enter VR", "Home", "Chat"), { key: "Mic", label: "Mic, on", on: true }]);
    d.chosen();
    expect(d.pressed).toEqual(["Enter VR"]);
  });

  it("chosen, and the key chosen goes from the bar: bar-choose presses nothing", () => {
    const d = drawn();
    d.draw(LEAD);
    d.choose(3);
    d.draw(keys("Enter VR", "Home", "Chat"));
    d.chosen();
    expect(d.pressed).toEqual([]);
  });

  it("a key's words or pressed state change: shown on the same element, and its press acts on what it is now", () => {
    const d = drawn();
    d.draw([{ key: "mic", label: "Mic", on: false, act: "mic: on" }]);
    const mic = d.bar.childNodes[0]!;
    d.draw([{ key: "mic", label: "Mic, on", on: true, act: "mic: off" }]);
    expect(d.bar.childNodes[0]).toBe(mic);
    expect(mic.label).toBe("Mic, on");
    expect(mic.pressed).toBe("true");
    mic.click();
    expect(d.pressed).toEqual(["mic: off"]);
    // A world's key with no pressed state of its own any more: none said.
    d.draw([{ key: "mic", label: "Mic", on: null }]);
    expect(mic.pressed).toBe(null);
  });

  it("two keys with one id are two elements; a key that went and comes back is made anew", () => {
    const d = drawn();
    d.draw(keys("same", "same"));
    const [x, y] = d.bar.childNodes;
    expect(x).not.toBe(y);
    d.draw(keys("same", "same"));
    expect(d.bar.childNodes).toEqual([x, y]);
    d.draw([]);
    d.draw(keys("same"));
    expect(d.bar.childNodes[0]).not.toBe(x);
  });
});

describe("hud.ts draws its bar this way", () => {
  const hud = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/ui/hud.ts"), "utf8");
  it("lays the keys by id, never empties the bar, and a key's press reads what the key is at the press", () => {
    expect(hud).not.toContain("hotbar.replaceChildren(");
    expect(hud).toContain("barKeys.lay(hotbar, slots);");
    expect(hud).toContain("const s = barKeys.now(key);");
  });
  it("lets go of the chosen key only when it has gone from the bar", () => {
    expect(hud).toContain("if (choice && !barKeys.holds(choice)) clearChoice();");
    const bar = hud.slice(hud.indexOf("if (barNow !== barDrawn) {"), hud.indexOf("barKeys.lay(hotbar, slots);"));
    expect(bar).not.toContain("clearChoice()");
  });
  it("draws nothing after it is taken down: a redraw queued in the last 16 ms is let go (`drawSoon`)", () => {
    const remove = hud.slice(hud.indexOf("    remove() {"), hud.indexOf("removeEventListener(\"keydown\", onKey);"));
    expect(remove).toContain("clearTimeout(framed);");
  });
});
