import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { smoothTarget } from "../src/voxel/smooth.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";

afterEach(() => vi.unstubAllGlobals());

/** A Forge whose one helper is the real one, on this thread. */
async function forge(recipe: Recipe) {
  const helper = { onmessage: (_: { data: MeshJob }) => {}, postMessage: (_: MeshAnswer) => {} };
  vi.stubGlobal("self", helper);
  vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
  vi.resetModules();
  await import("../src/voxel/worker.js");
  class Real {
    onmessage!: (event: { data: MeshAnswer }) => void;
    constructor() { helper.postMessage = (answer) => queueMicrotask(() => this.onmessage({ data: answer })); }
    terminate() {}
    postMessage(job: MeshJob) { const copy = structuredClone(job); queueMicrotask(() => helper.onmessage({ data: copy })); }
  }
  vi.stubGlobal("Worker", Real);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (change: () => void) => change(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit, recipe);
  await f.build();
  f.mode = "smooth"; f.view.active = true; f.showScale = false; f.radiusM = 2.5;
  return f;
}
const lump = (id: number, x: number, z: number, height: number): Stroke => ({ id, op: "add", radiusMm: 2200, pointsMm: [[x, 1000, z], [x + 1500, 1400, z + 700]], profile: { curve: "round", core: 30, height, noise: 25, scale: 2500 } });
const rough = () => normalize({ ...newRecipe(7), terrain: { heightMm: 0 }, edits: [
  ...Array.from({ length: 24 }, (_, i) => lump(i + 1, (i % 6) * 2400 - 7000, Math.floor(i / 6) * 2600 - 5000, 500 + (i * 370) % 900)),
  // A cave under one side of it.
  { id: 25, op: "dig", radiusMm: 1200, pointsMm: [[-9000, -4000, 9000], [9000, -4000, 9000]] }] });

it("Smooth reads the ground that is drawn already, and wants the same height as before to a few centimetres", async () => {
  const f = await forge(rough()), r = f.recipe(), exact = (f as unknown as { reader(r: Recipe): { top(x: number, z: number): number } }).reader(r), { top } = exact;
  let asked = 0;
  exact.top = (x, z) => (asked++, top(x, z));
  const aim = (x: number, z: number) => new THREE.Vector3(x / 1000, top(x, z) / 1000, z / 1000);
  expect(f.begin(aim(-6000, -4000), "mouse")).toBe(true);
  for (let i = 1; i <= 14; i++) f.extend(aim(-6000 + i * 800, -4000 + i * 450));
  const line = (f as unknown as { stroke: { s: Stroke } }).stroke.s;
  expect(line.pointsMm.length).toBeGreaterThan(8);
  // One for each look, whether this is open ground: that stays exact. It was over twenty.
  expect(asked).toBeLessThanOrEqual(15);
  const off = line.pointsMm.map(([x, y, z]) => Math.abs(y - smoothTarget(top, x, Math.round(top(x, z)), z, 2500)));
  expect(Math.max(...off)).toBeLessThan(40);
  f.cancel();
}, 60000);

it("while the last stroke is still being finished, the heights are worked out: the drawn ground doesn't have it yet", async () => {
  const f = await forge(rough()), top0 = (f as unknown as { reader(r: Recipe): { top(x: number, z: number): number } }).reader(f.recipe()).top;
  const aim = (x: number, z: number) => new THREE.Vector3(x / 1000, top0(x, z) / 1000, z / 1000);
  f.mode = "add"; f.profile.height = 2000;
  expect(f.begin(aim(0, 0), "mouse")).toBe(true);
  const done = f.end();
  f.mode = "smooth";
  expect(f.begin(aim(0, 0), "mouse")).toBe(true);
  const base = (f as unknown as { editBase(): Recipe }).editBase(), g = (f as unknown as { reader(r: Recipe): { top(x: number, z: number): number } }).reader(base);
  expect(base.edits.length).toBe(26);
  const [x, y, z] = (f as unknown as { stroke: { s: Stroke } }).stroke.s.pointsMm[0]!;
  expect(y).toBe(smoothTarget(g.top, x, Math.round(top0(x, z)), z, 2500));
  f.cancel();
  await done;
}, 60000);
