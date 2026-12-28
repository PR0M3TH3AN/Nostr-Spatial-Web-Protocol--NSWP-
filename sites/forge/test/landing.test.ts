import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Builder } from "../src/builder.js";
import { Forge } from "../src/forge.js";
import { handed, land, wayAgain } from "../src/landing-job.js";
import { AWAY_MS, CHANGED, LANDING_MS, STOPPED } from "../src/landing.js";
import { made } from "./workshop-page.js";
import { RegionStage } from "../src/region-stage.js";
import { house } from "../src/watch-house.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { studio, type Plant } from "../src/voxel/studio.js";
import type { WoodShade } from "../src/wood-shade.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";

// The Forge without a screen, its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(private url: URL) { if (!/release-worker|forge-worker/.test(String(url))) throw Error("not here"); }
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
/** The pages' own frames: they end with the test, also with one that fails before its `stop`. */
const clocks = new Set<ReturnType<typeof setInterval>>();
afterEach(() => { for (const c of clocks) clearInterval(c); clocks.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function forge(at = new THREE.Vector3(20, 1.6, 20), side: 64 | 320 = 64) {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Workers);
  // Signs are painted on a canvas that isn't one.
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, side).boundsMm }));
  await f.build();
  f.view.active = false;
  f.follow(at, 0.01);
  const b = new Builder(f, kit as never, "Claude");
  // The page's own frames.
  const clock = setInterval(() => b.update(0.05), 1);
  clocks.add(clock);
  let id = 0;
  return { f, b, raw, at, stop: () => { clearInterval(clock); b.gone(); }, build: (...steps: object[]) => b.run("build", { id: "b" + ++id, job: "a", steps }), back: () => b.run("take_back", { id: "t" + ++id, job: "a" }) };
}
const wall = (x: number, z = 0) => ({ do: "place", kind: "wall", set: { from: [x, z], to: [x + 3, z], y: 4 } });

it("puts a house up while somebody walks, to the words and hash the editor saves, and takes it back", async () => {
  const w = await forge(), before = await stateRoot({ ...w.f.recipe(), studio: studio() });
  w.f.exploring = true;
  for (const steps of house(0, 0, 4.06)) {
    const a = await w.build(...steps);
    expect(a, String(a.error)).toMatchObject({ ok: true, kept: true });
    expect(w.f.root).toBe(await stateRoot(w.f.recipe()));
    expect(w.raw.get("forge:last")).toBe(w.f.root);
  }
  expect(w.f.blockout.state).toBe(w.f.recipe().studio);
  expect(w.f.blockout.clear(3.9, 4.2, 2.5, 1.6)).toBe(false);
  expect(w.f.blockout.clear(12, 4.2, 12, 1.6)).toBe(true);
  expect([...w.b.landing.figures.keys()]).toEqual(expect.arrayContaining(["in place", "building", "things in place"]));
  expect(await w.back()).toMatchObject({ ok: true, stays: [] });
  expect(w.f.root).toBe(before);
  w.stop();
});

it("is one step of Undo for each command, and an Undo pressed meanwhile goes first", async () => {
  const w = await forge();
  await w.build(wall(0), wall(5));
  await w.f.change({ ...w.f.blockout.state, sun: 100 });
  const going = w.build(wall(0, 8));
  await w.f.undo();
  expect(await going).toMatchObject({ ok: true });
  expect(w.f.recipe().studio).toMatchObject({ sun: 195 });
  expect(w.f.recipe().studio!.blocks).toHaveLength(3);
  await w.f.undo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(2);
  await w.f.redo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(3);
  expect(w.f.root).toBe(await stateRoot(w.f.recipe()));
  w.stop();
});

it("never loses what the person changes by hand while something is prepared", async () => {
  const w = await forge(), place = vi.spyOn(w.b.landing, "place"), going = w.build(wall(0));
  await vi.waitFor(() => expect(place).toHaveBeenCalled());
  await w.f.change({ ...w.f.blockout.state, fill: 60 });
  expect(await going).toMatchObject({ ok: true });
  expect(w.f.recipe().studio).toMatchObject({ fill: 60 });
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
});

