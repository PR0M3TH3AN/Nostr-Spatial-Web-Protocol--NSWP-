import { it, expect } from "vitest";
import { surfaceWeights, changedSurfaces } from "../src/voxel/surface.js";
import { studio, layout, type Mark } from "../src/voxel/studio.js";
import { meshChunk } from "../src/voxel/mc.js";
import { processes, N } from "../src/voxel/flow.js";
import { transport } from "../src/voxel/transport.js";
import { normalize, stateRoot, recipeText, type Stroke } from "../src/voxel/recipe.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { collections, encodeKit, decodeKit, paint } from "../src/catalog.js";
import { highland } from "../src/geology.js";
import { landforms, presets } from "../src/voxel/forms.js";
import { chunkField, fieldReader } from "../src/voxel/field.js";
const base = normalize({ seed: 41, terrain: { heightMm: 0 }, studio: studio() });
const trail: Mark = { kind: "soil", radius: 2000, points: [[0, 0, 4000]], facing: [2], softness: 100 };
it.each(landforms)("replays %s across kits, collaboration and the render and walking fields", async (form) => {
  const [radius, height, noise, scale] = presets[form];
  const brush = { op: "add" as const, form, radius, height, noise, scale, core: 25, curve: "round" as const };
  const kit = { ...collections[5], brush };
  expect((await decodeKit(await encodeKit(kit))).brush).toEqual(brush);
  const r = applyEdit(base, {
    stroke: {
      id: 1,
      op: "add",
      radiusMm: radius,
      profile: { form, height, noise, scale, core: 25, curve: "round" },
      pointsMm: [
        [0, 4000, -1000],
        [0, 4000, 1000],
      ],
    },
  });
  const read = fieldReader(r);
  const f = chunkField(r, { cx: 0, cy: 0, cz: 0 });
  let raised = false;
  for (let x = 0; x <= 16; x++) {
    const i = x + 1 + f.size * (17 + f.size);
    expect(f.values[i]).toBe(read(x * 250, 4000, 0));
    if (f.values[i] < 0) raised = true;
  }
  expect(raised).toBe(true);
  expect(await stateRoot(r)).toBe(await stateRoot(JSON.parse(recipeText(r))));
});
const cell = { cx: 0, cy: 0, cz: 0 };
it("paints a floor without bleeding onto the arch, cliff, or other side of the slab", () => {
  const paint = surfaceWeights(
    [trail],
    cell,
    new Float32Array([0, 4, 0, 0, 5, 0, 0, 4.1, 0, 0, 4, 0, 1, 4, 0]),
    new Float32Array([0, 1, 0, 0, 1, 0, 0, -1, 0, 1, 0, 0, 0, 1, 0]),
  );
  expect([paint[1], paint[9], paint[17], paint[25], paint[33]]).toEqual([255, 0, 0, 0, 128]);
  const wall = { ...trail, facing: [0] };
  const v = new Float32Array([0, 4, 0]),
    n = new Float32Array([1, 0, 0]);
  expect(surfaceWeights([wall], cell, v, n)[1]).toBe(255);
  expect(surfaceWeights([wall, { ...wall, kind: "restore" }], cell, v, n)[1]).toBe(0);
});
it("keeps both weights across the negative seam and replays paint in co-op", async () => {
  const marks: Mark[] = [
    { ...trail, kind: "sand" },
    { ...trail, points: [[1000, 0, 4000]] },
  ];
  const next = layout({ ...studio(), marks }),
    r = applyEdit(base, difference(studio(), next));
  expect(await stateRoot(r)).toBe(await stateRoot(JSON.parse(recipeText(r))));
  for (const cx of [-1, 0]) {
    const w = surfaceWeights(marks, { ...cell, cx }, new Float32Array([0, 4, 0]), new Float32Array([0, 1, 0]));
    expect([w[1], w[3]]).toEqual([128, 128]);
    expect(changedSurfaces(r, base).has(cx + ",0,0")).toBe(true);
  }
  expect(() => layout({ ...studio(), marks: [{ ...trail, facing: [6] }] })).toThrow();
  expect(() => layout({ ...studio(), marks: [{ ...trail, facing: [] }] })).toThrow();
});
it("bounded kit geology survives capture and rejects invalid minerals", async () => {
  const k = { ...collections[1], paint: { ...collections[1].paint, geology: highland } };
  expect(await decodeKit(await encodeKit(k))).toEqual(k);
  expect(() => paint({ ...k.paint, geology: { ...highland, cover: "foreign" as never } })).toThrow();
});

