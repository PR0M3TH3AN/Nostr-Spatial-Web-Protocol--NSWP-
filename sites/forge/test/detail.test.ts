import { FrameWindow, detailReading } from "../src/performance.js";
import { expect, it } from "vitest";
import * as T from "three";
import { detailAt, terrainDetail } from "../src/detail.js";
import { Planting, template } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { PlacedModels } from "../src/studio-instances.js";
import { Coast } from "../src/coast.js";
import { Landscape } from "../src/landscape.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { footprint, layout, studio } from "../src/voxel/studio.js";
import { trace } from "../src/voxel/sketch.js";
import { normalize } from "../src/voxel/recipe.js";
import { chunkField } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { distantIndices } from "../src/voxel/distant.js";
import { soil } from "../src/support.js";

const near = new T.Vector3(0, 1.6, 0),
  far = new T.Vector3(0, 90, 0);
it("keeps a dead band both ways and stable plant placement at every level", () => {
  expect(detailAt(11 * 11, 2, 10, 20)).toBe(2);
  expect(detailAt(11 * 11, 1, 10, 20)).toBe(1);
  expect(detailAt(22 * 22, 1, 10, 20)).toBe(1);
  expect(detailAt(22 * 22, 0, 10, 20)).toBe(0);
  const group = new T.Group(),
    b = new Planting(group, new Wind());
  const kinds = ["pine", "oak", "grass", "fern"] as const;
  for (const kind of kinds) {
    const counts = ([0, 1, 2] as const).map((level) => template(kind, undefined, level).index!.count);
    expect(counts[0]).toBeLessThan(counts[1]);
    expect(counts[1]).toBeLessThan(counts[2]);
  }
  b.apply(
    kinds.map((kind, i) => ({ kind, x: i * 100, z: 0 })),
    () => 0,
    original,
    () => true,
  );
  b.viewer(0, 0, false);
  const transforms = () =>
    Array.from(b.batches.values())
      .filter((m) => m.visible)
      .map((m) => Array.from(m.instanceMatrix.array.slice(0, 16)));
  const before = transforms();
  const terrain = { full: 1000, triangles: 400, reduced: 3 };
  expect(detailReading(terrain, b)).toEqual({ saved: 60, reduced: 3, plants: { high: 4, mid: 0, low: 0 } });
  group.scale.setScalar(0.01);
  b.viewer(0, 0, true);
  expect(transforms()).toEqual(before);
  for (const kind of kinds) expect(b.batches.get(kind + "@0")?.count).toBe(1);
  expect(detailReading(terrain, b).plants).toEqual({ high: 0, mid: 0, low: 4 });
  const grass = b.batches.get("grass@0")!;
  const version = grass.instanceMatrix.version;
  b.viewer(0, 0, true, 1.60001);
  expect(grass.instanceMatrix.version).toBe(version);
  group.scale.setScalar(1);
  b.viewer(0, 0, false);
  expect(transforms()).toEqual(before);
});

it("measures actual frame cadence, keeps stalls and drops gaps across menu pauses", () => {
  const clock = new FrameWindow();
  for (let i = 0; i < 36; i++) expect(clock.tick(i * 1000 / 72)).toBeUndefined();
  expect(clock.tick(500)).toEqual({ fps: 72, peakMs: 14 });
  for (let i = 1; i <= 20; i++) clock.tick(500 + 20 * i);
  expect(clock.tick(1000)).toEqual({ fps: 42, peakMs: 100 });
  clock.tick(1100);
  clock.reset();
  expect(clock.tick(30000)).toBeUndefined();
  for (let i = 1; i < 45; i++) clock.tick(30000 + i * 1000 / 90);
  expect(clock.tick(30500)).toEqual({ fps: 90, peakMs: 11 });
});

