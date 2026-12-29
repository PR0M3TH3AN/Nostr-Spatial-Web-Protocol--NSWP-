// Ground another device shaped comes into the world that is open. The person's own Undo takes back their own strokes and nobody
// else's, and in a headset nothing changes under somebody's feet or within their reach: that spot alone waits, and it counts as
// part of the world already for whatever is saved or drawn meanwhile (forge.ts `takeIn`, `bring`).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { Forge } = await import("../src/forge.js"), { handed, land, wayAgain } = await import("../src/landing-job.js"), { streamed } = await import("../src/streamed.js");
const { landscapeBounds, newRecipe, normalize, recipeText } = await import("../src/voxel/recipe.js"), { studio } = await import("../src/voxel/studio.js"), { prepareStroke } = await import("../src/voxel/stroke-job.js");
const { Writer } = await import("../src/stream-writer.js"), { Lasting, newest } = await import("../src/stream-open.js"), { deviceEdits } = await import("../src/stream-device.js"), { device } = await import("../src/device.js"), { landsOn } = await import("../src/stream-state.js");
import type { Recipe, Stroke } from "../src/voxel/recipe.js";
import type { Studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

// Its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  private kept?: Recipe;
  constructor(private url: URL) {}
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys, prepare, recipe } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    if (prepare) {
      void prepareStroke((this.kept = recipe ?? this.kept)!, prepare).then((prepared) => this.onmessage({ data: { job: at, key: "stroke", prepared, fieldMs: 0, meshMs: 0, digest: null } }),
        (e) => this.onmessage({ data: { job: at, error: String(e) } }));
      return;
    }
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
const world = "c".repeat(24), YOU = { name: "You", kind: "person" } as const;
beforeEach(() => { small.raw.clear(); large.raw.clear(); large.refuse = () => false; streamed.open = true; });
const pictures: ReturnType<typeof setInterval>[] = [];
afterEach(() => { pictures.splice(0).forEach(clearInterval); vi.restoreAllMocks(); streamed.open = false; });

const FEET = [20, 20] as const, AWAY = [-20, -20] as const;
const hill = (x: number, z: number, height = 1200, op: "add" | "dig" = "add") => ({ op, radiusMm: 4000, pointsMm: [[x * 1000, 4000, z * 1000]], profile: { curve: "round", core: 10, height, noise: 0, scale: 8000 } }) as unknown as Omit<Stroke, "id">;
const lamp = (x: number) => ({ x, y: 6000, z: 0, color: 0xffffff, power: 40, range: 5000 }) as unknown as Studio["lights"][number];
/** Without the strokes' numbers: those are given anew wherever one is missing between two others, and change no ground. */
const drawn = (r: Recipe) => recipeText({ ...r, edits: r.edits.map((s, i) => ({ ...s, id: i + 1 })) });
type Inside = { drawing(s: Stroke[], commit?: boolean): Promise<void>; requested: number; lastStrokeId: number; finishStroke(st: object): Promise<void>; settled(): Promise<void> };

