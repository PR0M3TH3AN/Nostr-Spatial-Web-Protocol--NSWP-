/** A menu that is opened before the headset draws its first frame (a world's own, on going into VR) is never seen without its words. */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createConsole } from "../src/console.js";
import { createControls } from "../src/ui/model.js";

const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  vi.stubGlobal("Path2D", class {});
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } });
});
afterEach(() => vi.unstubAllGlobals());

function world() {
  const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100), grips = [new THREE.Group(), new THREE.Group()];
  camera.position.set(0, 1.6, 0);
  rig.add(camera, ...grips);
  scene.add(rig);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "tools", label: "Tools" });
  controls.add({ id: "raise", section: "tools", label: "Raise", act: () => {} });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  return {
    controls, con,
    frame(presenting = true) { scene.updateMatrixWorld(true); con.update(1 / 72, camera, presenting); },
    /** The menu's sheet, if it is in sight, and whether it has a picture. */
    sheet() {
      let seen: boolean | undefined;
      con.group.traverseVisible((o) => { if (o.name === "sheet") seen = !!((o as THREE.Mesh).material as THREE.MeshBasicMaterial).map; });
      return seen;
    },
  };
}

it("opened before the first frame, it comes up with its words", () => {
  const w = world();
  w.controls.signal("show:tools");
  expect(w.con.describe().open).toBe(true);
  w.frame();
  expect(w.sheet()).toBe(true);
});

it("so it does on the next visit to VR, and where it is opened later", () => {
  const w = world();
  w.frame();
  expect(w.sheet()).toBeUndefined();
  w.controls.signal("show:tools");
  w.frame();
  expect(w.sheet()).toBe(true);
  w.frame(false);
  expect(w.sheet()).toBeUndefined();
  w.controls.signal("show:tools");
  w.frame();
  expect(w.sheet()).toBe(true);
});
