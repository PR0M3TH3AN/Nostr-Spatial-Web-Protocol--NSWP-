// Ground another device shaped comes into the world that is open. The person's own Undo takes back their own strokes and nobody
// else's, and in a headset nothing changes under somebody's feet or within their reach: that spot alone waits, and it counts as
// part of the world already for whatever is saved or drawn meanwhile (forge.ts `takeIn`, `bring`).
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
const { landscapeBounds, newRecipe, normalize, recipeText } = await import("../src/voxel/recipe.js"), { studio } = await import("../src/voxel/studio.js"), { prepareStroke } = await import("../src/voxel/stroke-job.js");
const { Writer } = await import("../src/stream-writer.js"), { Lasting, newest } = await import("../src/stream-open.js"), { deviceEdits } = await import("../src/stream-device.js"), { device } = await import("../src/device.js"), { landsOn } = await import("../src/stream-state.js");
const { Landing } = await import("../src/landing.js"), { site } = await import("../src/fx-data.js"), { defaultEntrance } = await import("../src/entities.js"), { original } = await import("../src/catalog.js"), { empty } = await import("../src/effect-editor.js"), { countWork, SCULPT_BUDGET } = await import("../src/library.js"), { sha256Hex } = await import("../src/voxel/canonical.js");
import type { Recipe, Stroke } from "../src/voxel/recipe.js";
import type { Studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

// Its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  private kept?: Recipe;
  /** As the real one: it knows no world but the one it was sent itself. */
  private told = false;
  constructor(private url: URL) {}
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { this.told ||= !!ask?.text; const value = !this.told ? { why: "The world to change is missing." } : ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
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
type Inside = { drawing(s: Stroke[], commit?: boolean): Promise<void>; requested: number; lastStrokeId: number; finishStroke(st: object): Promise<void>; settled(): Promise<void>; displayed: { history: Stroke[] } };

/** A Forge with a world that is kept with its names, and a second device that has the same version. `before`: strokes that are in it. */
async function pair({ headset = false, before = [hill(0, -20)], at = FEET as readonly [number, number], side = 64 as 64 | 320 } = {}) {
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const said: string[] = [], head = new THREE.Vector3(at[0], 1.6, at[1]), kit = { scene: new THREE.Scene(), head, sign: () => new THREE.Sprite(), controls: { say: (t: string) => said.push(t), add() {}, means() {} }, sound() {}, note() {} } as object;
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
  return { f, kit, jumps, inside, own, said, head, merged, elsewhere, made, names, writer, ours, on: names.on,
    /** The last edit written down as this person's own. */
    mine: async () => (await ours()).filter((e) => !edits.some((x) => x.n === e.n)).at(-1)!,
    /** The other device draws, or takes its last stroke back. */
    draws: (...s: Omit<Stroke, "id">[]) => elsewhere({ edits: [...far.edits, ...s.map((s, i) => ({ ...s, id: (far.edits.at(-1)?.id ?? 0) + 1 + i }))] }),
    /** The other device opens what this one did. */
    async hears() { const got = await merged(); theirs.take(far, got.recipe, got.made, got.edits, got.told); far = got.recipe; },
    undoes: () => elsewhere({ edits: far.edits.slice(0, -1) }),
    /** This person draws, by the way a finished stroke goes. */
    async draw(s: Omit<Stroke, "id">) {
      const id = Math.max(0, ...f.world().edits.map((e) => e.id), ...inside.displayed.history.map((e) => e.id), inside.lastStrokeId) + 1;
      inside.lastStrokeId = id;
      await inside.finishStroke({ s: { ...s, id }, remaining: 1e9, hand: "mouse", pull: 1 });
    },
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

it.each([["arrives", false], ["is taken away again", true]] as const)("a river that %s while somebody tries the world: crates stand on the ground as it is then", async (_, goes) => {
  const { f, inside, elsewhere, takes, all } = await pair(), start = f.recipe().studio!;
  const { mechanics } = inside as unknown as { mechanics: { tick(...a: unknown[]): void; ground(boxes: number[][]): void } }, games = new Set<unknown>();
  vi.spyOn(mechanics, "tick").mockImplementation((...a) => { games.add(a[2]); });
  const at = AWAY.map((v) => v * 1000) as [number, number];
  const cut = async () => { elsewhere({ studio: { ...start, marks: [river(...AWAY)] as unknown as Marks } }); expect(await takes()).toBeUndefined(); };
  if (goes) await cut();
  const told: boolean[] = [], drawn = vi.spyOn(f as unknown as { draw(): void }, "draw");
  const ground = vi.spyOn(mechanics, "ground").mockImplementation((boxes) => void told.push(boxes.some(([a, b, c, d]) => a <= at[0] && c >= at[0] && b <= at[1] && d >= at[1])));
  Object.assign(f, { exploring: true });
  const turn = () => (inside as unknown as { updateEffects(dt: number): void }).updateEffects(0.01);
  turn();
  if (goes) { elsewhere({ studio: { ...start, marks: [] as unknown as Marks } }); expect(await takes()).toBeUndefined(); }
  else await cut();
  turn(); all();
  // Told once, of that spot, when the new ground is on screen: that is what they are laid on.
  expect([told, drawn.mock.invocationCallOrder.at(-1)! < (ground.mock.invocationCallOrder[0] ?? 0), f.blockout.water.waterLevel(...at), games.size]).toEqual([[true], true, goes ? -Infinity : 4000, 1]);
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

/** Something of their own that takes longer than what comes meanwhile: the ground's workers answer late. */
const slowly = async <T>(f: object, start: () => T): Promise<T> => {
  const { jobs } = f as unknown as { jobs: { run(...a: unknown[]): Promise<unknown> } }, was = jobs.run.bind(jobs);
  jobs.run = async (...a) => { const got = await was(...a); await new Promise((go) => setTimeout(go, 400)); return got; };
  const begun = start();
  jobs.run = was;
  return begun;
};
it.each([["a hill that comes with a lamp", AWAY, false], ["the hill at their feet that they ask for", FEET, true]] as const)("a river of their own is being cut: %s isn't lost under it, here or for anybody", async (_, at, pressed) => {
  const { f, inside, elsewhere, draws, takes, merged, same, all, shown, mine } = await pair({ headset: true });
  const flat = shown(at), start = f.recipe().studio!;
  let own: Promise<void> | undefined;
  const cuts = () => { own ??= slowly(f, () => f.change({ ...f.recipe().studio!, marks: [river(-20, 20)] as unknown as Marks })) as unknown as Promise<void>; };
  draws(hill(...at));
  if (pressed) {
    expect(await takes()).toBeUndefined();
    cuts();
    await f.bring(true);
  } else {
    elsewhere({ studio: { ...start, lights: [lamp(1000), lamp(3000)] } });
    const page = inside as unknown as { bringNow(pressed: boolean): Promise<void> }, was = page.bringNow.bind(f);
    page.bringNow = (p) => { cuts(); return was(p); };
    expect(await takes()).toBeUndefined();
  }
  await own;
  await soon(() => f.ready);
  expect([(await merged()).recipe.edits.length, f.world().edits.length, f.recipe().studio!.marks?.length]).toEqual([2, 2, 1]);
  expect((await mine()).steps.map((s) => [s[0], s[1]])).toEqual([["add", "mark"]]);
  await soon(() => !f.holds && shown(at) > flat + 1);
  await same(); all();
}, 30_000);

it("under a roof, their own stroke waits until they step aside; a second one there where others' ground waits, too, waits behind it and nothing freezes", async () => {
  const { f, draws, draw, takes, walk, same, all, said, shown } = await pair({ headset: true });
  const s = f.recipe().studio!, top = Math.round(shown(FEET) * 1000);
  await f.change({ ...s, blocks: [{ type: "floor", finish: "gray", x: FEET[0] * 1000, y: top + 2700, z: FEET[1] * 1000, w: 6000, d: 6000, h: 200, thickness: 200 }] as unknown as Studio["blocks"] });
  expect(f.recipe().studio!.blocks).toHaveLength(1);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(true);
  void draw(hill(...FEET));
  await soon(() => f.waitsAside);
  void draw(hill(...FEET));
  await new Promise((go) => setTimeout(go, 400));
  expect([f.transitioning, f.waitsAside]).toEqual([false, true]);
  expect(said.some((t) => /Step aside/.test(t))).toBe(true);
  walk(AWAY);
  await soon(() => f.ready && !f.holds);
  expect(f.recipe().edits).toHaveLength(4);
  await same(); all();
  await f.undo(); await f.undo();
  expect(f.recipe().edits).toHaveLength(2);
  await same();
}, 30_000);
it("with a builder there one's own Undo and Redo keep what is chosen: what stood still, what they move, and nothing in place of what goes", async () => {
  const { Draft } = await import("../src/studio-model.js"), { putModel } = await import("../src/studio-assets.js"), d = new Draft();
  d.add("Box");
  const { f, same } = await pair(), b = f.blockout, install = vi.spyOn(f as never as { installLanding(): Generator }, "installLanding");
  const things = (...xs: number[]) => xs.reduce<Studio["models"]>((m, x) => putModel(m, d.model, { x, y: 4000, z: 9000, yaw: 0, scale: 100 }), undefined);
  const landing = (f.landing = new Landing(f.landingSite()));
  const page = f.workshopPage(), at = () => [b.selectedLight?.x, f.fx.pose?.x], choose = (index: number) => { b.pick = { light: true, index }; f.fx.poseIndex = index; };
  const has = (...xs: number[]) => page.take({ ...f.recipe().studio!, lights: xs.map(lamp), models: things(...xs) }, { name: "Claude", kind: "agent" });
  expect(await has(1000, 3000, 5000)).toBeUndefined();
  expect(await has(3000, 5000)).toBeUndefined();
  choose(1);
  await f.undo();
  expect(at()).toEqual([5000, 5000]);
  await f.redo();
  expect(at()).toEqual([5000, 5000]);
  // An agent leaves alone what is chosen.
  b.pick = null;
  f.fx.poseIndex = -1;
  expect(await has(3000, 6000)).toBeUndefined();
  choose(1);
  await f.undo();
  expect(at()).toEqual([5000, 5000]);
  await f.redo();
  expect(at()).toEqual([6000, 6000]);
  await f.undo();
  await f.undo();
  choose(0);
  await f.redo();
  expect([b.pick, f.fx.poseIndex]).toEqual([null, -1]);
  expect(install).toHaveBeenCalledTimes(10);
  await same();
  landing.end();
}, 30_000);

it("own work that was begun without them never takes others' strokes away, however it comes to overlap", async () => {
  const { f, inside, draws, takes, merged, same, said } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const own = slowly(f, () => f.change({ ...f.recipe().studio!, marks: [river(-20, 20)] as unknown as Marks }));
  const page = inside as unknown as { brings?: object; schedule(history: Stroke[]): Promise<void>; displayed: { history: Stroke[] } };
  page.brings = { pressed: true };
  await page.schedule(page.displayed.history);
  await own;
  expect([(await merged()).recipe.edits.length, f.recipe().edits.length, f.recipe().studio!.marks?.length ?? 0]).toEqual([2, 2, 0]);
  expect(said.at(-1)).toBe("The world changed meanwhile. Try again.");
  await same();
}, 30_000);

it("both drew at the same moment and one hill waits: what is built elsewhere still comes in, with nothing opened again", async () => {
  const { f, elsewhere, draws, draw, takes, same } = await pair({ headset: true });
  await draw(hill(-20, 20));
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(true);
  for (const x of [3000, 5000]) {
    elsewhere({ studio: { ...f.recipe().studio, lights: [lamp(1000), lamp(x)] } });
    expect(await takes()).toBeUndefined();
    expect(f.recipe().studio!.lights.map((l) => l.x)).toEqual([1000, x]);
    await same();
    await draw(hill(-20, x / 1000));
    await same();
  }
}, 30_000);

it("an arrival that fails in the middle leaves what waited before it", async () => {
  const { f, elsewhere, draws, takes, same } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const root = f.root, words = recipeText(f.world());
  elsewhere({ studio: { ...f.recipe().studio, lights: [lamp(1000), lamp(3000)] } });
  vi.spyOn(f.blockout, "apply").mockImplementationOnce(() => { throw Error("No more memory."); });
  await expect(takes()).rejects.toThrow("No more memory.");
  expect([f.holds, f.root, recipeText(f.world()) === words]).toEqual([true, root, true]);
  expect(device.getItem(f.prefix + "last")).toBe(root);
  void same;
}, 30_000);

it("one line of what waits, however often more arrives, and the moment in a menu still brings it", async () => {
  const { f, kit, said, draws, takes, shown, all } = await pair({ headset: true });
  const flat = shown(FEET);
  let open = false;
  Object.assign(kit, { editingBlocked: () => open });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const more = async (n: number) => { for (let i = 0; i < n; i++) { await new Promise((go) => setTimeout(go, 600)); if (!f.holds) return; draws(hill(-20 + i, -20 + 4 * (n % 3), 100)); expect(await takes()).toBeUndefined(); } };
  await more(6);
  expect([shown(FEET), said.filter((t) => /changed the ground here/.test(t)).length]).toEqual([flat, 1]);
  open = true;
  await more(5);
  expect(shown(FEET)).toBeGreaterThan(flat + 1);
  all();
}, 30_000);

it("Show it says why when it can't: under a roof, and while an agent builds, and then it comes by itself", async () => {
  const { f, elsewhere, draws, undoes, takes, said, shown, walk, all } = await pair({ headset: true });
  const s = f.recipe().studio!, top = Math.round(shown(FEET) * 1000);
  await f.change({ ...s, blocks: [{ type: "floor", finish: "gray", x: FEET[0] * 1000, y: top + 2700, z: FEET[1] * 1000, w: 6000, d: 6000, h: 200, thickness: 200 }] as unknown as Studio["blocks"] });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  await f.show();
  expect([f.holds, said.at(-1)]).toEqual([true, "The ground would push you into what is above you. Step aside and it shows."]);
  undoes();
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(false);
  elsewhere({ studio: { ...s, marks: [river(...FEET)] as unknown as Marks } });
  expect(await takes()).toBeUndefined();
  f.landing = new Landing(f.landingSite()) as never;
  await f.show();
  expect([f.holds, said.at(-1)]).toEqual([true, "Something is being built for you here. This shows once that is done."]);
  walk([20, -5]);
  await new Promise((go) => setTimeout(go, 700));
  expect(f.holds).toBe(true);
  f.landing!.end(); f.landing = undefined;
  await soon(() => !f.holds);
  all();
}, 30_000);

it("once others' strokes are written down, leaving costs nothing", async () => {
  const { f, draws, takes } = await pair({ headset: true });
  f.unkept = false;
  draws(hill(...FEET), hill(...AWAY));
  expect(await takes()).toBeUndefined();
  expect([f.holds, f.unkept]).toEqual([true, false]);
}, 30_000);

it("what a test builds isn't written down either while something waits, and goes again with it", async () => {
  const { f, own, draws, takes, same } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const root = f.root, last = () => device.getItem(f.prefix + "last"), was = f.recipe().studio!, wrote = own.length;
  const landing = f.landing = new Landing(f.landingSite()) as never as InstanceType<typeof Landing>;
  landing.keeps = false;
  expect(await landing.land({ ...was, lights: [...was.lights, lamp(3000)] }, true)).toBeUndefined();
  expect([f.recipe().studio!.lights.length, f.world().edits.length, last(), own.length]).toEqual([2, 2, root, wrote]);
  await f.undo();
  expect(f.recipe().studio!.lights).toHaveLength(1);
  landing.end(); f.landing = undefined;
  await same();
  expect(f.root).toBe(root);
}, 30_000);

it("the headset is taken off as it gets dark: no black pictures when it is on again", async () => {
  const { f, draws, takes, all } = await pair({ headset: true });
  draws(hill(...FEET, 2000));
  expect(await takes()).toBeUndefined();
  const began = vi.spyOn(f.dark, "begin"), tick = vi.spyOn(f.dark, "tick").mockImplementation(() => {});
  await f.bring(true);
  expect(began).toHaveBeenCalledTimes(1);
  tick.mockRestore();
  const seen: number[] = [];
  for (let i = 0; i < 20; i++) { f.dark.tick(0.03); seen.push(f.dark.alpha); }
  expect(Math.max(...seen)).toBe(0);
  all();
}, 30_000);

it("an agent builds while something waits: nothing can be saved under a hash of another world", async () => {
  const { f, draws, takes, same } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const was = f.recipe().studio!, saves: [string, string][] = [];
  const landing = f.landing = new Landing(f.landingSite()) as never as InstanceType<typeof Landing>;
  let looks = true;
  const look = () => { if (f.ready) { const { root, recipe } = f.snapshot(); if (saves.at(-1)?.[0] !== root || saves.at(-1)![1] !== recipeText(recipe)) saves.push([root, recipeText(recipe)]); } if (looks) setImmediate(look); };
  look();
  expect(await landing.land({ ...was, lights: [...was.lights, lamp(3000)] }, true)).toBeUndefined();
  await new Promise((go) => setTimeout(go, 50));
  looks = false;
  expect(saves).toHaveLength(2);
  for (const [root, text] of saves) expect(root).toBe(await sha256Hex(text));
  landing.end(); f.landing = undefined;
  await same();
}, 30_000);

it.each(["a stroke", "a lamp", "a lamp of an agent"])("%s that fits on screen but not with what waits is refused, and the world still opens", async (what) => {
  const { f, draws, draw, takes, same, said } = await pair({ headset: true });
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const real = TextEncoder.prototype.encode, words = recipeText(f.world()), was = f.recipe().studio!;
  // As if the world with all of it were just over 1 MiB, and without what waits just below.
  const full = vi.spyOn(TextEncoder.prototype, "encode").mockImplementation(function (this: TextEncoder, t?: string) {
    const got = real.call(this, t);
    return t && t.length > words.length && t.includes(`[${FEET[0] * 1000},4000,${FEET[1] * 1000}]`) ? { length: 1024 * 1024 } as never : got;
  });
  let why: unknown;
  if (what === "a stroke") await draw(hill(-20, 20));
  else if (what === "a lamp") await f.change({ ...was, lights: [...was.lights, lamp(3000)] });
  else {
    const landing = new Landing(f.landingSite());
    f.landing = landing as never;
    why = await landing.land({ ...was, lights: [...was.lights, lamp(3000)] }, true);
    landing.end(); f.landing = undefined;
  }
  full.mockRestore();
  expect(why ?? said.at(-1)).toMatch(/below 1 MiB/);
  expect(recipeText(f.world())).toBe(words);
  await same();
}, 30_000);

it("a stroke counts what waits against the sculpting there is room for, and the sign at the edge counts every stroke", async () => {
  const { f, kit, draws, takes } = await pair({ headset: true });
  draws(hill(...FEET), hill(...FEET));
  expect(await takes()).toBeUndefined();
  const signs: string[] = [];
  Object.assign(kit, { sign: (_: string, words: string) => (signs.push(words), new THREE.Sprite()) });
  f.updateSign();
  expect(signs.at(-1)).toMatch(/\(3 strokes\)$/);
  f.setMode("add");
  expect(f.begin(new THREE.Vector3(-20, 4, 20), "mouse" as never)).toBe(true);
  const { stroke } = f as unknown as { stroke: { remaining: number } };
  expect(stroke.remaining).toBe(SCULPT_BUDGET - countWork(f.world()));
}, 30_000);

it.each(["an effect", "a place to arrive"])("%s of their own, put where a hill waits: it stays through the hill, and Undo takes back only that", async (what) => {
  const { f, draws, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET), was = f.recipe().studio!;
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  const x = FEET[0] * 1000, z = FEET[1] * 1000, own = what === "an effect" ? { effects: [{ ...site("Emitter"), x, y: Math.round(flat * 1000), z }] } : { entities: [{ ...defaultEntrance, x, z }] };
  await f.change({ ...was, ...own } as Studio);
  const has = () => (what === "an effect" ? f.recipe().studio!.effects?.length ?? 0 : f.recipe().studio!.entities?.some((e) => e.x === x) ? 1 : 0);
  expect([has(), f.holds]).toEqual([1, true]);
  await same();
  await f.bring(true);
  expect([has(), shown(FEET) > flat + 1]).toEqual([1, true]);
  await same(); all();
  await f.undo();
  expect([has(), f.recipe().edits.length, shown(FEET) > flat + 1]).toEqual([0, 2, true]);
  await same();
  await f.redo();
  expect(has()).toBe(1);
  await same(); all();
}, 30_000);

it("two tabs of one world: what waits in the first is in the second, and what either does is kept", async () => {
  const { f, kit, draws, draw, takes, merged, shown, walk, made, on } = await pair({ headset: true });
  const flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  // The second tab opens it from this device, as My Worlds does.
  const got = await merged(), second = new Forge({ ...kit, scene: new THREE.Scene(), head: new THREE.Vector3(AWAY[0], 1.6, AWAY[1]) } as never, got.recipe), other = second as unknown as Inside, writer = new Writer();
  await second.build();
  const names = await Lasting.open(got.recipe, got.made, YOU, true);
  writer.goOn(names, null, world, on, made, got.edits, new Set(got.edits.map((e) => e.n)));
  second.beside = (r, by) => writer.change(r, null, world, by);
  expect(second.recipe().edits).toHaveLength(2);
  const draws2 = async (s: Omit<Stroke, "id">) => { const id = second.world().edits.at(-1)!.id + 1; other.lastStrokeId = id; await other.finishStroke({ s: { ...s, id }, remaining: 1e9, hand: "mouse", pull: 1 }); };
  await draws2(hill(20, -20));
  expect((await merged()).recipe.edits).toHaveLength(3);
  const last = device.getItem(second.prefix + "last");
  // It lands in the first: that is no change of the world, and what the second wrote last stays the last.
  walk([20, 0]);
  await soon(() => shown(FEET) > flat + 1);
  expect(device.getItem(f.prefix + "last")).toBe(last);
  // Both go on.
  await Promise.all([draw(hill(-20, 20)), draws2(hill(-20, 0))]);
  expect((await merged()).recipe.edits).toHaveLength(5);
  // And each takes in what the other did.
  while (landsOn(f.world(), (await merged()).recipe)) expect(await takes()).toBeUndefined();
  expect(f.world().edits).toHaveLength(5);
  await f.undo();
  expect((await merged()).recipe.edits).toHaveLength(4);
  expect(f.world().edits.some((s) => s.pointsMm[0]![0] === -20000 && s.pointsMm[0]![2] === 0)).toBe(true);
}, 60_000);

it("nor does it freeze where the first of the two begins to wait only while the second is being finished", async () => {
  const { f, draws, draw, takes, walk, same, all, shown } = await pair({ headset: true, at: AWAY });
  const s = f.recipe().studio!, top = Math.round(shown(FEET) * 1000);
  await f.change({ ...s, blocks: [{ type: "floor", finish: "gray", x: FEET[0] * 1000, y: top + 2700, z: FEET[1] * 1000, w: 6000, d: 6000, h: 200, thickness: 200 }] as unknown as Studio["blocks"] });
  await draw(hill(-20, 20)); await draw(hill(...FEET));
  await f.undo(); await f.undo();
  walk(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(f.holds).toBe(true);
  // Redo of the far one takes a while. The one at their feet stands behind it, and now they draw there.
  const { jobs } = f as unknown as { jobs: { prepare(...a: unknown[]): Promise<unknown> } }, was = jobs.prepare.bind(jobs);
  vi.spyOn(jobs, "prepare").mockImplementationOnce(async (...a) => { const got = await was(...a); await new Promise((go) => setTimeout(go, 200)); return got; });
  void f.redo(); void f.redo();
  void draw(hill(FEET[0], FEET[1], 600));
  await soon(() => f.waitsAside);
  await new Promise((go) => setTimeout(go, 300));
  expect([f.transitioning, f.waitsAside]).toEqual([false, true]);
  walk(AWAY);
  await soon(() => f.ready && !f.holds);
  expect(f.recipe().edits).toHaveLength(5);
  await same(); all();
}, 30_000);

const ownEffect = (name: string, x: number, y = 4000, z = 0): Partial<Studio> => ({ paint: { ...original, effects: { own: [{ ...empty, id: 1, name }] } }, effects: [{ ...site("Emitter"), burst: "Smoke", own: 1, x, y, z }] });
it("an effect of the world's own, made and placed where a hill waits in a headset: both are there, and each Undo is one's own", async () => {
  const { f, elsewhere, draws, undoes, hears, takes, same, shown, all } = await pair({ headset: true });
  const flat = shown(FEET), was = f.recipe().studio!, x = FEET[0] * 1000, z = FEET[1] * 1000;
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  await f.change({ ...was, ...ownEffect("Blue", x, Math.round(flat * 1000), z) });
  const has = (r: Recipe) => [r.studio!.paint?.effects?.own?.length ?? 0, r.studio!.effects?.filter((e) => e.own).length ?? 0, r.edits.length];
  expect([f.holds, has(f.recipe()), has(f.world()), f.world().format]).toEqual([true, [1, 1, 1], [1, 1, 2], 48]);
  await same();
  // They take back the effect while the hill still waits, and make it again.
  await f.undo();
  expect([f.holds, has(f.world())]).toEqual([true, [0, 0, 2]]);
  await same();
  await f.redo();
  await same();
  // The other device has it by now, builds a lamp, and takes its hill back.
  await hears();
  elsewhere({ studio: { ...f.world().studio, lights: [lamp(1000), lamp(3000)] } });
  undoes();
  expect(await takes()).toBeUndefined();
  expect([f.holds, has(f.world()), f.world().studio!.lights.length, shown(FEET)]).toEqual([false, [1, 1, 1], 2, flat]);
  await same(); all();
  await f.undo();
  expect([has(f.world()), f.world().studio!.lights.length]).toEqual([[0, 0, 1], 2]);
  await same(); all();
  await f.redo();
  expect(has(f.world())).toEqual([1, 1, 1]);
  await same(); all();
}, 30_000);
it.each([[false, 1], [false, 2], [false, 3], [true, 1], [true, 2], [true, 3]])("two effects with one number, made at once: both there, each placed one with its own look, one Undo each (headset %s, %s)", async (headset) => {
  const { f, elsewhere, draws, hears, takes, same, all } = await pair({ headset });
  if (headset) draws(hill(...FEET));
  await f.change({ ...f.recipe().studio!, ...ownEffect("Mine", 5000) });
  await f.change({ ...f.recipe().studio!, effects: [...f.recipe().studio!.effects!, { ...site("Emitter"), burst: "Smoke", own: 1, x: 6000, y: 4000, z: 0 }] });
  elsewhere({ studio: { ...studio(), lights: [lamp(1000)], ...ownEffect("Theirs", 9000) } });
  const plays = (r: Recipe) => { const own = r.studio!.paint?.effects?.own ?? []; return [own.map((e) => e.name).sort(), Object.fromEntries((r.studio!.effects ?? []).map((e) => [e.x, own.find((o) => o.id === e.own)?.name]))]; };
  expect(await takes()).toBeUndefined();
  const both = [["Mine", "Theirs"], { 5000: "Mine", 6000: "Mine", 9000: "Theirs" }];
  expect([f.holds, plays(f.recipe()), plays(f.world())]).toEqual([headset, both, both]);
  await same();
  await f.undo();
  expect(plays(f.world())).toEqual([["Mine", "Theirs"], { 5000: "Mine", 9000: "Theirs" }]);
  await same();
  await f.undo();
  expect(plays(f.world())).toEqual([["Theirs"], { 9000: "Theirs" }]);
  await same();
  await f.redo(); await f.redo();
  expect(plays(f.world())).toEqual(both);
  await same(); if (!headset) all();
  await hears();
  elsewhere({ studio: { ...f.world().studio, lights: [lamp(1000), lamp(3000)] } });
  expect(await takes()).toBeUndefined();
  expect(plays(f.world())).toEqual(both);
  await same(); if (!headset) all();
}, 30_000);

/** "Take back what your other device did", as My Worlds does it. */
async function takesOut({ f, names }: Awaited<ReturnType<typeof pair>>) {
  const back = names.back(f.world());
  if (back?.is !== "goes") return back?.is;
  expect(await takeOut(f, names.without(back), back)).toBe(true);
  return [back.count, back.stay];
}
it("ground they drew goes back with the rest, in one step, and Undo brings all of it back", async () => {
  const it = await pair(), { f, draws, elsewhere, draw, takes, same, shown, all, names } = it, flat = shown([20, 20]);
  await draw(hill(-20, 20));
  draws(hill(20, 20), hill(20, -20));
  elsewhere({ studio: { ...studio(), lights: [lamp(1000), lamp(3000)] } });
  expect(await takes()).toBeUndefined();
  const high = shown([20, 20]);
  expect(high).toBeGreaterThan(flat + 0.5);
  expect(await takesOut(it)).toEqual([3, 0]);
  expect([shown([20, 20]), f.world().edits.length, f.world().studio!.lights.length]).toEqual([flat, 2, 1]);
  await same(); all();
  expect(names.back(f.world())).toBeUndefined();
  await f.undo();
  expect([shown([20, 20]), f.world().edits.length, f.world().studio!.lights.length]).toEqual([high, 4, 2]);
  await same(); all();
  await f.redo();
  expect([shown([20, 20]), f.world().edits.length]).toEqual([flat, 2]);
  await same(); all();
  // And their own hill is still a step of Undo.
  await f.undo(); await f.undo();
  expect(f.world().edits).toHaveLength(3);
  await same(); all();
}, 30_000);
it("ground that the person drew over since stays, and so does what something was put on", async () => {
  const it = await pair(), { f, draws, draw, takes, same, all } = it;
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), { ...lamp(20_000), z: -20_000 }] });
  draws(hill(20, 20), hill(20, -20), hill(-20, 20));
  expect(await takes()).toBeUndefined();
  await draw(hill(21, 21));
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, { ...lamp(-20_000), z: 20_000 }] });
  // The lamp that stood at the third one before it came doesn't hold it.
  expect(await takesOut(it)).toEqual([1, 2]);
  await same(); all();
}, 30_000);
it("a stroke of the person's that they took away comes back", async () => {
  const it = await pair(), { f, undoes, takes, same, shown, all } = it, high = shown([0, -20]);
  undoes();
  expect(await takes()).toBeUndefined();
  expect(shown([0, -20])).toBeLessThan(high - 0.5);
  expect(await takesOut(it)).toEqual([1, 0]);
  expect(shown([0, -20])).toBe(high);
  await same(); all();
  await f.undo();
  expect(f.world().edits).toHaveLength(0);
  await same(); all();
}, 30_000);
// Whose keeps the number is a matter of chance.
it.each([1, 2, 3, 4, 5, 6])("their effect goes, the person's with the same number stays; one of theirs that the person placed stays (%s)", async () => {
  const it = await pair(), { f, elsewhere, takes, same, all } = it;
  await f.change({ ...f.recipe().studio!, ...ownEffect("Mine", 5000) });
  elsewhere({ studio: { ...studio(), lights: [lamp(1000)], ...ownEffect("Theirs", 9000) } });
  const names = () => (f.world().studio!.paint?.effects?.own ?? []).map((e) => e.name).sort(), placed = () => (f.world().studio!.effects ?? []).map((e) => e.x).sort();
  expect(await takes()).toBeUndefined();
  expect(names()).toEqual(["Mine", "Theirs"]);
  expect(await takesOut(it)).toEqual([2, 0]);
  expect([names(), placed()]).toEqual([["Mine"], [5000]]);
  await same(); all();
  await f.undo();
  expect([names(), placed()]).toEqual([["Mine", "Theirs"], [5000, 9000]]);
  await same(); all();
  const id = f.world().studio!.paint!.effects!.own!.find((e) => e.name === "Theirs")!.id;
  await f.change({ ...f.recipe().studio!, effects: [...f.recipe().studio!.effects!, { ...site("Emitter"), burst: "Smoke", own: id, x: 7000, y: 4000, z: 0 }] });
  expect(await takesOut(it)).toEqual([1, 1]);
  expect([names(), placed()]).toEqual([["Mine", "Theirs"], [5000, 7000]]);
  await same(); all();
}, 30_000);

