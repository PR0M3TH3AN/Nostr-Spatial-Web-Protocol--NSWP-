// Somebody builds in a shared world without an account and signs in while it is open. What the account had built there on this
// device stays, and so does what they built before: the real Forge writes the strokes, and the real My Worlds hears the sign-in.
import { beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { account, open, pubkey, signed } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { prepareStroke } from "../src/voxel/stroke-job.js";

const land = { world: "a".repeat(24), root: "c".repeat(64), name: "Bellwater", date: 1, thumb: "", seed: 1, count: 0, parent: null };
const place = "regions:" + land.root + ":", guests = "forge:" + place, accounts = "forge:user:" + pubkey + ":" + place;
const stroke = (id: number, x = 8000): Stroke => ({ id, op: "add", radiusMm: 2000, pointsMm: [[x, 0, 8000]] });
const at = (key: string) => (JSON.parse(localStorage.getItem(key + "last") ?? "[]") as Stroke[]).map((s) => s.id);

class Workers {
  onmessage!: (event: { data: unknown }) => void;
  private kept?: Recipe;
  terminate() {}
  postMessage({ job, keys, prepare, recipe }: MeshJob) {
    if (prepare) return void prepareStroke((this.kept = recipe ?? this.kept)!, prepare).then((prepared) => this.onmessage({ data: { job, key: "stroke", prepared, fieldMs: 0, meshMs: 0, digest: null } satisfies MeshAnswer }));
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
/** Every page changes them as it begins, and a new page finds them as three.js brings them. */
const shaders = { ...THREE.ShaderChunk };
beforeEach(() => {
  account.reset();
  Object.assign(THREE.ShaderChunk, shaders);
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", memory().store);
});

/** A guest with the tools out in the shared world, in a page whose My Worlds and Forge share it. */
async function building() {
  const page = await open(newRecipe(1), true);
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { hidden: true, baseURI: "https://forge.test/", addEventListener() {}, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("window", { addEventListener() {}, history: { state: null, replaceState() {} } });
  const { Forge } = await import("../src/forge.js"), { BlossomTiles } = await import("../src/blossom-tiles.js");
  const kit = { scene: new THREE.Scene(), head: new THREE.Vector3(0, 1.6, 0), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, 64).boundsMm })) as unknown as InstanceType<typeof Forge> & { replace(r: object, history: Stroke[], keys: string[], kind: string): Promise<boolean> };
  await f.build();
  const stream = Object.assign(Object.create(BlossomTiles.prototype), {
    index: { info: land, parts: [] }, scene: { next: 100, assets: [] }, editing: false, overlay: [], postKept: "", post: signed(1, [["x", land.root], ["d", "bellwater"]]), cancel() {}, covers: () => true, withOverlay: (r: Recipe, more: Stroke[]) => normalize({ ...r, edits: [...r.edits, ...more] }), checkOverlay() {},
  });
  Object.assign(f, { stream });
  page.f.stream = stream;
  page.f.startRegionalEdit = async (strokes: Stroke[]) => { Object.assign(page.f.stream, { editing: true, overlay: strokes }); };
  expect(await page.until(() => { if (!stream.editing && !page.f.hydrating) page.f.editStream(); return stream.editing && !page.f.hydrating; }, 4000)).toBe(true);
  /** One more stroke, put in and written down by the Forge itself, for whoever My Worlds says it is. */
  const builds = async (s: Stroke) => {
    f.prefix = page.f.prefix;
    f.builtApart = page.f.builtApart;
    const r = normalize({ ...f.recipe(), edits: [...f.recipe().edits, s] });
    expect(await f.replace(r, r.edits, [], "commit")).toBe(true);
    return f;
  };
  return { page, stream, builds };
}

it("signs in where the account has built in this world too: nothing goes over it, and both stay", async () => {
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000), stroke(101, 2000)]));
  const { page, builds } = await building();
  await builds(stroke(102));
  expect([at(guests), at(accounts)]).toEqual([[102], [100, 101]]);
  page.signIn();
  await builds(stroke(103));
  await page.until(() => false, 300);
  await builds(stroke(104));
  expect([at(guests), at(accounts)]).toEqual([[102, 103, 104], [100, 101]]);
  // It is said, and each of the two can be had.
  expect([page.label("fg-guest-built"), page.label("fg-guest-built-copy"), page.label("fg-guest-built-open")]).toEqual([
    "What you built in Bellwater before you signed in is on screen. This account has built here before, too. Both are kept.",
    "Save what's on screen as a world of its own", "Open what the account built"]);
  // Once something else is open, both are among what they built.
  page.f.stream = undefined;
  expect([page.label("fg-guest-built"), page.label("fg-built-0"), page.label("fg-built-1")]).toEqual(["", "What you built in Bellwater", "What you built in Bellwater before you signed in"]);
}, 30_000);

