import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The first click of a visitor moving the intense way takes the mouse and uses what the dot is on (fps.ts). It used
 * only to take the mouse, so a press on BitPortal's search lectern was lost (2026-12-21). A small stand-in for the
 * page: the browser gives the pointer when told to, which is after the click, as a real one does.
 */
type Fps = typeof import("../src/fps.js");
let mod: Fps;
let doc: EventTarget & { pointerLockElement: unknown; activeElement: unknown; exitPointerLock(): void; createElement(): unknown; body: { append(): void } };
let dom: EventTarget & { style: Record<string, string>; requestPointerLock(): void };
let asked = 0;
let hud: { open: boolean; setOpen(open: boolean): void };
let tile: { toggle: boolean } | undefined;
let signals: ((name: string) => void)[];
let uses: boolean[];
let onUse: () => void;
let kept: Map<string, string>;
let said: string[];
let menuKey: string | null;
let presence: string;
let dot: { style: Record<string, string> };
let dotWanted: (() => boolean) | undefined;
let inHeadset: boolean;
let make: () => void;
let fps: import("../src/fps.js").Fps;
let rig: { position: object; rotation: { x: number; y: number; z: number } };

const lockChange = (el: unknown) => {
  doc.pointerLockElement = el;
  doc.dispatchEvent(new Event("pointerlockchange"));
};
const click = () => dom.dispatchEvent(Object.assign(new Event("mousedown"), { button: 0 }));
const box = { tagName: "TEXTAREA", isContentEditable: false };

beforeEach(async () => {
  vi.resetModules();
  asked = 0;
  uses = [];
  signals = [];
  tile = undefined;
  kept = new Map([["nswp:fps", "1"]]);
  said = [];
  menuKey = "m";
  presence = "full";
  dotWanted = undefined;
  inHeadset = false;
  doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as unknown,
    activeElement: null as unknown,
    exitPointerLock: () => lockChange(null),
    createElement: () => (dot = { style: {}, setAttribute() {}, remove() {} }),
    body: { append() {} },
  });
  dom = Object.assign(new EventTarget(), { style: {} as Record<string, string>, requestPointerLock: () => void asked++ });
  const win = new EventTarget();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("addEventListener", win.addEventListener.bind(win));
  vi.stubGlobal("removeEventListener", win.removeEventListener.bind(win));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {} }));
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  mod = await import("../src/fps.js");
  hud = { open: false, setOpen: (open) => void (hud.open = open) };
  onUse = () => void uses.push(mod.takingMouse());
  const v = { x: 0, y: 0, z: 0 };
  rig = { position: { ...v }, rotation: { ...v } };
  make = () => void (fps = mod.createFps({
    dom: dom as unknown as HTMLElement,
    camera: { position: { clone: () => ({ ...v }) }, rotation: { ...v } } as never,
    rig: rig as never,
    controls: { add() {}, addSection() {}, remove() {}, say: (line: string) => void said.push(line), view: () => ({ keys: { menu: menuKey }, presence }), signal() {}, onSignal: (f: (name: string) => void) => (signals.push(f), () => {}), get worldTile() { return tile; } } as never,
    hud,
    canStand: () => true,
    presenting: () => inHeadset,
    onUse: () => onUse(),
    middleDot: dotWanted && (() => dotWanted!()),
  }));
  make();
});
afterEach(() => vi.unstubAllGlobals());

describe("the first click, moving the intense way", () => {
  it("takes the mouse and uses what the dot is on; every click after it is a meant one", () => {
    click();
    expect(uses).toEqual([true]);
    expect(asked).toBe(1);
    expect(mod.takingMouse()).toBe(false);
    lockChange(dom);
    click();
    expect(uses).toEqual([true, false]);
    expect(asked).toBe(1);
  });

  it("uses nothing while a character's replies are up: the click is theirs, or takes the mouse; and the pointer shows until then", async () => {
    const { tellReplies } = await import("../src/replies-up.js");
    const talk = {};
    const move = () => {
      const e = Object.assign(new Event("mousemove"), { movementX: 40, movementY: 0, buttons: 0 });
      Object.defineProperty(e, "target", { value: dom });
      doc.dispatchEvent(e);
    };
    move();
    const turned = rig.rotation.y;
    expect(turned).not.toBe(0);
    tellReplies(talk, () => true);
    move();
    fps.update(0.016);
    expect([rig.rotation.y, dom.style.cursor]).toEqual([turned, ""]);
    click();
    expect([uses, asked]).toEqual([[], 1]);
    lockChange(dom);
    fps.update(0.016);
    expect(dom.style.cursor).toBe("none");
    click();
    expect(uses).toEqual([]);
    tellReplies(talk, null);
    click();
    expect(uses).toEqual([false]);
  });

  it("is meant the second time, where the browser didn't give the mouse", () => {
    click();
    click();
    expect(uses).toEqual([true, false]);
    expect(asked).toBe(2);
  });

  it("is the taking click again once the mouse has been given back", () => {
    click();
    lockChange(dom);
    lockChange(null);
    expect(hud.open).toBe(true);
    hud.open = false;
    click();
    expect(uses).toEqual([true, true]);
  });

  it("leaves the keys with a box the press opened, at once or a moment later", () => {
    onUse = () => void (doc.activeElement = box);
    click();
    expect(asked).toBe(0);
    doc.activeElement = null;
    onUse = () => {};
    click();
    expect(asked).toBe(1);
    doc.activeElement = box;
    lockChange(dom);
    expect(doc.pointerLockElement).toBeNull();
    expect(hud.open).toBe(false);
  });

  it("doesn't take the mouse for a press that opened the menu, and presses nothing under an open menu", () => {
    onUse = () => (uses.push(true), hud.setOpen(true));
    click();
    expect(asked).toBe(0);
    click();
    expect(uses).toEqual([true]);
  });

  it("only takes the mouse in a game with its own pause screen", () => {
    tile = { toggle: true };
    click();
    expect(uses).toEqual([]);
    expect(asked).toBe(1);
  });
});

