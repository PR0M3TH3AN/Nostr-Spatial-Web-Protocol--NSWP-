import { expect, it, vi } from "vitest";
import { collections, decodeKit, encodeKit, original } from "../src/catalog.js";
import { coatings, mapKeys, slots, textures, type FinishLayer, type PaintLayer } from "../src/environment.js";
import { bake, blend, gradient, maskWeight, sampler, side, source } from "../src/material-bake.js";
import { MaterialAtlas } from "../src/material-atlas.js";
import { applyMaterial, decodeMaterial, encodeMaterial } from "../src/material-library.js";
import { starterMaterials } from "../src/finish-presets.js";
import { insertStop } from "../src/layer-tools.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { studio, layout } from "../src/voxel/studio.js";
import { normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";

const layer = (color = 0xffffff): PaintLayer => ({
  blend: "Normal",
  opacity: 100,
  noise: source(),
  ramp: [
    [0, 0],
    [100, color],
  ],
});
function mapped(): PaintLayer {
  const l = layer();
  l.mask = [source(4, 22), 30, 25, 0];
  mapKeys.forEach((k, i) => (l[k] = [source(i + 1, 22 + i), 8, 96]));
  return l;
}
it("tiles every noise family with fractional scale, rotation, distortion and detail", () => {
  for (let i = 0; i < textures.length - 1; i++) {
    const f = sampler([i, 137, 42, 83, 39, 123, 47]);
    expect(f(0.17, 0.27)).toBeCloseTo(f(-0.83, 1.27), 10);
    expect(f(0.4, 1 - 1e-9)).toBeCloseTo(f(0.4, 0), 5);
    expect(f(1 - 1e-9, 0.94)).toBeCloseTo(f(0, 0.94), 5);
    const values = Array.from({ length: 80 }, (_, i) => f(i / 80, 0.45));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(new Set(values).size).toBeGreaterThan(2);
  }
});
it("inserts a linear-light stop into the biggest free interval and keeps endpoints", () => {
  const { ramp } = layer();
  expect(insertStop(ramp)).toBe(1);
  expect(ramp[1]).toEqual([50, 0xbcbcbc]);
  expect(gradient(ramp, 0.5, 2)).toBeCloseTo(0.5, 2);
  ramp[1] = [12, 0xff0000];
  expect(insertStop(ramp)).toBe(2);
  expect(ramp.map((s) => s[0])).toEqual([0, 12, 56, 100]);
  expect(gradient(ramp, 0.12, 0)).toBe(1);
  expect(gradient(ramp, 0.12, 2)).toBe(0);
});
it("combines ordered layers, mask feather and inversion in premultiplied color", () => {
  const red = layer(0xff0000),
    blue = layer(0x0000ff);
  red.ramp[0][1] = red.ramp[1][1];
  blue.ramp[0][1] = blue.ramp[1][1];
  const pixel = (...layers: PaintLayer[]) => Array.from(bake({ layers }, 1).slice(0, 4));
  expect(pixel(red, blue)).toEqual([0, 0, 255, 255]);
  expect(pixel(blue, red)).toEqual([255, 0, 0, 255]);
  blue.opacity = 50;
  expect(pixel(blue)).toEqual([0, 0, 128, 128]);
  blue.mask = [source(), 50, 20, 0];
  blue.mask[0][3] = 0;
  expect(maskWeight(blue.mask, 0.5)).toBe(0.5);
  expect(pixel(red, blue)).toEqual([191, 0, 64, 255]);
  blue.mask[2] = 0;
  blue.mask[3] = 1;
  expect(pixel(red, blue)).toEqual(pixel(red));
  expect(pixel(blue, { ...red, off: true })).toEqual([0, 0, 0, 0]);
  expect(blend(0.25, 0.5, "Multiply")).toBe(0.125);
  expect(blend(0.25, 0.5, "Screen")).toBe(0.625);
  expect(blend(0.25, 0.5, "Overlay")).toBe(0.25);
  expect(blend(0.75, 1, "Overlay")).toBe(1);
});
it("keeps each packed response independent when another channel changes seed", () => {
  const l = mapped(),
    n = 16,
    base = bake({ layers: [l] }, n);
  expect(bake({ layers: [structuredClone(l)] }, n)).toEqual(base);
  for (const [i, k] of mapKeys.entries()) {
    const copy = structuredClone(l);
    copy[k]![0][2]++;
    const updated = bake({ layers: [copy] }, n);
    const changed = new Set<number>();
    updated.forEach((v, j) => {
      if (v !== base[j]) changed.add(j < 4 * n * n ? -1 : j % 4);
    });
    expect(changed).toEqual(new Set([i]));
  }
});
it("rejects invalid layers, sources, masks, bounds and injected fields", () => {
  for (const patch of [
    { noise: source(textures.indexOf("image")) },
    { noise: source(0, 256) },
    { noise: [0, 0, 1, 50, 0, 0, 25] },
    {
      ramp: [
        [0, 9],
        [0, 10],
        [100, 11],
      ],
    },
    {
      ramp: [
        [5, 1],
        [100, 2],
      ],
    },
    {
      ramp: [
        [0, 0],
        [100, 0x1000000],
      ],
    },
    { ramp: [0, 1, 2, 3, 4, 5, 100].map((x) => [x, 0]) },
    { mask: [source(), 0, 1, 2] },
    { bump: [source(), 1, 101] },
    { rough: [source(), 0] },
    { shine: [source(), 0.5, 2] },
    { off: false },
    { blend: "eval" },
    { url: "example" },
    { opacity: 101 },
  ])
    expect(() => coatings({ finishes: { grass: { layers: [{ ...layer(), ...patch } as PaintLayer] } } })).toThrow();
  for (const layers of [[], Array(5).fill(layer())]) expect(() => coatings({ finishes: { gray: { layers } } })).toThrow();
  expect(() => applyMaterial({ ...original }, "water", { name: "Ice", layer: { color: 0, layers: [layer()] } })).toThrow();
  expect(() => coatings({ finishes: { deep: { layers: [layer()] } } })).toThrow();
});
it("round-trips a full nine-slot kit and a standalone material without aliasing", async () => {
  const l = mapped();
  l.ramp = [0, 10, 20, 40, 60, 100].map((v) => [v, 0xffffff]);
  const f: FinishLayer = { color: 0x909090, pattern: "image", layers: Array.from({ length: 4 }, () => structuredClone(l)) };
  const material = { name: "Pewter", layer: f, tile: "a".repeat(256) };
  const code = await encodeMaterial(material);
  expect(code.length).toBeLessThanOrEqual(2560);
  expect(await decodeMaterial(code)).toEqual(material);
  await expect(decodeMaterial(code.replace("Pewter", "Copper"))).rejects.toThrow();
  const paint = structuredClone(original);
  for (const slot of slots.slice(0, 9)) applyMaterial(paint, slot, material);
  const kit = { ...collections[0], paint };
  const shared = await encodeKit(kit);
  expect(shared.length).toBeLessThanOrEqual(24576);
  expect(await decodeKit(shared)).toEqual(kit);
  await expect(decodeKit(shared.replace("Normal", "Screen"))).rejects.toThrow();
  paint.finishes!.gray!.layers![0].ramp[0][1] = 0;
  expect(f.layers![0].ramp[0][1]).toBe(0xffffff);
  expect(paint.finishes!.grass!.layers![0].ramp[0][1]).toBe(0xffffff);
});
it("replays an ordinary layered finish through co-op, a world reload and undo", async () => {
  const before = studio(),
    paint = structuredClone(original);
  applyMaterial(paint, "shore", { name: "Clay", layer: { color: 12, layers: [layer(), mapped()] } });
  const after = layout({ ...before, paint });
  const r = applyEdit(normalize({ seed: 2, studio: before }), difference(before, after));
  expect(r.studio).toEqual(after);
  expect(await stateRoot(JSON.parse(recipeText(r)))).toBe(await stateRoot(r));
  expect(applyEdit(r, difference(after, before)).studio).toEqual(before);
});
it("produces the same packed bytes without a worker, including the wrap rows", () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", undefined);
  try {
    const atlas = new MaterialAtlas(),
      f = { color: 42, layers: [mapped(), layer()] };
    const notify = vi.fn();
    expect(atlas.sample(f, notify)).toBeUndefined();
    expect(notify).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(notify).toHaveBeenCalledOnce();
    const expected = bake(f);
    expect(atlas.sample(f, notify)?.every((v, i) => v === expected[i])).toBe(true);
    expect(atlas.texture.value.image.width).toBe(1);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it("shares one bake between slots and preview, skips obsolete jobs and ignores removed finishes", () => {
  vi.useFakeTimers();
  const postMessage = vi.fn(),
    terminate = vi.fn(),
    notify = vi.fn();
  let worker: { onmessage: (e: { data: Uint8Array }) => void };
  vi.stubGlobal(
    "Worker",
    class {
      postMessage = postMessage;
      terminate = terminate;
      onmessage!: (e: { data: Uint8Array }) => void;
      constructor() {
        worker = this;
      }
    },
  );
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  try {
    const atlas = new MaterialAtlas(),
      f = { color: 1, layers: [layer()] };
    const pixels = new Uint8Array(side * side * 8);
    atlas.apply({ finishes: { grass: { color: 2 } } });
    expect(postMessage).not.toHaveBeenCalled();
    expect(atlas.texture.value.image.width).toBe(1);
    atlas.apply({ finishes: { grass: f, rock: f } });
    expect(atlas.sample(f, notify)).toBeUndefined();
    worker!.onmessage({ data: pixels });
    expect(atlas.sample(f, notify)).toBe(pixels);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(atlas.texture.value.layerUpdates).toEqual(new Set([0, 1, 4, 5]));
    for (const color of [2, 3, 4]) atlas.apply({ finishes: { grass: { ...f, color } } });
    worker!.onmessage({ data: pixels });
    expect(postMessage).toHaveBeenCalledTimes(3);
    expect(postMessage.mock.calls[2][0].color).toBe(4);
    atlas.apply({});
    worker!.onmessage({ data: pixels });
    expect(atlas.ready.some(Boolean)).toBe(false);
    vi.advanceTimersByTime(12001);
    expect(terminate).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("shares the starting finishes as editable recipes and bakes their masked layers deterministically", async () => {
  const examples = starterMaterials();
  for (const m of examples) {
    const copy = await decodeMaterial(await encodeMaterial(m));
    expect(copy).toEqual(m);
    const paint = structuredClone(original);
    applyMaterial(paint, "gray", copy);
    const kit = await decodeKit(await encodeKit({ ...collections[0], paint }));
    expect(kit.paint.finishes?.gray).toEqual(m.layer);
    if (!m.layer.layers) continue;
    expect(m.layer.layers[1].mask).toBeDefined();
    const pixels = bake(m.layer, 32);
    expect(bake(kit.paint.finishes!.gray!, 32)).toEqual(pixels);
    copy.layer.layers![1].off = true;
    expect(bake(copy.layer, 32)).not.toEqual(pixels);
  }
  expect(bake(examples[0].layer, 32)).not.toEqual(bake(examples[1].layer, 32));
});