/** A Forge with a world that is kept with its names, and a second device that has the same version. `before`: strokes that are in it. */
async function pair({ headset = false, before = [hill(0, -20)], at = FEET as readonly [number, number], side = 64 as 64 | 320 } = {}) {
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const said: string[] = [], head = new THREE.Vector3(at[0], 1.6, at[1]), kit = { scene: new THREE.Scene(), head, sign: () => new THREE.Sprite(), controls: { say: (t: string) => said.push(t), add() {} }, sound() {}, note() {} } as object;
  const start = normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, side).boundsMm, studio: { ...studio(), lights: [lamp(1000)] }, edits: before.map((s, i) => ({ ...s, id: i + 1 })) });
  const f = new Forge(kit as never, start), inside = f as unknown as Inside;
  await f.build();
  f.view.active = false;
  // Its pictures: at each, how dark it is, and where the feet were when it had changed since the one before.
  const jumps: { by: number; dark: number }[] = [];
  let stood = 0;
  pictures.push(setInterval(() => {
    if (Math.abs(f.groundOffset - stood) > 0.1) jumps.push({ by: f.groundOffset - stood, dark: f.dark.alpha });
    stood = f.groundOffset;
    f.dark.tick(0.03);
  }, 4));
  f.follow(head, 0.01);
  for (let i = 0; i < 50; i++) f.follow(head, 0.05);
  Object.defineProperty(f, "inXR", { get: () => headset, configurable: true });
  const version = f.recipe(), made = (await Lasting.open(version, undefined, YOU, true, world)).table(version), root = f.root!, writer = new Writer();
  const names = await Lasting.open(version, made, YOU, true), theirs = await Lasting.open(version, made, YOU, true);
  writer.goOn(names, null, world, names.on, made);
  f.goesOnFrom = () => { const knew = writer.knew(world); return { world, root, parent: null, at: 1, ...(knew ? { knew } : {}) }; };
  const own: boolean[] = [];
  f.beside = (r, by) => { const b = writer.change(r, null, world, by); own.push(!!b?.own); return b; };
  let far = version;
  const edits: NonNullable<ReturnType<typeof theirs.change>>[] = [], ours = () => deviceEdits(null, world, made);
  /** The world as any device would open it: the version, what this one has and what the other sent. */
  const merged = async () => (await newest({ recipe: version, made }, await ours(), edits))!;
  const elsewhere = (r: object) => { far = normalize({ ...far, ...r }); edits.push(theirs.change(far, theirs.on)!); };
  const tops = (r: Recipe, [x, z]: readonly [number, number]) => f.footing(r, x, z, 20)!;
  stood = f.groundOffset; jumps.length = 0;
  return { f, kit, jumps, inside, own, said, head, merged, elsewhere,
    /** The last edit written down as this person's own. */
    mine: async () => (await ours()).filter((e) => !edits.some((x) => x.n === e.n)).at(-1)!,
    /** The other device draws, or takes its last stroke back. */
    draws: (...s: Omit<Stroke, "id">[]) => elsewhere({ edits: [...far.edits, ...s.map((s, i) => ({ ...s, id: (far.edits.at(-1)?.id ?? 0) + 1 + i }))] }),
    /** The other device opens what this one did. */
    async hears() { const got = await merged(); theirs.take(far, got.recipe, got.made, got.edits); far = got.recipe; },
    undoes: () => elsewhere({ edits: far.edits.slice(0, -1) }),
    /** This person draws, by the way a finished stroke goes. */
    async draw(s: Omit<Stroke, "id">) {
      const id = Math.max(0, ...f.world().edits.map((e) => e.id), inside.lastStrokeId) + 1;
      inside.lastStrokeId = id;
      await inside.finishStroke({ s: { ...s, id }, remaining: 1e9, hand: "mouse", pull: 1 });
    },
    async takes(pressed = false) {
      const got = await merged();
      if (!landsOn(f.world(), got.recipe)) return "nothing to land";
      const here = new Set((await ours()).map((e) => e.n));
      return f.takeIn(got.recipe, () => {
        const shown = f.world(), steps = names.take(shown, got.recipe, got.made, got.edits);
        if (!steps) return;
        writer.arrived(got.edits, here);
        return names.toPage(shown, steps);
      }, pressed);
    },
    walk: (to: readonly [number, number]) => { head.set(to[0], 1.6, to[1]); for (let i = 0; i < 60; i++) f.follow(head, 0.05); },
    /** How high the ground on screen is there, and in the world as it counts. */
    shown: (at: readonly [number, number]) => tops(f.recipe(), at), counts: (at: readonly [number, number]) => tops(f.world(), at),
    /** What counts here is what any device would open, this one has all of it, and it is written down so. */
    async same() {
      const got = await merged();
      expect(drawn(f.world())).toBe(drawn(got.recipe));
      expect(device.getItem(f.prefix + "last")).toBe(f.root);
      expect((await ours()).length).toBeGreaterThanOrEqual(edits.length);
      expect(f.snapshot()).toMatchObject({ root: f.root, recipe: JSON.parse(recipeText(f.world())) });
    },
    /** Nothing waits: what is on screen is all there is. */
    all: () => expect(recipeText(f.recipe())).toBe(recipeText(f.world())),
  };
}