it("never takes a change of theirs for its own", async () => {
  // Their change is shown while the page still works on the builder's, and that one is refused then.
  const w = made(), take = w.page.take.bind(w.page);
  let first = true;
  w.page.take = async (s) => { if (!first) return take(s); first = false; w.adam((t) => { t.sun = 90; }); return CHANGED; };
  expect(await w.build("a", [wall(0)])).toMatchObject({ ok: true });
  expect(w.state()).toMatchObject({ sun: 90 });
  expect(w.state().blocks).toHaveLength(1);
});

it("asks them to step back, waits, and then lands; or gives up with words", async () => {
  const w = await forge(new THREE.Vector3(1.5, 1.6, 0.5)), said: string[] = [], say = w.b.figure.say.bind(w.b.figure);
  w.b.figure.say = (words) => { said.push(words); say(words); };
  const going = w.build(wall(0));
  await vi.waitFor(() => expect(said).toEqual(["Step back a little, please."]));
  expect(w.f.recipe().studio?.blocks ?? []).toHaveLength(0);
  w.f.follow(new THREE.Vector3(1.5, 1.6, 6), 0.01);
  expect(await going).toMatchObject({ ok: true });
  expect(said.at(-1)).toBe("");
  w.f.follow(new THREE.Vector3(11.5, 1.6, 0.5), 0.01);
  expect(await w.build(wall(10))).toMatchObject({ ok: false, nothingChanged: true, error: expect.stringContaining("too near") });
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
}, 20_000);

it("lets their own Undo through where they stand and with the piece chosen", async () => {
  const w = await forge();
  await w.build(wall(0));
  w.f.blockout.pick = { index: 0, light: false };
  w.f.follow(new THREE.Vector3(1.5, 1.6, 0.6), 0.01);
  await w.f.undo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(0);
  await w.f.redo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
});

it("takes the floor from under them when they themselves ask for it, and lets them down softly", async () => {
  const w = await forge(), up = new THREE.Vector3(2, 1.6, 2), feet = () => (w.f as unknown as { groundOffset: number }).groundOffset;
  expect(await w.build({ do: "place", kind: "floor", set: { x: 0, z: 0, w: 8, d: 8, y: 4, h: 4 } })).toMatchObject({ ok: true });
  (w.f as unknown as { groundOffset: number }).groundOffset = 8;
  w.f.follow(up, 0.01);
  expect(feet()).toBeCloseTo(8, 1);
  // Not for the agent itself.
  expect(await w.back()).toMatchObject({ ok: false });
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  expect(await w.b.firmly(w.back)).toMatchObject({ ok: true });
  expect(w.f.recipe().studio?.blocks ?? []).toHaveLength(0);
  // In small steps, over more than a second, and onto the ground.
  let s = 0, most = 0;
  for (let was = feet(); feet() > 4.01 && s < 5; s += 1 / 72, was = feet()) { w.f.follow(up, 1 / 72); most = Math.max(most, was - feet()); }
  expect(feet()).toBeCloseTo(4, 1);
  expect(s).toBeGreaterThan(1);
  expect(most * 72).toBeLessThan(5);
  // From then on they are asked about again.
  expect(w.b.landing.firm).toBe(false);
  w.stop();
}, 20_000);

it("puts the drawing from before back into the same world as one step of Undo", async () => {
  const w = await forge(), before = w.f.recipe(), root = await stateRoot(before);
  await w.build(wall(0));
  await w.build(wall(5));
  const with2 = w.f.root, steps = w.f.steps;
  expect(await w.f.exchange(before)).toBe(true);
  expect([w.f.root, w.f.steps]).toEqual([root, steps + 1]);
  await w.f.undo();
  expect([w.f.root, w.f.steps]).toEqual([with2, steps]);
  await w.f.redo();
  expect(w.f.root).toBe(root);
  await w.f.undo();
  await w.f.undo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
}, 20_000);

it("doesn't close them in", async () => {
  const w = await forge(new THREE.Vector3(0, 1.6, 0)), side = (from: number[], to: number[]) => ({ do: "place", kind: "wall", set: { from, to, y: 4 } });
  const three = [side([-3, -3], [3, -3]), side([-3, 3], [3, 3]), side([-3, -3], [-3, 3])];
  expect(await w.build(...three)).toMatchObject({ ok: true });
  expect(await w.build(side([3, -3], [3, 3]))).toMatchObject({ ok: false, error: expect.stringContaining("close the person in") });
  w.stop();
});

