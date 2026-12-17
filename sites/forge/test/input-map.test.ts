import { expect, it } from "vitest";
import { readInputs, desktopUse } from "../src/input-map.js";
import { inputRows } from "../src/input-tools.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { pumpHouse } from "../src/pump.js";
import type { Forge } from "../src/forge.js";
import type { Studio } from "../src/voxel/studio.js";

it("limits use to allowed bindings and keeps E and F for older worlds", () => {
  expect(desktopUse(undefined, "KeyE")).toBe(true);
  expect(desktopUse(undefined, "KeyF")).toBe(true);
  expect(desktopUse({ desktop: "F" }, "KeyE")).toBe(false);
  expect(desktopUse({ desktop: "E" }, "KeyF")).toBe(false);
  expect(desktopUse({ desktop: "F" }, "KeyF")).toBe(true);
  for (const bad of [
    null,
    [],
    { vr: "X" },
    { touch: "<script>" },
    { placement: "Top" },
    { action: "url" },
    { desktop: "Escape" },
  ])
    expect(() => readInputs(bad)).toThrow();
});
it("shares touch labels between the HUD and world, round trips bindings and removes defaults", async () => {
  const a = pumpHouse();
  const blockout = { state: a.studio! };
  const f = {
    blockout,
    change: async (next: Studio) => {
      blockout.state = next;
    },
  } as unknown as Forge;
  const rows = [...inputRows(f, false, () => false), ...inputRows(f, true, () => false)];
  const click = (id: string) => rows.find((r) => r.id === "fg-" + id)!.act();
  await click("access-input-desktop-f");
  await click("hud-input-touch-interact");
  await click("hud-input-placement-right");
  expect(rows.find((r) => r.id === "fg-access-input-touch-interact")!.on!()).toBe(true);
  expect(blockout.state.inputs).toEqual({ vr: "A", desktop: "F", touch: "Interact", placement: "Right" });
  const b = applyEdit(a, difference(a.studio!, blockout.state));
  expect(b.studio!.inputs).toEqual(blockout.state.inputs);
  await click("access-input-desktop-ef");
  await click("access-input-vr-trigger");
  await click("access-input-touch-use");
  await click("hud-input-placement-center");
  expect(applyEdit(b, difference(b.studio!, blockout.state)).studio!.inputs).toBeUndefined();
});
