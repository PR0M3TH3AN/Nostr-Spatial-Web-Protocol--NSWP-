// Pressing what is in hand (item-controls.ts): a tap is the item's first press, sent where it was pressed.
import { tellReplies } from "../src/replies-up.js";
import * as THREE from "three";
import { MEANING_TABLE } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addItemControls, TAP_MS, LAMP_WARMING } from "../src/item-controls.js";
import { resetForm } from "../src/form.js";
import { usesThings } from "../src/means.js";
import { DEFAULT_THEME } from "../src/ui/theme.js";
import type { Play } from "../src/play.js";
import type { Controls, UiAction } from "../src/ui/model.js";

const set = (does: { use: string; second: string } | null, presenting = false) => {
  const actions = new Map<string, UiAction>();
  const said: string[] = [];
  const used: (THREE.Vector3 | undefined)[] = [];
  let seconds = 0;
  const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), say: (t: string) => void said.push(t), signal: () => {}, onSignal: () => () => {}, setHeldSide: () => {}, theme: DEFAULT_THEME } as unknown as Controls;
  const play = { does, use: (toward?: THREE.Vector3) => void used.push(toward), second: () => void seconds++ } as unknown as Play;
  const sights: boolean[] = [];
  const item = addItemControls(controls, { play: () => play, holdingHand: () => 1, sight: (on) => void sights.push(on), presenting: () => presenting });
  return { item, actions, said, used, seconds: () => seconds, sights };
};
const ray = { origin: new THREE.Vector3(0, 1.6, 0), direction: new THREE.Vector3(0, 0, -1) };
// The device: a desk with a mouse unless a test says it is a touch screen.
const asDesk = () => vi.stubGlobal("matchMedia", (q: string) => ({ matches: /fine/.test(q) }));
const asTouch = () => vi.stubGlobal("matchMedia", (q: string) => ({ matches: /coarse/.test(q) }));
beforeEach(() => {
  resetForm();
  asDesk();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetForm();
});