it("somebody in a headset on a hill of theirs takes it back: down in the dark, and never inside the ground", async () => {
  const it = await pair({ headset: true }), { f, draws, takes, same, shown, all, jumps } = it, flat = shown(FEET);
  draws(hill(...FEET));
  expect(await takes()).toBeUndefined();
  expect(await f.show()).not.toBe(false);
  expect(shown(FEET)).toBeGreaterThan(flat + 0.5);
  await soon(() => jumps.length > 0 && f.dark.alpha === 0);
  jumps.length = 0;
  expect(await takesOut(it)).toEqual([1, 0]);
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 5));
  expect(shown(FEET)).toBe(flat);
  expect(f.groundOffset).toBeCloseTo(flat, 1);
  expect(jumps.map((j) => [j.by < 0, j.dark])).toEqual([[true, 1]]);
  // And up again by their Undo, on top of it.
  jumps.length = 0;
  // The ground is in the scene from here on, and pictures are drawn while the device writes it down.
  const feet: number[] = [], becomes = f.pen.becomes.bind(f.pen);
  f.pen.becomes = (...a: Parameters<typeof becomes>) => { feet.push(f.groundOffset); return becomes(...a); };
  await f.undo();
  await new Promise((r) => setTimeout(r, 200));
  expect(feet).toHaveLength(1);
  expect(feet[0]).toBeCloseTo(shown(FEET), 1);
  expect([jumps.map((j) => [j.by > 0, j.dark]), shown(FEET) > flat + 0.5]).toEqual([[[true, 1]], true]);
  expect(f.groundOffset).toBeCloseTo(shown(FEET), 1);
  await same(); all();
}, 30_000);
it.each([true, false])("somebody in a cave stays in it when they take ground back somewhere else (headset: %s)", async (headset) => {
  const ball = (op: "add" | "dig", radiusMm: number) => ({ op, radiusMm, pointsMm: [[20_000, 1500, 20_000]] }) as unknown as ReturnType<typeof hill>;
  const it = await pair({ headset, before: [hill(0, -20), ball("add", 6000), ball("dig", 2000)] }), { f, draws, takes, same, all, jumps } = it;
  const floor = f.footing(f.recipe(), ...FEET, 1.5)!;
  expect(f.footing(f.recipe(), ...FEET, 20)! - floor).toBeGreaterThan(4);
  f.groundOffset = floor;
  f.follow(new THREE.Vector3(FEET[0], 1.6, FEET[1]), 0);
  await new Promise((r) => setTimeout(r, 20));
  draws(hill(...AWAY));
  expect(await takes()).toBeUndefined();
  expect(f.groundOffset).toBeCloseTo(floor, 2);
  jumps.length = 0;
  expect(await takesOut(it)).toEqual([1, 0]);
  await new Promise((r) => setTimeout(r, 100));
  expect(f.groundOffset).toBeCloseTo(floor, 2);
  await f.undo();
  await new Promise((r) => setTimeout(r, 100));
  expect(f.groundOffset).toBeCloseTo(floor, 2);
  expect(jumps).toEqual([]);
  await same(); all();

}, 30_000);

