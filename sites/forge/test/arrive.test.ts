// What somebody else built lands in the world that is open: the person goes on walking, their Undo takes back only what they did
// themselves, and nothing of the other's counts as theirs (forge.ts `takeIn`, stream-state.ts `take` and `carry`).
import { takeOut } from "../src/take-back.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { Forge } = await import("../src/forge.js"), { handed, land, wayAgain } = await import("../src/landing-job.js"), { streamed } = await import("../src/streamed.js");
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { studio } = await import("../src/voxel/studio.js");
const { Writer } = await import("../src/stream-writer.js"), { Lasting, newest } = await import("../src/stream-open.js"), { deviceEdits } = await import("../src/stream-device.js"), { landsOn } = await import("../src/stream-state.js");
import type { Recipe } from "../src/voxel/recipe.js";
import type { Studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

// Its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(private url: URL) {}
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
const world = "c".repeat(24), YOU = { name: "You", kind: "person" } as const;
beforeEach(() => { small.raw.clear(); large.raw.clear(); large.refuse = () => false; streamed.open = true; });
afterEach(() => { vi.restoreAllMocks(); streamed.open = false; });

const lamp = (x: number, power = 40) => ({ x, y: 6000, z: 0, color: 0xffffff, power, range: 5000 }) as unknown as Studio["lights"][number];
const lights = (r: Recipe) => (r.studio?.lights ?? []).map((l) => l.x);

/** A Forge with a world that is kept with its names, and a second device that has the same version. */
async function pair(first?: (f: InstanceType<typeof Forge>) => Promise<void>) {
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const at = new THREE.Vector3(20, 1.6, 20), kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, 64).boundsMm, studio: { ...studio(), lights: [lamp(1000), lamp(2000)] } }));
  await f.build();
  f.view.active = false;
  f.follow(at, 0.01);
  await first?.(f);
  const version = f.recipe(), made = (await Lasting.open(version, undefined, YOU, true, world)).table(version), root = f.root!, writer = new Writer();
  const names = await Lasting.open(version, made, YOU, true), theirs = await Lasting.open(version, made, YOU, true);
  writer.goOn(names, null, world, names.on, made);
  f.goesOnFrom = () => { const knew = writer.knew(world); return { world, root, parent: null, at: 1, ...(knew ? { knew } : {}) }; };
  const own: boolean[] = [];
  f.beside = (r, by) => { const b = writer.change(r, null, world, by); own.push(!!b?.own); return b; };
  let far = version;
  const edits: NonNullable<ReturnType<typeof theirs.change>>[] = [];
  const ours = () => deviceEdits(null, world, made);
  /** The world as any device would open it: the version, what this one has and what the other sent. */
  const merged = async () => (await newest({ recipe: version, made }, await ours(), edits))!;
  return { f, own, ours, names, merged,
    /** The other device changes its own world. */
    elsewhere(change: (s: Studio) => Studio) { far = normalize({ ...far, studio: change(far.studio!) }); edits.push(theirs.change(far, theirs.on)!); return edits; },
    async takes(pressed = false) {
      const got = await merged();
      if (!landsOn(f.world(), got.recipe)) return "nothing to land";
      const here = new Set((await ours()).map((e) => e.n));
      return f.takeIn(got.recipe, () => {
        const shown = f.world(), steps = names.take(shown, got.recipe, got.made, got.edits, got.told);
        if (!steps) return;
        writer.arrived(got.edits, here);
        return names.toPage(shown, steps);
      }, pressed);
    },
    /** What is on screen is what any device would open, and this one has all of it. */
    async same() { const got = await merged(); expect(await stateRoot(got.recipe)).toBe(f.root); expect((await ours()).length).toBeGreaterThanOrEqual(edits.length); },
  };
}

it("lands in the open world, and is on this device with the drawing", async () => {
  const { f, own, elsewhere, takes, same } = await pair();
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(3000)] }));
  expect(await takes()).toBeUndefined();
  expect(lights(f.recipe())).toEqual([1000, 2000, 3000]);
  // Nothing of it counts as this person's, and there is nothing of theirs to take back.
  expect([own, f.canUndo]).toEqual([[false], false]);
  await same();
});

