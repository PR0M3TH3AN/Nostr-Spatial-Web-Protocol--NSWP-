import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { UiAction } from "nswp-sdk/ui";
import { Forge } from "../src/forge.js";
import { toolWord } from "../src/hand-buttons.js";
import { floorTools } from "../src/new-kinds.js";
import { floorRows } from "../src/stair-tool.js";
import { deletePiece } from "../src/delete-chosen.js";
import { digsFor } from "../src/voxel/cellars.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { ends } from "../src/voxel/stairs.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";

afterEach(() => { floorTools.open = false; vi.unstubAllGlobals(); });
const room: Block = { type: "room", x: 0, y: 4000, z: 0, w: 12000, d: 9000, h: 3000, thickness: 200, finish: "gray", roof: true };

/** A real Forge with one room on no ground, so that no mesh worker is asked. */
async function forge(blocks: Block[] = [room]) {
  vi.stubGlobal("Worker", class { postMessage() {} });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const say = vi.fn();
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say, add() {}, means: () => ({ done() {} }) }, sound() {}, note() {} } as unknown as WorldKit,
    normalize({ seed: 7, studio: { ...studio(), motion: { gravity: 16, buoyancy: 100, swim: false, ground: false }, blocks } }));
  await f.build();
  f.view.active = true;
  f.showScale = false;
  const rows = new Map<string, UiAction>();
  floorRows(f, (r) => { rows.set(r.id, r); });
  const shown = () => [...rows.values()].filter((r) => !r.hidden?.()).map((r) => r.id);
  const press = async (id: string) => { expect(shown()).toContain(id); await rows.get(id)!.act(); };
  /** A ray from one place in the world to another, in metres, as a mouse or a controller gives it. */
  const point = (from: number[], to: number[]) => { const o = new THREE.Vector3(...from); const d = new THREE.Vector3(...to).sub(o).normalize(); f.group.updateMatrixWorld(); return f.hit(f.group.localToWorld(o), d); };
  const tap = async (from: number[], to: number[]) => { const at = point(from, to)!; f.begin(at.clone(), "mouse"); await vi.waitFor(() => expect(f.ready).toBe(true)); };
  return { f, say, shown, press, point, tap };
}

it("keeps the rows out of the menus until the constant is on", async () => {
  const { f, shown } = await forge();
  f.setMode("off", "select");
  f.blockout.pick = { light: false, index: 0 };
  expect(floorTools.open).toBe(false);
  expect(shown()).toEqual([]);
  floorTools.open = true;
  expect(shown()).toEqual(["fg-room-above", "fg-room-below", "fg-stairs"]);
});

it("makes rooms above and below with one press each, and Undo takes each back whole", async () => {
  const { f, press } = await forge(), first = await stateRoot(f.recipe());
  floorTools.open = true;
  f.setMode("off", "select");
  f.blockout.pick = { light: false, index: 0 };
  await press("fg-room-above");
  const above = await stateRoot(f.recipe());
  expect(f.blockout.state.blocks.map((b) => [b.y, !!b.roof, !!b.closed])).toEqual([[4000, false, false], [7200, true, true]]);
  expect(f.blockout.state.stairs).toHaveLength(1);
  expect(f.blockout.pick).toMatchObject({ index: 1 });
  f.blockout.pick = { light: false, index: 0 };
  await press("fg-room-below");
  expect(f.blockout.state.blocks[2]).toMatchObject({ y: 400, dug: true, lid: 400 });
  expect(f.blockout.state.stairs).toHaveLength(2);
  const all = await stateRoot(f.recipe());
  // Delete the room in the middle: both stairs go. One Undo brings the three back.
  const s = structuredClone(f.blockout.state);
  deletePiece(s, 0);
  f.blockout.pick = null;
  await f.change(s);
  expect(f.blockout.state.stairs).toBeUndefined();
  await f.undo();
  expect(await stateRoot(f.recipe())).toBe(all);
  await f.undo();
  expect(await stateRoot(f.recipe())).toBe(above);
  await f.undo();
  expect(await stateRoot(f.recipe())).toBe(first);
  await f.redo();
  expect(await stateRoot(f.recipe())).toBe(above);
});

