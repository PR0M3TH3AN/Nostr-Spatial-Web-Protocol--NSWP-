// Putting things high up on a mountain or down in a valley, as somebody does it: shut for one release, then open.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Forge } from "../src/forge.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { anyHeight, heightsFor, tooHigh } from "../src/new-kinds.js";
import { onTallMaps, usual } from "../src/heights.js";
import { site } from "../src/fx-data.js";
import { seat } from "../src/agent-camp.js";
import { memory } from "./device-memory.js";
import { made } from "./workshop-page.js";
import { buildPage } from "./build-page.js";

class FlatGround {
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null, mesh: null } }));
  }
}
const H = 160000, id = "0123456789ab";
beforeEach(() => { anyHeight.open = true; });
afterEach(() => { anyHeight.open = false; vi.unstubAllGlobals(); });
/** A tall map whose ground is flat at this height, in m. */
const mountain = (ground: number, more: object = {}) => normalize({ seed: 7, boundsMm: [-H, -128000, -H, H, 384000, H], terrain: { baseMm: ground * 1000, heightMm: 0 }, studio: { ...studio(), ...more },
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[120000, ground * 1000, 120000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] } as never);
/** The whole Forge on it. */
async function forge(ground: number, more: object = {}) {
  vi.stubGlobal("Worker", FlatGround);
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ dataset: {}, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) });
  vi.stubGlobal("Image", class {}); vi.stubGlobal("matchMedia", () => ({ matches: false })); vi.stubGlobal("localStorage", memory().store);
  const kit = { scene: new T.Scene(), head: new T.Vector3(), editView: (fn: () => void) => fn(), sign: () => new T.Sprite(), sound() {}, note() {},
    controls: { say() {}, add() {}, signal() {}, means: () => ({ done() {} }) } } as unknown as WorldKit;
  const f = new Forge(kit, mountain(ground, more));
  await f.build(); await vi.waitFor(() => expect(f.ready).toBe(true));
  return f;
}
const things = (y: number): Record<string, Partial<Studio>> => ({
  Effects: { effects: [{ ...site("Emitter"), y }] },
  Decals: { decals: [{ kind: "Crack", x: 0, y, z: 0, angle: 0, size: 800, normal: [0, 1000, 0] }] },
  Signs: { signs: [{ id, x: 0, y, z: 0, yaw: 0, tilt: 0, width: 1000, color: 0, text: "Hi", next: "", font: "serif", style: "Plaque", action: "none", channel: 1 }] },
  Doors: { zones: [{ id, kind: "boundary", x: 0, y, z: 0, w: 2000, h: 2000, d: 2000, yaw: 0, channel: 1 }] },
  "The entrance": { entities: [{ id: "main-entrance", kind: "spawn", x: 0, z: 4000, yaw: 0, floor: y }] },
});

it.each([200, -60])("puts a model down on ground at %i m with one press, and Undo and Redo take it away and back", async (ground) => {
  const f = await forge(ground), poses = () => f.blockout.state.models?.[0]?.poses ?? [];
  f.placeModel(seat, 0, 100, false, true); f.begin(new T.Vector3(2, ground, 3), "mouse");
  await vi.waitFor(() => expect(poses()).toMatchObject([{ x: 2000, y: ground * 1000, z: 3000 }]));
  expect(f.recipe().format).toBe(51);
  // It stands there, not at the old limit.
  f.objects!.placement(f.blockout.state.models![0]!.hash, 0)!;
  expect(new T.Vector3().setFromMatrixPosition(f.objects!.placement(f.blockout.state.models![0]!.hash, 0)!).y).toBeCloseTo(ground, 3);
  await vi.waitFor(() => expect(f.ready).toBe(true));
  await f.undo(); expect([poses(), f.recipe().format]).toEqual([[], 5]);
  await f.redo(); expect([poses().length, f.recipe().format]).toEqual([1, 51]);
});

it("while it is shut, says plainly how high each thing can stand for now, and changes nothing", async () => {
  anyHeight.open = false;
  const f = await forge(200), was = f.blockout.state;
  f.placeModel(seat, 0, 100, false, true); f.begin(new T.Vector3(2, 200, 3), "mouse");
  expect(f.refused.why).toBe("Models can stand up to 24 m high for now.");
  for (const [name, put] of Object.entries(things(200000))) {
    await f.change({ ...was, ...put });
    expect(f.refused.why).toMatch(new RegExp("^" + name + " .* up to 24 m high for now\\.$"));
  }
  for (const [name, put] of Object.entries(things(-60000))) {
    await f.change({ ...was, ...put });
    expect(f.refused.why).toMatch(new RegExp("^" + name + " .* no lower than -8 m for now\\.$"));
  }
  expect(f.blockout.state).toBe(was);
});