describe("the first time the mouse is really taken", () => {
  const LINE = "The mouse looks round now. Press M or Esc for the menu.";

  it("says how to get the menu when the mouse is given, not when it is asked for, and once", () => {
    click();
    expect(said).toEqual([]);
    lockChange(dom);
    expect(said).toEqual([LINE]);
    lockChange(null);
    hud.open = false;
    click();
    lockChange(dom);
    expect(said).toEqual([LINE]);
    expect(kept.get("nswp:mouse-noted")).toBe("1");
  });

  it("goes on with them, and is not said to someone told in the world before", async () => {
    const settings = await import("../src/settings.js");
    expect(settings.currentSettings().mouseNoted).toBeUndefined();
    settings.changeSettings({ mouseNoted: true });
    click();
    lockChange(dom);
    expect(said).toEqual([]);
    expect(settings.currentSettings().mouseNoted).toBe(true);
  });

  it("is not said again on the next visit", () => {
    kept.set("nswp:mouse-noted", "1");
    make();
    lockChange(dom);
    // The first one, made before the note was kept, says it; the one made after doesn't.
    expect(said).toEqual([LINE]);
  });

  it("names Esc alone where the menu has no key, or is put away", () => {
    menuKey = null;
    click();
    lockChange(dom);
    expect(said).toEqual(["The mouse looks round now. Press Esc for the menu."]);
  });

  it("says nothing in a game with its own pause screen, or where the mouse is given back at once", () => {
    tile = { toggle: true };
    lockChange(dom);
    lockChange(null);
    tile = undefined;
    hud.open = true;
    lockChange(dom);
    expect(said).toEqual([]);
    expect(kept.has("nswp:mouse-noted")).toBe(false);
  });

  it("says nothing in a headset", () => {
    inHeadset = true;
    lockChange(dom);
    expect(said).toEqual([]);
  });
});

describe("the white dot in the middle of the view", () => {
  const shows = () => (fps.update(0.016), dot.style.display);

  it("goes and comes back from one picture to the next as the world says, and is always there for one that says nothing", async () => {
    expect([shows(), shows()]).toEqual(["block", "block"]);
    const { middleDotWanted } = await import("../src/middle-dot.js");
    const now = { sighted: false, laserDot: false, uses: false };
    dotWanted = () => middleDotWanted({ ...now, uses: () => now.uses });
    fps.dispose();
    make();
    expect(shows()).toBe("block");
    // Through the sight of what they hold.
    now.sighted = true;
    expect(shows()).toBe("none");
    now.sighted = false;
    expect(shows()).toBe("block");
    // The laser's own dot, and that dot gone behind an edge or off into the sky.
    now.laserDot = true;
    expect(shows()).toBe("none");
    now.laserDot = false;
    expect(shows()).toBe("block");
    // Something a press would use, under either.
    Object.assign(now, { sighted: true, laserDot: true });
    expect(shows()).toBe("none");
    now.uses = true;
    expect(shows()).toBe("block");
    // Never over an open menu.
    hud.open = true;
    expect(shows()).toBe("none");
  });

  it("asks what a press would use only when the dot would go: that is a look into the world", async () => {
    const { middleDotWanted } = await import("../src/middle-dot.js");
    const uses = vi.fn(() => true);
    expect(middleDotWanted({ sighted: false, laserDot: false, uses })).toBe(true);
    expect(uses).not.toHaveBeenCalled();
  });
});
