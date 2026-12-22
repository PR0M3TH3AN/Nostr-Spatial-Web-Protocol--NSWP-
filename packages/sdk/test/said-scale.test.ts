import { expect, it, vi } from "vitest";
import { Euler, Group, Quaternion, Vector3, Raycaster } from "three";
import { createControls } from "../src/ui/model.js";
import { createSaidLine, SAID_LINE } from "../src/said-line.js";

it("keeps a terrain warning readable and its More target aligned across wrist and table scales", () => {
  const controls = createControls({ title: "Forge" });
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    const table = new Group(), menu = new Group();
    table.add(menu);
    menu.add(line.object);
    const head = new Vector3(1, 1.6, 2), look = new Vector3(0, 0, -1);
    controls.say("Ground unchanged.", "Try a narrower stroke.");
    for (const s of [1, .017, .0017, 2, 1]) {
      table.scale.setScalar(s);
      table.position.set(-1, .2, .3);
      table.rotation.y = .7;
      menu.scale.setScalar(.45);
      for (const open of [false, true]) {
        const reach = open ? .48 : SAID_LINE.ahead;
        const at = head.clone().addScaledVector(look, reach);
        at.y -= SAID_LINE.below;
        line.update(.02, head, look, menu, true, open ? { at, up: false } : null);
        expect(line.object.getWorldScale(new Vector3()).x).toBeCloseTo(reach / SAID_LINE.ahead);
        const aim = at.clone().sub(head);
        aim.y -= .016;
        expect(line.hit(new Raycaster(head, aim.normalize()))).toBe(true);
      }
    }
  } finally { vi.unstubAllGlobals(); }
});

it("lies along a menu on the arm, below its lower edge, and stands upright under one that floats", () => {
  const controls = createControls({ title: "Grove" });
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    const menu = new Group();
    menu.scale.setScalar(.45);
    menu.add(line.object);
    const head = new Vector3(0, 1.6, 0), look = new Vector3(0, 0, -1), at = new Vector3(-.2, 1.2, -.25);
    const lies = new Quaternion().setFromEuler(new Euler(-1.2, .3, .1));
    menu.quaternion.copy(lies);
    controls.say("No pictures are fetched or shown.");
    line.update(.02, head, look, menu, true, { at, up: false, lies });
    line.object.updateWorldMatrix(true, false);
    expect(Math.abs(line.object.getWorldQuaternion(new Quaternion()).dot(lies))).toBeCloseTo(1);
    // Its middle is straight down the menu from the edge it hangs from: none of it is over the menu.
    const down = line.object.getWorldPosition(new Vector3()).sub(at).applyQuaternion(lies.clone().invert());
    expect(down.x).toBeCloseTo(0);
    expect(down.z).toBeCloseTo(0);
    expect(down.y).toBeLessThan(0);
    line.update(.02, head, look, menu, true, { at, up: false, lies: null });
    line.object.updateWorldMatrix(true, false);
    expect(new Vector3(0, 1, 0).applyQuaternion(line.object.getWorldQuaternion(new Quaternion())).y).toBeCloseTo(1);
  } finally { vi.unstubAllGlobals(); }
});