// An agent builds here while something of others' waits near the person's feet, or while the person goes on themself.
const CLAUDE = { name: "Claude", kind: "agent" } as const;
type Pair = Awaited<ReturnType<typeof pair>>;
/** Who made each lamp, and each stroke by where it is, as any device reads it. The world has to open for that. */
async function makers({ merged }: Pair) {
  const { recipe, made } = await merged(), names = (await Lasting.open(recipe, made, YOU)).names, by = (p: object) => names.authors.get(names.of(p)!.split("-")[0]!)?.name;
  return Object.fromEntries([...recipe.studio!.lights.map((l) => [l.x, by(l)]), ...recipe.edits.map((s) => [s.pointsMm[0]!.join(), by(s)])]) as Record<string, string | undefined>;
}
/** As `workshop.ts` puts in what an agent built. `little`: a little in each picture, with a builder there. */
function guest({ f }: Pair, little: boolean) {
  const landing = little ? (f.landing = new Landing(f.landingSite()) as never as InstanceType<typeof Landing>) : undefined, page = f.workshopPage();
  return { landing, builds: (x: number) => page.take({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(x)] }, CLAUDE), leaves() { landing?.end(); f.landing = undefined; } };
}
const ways = [[false, false], [false, true], [true, false], [true, true]] as const;
it.each(ways)("what an agent builds while another device's river waits is the agent's, and the world opens (a little at a time: %s, the person built before: %s)", async (little, before) => {
  const it = await pair({ headset: true }), { f, elsewhere, takes, same } = it, start = f.recipe().studio!;
  if (before) await f.change({ ...start, lights: [lamp(1000), lamp(-7000)] });
  elsewhere({ studio: { ...start, marks: [river(...FEET)] as unknown as Marks } });
  expect(await takes()).toBeUndefined();
  expect([f.recipe().studio!.marks?.length ?? 0, f.world().studio!.marks!.length]).toEqual([0, 1]);
  const claude = guest(it, little);
  expect(await claude.builds(3000)).toBeUndefined();
  expect(await makers(it)).toMatchObject({ 3000: "Claude", ...(before ? { [-7000]: "You" } : {}) });
  await same();
  // Another one of its own, one of the person's, and a stroke: each is its maker's.
  expect(await claude.builds(5000)).toBeUndefined();
  claude.leaves();
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(7000)] });
  await it.draw(hill(-20, 20));
  expect(await makers(it)).toMatchObject({ 3000: "Claude", 5000: "Claude", 7000: "You", "-20000,4000,20000": "You" });
  await same();
  // The person's Undo takes back what they and the agent built, step by step, and it stays the maker's when it comes again.
  for (let i = 0; i < 3; i++) await f.undo();
  expect(f.world().studio!.lights.map((l) => l.x)).not.toContain(5000);
  await same();
  await f.redo();
  expect(await makers(it)).toMatchObject({ 3000: "Claude", 5000: "Claude" });
  await same();
}, 30_000);
it.each([["draws", true], ["draws", false], ["builds", true], ["builds", false]] as const)("the person %s before what an agent built is written down (something waits: %s): each has their own", async (what, waits) => {
  const it = await pair({ headset: true }), { f, elsewhere, takes, same } = it, start = f.recipe().studio!;
  if (waits) { elsewhere({ studio: { ...start, marks: [river(...FEET)] as unknown as Marks } }); expect(await takes()).toBeUndefined(); }
  const claude = guest(it, true), site = (claude.landing as unknown as { site: { write(root: string, text: string): Promise<void> } }).site, write = site.write.bind(site);
  let own: Promise<unknown> | undefined;
  // It stands, and the device has nothing of it yet.
  site.write = async (root, text) => {
    own = what === "draws" ? it.draw(hill(-20, 20)) : f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(7000)] });
    await new Promise((go) => setTimeout(go, 30));
    await write(root, text);
  };
  expect(await claude.builds(3000)).toBeUndefined();
  await own;
  claude.leaves();
  await soon(() => f.ready);
  const all = await makers(it);
  expect(all).toMatchObject({ 3000: "Claude" });
  if (what === "draws") expect(all["-20000,4000,20000"]).toBe("You");
  else if (f.world().studio!.lights.some((l) => l.x === 7000)) expect(all[7000]).toBe("You");
  else expect(waits).toBe(true);
  await same();
}, 30_000);
it.each(["the hash", "the device", "a picture"])("%s fails while an agent's change is put in and something waits: the page goes on, and nothing is saved under another world's hash", async (what) => {
  const it = await pair({ headset: true }), { f, elsewhere, takes, same, said } = it, start = f.recipe().studio!;
  elsewhere({ studio: { ...start, marks: [river(...FEET)] as unknown as Marks } });
  expect(await takes()).toBeUndefined();
  const claude = guest(it, true), before = f.root, words = recipeText(f.world());
  if (what === "the hash") {
    const real = crypto.subtle.digest.bind(crypto.subtle);
    vi.spyOn(crypto.subtle, "digest").mockImplementation((a, data) => (f.world() !== null && recipeText(f.world()) !== words ? Promise.reject(Error("no hash")) : real(a, data)));
  } else if (what === "the device") large.refuse = () => true;
  else (f as unknown as { note(): void }).note = () => { if (recipeText(f.world()) !== words) throw Error("no picture"); };
  await claude.builds(3000).catch(() => {});
  claude.leaves();
  expect(f.world().studio!.lights).toHaveLength(2);
  expect(f.ready).toBe(true);
  if (what === "the device") expect(await sha256Hex(recipeText(f.world()))).toBe(f.root);
  else { expect(f.root).not.toBe(before); expect(() => f.snapshot()).toThrow(); }
  vi.restoreAllMocks(); large.refuse = () => false; delete (f as unknown as { note?: unknown }).note;
  // The next change has all of it, and what waits still comes.
  await it.draw(hill(-20, 20));
  await same();
  expect(await makers(it)).toMatchObject({ 3000: "Claude", "-20000,4000,20000": "You" });
  await f.show();
  expect([f.recipe().studio!.marks?.length, said.filter((t) => /isn't ready|current edit/.test(t))]).toEqual([1, []]);
  await same(); it.all();
}, 30_000);
it.each([[true, true], [false, true], [true, false], [false, false]])("the person's Undo is the person's while an agent builds (something waits: %s, pressed first: %s)", async (waits, first) => {
  const it = await pair({ headset: true }), { f, elsewhere, takes, same, ours } = it, start = f.recipe().studio!;
  await f.change({ ...start, lights: [lamp(1000), lamp(-7000)] });
  if (waits) { elsewhere({ studio: { ...start, marks: [river(...FEET)] as unknown as Marks } }); expect(await takes()).toBeUndefined(); }
  const claude = guest(it, true);
  await Promise.all(first ? [f.undo(), claude.builds(3000)] : [claude.builds(3000), f.undo()]);
  expect(f.world().studio!.lights.map((l) => l.x)).not.toContain(-7000);
  const took = (await ours()).filter((e) => e.steps.some(([op, what, , c]) => op === "cut" && what === "light" && (c as { x: number }).x === -7000));
  expect(took.map((e) => e.who!.kind)).toEqual(["person"]);
  claude.leaves();
  await same();
}, 30_000);
it.each([true, false])("something else arrives before what an agent built is written down: it stays the agent's (a version was made, too: %s)", async (saves) => {
  const it = await pair(), { f, elsewhere, takes, same, writer, names } = it, start = f.recipe().studio!, claude = guest(it, true);
  const site = (claude.landing as unknown as { site: { write(root: string, text: string): Promise<void> } }).site, write = site.write.bind(site), got: string[] = [];
  site.write = async (root, text) => {
    if (saves) {
      // As `snapshot` in worlds.ts.
      f.tellBuilt();
      const { recipe } = f.snapshot(), made = writer.table(names, recipe, world)!;
      got.push(...(await Lasting.open(recipe, made, YOU).then((l) => recipe.studio!.lights.map((p) => l.names.authors.get(l.names.of(p)!.split("-")[0]!)!.name))));
    }
    claude.leaves();
    elsewhere({ studio: { ...start, lights: [lamp(1000), lamp(-9000)] } });
    expect(await takes()).toBeDefined();
    await write(root, text);
  };
  expect(await claude.builds(3000)).toBeUndefined();
  expect(got).toEqual(saves ? ["Here before", "Claude"] : []);
  expect(await takes()).toBeUndefined();
  expect(await makers(it)).toMatchObject({ 3000: "Claude", [-9000]: "You" });
  await same(); it.all();
}, 30_000);

// What is chosen by hand is kept as a place in a list. Delete takes what stands there.
it.each([["with nothing else", {}], ["with other light", { sky: 0x223344 }]] as const)("another device deletes an earlier piece, %s: what the person has chosen stays chosen", async (_, more) => {
  const it = await pair(), { f, elsewhere, hears, takes, same, all } = it, b = f.blockout, spark = (x: number) => ({ ...site("Emitter"), burst: "Smoke", x, y: 4000, z: 0 });
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), lamp(3000), lamp(5000)], effects: [spark(1000), spark(3000), spark(5000)], marks: [river(-20, -20), river(20, -10), river(-20, 20)] as unknown as Marks });
  await hears();
  b.pick = { light: true, index: 1 };
  f.fx.selected = 1;
  b.pickedRock = { mark: 1, id: 3, x: 0, z: 0, scale: 100 };
  const now = f.world().studio!;
  elsewhere({ studio: { ...now, ...more, lights: now.lights.slice(1), effects: now.effects!.slice(1), marks: now.marks!.slice(1) } });
  expect(await takes()).toBeUndefined();
  expect([b.pick?.index, b.selectedLight?.x, f.fx.selected, f.fx.list[f.fx.selected]?.x, b.pickedRock?.mark]).toEqual([0, 3000, 0, 3000, 0]);
  await same(); all();
  // The chosen effect goes, and with it the river of that rock: nothing is chosen, and not the next one.
  await hears();
  const then = f.world().studio!;
  elsewhere({ studio: { ...then, effects: then.effects!.slice(1), marks: then.marks!.slice(1) } });
  expect(await takes()).toBeUndefined();
  expect([b.selectedLight?.x, f.fx.selected, b.pickedRock]).toEqual([3000, -1, undefined]);
  await same(); all();
}, 30_000);
it("an agent deletes an earlier piece: the effect and the rock the person has chosen stay chosen", async () => {
  const it = await pair(), { f, same } = it, b = f.blockout, spark = (x: number) => ({ ...site("Emitter"), burst: "Smoke", x, y: 4000, z: 0 });
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), lamp(3000)], effects: [spark(1000), spark(3000), spark(5000)], marks: [river(-20, -20), river(20, -10)] as unknown as Marks });
  b.pick = { light: true, index: 1 };
  f.fx.selected = 1;
  b.pickedRock = { mark: 1, id: 3, x: 0, z: 0, scale: 100 };
  const now = f.recipe().studio!;
  expect(await f.workshopPage().take({ ...now, lights: now.lights.slice(1), effects: now.effects!.slice(1), marks: now.marks!.slice(1) }, CLAUDE)).toBeUndefined();
  expect([b.selectedLight?.x, f.fx.list[f.fx.selected]?.x, b.pickedRock?.mark]).toEqual([3000, 3000, 0]);
  await same();
}, 30_000);
it.each([["another device", false], ["an agent", false], ["an agent", true]] as const)("%s deletes a lamp and a thing before the chosen ones (a builder is there: %s): those stay chosen, and none is once they go", async (who, little) => {
  const { Draft } = await import("../src/studio-model.js"), { putModel } = await import("../src/studio-assets.js"), d = new Draft();
  d.add("Box");
  const it = await pair(), { f, elsewhere, hears, takes, same } = it, b = f.blockout, things = (...xs: number[]) => xs.reduce<Studio["models"]>((m, x) => putModel(m, d.model, { x, y: 4000, z: 9000, yaw: 0, scale: 100 }), undefined);
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), lamp(3000), lamp(5000)], models: things(1000, 3000, 5000) });
  await hears();
  b.pick = { light: true, index: 1 };
  f.fx.poseIndex = 1;
  const claude = guest(it, little), next = async (s: Partial<Studio>) => {
    const studio = { ...f.recipe().studio!, ...s };
    if (who === "an agent") return f.workshopPage().take(studio, CLAUDE);
    elsewhere({ studio });
    return takes();
  };
  expect(await next({ lights: [lamp(3000), lamp(5000)], models: things(3000, 5000) })).toBeUndefined();
  expect([b.selectedLight?.x, f.fx.pose?.x]).toEqual([3000, 3000]);
  await same();
  if (who === "an agent" && !little) {
    expect(await next({ lights: [lamp(5000)], models: things(5000) })).toBeUndefined();
    expect([b.pick, f.fx.poseIndex]).toEqual([null, -1]);
    await same();
  }
  claude.leaves();
}, 30_000);
it("taking back what another device put in leaves chosen what the person has chosen", async () => {
  const it = await pair(), { f, elsewhere, takes, same, all } = it, b = f.blockout;
  elsewhere({ studio: { ...f.world().studio!, lights: [lamp(1000), lamp(3000)] } });
  expect(await takes()).toBeUndefined();
  await f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(5000), lamp(7000)] });
  b.pick = { light: true, index: 2 };
  expect(b.selectedLight?.x).toBe(5000);
  expect(await takesOut(it)).toEqual([1, 0]);
  expect([f.world().studio!.lights.map((l) => l.x), b.selectedLight?.x]).toEqual([[1000, 5000, 7000], 5000]);
  await same(); all();
}, 30_000);
it("what the person chooses while an agent's change is being worked out stays chosen", async () => {
  const it = await pair(), { f, same } = it, b = f.blockout;
  await f.change({ ...f.recipe().studio!, lights: [lamp(1000), lamp(3000), lamp(5000)] });
  b.pick = { light: true, index: 1 };
  // Other light, too: it goes in the usual way.
  const building = f.workshopPage().take({ ...f.recipe().studio!, sky: 0x223344, lights: [lamp(3000), lamp(5000)] }, CLAUDE);
  b.pick = { light: true, index: 2 };
  expect(await building).toBeUndefined();
  expect(b.selectedLight?.x).toBe(5000);
  await same();
}, 30_000);

