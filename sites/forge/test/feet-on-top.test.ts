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

it.each([["building", false], ["trying the world", true]])("while the plants, the water and what is painted follow in pictures of their own, %s", async (_, playing) => {
  // Only a large world comes in piece by piece.
  await f.replace(normalize({ ...f.recipe(), boundsMm: newRecipe(7, 320).boundsMm }), [], [], "load");
  f.groundOffset = top();
  f.follow(at, 0.01);
  const before = top(), edits = [stroke("add", 1200)], next = normalize({ ...f.recipe(), edits }), seen: number[][] = [];
  const it = f as unknown as { betweenPictures(): Promise<void> };
  Object.defineProperty(f, "playing", { value: playing });
  it.betweenPictures = async () => {
    for (let i = 0; i < 3; i++) { f.follow(at, 0.02); seen.push([f.groundOffset - f.footing(next, at.x, at.z, 20)!, f.groundOffset + f.group.position.y]); }
  };
  expect(await (f.replace as (...a: unknown[]) => Promise<boolean>)(next, edits, [], "commit", true, () => true, false, 0)).toBe(true);
  expect(top()).toBeGreaterThan(before + 1);
  expect(seen.length).toBeGreaterThanOrEqual(6);
  for (const [over, scene] of seen) { expect(Math.abs(over!)).toBeLessThan(0.005); expect(Math.abs(scene!)).toBeLessThan(1e-6); }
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
const far = (id: number): Stroke => ({ ...stroke("add", 300, id), pointsMm: [[-20000, 4000, -20000]] });

it("two strokes drawn while one lands, then both wait: one Undo lets go of one", async () => {
  await roof(2.7);
  let go!: () => void;
  vi.spyOn(device, "write").mockImplementationOnce(() => new Promise((g) => { go = () => g(undefined as never); }));
  const first = draws([far(1)]);
  while (!go) await pause(5);
  // Drawn while the first one is written down.
  void draws([far(1), far(2)]);
  void draws([far(1), far(2), stroke("add", 1200, 3)]);
  go();
  await tick(10);
  await f.undo();
  await first;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2]);
});
it("a second stroke elsewhere while the first waits: Undo lets go of the second alone", async () => {
  await roof(2.7);
  const w = draws([stroke("add", 1200, 1)]);
  await tick(4);
  void draws([stroke("add", 1200, 1), far(2)]);
  await tick(4);
  void f.undo();
  await tick(8);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1]);
});
it("stepped aside and back: Undo lets go of the last alone", async () => {
  await roof(2.7);
  const here = at.clone();
  const w = draws([stroke("add", 1200, 1)]);
  await tick(4);
  void draws([stroke("add", 1200, 1), far(2)]);
  await tick(4);
  const jobs = (f as unknown as { jobs: { prepare(...a: unknown[]): Promise<unknown> } }).jobs, run = jobs.prepare.bind(jobs);
  vi.spyOn(jobs, "prepare").mockImplementationOnce(async (...a) => { const made = await run(...a); at.copy(here); f.follow(at, 0.02); return made; });
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await tick(20);
  void f.undo();
  await tick(8);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1]);
});
it("the overview lets it land, and nobody is inside anything on the way back", async () => {
  await roof(2.7);
  const w = draws([stroke("add", 1200, 1)]);
  await tick(4);
  f.view.active = true;
  await w;
  expect(f.recipe().edits).toHaveLength(1);
});