it("splits lanterns by distance and returns to the original batch without losing copies", () => {
  const group = new T.Group(),
    placed = new PlacedModels(group);
  const pose = { x: 0, y: 0, z: 0, yaw: 35, scale: 100 };
  const asset = putModel(putModel(undefined, lantern(), pose), lantern(), { ...pose, x: 25000 });
  placed.apply(asset, () => 0);
  const initial = group.children.slice();
  const counts = () => group.children.reduce((n, m) => n + (m as T.InstancedMesh).count, 0);
  const cost = () =>
    group.children.reduce((n, m) => n + (m as T.InstancedMesh).count * (m as T.Mesh).geometry.index!.count, 0);
  const full = cost();
  placed.viewer(near);
  expect(counts()).toBe(initial.length * 2);
  expect(group.children.length).toBe(initial.length * 2);
  const mixed = cost();
  expect(mixed).toBeLessThan(full);
  placed.viewer(far);
  expect(cost()).toBeLessThan(mixed);
  expect(counts()).toBe(initial.length * 2);
  placed.viewer(near);
  expect(group.children).toContain(initial[0]);
  placed.apply([], () => 0);
  expect(group.children).toHaveLength(0);
});
it("reuses the shore vertices and one draw without re-reading soil", () => {
  const g = new T.Group(),
    coast = new Coast(g),
    plan = new Landscape();
  plan.compile({ ...studio(), sea: 4100 }, [], () => true);
  let reads = 0;
  coast.update(
    plan,
    () => {
      reads++;
      return 4150;
    },
    { scatter: 100 },
  );
  const mesh = g.children[0] as T.Mesh,
    geo = mesh.geometry,
    original = geo.drawRange.count;
  const index = geo.index!;
  coast.viewer(far);
  expect(geo.index).toBe(index);
  expect(geo.drawRange.count).toBeLessThan(original * 0.6);
  expect(geo.drawRange.count).toBeGreaterThan(0);
  const center = new T.Vector3().fromBufferAttribute(geo.attributes.position, 0);
  const reduced = geo.drawRange.count;
  coast.viewer(center);
  expect(geo.drawRange.count).toBeGreaterThan(reduced);
  expect(g.children).toHaveLength(1);
  expect(reads).toBeGreaterThan(0);
  const n = reads;
  coast.viewer(far);
  expect(reads).toBe(n);
  expect(geo.drawRange.count).toBe(reduced);
});
it("keeps rectangular and concave rooms usable through masking, cutaway and a return from far away", () => {
  const group = new T.Group(),
    b = new Blockout(new T.Scene(), group, groundMaterial());
  const room = footprint("room", [0, 4, 0], [6, 4, 5], 500, 3000, 200, "gray");
  const sketch = trace(
    "room",
    [
      [-9000, 0],
      [-1000, 0],
      [-1000, 3000],
      [-5000, 3000],
      [-5000, 6000],
      [-9000, 6000],
    ],
    4000,
    3000,
    200,
    "orange",
    1600,
  );
  const blocks = [room, sketch].map((r) => ({
    ...r,
    profile: "timber" as const,
    windows: true,
    trim: true,
    roof: true,
  }));
  b.apply(layout({ ...studio(), blocks }));
  const boxes = group.children.find(
    (m) => (m as T.InstancedMesh).isInstancedMesh && (m as T.Mesh).geometry.hasAttribute("planCenter") && m.visible,
  ) as T.InstancedMesh;
  const free = b.sketches.mesh.geometry;
  const initial = boxes.count,
    total = free.drawRange.count;
  const rows = () =>
    Array.from({ length: boxes.count }, (_, i) =>
      JSON.stringify([
        ...boxes.instanceMatrix.array.slice(i * 16, i * 16 + 16),
        ...boxes.instanceColor!.array.slice(i * 3, i * 3 + 3),
        boxes.geometry.attributes.finishKind.getX(i),
        boxes.geometry.attributes.planCenter.getX(i),
        boxes.geometry.attributes.planCenter.getY(i),
      ]),
    ).sort();
  const original = rows();
  b.viewer(far);
  expect(boxes.count).toBeLessThan(initial);
  expect(free.drawRange.count).toBeLessThan(total);
  const trimmed = free.drawRange.count;
  b.cutaway(true);
  expect(free.drawRange.count).toBeLessThan(trimmed);
  b.sketches.mask(1);
  expect(free.drawRange.count).toBe(0);
  b.viewer(near);
  b.sketches.mask();
  b.cutaway(false);
  expect(free.drawRange.count).toBe(total);
  b.viewer(far);
  b.tool = "select";
  b.pick = { index: 0, light: false };
  b.highlight();
  const ray = (x: number) => b.aim(new T.Vector3(x, 15, 2.5), new T.Vector3(0, -1, 0), null, false)!;
  expect(b.begin(ray(6))).toBe(true);
  b.move(ray(7.11));
  b.viewer(near);
  expect(b.clear(5.9, 4.05, 2.5, 1.6)).toBe(false);
  b.cancel();
  expect(rows()).toEqual(original);
});
it("reduces only the rendered indices, keeping seams, paint, support and source triangles", async () => {
  const r = normalize({ seed: 7, terrain: { heightMm: 0 } });
  const m = meshChunk(chunkField(r, { cx: 0, cy: 0, cz: 0 }), 250, true);
  const paint = new Uint8Array(m.wear.length * 8);
  paint[525 * 8 + 5] = 255;
  const packed = await distantIndices(m, paint);
  expect(packed.slice(0, m.indices.length)).toEqual(m.indices);
  const farSet = new Set(packed.slice(m.indices.length));
  expect(farSet.has(525)).toBe(true);
  for (let i = 0; i < m.wear.length; i++)
    if (m.positions[i * 3] % 8 === 0 || m.positions[i * 3 + 2] % 8 === 0) expect(farSet.has(i)).toBe(true);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(m.positions, 3));
  g.setIndex(new T.BufferAttribute(packed, 1));
  g.computeBoundingSphere();
  g.userData.fullCount = m.indices.length;
  const meshes = new Map([["0,0,0", new T.Mesh(g)]]);
  terrainDetail(g, far);
  expect(g.drawRange.start).toBe(m.indices.length);
  expect(g.drawRange.count).toBeLessThan(m.indices.length * 0.4);
  expect(soil(meshes, new Map(), 3150, 1550)).toBe(4000);
  terrainDetail(g, near);
  expect(g.drawRange).toEqual({ start: 0, count: m.indices.length });
  g.userData.exactPaint = true;
  terrainDetail(g, far);
  expect(g.drawRange.start).toBe(0);
});