it("leaves every piece of ground the material the editor gives it, also when the first tree comes and the last one goes", async () => {
  const there = await forge(), here = await forge();
  const ground = (f: Forge) => { const b = f.blockout as unknown as Record<string, unknown>, meshes = [...(f as unknown as { meshes: Map<string, THREE.Mesh> }).meshes].sort(([p], [q]) => (p < q ? -1 : 1)); return meshes.map(([k, m]) => k + " " + ["natural", "ground", "wornGrid"].find((n) => b[n] === m.material)); };
  const same = async () => { expect(await here.f.change(structuredClone(there.f.recipe().studio!))).not.toBe(false); expect(here.f.root).toBe(there.f.root); expect(ground(there.f)).toEqual(ground(here.f)); };
  const seen = new Set<string>(), kinds = () => { for (const g of ground(there.f)) seen.add(g.split(" ")[1]!); };
  kinds();
  expect([...seen]).toEqual(["ground"]);
  // A tree alone cuts no ground.
  expect(await there.build({ do: "place", kind: "plant", set: { x: 20, z: 6, species: "oak" } })).toMatchObject({ ok: true });
  kinds();
  expect([...seen]).toEqual(["ground", "wornGrid"]);
  await same();
  expect(await there.back()).toMatchObject({ ok: true });
  await same();
  for (const steps of house(0, 0, 4.06)) { expect(await there.build(...steps)).toMatchObject({ ok: true }); await same(); }
  expect(await there.back()).toMatchObject({ ok: true });
  await same();
  there.stop();
  here.stop();
}, 30_000);

it("leaves each plant and the ground their shade of the wood, where a house takes plants away and where it gives them back", async () => {
  type Inside = { planting: { instances: { kind: string; matrix: THREE.Matrix4; open: number; wood: number }[] }; cladding: { shade: { wood: WoodShade } } };
  // A wider map plants by the exact ground, which is there without a screen.
  const there = await forge(undefined, 320), here = await forge(undefined, 320), inside = (f: Forge) => f.blockout as unknown as Inside;
  const shade = (f: Forge) => { const { planting, cladding } = inside(f), { map } = cladding.shade.wood; return { plants: planting.instances.map((p) => [p.kind, p.matrix.elements[12], p.matrix.elements[14], p.open, p.wood]), side: map?.side, ground: map && [...map.data] }; };
  // A dense wood round the place, and low plants in it that stand where the walls come.
  const plants: Plant[] = [];
  for (let x = -20; x <= 20; x += 5) for (let z = -20; z <= 20; z += 5) if (Math.abs(x) > 6 || Math.abs(z) > 6) plants.push({ kind: "oak", x: x * 1000, z: z * 1000, scale: 500 });
  for (let x = -3; x <= 3; x++) plants.push({ kind: "grass", x: x * 1000, z: 0 });
  for (const { f } of [there, here]) expect(await f.change({ ...studio(), plants: structuredClone(plants) })).not.toBe(false);
  const before = shade(there.f), dark = before.plants.filter((p) => (p[3] as number) < 0.7);
  expect(dark.length).toBeGreaterThan(20);
  expect(before.plants.filter((p) => p[0] === "grass")).toHaveLength(7);
  expect(await there.build({ do: "place", kind: "wall", set: { from: [-2, 0], to: [2, 0], y: 4 } })).toMatchObject({ ok: true });
  const built = shade(there.f), stay = before.plants.filter((p) => built.plants.some((q) => p[1] === q[1] && p[2] === q[2]));
  expect(built.plants.length).toBeLessThan(before.plants.length);
  // No tree went, so what is left keeps its shade to the last figure; and it is what the editor itself gives.
  expect(built.plants).toEqual(stay);
  expect(built.ground).toEqual(before.ground);
  expect(await here.f.change(structuredClone(there.f.recipe().studio!))).not.toBe(false);
  expect(shade(there.f)).toEqual(shade(here.f));
  expect(await there.back()).toMatchObject({ ok: true });
  expect(shade(there.f)).toEqual(before);
  there.stop();
  here.stop();
}, 30_000);

