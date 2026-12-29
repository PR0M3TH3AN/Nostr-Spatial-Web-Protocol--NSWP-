// Strokes that wait for the ground belong to whoever asked for them. The real Forge, without a renderer or mesh workers.
import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { newRecipe, normalize } from "../src/voxel/recipe.js";

vi.hoisted(() => {
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 9 }) : () => pen), set: () => true });
  Object.assign(globalThis, { document: { hidden: true, baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) } });
});
const { Forge } = await import("../src/forge.js");
const dig = normalize({ ...newRecipe(1), edits: [{ id: 1, op: "dig", radiusMm: 800, pointsMm: [[100, 4000, 0]] }] }).edits;

/** A streamed landscape is open. `looked`: its strokes were looked at, and only their hash is still to come. */
async function ground(looked: () => void) {
  const kit = { scene: new THREE.Scene(), head: new THREE.Vector3(0, 1.65, 0), audio: { context: { state: "suspended" } }, editView: (go: () => void) => go(),
    sign: () => new THREE.Sprite(), controls: { say() {}, add() {}, means: () => ({ done() {} }) }, sound() {}, note() {} };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const f: any = new Forge(kit as never, newRecipe(1));
  Object.assign(f.jobs, { run: async () => [], shore: async () => undefined });
  expect(await f.build(false)).toBe(true);
  f.view.active = true;
  await f.load(newRecipe(1), "forge:", undefined, { spatial: true, nextId: 1, overlay: [], editing: false, index: { info: { root: "c".repeat(64) } }, cancel() {}, allPins: [],
    covers: () => true, covered: () => true, draftKey: (prefix: string) => prefix + "regions:x:", withOverlay: (r: object, edits: typeof dig) => normalize({ ...r, edits } as never), checkOverlay: looked });
  return f;
}

it("puts the strokes in for the one who asked", async () => {
  const f = await ground(() => {});
  await f.startRegionalEdit(dig, () => true);
  expect([f.recipe().edits, f.stream.overlay, f.stream.editing]).toEqual([dig, dig, true]);
}, 30000);

it("puts nothing in when somebody else signs in at the last moment", async () => {
  let here = true;
  const f = await ground(() => { here = false; });
  await expect(f.startRegionalEdit(dig, () => here)).rejects.toThrow(/couldn't be put back/);
  expect([f.recipe().edits, f.stream.overlay, f.stream.editing]).toEqual([[], [], false]);
}, 30000);