describe("a press on the view, with something in hand that does something", () => {
  it("is its first press when it is a tap, and goes where they tapped", () => {
    const s = set({ use: "Fire", second: "Reload" });
    expect(s.item.tap(ray, 80)).toBe(true);
    expect(s.used.length).toBe(1);
    // Out along the way they pressed, from where the press was.
    expect(s.used[0]!.z).toBeLessThan(-10);
    expect(s.used[0]!.y).toBeCloseTo(1.6, 3);
  });

  it("is never a touch: on a touch screen a tap walks, and the first press is under the thumb", () => {
    const s = set({ use: "Fire", second: "Reload" });
    expect(s.item.tap(ray, 80, "touch")).toBe(false);
    expect(s.item.tap(ray, 80, "mouse")).toBe(true);
    expect(s.used.length).toBe(1);
    s.item.dispose();
  });

  it("is not, when it is held: that is still how they walk", () => {
    const s = set({ use: "Fire", second: "Reload" });
    expect(s.item.tap(ray, TAP_MS)).toBe(false);
    expect(s.item.tap(ray, 900)).toBe(false);
    expect(s.used.length).toBe(0);
  });

  it("is nothing of the item's with nothing in hand, or something that does nothing", () => {
    expect(set(null).item.tap(ray, 80)).toBe(false);
    expect(set({ use: "", second: "Reload" }).item.tap(ray, 80)).toBe(false);
  });

  it("puts the item's two presses at the front of the bar, and says once how the view is pressed", () => {
    const s = set({ use: "Fire", second: "Reload" });
    expect(s.actions.get("item-use")).toMatchObject({ label: "Fire", hotbar: true, lead: true });
    expect(s.actions.get("item-second")).toMatchObject({ label: "Reload", hotbar: true, lead: true });
    expect(s.said).toEqual(["Click where you want to fire. Hold to walk."]);
    const none = set(null);
    // Nothing to press: only the choice of thumb, which isn't shown with nothing in hand.
    expect([...none.actions.keys()]).toEqual(["item-thumbs"]);
    expect(none.actions.get("item-thumbs")!.hidden?.()).toBe(true);
    expect(none.said).toEqual([]);
  });

  it("offers Swap hands in the Bag tab while anything is held, saying which hand it goes into, and swaps", () => {
    const actions = new Map<string, UiAction>();
    const sides: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), say: () => {}, signal: () => {}, onSignal: () => () => {}, setHeldSide: (s: string) => void sides.push(s), theme: DEFAULT_THEME } as unknown as Controls;
    let holds = false;
    let side: "left" | "right" = "right";
    const item = addItemControls(controls, { play: () => null, holdingHand: () => -1, swap: { holds: () => holds, side: () => side, swap: () => void (side = side === "right" ? "left" : "right") } });
    const swap = actions.get("item-swap-hands")!;
    expect(swap).toMatchObject({ section: "bag", short: "Swap hands" });
    expect(swap.hidden?.()).toBe(true);
    holds = true;
    expect(swap.hidden?.()).toBe(false);
    expect((swap.label as () => string)()).toBe("Swap hands: into your left hand");
    void swap.act?.();
    expect(side).toBe("left");
    expect((swap.label as () => string)()).toBe("Swap hands: into your right hand");
    // The controls are told the hand, so the lines said over the view stand clear of it (ui/hud.ts): the left only
    // while something is held in it.
    item.refresh();
    expect(sides.at(-1)).toBe("left");
    holds = false;
    item.refresh();
    expect(sides.at(-1)).toBe("right");
    holds = true;
    item.refresh();
    expect(sides.at(-1)).toBe("left");
    item.dispose();
    expect(sides.at(-1)).toBe("right");
    expect(actions.has("item-swap-hands")).toBe(false);
    // Not given the way to swap, it isn't offered.
    const none = set({ use: "Fire", second: "Reload" });
    expect(none.actions.has("item-swap-hands")).toBe(false);
  });

  it("says nothing of clicking in a headset, where there is nothing to click: the tag over the hand says its buttons", () => {
    const s = set({ use: "Fire", second: "Reload" }, true);
    expect(s.actions.get("item-second")).toMatchObject({ label: "Reload", hotbar: true, lead: true });
    expect(s.said).toEqual([]);
  });

  it("aims along the sight at one press of the other mouse button, and puts it down at the next: nothing is held", () => {
    // The pointer is the view's (moving the intense way): that is when the mouse buttons are the item's.
    vi.stubGlobal("document", { pointerLockElement: {}, addEventListener: () => {}, removeEventListener: () => {} });
    try {
      const actions = new Map<string, UiAction>();
      const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), say: () => {}, signal: () => {}, onSignal: () => () => {}, setHeldSide: () => {}, theme: DEFAULT_THEME } as unknown as Controls;
      let does: { use: string; second: string } | null = { use: "Fire", second: "Reload" };
      const play = { get does() { return does; }, use: () => {}, second: () => {} } as unknown as Play;
      const sights: boolean[] = [];
      const dom = new EventTarget();
      const item = addItemControls(controls, { play: () => play, holdingHand: () => -1, dom: dom as unknown as HTMLElement, sight: (on) => void sights.push(on) });
      const press = (button: number) => dom.dispatchEvent(Object.assign(new Event("mousedown"), { button }));
      press(2);
      expect(sights).toEqual([true]);
      // Letting go changes nothing: there is no letting go to hear.
      press(2);
      expect(sights).toEqual([true, false]);
      press(2);
      // Put away while aiming: the sight comes down with it.
      does = null;
      item.refresh();
      expect(sights).toEqual([true, false, true, false]);
      item.dispose();
    } finally {
      vi.unstubAllGlobals();
      asDesk();
    }
  });

  it("fires at the left mouse and reloads at R, from the one table: the same presses as before it read them there", () => {
    vi.stubGlobal("document", { pointerLockElement: {}, addEventListener: () => {}, removeEventListener: () => {} });
    const keys = new Set<(e: unknown) => void>();
    vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => void (type === "keydown" && keys.add(fn)));
    vi.stubGlobal("removeEventListener", (type: string, fn: (e: unknown) => void) => void keys.delete(fn));
    try {
      const actions = new Map<string, UiAction>();
      const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), say: () => {}, signal: () => {}, onSignal: () => () => {}, setHeldSide: () => {}, theme: DEFAULT_THEME } as unknown as Controls;
      const done: string[] = [];
      const play = { does: { use: "Fire", second: "Reload" }, use: () => void done.push("use"), second: () => void done.push("second") } as unknown as Play;
      const dom = new EventTarget();
      const item = addItemControls(controls, { play: () => play, holdingHand: () => -1, dom: dom as unknown as HTMLElement, sight: () => {} });
      dom.dispatchEvent(Object.assign(new Event("mousedown"), { button: 0 }));
      for (const fn of keys) fn({ code: "KeyR", repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null });
      // A character's replies are up: the click is theirs, and fires nothing; the sight still answers its own button.
      const talk = {};
      tellReplies(talk, () => true);
      dom.dispatchEvent(Object.assign(new Event("mousedown"), { button: 0 }));
      tellReplies(talk, null);
      // Another key is nothing of the item's.
      for (const fn of keys) fn({ code: "KeyF", repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null });
      expect(done).toEqual(["use", "second"]);
      expect([MEANING_TABLE.intense.fire?.mouse, MEANING_TABLE.intense.sight?.mouse, MEANING_TABLE.intense.second?.code]).toEqual([0, 2, "KeyR"]);
      item.dispose();
    } finally {
      vi.unstubAllGlobals();
      asDesk();
    }
  });

  it("is the item's by a headset's trigger only on the hand that holds it", () => {
    const s = set({ use: "Fire", second: "Reload" });
    expect(s.item.trigger(0)).toBe(false);
    expect(s.item.trigger(1)).toBe(true);
    expect(s.used).toEqual([undefined]);
  });
});