it("goes on at the desk after VR, rests while nobody can see it, and gives up after half an hour", async () => {
  const w = await forge(), f = w.f as unknown as { renderer: unknown; landingStage?: RegionStage; breathing: (() => void)[] };
  const page = document as unknown as { visibilityState: string }, xr = { isPresenting: true, getSession: () => (xr.isPresenting ? session : null) }, session = { visibilityState: "visible" };
  f.renderer = { xr, initTexture() {} };
  page.visibilityState = "visible";
  // A picture each millisecond, also while nobody sees one: then it is the resting that holds it, not the missing pictures.
  const pictures = setInterval(() => { f.landingStage?.frame(); f.breathing.shift()?.(); }, 1);
  const pause = () => new Promise((r) => setTimeout(r, 150)), blocks = () => w.f.recipe().studio?.blocks.length ?? 0;
  await vi.waitFor(() => expect(w.b.landing.resting).toBe(false));
  expect(await w.build(wall(0))).toMatchObject({ ok: true });
  // The system menu is open: the world still shows behind it. And a page behind its session may count as hidden.
  session.visibilityState = "visible-blurred";
  page.visibilityState = "hidden";
  expect(await w.build(wall(5))).toMatchObject({ ok: true });
  // They leave VR on purpose and look on at the desk.
  xr.isPresenting = false;
  page.visibilityState = "visible";
  expect(await w.build(wall(0, 4))).toMatchObject({ ok: true });
  const rests = async (off: () => void, on: () => void) => {
    const had = blocks();
    off();
    await vi.waitFor(() => expect(w.b.landing.resting).toBe(true));
    const going = w.build(wall(0, 4 + 2 * had));
    await pause();
    expect([blocks(), w.b.figure.group.visible]).toEqual([had, false]);
    on();
    return going;
  };
  expect(await rests(() => { page.visibilityState = "hidden"; }, () => { page.visibilityState = "visible"; })).toMatchObject({ ok: true });
  expect(await rests(() => { xr.isPresenting = true; session.visibilityState = "hidden"; }, () => { session.visibilityState = "visible"; })).toMatchObject({ ok: true });
  const had = blocks(), clock = performance.now.bind(performance);
  let away = 0;
  vi.spyOn(performance, "now").mockImplementation(() => clock() + away);
  expect(await rests(() => { session.visibilityState = "hidden"; }, () => { away = AWAY_MS + 1000; session.visibilityState = "visible"; })).toMatchObject({ ok: false, nothingChanged: true, error: expect.stringContaining("away for too long") });
  expect(blocks()).toBe(had);
  clearInterval(pictures);
  w.stop();
}, 30_000);

