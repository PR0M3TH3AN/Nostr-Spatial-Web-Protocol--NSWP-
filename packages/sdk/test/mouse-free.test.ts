import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A window the client above lays over a world, and the mouse left free for it (mouse-free.ts; `mouse: "free"` in the
 * client's word about the screen). The page above, the browser's pointer and the view are stand-ins; the reading of
 * the word, the belief in who says it and the desk look are the kit's own.
 */
const CLIENT = "https://client.example";
const above = { postMessage: vi.fn() };
let heard: ((e: unknown) => void)[] = [];
let doc: EventTarget & { pointerLockElement: unknown; activeElement: unknown; exitPointerLock(): void; createElement(): unknown; body: { append(): void } };
let dom: EventTarget & { style: Record<string, string>; requestPointerLock(): void };
let win: EventTarget;
let asked = 0;
let uses = 0;
let hud: { open: boolean; setOpen(open: boolean): void };
let signals: ((name: string) => void)[];
let camera: { position: { clone(): object }; rotation: { x: number; y: number; z: number }; getWorldPosition(v: object): void };
let rig: { position: { x: number; z: number }; rotation: { y: number } };
let kept: Map<string, string>;
let fps: import("../src/fps.js").Fps;
let frame: typeof import("../src/client-frame.js");
let settings: typeof import("../src/settings.js");
let look: ReturnType<typeof import("../src/stroll.js").createDragLook>;

const from = (origin: string, data: object, source: unknown = above) => heard.forEach((fn) => fn({ source, origin, data }));
/** The client's word about the screen, whole each time. */
const screen = (more: object = {}, origin = CLIENT) => from(origin, { nswp: "screen", holds: true, filled: false, signIn: "https://signin.example", ...more });
const lockChange = (el: unknown) => {
  doc.pointerLockElement = el;
  doc.dispatchEvent(new Event("pointerlockchange"));
};
const click = () => dom.dispatchEvent(Object.assign(new Event("mousedown"), { button: 0 }));
const key = (code: string, type = "keydown") => win.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
const move = (x: number, y: number) => doc.dispatchEvent(Object.assign(new Event("mousemove"), { movementX: x, movementY: y, buttons: 0 }));
const menuClose = () => {
  signals.forEach((f) => f("menuClose"));
  vi.advanceTimersByTime(1);
};

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  heard = [];
  signals = [];
  asked = uses = 0;
  kept = new Map([["nswp:fps", "1"], ["nswp:mouse-noted", "1"]]);
  doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as unknown,
    activeElement: null as unknown,
    exitPointerLock: () => lockChange(null),
    createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
    body: { append() {} },
  });
  dom = Object.assign(new EventTarget(), { style: {} as Record<string, string>, requestPointerLock: () => void asked++ });
  win = new EventTarget();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(Object.create(globalThis) as object, { parent: above }));
  vi.stubGlobal("location", { origin: "https://world.example", host: "world.example", pathname: "/", search: "", href: "https://world.example/" });
  vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => (type === "message" ? void heard.push(fn) : win.addEventListener(type, fn)));
  vi.stubGlobal("removeEventListener", win.removeEventListener.bind(win));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {} }));
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  const index = await import("../src/index.js");
  index.configure({ defaultAirlock: `${CLIENT}/go/` });
  frame = await import("../src/client-frame.js");
  settings = await import("../src/settings.js");
  hud = { open: false, setOpen: (open) => void (hud.open = open) };
  camera = { position: { clone: () => ({ x: 0, y: 0, z: 0 }) }, rotation: { x: 0, y: 0, z: 0 }, getWorldPosition() {} };
  rig = { position: { x: 0, z: 0 }, rotation: { y: 0 } };
  const { createFps } = await import("../src/fps.js");
  fps = createFps({
    dom: dom as unknown as HTMLElement,
    camera: camera as never,
    rig: rig as never,
    controls: { add() {}, addSection() {}, remove() {}, say() {}, view: () => ({ keys: { menu: "m" }, presence: "full" }), signal() {}, onSignal: (f: (name: string) => void) => (signals.push(f), () => {}) } as never,
    hud,
    canStand: () => true,
    presenting: () => false,
    onUse: () => void uses++,
  });
  look = (await import("../src/stroll.js")).createDragLook({ rig, camera });
  screen();
});
/** A frame of the world's, as our page has it: the mouse look first, and the casual look where that one stands aside. */
const frameOn = (walking = false) => void look.update(0.1, { walking, active: !fps.update(0.1) });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a window the client lays over a world leaves the mouse free", () => {
  it("the menu closed while it is said: the mouse isn't asked for, by that, a click or a key", () => {
    screen({ mouse: "free" });
    menuClose();
    click();
    key("KeyW");
    expect(asked).toBe(0);
    // The way they chose stands aside, and the page's own clicks, drags and keys have the world.
    expect([fps.enabled, fps.update(0.1), uses]).toEqual([false, false, 0]);
    // Without the word, the same menu closing does ask: this test would see it.
    screen();
    menuClose();
    expect(asked).toBe(1);
  });

  it("said while the mouse is held: let go at once, with no menu for it, and the mouse over the view turns nothing", () => {
    click();
    lockChange(dom);
    screen({ mouse: "free" });
    expect([doc.pointerLockElement, hud.open]).toEqual([null, false]);
    move(80, 60);
    expect([rig.rotation.y, camera.rotation.x]).toEqual([0, 0]);
  });

  it("a tilted view stays where it is as the window comes and as it goes, and each look goes on from there", () => {
    click();
    lockChange(dom);
    frameOn();
    // Further down than a drag alone may tilt.
    for (let i = 0; i < 60; i++) move(0, 40);
    const down = camera.rotation.x;
    expect(down).toBeLessThan(-1.2);
    screen({ mouse: "free" });
    frameOn();
    expect(camera.rotation.x).toBe(down);
    look.drag(0, 10);
    const dragged = camera.rotation.x;
    expect(dragged - down).toBeCloseTo(10 * 0.005, 6);
    screen();
    frameOn();
    expect(camera.rotation.x).toBe(dragged);
    move(0, 1);
    expect(Math.abs(camera.rotation.x - dragged)).toBeLessThan(0.02);
    // Every other hand-over is level, as before: they choose casual, and then intense again.
    fps.setEnabled(false);
    frameOn();
    look.drag(0, 60);
    fps.setEnabled(true);
    frameOn();
    expect(camera.rotation.x).toBe(0);
  });

  it("walking while the window is up brings a tilted view back level, as it does moving the casual way", () => {
    click();
    lockChange(dom);
    frameOn();
    for (let i = 0; i < 10; i++) move(0, 40);
    screen({ mouse: "free" });
    frameOn();
    for (let i = 0; i < 30; i++) frameOn(true);
    expect(camera.rotation.x).toBe(0);
  });

  it("given by a slow browser after the word: let go again", () => {
    click();
    expect(asked).toBe(1);
    screen({ mouse: "free" });
    lockChange(dom);
    expect([doc.pointerLockElement, hud.open]).toEqual([null, false]);
  });

  it("ended: their own way is back, and the mouse is taken at their next press in the world, not before", () => {
    screen({ mouse: "free" });
    menuClose();
    // A word without it has ended it.
    screen();
    vi.advanceTimersByTime(1000);
    expect([asked, fps.enabled, fps.update(0.1)]).toEqual([0, true, true]);
    click();
    expect(asked).toBe(1);
  });

  it("what they chose is not written over, and goes on with them", () => {
    screen({ mouse: "free" });
    expect(fps.enabled).toBe(false);
    expect(settings.currentSettings().intense).toBe(true);
    expect(kept.get("nswp:fps")).toBe("1");
  });

  it("is not the sign-in address's panel: nothing that waits for that one hears of it", () => {
    const told = vi.fn();
    frame.onClientSignIn(told);
    screen({ mouse: "free" });
    expect(frame.clientPanelOpen()).toBe(false);
    screen();
    expect([frame.clientPanelOpen(), told.mock.calls.length, frame.clientSignsInAt()]).toEqual([false, 0, "https://signin.example"]);
  });

  it("a tool of the kit's that points with it has it the same way, with no client above", async () => {
    const { freeMouseForTool } = await import("../src/mouse-free.js");
    freeMouseForTool(true);
    menuClose();
    expect([asked, fps.enabled]).toEqual([0, false]);
    freeMouseForTool(false);
    expect(fps.enabled).toBe(true);
  });

  it("changes nothing from a page that isn't believed or isn't above, or as any other word", () => {
    screen({ mouse: "free" }, "https://elsewhere.example");
    menuClose();
    expect([asked, fps.enabled]).toEqual([1, true]);
    screen();
    from(CLIENT, { nswp: "screen", holds: true, filled: false, mouse: "free" }, {});
    for (const mouse of ["taken", "Free", true, 1, null, {}]) {
      screen({ mouse });
      expect(fps.enabled, String(mouse)).toBe(true);
    }
  });
});