it("signs in where the account has built nothing here: it becomes the account's, also a stroke made in that moment", async () => {
  const { page, stream, builds } = await building();
  await builds(stroke(102));
  page.signIn();
  await builds(stroke(103));
  expect(await page.until(() => stream.home?.includes(pubkey))).toBe(true);
  await builds(stroke(104));
  await page.until(() => false, 100);
  expect([at(guests), at(accounts)]).toEqual([[], [102, 103, 104]]);
  expect(JSON.parse(localStorage.getItem(accounts + "from")!).post.id).toBe(stream.post.id);
  expect(page.label("fg-guest-built")).toBe("");
}, 30_000);

it("another tab builds in the account's place in that very moment: that stays as well", async () => {
  const { page, builds } = await building(), other = JSON.stringify([stroke(100, 1000)]);
  await builds(stroke(102));
  page.signIn();
  localStorage.setItem(accounts + "last", other);
  await page.until(() => page.label("fg-guest-built") !== "");
  await builds(stroke(103));
  expect([at(guests), at(accounts)]).toEqual([[102, 103], [100]]);
}, 30_000);

it("the tools are out and nothing is built yet: the account's strokes stay", async () => {
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000)]));
  const { page, builds } = await building();
  page.signIn();
  expect(await page.until(() => page.label("fg-guest-built") === "This account has built in Bellwater before. That isn't on screen, and it is kept.")).toBe(true);
  expect(page.label("fg-guest-built-copy")).toBe("");
  await builds(stroke(102));
  await page.until(() => false, 200);
  expect([at(guests), at(accounts)]).toEqual([[102], [100]]);
}, 30_000);

it("no room for it in the account's place: it goes on where it was", async () => {
  const { page, stream, builds } = await building();
  await builds(stroke(102));
  const { device } = await import("../src/device.js"), write = device.write;
  device.write = async (key, ...rest) => { if (key === accounts) throw Error("full"); return write(key, ...rest); };
  page.signIn();
  await page.until(() => false, 300);
  await builds(stroke(103));
  expect([at(guests), at(accounts), stream.home]).toEqual([[102, 103], [], "forge:"]);
  // It is found again, also signed in.
  page.f.stream = undefined;
  page.f.builtIn();
  expect(await page.until(() => page.label("fg-built-0") === "What you built in Bellwater before you signed in")).toBe(true);
}, 30_000);

it("saved as a world of its own: only that leaves the place it stood in, and the tools bring back what belongs to each", async () => {
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000)]));
  const { page, stream, builds } = await building();
  await builds(stroke(102));
  page.signIn();
  expect(await page.until(() => page.label("fg-guest-built-copy") !== "")).toBe(true);
  // The same world opened once more, for each of the two.
  for (const [home, ids] of [["forge:", [102]], [undefined, [100]]] as const) {
    const again = Object.assign(Object.create(Object.getPrototypeOf(stream)), stream, { home, editing: false, overlay: [] });
    page.f.stream = again;
    expect(await page.until(() => { if (!again.editing && !page.f.hydrating) page.f.editStream(); return again.editing && !page.f.hydrating; }, 4000)).toBe(true);
    expect(again.overlay.map((s: Stroke) => s.id)).toEqual(ids);
  }
  page.f.stream = Object.defineProperties(stream, { allPins: { value: [] }, editable: { value: async () => normalize({ ...newRecipe(7), edits: [stroke(102)] }) } });
  const load = page.f.load;
  page.f.load = async (recipe: Recipe, prefix: string, _: unknown, next: unknown) => { await load(recipe, prefix); page.f.stream = next; };
  await page.press("fg-guest-built-copy");
  expect(await page.until(() => !page.f.stream && at(guests).length === 0), page.line() + page.warned).toBe(true);
  expect([at(guests), at(accounts), page.f.prefix]).toEqual([[], [100], "forge:user:" + pubkey + ":"]);
}, 30_000);

