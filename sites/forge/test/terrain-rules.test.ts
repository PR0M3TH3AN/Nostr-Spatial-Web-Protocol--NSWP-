import { expect, it, vi } from "vitest";
import { Group, MeshLambertMaterial, Scene, type WebGLRenderer } from "three";
import { Blockout } from "../src/blockout.js";
import { decodeKit, encodeKit, original, paint, regionPaint, type Paint } from "../src/catalog.js";
import { highland } from "../src/geology.js";
import { groundMaterials } from "../src/terrain-library.js";
import { groundLayers, type GroundLayer } from "../src/terrain-layers.js";
import { groundColor, hasLayers, LAND_FLOATS, LAYER_FLOATS, layerShares, layersOf, maxGroundLayers, packLand, starterSets, swatchOf } from "../src/terrain-rules.js";
import { landGLSL } from "../src/terrain-shader.js";
import { layout, studio } from "../src/voxel/studio.js";
import { formatNeeded, newRecipe, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { groundMaterial, weathered } from "../src/weathering.js";

const list: GroundLayer[] = [{ material: "meadow" }, { material: "granite", slope: [30, 90], slopeFade: 4 }, { material: "snow", slope: [0, 50], height: [12000, 384000], heightFade: 1000 }];
const world = (p: Partial<Paint>): Recipe => ({ ...newRecipe(5), studio: layout({ ...studio(), surface: "natural", paint: { ...original, ...p } }) });

it("leaves worlds without layers as they were, bytes and all", () => {
  const old = normalize(world({ geology: highland, regions: [{ name: "Canyon", angle: 20 }] }));
  expect(old.format).toBe(1);
  expect(recipeText(old)).not.toContain("layers");
  expect(hasLayers(old.studio!.paint)).toBe(false);
});

it("saves layers in format 36 and reads them back the same", () => {
  const r = normalize(world({ layers: list }));
  expect([r.format, formatNeeded(r.studio)]).toEqual([36, 36]);
  expect(normalize(JSON.parse(recipeText(r)))).toEqual(r);
  expect(normalize(world({ regions: [{ name: "Ridge", layers: list }] })).format).toBe(36);
});

it("refuses a list it can't draw", () => {
  for (const bad of [[], [{ material: "cheese" }], [{ material: "meadow", slope: [40, 40] }], [{ material: "meadow", slope: [-1, 40] }], [{ material: "meadow", height: [0.5, 40] }],
    [{ material: "meadow", tilt: 3 }], [{ material: "meadow", color: 0x1000000 }], Array(maxGroundLayers + 1).fill({ material: "meadow" })])
    expect(() => groundLayers(bad as GroundLayer[])).toThrow();
  expect(() => paint({ ...original, layers: list })).not.toThrow();
});

it("shows each material at its own slope and height, and the bottom one everywhere else", () => {
  const at = (slope: number, m: number) => layerShares(list, slope, m * 1000).map((v) => Math.round(v * 100) / 100);
  expect(at(5, 2)).toEqual([1, 0, 0]);
  expect(at(60, 2)).toEqual([0, 1, 0]);
  expect(at(30, 2)).toEqual([0.5, 0.5, 0]); // halfway on the edge itself
  expect(at(10, 30)).toEqual([0, 0, 1]);
  expect(at(75, 30)).toEqual([0, 1, 0]); // too steep for snow
  for (const s of [0, 22, 47, 90]) for (const m of [-8, 11.5, 300]) expect(at(s, m).reduce((a, b) => a + b)).toBeCloseTo(1, 1);
  // The bottom layer fills what is left whatever it says, and a hidden one is skipped.
  expect(layerShares([{ material: "meadow", slope: [80, 90] }, { material: "mud", off: true }], 0, 0)).toEqual([1, 0]);
});

it("starts from the rules a world has, so the first edit doesn't change its look", () => {
  expect(layersOf(original).map((l) => l.material)).toEqual(["world-grass", "world-soil", "world-rock"]);
  const p = { ...original, geology: { ...highland, snow: 9000 }, angle: 50, earthAngle: 20, blend: 8, regions: [{ name: "Canyon", angle: 25, rock: 0xa04020 }, { name: "New" }] };
  expect(layersOf(p)[2]).toMatchObject({ slope: [50, 90], slopeFade: 8 });
  expect(layersOf(p).at(-1)).toMatchObject({ material: "snow", height: [9000, 384000] });
  expect(layersOf(p, 1)[2]).toMatchObject({ color: 0xa04020, slope: [25, 90] });
  // Once the world has layers, an area with rules of its own keeps them and an empty one follows the world.
  const q = { ...p, layers: list };
  expect(layersOf(q, 1)).toEqual(layersOf(p, 1));
  expect(layersOf(q, 2)).toEqual(list);
  expect(regionPaint(q, 1).layers).toBeUndefined();
});

it("gives every material a name, a colour and a place in the shader's block", () => {
  expect(new Set(groundMaterials.map((m) => m.id)).size).toBe(groundMaterials.length);
  for (const m of groundMaterials) {
    expect(groundLayers([{ material: m.id }])).toEqual([{ material: m.id }]);
    expect(swatchOf(original, { material: m.id })).toBeGreaterThan(0);
  }
  for (const s of starterSets) expect(groundLayers(s.layers)).toEqual(s.layers);
  const data = packLand({ ...original, layers: list, regions: [{ name: "A", layers: [{ material: "world-rock" }] }] }, () => 2);
  expect(data.length).toBe(LAND_FLOATS);
  expect([...data.slice(0, 4)]).toEqual([3, 1, 3, 3]);
  // Top first: snow, granite, and the meadow under them without an edge.
  expect([data[4 + 4], data[4 + LAYER_FLOATS]]).toEqual([12, 30]);
  expect([...data.slice(4 + 2 * LAYER_FLOATS, 4 + 2 * LAYER_FLOATS + 2)]).toEqual([-1e4, 1e4]);
  expect(data[4 + maxGroundLayers * LAYER_FLOATS + 22]).toBe(2); // the world's rock brings its texture
  expect(data[4 + 22]).toBe(-1);
});

it("reads no extra texture for a layer, however many there are", () => {
  // The grain up close and the painted areas are the two reads the four old rules made as well.
  // Seen from high above there are two more, for edges that don't show the noise's repeat.
  const above = /if\(fromAbove>0\.\)\{[^}]*\}/;
  expect(landGLSL.match(above)?.[0].match(/texture\w*\(/g)).toHaveLength(2);
  expect(landGLSL.replace(above, "").match(/texture\w*\(/g)).toHaveLength(2);
});

it("sends a moved slider to the graphics chip alone, without a new program", () => {
  const gl = { UNIFORM_BUFFER: 1, DYNAMIC_DRAW: 2, isContextLost: () => false, isBuffer: () => true, createBuffer: vi.fn(() => ({})), bindBuffer: vi.fn(), bufferData: vi.fn(), bufferSubData: vi.fn(), bindBufferBase: vi.fn() };
  const mat = groundMaterial(), shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "", fragmentShader: "" };
  const renderer = { getContext: () => gl } as unknown as WebGLRenderer;
  mat.onBeforeCompile(shader as never, renderer);
  const b = new Blockout(new Scene(), new Group(), mat);
  b.apply(layout({ ...studio(), surface: "natural", paint: original }));
  expect(shader.uniforms.forgeLandOn.value).toBe(false);
  b.apply(layout({ ...studio(), surface: "natural", paint: { ...original, layers: list } }));
  expect(shader.uniforms.forgeLandOn.value).toBe(true);
  const version = mat.version, sent = gl.bufferSubData.mock.calls.length;
  mat.land({ ...original, layers: list });
  expect(gl.bufferSubData.mock.calls.length).toBe(sent); // nothing moved, nothing sent
  mat.land({ ...original, layers: [list[0], { ...list[1], slope: [31, 90] }, list[2]] });
  expect(gl.bufferSubData.mock.calls.length).toBe(sent + 1);
  expect([mat.version, gl.createBuffer.mock.calls.length]).toEqual([version, 1]);
  // Any other terrain in the same renderer shares the buffer, and a page without WebGL 2 is left alone.
  weathered(new MeshLambertMaterial(), true).onBeforeCompile({ uniforms: {}, vertexShader: "", fragmentShader: "" } as never, renderer);
  expect(gl.createBuffer).toHaveBeenCalledTimes(1);
  expect(() => groundMaterial().onBeforeCompile({ uniforms: {}, vertexShader: "", fragmentShader: "" } as never, {} as never)).not.toThrow();
});

it("colours small maps by the same layers, and a kit carries them", async () => {
  const p = { ...original, layers: list };
  expect(groundColor(p, 0, 0)).toBe(swatchOf(p, list[0]));
  expect(groundColor(p, 80, 0)).toBe(swatchOf(p, list[1]));
  const kit = { v: 1 as const, name: "Peaks", paint: p, build: { snap: 500, height: 3000, thickness: 200, finish: "gray" as const }, raise: 1500, dig: 1500 };
  expect((await decodeKit(await encodeKit(kit))).paint.layers).toEqual(list);
});
