/** A press counts where it goes down and comes up on the same key, and the key still means the same (ui/same-press.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepPresses, pressMeans, samePressed } from "../src/ui/same-press.js";

describe("what a key means", () => {
  it("is its words before the first figure or colon", () => {
    expect(pressMeans("Chat: 2 new")).toBe("Chat");
    expect(pressMeans("Notes 2")).toBe(pressMeans("Notes 13"));
    expect(pressMeans("Join  them ")).toBe("Join them");
    expect(pressMeans("3:20")).toBe(pressMeans("3:21"));
  });
  it("and the whole of them where they name a sum", () => {
    expect(pressMeans("Send 20 sats")).not.toBe(pressMeans("Send 200 sats"));
    expect(pressMeans("Buy, $2")).not.toBe(pressMeans("Buy, $20"));
  });
  it("two buttons without a name are told apart by the whole of their words", () => {
    const button = (label: string) => ({ on: {}, id: null, label });
    expect(samePressed(button("1"), button("2"))).toBe(false);
    expect(samePressed(button("Close"), button("Close"))).toBe(true);
  });
});

/** A button of the menu, as far as this reads one. */
const key = (label: string, id?: string) => ({ nodeType: 1, matches: () => true, dataset: { ...(id ? { press: id } : {}), means: label } as Record<string, string>, getAttribute: () => null, textContent: label });
type Key = ReturnType<typeof key>;

describe("in the flat menu", () => {
  let clock = 0;
  let root: EventTarget;
  let page: EventTarget;
  let stop: () => void;
  let pressed: string[];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    root = new EventTarget();
    page = new EventTarget();
    vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
    vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
    stop = keepPresses(root as ShadowRoot);
    pressed = [];
    root.addEventListener("click", (e) => pressed.push(((e as Event & { was: Key }).was).dataset.means!));
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const say = (to: EventTarget, type: string, on: Key | null, more: object) => {
    const e = new Event(type, { cancelable: true });
    Object.assign(e, { was: on, ...more });
    e.composedPath = () => (on ? [on as unknown as EventTarget, root] : [root]);
    to.dispatchEvent(e);
    return e;
  };
  const down = (on: Key | null, pointerId = 1, isPrimary = true) => say(root, "pointerdown", on, { pointerId, isPrimary });
  const up = (pointerId = 1) => say(page, "pointerup", null, { pointerId });
  const click = (on: Key, pointerId: number | undefined = 1, detail = 1) => say(root, "click", on, { pointerId, detail });

  it("a plain press counts, and so does one on a row drawn anew with a new count", () => {
    const a = key("Go inside");
    down(a), up(), click(a);
    down(key("Notes: 2 new", "notes")), up(), click(key("Notes: 3 new", "notes"));
    expect(pressed).toEqual(["Go inside", "Notes: 3 new"]);
  });
  it("one that ends on another key, or began on none, doesn't", () => {
    down(key("Go inside", "one")), up(), click(key("Go beside", "two"));
    down(null), up(), click(key("Go beside", "two"));
    expect(pressed).toEqual([]);
  });
  it("one on the same key with other words doesn't, and the next one does", () => {
    const a = key("Join them", "room");
    down(a);
    a.dataset.means = "Leave now";
    up();
    expect(click(a).defaultPrevented).toBe(true);
    down(a), up(), click(a);
    expect(pressed).toEqual(["Leave now"]);
  });
  it("with a second finger elsewhere the first one's beginning holds", () => {
    const a = key("Join them", "room");
    down(a, 1);
    a.dataset.means = "Leave now";
    down(null, 2, false);
    up(1), click(a, 1);
    expect(pressed).toEqual([]);
  });
  it("a browser that doesn't say whose click it is: the press that just ended", () => {
    const a = key("Join them", "room");
    down(a);
    a.dataset.means = "Leave now";
    up(), click(a, undefined);
    expect(pressed).toEqual([]);
    down(a), up();
    clock += 5000;
    click(a, undefined);
    expect(pressed).toEqual(["Leave now"]);
  });
  it("a click no press came before counts: a script's, a screen reader's", () => {
    click(key("Go inside"), undefined, 0);
    click(key("Go beside"), 7);
    expect(pressed).toEqual(["Go inside", "Go beside"]);
  });
  it("Space goes by the same rule, and one that was somebody else's leaves nothing behind", () => {
    const a = key("Join them", "room");
    say(root, "keydown", a, { key: " " });
    a.dataset.means = "Leave now";
    say(page, "keyup", null, { key: " " });
    click(a, undefined, 0);
    expect(pressed).toEqual([]);
    say(root, "keydown", key("Jump"), { key: " " });
    say(page, "keyup", null, { key: " " });
    vi.runAllTimers();
    click(a, undefined, 0);
    expect(pressed).toEqual(["Leave now"]);
  });
  describe("words typed in one go, as a text expander does it: no turn of the page's own between two keys", () => {
    const box = (more: object = {}) => ({ ...key("Search the songs"), matches: () => false, tagName: "INPUT", ...more });
    const type = (on: Key, of: string) => {
      say(root, "keydown", on, { key: of });
      say(page, "keyup", on, { key: of });
    };
    it("a space in a box is no press: the Enter after it sends the words", () => {
      type(box(), " ");
      click(key("Search"), undefined, 0);
      expect(pressed).toEqual(["Search"]);
    });
    it("nor is one where a page lets words be written in any other element", () => {
      type(box({ tagName: "P", isContentEditable: true }), " ");
      click(key("Search"), undefined, 0);
      expect(pressed).toEqual(["Search"]);
    });
    it("Enter is a press of its own, whatever a space before it was on", () => {
      type(key("Go inside", "one"), " ");
      click(key("Go inside", "one"), undefined, 0);
      type(key("Jump"), " ");
      say(root, "keydown", key("Go beside", "two"), { key: "Enter" });
      click(key("Go beside", "two"), undefined, 0);
      expect(pressed).toEqual(["Go inside", "Go beside"]);
    });
    it("and a space still held then goes by its rule all the same", () => {
      const a = key("Join them", "room");
      say(root, "keydown", a, { key: " " });
      a.dataset.means = "Leave now";
      say(root, "keydown", key("Go beside", "two"), { key: "Enter" });
      click(key("Go beside", "two"), undefined, 0);
      say(page, "keyup", null, { key: "Enter" });
      say(page, "keyup", null, { key: " " });
      click(a, undefined, 0);
      expect(pressed).toEqual(["Go beside"]);
    });
    it("also where that Enter pressed nothing", () => {
      const a = key("Join them", "room");
      say(root, "keydown", a, { key: " " });
      a.dataset.means = "Leave now";
      say(root, "keydown", null, { key: "Enter" });
      say(page, "keyup", null, { key: "Enter" });
      say(page, "keyup", null, { key: " " });
      click(a, undefined, 0);
      expect(pressed).toEqual([]);
    });
  });
  it("Enter held down is one press: its repeats are kept from the button, and from nothing else", () => {
    const a = key("Go inside");
    expect(say(root, "keydown", a, { key: "Enter" }).defaultPrevented).toBe(false);
    expect(say(root, "keydown", a, { key: "Enter", repeat: true }).defaultPrevented).toBe(true);
    expect(say(root, "keydown", null, { key: "Enter", repeat: true }).defaultPrevented).toBe(false);
  });
});