/** A stage with pictures by hand and a clock of its own. */
function stage() {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const patient = { ms: LANDING_MS, finish: false, off: false, asleep: () => patient.off };
  return { s: new RegionStage(new THREE.Scene(), {} as never, false, patient), patient, take: (ms: number) => { now += ms; } };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

it("works no longer than its limit in one picture, and not at all while it rests", async () => {
  const { s, patient, take } = stage(), per: number[] = [];
  let ms = 0;
  function* work() { for (let i = 0; i < 40; i++) { take(0.3); ms += 0.3; yield; } return "done"; }
  const going = s.assemble(work(), () => true);
  let ended = false;
  void going.then(() => { ended = true; });
  for (let i = 0; i < 100 && !ended; i++) {
    per.push(ms);
    ms = 0;
    if (i === 3) {
      patient.off = true;
      for (let k = 0; k < 10; k++) { s.frame(); await settle(); }
      expect(ms).toBe(0);
      patient.off = false;
    }
    take(14);
    s.frame();
    await settle();
  }
  expect(await going).toBe("done");
  // It looks at the clock after each step, so at most the last one goes over.
  expect(Math.max(...per)).toBeLessThan(LANDING_MS + 0.31);
  expect(per.length).toBeGreaterThanOrEqual(5);
});

// The press comes at the moment itself, not when a look at the clock finds it: a fast machine has the eight walls up in between two looks.
// Seven walls, a room (its foundation cuts the ground, so new pieces of ground are made) and a sign.
const street = { id: "street", job: "s", steps: [...Array.from({ length: 7 }, (_, n) => wall((n % 4) * 5 - 10, n > 3 ? 8 : 0)), { do: "place", kind: "room", set: { x: 0, z: 14, w: 4, d: 4, y: 4, base: 1, blend: 1.5 } }, { do: "place", kind: "sign", set: { text: "High Street", x: 0, z: 4, y: 6 } }] };
/** Presses Stop at one moment of the command that is being put up. */
async function stopAt(moment: string) {
  const w = await forge();
  await w.build(wall(-10, -10));
  const { landing } = w.b, { site } = landing as unknown as { site: ReturnType<typeof w.f.landingSite> }, place = landing.place.bind(landing), { meshes, prepare, install } = site;
  let pressed = 0;
  const press = (at: string) => { if (at === moment && !pressed) { pressed++; w.b.hold(true); } };
  vi.spyOn(landing, "place").mockImplementation((...a) => { const going = place(...a); press("before the worker's answer"); return going; });
  site.meshes = (...a) => { const going = meshes(...a); press("while its meshes are made"); return going; };
  site.prepare = async (...a) => { const made = await prepare(...a); expect(made).toBeTruthy(); press("with every piece made"); return made; };
  site.install = function* (...a) { const work = install(...a); expect(work.next().done).toBe(false); press("with its walls up and its sign to come"); yield "in place"; yield* work; };
  const answer = await w.b.run("build", street);
  press("after it stood");
  expect(pressed).toBe(1);
  return { ...w, answer };
}
const count = (f: Forge) => [f.recipe().studio!.blocks.length, f.recipe().studio!.signs?.length ?? 0];

it.each(["before the worker's answer", "while its meshes are made", "with every piece made"])("Stop %s: nothing of the command goes up, and the same command can come again", async (moment) => {
  const w = await stopAt(moment);
  expect(w.answer).toMatchObject({ ok: false, busy: true, error: STOPPED });
  // Neither does one that comes while it is stopped.
  expect(await w.b.run("build", street)).toMatchObject({ ok: false, busy: true, error: STOPPED });
  expect(count(w.f)).toEqual([1, 0]);
  // The light shapes of what was to come are gone, and their own changes and Undo go on.
  expect(w.b.figure.built()).toBe(true);
  await w.f.change({ ...w.f.blockout.state, sun: 100 });
  await w.f.undo();
  expect(count(w.f)).toEqual([1, 0]);
  w.b.hold(false);
  expect(await w.b.run("build", street)).toMatchObject({ ok: true });
  expect(count(w.f)).toEqual([9, 1]);
  w.stop();
});

it.each(["with its walls up and its sign to come", "after it stood"])("Stop %s: it stands whole and the answer says so, the next one doesn't go up, and Take back takes it away", async (moment) => {
  const w = await stopAt(moment);
  expect(w.answer).toMatchObject({ ok: true, kept: true });
  expect(count(w.f)).toEqual([9, 1]);
  expect(w.b.landing.figures.has("signs")).toBe(true);
  expect(w.raw.get("forge:last")).toBe(w.f.root);
  expect(await w.build(wall(0, -10))).toMatchObject({ ok: false, busy: true, error: STOPPED });
  expect(await w.b.firmly(() => w.b.run("take_back", { id: "back", job: "s" }))).toMatchObject({ ok: true, stays: [] });
  expect(count(w.f)).toEqual([1, 0]);
  w.stop();
});

it("Stop in whichever picture: either all of it stands, or nothing", async () => {
  const w = await forge(), { site } = w.b.landing as unknown as { site: ReturnType<typeof w.f.landingSite> }, { stage } = site;
  await w.build(wall(-10, -10));
  let left = 0, stood = false;
  site.stage = (patient) => {
    const one = stage(patient), flush = one.flush.bind(one);
    // Right as the picture came, before anything goes on.
    one.flush = async () => { await flush(); if (left && !--left) { stood = count(w.f)[0] === 9; w.b.hold(true); } };
    return one;
  };
  let pictures = 0;
  for (let n = 1; n < 200; n++) {
    left = n;
    stood = false;
    const a = await w.b.run("build", { ...street, id: "n" + n });
    if (a.ok) { expect(left > 0 || stood).toBe(true); expect(count(w.f)).toEqual([9, 1]); break; }
    expect([a.error, stood, count(w.f)]).toEqual([STOPPED, false, [1, 0]]);
    pictures++;
    w.b.hold(false);
  }
  expect(count(w.f)).toEqual([9, 1]);
  expect(pictures).toBeGreaterThan(2);
  w.stop();
}, 30_000);

it("Take back goes on while it is stopped", async () => {
  const w = await forge();
  await w.build(wall(0), wall(5));
  w.b.hold(true);
  expect(await w.b.firmly(w.back)).toMatchObject({ ok: true, stays: [] });
  expect(w.f.recipe().studio?.blocks ?? []).toHaveLength(0);
  w.stop();
});