it("the tools don't come out: whose strokes they are is asked anew", async () => {
  const { page, stream } = await building();
  const again = Object.assign(Object.create(Object.getPrototypeOf(stream)), stream, { home: undefined, editing: false, overlay: [] }), out = page.f.startRegionalEdit;
  page.f.stream = again;
  page.f.startRegionalEdit = async () => { throw Error("Not now."); };
  await page.f.editStream();
  expect([again.home, again.editing]).toEqual([undefined, false]);
  page.signIn();
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000)]));
  page.f.startRegionalEdit = out;
  expect(await page.until(() => { if (!again.editing && !page.f.hydrating) page.f.editStream(); return again.editing && !page.f.hydrating; }, 4000)).toBe(true);
  expect(again.overlay.map((s: Stroke) => s.id)).toEqual([100]);
}, 30_000);

// ---- Two tabs in one shared world.
const aside = () => [...Array(localStorage.length).keys()].map((i) => localStorage.key(i)!).filter((k) => k.includes(":aside:") && k.endsWith("last")).map((k) => k.slice(0, -4));
it("another tab builds in the same shared world: nothing goes over it, and this tab goes on in a place of its own", async () => {
  const { page, stream, builds } = await building(), other = JSON.stringify([stroke(100, 1000)]);
  await builds(stroke(102));
  localStorage.setItem(guests + "last", other);
  await builds(stroke(103));
  expect(localStorage.getItem(guests + "last")).toBe(other);
  expect(aside().map(at)).toEqual([[102, 103]]);
  await builds(stroke(104));
  expect([localStorage.getItem(guests + "last"), aside().map(at)]).toEqual([other, [[102, 103, 104]]]);
  expect(await page.until(() => page.label("fg-guest-tab-open") === "Open what the other tab built")).toBe(true);
  expect(page.label("fg-guest-tab")).toBe("Another tab built in Bellwater, too. Both are kept: what is on screen goes on in a place of its own.");
  // It is offered once, not twice.
  expect(page.label("fg-built-0")).toBe("");
  // After that visit both are found, each under its own name.
  page.f.stream = undefined;
  expect([page.label("fg-guest-tab"), page.label("fg-built-0"), page.label("fg-built-1")]).toEqual(["", "What you built in Bellwater", "What you built in Bellwater in another tab"]);
  // The tools bring back what belongs to that place.
  const again = Object.assign(Object.create(Object.getPrototypeOf(stream)), stream, { home: aside()[0]!.slice(0, -place.length), editing: false, overlay: [] });
  page.f.stream = again;
  expect(await page.until(() => { if (!again.editing && !page.f.hydrating) page.f.editStream(); return again.editing && !page.f.hydrating; }, 4000)).toBe(true);
  expect(again.overlay.map((s: Stroke) => s.id)).toEqual([102, 103, 104]);
}, 30_000);

it("one of our own landscapes has no post, and what was built there beside another tab is found all the same", async () => {
  const { page, stream, builds } = await building();
  Object.assign(stream, { post: undefined, map: "bellwater640" });
  localStorage.setItem(guests + "last", JSON.stringify([stroke(100, 1000)]));
  await builds(stroke(102));
  expect(await page.until(() => page.label("fg-guest-tab-open") !== "")).toBe(true);
  page.f.stream = undefined;
  expect(await page.until(() => page.label("fg-built-0") === "What you built in Bellwater in another tab")).toBe(true);
}, 30_000);