describe("on a touch screen, with something in hand that does something", () => {
  it("keeps the two presses off the bar (they are under the thumb), still one press away in the Bag tab, and says where they are", () => {
    asTouch();
    try {
      const s = set({ use: "Fire", second: "Reload" });
      expect(s.actions.get("item-use")).toMatchObject({ label: "Fire", section: "bag", hotbar: false, lead: false });
      expect(s.actions.get("item-second")).toMatchObject({ label: "Reload", section: "bag", hotbar: false, lead: false });
      expect(s.said).toEqual(["Fire goes where the ring is. Tap to walk."]);
      // A tap on the view is a walk, whatever the press says it was: the device they are on decides.
      expect(s.item.tap(ray, 80)).toBe(false);
      // Which thumb is theirs to choose, beside what they hold.
      expect(s.actions.get("item-thumbs")).toBeTruthy();
      expect(s.actions.get("item-thumbs")!.hidden?.()).toBe(false);
      s.item.dispose();
      expect(s.actions.has("item-thumbs")).toBe(false);
    } finally {
      resetForm();
    }
  });

  it("offers no choice of thumb at a desk, or with nothing in hand", () => {
    const desk = set({ use: "Fire", second: "Reload" });
    expect(desk.actions.get("item-thumbs")!.hidden?.()).toBe(true);
    desk.item.dispose();
    asTouch();
    try {
      const none = set(null);
      expect(none.actions.get("item-thumbs")!.hidden?.()).toBe(true);
      none.item.dispose();
    } finally {
      resetForm();
    }
  });
});

