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
  doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as unknown,
    activeElement: null as unknown,
    exitPointerLock: () => lockChange(null),
    createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
    body: { append() {} },
  });
  dom = Object.assign(new EventTarget(), { style: {} as Record<string, string>, requestPointerLock: () => void asked++ });
  const win = new EventTarget();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("addEventListener", win.addEventListener.bind(win));
  vi.stubGlobal("removeEventListener", win.removeEventListener.bind(win));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {} }));
  vi.stubGlobal("localStorage", { getItem: () => "1", setItem() {} });
  mod = await import("../src/fps.js");
  hud = { open: false, setOpen: (open) => void (hud.open = open) };
  onUse = () => void uses.push(mod.takingMouse());
  const v = { x: 0, y: 0, z: 0 };
  mod.createFps({
    dom: dom as unknown as HTMLElement,
    camera: { position: { clone: () => ({ ...v }) }, rotation: { ...v } } as never,
    rig: { position: { ...v }, rotation: { ...v } } as never,
    controls: { add() {}, addSection() {}, remove() {}, say() {}, signal() {}, onSignal: (f: (name: string) => void) => (signals.push(f), () => {}), get worldTile() { return tile; } } as never,
    hud,
    canStand: () => true,
    presenting: () => false,
    onUse: () => onUse(),
  });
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