it("somebody else's hill comes into the open world, and Undo takes back only one's own", async () => {
  const { f, own, draws, draw, takes, shown, same, all } = await pair();
  const flat = shown(AWAY);
  await draw(hill(-20, 20));
  draws(hill(...AWAY));
  expect(await takes()).toBeUndefined();
  expect(shown(AWAY)).toBeGreaterThan(flat + 1);
  await same(); all();
  expect([own, f.recipe().edits.length]).toEqual([[true, false], 3]);
  const high = shown([-20, 20]);
  await f.undo();
  expect([shown([-20, 20]) < high - 1, shown(AWAY) > flat + 1, f.recipe().edits.length]).toEqual([true, true, 2]);
  await same();
  await f.redo();
  expect([shown([-20, 20]), shown(AWAY) > flat + 1]).toEqual([high, true]);
  await same(); all();
  // Down to the first stroke of the world, and theirs still stands.
  await f.undo(); await f.undo();
  expect([f.canUndo, f.recipe().edits.length, shown(AWAY) > flat + 1]).toEqual([false, 1, true]);
  await same();
}, 30_000);

it("both drew at the same time, and again after it: every stroke is there once, and each Undo is one's own", async () => {
  const { f, draws, undoes, draw, takes, same, all } = await pair();
  await draw(hill(-20, 20)); await draw(hill(-20, 10));
  draws(hill(...AWAY)); draws(hill(-10, -20));
  expect(await takes()).toBeUndefined();
  expect(f.recipe().edits).toHaveLength(5);
  await same(); all();
  await draw(hill(-20, 0));
  draws(hill(0, 0)); undoes(); draws(hill(5, 0));
  expect(await takes()).toBeUndefined();
  expect(f.recipe().edits).toHaveLength(7);
  await same(); all();
  const mine = () => f.recipe().edits.filter((s) => s.pointsMm[0]![0] === -20000 && s.pointsMm[0]![2]! >= 0).length;
  for (const left of [2, 1, 0]) { await f.undo(); expect([mine(), f.recipe().edits.length]).toEqual([left, 4 + left]); await same(); }
  await f.redo();
  expect([mine(), f.recipe().edits.length]).toEqual([1, 5]);
  draws(hill(10, 0));
  expect(await takes()).toBeUndefined();
  await f.redo(); await f.redo();
  expect([mine(), f.recipe().edits.length]).toEqual([3, 8]);
  await same(); all();
}, 30_000);

it("the other device took back a stroke from before: it goes here too, and one's own Undo still finds its own", async () => {
  const { f, undoes, draw, takes, same, shown, all } = await pair({ before: [hill(0, -20), hill(...AWAY)] });
  const high = shown(AWAY);
  await draw(hill(-20, 20));
  undoes();
  expect(await takes()).toBeUndefined();
  expect([shown(AWAY) < high - 1, f.recipe().edits.length]).toEqual([true, 2]);
  await same(); all();
  await f.undo();
  expect(f.recipe().edits.map((s) => s.pointsMm[0]![0])).toEqual([0]);
  await same();
}, 30_000);

it("ground and a lamp in one arrival: both are there, and written down once as one world", async () => {
  const { f, elsewhere, draws, draw, takes, same, shown, all } = await pair();
  const flat = shown(AWAY);
  await draw(hill(-20, 20));
  draws(hill(...AWAY));
  elsewhere({ studio: { ...f.recipe().studio, lights: [lamp(1000), lamp(3000)] } });
  expect(await takes()).toBeUndefined();
  expect([shown(AWAY) > flat + 1, f.recipe().studio!.lights.length]).toEqual([true, 2]);
  await same(); all();
  await f.undo();
  expect([shown(AWAY) > flat + 1, f.recipe().edits.length, f.recipe().studio!.lights.length]).toEqual([true, 2, 2]);
  await same();
}, 30_000);

it("on a screen the ground under them lands at once, and they stand on it", async () => {
  const { f, draws, takes, same, shown, all } = await pair();
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBeGreaterThan(flat + 1);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 2);
  await same(); all();
}, 30_000);

const soon = (yes: () => boolean) => vi.waitFor(() => { if (!yes()) throw Error("not yet"); }, { timeout: 5000, interval: 20 });
it("in a headset only the spot at their feet waits, and it lands by itself once they are away from it", async () => {
  const { f, draws, takes, walk, same, shown, counts, all } = await pair({ headset: true });
  const flat = shown(FEET), stood = f.groundOffset;
  draws(hill(...FEET), hill(...AWAY));
  expect(await takes()).toBeUndefined();
  expect([shown(AWAY) > flat + 1, shown(FEET), f.groundOffset, counts(FEET) > flat + 1]).toEqual([true, flat, stood, true]);
  await same();
  // A step to and fro: still within reach.
  walk([20.5, 20]);
  await new Promise((go) => setTimeout(go, 700));
  expect(shown(FEET)).toBe(flat);
  walk([20, 0]);
  await soon(() => shown(FEET) > flat + 1);
  expect(f.groundOffset).toBeCloseTo(stood, 2);
  await same(); all();
}, 30_000);