it("says how it is pressed in one line, put away by the first press, or after three seconds", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  try {
    const at = (press: boolean) => {
      const said: string[] = [];
      const hushed: string[] = [];
      const controls = { add: () => {}, remove: () => {}, say: (t: string) => void said.push(t), signal: (n: string) => void hushed.push(n), onSignal: () => () => {}, setHeldSide: () => {}, theme: DEFAULT_THEME } as unknown as Controls;
      const item = addItemControls(controls, { play: () => ({ does: { use: "Fire", second: "Reload" }, use: () => {} }) as unknown as Play, holdingHand: () => 1 });
      if (press) item.trigger(1);
      const first = hushed.length;
      vi.advanceTimersByTime(3100);
      item.dispose();
      return { said, first, hushed };
    };
    const line = "Click where you want to fire. Hold to walk.";
    expect(at(true)).toEqual({ said: [line], first: 1, hushed: [`hush:${line}`] });
    expect(at(false)).toEqual({ said: [line], first: 0, hushed: [`hush:${line}`] });
  } finally {
    vi.useRealTimers();
  }
});

describe("a thing in hand with a lamp and a laser", () => {
  const withLamps = (has: { lamp: boolean; laser: boolean }, ready: () => boolean = () => true) => {
    const said: string[] = [], hushed: string[] = [];
    vi.stubGlobal("document", { pointerLockElement: {}, addEventListener: () => {}, removeEventListener: () => {} });
    const keys: ((e: unknown) => void)[] = [];
    vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => void (type === "keydown" && keys.push(fn)));
    vi.stubGlobal("removeEventListener", (_type: string, fn: (e: unknown) => void) => void keys.splice(keys.indexOf(fn), 1));
    const actions = new Map<string, UiAction>();
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), say: (w: string) => void said.push(w), signal: (n: string) => void hushed.push(n), onSignal: () => () => {}, setHeldSide: () => {}, theme: DEFAULT_THEME } as unknown as Controls;
    let lit = { lamp: false, laser: false };
    const play = { does: { use: "Fire", second: "Reload" }, use: () => {}, second: () => void seconds++ } as unknown as Play;
    let seconds = 0;
    const item = addItemControls(controls, { play: () => play, holdingHand: () => 1, lamps: { ready, has: () => has, lit: () => lit, set: (l) => void (lit = { ...lit, ...l }) } });
    /** Pressed: whether anyone after this one would hear it. `uses`: whether it uses things then, for whoever does. */
    const key = (code: string) => {
      let goesOn = true;
      for (const fn of [...keys]) if (goesOn) fn({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, stopImmediatePropagation: () => void (goesOn = false) });
      return goesOn;
    };
    return { item, actions, key, lit: () => lit, uses: () => usesThings("KeyE"), keys, said, hushed, seconds: () => seconds };
  };

  it("has them on F and T, and uses things with E", () => {
    const s = withLamps({ lamp: true, laser: true });
    expect([s.key("KeyF"), s.lit(), s.key("KeyT"), s.lit()]).toEqual([false, { lamp: true, laser: false }, false, { lamp: true, laser: true }]);
    expect([s.key("KeyE"), s.uses(), s.key("KeyF"), s.lit()]).toEqual([true, true, false, { lamp: false, laser: true }]);
    s.item.dispose();
    expect([s.keys.length, s.uses(), s.actions.has("item-lamp"), s.actions.has("item-laser")]).toEqual([0, false, false, false]);
  });
  it("leaves F, T and E to everyone else where the thing has neither", () => {
    const s = withLamps({ lamp: false, laser: false });
    expect([s.key("KeyF"), s.key("KeyT"), s.key("KeyE"), s.uses(), s.item.lamps(), s.item.lampWords()]).toEqual([true, true, true, false, false, ""]);
    expect(s.actions.get("item-lamp")!.hidden!()).toBe(true);
  });

  it("leaves F and E to the world where no flashlight is lit there, and has only the laser's key, row and round", () => {
    const s = withLamps({ lamp: false, laser: true });
    expect([s.key("KeyF"), s.key("KeyE"), s.uses(), s.lit()]).toEqual([true, true, false, { lamp: false, laser: false }]);
    expect([s.actions.get("item-lamp")!.hidden!(), s.actions.get("item-laser")!.hidden!()]).toEqual([true, false]);
    expect([1, 2, 3].map(() => (s.item.lamps(), s.lit()))).toEqual([{ lamp: false, laser: true }, { lamp: false, laser: false }, { lamp: false, laser: true }]);
    expect([s.key("KeyT"), s.lit()]).toEqual([false, { lamp: false, laser: false }]);
    s.item.dispose();
  });
  it("types into the chat and a comment, whose boxes lie inside an element of the page's: nothing is turned, nor reloaded", () => {
    const s = withLamps({ lamp: true, laser: true });
    const e = { repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: "NSWP-HUD" }, composedPath: () => [{ tagName: "INPUT" }, { tagName: "NSWP-HUD" }], stopImmediatePropagation: () => void s.said.push("stopped") };
    for (const letter of "leftflatr") for (const fn of [...s.keys]) fn({ ...e, code: `Key${letter.toUpperCase()}` });
    expect([s.lit(), s.said, s.seconds()]).toEqual([{ lamp: false, laser: false }, expect.not.arrayContaining(["stopped"]), 0]);
    s.item.dispose();
  });
  it("goes off whenever it is pressed again, says that its light is on its way, and never says so for longer than five seconds", () => {
    vi.useFakeTimers();
    try {
      let ready = false;
      const s = withLamps({ lamp: true, laser: true }, () => ready);
      const warm = () => s.said.filter((w) => w === LAMP_WARMING).length, over = () => s.hushed.filter((n) => n === `hush:${LAMP_WARMING}`).length;
      s.key("KeyF");
      expect([s.lit().lamp, warm()]).toEqual([true, 1]);
      s.key("KeyF");
      expect([s.lit().lamp, over()]).toEqual([false, 1]);
      s.key("KeyF");
      // Its row says it too.
      expect([s.lit().lamp, warm(), (s.actions.get("item-lamp")!.label as () => string)()]).toEqual([true, 2, expect.stringMatching(/^Flashlight: warming up/)]);
      // The laser needs nothing made for it.
      s.key("KeyT");
      expect([s.lit().laser, warm()]).toEqual([true, 2]);
      vi.advanceTimersByTime(4000);
      expect(over()).toBe(1);
      // A light that never comes: said long enough, and not again.
      vi.advanceTimersByTime(1000);
      expect([warm(), over()]).toEqual([2, 2]);
      vi.advanceTimersByTime(60_000);
      expect([s.lit().lamp, warm(), over()]).toEqual([true, 2, 2]);
      s.key("KeyF"), s.key("KeyF");
      expect([s.lit().lamp, warm()]).toEqual([true, 3]);
      ready = true;
      vi.advanceTimersByTime(300);
      expect([s.lit().lamp, warm(), over()]).toEqual([true, 3, 3]);
      s.key("KeyF"), s.key("KeyF");
      expect([s.lit().lamp, warm()]).toEqual([true, 3]);
      s.item.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
  it("goes round them by one press, and says which is on", () => {
    const s = withLamps({ lamp: true, laser: true });
    expect([1, 2, 3, 4].map(() => (s.item.lamps(), s.item.lampWords()))).toEqual(["Light: on", "Laser: on", "Both: on", "Light: off"]);
    s.item.dispose();
  });
});

describe("the thumb buttons on a site with strict rules", () => {
  it("are styled by a constructed stylesheet, never an inline <style> a strict content security policy refuses", async () => {
    const { readFileSync } = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as { readFileSync(path: URL, encoding: string): string };
    const src = readFileSync(new URL("../src/thumb-presses.ts", import.meta.url), "utf8");
    expect(src).toContain("root.adoptedStyleSheets = [sheet];");
    expect(src).not.toMatch(/innerHTML\s*=\s*`<style>/);
  });
});