it("Undo and Redo take back and bring back only what the person did, whichever came first", async () => {
  const { f, elsewhere, takes, same } = await pair();
  await f.change({ ...f.blockout.state, lights: [...f.blockout.state.lights, lamp(9000)] });
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(3000)] }));
  expect(await takes()).toBeUndefined();
  expect(new Set(lights(f.recipe()))).toEqual(new Set([1000, 2000, 3000, 9000]));
  await same();
  elsewhere((s) => ({ ...s, lights: s.lights.filter((l) => l.x !== 1000), sun: 100 }));
  expect(await takes()).toBeUndefined();
  await f.undo();
  expect(new Set(lights(f.recipe()))).toEqual(new Set([2000, 3000]));
  expect(f.recipe().studio!.sun).toBe(100);
  await same();
  await f.redo();
  expect(new Set(lights(f.recipe()))).toEqual(new Set([2000, 3000, 9000]));
  await same();
  await f.change({ ...f.blockout.state, fill: 60 });
  await f.undo();
  await f.undo();
  expect([new Set(lights(f.recipe())), f.recipe().studio!.sun, f.canUndo]).toEqual([new Set([2000, 3000]), 100, false]);
  await same();
});

it("a piece both have changed: Undo leaves it as the other has it", async () => {
  const { f, elsewhere, takes, same } = await pair();
  await f.change({ ...f.blockout.state, lights: f.blockout.state.lights.map((l, i) => (i ? l : { ...l, power: 50 })) });
  // Theirs is the later one of the two.
  elsewhere((s) => ({ ...s, lights: s.lights.map((l, i) => (i ? l : { ...l, power: 60 })) }));
  elsewhere((s) => ({ ...s, lights: s.lights.map((l, i) => (i ? l : { ...l, power: 70 })) }));
  expect(await takes()).toBeUndefined();
  expect(f.recipe().studio!.lights[0]!.power).toBe(70);
  await same();
  await f.undo();
  expect(f.recipe().studio!.lights[0]!.power).toBe(70);
  await same();
});

it("drawn on while it was on its way: nothing lands over that, and the next try has both", async () => {
  const { f, elsewhere, takes, same, names, merged } = await pair();
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(4000)] }));
  const got = await merged(), before = f.root;
  await f.change({ ...f.blockout.state, lights: [...f.blockout.state.lights, lamp(9000)] });
  const mine = f.root;
  expect(mine).not.toBe(before);
  expect(await f.takeIn(got.recipe, () => { const steps = names.take(f.recipe(), got.recipe, got.made, got.edits, got.told); return steps && { steps, name() {}, carry: () => undefined, strokes: (list) => names.now(list) }; })).toMatch(/changed meanwhile/);
  expect(f.root).toBe(mine);
  expect(await takes()).toBeUndefined();
  expect(new Set(lights(f.recipe()))).toEqual(new Set([1000, 2000, 4000, 9000]));
  await same();
});

it("another landscape or size doesn't land this way", async () => {
  const { f, merged, elsewhere } = await pair();
  elsewhere((s) => ({ ...s, sun: 100 }));
  const got = await merged();
  expect(landsOn(f.recipe(), got.recipe)).toBe(true);
  expect(landsOn(f.recipe(), { ...got.recipe, seed: 8 })).toBe(false);
  expect(landsOn(f.recipe(), normalize({ ...got.recipe, boundsMm: newRecipe(7, 320).boundsMm }))).toBe(false);
  expect(landsOn(f.recipe(), { ...got.recipe, edits: [{ id: 1, op: "dig", radiusMm: 1500, pointsMm: [[0, 0, 0]] }] })).toBe(true);
  expect(landsOn(f.recipe(), f.recipe())).toBe(false);
});

