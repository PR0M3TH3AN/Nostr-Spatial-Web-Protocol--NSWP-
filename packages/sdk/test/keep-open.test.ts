// A game a slip of the fingers can't close (keep-open.ts; docs/plans/keys-held-while-playing.md, step 2): asked about
// before leaving while played, the game's keys held in full screen at a desk, Ctrl shortcuts refused while in use.
// The page, its document and the browser's keyboard are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type KeepOpenModule = typeof import("../src/keep-open.js");
let ko: KeepOpenModule;
let win: EventTarget;
let doc: EventTarget & { fullscreenElement: unknown; visibilityState: string };
let locked: string[][];
let lockOffered = true;

const settle = async () => {
  for (let i = 0; i < 3; i++) await Promise.resolve();
};
const fill = () => {
  doc.fullscreenElement = {};
  doc.dispatchEvent(new Event("fullscreenchange"));
};
const unfill = () => {
  doc.fullscreenElement = null;
  doc.dispatchEvent(new Event("fullscreenchange"));
};
/** Leaving the page: whether the browser's question was asked. */
const leave = () => {
  const e = { type: "beforeunload", returnValue: undefined as unknown, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  for (const fn of listeners.get("beforeunload") ?? []) fn(e);
  return e.defaultPrevented && e.returnValue === "";
};
/** A key pressed: whether its default was refused. */
const press = (code: string, o: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; at?: unknown } = {}) => {
  const e = { type: "keydown", code, ctrlKey: !!o.ctrlKey, metaKey: !!o.metaKey, altKey: !!o.altKey, defaultPrevented: false, composedPath: () => [o.at ?? null], preventDefault() { this.defaultPrevented = true; } };
  for (const fn of listeners.get("keydown") ?? []) fn(e);
  return e.defaultPrevented;
};
const listeners = new Map<string, Set<(e: unknown) => void>>();

beforeEach(async () => {
  vi.resetModules();
  locked = [];
  listeners.clear();
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { fullscreenElement: null as unknown, visibilityState: "visible" });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => void (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(fn));
  vi.stubGlobal("removeEventListener", (type: string, fn: (e: unknown) => void) => void listeners.get(type)?.delete(fn));
  vi.stubGlobal("navigator", lockOffered ? { keyboard: { lock: async (keys: string[]) => void locked.push(keys), unlock: () => void locked.push([]) } } : {});
  ko = await import("../src/keep-open.js");
});
afterEach(() => {
  vi.unstubAllGlobals();
  lockOffered = true;
  void win;
});