it("a press brings it where they stand, in the dark, with their feet on top and never a picture from inside", async () => {
  const { f, draws, takes, same, shown, all, jumps } = await pair({ headset: true });
  const flat = shown(FEET), inside: (number | null)[] = [];
  // Higher than their head.
  draws(hill(...FEET, 2000));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  // Whenever a picture could be drawn: where their feet are, over the ground that is seen then.
  let looks = true;
  const look = () => { const top = f.groundHere(); if (top === null || top > f.groundOffset + 0.01) inside.push(top); if (looks) setImmediate(look); };
  look();
  await f.bring(true);
  await soon(() => f.dark.alpha === 0);
  looks = false;
  expect([jumps.map((j) => j.dark), inside, shown(FEET) > flat + 1.7]).toEqual([[1], [], true]);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 2);
  await same(); all();
}, 30_000);

it("their own stroke at a spot that waits is worked out with it", async () => {
  const { f, draws, draw, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  await draw(hill(FEET[0] + 3, FEET[1]));
  // Both are there, theirs first, and it counts for every device alike.
  expect(f.recipe().edits.map((s) => s.pointsMm[0]![0])).toEqual([0, FEET[0] * 1000, (FEET[0] + 3) * 1000]);
  await same(); all();
  await f.undo();
  expect(shown(FEET)).toBeGreaterThan(flat + 1);
  await same();
}, 30_000);

it("while a spot waits, whatever else they do is saved with it, and Undo and Redo stay theirs", async () => {
  const { f, draws, draw, takes, same, shown, walk, all } = await pair({ headset: true });
  const flat = shown(FEET);
  await draw(hill(-20, 20));
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  await draw(hill(-20, 0));
  expect([shown(FEET), f.recipe().edits.length, f.world().edits.length]).toEqual([flat, 3, 4]);
  await same();
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), lamp(5000)] });
  await same();
  await f.undo(); await same();
  await f.undo(); await same();
  await f.undo(); await same();
  expect([f.recipe().edits.length, f.world().edits.length, shown(FEET)]).toEqual([1, 2, flat]);
  await f.redo(); await same();
  draws(hill(0, 0));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  await same();
  walk(AWAY);
  await soon(() => shown(FEET) > flat + 1);
  await same(); all();
  await f.redo(); await f.redo();
  expect([f.recipe().edits.length, f.recipe().studio!.lights.length]).toEqual([5, 2]);
  await same(); all();
}, 30_000);

