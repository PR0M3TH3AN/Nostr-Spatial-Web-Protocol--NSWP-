import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { UiAction } from "nswp-sdk/ui";
import { attachTools, fitTools, withPieces } from "../src/attach-tools.js";
import { usualFit } from "../src/attach-edit.js";
import { chosen, deleteRow, deleteWall, deleteWords } from "../src/delete-chosen.js";
import { Forge } from "../src/forge.js";
import { attachPieces } from "../src/new-kinds.js";
import { PlacedModels } from "../src/studio-instances.js";
import type { Model } from "../src/studio-model.js";
import { normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";

afterEach(() => { attachPieces.open = false; vi.unstubAllGlobals(); });
const part = { id: 1, name: "Shelf", shape: "Box" as const, finish: "Iron" as const, x: 0, y: 150, z: 0, width: 400, height: 300, depth: 100, yaw: 0 };
const bare: Model = { version: 1, next: 2, parts: [part] }, shelf: Model = { ...bare, fit: usualFit(bare, "wall") };

/** A real Forge with one roofed room on no ground at all, so that no mesh worker is asked. */
async function forge() {
  vi.stubGlobal("Worker", class { postMessage() {} });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const say = vi.fn();
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say, add() {}, means: () => ({ done() {} }) }, sound() {}, note() {} } as unknown as WorldKit,
    normalize({ seed: 7, studio: { ...studio(), motion: { gravity: 16, buoyancy: 100, swim: false, ground: false },
      blocks: [{ type: "room", x: 0, y: 1000, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray" }] } }));
  await f.build();
  f.view.active = true;
  f.showScale = false;
  const rows = new Map<string, UiAction>(), add = (r: UiAction) => { rows.set(r.id, r); };
  const slides: Record<string, (n: number) => Promise<void>> = {};
  attachTools(f, add, (id, _l, _h, _v, act) => { slides[id] = act; }, () => {});
  const shown = () => [...rows.values()].filter((r) => !r.hidden?.()).map((r) => r.id);
  const press = async (id: string) => { expect(shown()).toContain(id); await rows.get(id)!.act(); };
  const label = (id: string) => { const l = rows.get(id)!.label; return typeof l === "function" ? l() : l; };
  /** Points from inside the room at its wall towards -Z, and presses. */
  const o = new THREE.Vector3(3, 2.5, 3), aim = (x: number, y: number) => f.fastening.aim(o, new THREE.Vector3(x, y, 0.2).sub(o).normalize(), null);
  const drawn = () => { let n = 0; f.group.traverse((m) => { if (m.name.startsWith("forge-object-") && m.visible) n = Math.max(n, (m as THREE.InstancedMesh).count); }); return n; };
  return { f, say, shown, press, label, aim, drawn, slides, poses: () => f.blockout.state.models?.flatMap((a) => a.poses) ?? [] };
}

it("snaps while placing, makes a row, lets go, and Undo goes all the way back", async () => {
  const { f, shown, press, label, aim, drawn, slides, poses, say } = await forge(), first = await stateRoot(f.recipe());
  f.placeModel(shelf, 0, 100, false);
  expect(f.fastening.takes).toBe(true);
  // Closed for a round: no row shows, though the piece snaps.
  expect(shown()).toEqual([]);
  attachPieces.open = true;
  expect(shown()).toEqual(["fg-attach-repeat", "fg-attach-turn"]);
  const at = aim(1.2, 2.5)!;
  expect([f.fastening.ghost.visible, f.fastening.ghost.count]).toEqual([true, 1]);
  await f.fastening.place();
  expect(poses()).toMatchObject([{ x: 1200, z: 250, yaw: 0, fix: { to: 1, side: 0, along: 1000, up: 1500 } }]);
  expect([at.z.toFixed(2), f.blockout.state.blocks[0].id, drawn()]).toEqual(["0.20", 1, 1]);
  // Held still, nothing is worked out again.
  const asked = (f.fastening as unknown as { answer: object }), was = asked.answer;
  aim(1.2, 2.5); const once = asked.answer; aim(1.201, 2.5);
  expect([once === was, asked.answer === once]).toEqual([false, true]);
  f.setMode("off");
  expect([f.fastening.ghost.visible, f.fastening.takes]).toEqual([false, false]);
  expect(shown()).toEqual(["fg-attach-pick", "fg-attach-repeat", "fg-attach-turn", "fg-attach-free", "fg-attach-delete"]);
  expect(label("fg-attach-pick")).toBe("Fastened piece 1 of 1 · on a wall");
  await press("fg-attach-repeat");
  expect([poses().length, poses()[0].fix, drawn()]).toEqual([1, { to: 1, side: 0, up: 1500, gap: 1000 }, 5]);
  await slides["fg-attach-gap"](2000);
  expect([poses()[0].fix!.gap, drawn()]).toEqual([2000, 2]);
  await press("fg-attach-free");
  expect(poses().map((p) => [p.x, p.liftMm, p.fix])).toEqual([[1600, 1350, undefined], [4400, 1350, undefined]]);
  // Free or fastened, they are drawn in the same places.
  expect(drawn()).toBe(2);
  expect(f.blockout.state.blocks[0]).not.toHaveProperty("id");
  for (let i = 0; i < 4; i++) await f.undo();
  expect(await stateRoot(f.recipe())).toBe(first);
  expect(say.mock.calls.flat().join()).not.toMatch(/lost/);
});

it("says what a wall takes with it, and one Undo brings all of it back", async () => {
  const { f, aim, say, poses, drawn } = await forge();
  f.placeModel(shelf, 0, 100, false);
  for (const x of [1.2, 3, 4.8]) { aim(x, 2.5); await f.fastening.place(); }
  f.setMode("off");
  const full = recipeText(f.recipe()), b = f.blockout;
  expect(poses()).toHaveLength(3);
  f.panel = "build"; b.tool = "select"; b.pick = { index: 0, light: false }; b.wallTarget = { index: 0, wall: "-Z", cut: -1 };
  expect(chosen(f)?.name).toBe("wall");
  expect(deleteWords(f)).toBe("Delete: only this wall and the 3 pieces on it");
  const change = async (edit: (s: Studio) => void) => { const s = structuredClone(b.state); edit(s); await f.change(s); };
  const own = { id: "fg-room-wall-delete", act: () => change((s) => deleteWall(s, 0, "-Z")) } as unknown as UiAction, row = deleteRow(f, [own], change, say);
  expect((row.label as () => string)()).toBe("Delete wall · 3 pieces hang on this wall");
  await row.act();
  expect(say).toHaveBeenLastCalledWith("Wall and 3 pieces deleted · Undo brings all of it back");
  expect([poses().length, drawn()]).toEqual([0, 0]);
  await f.undo();
  expect([recipeText(f.recipe()) === full, drawn()]).toEqual([true, 3]);
  await f.redo();
  expect(poses()).toHaveLength(0);
  expect(withPieces("Take this wall out", 0)).toBe("Take this wall out");
});

it("says why nothing fits, and places nothing", async () => {
  const { f, aim, say, poses } = await forge();
  const refuse = vi.spyOn(f, "refuse");
  f.placeModel({ ...bare, fit: usualFit(bare, "ceiling") }, 0, 100, false);
  aim(1.2, 2.5);
  await f.fastening.place();
  expect(refuse).toHaveBeenLastCalledWith("This room has no ceiling. Cover it first.");
  f.placeModel(shelf, 0, 100, true);
  aim(1.2, 2.5);
  await f.fastening.place();
  expect(refuse).toHaveBeenLastCalledWith(expect.stringContaining("can't be loose"));
  expect([poses().length, say.mock.calls.length > 0]).toEqual([0, true]);
});

it("a model says in Studio what it fits, and forgets it", () => {
  let model = structuredClone(bare);
  const rows = new Map<string, UiAction>(), f = { bench: { edit: {}, update() {}, draft: { get model() { return model; }, get part() { return model.parts[0]; }, change(apply: (m: Model, p: typeof part) => void) { const m = structuredClone(model); apply(m, m.parts[0] as typeof part); model = m; } } }, refuse: vi.fn() } as unknown as Forge;
  fitTools(f, (r) => { rows.set(r.id, r); });
  expect([...rows.values()].every((r) => r.hidden!())).toBe(true);
  attachPieces.open = true;
  const seen: unknown[] = [];
  for (let i = 0; i < 7; i++) { rows.get("fg-studio-fit")!.act(); seen.push(model.fit?.on); }
  expect(seen).toEqual(["wall", "floor", "ceiling", "corner", "edge", "opening", undefined]);
  rows.get("fg-studio-fit")!.act(); rows.get("fg-studio-fit-front")!.act();
  expect(model.fit).toEqual({ on: "wall", x: -200, y: 150, z: 0, front: 90 });
  rows.get("fg-studio-fit-here")!.act();
  expect(model.fit).toEqual({ on: "wall", x: 0, y: 150, z: 0, front: 90 });
});

it("draws a row without asking for ground, and a free copy as before", () => {
  const group = new THREE.Group(), placed = new PlacedModels(group), ground = vi.fn(() => 2);
  const blocks = [{ id: 1, type: "room" as const, x: 0, y: 1000, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray" as const }];
  const at = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
  placed.apply([{ hash: "a", model: shelf, poses: [{ ...at, fix: { to: 1, side: 0, gap: 1000, up: 1500 } }, { ...at, x: 9000 }] }], ground, undefined, false, undefined, { blocks });
  const mesh = group.children.find((m) => m.name === "forge-object-a") as THREE.InstancedMesh, m = new THREE.Matrix4(), v = new THREE.Vector3(), spots: number[][] = [];
  for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); spots.push(v.setFromMatrixPosition(m).toArray().map((n) => Math.round(n * 1000))); }
  expect(spots).toEqual([[760, 2350, 250], [1880, 2350, 250], [3000, 2350, 250], [4120, 2350, 250], [5240, 2350, 250], [9000, 2000, 0]]);
  expect(ground).toHaveBeenCalledTimes(1);
  // One batch: a row adds no draw call.
  expect(group.children.filter((c) => c.name === "forge-object-a" && c.visible)).toHaveLength(1);
});