it("takes more of them where a world has some already, and offers the tools the same heights", () => {
  anyHeight.open = false;
  const low = studio(), high = { ...studio(), ...things(200000).Signs } as Studio;
  expect([tooHigh(high, low, true) !== undefined, tooHigh(high, high, true), tooHigh(low, high, true)]).toEqual([true, undefined, undefined]);
  expect([heightsFor(true, low), heightsFor(true, high), heightsFor(false, high)]).toEqual([usual, onTallMaps, usual]);
  anyHeight.open = true;
  expect([heightsFor(true, low), heightsFor(false, low)]).toEqual([onTallMaps, usual]);
});

it("says nothing of the next release where a map isn't tall: things never stand higher there", async () => {
  for (const open of [false, true]) {
    anyHeight.open = open;
    expect(tooHigh({ ...studio(), ...things(30000).Effects } as Studio, studio(), false)).toBe("Effects can stand up to 24 m high.");
    expect(tooHigh({ ...studio(), ...things(-9000).Signs } as Studio, studio(), false)).toBe("Signs and buttons can hang no lower than -8 m.");
  }
  const flat = made();
  expect(await flat.build("a", [{ do: "place", kind: "sign", set: { x: 0, z: 0, y: 30, text: "Up" } }])).toMatchObject({ ok: false, error: expect.not.stringContaining("for now") });
});

it("answers a trial of an effect as it answers the effect", async () => {
  anyHeight.open = false;
  const t = made(mountain(200)), steps = [{ do: "place", effect: "Smoke", x: 0, z: 0 }];
  let n = 0;
  const effect = (more = {}) => t.run("effect", { id: "e" + ++n, steps, ...more });
  const no = { ok: false, nothingChanged: true, error: "Effects can stand up to 24 m high for now." };
  expect(await effect({ try: true })).toMatchObject(no);
  expect(await effect()).toMatchObject(no);
  anyHeight.open = true;
  expect(await effect({ try: true })).toMatchObject({ ok: true, try: true });
  expect(t.state().effects ?? []).toHaveLength(0);
});

it("counts Y from the ground high up, and from the crate for paint that lies on one", async () => {
  const list = [{ ...site("Crate"), x: 0, y: 200500, z: 0 }, { ...site("Paint"), x: 0, y: 400, z: 0, support: 1 }, { ...site("Emitter"), x: 0, y: 201000, z: 0 }];
  const { f, row } = await buildPage(mountain(200, { effects: list }));
  f.blockout.soil = () => 200000;
  const range = (at: number) => { f.fx.selected = at; const { slider } = row("fg-fx-pos-y"), low = f.fx.current.y - slider!.value(); return [low, low + (slider!.max as () => number)()]; };
  expect(range(1)).toEqual([-8000, 24000]);
  expect(range(2)).toEqual([192000, 224000]);
});

it.each([200, -60])("lets people arrive on a floor that stands on ground at %i m", async (ground) => {
  const y = ground * 1000, floor = { type: "floor", x: -5000, y: y + 700, z: -1000, w: 10000, d: 10000, h: 300, thickness: 300, finish: "gray" };
  const f = await forge(ground, { blocks: [floor], entities: [{ id: "main-entrance", kind: "spawn", x: 0, z: 4000, yaw: 0, floor: y + 1000 }] });
  expect(f.checkEntrance().spots[0]).toMatchObject({ y: y + 1000, issue: "" });
});

it("tells a builder that works through commands the same, and lets it take back what it took away", async () => {
  anyHeight.open = false;
  const t = made(mountain(200)), sign = { do: "place", kind: "sign", set: { x: 0, z: 0, text: "Summit" } };
  expect(await t.build("a", [sign])).toMatchObject({ ok: false, nothingChanged: true, error: "Signs and buttons can hang up to 24 m high for now." });
  anyHeight.open = true;
  const [name] = (await t.build("a", [sign])).pieces;
  expect(t.state().signs![0]!.y).toBeGreaterThanOrEqual(200000);
  await t.build("b", [{ do: "remove", piece: name }]);
  expect(t.state().signs ?? []).toHaveLength(0);
  anyHeight.open = false;
  expect(await t.back("b")).toMatchObject({ ok: true });
  expect(t.state().signs).toHaveLength(1);
});
