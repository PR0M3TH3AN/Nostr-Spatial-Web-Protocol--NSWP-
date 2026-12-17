import { Circuits } from "../src/circuits.js";
import { controllerHint, obstacle } from "../src/use-badge.js";
import { expect, it } from "vitest";
import { DeviceInputs, readInputs, desktopUse } from "../src/input-map.js";
import { inputRows } from "../src/input-tools.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { pumpHouse } from "../src/pump.js";
import type { Forge } from "../src/forge.js";
import { layout, type Studio } from "../src/voxel/studio.js";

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

it("reserves item triggers, indicates grip and explains gate obstructions", () => {
  expect(controllerHint(undefined, false, false, false, false)).toBe("Trigger");
  expect(controllerHint(undefined, false, false, false, true)).toBe("Stow item");
  expect(controllerHint({ vr: "A" }, false, false, false, true)).toBe("A");
  expect(controllerHint({ vr: "A" }, true, false, false, true)).toBe("Grip");
  expect(controllerHint({ vr: "A" }, true, true, true, true)).toBe("Release grip");
  expect(obstacle("BLOCKED")).toMatch(/step clear/i);
  expect(obstacle("JAMMED")).toMatch(/crate/);
  expect(obstacle("OPENING")).toBeUndefined();
});
it("records refused inputs locally without sending signals or changing world state", () => {
  const circuits = new Circuits();
  circuits.send(1, true);
  let sent = 0;
  circuits.onSignal(() => sent++);
  for (let i = 0; i < 18; i++) circuits.refused(1, "valve", "LOCKED");
  circuits.refused(2, "panel", "NO TRACK");
  expect(sent).toBe(0);
  expect(circuits.active(1)).toBe(true);
  expect(circuits.active(2)).toBe(false);
  expect(circuits.trace).toHaveLength(16);
  expect(circuits.trace[0]).toMatchObject({ source: "panel", reason: "NO TRACK", on: false });
  expect(circuits.trace[1]).toMatchObject({ source: "valve", reason: "LOCKED", on: true });
});

it("keeps device overrides out of world saves and swaps them back to live world settings", () => {
  const input = new DeviceInputs(),
    world = Object.freeze({ desktop: "F", vr: "A" } as const);
  const other = new DeviceInputs();
  input.set({ desktop: "E", vr: "Trigger", placement: "Left" });
  expect(input.resolve(world)).toEqual({ desktop: "E", vr: "Trigger", placement: "Left", touch: "Use" });
  expect(desktopUse(input.resolve(world), "KeyF")).toBe(false);
  expect(other.resolve(world).desktop).toBe("F");
  expect(() => input.set({ desktop: "Escape" } as never)).toThrow();
  input.set({});
  expect(input.resolve(world).vr).toBe("A");
  expect(input.resolve().desktop).toBe("E / F");
  expect(world).toEqual({ desktop: "F", vr: "A" });
});

it("rejects ambiguous keys, unsafe labels, orphaned controls and invalid modes", () => {
  const aux = { name: "Prime", desktop: "H", vr: "B" };
  const alt = { name: "Drain", desktop: "K", vr: "Y" };
  expect(readInputs({aux, alt})).toEqual({aux, alt});
  for (const conflict of [{name:"pRime"}, {name:"Use"}, {name:"<script>"}, {vr:"B"}, {desktop:"E"},
      {desktop:"H"}, {desktop:"W"}, {vr:"X"}, {script:true}])
    expect(() => readInputs({aux, alt:{...alt,...conflict}})).toThrow();
  const device = new DeviceInputs();
  device.set({desktop:"E"});
  expect(device.resolve(readInputs({desktop:"F", aux:{...aux, desktop:"E"}})).desktop).toBe("F");
  expect(device.resolve().desktop).toBe("E");
  const studio = pumpHouse(true).studio!;
  const button = studio.signs!.find(s=>s.hold)!;
  expect(()=>layout({...studio,inputs:{}})).toThrow();
  expect(()=>layout({...studio,signs:[{...button, action:"start"}]})).toThrow();
});

it("edits two actions by slot and keeps existing buttons linked when renamed", async () => {
  const a = pumpHouse(true), blockout = {state:a.studio!};
  const refused: string[] = [];
  const f = { blockout, displays:{draft:{}}, refreshActions(){},
    refuse:(s:string)=>refused.push(s), change:(next:Studio)=>{blockout.state=next}
  } as unknown as Forge;
  const rows = inputRows(f,false,()=>false);
  const click = (id:string, value?:string)=>rows.find(r=>r.id==="fg-access-input-"+id)!.act(value);
  await click("aux-edit");
  await click("aux-name","Flush");
  await click("aux-remove");
  await click("alt-edit");
  await click("alt-name","Drain");
  await click("alt-vr-b");
  await click("alt-desktop-k");
  expect(refused).toHaveLength(2);
  const b = applyEdit(a,difference(a.studio!,blockout.state)).studio!;
  expect(b.inputs?.alt).toEqual({name:"Drain", desktop:"K", vr:"Y"});
  expect(b.inputs?.aux?.name).toBe("Flush");
  expect(b.signs?.find(p=>p.hold)?.input).toBe("aux");
});

it("never replays a press or loses steady machine state under an overlapping hold", () => {
  const c = new Circuits(), signs = pumpHouse(true).studio!.signs!;
  const p = signs.find(s=>s.hold)!;
  c.configure(signs);
  const seen:boolean[] = [];
  c.onSignal(s=>seen.push(s.on));
  c.press(p);
  c.press(p);
  expect(c.localHold).toBe(4);
  c.send(3,false);
  expect(c.active(3)).toBe(true);
  c.release();
  c.release();
  expect(seen).toEqual([true,false]);
  c.send(3,true);
  c.press(p);
  c.release();
  expect(c.active(3)).toBe(true);
  c.send(3,false);
  c.remoteHolds(65535);
  expect(c.active(1)).toBe(false);
  expect(c.active(3)).toBe(true);
  c.press(p);
  c.remoteHolds(0);
  expect(c.active(3)).toBe(true);
  c.release();
  expect(seen).toEqual([true,false,true,false,false]);
});
