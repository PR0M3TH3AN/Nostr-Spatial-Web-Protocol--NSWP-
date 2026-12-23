import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createConsole } from "../src/console.js";
import { createControls } from "../src/ui/model.js";

/**
 * What the other hand's ray meets with the menu open on the arm: the arch, the world's tile, and the menu's bar beside
 * them, about as high (`FOREARM.menu`, 2026-12-22). The poses are trials/arm-place.mjs's, built from a real Quest 3
 * controller's grip as there; the bar has four keys, so its keys stand before the arch if it is on the pressing hand's side.
 */
const GRIP_OFFSET_LEFT = new THREE.Matrix4().fromArray([0.9925461411476135, 1.0736208366779465e-8, -0.12186933308839798, 0, 0.08617459982633591, 0.70710688829422, 0.7018360495567322, 0, 0.08617466688156128, -0.7071067094802856, 0.7018362283706665, 0, -0.003979803062975407, -0.015857873484492302, 0.04964183, 1]);
const DEG = Math.PI / 180;
const turn = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * DEG, yaw * DEG, roll * DEG, "YXZ"));
const PALM_UP = turn(0, 0, 90);

function worn() {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  camera.rotation.x = -30 * DEG;
  rig.add(camera);
  const grips = [new THREE.Group(), new THREE.Group()] as const;
  rig.add(...grips);
  scene.add(rig);
  const session = { inputSources: [] };
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "travel", label: "Travel", icon: "door" });
  for (let i = 0; i < 4; i++) controls.add({ id: `k${i}`, section: "travel", icon: "door", label: `Key ${i}`, hotbar: true, act: () => {} });
  controls.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
  controls.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
  controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  ["left", "right"].forEach((handedness, i) => grips[i]!.dispatchEvent({ type: "connected", data: { handedness } } as never));
  grips[1].position.set(0.25, 0.9, -0.2);
  /** The left controller's ray at `x`, `up` and `ahead` of the eyes, turned so, for a second and a half. */
  const pose = (x: number, up: number, ahead: number, q: THREE.Quaternion) => {
    new THREE.Matrix4().compose(new THREE.Vector3(x, 1.6 + up, -ahead), q, new THREE.Vector3(1, 1, 1)).multiply(GRIP_OFFSET_LEFT).decompose(grips[0].position, grips[0].quaternion, new THREE.Vector3());
    for (let t = 0; t < 1.5; t += 0.02) {
      scene.updateMatrixWorld(true);
      con.update(0.02, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  const middle = (name: string) => con.group.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  /** What a ray from `from` through the middle of a drawn thing is on. */
  const on = (from: THREE.Vector3, name: string) => con.pick(new THREE.Raycaster(from, middle(name).sub(from).normalize()));
  return { con, pose, middle, on };
}
/** The pressing hand, 20 cm to the right of the eyes, 20 cm below and 10 cm ahead: as the trial's. */
const RIGHT = new THREE.Vector3(0.2, 1.4, -0.1);

describe("the arch and the world's tile beside the open menu on the arm", () => {
  beforeEach(() => {
    const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) } as Record<string | symbol, unknown>, {
      get: (t, k) => (k in t ? t[k] : /^create(Linear|Radial|Conic)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), documentElement: {}, addEventListener() {} });
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("localStorage", { getItem: () => "1", setItem() {}, removeItem() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("after a look at the back of the wrist, palm up again: the menu is on the far side, and a press on the arch puts it away", () => {
    const w = worn();
    w.pose(-0.06, -0.3, 0.32, PALM_UP);
    w.con.press("open");
    w.pose(-0.05, -0.3, 0.35, turn(-70, 0, 30));
    w.pose(0.05, -0.3, 0.35, turn(-90, 30, -120));
    w.pose(-0.06, -0.3, 0.32, PALM_UP);
    expect(w.con.open).toBe(true);
    expect(w.con.group.position.x, "away from the right hand").toBeLessThan(w.middle("nswp-arch").x);
    expect(w.on(RIGHT, "nswp-world-tile")).toBe("world");
    const hit = w.on(RIGHT, "nswp-arch");
    expect(hit).toBe("open");
    w.con.press(hit!);
    expect(w.con.open).toBe(false);
  });

  it("opened with the arm held at its own side or before the body, the arch is free to the other hand", () => {
    // Farther across than that, palm up and pointing ahead, the thumb's edge is seen well below the other: the menu is on
    // the other for its words to stand upright.
    for (const x of [-0.2, -0.1, 0]) {
      const w = worn();
      w.pose(x, -0.3, 0.32, PALM_UP);
      w.con.press("open");
      w.pose(x, -0.3, 0.32, PALM_UP);
      expect([w.con.open, w.on(new THREE.Vector3(x + 0.26, 1.4, -0.1), "nswp-arch")], `the arm at ${x}`).toEqual([true, "open"]);
    }
  });

  it("through the menu's bare edge the arch is pressed; through one of its keys, the key", () => {
    const w = worn();
    w.pose(-0.06, -0.3, 0.32, PALM_UP);
    w.con.press("open");
    w.pose(-0.06, -0.3, 0.32, PALM_UP);
    // From the menu's own side, low: every ray at the arch's middle there goes through the bar first.
    const bar = w.con.group.getObjectByName("bar") as THREE.Mesh;
    const arch = w.con.group.getObjectByName("nswp-arch") as THREE.Mesh;
    const seen = { edge: 0, key: 0 };
    for (let x = -0.45; x < -0.1; x += 0.02)
      for (let y = 1.3; y < 1.55; y += 0.02)
        for (let z = -0.35; z < 0.1; z += 0.02) {
          const from = new THREE.Vector3(x, y, z);
          const r = new THREE.Raycaster(from, w.middle("nswp-arch").sub(from).normalize());
          const onBar = r.intersectObject(bar, false)[0];
          const onArch = r.intersectObject(arch, false)[0];
          if (!onBar || !onArch || onArch.distance < onBar.distance) continue;
          const hit = w.con.pick(r);
          expect(hit).not.toBe("pane");
          if (hit === "open") seen.edge++;
          else if (hit?.startsWith("bar:act:k")) seen.key++;
        }
    expect(seen.edge).toBeGreaterThan(0);
    expect(seen.key).toBeGreaterThan(0);
  });
});
