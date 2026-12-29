// Ground that rises under somebody lifts them in the same picture: their feet are never inside it, not for one (forge.ts `standOn`).
// Ground that goes away under them lets them down softly, as before.
import { beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { memory } from "./device-memory.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { Stroke } from "../src/voxel/recipe.js";

vi.stubGlobal("localStorage", memory().store);
const { Forge } = await import("../src/forge.js"), { newRecipe, normalize } = await import("../src/voxel/recipe.js");
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  terminate() {}
  postMessage({ job, keys }: MeshJob) {
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
type Inside = InstanceType<typeof Forge> & { groundOffset: number; replace(r: object, history: Stroke[], keys: string[], kind: string): Promise<boolean>; footing(r: object, x: number, z: number, from: number): number | null };
let f: Inside, at: THREE.Vector3;
beforeEach(async () => {
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  at = new THREE.Vector3(8, 1.6, 8);
  const kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, 64).boundsMm })) as Inside;
  await f.build();
  f.view.active = false;
  f.groundOffset = top();
  f.follow(at, 0.01);
});
const top = () => f.footing(f.recipe(), at.x, at.z, 20)!;
const stroke = (op: "add" | "dig", height: number, id = 1): Stroke => ({ id, op, radiusMm: 5000, pointsMm: [[8000, 4000, 8000]], profile: { curve: "round", core: 10, height, noise: 0, scale: 2000 } });
const lands = (edits: Stroke[], kind = "commit") => f.replace(normalize({ ...f.recipe(), edits }), edits, [], kind);
/** Where the feet are at the first moment a picture could be drawn with the new ground. */
function first() {
  const seen: number[] = [], b = f.blockout as unknown as { refreshPlants(...a: unknown[]): unknown }, was = b.refreshPlants.bind(b);
  b.refreshPlants = (...a) => { seen.push(f.groundOffset - top(), f.groundOffset + f.group.position.y); return was(...a); };
  return seen;
}

it("raised under somebody who stands: on top in the same picture", async () => {
  const before = top(), seen = first();
  expect(await lands([stroke("add", 1200)])).toBe(true);
  expect(top()).toBeGreaterThan(before + 1);
  expect(seen[0]).toBeCloseTo(0, 2);
  expect(seen[1]).toBeCloseTo(0, 6);
  expect(f.groundOffset).toBeCloseTo(top(), 2);
});

it("raised over their eyes: up onto it, also in the same picture", async () => {
  const seen = first(), twice = [stroke("add", 2000), stroke("add", 2000, 2)];
  await lands(twice);
  expect(seen[0]).toBeCloseTo(0, 1);
  expect(seen[1]).toBeCloseTo(0, 6);
  expect(f.respawns).toBe(1);
});

it("while they walk, whoever changed it", async () => {
  for (let i = 0; i < 5; i++) { at.x += 0.03; f.follow(at, 0.02); }
  await lands([stroke("add", 1200)]);
  for (let i = 0; i < 20; i++) {
    expect(f.groundOffset).toBeGreaterThan(top() - 0.1);
    at.x += 0.03;
    f.follow(at, 0.02);
  }
});

it("an Undo that gives the ground back", async () => {
  await lands([stroke("dig", 1200)]);
  for (let i = 0; i < 200; i++) f.follow(at, 0.02);
  expect(f.groundOffset).toBeCloseTo(top(), 2);
  const seen = first();
  await lands([], "undo");
  expect(seen[0]).toBeCloseTo(0, 2);
});

it("dug away under them: softly down, over several pictures", async () => {
  const before = f.groundOffset;
  await lands([stroke("dig", 1200)]);
  f.follow(at, 0.02);
  expect(f.groundOffset).toBeGreaterThan(top() + 0.5);
  expect(f.groundOffset).toBeLessThanOrEqual(before);
  for (let i = 0; i < 200; i++) f.follow(at, 0.02);
  expect(f.groundOffset).toBeCloseTo(top(), 2);
});

it("from above nobody is lifted", async () => {
  f.view.active = true;
  const before = f.groundOffset;
  await lands([stroke("add", 1200)]);
  expect(f.groundOffset).toBe(before);
});
