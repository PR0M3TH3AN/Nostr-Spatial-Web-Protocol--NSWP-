/**
 * Typing with two hands in a headset (keyboard.ts, menu-aim.ts): the key under the hand as its trigger goes down is the
 * one typed, once, however the hand moves while it pulls; each hand has its own mark; delete repeats while it is held.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKeyboard, type Keyboard } from "../src/keyboard.js";
import { createMenuAim, MENU_AIM } from "../src/menu-aim.js";
import type { Voice } from "../src/speech.js";

const g = globalThis as Record<string, unknown>;
let painted = 0;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "clearRect" ? () => void painted++ : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.addEventListener = g.removeEventListener = () => {};
  g.Path2D = class {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  delete g.document;
  delete g.Path2D;
  delete g.addEventListener;
  delete g.removeEventListener;
});

const LEFT = new THREE.Vector3(-0.2, 1.3, -0.1);
const RIGHT = new THREE.Vector3(0.2, 1.3, -0.1);
function set() {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  scene.updateMatrixWorld(true);
  let toggled = 0;
  const voice = { source: { name: "a stand-in", private: true, hear: () => ({ stop() {}, cancel() {} }) }, state: "idle", toggle: () => void toggled++, cancel() {}, add: () => () => {}, subscribe: () => () => {} } as unknown as Voice;
  const keyboard = createKeyboard({ scene, camera, voice });
  const ticks: number[] = [];
  const firm: number[] = [];
  const menus = createMenuAim(scene, { panels: { keyboard, pick: (r) => keyboard.pick(r), aim: (h) => keyboard.aim(h), press: (h) => keyboard.press(h), boards: () => keyboard.boards() }, tick: (h) => void ticks.push(h), pressed: (h) => void firm.push(h) });
  let t = 1;
  const hands = [LEFT, RIGHT];
  const rays: THREE.Raycaster[] = [];
  const point = (hand: number, id: string, off?: [number, number]) => {
    const at = keyboard.pointOf(`kb:${id}`)!;
    if (off) at.add(new THREE.Vector3(off[0], off[1], 0).applyQuaternion(keyboard.group.quaternion));
    rays[hand] = new THREE.Raycaster(hands[hand]!.clone(), at.sub(hands[hand]!).normalize());
  };
  const frames = (seconds = 1 / 72) => {
    for (const end = t + seconds; t < end - 1e-9; ) {
      t += 1 / 72;
      keyboard.update(t);
      scene.updateMatrixWorld(true);
      menus.update(1 / 72, camera, [0, 1].filter((hand) => rays[hand]).map((hand) => ({ hand, down: false })), { ray: (hand) => rays[hand]! });
    }
  };
  const marks = () => keyboard.group.children.find((c) => c.name === "nswp-key-marks") as THREE.Mesh;
  return { keyboard, menus, point, frames, rays, ticks, firm, marks, toggled: () => toggled, down: (h: number) => menus.down(rays[h]!, h), up: (h: number) => menus.up(rays[h]!, h) };
}
const words = (k: Keyboard) => k.info().value;

describe("a key is pressed as the trigger goes down", () => {
  it("and is that key, though the hand dips to the next row while it pulls", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name" });
    s.frames();
    s.point(1, "g");
    expect(s.down(1)).toBe(true);
    expect(words(s.keyboard)).toBe("G");
    s.frames(0.1);
    s.point(1, "b");
    expect(s.up(1)).toBe(true);
    expect(words(s.keyboard)).toBe("G");
    expect(s.firm).toEqual([1]);
    // Let go once is let go: the next release is no business of the keyboard's.
    expect(s.up(1)).toBe(false);
  });

  it("with both hands down at once, each types its own", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.frames();
    s.point(0, "a");
    s.point(1, "l");
    s.down(0);
    s.down(1);
    s.up(1);
    s.up(0);
    expect(words(s.keyboard)).toBe("xal");
  });

  it("between two keys it is the nearer one, and the hand feels a press only where there is one", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.frames();
    s.point(1, "g", [0.0275, 0]);
    s.down(1);
    s.up(1);
    expect(words(s.keyboard)).toBe("xg");
    // On the sheet above the words: the keyboard's, and nothing is pressed.
    s.point(1, "words", [-0.2, 0.075]);
    expect(s.down(1)).toBe(true);
    s.up(1);
    expect(words(s.keyboard)).toBe("xg");
    expect(s.firm).toEqual([1]);
  });

  it("a press that began elsewhere, and is let go on a key, types nothing", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.frames();
    s.point(1, "g");
    expect(s.up(1)).toBe(false);
    expect(words(s.keyboard)).toBe("x");
  });
});

describe("what ends the writing, and what a browser allows only at a finished press", () => {
  it("is done as it is let go: Done keeps its words, and that release is nobody else's", async () => {
    const s = set();
    const got = s.keyboard.ask({ title: "A name", value: "Ada" });
    s.frames();
    s.point(1, "done");
    s.down(1);
    expect(s.keyboard.open).toBe(true);
    expect(s.up(1)).toBe(true);
    expect(s.keyboard.open).toBe(false);
    await expect(got).resolves.toBe("Ada");
  });

  it("a quick pull counts though the hand dips off the board; held and moved away, it was thought better of", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "Ada" });
    s.frames();
    s.point(1, "cancel");
    s.down(1);
    s.frames(0.6);
    s.point(1, "cancel", [0, -0.4]);
    expect(s.up(1)).toBe(true);
    expect(s.keyboard.open).toBe(true);
    s.point(1, "cancel");
    s.down(1);
    s.frames(0.15);
    s.point(1, "cancel", [0, -0.4]);
    expect(s.up(1)).toBe(true);
    expect(s.keyboard.open).toBe(false);
  });

  it("Speak waits for the release, and a trigger that ends with no press does nothing", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name" });
    s.frames();
    s.point(1, "mic");
    s.down(1);
    s.menus.drop(1);
    expect(s.up(1)).toBe(false);
    expect(s.toggled()).toBe(0);
    s.down(1);
    expect(s.toggled()).toBe(0);
    s.up(1);
    expect(s.toggled()).toBe(1);
  });
});

describe("a key held down", () => {
  it("delete repeats, then takes whole words, and stops as the hand leaves it or lets go", () => {
    const s = set();
    void s.keyboard.ask({ title: "A note", value: "one two three four five six seven eight nine ten" });
    s.frames();
    const all = words(s.keyboard).length;
    s.point(1, "back");
    s.down(1);
    expect(words(s.keyboard)).toHaveLength(all - 1);
    s.frames(0.4);
    expect(words(s.keyboard)).toHaveLength(all - 1);
    s.frames(1);
    const letters = words(s.keyboard).length;
    expect(all - letters).toBeGreaterThan(8);
    expect(all - letters).toBeLessThan(14);
    s.point(1, "p");
    s.frames(0.5);
    expect(words(s.keyboard)).toHaveLength(letters);
    s.point(1, "back");
    s.frames(1.5);
    expect(letters - words(s.keyboard).length).toBeGreaterThan(18);
    const left = words(s.keyboard);
    s.up(1);
    s.frames(1);
    expect(words(s.keyboard)).toBe(left);
  });

  it("a letter doesn't repeat; a terminal's arrow does", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.frames();
    s.point(1, "g");
    s.down(1);
    s.frames(2);
    s.up(1);
    expect(words(s.keyboard)).toBe("xg");
    const sent: string[] = [];
    s.keyboard.live({ title: "A terminal", onKey: (b) => void sent.push(b) });
    s.frames();
    s.point(1, "up");
    s.down(1);
    s.frames(1);
    s.up(1);
    expect(sent.length).toBeGreaterThan(4);
    expect(new Set(sent)).toEqual(new Set(["\x1b[A"]));
  });
});

describe("each hand sees its own key", () => {
  it("both are marked and felt, a pressed one more brightly, and the board isn't painted for it", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.point(0, "a");
    s.point(1, "l");
    s.frames(0.2);
    const one = 20 * 9;
    expect(s.marks().visible).toBe(true);
    expect(s.marks().geometry.drawRange.count).toBe(one * 2);
    expect(new Set(s.ticks)).toEqual(new Set([0, 1]));
    const was = painted;
    s.point(0, "s");
    s.point(1, "k");
    s.frames(0.2);
    expect(painted).toBe(was);
    expect(s.ticks.length).toBeGreaterThanOrEqual(4);
    const bright = () => { const c = s.marks().geometry.getAttribute("color"); return Array.from({ length: s.marks().geometry.drawRange.count / one }, (_x, m) => c.getW(m * 61 + 60) > 0.5); };
    expect(bright()).toEqual([false, false]);
    s.down(1);
    s.frames();
    expect(bright().filter(Boolean)).toHaveLength(1);
    s.up(1);
    s.frames(0.3);
    expect(bright()).toEqual([false, false]);
  });

  it("no mark where no hand is on a key, and none left after it is put away and brought back", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name" });
    s.point(1, "l");
    s.frames(0.1);
    s.keyboard.cancel();
    void s.keyboard.ask({ title: "Another" });
    s.rays[1] = new THREE.Raycaster(RIGHT.clone(), new THREE.Vector3(0, 1, 0));
    s.frames(0.1);
    expect(s.marks().visible).toBe(false);
  });

  it("a page that has only `aim` and `press` types as it did", () => {
    const s = set();
    void s.keyboard.ask({ title: "A name", value: "x" });
    s.keyboard.aim("kb:g");
    s.keyboard.update(1);
    expect(s.marks().visible).toBe(true);
    s.keyboard.press("kb:g");
    expect(words(s.keyboard)).toBe("xg");
    expect(MENU_AIM.pressed[0]).toBeGreaterThan(MENU_AIM.tick[0]);
  });
});

it("a row to type in opens the keyboard with what it holds, and a client above is never told it", async () => {
  const { createControls } = await import("../src/ui/model.js");
  const { pressMenu } = await import("../src/menu-press.js");
  const controls = createControls({ title: "A world" });
  let name = "Bell tower";
  controls.add({ id: "name", section: "play", kind: "field", label: "Name it", holds: () => name, act: (typed) => void (name = typed ?? "") });
  const asked: unknown[] = [];
  pressMenu(controls, {} as never, "act:name", { section: () => "play", setSection() {}, ask: async (o: unknown) => (asked.push(o), "Bell towers") } as never);
  await Promise.resolve();
  await Promise.resolve();
  expect(asked).toMatchObject([{ value: "Bell tower" }]);
  expect(name).toBe("Bell towers");
  const { readFileSync } = await import("node:fs");
  for (const f of ["ui/port-below.ts", "menu-above.ts"]) expect(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).not.toMatch(/\bholds\b\s*[:?]/);
});