it.each(processes)("bakes a bounded %s patch once, then replays without wind or simulation", async (pattern) => {
  const hill = normalize({ ...base, edits: [{ id: 1, op: "add", radiusMm: 2300, pointsMm: [[0, 4000, 0]] }] });
  const profile = { height: 650, scale: 1750, core: 40, curve: "round" as const, noise: 80 };
  const s: Stroke = { id: 2, op: "erode", pattern, pointsMm: [[0, 6000, 0]], radiusMm: 4000, strength: 3, profile };
  const flow = transport(hill, s);
  expect(flow.length).toBe(N * N);
  expect(flow.reduce((a, b) => a + b)).toBe(0);
  expect(Math.max(...flow)).toBeGreaterThan(0);
  expect(Math.min(...flow)).toBeLessThan(0);
  expect(transport(hill, s)).toEqual(flow);
  expect(() => normalize({ ...hill, edits: [{ ...s, flow: [99999, ...flow.slice(1)] }] })).toThrow();
  const r = applyEdit(hill, { stroke: { ...s, flow } });
  const windy = normalize({ ...r, studio: { ...r.studio, wind: { heading: 270, strength: 100, gust: 10 } } });
  const read = fieldReader(windy),
    old = fieldReader(hill);
  let change = 0;
  const field = chunkField(r, { cx: 0, cy: 0, cz: 0 });
  for (let i = 0; i <= 14; i++)
    for (let j = 0; j <= 14; j++) {
      const x = i * 250,
        z = j * 250;
      change += Math.abs(read.top(x, z) - old.top(x, z));
      expect(field.values[i + 1 + field.size * (25 + field.size * (j + 1))]).toBe(read(x, 6000, z));
    }
  expect(change).toBeGreaterThan(20);
  const brush = { op: "erode" as const, pattern, radius: 4000, strength: 3, ...profile };
  expect((await decodeKit(await encodeKit({ ...collections[5], brush }))).brush).toEqual(brush);
});

it("bakes consistent cavities and moisture at borders without changing geometry", () => {
  const r = normalize({ ...base, edits: [{ id: 1, op: "dig", radiusMm: 2000, pointsMm: [[0, 5000, 4000]] }] });
  function seam(cx: number) {
    const f = chunkField(r, { cx, cy: 0, cz: 0 }),
      m = meshChunk(f, 250, true),
      plain = meshChunk(f, 250);
    expect(m.indices).toEqual(plain.indices);
    expect(m.positions).toEqual(plain.positions);
    expect(m.relief!.length).toBe((m.positions.length / 3) * 2);
    const rows: string[] = [];
    for (let i = 0; i < m.positions.length; i += 3)
      if (m.positions[i] === 0) {
        rows.push([m.positions[i + 1], m.positions[i + 2], m.relief![(i / 3) * 2], m.relief![(i / 3) * 2 + 1]].join(","));
      }
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.some((row) => Number(row.split(",")[2]) > 0)).toBe(true);
    return rows.sort();
  }
  expect(seam(-1)).toEqual(seam(0));
});

it("allows a separate paint stamp and sculpt preset with bounded kit data", async () => {
  const kit = {
    ...collections[1],
    paint: { ...collections[1].paint, geology: highland },
    coating: { radius: 1250, layer: "mineral" as const, softness: 70 },
    brush: {
      op: "erode" as const,
      pattern: "rainshadow" as const,
      radius: 4000,
      height: 1400,
      scale: 4000,
      curve: "ridge" as const,
      noise: 70,
      core: 40,
      strength: 2,
    },
  };
  const code = await encodeKit(kit);
  expect(code.length).toBeLessThanOrEqual(1024);
  expect(await decodeKit(code)).toEqual(kit);
  await expect(encodeKit({ ...kit, coating: { ...kit.coating, radius: 9000 } })).resolves.toBeTruthy();
  await expect(encodeKit({ ...kit, coating: { ...kit.coating, radius: 1_000_001 } })).rejects.toThrow();
  await expect(encodeKit({ ...kit, brush: { ...kit.brush, pattern: "script" as never } })).rejects.toThrow();
});
it("uses wind direction only when baking, and thermal transfer leaves flat areas alone", () => {
  const s: Stroke = {
    id: 1,
    op: "erode",
    pattern: "wind",
    pointsMm: [[0, 4000, 0]],
    radiusMm: 3500,
    strength: 3,
    profile: { height: 650, scale: 1750, core: 40, curve: "round", noise: 80 },
  };
  const east = transport(base, s);
  const west = transport({ ...base, studio: { ...studio(), wind: { heading: 270, gust: 0, strength: 80 } } }, s);
  const centre = (a: number[]) => a.reduce((m, v, i) => m + v * (i % N), 0);
  expect(centre(east)).toBeGreaterThan(0);
  expect(centre(west)).toBeLessThan(0);
  expect(transport(base, { ...s, pattern: "thermal" }).some(Boolean)).toBe(false);
});