it("the same while they try the world, and out of the headset it lands at once", async () => {
  const { f, draws, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  Object.defineProperty(f, "playing", { get: () => true, configurable: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  await same();
  Object.defineProperty(f, "inXR", { get: () => false });
  await soon(() => shown(FEET) > flat + 1);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 2);
  await same(); all();
}, 30_000);

it("a whole-world step while something waits: it comes first, and Undo of the step leaves it there", async () => {
  const { f, draws, draw, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  await draw(hill(-20, 20));
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  const now = f.world();
  expect(await f.exchange({ ...now, edits: [...now.edits, { ...hill(-20, -10), id: 9 } as Stroke] })).toBe(true);
  expect([f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([4, true]);
  await same(); all();
  await f.undo();
  expect([f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([3, true]);
  await same();
  await f.undo();
  expect([f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([2, true]);
  await same();
  await f.redo(); await f.redo();
  expect(f.recipe().edits.length).toBe(4);
  await same(); all();
}, 30_000);

it("another map size or a shared session while something waits: nothing of it is lost", async () => {
  const { f, draws, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  // Worked out from what is on screen, without the hill: that can't take its place.
  f.view.active = true;
  const before = f.recipe();
  expect(await f.accept(normalize({ ...before, edits: [...before.edits, { ...hill(-20, -10), id: 9 } as Stroke] }), () => true)).toBe(false);
  await same();
  expect(f.holds).toBe(true);
  expect(await f.resizeMap(320)).toBe(true);
  expect([f.holds, f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([false, 2, true]);
  all();
  await f.undo();
  expect([f.recipe().boundsMm[3], f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([32000, 2, true]);
  await same(); all();
}, 60_000);

it("a stroke of their own that buries them comes in the dark, too, and they stand on it", async () => {
  const { f, draw, shown, jumps, same } = await pair({ headset: true });
  const flat = shown(FEET);
  const began = vi.spyOn(f.dark, "begin");
  await draw(hill(-20, 20));
  expect(began).not.toHaveBeenCalled();
  await draw(hill(...FEET, 2000)); await draw(hill(...FEET, 2000));
  await soon(() => f.dark.alpha === 0);
  expect([jumps.some((j) => j.by > 1 && j.dark === 1), jumps.some((j) => j.by > 1 && j.dark < 1), shown(FEET) > flat + 1.7]).toEqual([true, false, true]);
  for (let i = 0; i < 60; i++) f.follow(new THREE.Vector3(FEET[0], 1.6, FEET[1]), 0.05);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 2);
  await same();
}, 30_000);

it("a page opened again while something waits has all of it", async () => {
  const { f, draws, takes, counts, shown } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(counts(FEET)).toBeGreaterThan(shown(FEET) + 1);
  // What a new page reads: the last drawing's own words.
  const root = device.getItem(f.prefix + "last")!, words = JSON.parse((await device.body(f.prefix + root))!) as Recipe;
  expect([root, words.edits.length]).toEqual([f.root, 2]);
  const again = f.footing(normalize(words), ...FEET, 20)!;
  expect(again).toBeCloseTo(counts(FEET), 3);
}, 30_000);

it("a mountain of several strokes is still taken back and put back in one press after others' work came", async () => {
  const { f, draws, draw, takes, same } = await pair();
  const { Landforms } = await import("../src/voxel/mountain-tool.js");
  f.landforms = new Landforms(f, () => {});
  for (const x of [-20, -14, -8]) await draw(hill(x, 20));
  f.landforms.group(f.recipe().edits.slice(-3) as Stroke[]);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(f.recipe().edits.length).toBe(5);
  await f.undo();
  expect(f.recipe().edits.length).toBe(2);
  await same();
  // Also while it is undone.
  draws(hill(0, 0));
  expect(await takes()).toBeUndefined();
  expect(f.recipe().edits.length).toBe(3);
  await f.redo();
  expect(f.recipe().edits.length).toBe(6);
  await same();
  await f.undo();
  expect(f.recipe().edits.length).toBe(3);
}, 30_000);

const mountain = (x: number, z: number, height = 32_000) => ({ op: "add", radiusMm: 64_000, pointsMm: [[x * 1000, 4000, z * 1000]], profile: { curve: "linear", core: 0, height, noise: 0, scale: 8000, pitchMm: 1000 } }) as unknown as Omit<Stroke, "id">;
const pond = (x: number, z: number, y: number) => ({ kind: "pond", natural: true, joins: 2, radius: 4000, depth: 1500, points: [[x * 1000, z * 1000, y]] }) as unknown as Marks[number];
const high = (x: number, z: number) => [{ ...pond(x, z, 32_000), after: 2 }] as unknown as Marks;
it.each([["far off", [-90, -90], 0], ["where they stand", FEET, 1]] as const)("a mountain with a pond and a lamp high up on it, from one arrival, %s", async (_, [x, z], waits) => {
  const { f, elsewhere, takes, same, shown, all, said } = await pair({ headset: true, side: 320 });
  const start = f.recipe().studio!, flat = shown(FEET), edits = [...f.recipe().edits, { ...mountain(x, z), id: 2 } as Stroke];
  const up = { edits, boundsMm: landscapeBounds(f.recipe().boundsMm, edits), studio: { ...start, lights: [...start.lights, { ...lamp(x * 1000), y: 40_000, z: z * 1000 }, lamp(5000)], marks: high(x, z) } };
  elsewhere(up);
  expect(await takes()).toBeUndefined();
  expect([f.world().format, f.holds, f.recipe().edits.length, f.recipe().studio!.marks?.length ?? 0, f.recipe().studio!.lights.length, shown(FEET) === flat]).toEqual([49, !!waits, 2 - waits, 1 - waits, 3 - waits, true]);
  await same();
  // The low lamp doesn't wait for the high one. Their own work meanwhile is written down in the same form.
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(9000)] });
  await same();
  await f.bring(true);
  expect([f.recipe().format, f.recipe().studio!.lights.length, f.recipe().studio!.marks!.length]).toEqual([49, 4, 1]);
  await same(); all();
  // And all of it taken back again, from one arrival, too.
  elsewhere({ edits: edits.slice(0, 1), boundsMm: landscapeBounds(up.boundsMm, edits.slice(0, 1)), studio: { ...start, marks: undefined } });
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(!!waits);
  await same();
  await f.bring(true);
  expect([f.holds, f.recipe().boundsMm[4], f.recipe().edits.length, f.recipe().studio!.lights.length]).toEqual([false, 24_000, 1, 2]);
  expect(said.filter((t) => /unchanged/.test(t))).toEqual([]);
  await same(); all();
}, 60_000);

it.each([["on screen", AWAY, false], ["waiting", FEET, true]] as const)("a mountain of their own stays under a pond that somebody made high up on it, %s", async (_, at, waits) => {
  const { f, draw, elsewhere, hears, takes, same, said } = await pair({ headset: true, side: 320 });
  await draw(mountain(...FEET));
  await hears();
  elsewhere({ studio: { ...f.recipe().studio!, marks: high(...at) } });
  expect(await takes()).toBeUndefined();
  expect([f.holds, f.world().format, f.world().edits.length]).toEqual([waits, 49, 2]);
  await same();
  await f.undo();
  expect([f.recipe().edits.length, f.world().edits.length, f.holds]).toEqual([2, 2, waits]);
  expect(said.at(-1)).toMatch(/high up on it/);
  await same();
  const words = (await device.body(f.prefix + device.getItem(f.prefix + "last")!))!;
  expect(recipeText(normalize(JSON.parse(words)))).toBe(words);
}, 60_000);

// Six times: whose names come first in the row is a matter of chance.
it.each([1, 2, 3, 4, 5, 6])("what waits isn't written down as theirs by what they do meanwhile, wherever it stands in the row (%s)", async () => {
  const { f, elsewhere, takes, same, mine } = await pair({ headset: true, side: 320 });
  const start = f.recipe().studio!, edits = [...f.recipe().edits, { ...mountain(...FEET), id: 2 } as Stroke];
  elsewhere({ edits, boundsMm: landscapeBounds(f.recipe().boundsMm, edits), studio: { ...start, lights: [...start.lights, lamp(5000), { ...lamp(20_000), y: 40_000, z: 20_000 }, lamp(7000), { ...lamp(20_000), y: 41_000, z: 20_000 }], marks: high(...FEET) } });
  expect(await takes()).toBeUndefined();
  expect([f.holds, f.recipe().studio!.lights.length]).toEqual([true, 3]);
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(9000)] });
  expect((await mine()).steps.map((s) => [s[0], s[1]])).toEqual([["add", "light"]]);
  await same();
  await f.change({ ...f.recipe().studio!, lights: f.recipe().studio!.lights.filter((l) => l.x !== 5000) });
  expect((await mine()).steps.map((s) => [s[0], s[1]])).toEqual([["cut", "light"]]);
  await same();
}, 60_000);

it("somebody who tries the world goes on in the same game when others' ground comes, also what waited since before", async () => {
  const { f, inside, draws, takes, all, shown } = await pair({ headset: true });
  const { mechanics } = inside as unknown as { mechanics: { tick(...a: unknown[]): void; ground(boxes: number[][]): void } }, games: unknown[] = [], ground = vi.spyOn(mechanics, "ground");
  const tick = vi.spyOn(mechanics, "tick").mockImplementation((...a) => { if (games.at(-1) !== a[2]) games.push(a[2]); });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(true);
  Object.assign(f, { exploring: true });
  const turn = () => (inside as unknown as { updateEffects(dt: number): void }).updateEffects(0.01);
  turn();
  const flat = shown(FEET);
  const drawn = vi.spyOn(f as unknown as { draw(): void }, "draw");
  ground.mockImplementation(() => {});
  const within = ([x, z]: readonly [number, number]) => ground.mock.calls.at(-1)![0].some(([a, b, c, d]) => a <= x * 1000 && c >= x * 1000 && b <= z * 1000 && d >= z * 1000);
  await f.bring(true);
  turn(); all();
  expect([shown(FEET) > flat + 1, ground.mock.calls.length, drawn.mock.invocationCallOrder[0]! < ground.mock.invocationCallOrder[0]!, within(FEET)]).toEqual([true, 1, true, true]);
  draws(hill(...AWAY));
  expect(await takes()).toBeUndefined();
  turn(); all();
  expect([games.length, ground.mock.calls.length, tick.mock.calls.length, within(AWAY)]).toEqual([1, 2, 3, true]);
}, 60_000);

it("nor does the game begin again in the pictures between the ground that counts and the ground on screen", async () => {
  const { f, inside, draws, takes, all } = await pair({ headset: true }), games = new Set<unknown>();
  const { mechanics } = inside as unknown as { mechanics: { tick(...a: unknown[]): void; ground(): void } };
  vi.spyOn(mechanics, "tick").mockImplementation((...a) => { games.add(a[2]); });
  vi.spyOn(mechanics, "ground").mockImplementation(() => {});
  Object.assign(f, { exploring: true });
  const turn = () => (inside as unknown as { updateEffects(dt: number): void }).updateEffects(0.01), root = f.root;
  turn();
  // A picture at the moment it counts, before it is drawn.
  const write = inside as unknown as { writeDue(all: object): Promise<void> }, was = write.writeDue.bind(f);
  let between = false;
  write.writeDue = async (due) => { between = f.root !== root; turn(); await was(due); };
  draws(hill(...AWAY));
  expect(await takes()).toBeUndefined();
  turn(); all();
  expect([between, games.size, f.root !== root]).toEqual([true, 1, true]);
}, 60_000);

it("nor does Undo take the mountain from under what stands high up on it in a world that was just opened", async () => {
  const { f, said } = await pair({ headset: true, side: 320 });
  const start = f.recipe(), edits = [...start.edits, { ...mountain(...FEET), id: 2 } as Stroke];
  await f.load(normalize({ ...start, edits, boundsMm: landscapeBounds(start.boundsMm, edits), studio: { ...start.studio!, lights: [{ ...lamp(FEET[0] * 1000), y: 40_000, z: FEET[1] * 1000 }] } }));
  expect(f.recipe().edits.length).toBe(2);
  await f.undo();
  const words = recipeText(f.world());
  expect(recipeText(normalize(JSON.parse(words)))).toBe(words);
  expect([f.recipe().edits.length, f.recipe().boundsMm[4]]).toEqual([2, 384_000]);
  expect(said.at(-1)).toMatch(/high up on it/);
}, 60_000);

it.each([["on a screen", false], ["in a headset", true]] as const)("a second change and a stroke of their own while the first is still arriving, %s: all of it is there in the end, once", async (_, headset) => {
  const { f, inside, draws, undoes, draw, takes, merged, same, all, shown } = await pair({ headset });
  const flat = [shown(AWAY), shown([-20, 20]), shown([20, -20])], seen: string[] = [];
  draws(hill(...AWAY));
  const page = inside as unknown as { replace(...a: unknown[]): Promise<boolean> }, was = page.replace.bind(f);
  let others: Promise<unknown>[] = [];
  // The first one is being worked out and nothing of it is on screen: now the next ones come.
  page.replace = async (...a) => {
    if (!others.length) {
      seen.push(shown(AWAY) === flat[0] ? "not there yet" : "there");
      draws(hill(-20, 20)); others.push(takes());
      others.push(draw(hill(20, -20)));
      undoes(); draws(hill(-20, 20, 1800)); others.push(takes());
    }
    return was(...a);
  };
  expect(await takes()).toBeUndefined();
  seen.push(...(await Promise.all(others)).map(String));
  // As the page does it: what was refused because something else had changed meanwhile is asked for again.
  for (let i = 0; i < 5 && recipeText(f.world()) !== recipeText((await merged()).recipe) && landsOn(f.world(), (await merged()).recipe); i++) seen.push("again " + await takes());
  await soon(() => f.ready);
  await f.bring(true);
  expect([seen[0], f.world().edits.length, shown(AWAY) > flat[0] + 1, shown([-20, 20]) > flat[1] + 1.5, shown([20, -20]) > flat[2] + 1]).toEqual(["not there yet", 4, true, true, true]);
  await same(); all();
  await f.undo();
  expect([f.world().edits.length, shown([20, -20])]).toEqual([3, flat[2]]);
  await same();
}, 60_000);

it("it was taken back again before it landed: nothing is left that waits", async () => {
  const { f, draws, undoes, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  undoes();
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  await same(); all();
}, 30_000);

const river = (x: number, z: number) => ({ kind: "river", natural: true, after: 0, radius: 3000, depth: 1500, points: [[x * 1000 - 9000, z * 1000, 4000], [x * 1000, z * 1000, 4000], [x * 1000 + 9000, z * 1000, 4000]] });
type Marks = NonNullable<Studio["marks"]>;
it("a river through where they stand waits alone: another one, a lamp and a hill of the same arrival come at once", async () => {
  const { f, elsewhere, draws, draw, takes, same, shown, counts, walk, all } = await pair({ headset: true, at: [20, 20] });
  const flat = shown(FEET), away = shown(AWAY), start = f.recipe().studio!;
  await f.change({ ...start, lights: [lamp(1000), lamp(5000)] });
  elsewhere({ studio: { ...start, lights: [lamp(1000), lamp(3000)], marks: [river(...FEET), river(...AWAY)] as unknown as Marks } });
  draws(hill(-20, 10));
  expect(await takes()).toBeUndefined();
  const now = f.recipe().studio!;
  expect([shown(FEET), counts(FEET) < flat - 0.5, shown(AWAY) < away - 0.5, now.marks?.length, now.lights.length, f.recipe().edits.length]).toEqual([flat, true, true, 1, 3, 2]);
  await same();
  // What they build and draw meanwhile goes on top of it, and is kept with it.
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(7000)] });
  await same();
  await draw(hill(-20, 0));
  await same();
  await f.undo(); await f.undo(); await same();
  await f.redo(); await same();
  expect(shown(FEET)).toBe(flat);
  walk([20, -5]);
  await soon(() => shown(FEET) < flat - 0.5);
  await same(); all();
  const lights = () => f.recipe().studio!.lights.map((l) => l.x).sort();
  expect([f.recipe().studio!.marks?.length, lights()]).toEqual([2, [1000, 3000, 5000, 7000]]);
  await f.undo(); expect(lights()).toEqual([1000, 3000, 5000]); await same();
  await f.undo(); expect(lights()).toEqual([1000, 3000]); await same();
  expect(f.recipe().studio!.marks).toHaveLength(2);
  await f.redo(); await f.redo(); await f.redo();
  expect([lights(), f.recipe().edits.length]).toEqual([[1000, 3000, 5000, 7000], 3]);
  await same(); all();
}, 30_000);

it("more comes while a river waits at their feet, also a change of that river: a press shows it as it is by then", async () => {
  const { f, elsewhere, draws, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET), start = f.recipe().studio!;
  elsewhere({ studio: { ...start, marks: [river(...FEET)] as unknown as Marks } });
  expect(await takes()).toBeUndefined();
  expect([shown(FEET), f.recipe().studio!.marks?.length ?? 0]).toEqual([flat, 0]);
  await same();
  elsewhere({ studio: { ...start, lights: [lamp(1000), lamp(3000)], marks: [{ ...river(...FEET), depth: 2000 }] as unknown as Marks } });
  expect(await takes()).toBeUndefined();
  expect([shown(FEET), f.recipe().studio!.lights.length]).toEqual([flat, 2]);
  await same();
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(shown(FEET)).toBe(flat);
  await same();
  await f.bring(true);
  expect(f.recipe().studio!.marks![0]!.depth).toBe(2000);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 2);
  await same(); all();
}, 30_000);

it("nothing is said of ground that is held for a second; after that one line with a name, once, until it is there", async () => {
  const { f, said, draws, takes, walk, shown } = await pair({ headset: true });
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect([f.groundWaits, said]).toEqual([undefined, []]);
  await soon(() => !!f.groundWaits);
  expect(f.groundWaits).toBe("Your other device changed the ground here");
  await soon(() => said.length > 0);
  await new Promise((go) => setTimeout(go, 600));
  expect(said).toEqual(["Your other device changed the ground here. It shows once you stand somewhere else, or when you press Show it."]);
  walk(AWAY);
  await soon(() => shown(FEET) > flat + 1);
  expect([f.groundWaits, said.length]).toEqual([undefined, 1]);
}, 30_000);

it("standing still with a menu open, it comes while the picture is dark", async () => {
  const { f, kit, draws, takes, shown, same, all, jumps } = await pair({ headset: true });
  const flat = shown(FEET);
  let open = false;
  Object.assign(kit, { editingBlocked: () => open });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  await new Promise((go) => setTimeout(go, 2600));
  expect([shown(FEET), f.dark.alpha]).toEqual([flat, 0]);
  open = true;
  await soon(() => shown(FEET) > flat + 1);
  await soon(() => f.dark.alpha === 0);
  expect(jumps.map((j) => j.dark)).toEqual([1]);
  await same(); all();
}, 30_000);