/** "Take back what your other device did", as My Worlds does it. */
async function takeBack({ f, names }: Awaited<ReturnType<typeof pair>>) {
  const back = names.back(f.world());
  if (back?.is !== "goes") return back?.is;
  expect(await takeOut(f, names.without(back), back)).toBe(true);
  return [back.count, back.stay];
}
it("what the other device did goes back as one, the person's own stays, and Undo brings it back", async () => {
  const it = await pair(), { f, elsewhere, takes, same, names } = it;
  expect(names.back(f.world())).toBeUndefined();
  await f.change({ ...f.blockout.state, lights: [...f.blockout.state.lights, lamp(9000)] });
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(3000), lamp(4000)] }));
  elsewhere((s) => ({ ...s, lights: s.lights.filter((l) => l.x !== 1000), sun: 100 }));
  const sun = f.recipe().studio!.sun;
  expect(await takes()).toBeUndefined();
  await same();
  expect(await takeBack(it)).toEqual([4, 0]);
  expect(new Set(lights(f.recipe()))).toEqual(new Set([1000, 2000, 9000]));
  expect(f.recipe().studio!.sun).toBe(sun);
  await same();
  // Done: nothing is offered for it, until Undo has it all back.
  expect(names.back(f.world())).toBeUndefined();
  await f.undo();
  expect(new Set(lights(f.recipe()))).toEqual(new Set([2000, 3000, 4000, 9000]));
  await same();
  expect(names.back(f.world())).toMatchObject({ is: "goes", count: 4, stay: 0 });
});
it("what the person changed since stays, and is counted; when nothing can go, it isn't offered", async () => {
  const it = await pair(), { f, elsewhere, takes, same, names } = it;
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(3000), lamp(4000)] }));
  expect(await takes()).toBeUndefined();
  await f.change({ ...f.blockout.state, lights: f.blockout.state.lights.map((l) => (l.x === 3000 ? { ...l, power: 77 } : l)) });
  expect(await takeBack(it)).toEqual([1, 1]);
  expect(new Set(lights(f.recipe()))).toEqual(new Set([1000, 2000, 3000]));
  await same();
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(5000)] }));
  expect(await takes()).toBeUndefined();
  await f.change({ ...f.blockout.state, lights: f.blockout.state.lights.map((l) => (l.x === 5000 ? { ...l, power: 77 } : l)) });
  expect(names.back(f.world())).toMatchObject({ is: "older" });
});
it("part of a version: the older version takes its place", async () => {
  const { f, elsewhere, takes, names } = await pair();
  elsewhere((s) => ({ ...s, lights: [...s.lights, lamp(3000)] }));
  expect(await takes()).toBeUndefined();
  const r = f.recipe();
  names.saved("0".repeat(16), r, names.table(r));
  expect(names.back(r)).toMatchObject({ is: "older", who: { kind: "person" } });
});

const more = (x: number) => (s: Studio) => ({ ...s, lights: [...s.lights, lamp(x)] }), sorted = (r: Recipe) => lights(r).sort((a, b) => a - b);
it("a second arrival between Undo and Redo: the person's own Redo still brings back what is theirs", async () => {
  const { f, own, elsewhere, takes, same } = await pair();
  await f.change(more(9000)(f.blockout.state));
  elsewhere(more(3000)); expect(await takes()).toBeUndefined();
  await f.undo();
  elsewhere(more(4000)); expect(await takes()).toBeUndefined();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 4000]);
  await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 4000, 9000]);
  expect(own).toEqual([true, false, true, false, true]);
  await same();
});
it("again and again, with an arrival after each Undo and each Redo", async () => {
  const { f, elsewhere, takes, same } = await pair();
  await f.change(more(9000)(f.blockout.state));
  const others = [1000, 2000];
  for (let i = 0; i < 4; i++) {
    others.push(3000 + i * 1000);
    elsewhere(more(3000 + i * 1000)); expect(await takes()).toBeUndefined();
    await (i % 2 ? f.redo() : f.undo());
    expect(sorted(f.recipe())).toEqual(i % 2 ? [...others, 9000] : others);
  }
  await same();
});
it("a whole world that was undone doesn't come back with a Redo, and the step before it stays the person's own", async () => {
  const { f, elsewhere, takes, same } = await pair();
  await f.change(more(9000)(f.blockout.state));
  expect(await f.exchange(normalize({ ...f.recipe(), studio: more(7000)(f.blockout.state) }))).toBe(true);
  await f.change(more(8000)(f.blockout.state));
  await f.undo(); await f.undo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 9000]);
  elsewhere(more(3000)); expect(await takes()).toBeUndefined();
  await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 9000]);
  await f.undo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000]);
  await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 9000]);
  await same();
});
it("one Redo brings back one change", async () => {
  const { f, elsewhere, takes, same } = await pair();
  for (const x of [7000, 8000, 9000]) await f.change(more(x)(f.blockout.state));
  await f.undo(); await f.undo();
  elsewhere(more(3000)); expect(await takes()).toBeUndefined();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 7000]);
  await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 7000, 8000]);
  await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2000, 3000, 7000, 8000, 9000]);
  await same();
});

