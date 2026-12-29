// The two sliders that write a water's height, as the menu runs them, on a map that goes from -128 to 384 m.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createControls } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { highWater, openBanks } from "../src/new-kinds.js";
import { authoring } from "../src/tools.js";
import { normalize, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { memory } from "./device-memory.js";

const nothing = (own: object = {}): any => new Proxy(own, { get: (o: any, k) => (k in o ? o[k] : k === "then" || typeof k === "symbol" ? undefined : () => undefined) });
beforeEach(() => {
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("document", nothing({ baseURI: "https://forge.test/", createElement: () => nothing({ width: 1, height: 1, style: {}, dataset: {}, getContext: () => pen }), querySelector: () => null }));
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("window", nothing());
  vi.stubGlobal("location", new URL("https://forge.test/"));
});
afterEach(() => { highWater.open = openBanks.open = false; vi.unstubAllGlobals(); });

const tall = (level: number, sea: number) => normalize({ seed: 4, boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000], terrain: { baseMm: 10000, heightMm: 0 },
  edits: [{ id: 1, op: "add", radiusMm: 16000, pointsMm: [[-140000, 10000, -140000]], profile: { curve: "round", core: 0, height: 10, noise: 0, scale: 8000, pitchMm: 1000 } }],
  studio: { ...studio(), sea, marks: [{ kind: "pond", enclosed: true, natural: true, after: 1, radius: 1500, depth: 700, points: ([[6000, 0], [0, 6000], [-6000, 0], [0, -6000], [6000, 0]] as const).map(([x, z]) => [x, z, level]) }] } });

/** Slides a row as far down and as far up as it goes, and past both ends, and gives back every world that asks for. */
async function slid(r: Recipe, id: string) {
  const controls = createControls({ title: "Forge" });
  const kit: any = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), head: new THREE.Vector3(0, 1.6, 0), controls, sign: () => new THREE.Sprite(), editView: (c: () => void) => c(), sound() {}, note() {}, audio: nothing({ context: nothing(), voices: [] }) };
  const f = new Forge(kit, r), made: Recipe[] = [];
  controls.addSection({ id: "my-worlds", label: "My Worlds" }); controls.addSection({ id: "world-settings", label: "World Settings" });
  authoring(kit, f, []);
  f.blockout.halfExtent = r.boundsMm[3]; f.blockout.maxHeightM = r.boundsMm[4] / 1000;
  f.blockout.apply(r.studio!);
  f.panel = "nature"; f.blockout.tool = "land"; f.blockout.layer = "pond";
  f.change = (async (s: Studio) => { made.push(normalize({ ...r, format: undefined, studio: s })); }) as never;
  for (const value of ["0", "3200", "3201", "51200", "99999", "-5"]) { controls.run(id, value); await Promise.resolve(); }
  return made;
}

it.each(["fg-water-pond-level", "fg-water-level"])("%s stays between -8 and 24 m while higher water isn't written", async (id) => {
  highWater.open = openBanks.open = false;
  const made = await slid(tall(9935, 2000), id), at = made.map((r) => id === "fg-water-level" ? r.studio!.sea : r.studio!.marks![0]!.points[0]![2]);
  expect([Math.min(...at as number[]), Math.max(...at as number[])]).toEqual([-8000, 24000]);
  expect(made.every((r) => (r.format ?? 0) < 49)).toBe(true);
});

it.each(["fg-water-pond-level", "fg-water-level"])("%s goes as high and as low as the map, once higher water is written", async (id) => {
  highWater.open = openBanks.open = true;
  const made = await slid(tall(9935, 2000), id), at = made.map((r) => id === "fg-water-level" ? r.studio!.sea : r.studio!.marks![0]!.points[0]![2]);
  expect([Math.min(...at as number[]), Math.max(...at as number[])]).toEqual([-128000, 384000]);
});