it("the other tab took it all away again, or made it a world of its own: this one just goes on", async () => {
  const { page, builds } = await building();
  await builds(stroke(102));
  localStorage.setItem(guests + "last", "[]");
  await builds(stroke(103));
  expect([at(guests), aside(), page.label("fg-guest-tab")]).toEqual([[102, 103], [], ""]);
}, 30_000);

it("no room for a place of its own: the other tab's stays, and it says that this isn't kept", async () => {
  const { stream, builds } = await building(), other = JSON.stringify([stroke(100, 1000)]);
  const { device } = await import("../src/device.js"), write = device.write;
  localStorage.setItem(guests + "last", other);
  device.write = async (key, ...rest) => { if (key.includes(":aside:")) throw Error("full"); return write(key, ...rest); };
  const f = await builds(stroke(102));
  expect([localStorage.getItem(guests + "last"), aside(), stream.home, f.unkept]).toEqual([other, [], "forge:", true]);
  // With room again, the next stroke takes both along.
  device.write = write;
  await builds(stroke(103));
  expect([localStorage.getItem(guests + "last"), aside().map(at), f.unkept]).toEqual([other, [[102, 103]], false]);
}, 30_000);

it("signed in after that: it stays in its place, and nothing of the account's changes", async () => {
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000)]));
  const { page, builds } = await building();
  localStorage.setItem(guests + "last", JSON.stringify([stroke(101, 1000)]));
  await builds(stroke(102));
  page.signIn();
  await page.until(() => false, 300);
  await builds(stroke(103));
  expect([at(accounts), at(guests), aside().map(at)]).toEqual([[100], [101], [[102, 103]]]);
  page.f.stream = undefined;
  expect([0, 1].map((i) => page.label("fg-built-" + i))).toEqual(["What you built in Bellwater before you signed in", "What you built in Bellwater in another tab before you signed in"]);
}, 30_000);

// ---- A stroke waits until they step aside, and they sign in meanwhile.
const under = (id: number): Stroke => ({ id, op: "add", radiusMm: 5000, pointsMm: [[8000, 4000, 8000]], profile: { curve: "round", core: 10, height: 1200, noise: 0, scale: 2000 } });
const pause = (ms: number) => new Promise((go) => setTimeout(go, ms));
type Own = { requested: number; schedule(history: Stroke[], commit?: boolean): Promise<void>; undo(): Promise<void>; follow(at: THREE.Vector3, dt: number): void; change(s: object): Promise<unknown>; groundOffset: number; blockout: { state: object }; view: { active: boolean }; recipe(): Recipe; stream?: object; waitsAside: boolean };
/** Under a floor too low for the ground that is to come. */
async function waits(f: Own, id: number) {
  const at = new THREE.Vector3(8, 1.6, 8);
  f.view.active = false;
  f.groundOffset = 0;
  f.follow(at, 0.01);
  const stream = f.stream;
  f.stream = undefined;
  await f.change({ ...f.blockout.state, blocks: [{ type: "floor", finish: "gray", x: 5000, z: 5000, w: 6000, d: 6000, h: 200, y: Math.round((f.groundOffset + 2.7) * 1000), thickness: 200 }] });
  f.stream = stream;
  const edits = [...f.recipe().edits, under(id)];
  f.requested = edits.length;
  const over = f.schedule(edits, true);
  await pause(250);
  expect(f.waitsAside).toBe(true);
  return { over, aside() { at.x = 14; at.z = 14; f.follow(at, 0.02); } };
}
it("in a shared world, what waits stays in the guest's place too, and the account's strokes stand", async () => {
  localStorage.setItem(accounts + "last", JSON.stringify([stroke(100, 1000)]));
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own;
  const w = await waits(f, 103);
  expect(at(guests)).toEqual([102, 103]);
  page.signIn();
  (f as unknown as { prefix: string }).prefix = page.f.prefix;
  f.requested--; void f.schedule([...f.recipe().edits, under(104)], true); f.requested++;
  await pause(400);
  expect([at(accounts), at(guests)]).toEqual([[100], [102, 104]]);
  w.aside();
  await w.over;
  expect(at(accounts)).toEqual([100]);
}, 30_000);