const floor = (y: number) => ({ type: "floor", finish: "gray", x: 17000, z: 17000, w: 6000, d: 6000, h: 200, y, thickness: 200 }) as unknown as Studio["blocks"][number];
it.each([["walking", false], ["trying the world", true]])("a step that comes under a low bridge waits until they are clear of it, %s", async (_, plays) => {
  const { f, elsewhere, takes, same } = await pair(), y = Math.round(f.standing!.y * 1000), stood = f.groundOffset;
  await f.change({ ...f.blockout.state, blocks: [floor(y + 1800)] });
  f.exploring = plays;
  elsewhere((s) => ({ ...s, blocks: [floor(y + 100)] }));
  // It is part of the world, and waits for them alone.
  expect(await takes()).toBeUndefined();
  expect([f.groundOffset, f.recipe().studio!.blocks.length, f.world().studio!.blocks.length]).toEqual([stood, 1, 2]);
  await same();
  const aside = new THREE.Vector3(-20, 1.6, -20);
  f.follow(aside, 0.02);
  await f.bring();
  expect(f.recipe().studio!.blocks).toHaveLength(2);
  await same();
}, 40_000);
it("the same step under a bridge that leaves them room lands, and they stand on it", async () => {
  const { f, elsewhere, takes } = await pair(), y = Math.round(f.standing!.y * 1000);
  await f.change({ ...f.blockout.state, blocks: [floor(y + 2600)] });
  elsewhere((s) => ({ ...s, blocks: [floor(y + 100)] }));
  expect(await takes()).toBeUndefined();
  for (let i = 0; i < 80; i++) f.follow(new THREE.Vector3(20, 1.6, 20), 0.02);
  expect(f.groundOffset).toBeCloseTo((y + 300) / 1000, 2);
  expect(f.blockout.bodyClear(20, f.groundOffset, 20, 1.6)).toBe(true);
});

it("steps from before the world had names: Undo and Redo go through all of them after an arrival", async () => {
  const change = (from: number, to: number) => (s: Studio) => ({ ...s, lights: s.lights.map((l) => (l.x === from ? { ...l, x: to } : l)) });
  const { f, elsewhere, takes, same } = await pair(async (f) => {
    await f.change(more(8000)(f.blockout.state));
    await f.change(change(8000, 8500)(f.blockout.state));
    await f.change(change(2000, 2500)(f.blockout.state));
    await f.change(more(9000)(f.blockout.state));
    await f.undo();
  });
  elsewhere(more(3000)); expect(await takes()).toBeUndefined();
  const seen = [sorted(f.recipe()).join()];
  for (let i = 0; i < 3; i++) { await f.undo(); seen.push(sorted(f.recipe()).join()); }
  expect(seen).toEqual(["1000,2500,3000,8500", "1000,2000,3000,8500", "1000,2000,3000,8000", "1000,2000,3000"]);
  expect(f.canUndo).toBe(false);
  await same();
  for (let i = 0; i < 4; i++) await f.redo();
  expect(sorted(f.recipe())).toEqual([1000, 2500, 3000, 8500, 9000]);
  await same();
});

