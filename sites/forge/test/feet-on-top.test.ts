// Ground that rises under somebody lifts them in the same picture: their feet are never inside it, not for one (forge.ts `standOn`).
// Ground that goes away under them lets them down softly, as before.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { memory } from "./device-memory.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { Stroke } from "../src/voxel/recipe.js";

vi.stubGlobal("localStorage", memory().store);
const { device } = await import("../src/device.js"), { Forge } = await import("../src/forge.js"), { newRecipe, normalize } = await import("../src/voxel/recipe.js"), { prepareStroke } = await import("../src/voxel/stroke-job.js");
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  private kept?: Parameters<typeof prepareStroke>[0];
  terminate() {}
  postMessage({ job, keys, prepare, recipe }: MeshJob) {
    if (prepare) {
      void prepareStroke((this.kept = recipe ?? this.kept)!, prepare).then((prepared) => this.onmessage({ data: { job, key: "stroke", prepared, fieldMs: 0, meshMs: 0, digest: null } satisfies MeshAnswer }));
      return;
    }
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
type Inside = InstanceType<typeof Forge> & { groundOffset: number; replace(r: object, history: Stroke[], keys: string[], kind: string): Promise<boolean>; footing(r: object, x: number, z: number, from: number): number | null };
let f: Inside, at: THREE.Vector3;
afterEach(() => { vi.restoreAllMocks(); });
beforeEach(async () => {
  walks = 0;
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
/**
 * Where the feet are in every picture from the moment the new ground is in the scene, with a device that takes its time to write
 * the drawing down: over the ground as it is drawn, and against the scene's own height.
 */
function pictures(next: () => object) {
  const seen: number[][] = [], picture = () => seen.push([f.groundOffset - f.footing(next(), at.x, at.z, 20)!, f.groundOffset + f.group.position.y]);
  f.beside = () => { picture(); return undefined; };
  vi.spyOn(device, "write").mockImplementationOnce(() => new Promise((go) => setTimeout(() => {
    for (let i = 0; i < 3; i++) { at.x += walks; f.follow(at, 0.02); picture(); }
    go();
  }, 5)));
  return seen;
}
let walks = 0;
const on = (seen: number[][], within = 0.005) => {
  expect(seen).toHaveLength(4);
  for (const [over, scene] of seen) { expect(Math.abs(over!)).toBeLessThan(within); expect(Math.abs(scene!)).toBeLessThan(1e-6); }
};
it("raised under somebody who stands: on top in the same picture", async () => {
  const before = top(), edits = [stroke("add", 1200)], seen = pictures(() => normalize({ ...f.recipe(), edits }));
  expect(await lands(edits)).toBe(true);
  expect(top()).toBeGreaterThan(before + 1);
  on(seen);
  expect(f.groundOffset).toBeCloseTo(top(), 2);
});

it("raised over their eyes: up onto it, also in the same picture", async () => {
  const twice = [stroke("add", 2000), stroke("add", 2000, 2)], seen = pictures(() => normalize({ ...f.recipe(), edits: twice }));
  await lands(twice);
  on(seen, 0.05);
  expect(f.respawns).toBe(1);
});

it("while they walk, whoever changed it", async () => {
  for (let i = 0; i < 5; i++) { at.x += 0.03; f.follow(at, 0.02); }
  const edits = [stroke("add", 1200)], seen = pictures(() => normalize({ ...f.recipe(), edits }));
  walks = 0.03;
  await lands(edits);
  on(seen, 0.1);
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
  const seen = pictures(() => normalize({ ...f.recipe(), edits: [] }));
  await lands([], "undo");
  on(seen);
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

/** A floor 20 cm thick, this far over the ground they stand on. */
const roof = async (over: number) => {
  const y = Math.round((f.groundOffset + over) * 1000);
  await f.change({ ...f.blockout.state, blocks: [{ type: "floor", finish: "gray", x: 5000, z: 5000, w: 6000, d: 6000, h: 200, y, thickness: 200 }] } as never);
  expect(f.blockout.bodyClear(at.x, f.groundOffset, at.z, at.y)).toBe(true);
};
const clear = () => f.blockout.bodyClear(at.x, f.groundOffset, at.z, at.y);
type Own = { schedule(history: Stroke[], commit?: boolean): Promise<void>; requested: number };
const draws = (edits: Stroke[]) => { const own = f as unknown as Own; own.requested = edits.length; return own.schedule(edits, true); };
const pause = (ms: number) => new Promise((go) => setTimeout(go, ms));
const tick = async (times: number) => { for (let i = 0; i < times; i++) { f.follow(at, 0.02); await pause(20); } };

it("a floor too low above them: the stroke waits until they step aside, and then lands", async () => {
  await roof(2.7);
  const said: string[] = [], before = f.groundOffset;
  (f as unknown as { kit: { controls: { say(line: string): void } } }).kit.controls.say = (line) => said.push(line);
  const lands = draws([stroke("add", 1200)]);
  await tick(12);
  expect(f.recipe().edits).toHaveLength(0);
  expect(f.groundOffset).toBeCloseTo(before, 3);
  expect(clear()).toBe(true);
  expect(said).toEqual(["The ground would push you into what is above you. Step aside and your stroke lands. Undo lets it go."]);
  at.x = 14; at.z = 14;
  f.follow(at, 0.02);
  await lands;
  expect(f.recipe().edits).toHaveLength(1);
  expect(clear()).toBe(true);
});
it("that much ground goes through the floor: nobody is put onto the roof", async () => {
  await roof(2.7);
  const before = f.groundOffset, much = [1, 2, 3].map((id) => stroke("add", 2000, id));
  expect(await lands(much)).toBe(false);
  expect(f.groundOffset).toBe(before);
});
it("Undo lets a stroke that waits go, and nothing else", async () => {
  await draws([stroke("add", 200)]);
  await roof(2.7);
  const waits = draws([...f.recipe().edits, stroke("add", 1200, 2)]);
  await tick(3);
  await f.undo();
  await waits;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1]);
  await f.undo(); await f.undo();
  expect(f.recipe().edits).toHaveLength(0);
});
it("they step back under it while the ground is made: it waits again", async () => {
  await roof(2.7);
  const here = at.clone();
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  const jobs = (f as unknown as { jobs: { run(...a: unknown[]): Promise<unknown> } }).jobs, run = jobs.run.bind(jobs);
  vi.spyOn(jobs, "run").mockImplementationOnce(async (...a) => { const made = await run(...a); at.copy(here); f.follow(at, 0.02); return made; });
  const lands = draws([stroke("add", 1200)]);
  await tick(12);
  expect(f.recipe().edits).toHaveLength(0);
  expect(clear()).toBe(true);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await lands;
  expect(f.recipe().edits).toHaveLength(1);
  expect(clear()).toBe(true);
});
it("a floor high enough stays over them", async () => {
  await roof(4);
  const before = f.groundOffset;
  expect(await lands([stroke("add", 1200)])).toBe(true);
  expect(f.groundOffset).toBeGreaterThan(before + 1);
  expect(f.groundOffset).toBeCloseTo(f.footing(f.recipe(), at.x, at.z, f.groundOffset + at.y)!, 2);
  expect(clear()).toBe(true);
});
it("a step is judged by the ground that is seen, also while it is written down", async () => {
  const high = stroke("add", 2000), hill = { ...high, profile: { ...high.profile!, core: 85 }, pointsMm: [[13000, 4000, 8000]] as Stroke["pointsMm"] }, may: boolean[] = [];
  expect(f.canStand(8.65, 8)).toBe(true);
  f.beside = () => { may.push(f.canStand(8.65, 8)); return undefined; };
  expect(await lands([hill, { ...hill, id: 2 }])).toBe(true);
  may.push(f.canStand(8.65, 8));
  expect(may).toEqual([false, false]);
});
it("one cut, one way down, however long the device writes", async () => {
  const before = f.settles, steps: number[] = [f.groundOffset];
  vi.spyOn(device, "write").mockImplementationOnce(async () => { for (let i = 0; i < 10; i++) { f.follow(at, 0.02); steps.push(f.groundOffset); } });
  expect(await lands([stroke("dig", 1200)])).toBe(true);
  for (let i = 0; i < 3; i++) { f.follow(at, 0.02); steps.push(f.groundOffset); }
  expect(f.settles - before).toBe(1);
  // It gains speed all along this first half: a second start would show as a slower step.
  const down = steps.slice(1).map((y, i) => steps[i]! - y);
  expect(down.slice(1).every((d, i) => d >= down[i]! - 1e-6)).toBe(true);
});
