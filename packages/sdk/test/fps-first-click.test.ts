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
let inHeadset: boolean;
let make: () => void;
let win: EventTarget;
let rows: { id: string; label: unknown; on?: () => boolean; act(): void }[];
let fps: import("../src/fps.js").Fps;
let camera: { position: { clone(): unknown }; rotation: { x: number } };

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
  inHeadset = false;
  doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as unknown,
    activeElement: null as unknown,
    exitPointerLock: () => lockChange(null),
    createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
    body: { append() {} },
  });
  dom = Object.assign(new EventTarget(), { style: {} as Record<string, string>, requestPointerLock: () => void asked++ });
  win = new EventTarget();
  rows = [];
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
  camera = { position: { clone: () => ({ ...v }) }, rotation: { ...v } };
  make = () => void (fps = mod.createFps({
    dom: dom as unknown as HTMLElement,
    camera: camera as never,
    rig: { position: { ...v }, rotation: { ...v } } as never,
    controls: { add: (...all: typeof rows) => void rows.push(...all), addSection() {}, remove() {}, say: (line: string) => void said.push(line), view: () => ({ keys: { menu: menuKey }, presence }), signal() {}, onSignal: (f: (name: string) => void) => (signals.push(f), () => {}), get worldTile() { return tile; } } as never,
    hud,
    canStand: () => true,
    presenting: () => inHeadset,
    onUse: () => onUse(),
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

describe("a browser that won't let the page hold the mouse", () => {
  const no = () => doc.dispatchEvent(new Event("pointerlockerror"));
  const up = () => win.dispatchEvent(Object.assign(new Event("mouseup"), { button: 0 }));
  const row = () => rows.filter((r) => r.id === "fps").at(-1)!;
  const words = () => (row().label as () => string)();
  const after = () => new Promise((done) => setTimeout(done, 5));

  it("has them move the casual way, says so once, and leaves what they chose alone", async () => {
    camera.rotation.x = 0.4;
    click();
    no();
    // Not before the press is over: it would be a casual click as well, and go through a door.
    expect(fps.enabled).toBe(true);
    up();
    expect(fps.enabled).toBe(true);
    await after();
    expect(fps.enabled).toBe(false);
    expect(fps.update(0.016)).toBe(false);
    expect(camera.rotation.x).toBe(0);
    expect(said).toEqual([mod.DESK_WORDS.mouseRefused]);
    expect(words()).toBe(mod.DESK_WORDS.casual);
    expect(row().on!()).toBe(false);
    expect(kept.get("nswp:fps")).toBe("1");
    click();
    no();
    up();
    await after();
    expect(said).toHaveLength(1);
    expect(asked).toBe(1);
  });

  it("is seen where the refusal comes after the button is up, and where the browser has no such thing at all", async () => {
    click();
    up();
    no();
    expect(fps.enabled).toBe(false);
    make();
    dom.requestPointerLock = () => {
      throw new TypeError("not a function");
    };
    click();
    up();
    await after();
    expect(fps.enabled).toBe(false);
  });

  it("isn't taken from the moment after Escape, nor from a refusal no press on the view made", async () => {
    no();
    expect(fps.enabled).toBe(true);
    const clock = vi.spyOn(performance, "now");
    click();
    up();
    const then = performance.now();
    clock.mockReturnValue(then + 2500);
    no();
    clock.mockRestore();
    expect(fps.enabled).toBe(true);
    click();
    lockChange(dom);
    lockChange(null);
    hud.open = false;
    click();
    no();
    up();
    await after();
    expect(fps.enabled).toBe(true);
  });

  it("is tried again when they press Moving for it", () => {
    click();
    up();
    no();
    row().act();
    expect(fps.enabled).toBe(true);
    expect(words()).toBe(mod.DESK_WORDS.intense);
    click();
    expect(asked).toBe(2);
    lockChange(dom);
    expect(fps.looking).toBe(true);
    row().act();
    expect(fps.enabled).toBe(false);
    expect(kept.get("nswp:fps")).toBe("0");
  });
});

describe("a press on a door, moving the intense way", () => {
  it("says to walk in, twice a visit and no more", async () => {
    const { walkInLine, WALK_IN } = await import("../src/walk-in.js");
    const nothing = { does: "nothing" } as const;
    const door = { door: { door: 0, far: 2 } };
    expect(walkInLine({}, nothing)).toBeNull();
    expect(walkInLine({ ...door, item: {} }, nothing)).toBeNull();
    expect(walkInLine({ ...door, panel: true }, { does: "panel" })).toBeNull();
    const lines: (string | null)[] = [];
    onUse = () => void lines.push(walkInLine(door, nothing));
    // The click that takes the mouse is answered by the mouse's own line.
    click();
    lockChange(dom);
    for (let i = 0; i < 3; i++) click();
    expect(lines).toEqual([null, WALK_IN, WALK_IN, null]);
  });
});
