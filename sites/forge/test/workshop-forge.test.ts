import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { opening } from "../src/opening.js";
import { AgentWorkshop, type Answer } from "../src/workshop.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { memory } from "./device-memory.js";

// The Forge itself, without a screen: what the workshop builds goes the same way as a change by hand.
class Answering {
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
  }
}
afterEach(() => vi.unstubAllGlobals());

async function forge() {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Answering);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", store);
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit,
    normalize({ seed: 7, terrain: { heightMm: 0 } }));
  await f.build();
  const w = new AgentWorkshop(f.workshopPage()), tag = w.author({ name: "Claude", kind: "agent" });
  let id = 0;
  const build = (...steps: object[]) => w.run(tag, "build", { id: "b" + ++id, job: "a", steps }) as Promise<Answer & { pieces: string[] }>;
  return { f, raw, store, w, tag, build };
}
const wall = (x: number) => ({ do: "place", kind: "wall", set: { from: [x, 0], to: [x + 3, 0], y: 4 } });

it("leaves what was built on the device as the unsaved draft, which the next visit opens", async () => {
  const { f, raw, build } = await forge();
  for (const x of [0, 5]) {
    expect(await build(wall(x))).toMatchObject({ ok: true, kept: true });
    expect(raw.get("forge:last")).toBe(f.root);
    expect(raw.get("forge:last")).toBe(await stateRoot(f.recipe()));
  }
  const next = await opening(new URL("https://forge.test/?resume=1"));
  expect(next.from).toBe("last");
  expect(next.recipe).toEqual(f.recipe());
  expect(next.recipe.studio!.blocks).toHaveLength(2);
});

it("says so when the device couldn't keep it", async () => {
  const { f, store, build } = await forge();
  store.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  expect(await build(wall(0))).toMatchObject({ ok: true, kept: false });
  expect(f.recipe().studio!.blocks).toHaveLength(1);
});

it("is one step of Undo for each command, and names hold through the Forge's own Undo and Redo", async () => {
  const { f, w, tag, build } = await forge();
  const { pieces: [a] } = await build(wall(0), wall(5)), { pieces: [c] } = await build(wall(10));
  const names = async () => ((await w.run(tag, "look", { x: 0, z: 0, within: 40 })).pieces as { piece: string }[]).map((p) => p.piece).sort();
  const all = await names();
  expect(all).toHaveLength(3);
  await f.undo();
  expect(await names()).toEqual(all.filter((n) => n !== c));
  await f.undo();
  expect(f.recipe().studio?.blocks ?? []).toHaveLength(0);
  await f.redo();
  await f.redo();
  expect(await names()).toEqual(all);
  await f.change({ ...f.blockout.state, blocks: f.blockout.state.blocks.map((b, i) => (i ? b : { ...b, h: 2000 })) });
  expect(await w.run(tag, "take_back", { id: "t", job: "a" })).toMatchObject({ ok: true, removed: 2, stays: [{ piece: a }] });
  expect(await names()).toEqual([a]);
  await f.undo();
  expect(await names()).toEqual(all);
});

it("keeps what is chosen by hand chosen, or lets go of it", async () => {
  const { f, build } = await forge();
  const { pieces: [a, b] } = await build(wall(0), wall(5), wall(10));
  f.blockout.pick = { light: false, index: 2 };
  const chosen = f.blockout.selectedBlock!.x;
  await build({ do: "remove", piece: a });
  expect(f.blockout.pick).toEqual({ light: false, index: 1 });
  expect(f.blockout.selectedBlock!.x).toBe(chosen);
  f.blockout.pick = { light: false, index: 0 };
  await build({ do: "remove", piece: b });
  expect(f.blockout.pick).toBeNull();
});

it("never builds while the world is tried out, and reads the bare ground", async () => {
  const { f, w, tag, build } = await forge();
  f.exploring = true;
  expect(await build(wall(0))).toMatchObject({ ok: false, error: expect.stringMatching(/being tried out. Nothing was done/) });
  f.exploring = false;
  const { ground } = await w.run(tag, "look", { x: 0, z: 0 }) as unknown as { ground: { y: number; steep: number } };
  expect(ground.steep).toBe(0);
  await build({ do: "place", kind: "floor", set: { x: 0, z: 0, w: 4, d: 4, y: ground.y } });
  expect(await w.run(tag, "ground", { x: 0, z: 0, w: 2, d: 2 })).toMatchObject({ lowest: ground.y, highest: ground.y, free: false });
});