/** A river of the other device whose bed goes through this place, in metres. */
const river = (z: number, y: number) => ({ kind: "river", natural: true, after: 0, radius: 3000, depth: 1500, points: [[4000, z * 1000, y], [20000, z * 1000, y], [30000, z * 1000, y]] });
const cut = (z: number, y: number) => (s: Studio) => ({ ...s, marks: [river(z, y)] }) as unknown as Studio, uncut = (s: Studio) => { const { marks: _, ...r } = s; return r as Studio; };
const inHeadset = (f: object) => Object.defineProperty(f, "inXR", { get: () => true });
const under = (f: InstanceType<typeof Forge>, x = 20, z = 20) => f.footing(f.recipe(), x, z, 20);
it("in a headset, ground that would change under them or within reach waits, both ways, until they stand elsewhere", async () => {
  const { f, elsewhere, takes, same } = await pair(), y = Math.round(f.standing!.y * 1000), stood = f.groundOffset, before = under(f), root = f.root;
  inHeadset(f);
  elsewhere(cut(20, y));
  // It is part of the world, and not on screen yet.
  expect(await takes()).toBeUndefined();
  expect([f.root === root, under(f), f.groundOffset, f.recipe().studio?.marks, f.world().studio?.marks?.length]).toEqual([false, before, stood, undefined, 1]);
  await same();
  const aside = new THREE.Vector3(20, 1.6, -20), here = new THREE.Vector3(20, 1.6, 20);
  f.follow(aside, 0.02);
  await f.bring();
  expect(under(f)).toBeLessThan(before! - 0.5);
  await same();
  // They walk into the bed, and it goes again: the ground doesn't come up under them.
  for (let i = 0; i < 200; i++) f.follow(here, 0.02);
  const low = f.groundOffset;
  expect(low).toBeLessThan(stood - 0.5);
  elsewhere(uncut);
  expect(await takes()).toBeUndefined();
  expect([f.groundOffset, f.recipe().studio?.marks?.length]).toEqual([low, 1]);
  // At their press it does, and the feet are on top in the same picture.
  await f.bring(true);
  expect(under(f)).toBeCloseTo(before!, 2);
  f.follow(here, 0.001);
  expect(f.groundOffset).toBeGreaterThan(under(f)! - 0.01);
  await same();
}, 30_000);
it("in a headset, ground farther off lands at once; on a screen, so does the ground under them", async () => {
  for (const [headset, z] of [[true, -20], [false, 20]] as const) {
    small.raw.clear(); large.raw.clear();
    const { f, elsewhere, takes, same } = await pair(), y = Math.round(f.standing!.y * 1000), was = under(f, 20, z)!;
    if (headset) inHeadset(f);
    elsewhere(cut(z, y));
    expect(await takes()).toBeUndefined();
    expect(under(f, 20, z)).toBeLessThan(was - 0.5);
    await same();
  }
}, 30_000);
it("no room for them at any of the looks: then nothing of it counts as here, and it lands with the next try", async () => {
  let refused = 0;
  for (let no = 1; no <= 6; no++) {
    small.raw.clear(); large.raw.clear();
    const { f, elsewhere, takes, names, same, own } = await pair(), g = f as unknown as { roomOn(...a: unknown[]): boolean; changes: { theirs?: unknown[] }[] };
    await f.change(more(9000)(f.blockout.state));
    await f.change(more(9500)(f.blockout.state));
    await f.undo();
    elsewhere((s) => cut(20, 4000)(more(3000)(s)));
    const root = f.root, knew = JSON.stringify(names.knew());
    let looks = 0;
    g.roomOn = () => ++looks !== no;
    const said = await takes();
    // Asked before anything is taken: then it is part of the world and waits.
    if (looks >= no && said === undefined) {
      refused++;
      expect([no, f.world().studio?.marks?.length, sorted(f.world())]).toEqual([no, 1, [1000, 2000, 3000, 9000]]);
      g.roomOn = () => true;
      await f.bring();
    } else if (looks >= no) {
      refused++;
      expect([no, said === undefined, f.root === root, JSON.stringify(names.knew()) === knew, g.changes.map((c) => c.theirs?.length ?? 0)]).toEqual([no, false, true, true, [0, 0]]);
    } else expect(said).toBeUndefined();
    g.roomOn = () => true;
    if (said !== undefined) expect(await takes()).toBeUndefined();
    await f.change(more(9900)(f.blockout.state));
    expect([sorted(f.recipe()), f.recipe().studio?.marks?.length, own.at(-1)]).toEqual([[1000, 2000, 3000, 9000, 9900], 1, true]);
    await same();
  }
  // Before it is worked out, twice while it is, and in the moment it stands.
  expect(refused).toBeGreaterThanOrEqual(3);
}, 60_000);
