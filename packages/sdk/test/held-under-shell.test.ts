import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanMenuWorld, MENU_LIMITS } from "@nswp/core";
import { describeWorld, portAbove } from "../src/menu-above.js";
import { resetSettings } from "../src/settings.js";
import { barInOrder, createControls } from "../src/ui/model.js";
import { portBelow, WORLDS } from "../src/ui/port-below.js";
import { addViewCover, viewCovers } from "../src/view-covers.js";

/**
 * The dart blaster under a client's menu on an upright phone (docs/backlog/one-dart-gun-everywhere.md, "Not so under a
 * shell"; BitPortal's picture at 0.123.0): the shell's three lines lay over Fire, the count and the sight, because the
 * shell's lines kept clear only of the shell's own page's buttons, and the world draws its buttons in its own page; and
 * its bar read Join, Home, Jump, because a place's own Home (`go-home`) wasn't one of the leading keys.
 */
const kept = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  resetSettings();
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  resetSettings();
});

const FIRE = { x: 300, y: 640, width: 76, height: 76 };
const RELOAD = { x: 244, y: 594, width: 52, height: 52 };

describe("a world says the buttons it draws over its view, where its client has the menu", () => {
  it("in its description, as whole pixels of its page, and none while it draws none", () => {
    const controls = createControls({ title: "The Grove" });
    const words: Record<string, unknown>[] = [];
    let hear: ((word: unknown) => void) | null = null;
    portAbove(controls, { view: () => ({ w: 390, h: 844 }), above: { framed: () => true, sinceHere: () => 0, say: (w) => void words.push(w as Record<string, unknown>), hear: (fn) => void (hear = fn) } });
    hear!({ nswp: "menu", has: true, v: 1, settings: {} });
    vi.advanceTimersByTime(500);
    const last = () => [...words].reverse().find((w) => w.world)?.world as Record<string, unknown> | undefined;
    expect(last()?.buttons).toBeUndefined();
    const stop = addViewCover(() => [{ ...FIRE, x: FIRE.x + 0.4 }, RELOAD], "buttons");
    // A bar of the page's own is not a button: the client's lines don't step above it.
    const stopBar = addViewCover(() => [{ x: 0, y: 760, width: 390, height: 84 }], "bar");
    vi.advanceTimersByTime(500);
    expect(last()?.buttons).toEqual([FIRE, RELOAD]);
    stop();
    stopBar();
    vi.advanceTimersByTime(500);
    expect(last()?.buttons).toBeUndefined();
  });

  it("a client takes at most eight boxes of whole pixels within the limit, each by itself", () => {
    const base = describeWorld(createControls({ title: "The Grove" }).view());
    const read = (buttons: unknown) => cleanMenuWorld({ ...base, buttons })?.buttons;
    expect(read([FIRE, RELOAD])).toEqual([FIRE, RELOAD]);
    expect(read([FIRE, { ...RELOAD, x: 1.5 }, { ...RELOAD, width: 0 }, { ...RELOAD, y: -1 }, { ...RELOAD, height: MENU_LIMITS.covers + 1 }, "a box", null])).toEqual([FIRE]);
    expect(read(Array.from({ length: 12 }, () => FIRE))).toHaveLength(MENU_LIMITS.buttons);
    expect(read("everything")).toBeUndefined();
    expect(read([])).toBeUndefined();
  });
});

describe("a client keeps its lines clear of the buttons the world draws", () => {
  /** A client's page with the world's frame in it at `at`, scaled by `scaled`, and a world that has just described itself with `buttons`. */
  const client = (buttons: unknown, o: { at?: { left: number; top: number; width: number; height: number }; scaled?: number } = {}) => {
    const at = o.at ?? { left: 0, top: 0, width: 390, height: 844 };
    const scaled = o.scaled ?? 1;
    const controls = createControls({ title: "The client" });
    const win = { postMessage: () => {} };
    const frame = {
      contentWindow: win,
      addEventListener: () => {},
      removeEventListener: () => {},
      focus: () => {},
      offsetWidth: at.width / scaled,
      getBoundingClientRect: () => ({ left: at.left, top: at.top, right: at.left + at.width, bottom: at.top + at.height, width: at.width, height: at.height }),
    } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    const below = portBelow(frame, { controls, origin: "https://client.example", hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const from = (data: unknown) => onMessage({ data, origin: "https://grove.example", source: win } as unknown as MessageEvent);
    from({ nswp: "here", at: "/", menu: 1 });
    from({ nswp: "menu", world: { ...describeWorld(createControls({ title: "The Grove" }).view()), buttons } });
    return below;
  };

  it("they are buttons of this page too, where the frame is, so the lines said over the view stand above them", () => {
    const below = client([FIRE, RELOAD]);
    expect(viewCovers(["buttons"])).toEqual([
      { x: FIRE.x, y: FIRE.y, w: FIRE.width, h: FIRE.height },
      { x: RELOAD.x, y: RELOAD.y, w: RELOAD.width, h: RELOAD.height },
    ]);
    below.dispose();
    expect(viewCovers(["buttons"])).toEqual([]);
  });

  it("measured into this page: a frame set in, and a frame shown at half size", () => {
    const set = client([FIRE], { at: { left: 20, top: 50, width: 390, height: 844 } });
    expect(viewCovers(["buttons"])).toEqual([{ x: FIRE.x + 20, y: FIRE.y + 50, w: FIRE.width, h: FIRE.height }]);
    set.dispose();
    const half = client([FIRE], { scaled: 0.5 });
    expect(viewCovers(["buttons"])).toEqual([{ x: FIRE.x / 2, y: FIRE.y / 2, w: FIRE.width / 2, h: FIRE.height / 2 }]);
    half.dispose();
  });

  it("none where the world says none", () => {
    const below = client(undefined);
    expect(viewCovers(["buttons"])).toEqual([]);
    below.dispose();
  });
});

describe("a place's own Home leads the bar as the visitor's own does", () => {
  it("in a world's own bar: Home, by either name, before Join", () => {
    expect(barInOrder([{ id: "jump" }, { id: "room-join" }, { id: "go-home" }]).map((k) => k.id)).toEqual(["go-home", "room-join", "jump"]);
  });

  it("under a client that hides its own Home there, as BitPortal's shell does in Cyberspace: Home, Join, Jump", () => {
    const controls = createControls({ title: "The client" });
    controls.add({ id: "home", section: "travel", label: "Home", icon: "home", hotbar: true, hidden: () => true, act: () => {} });
    const win = { postMessage: () => {} };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    const ORIGIN = "https://client.example";
    const below = portBelow(frame, { controls, origin: ORIGIN, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const w = createControls({ title: "Cyberspace" });
    w.add({ id: "room-join", section: "room", label: "Join the room", short: "Join", hotbar: true, act: () => {} });
    w.add({ id: "go-home", section: "travel", label: "Go home, to the client", short: "Home", icon: "home", hotbar: true, act: () => {} });
    w.add({ id: "jump", section: "moving", label: "Jump", hotbar: true, act: () => {} });
    // A page of the client's own origin says its own rows under Travel, its way home among them.
    const from = (data: unknown) => onMessage({ data, origin: ORIGIN, source: win } as unknown as MessageEvent);
    from({ nswp: "here", at: "/walk/cyberspace/", menu: 1 });
    from({ nswp: "menu", world: describeWorld(w.view(), {}, "", true) });
    expect(below.port.view().hotbar.map((i) => i.id)).toEqual([`${WORLDS}go-home`, `${WORLDS}room-join`, `${WORLDS}jump`]);
    below.dispose();
  });
});
