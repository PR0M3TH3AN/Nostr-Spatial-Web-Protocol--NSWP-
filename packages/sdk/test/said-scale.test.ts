import { expect, it, vi } from "vitest";
import { Group, Vector3, Raycaster } from "three";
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