it("in a world of their own, the account's last drawing stays the one a new visit opens, and the guest's waits with their worlds", async () => {
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own & Record<string, unknown> & { prefix: string };
  // The page and the Forge are one from here on, with a drawing of the guest's own.
  f.stream = undefined;
  const mine = "forge:user:" + pubkey + ":";
  localStorage.setItem(mine + "last", "b".repeat(64));
  const own = Object.fromEntries(["ready", "waitsAside", "canUndo", "root", "unfinished", "recipe", "snapshot", "stream"].map((k) => [k, { configurable: true, get: () => (typeof f[k] === "function" ? (f[k] as () => unknown).bind(f) : f[k]) }]));
  Object.defineProperties(page.f, { ...own, prefix: { configurable: true, get: () => f.prefix, set: (p: string) => { f.prefix = p; } } });
  (f as unknown as { fromAbove: () => string }).fromAbove = () => page.f.snapshot().thumb;
  f.goesOnFrom = page.f.goesOnFrom;
  const w = await waits(f, 103);
  page.signIn();
  expect(f.prefix).toBe(mine);
  await pause(600);
  expect(localStorage.getItem(mine + "last")).toBe("b".repeat(64));
  const last = localStorage.getItem("forge:last"), ids = (JSON.parse(localStorage.getItem("forge:" + last)!) as Recipe).edits.map((e) => e.id);
  expect(ids).toEqual([102, 103]);
  // With the stroke in it, it is among the guest's worlds, to be brought along.
  expect(localStorage.getItem("forge:library")).toContain(last);
  // Let go: the guest's place has it without the stroke, and the account's is still as it was.
  void f.undo();
  await w.over;
  expect(localStorage.getItem(mine + "last")).toBe("b".repeat(64));
  expect((JSON.parse(localStorage.getItem("forge:" + localStorage.getItem("forge:last"))!) as Recipe).edits.map((e) => e.id)).toEqual([102]);
}, 30_000);

it("a stroke that waits is this tab's own work: it lands in the same place, and nothing speaks of another tab", async () => {
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own;
  const w = await waits(f, 103);
  expect([at(guests), aside()]).toEqual([[102, 103], []]);
  w.aside();
  await w.over;
  await builds(stroke(104));
  expect([at(guests), aside(), page.label("fg-guest-tab")]).toEqual([[102, 103, 104], [], ""]);
}, 30_000);
it("the waiting one is let go: the place has the rest again, and the next stroke goes there too", async () => {
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own;
  const w = await waits(f, 103);
  void f.undo();
  await w.over;
  expect(at(guests)).toEqual([102]);
  w.aside();
  await builds(stroke(104));
  expect([at(guests), aside(), page.label("fg-guest-tab")]).toEqual([[102, 104], [], ""]);
}, 30_000);
it("another tab builds there while a stroke waits: theirs stays, and what waits goes on in a place of its own", async () => {
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own, other = JSON.stringify([stroke(100, 1000)]);
  localStorage.setItem(guests + "last", other);
  const w = await waits(f, 103);
  expect([localStorage.getItem(guests + "last"), aside().map(at)]).toEqual([other, [[102, 103]]]);
  expect(await page.until(() => page.label("fg-guest-tab-open") !== "")).toBe(true);
  void f.undo();
  await w.over;
  expect([localStorage.getItem(guests + "last"), aside().map(at)]).toEqual([other, [[102]]]);
}, 30_000);
it("one more is drawn just as they step aside: all land in the same place", async () => {
  const { page, builds } = await building(), f = await builds(stroke(102)) as unknown as Own;
  const w = await waits(f, 103), edits = [...f.recipe().edits, under(103), stroke(104)];
  f.requested = edits.length;
  void f.schedule(edits, true);
  w.aside();
  await w.over;
  expect([at(guests), aside(), page.label("fg-guest-tab")]).toEqual([[102, 103, 104], [], ""]);
}, 30_000);