it("without a floor above them, too: one Undo takes one of the two", async () => {
  let go!: () => void;
  vi.spyOn(device, "write").mockImplementationOnce(() => new Promise((g) => { go = () => g(undefined as never); }));
  const first = draws([far(1)]);
  while (!go) await pause(5);
  void draws([far(1), far(2)]);
  void draws([far(1), far(2), stroke("add", 1200, 3)]);
  void f.undo();
  go();
  await first;
  expect([f.recipe().edits.map((e) => e.id), f.canRedo]).toEqual([[1, 2], true]);
});
/** The drawing a reload would open. */
const kept = () => { const root = device.getItem(f.prefix + "last"); return (JSON.parse(device.getItem(f.prefix + root)!) as { edits: Stroke[] }).edits.map((e) => e.id); };
const says = () => { const said: string[] = []; (f as unknown as { kit: { controls: { say(line: string): void } } }).kit.controls.say = (line) => said.push(line); return said; };
it("what waits is on the device already: a closed tab opens with it, as if it had landed", async () => {
  await roof(2.7);
  const w = draws([stroke("add", 1200)]);
  await tick(6);
  expect([f.recipe().edits.length, kept()]).toEqual([0, [1]]);
  const early = device.getItem(f.prefix + "last"), text = device.getItem(f.prefix + early);
  void draws([stroke("add", 1200), far(2)]);
  await tick(12);
  expect(kept()).toEqual([1, 2]);
  void f.undo();
  await tick(12);
  expect(kept()).toEqual([1]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  // The very same drawing, to the letter.
  expect([f.root, device.getItem(f.prefix + f.root)]).toEqual([early, text]);
});
it("the last one that waits is let go: the device has the drawing without it again, and Redo has the stroke", async () => {
  await draws([far(1)]);
  await roof(2.7);
  const w = draws([...f.recipe().edits, stroke("add", 1200, 2)]);
  await tick(6);
  expect(kept()).toEqual([1, 2]);
  await f.undo();
  await w;
  expect([f.recipe().edits.map((e) => e.id), kept(), device.getItem(f.prefix + "last") === f.root, f.canRedo]).toEqual([[1], [1], true, true]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await f.redo();
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2]);
});
it("Undo and Redo while they wait: each stroke comes back, in its order", async () => {
  await roof(2.7);
  const w = draws([stroke("add", 1200, 1), far(2), far(3)]);
  await tick(4);
  void f.undo(); void f.undo();
  await tick(6);
  expect(f.canRedo).toBe(true);
  void f.redo(); void f.redo();
  expect(f.canRedo).toBe(false);
  await tick(12);
  expect(kept()).toEqual([1, 2, 3]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2, 3]);
});
it("the rest of the world can be saved while a stroke waits, and the stroke stays on the device after that", async () => {
  await draws([far(1)]);
  await roof(2.7);
  const before = f.root, w = draws([...f.recipe().edits, stroke("add", 1200, 2)]);
  await tick(6);
  expect([f.ready, f.waitsAside, f.snapshot().root, f.snapshot().recipe.edits.map((e) => e.id)]).toEqual([false, true, before, [1]]);
  // A save writes what it saved as the open drawing.
  await device.write(f.prefix, [[f.prefix + "last", before!]]);
  await tick(12);
  expect(kept()).toEqual([1, 2]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  expect([f.ready, f.waitsAside, f.recipe().edits.length]).toEqual([true, false, 2]);
});
it("it says again what waits and the way out, not only once", async () => {
  await roof(2.7);
  const said = says(), now = vi.spyOn(performance, "now");
  const w = draws([stroke("add", 1200)]);
  await tick(6);
  expect(said).toHaveLength(1);
  const late = performance.now() + 5000;
  now.mockImplementation(() => late);
  await tick(12);
  expect(said.slice(1)).toEqual(["1 change waits until you step aside. Undo lets it go."]);
  void draws([stroke("add", 1200), far(2)]);
  await tick(12);
  expect(said.slice(2)).toEqual(["2 changes wait until you step aside. Undo lets the last one go."]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
});
/** The device is held up in the moment in which it gets the drawing without the stroke again. */
const heldAsItGoes = async (then: () => void, roofLast = false) => {
  if (!roofLast) await roof(2.7);
  await draws([far(1)]);
  if (roofLast) await roof(2.7);
  const w = draws([...f.recipe().edits, stroke("add", 1200, 2)]);
  await tick(6);
  let go!: () => void;
  const write = device.write;
  vi.spyOn(device, "write").mockImplementationOnce((...a) => new Promise((g, no) => { go = () => void write.apply(device, a).then(g, no); }));
  void f.undo();
  while (!go) await pause(5);
  then();
  await pause(20);
  go();
  await w;
};
it("a stroke that is finished while the last waiting one goes lands, and is on the device", async () => {
  await heldAsItGoes(() => void draws([far(1), far(3)]));
  expect([f.recipe().edits.map((e) => e.id), kept(), f.ready, f.canRedo]).toEqual([[1, 3], [1, 3], true, false]);
});
it("an Undo pressed in that moment counts", async () => {
  await heldAsItGoes(() => void f.undo());
  expect([f.recipe().edits.map((e) => e.id), kept(), f.ready, f.canRedo]).toEqual([[], [], true, true]);
});
it("an Undo pressed in that moment also takes back what isn't a stroke", async () => {
  let undone!: Promise<void>;
  await heldAsItGoes(() => { undone = f.undo(); }, true);
  await undone;
  expect([f.recipe().edits.map((e) => e.id), f.recipe().studio?.blocks?.length ?? 0, f.ready]).toEqual([[1], 0, true]);
});
/** The hand lets go of a stroke of wind or water, as the brush does. */
const releases = (s: Stroke) => { const own = f as unknown as { stroke: object | null; finishStroke(st: object): Promise<void> }, st = { s, remaining: 1e12 }; own.stroke = st; return own.finishStroke(st); };
const flows = (id: number) => ({ ...far(id), op: "erode", pattern: "hydraulic", strength: 2 }) as Stroke;
/** What the worker says of the sediment: some of it moved. */
const moved = Array(17 ** 2).fill(0).map((_, i) => (i === 144 ? -40 : 0));
const sediment = () => {
  const jobs = (f as unknown as { jobs: { run(...a: unknown[]): Promise<unknown> } }).jobs, run = jobs.run.bind(jobs);
  vi.spyOn(jobs, "run").mockImplementation(async (...a) => ((a[1] as string[])[0] === "transport" ? [{ flow: moved }] : run(...a)));
};
it("a stroke of water drawn while another waits: Undo and saving go on, and it is on the device too", async () => {
  await draws([far(1)]);
  await roof(2.7);
  sediment();
  void draws([...f.recipe().edits, stroke("add", 1200, 2)]);
  await tick(6);
  const flowing = releases(flows(3));
  await tick(8);
  expect([f.transitioning, f.waitsAside, f.snapshot().recipe.edits.map((e) => e.id), kept()]).toEqual([false, true, [1], [1, 2, 3]]);
  void f.undo();
  await tick(6);
  expect([kept(), f.canRedo]).toEqual([[1, 2], true]);
  void f.redo();
  await tick(6);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await flowing;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2, 3]);
});
it("they step aside while the water is still being worked out: both land, in order", async () => {
  await roof(2.7);
  const jobs = (f as unknown as { jobs: { run(...a: unknown[]): Promise<unknown> } }).jobs, run = jobs.run.bind(jobs);
  let done!: () => void;
  vi.spyOn(jobs, "run").mockImplementation((...a) => ((a[1] as string[])[0] === "transport" ? new Promise((go) => { done = () => go([{ flow: moved }]); }) : run(...a)));
  void draws([stroke("add", 1200, 1)]);
  await tick(4);
  const flowing = releases(flows(2));
  while (!done) await pause(5);
  at.x = 14; at.z = 14;
  await tick(12);
  // Nothing moves under it meanwhile.
  expect(f.recipe().edits).toHaveLength(0);
  done();
  await flowing;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2]);
});
it("the only stroke there is waits: Undo is offered, and lets it go", async () => {
  await roof(2.7);
  // The floor itself was no step of theirs.
  Object.assign(f, { cursor: 0, changes: [] });
  const w = draws([stroke("add", 1200)]);
  await tick(4);
  expect(f.canUndo).toBe(true);
  await f.undo();
  await w;
  expect([f.recipe().edits.length, f.canUndo, f.canRedo]).toEqual([0, false, true]);
});
it("ground comes in under what waits in a shared world: it goes on waiting there, and one Undo still takes one", async () => {
  await roof(2.7);
  // A shared world whose own ground has grown by a stroke of its maker's, as a piece comes in.
  Object.assign(f, { stream: { editing: true, spatial: false, nextId: 2, overlay: [], postKept: "", home: "forge:", index: { info: { root: "c".repeat(64), name: "Bellwater" } }, draftKey: (p: string) => p + "regions:x:", covers: () => true, checkOverlay() {}, cancel() {} } });
  const w = draws([stroke("add", 1200, 2), far(3)]), inside = f as unknown as { installRegion(r: object, ground: number[][]): void; stream?: object };
  await tick(4);
  inside.installRegion(normalize({ ...f.recipe(), edits: [far(1)] }), []);
  await tick(8);
  const there = () => (JSON.parse(device.getItem("forge:regions:x:last")!) as Stroke[]).map((s) => s.id);
  expect([f.recipe().edits.map((e) => e.id), f.waitsAside, there()]).toEqual([[1], true, [2, 3]]);
  void f.undo();
  await tick(8);
  expect([there(), f.canRedo]).toEqual([[2], true]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  expect(f.recipe().edits.map((e) => e.id)).toEqual([1, 2]);
  inside.stream = undefined;
});

/** Co-op as the editor has it, with one change that waited there for everybody's new page: a second floor, far from here. */
async function together() {
  const { Coop } = await import("../src/coop.js"), { difference } = await import("../src/collaboration.js"), page = new Map<string, () => void>();
  vi.stubGlobal("addEventListener", (k: string, run: () => void) => page.set(k, run));
  const beats = vi.spyOn(globalThis, "setInterval").mockReturnValue(0 as never), said: string[] = [];
  const make = () => new Coop({ controls: { add() {}, say: (t: string) => said.push(t) } } as never, f as never) as unknown as InstanceType<typeof Coop> & { tick(): void };
  const now = f.blockout.state, floor = { type: "floor", finish: "gray", x: -20000, z: -20000, w: 4000, d: 4000, h: 200, y: 9000, thickness: 200 };
  const edit = difference(now, { ...now, blocks: [...now.blocks, floor] } as never), waits = (root: string) => localStorage.setItem("forge-coop-waits", JSON.stringify({ root, edits: [edit] }));
  const team = make();
  beats.mockRestore();
  Object.assign(f, { team });
  return { team, said, waits, floors: () => f.recipe().studio!.blocks!.length, close: () => page.get("pagehide")!(), kept: () => JSON.parse(localStorage.getItem("forge-coop-waits") ?? "null") as { root: string; edits: object[] } | null };
}
it("in co-op Undo is offered for what waits there, and takes that back first", async () => {
  const taken: string[] = [], team = { active: true, waits: true, removable: undefined as number | undefined, takeBack() { if (!team.waits) return false; team.waits = false; taken.push("waited"); return true; }, propose(e: { remove: number }) { taken.push("stroke " + e.remove); } };
  Object.assign(f, { team });
  expect(f.canUndo).toBe(true);
  team.removable = 7;
  await f.undo();
  expect([taken, f.canUndo]).toEqual([["waited"], true]);
  await f.undo();
  expect(taken).toEqual(["waited", "stroke 7"]);
  team.removable = undefined;
  // Strokes from before co-op are not theirs to take back in it.
  Object.assign(f, { cursor: 1 });
  expect(f.canUndo).toBe(false);
});
it("outside co-op Undo lets go of the stroke that waits for them to step aside, and leaves what co-op kept", async () => {
  await roof(2.7);
  const e = await together(), w = draws([stroke("add", 1200)]);
  await tick(4);
  Object.assign(e.team, { kept: [{ edit: { patch: [] } }] });
  Object.assign(f, { cursor: 0, changes: [] });
  expect([f.waitsAside, f.canUndo]).toEqual([true, true]);
  await f.undo();
  await w;
  expect([f.recipe().edits.length, e.team.waits, f.canUndo]).toEqual([0, true, false]);
});
it("co-op is over and both kinds wait: what co-op kept goes in once the stroke has landed, and once", async () => {
  await roof(2.7);
  const e = await together();
  e.waits(f.root!);
  // Kept by co-op, and theirs to go in at the next look. Before that they draw at their feet.
  (e.team as unknown as { recall(): void }).recall();
  // It stays written down until it is in, so that a page that is closed badly loses nothing.
  expect([e.team.waits, e.kept()?.edits.length]).toEqual([true, 1]);
  const w = draws([stroke("add", 1200)]);
  await tick(4);
  // Not even tried meanwhile: nobody hears a refusal for what they don't do.
  const refusals = () => (f as unknown as { refused: { n: number } }).refused.n, none = refusals();
  e.team.tick(); await tick(2); e.team.tick(); await tick(2);
  expect(refusals()).toBe(none);
  expect([f.waitsAside, e.team.waits, e.floors(), e.said]).toEqual([true, true, 1, []]);
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  for (let i = 0; i < 3; i++) { e.team.tick(); await tick(4); }
  expect([f.recipe().edits.length, e.floors(), e.team.waits, e.said, e.kept()]).toEqual([1, 2, false, [], null]);
});
it("the page is closed while both kinds wait: the next one has the stroke, and what co-op kept goes in there, once", async () => {
  await roof(2.7);
  const e = await together(), before = f.root!;
  e.waits(before);
  (e.team as unknown as { recall(): void }).recall();
  const w = draws([stroke("add", 1200)]);
  await tick(4);
  e.close();
  const last = device.getItem("forge:last")!;
  expect([last === before, e.kept()!.root === last, e.kept()!.edits.length]).toEqual([false, true, 1]);
  // The stroke is with the drawing alone, not among what co-op kept.
  expect(JSON.stringify(e.kept()!.edits)).not.toContain("stroke");
  Object.assign(e.team, { kept: [] });
  at.x = 14; at.z = 14; f.follow(at, 0.02);
  await w;
  // As the next page opens it.
  expect(f.root).toBe(last);
  const next = await together();
  for (let i = 0; i < 3; i++) { next.team.tick(); await tick(4); }
  expect([f.recipe().edits.length, next.floors(), next.kept(), next.said]).toEqual([1, 2, null, []]);
});
it("closed in the moment it goes in: it isn't kept a second time for the drawing that has it", async () => {
  const e = await together();
  e.waits(f.root!);
  let go!: () => void;
  const write = vi.spyOn(device, "write").mockImplementationOnce(() => new Promise((g) => { go = () => g(undefined as never); }));
  e.team.tick();
  while (!go) await pause(5);
  go();
  while (f.root === undefined || !f.recipe().studio?.blocks?.length) await Promise.resolve();
  e.close();
  expect(e.kept()?.root).not.toBe(f.root);
  write.mockRestore();
});