describe("keepOpen", () => {
  it("asks before the page is left only while a round is played, and never through the kit's own ways out", () => {
    let playing = false;
    const kept = ko.keepOpen({ playing: () => playing, keysInUse: () => true, atDesk: () => true });
    expect(leave()).toBe(false);
    playing = true;
    expect(leave()).toBe(true);
    // A door, home, the doors: the kit says it is leaving on purpose just before.
    ko.leavingOnPurpose();
    expect(leave()).toBe(false);
    kept.stop();
  });

  it("holds the game's keys, with Escape, in full screen at a desk; gives them back out of it, in a headset and while hidden", async () => {
    let desk = true;
    const kept = ko.keepOpen({ playing: () => false, keysInUse: () => false, atDesk: () => desk });
    expect(kept.holding).toBe(true);
    // Asked for only once the page fills the screen.
    expect(locked).toEqual([]);
    fill();
    await settle();
    expect(locked.at(-1)).toEqual([...ko.GAME_KEYS]);
    expect(ko.GAME_KEYS).toContain("KeyW");
    expect(ko.GAME_KEYS).not.toContain("Escape" as never);
    expect(ko.GAME_KEYS).not.toContain("KeyM" as never);
    // A headset put on: given back.
    desk = false;
    kept.check();
    expect(kept.holding).toBe(false);
    expect(locked.at(-1)).toEqual([]);
    desk = true;
    kept.check();
    await settle();
    expect(locked.at(-1)).toEqual([...ko.GAME_KEYS]);
    // The page hidden: given back; shown again: held again.
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(locked.at(-1)).toEqual([]);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(locked.at(-1)).toEqual([...ko.GAME_KEYS]);
    unfill();
    expect(locked.at(-1)).toEqual([]);
    kept.stop();
  });

  it("refuses Ctrl (or Cmd) with a game key while the keys are in use; never in a box being typed in, with Alt, or a key that isn't a game's", () => {
    let inUse = true;
    const kept = ko.keepOpen({ playing: () => false, keysInUse: () => inUse, atDesk: () => true });
    for (const code of ["KeyR", "KeyF", "KeyS", "KeyD", "Digit1"]) expect(press(code, { ctrlKey: true }), code).toBe(true);
    expect(press("KeyR", { metaKey: true })).toBe(true);
    // The key alone is the game's, untouched.
    expect(press("KeyR")).toBe(false);
    // Not a game key: the browser's (Ctrl+L, the address bar), and M is the menu's.
    expect(press("KeyL", { ctrlKey: true })).toBe(false);
    expect(press("KeyM", { ctrlKey: true })).toBe(false);
    expect(press("KeyS", { ctrlKey: true, altKey: true })).toBe(false);
    // Typing in a row: Ctrl+A, Ctrl+C and the rest are the visitor's.
    expect(press("KeyA", { ctrlKey: true, at: { tagName: "INPUT" } })).toBe(false);
    expect(press("KeyC", { ctrlKey: true, at: { tagName: "DIV", isContentEditable: true } })).toBe(false);
    inUse = false;
    expect(press("KeyR", { ctrlKey: true })).toBe(false);
    kept.stop();
  });

  it("stopped, nothing is asked, held or refused", async () => {
    const kept = ko.keepOpen({ playing: () => true, keysInUse: () => true, atDesk: () => true });
    fill();
    await settle();
    kept.stop();
    expect(kept.holding).toBe(false);
    expect(locked.at(-1)).toEqual([]);
    expect(leave()).toBe(false);
    expect(press("KeyR", { ctrlKey: true })).toBe(false);
    expect([...listeners.values()].reduce((n, s) => n + s.size, 0)).toBe(0);
  });
});

describe("refuseShortcuts: the refusing alone, for a world's page under a client", () => {
  it("refuses Ctrl (or Cmd) with a game key while the keys are in use, by keepOpen's rule; asks nothing and holds nothing", async () => {
    let inUse = true;
    const refusing = ko.refuseShortcuts({ keysInUse: () => inUse });
    for (const code of ["KeyR", "KeyF", "KeyS", "KeyD"]) expect(press(code, { ctrlKey: true }), code).toBe(true);
    expect(press("KeyR", { metaKey: true })).toBe(true);
    expect(press("KeyR")).toBe(false);
    expect(press("KeyL", { ctrlKey: true })).toBe(false);
    expect(press("KeyS", { ctrlKey: true, altKey: true })).toBe(false);
    expect(press("KeyA", { ctrlKey: true, at: { tagName: "TEXTAREA" } })).toBe(false);
    // Nothing asked before leaving, nothing held in full screen: those are the client's page's.
    expect(leave()).toBe(false);
    fill();
    await settle();
    expect(locked).toEqual([]);
    inUse = false;
    expect(press("KeyR", { ctrlKey: true })).toBe(false);
    refusing.stop();
    inUse = true;
    expect(press("KeyR", { ctrlKey: true })).toBe(false);
    expect([...listeners.values()].reduce((n, l) => n + l.size, 0)).toBe(0);
  });
});

describe("keepOpen where the browser can't hold keys", () => {
  beforeEach(async () => {
    lockOffered = false;
    vi.resetModules();
    vi.stubGlobal("navigator", {});
    ko = await import("../src/keep-open.js");
  });

  it("still asks and refuses, holds nothing, and says so once, the first time Ctrl is pressed in full screen", () => {
    const said: string[] = [];
    const kept = ko.keepOpen({ playing: () => true, keysInUse: () => true, atDesk: () => true, say: (w) => void said.push(w) });
    press("ControlLeft", { ctrlKey: true });
    expect(said).toEqual([]);
    fill();
    press("ControlLeft", { ctrlKey: true });
    press("ControlRight", { ctrlKey: true });
    expect(said).toEqual([ko.CANT_HOLD_KEYS]);
    expect(locked).toEqual([]);
    expect(leave()).toBe(true);
    expect(press("KeyR", { ctrlKey: true })).toBe(true);
    kept.stop();
  });
});