it("builds a stair from two landings, seen before the second press", async () => {
  const upper: Block = { ...room, y: 7200, closed: true };
  const { f, say, shown, press, point, tap } = await forge([{ ...room, roof: undefined }, upper]);
  floorTools.open = true;
  await press("fg-stairs");
  const eye = [6, 5.6, 7];
  point(eye, [2, 4, 4.5]);
  expect([f.stairs.ghost.visible, f.stairs.ghost.count]).toEqual([true, 1]);
  await tap(eye, [2, 4, 4.5]);
  expect(f.stairs.first).toMatchObject({ room: 0, x: 2000, z: 4500 });
  // At the ceiling, too near: it says so, and shows the turn that fits.
  point(eye, [4, 7, 4.5]);
  expect(f.stairs.words).toMatch(/^Needs .* m more length\. This one fits: turning back/);
  const far = point(eye, [6.4, 7, 4.5])!;
  expect(f.stairs.words).toMatch(/^17 steps of 188 mm, straight/);
  expect(f.stairs.ghost.count).toBeGreaterThan(16);
  // In a headset the answer is said, once each time it changes.
  const xr = vi.spyOn(f, "inXR", "get").mockReturnValue(true);
  say.mockClear();
  for (const x of [4, 4.1, 4.2, 6.3, 6.4]) point(eye, [x, 7, 4.5]);
  expect(say.mock.calls.flat().map((t: string) => t.slice(0, 5))).toEqual(["Needs", "17 st"]);
  expect(f.wrist.hint).toBe(f.stairs.words);
  expect(toolWord(f)).toBe("Place stairs");
  xr.mockRestore();
  // Turning the table between the two landings keeps the first. Held still, nothing is worked out again.
  f.cancel();
  expect(f.stairs.first).toBeDefined();
  const look = vi.spyOn(f.stairs as unknown as { look(): void }, "look");
  point(eye, [6.4, 7, 4.5]);
  expect(look).not.toHaveBeenCalled();
  f.begin(far, "mouse");
  await vi.waitFor(() => expect(f.blockout.state.stairs).toHaveLength(1));
  await vi.waitFor(() => expect(say.mock.calls.flat().join()).toMatch(/Stairs built/));
  expect(ends(f.blockout.state.blocks, f.blockout.state.stairs)).toEqual([[0, 1]]);
  // Pressed, it is chosen, and can go.
  await tap([4, 5.6, 7], [4, 4.6, 5]);
  expect(shown()).toContain("fg-stairs-remove");
  await press("fg-stairs-remove");
  expect(f.blockout.state.stairs).toBeUndefined();
  expect(f.blockout.state.blocks.some((b) => b.id)).toBe(false);
  await f.undo();
  expect(f.blockout.state.stairs).toHaveLength(1);
});

it("refuses in words where no stair can go", async () => {
  const { f, press, point, tap } = await forge([{ ...room, roof: undefined }]);
  floorTools.open = true;
  await press("fg-stairs");
  await tap([6, 5.6, 7], [2, 4, 4.5]);
  point([6, 5.6, 7], [6, 4, 4.5]);
  expect(f.stairs.words).toMatch(/no room over or under/);
  await tap([6, 5.6, 7], [6, 4, 4.5]);
  expect(f.refused.why).toMatch(/no room over or under/);
  expect(f.blockout.state.stairs).toBeUndefined();
});

it("cuts the sea's sheet open for a cellar below its level, and for nothing else", async () => {
  const { f } = await forge([{ ...room, roof: undefined }]), { water } = f.blockout;
  const inside = water as unknown as { base: THREE.ShaderMaterial; plan: unknown; waterLevel(x: number, z: number): number };
  expect(inside.base.defines.DUG).toBeUndefined();
  const digs = digsFor(layout({ ...studio(), blocks: [{ ...room, roof: undefined, y: 400, dug: true }] }).blocks, undefined);
  inside.plan = { wet: true };
  inside.waterLevel = () => 2000;
  vi.spyOn(water as unknown as { dress(): void }, "dress").mockImplementation(() => {});
  water.keepOut(digs);
  expect(inside.base.defines.DUG).toBe(1);
  expect(inside.base.uniforms.dug.value).toHaveLength(2);
  expect(inside.base.fragmentShader).toContain("if(inDug(p))discard;");
  water.keepOut([]);
  expect(inside.base.defines.DUG).toBeUndefined();
});
