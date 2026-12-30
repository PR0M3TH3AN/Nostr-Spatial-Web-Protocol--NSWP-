// At a desk each key does one thing: with a flashlight in hand F is that and nothing else, T is its laser, and E does all
// that F does with anything else in hand. The page's keys are stand-ins, heard in a browser's own order; the kit's own use
// under the middle dot, which asks the same `usesThings`, is tried in a browser (trials/forge-rifle-lamp.mjs).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBrisk } from "../src/brisk.js";
import { addItemControls } from "../src/item-controls.js";
import { usesThings } from "../src/means.js";
import type { Play } from "../src/play.js";
import { tellReplies } from "../src/replies-up.js";
import { createControls } from "../src/ui/model.js";

type Ev = Record<string, unknown>;
let heard: { type: string; fn: (e: Ev) => void; first: boolean }[] = [];
const done: (() => void)[] = [];
beforeEach(() => {
  heard = [];
  const add = (type: string, fn: (e: Ev) => void, o?: unknown) => void heard.push({ type, fn, first: o === true });
  const remove = (type: string, fn: (e: Ev) => void) => void (heard = heard.filter((h) => h.type !== type || h.fn !== fn));
  vi.stubGlobal("addEventListener", add);
  vi.stubGlobal("removeEventListener", remove);
  vi.stubGlobal("document", { addEventListener() {}, removeEventListener() {}, pointerLockElement: {}, exitPointerLock() {} });
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: /fine/.test(q) }));
});
afterEach(() => {
  for (const end of done.splice(0)) end();
  vi.unstubAllGlobals();
});
const send = (type: "keydown" | "keyup", code: string, more: Ev = {}) => {
  let stopped = false;
  const e: Ev = { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, defaultPrevented: false, ...more, preventDefault() { e.defaultPrevented = true; }, stopImmediatePropagation() { stopped = true; } };
  const list = heard.filter((h) => h.type === type);
  for (const h of [...list.filter((h) => h.first), ...list.filter((h) => !h.first)]) if (!stopped) h.fn(e);
};
const press = (code: string, more: Ev = {}) => (send("keydown", code, more), send("keyup", code, more));

function atADesk({ brisk = false, lamp = true, held = true } = {}) {
  const controls = createControls({ title: "The Range" });
  controls.setMoving("intense");
  const did: string[] = [];
  const page = { away: false };
  if (brisk) {
    const body = createBrisk({
      controls, dom: { addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement, camera: { fov: 60, updateProjectionMatrix() {} }, eye: 1.6,
      asked: () => true, covered: () => false, sight: () => ({ button: held, up: false }), where: () => [0, 0], canStand: () => true, move() {},
    });
    body.update(0.01);
    done.push(() => body.dispose());
  }
  const means = controls.means([{ meaning: "use" }]);
  means.on("use", () => void did.push("use"));
  const on = { lamp: false, laser: false };
  const play = held ? ({ does: { use: "Fire", second: "Reload" }, use: () => void did.push("fire"), second: () => void did.push("reload") } as unknown as Play) : null;
  const item = addItemControls(controls, {
    play: () => play,
    holdingHand: () => -1,
    keysAway: () => page.away,
    lamps: { has: () => ({ lamp: held && lamp, laser: held }), lit: () => on, set: (lit) => (Object.assign(on, lit), void did.push(...Object.entries(lit).map(([k, v]) => `${k} ${v ? "on" : "off"}`))) },
  });
  done.push(() => item.dispose());
  const does = (code: string, more?: Ev) => (did.splice(0), press(code, more), did.splice(0));
  return { does, page };
}

describe("one key, one thing", () => {
  it("with a flashlight in hand: F is that, T the laser, R reloads and E uses", () => {
    for (const brisk of [false, true]) {
      const { does } = atADesk({ brisk });
      expect(["KeyF", "KeyF", "KeyT", "KeyE", "KeyR"].map((k) => does(k))).toEqual([["lamp on"], ["lamp off"], ["laser on"], ["use"], ["reload"]]);
      for (const end of done.splice(0)) end();
    }
  });

  it("held down, F turns it once and still uses nothing", () => {
    const { does } = atADesk();
    expect(does("KeyF")).toEqual(["lamp on"]);
    expect(does("KeyF", { repeat: true })).toEqual([]);
  });

  it("with nothing in hand, or a thing without a lamp, F uses; E does too where the world moves briskly", () => {
    for (const o of [{ held: false }, { lamp: false }]) {
      expect(["KeyF", "KeyE"].map((k) => atADesk(o).does(k))).toEqual([["use"], []]);
      for (const end of done.splice(0)) end();
      expect(["KeyF", "KeyE"].map((k) => atADesk({ ...o, brisk: true }).does(k))).toEqual([["use"], ["use"]]);
      for (const end of done.splice(0)) end();
    }
    expect([usesThings("KeyF"), usesThings("KeyE")]).toEqual([true, false]);
  });

  it("walking slowly on Alt, or crouched on Ctrl, the keys are the same keys", () => {
    const { does } = atADesk({ brisk: true });
    send("keydown", "AltLeft", { altKey: true });
    expect(["KeyF", "KeyT", "KeyE", "KeyR"].map((k) => does(k, { altKey: true }))).toEqual([["lamp on"], ["laser on"], ["use"], ["reload"]]);
    send("keyup", "AltLeft");
    send("keydown", "ControlLeft", { ctrlKey: true });
    // The page refuses the browser Ctrl with a game's key (keep-open.ts): the press comes refused, and is still theirs.
    expect(["KeyF", "KeyE", "KeyR"].map((k) => does(k, { ctrlKey: true, defaultPrevented: true }))).toEqual([["lamp off"], ["use"], ["reload"]]);
    send("keyup", "ControlLeft");
    // Without either, Alt and Ctrl are the browser's.
    expect(["KeyF", "KeyT", "KeyR"].map((k) => does(k, { altKey: true }))).toEqual([[], [], []]);
  });

  it("leaves its keys to a page that builds, and to one that took the press", () => {
    const { does, page } = atADesk();
    expect(["KeyF", "KeyR"].map((k) => does(k, { defaultPrevented: true }))).not.toContainEqual(["lamp on"]);
    page.away = true;
    expect(["KeyT", "KeyE", "KeyR"].map((k) => does(k))).toEqual([[], [], []]);
  });

  it("leaves F to an open conversation, moving either way", () => {
    const { does } = atADesk();
    const talk = {};
    tellReplies(talk, () => false);
    expect(does("KeyF")).not.toContain("lamp on");
    tellReplies(talk, null);
    expect(does("KeyF")).toEqual(["lamp on"]);
  });
});