const FINISH = /Finish|changed|Try again/;
/** What this page does the first time something of the other device's is just going in, and nothing can be put in beside it. */
function meanwhile(f: { ready: boolean }, does: () => void) {
  const page = f as unknown as { replace(...a: unknown[]): Promise<boolean> }, was = page.replace.bind(f);
  let once = false;
  page.replace = async (...a) => {
    if (!once) { once = true; await null; expect(f.ready).toBe(false); does(); }
    return was(...a);
  };
}
/** The other device is busy: a hill, a lamp and the sea in one arrival. */
const busy = ({ f, draws, elsewhere }: Awaited<ReturnType<typeof pair>>) => {
  elsewhere({ studio: { ...f.recipe().studio!, lights: [lamp(1000), lamp(3000)], sea: 1000 } });
  draws(hill(-20, 20));
};
it("something is built while another device's work is just going in: it waits a moment and stands, and nothing is refused", async () => {
  const p = await pair(), { f, said, takes, same } = p;
  busy(p);
  const done: Promise<unknown>[] = [];
  meanwhile(f, () => {
    // Two, one right after the other, each made from what is on screen.
    for (const x of [5000, 7000]) done.push(f.change({ ...f.recipe().studio!, lights: [...f.recipe().studio!.lights, lamp(x)] }));
  });
  expect(await takes()).toBeUndefined();
  await Promise.all(done);
  expect(done.length).toBe(2);
  await soon(() => f.ready);
  expect([f.recipe().studio!.lights.map((l) => l.x).sort(), f.world().edits.length, said.filter((s) => FINISH.test(s))]).toEqual([[1000, 3000, 5000, 7000], 2, []]);
  await same();
  // Each is a step of its own, and the other device's lamp is in none of them.
  await f.undo();
  expect(f.recipe().studio!.lights.map((l) => l.x).sort()).toEqual([1000, 3000, 5000]);
  await f.undo();
  expect(f.recipe().studio!.lights.map((l) => l.x).sort()).toEqual([1000, 3000]);
  await same();
}, 30_000);
it("a press with a tool while another device's work is just going in is kept, and done where it was meant", async () => {
  const p = await pair(), { f, said, takes, same } = p;
  busy(p);
  f.setMode("off", "light");
  // The stand-in's meshes are no ground, and a light is only placed over ground.
  f.blockout.soil = () => 4000;
  const at = (x: number) => { f.pointed.set(f.group.localToWorld(new THREE.Vector3(x, 12, 5)), new THREE.Vector3(0, -1, 0)); return f.hit(f.pointed.origin, f.pointed.direction)!; };
  meanwhile(f, () => { for (const x of [-6, 6]) { expect(f.begin(at(x), "mouse")).toBe(true); void f.end(); } });
  expect(await takes()).toBeUndefined();
  await soon(() => f.ready && f.recipe().studio!.lights.length === 4);
  expect([f.recipe().studio!.lights.map((l) => Math.round(l.x / 1000)).sort((a, b) => a - b), said.filter((s) => FINISH.test(s))]).toEqual([[-6, 1, 3, 6], []]);
  await same();
}, 30_000);
it("what it was meant for was taken away by the other device meanwhile: one line says so, and nothing else happens", async () => {
  const p = await pair(), { f, said, takes, elsewhere, same } = p, was = f.recipe().studio!;
  elsewhere({ studio: { ...was, lights: [], sea: 1000 } });
  let done: Promise<unknown> | undefined;
  meanwhile(f, () => { done = f.change({ ...was, lights: [{ ...was.lights[0]!, x: 9000 }] }); });
  expect(await takes()).toBeUndefined();
  await done;
  expect([f.recipe().studio!.lights, said.filter((s) => /taken away/.test(s))]).toEqual([[], ["What you changed was just taken away."]]);
  await same();
}, 30_000);
it("another world is opened while something waits its turn: it isn't built there", async () => {
  const p = await pair(), { f, said } = p, was = f.recipe().studio!, inside = f as unknown as { switching: boolean };
  inside.switching = true;
  const done = f.change({ ...was, lights: [...was.lights, lamp(5000)] });
  inside.switching = false;
  // Its turn would come in a moment.
  await f.load(normalize({ ...newRecipe(9), studio: { ...studio(), lights: [] } }), "forge:other:");
  await done;
  expect([f.recipe().studio?.lights ?? [], said.filter((s) => FINISH.test(s))]).toEqual([[], []]);
}, 30_000);
it("a row that builds, pressed while something is just going in, does it right after that, once", async () => {
  const p = await pair(), { f, said, takes } = p, does = vi.fn();
  expect(f.soon(does)).toBe(false);
  busy(p);
  let kept: boolean | undefined;
  meanwhile(f, () => { kept = f.soon(does); expect(does).not.toHaveBeenCalled(); });
  await takes();
  await soon(() => does.mock.calls.length > 0);
  expect([kept, does.mock.calls.length, f.ready, said.filter((s) => FINISH.test(s))]).toEqual([true, 1, true, []]);
}, 30_000);
it("Heightmap, pressed while something is just going in, opens right after that", async () => {
  const p = await pair(), { f, said, takes } = p, rows: { id: string; act(): unknown }[] = [];
  f.elevation.actions(((row: (typeof rows)[number]) => void rows.push(row)) as never);
  const { act } = rows.find((row) => row.id === "fg-elevation-open")!;
  busy(p);
  meanwhile(f, () => { act(); expect(f.elevation.open).toBe(false); });
  await takes();
  await soon(() => f.elevation.open);
  expect([f.elevation.open, said.filter((s) => FINISH.test(s))]).toEqual([true, []]);
}, 30_000);
it("a change that no longer counts by the time its turn comes isn't made", async () => {
  const p = await pair(), { f, said, takes } = p, was = f.recipe().studio!;
  let counts = true, done: Promise<unknown> | undefined;
  busy(p);
  meanwhile(f, () => { done = f.change({ ...was, lights: [...was.lights, lamp(5000)] }, undefined, undefined, () => counts); counts = false; });
  await takes();
  await done;
  expect([f.recipe().studio!.lights.map((l) => l.x).sort(), said.filter((s) => FINISH.test(s))]).toEqual([[1000, 3000], []]);
}, 30_000);
it("alone, three quick presses with a tool count, though the first is still going in", async () => {
  const { f, said } = await pair();
  f.setMode("off", "light");
  f.blockout.soil = () => 4000;
  for (const x of [-6, 0, 6]) {
    f.pointed.set(f.group.localToWorld(new THREE.Vector3(x, 12, 5)), new THREE.Vector3(0, -1, 0));
    expect(f.begin(f.hit(f.pointed.origin, f.pointed.direction)!, "mouse")).toBe(true);
    void f.end();
  }
  await soon(() => f.ready && f.recipe().studio!.lights.length === 4);
  expect(said.filter((s) => FINISH.test(s))).toEqual([]);
}, 30_000);
