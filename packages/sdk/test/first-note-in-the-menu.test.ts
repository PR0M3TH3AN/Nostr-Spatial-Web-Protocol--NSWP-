/**
 * The note "How you move", the first time in a headset (comfort-controls.ts), in the menu that comes up with it
 * (console.ts): it goes by itself where nobody touches the menu, and never takes the menu from under somebody's hand,
 * nor puts back a way of moving they changed meanwhile.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CASUAL_COMFORT, INTENSE_COMFORT } from "../src/actions.js";
import { keepComfort, MOVE_NOTE } from "../src/comfort-controls.js";
import { createConsole } from "../src/console.js";
import { createControls } from "../src/ui/model.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
const store = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const k of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[k];
});

/** A newcomer in a headset, with the menu up at the note. */
const arrived = () => {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const grips = [new THREE.Group(), new THREE.Group()];
  rig.add(...grips);
  const pad = { axes: [0, 0, 0, 0], buttons: [] };
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [{ handedness: "right", gamepad: pad }] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "wallet", label: "Wallet" });
  for (let i = 0; i < 40; i++) controls.add({ id: `w${i}`, section: "wallet", label: `Row ${i}`, act: () => {} });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  let start = () => {};
  const keeper = keepComfort({ controls, presenting: () => true, onSessionStart: (fn) => ((start = fn), () => {}) });
  start();
  const frames = (n = 20) => {
    for (let i = 0; i < n; i++) (scene.updateMatrixWorld(true), con.update(0.05, camera, true));
  };
  frames();
  expect(con.describe()).toMatchObject({ open: true, section: "how-you-move" });
  const kept = () => JSON.parse(store.get("nswp:comfort") ?? "null") as { move: string } | null;
  const wait = (s: number) => (vi.advanceTimersByTime(s * 1000), frames(2));
  return { controls, con, keeper, frames, wait, kept, pad };
};

describe("the note How you move, the first time in a headset", () => {
  it("goes with the menu by itself where nobody touched it, and the smooth way is kept", () => {
    const t = arrived();
    t.wait(MOVE_NOTE.stays + 1);
    expect(t.con.describe().open).toBe(false);
    expect([t.keeper.comfort.move, t.kept()?.move]).toEqual([INTENSE_COMFORT.move, INTENSE_COMFORT.move]);
  });

  it("leaves the menu as it is once they pressed an arrow of the tabs: it goes when they put it away", () => {
    const t = arrived();
    t.wait(9);
    t.con.press("sheet:tabs-right");
    t.wait(MOVE_NOTE.stays);
    expect(t.con.describe()).toMatchObject({ open: true, section: "how-you-move" });
    expect(t.kept()?.move).toBe(INTENSE_COMFORT.move);
    t.con.press("sheet:close");
    t.frames(2);
    expect(t.con.describe().open).toBe(false);
    expect(t.controls.view().sections.some((s) => s.id === "how-you-move")).toBe(false);
  });

  it("goes at once with either of its own presses", async () => {
    for (const [row, way] of [["how-casual", CASUAL_COMFORT], ["how-intense", INTENSE_COMFORT]] as const) {
      store.clear();
      const t = arrived();
      expect(t.con.pressLabelled(row === "how-casual" ? MOVE_NOTE.steps : MOVE_NOTE.smooth)).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      t.frames(2);
      expect([row, t.con.describe().open, t.kept()?.move]).toEqual([row, false, way.move]);
    }
  });

  it("never puts back a way of moving they chose in the menu meanwhile, by the clock or as the menu closes", () => {
    for (const ends of ["clock", "closed"]) {
      store.clear();
      const t = arrived();
      t.wait(3);
      t.keeper.setComfort(CASUAL_COMFORT, true);
      if (ends === "closed") t.con.press("sheet:close");
      t.wait(MOVE_NOTE.stays + 1);
      expect([ends, t.keeper.comfort.move, t.kept()?.move]).toEqual([ends, CASUAL_COMFORT.move, CASUAL_COMFORT.move]);
    }
  });
});
