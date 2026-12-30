import { bake } from "../src/material-bake.js";
import { lift } from "../src/timeline.js";
import { assetId, putModel, readAssets } from "../src/studio-assets.js";
import { PlacedModels } from "../src/studio-instances.js";
import { sha256Hex, canonical } from "../src/voxel/canonical.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { it, expect } from "vitest";
import * as T from "three";
import { MODEL_BUDGET } from "@nswp/core";
import { studioGrip, handlePoint } from "../src/studio-grip.js";
import { Draft, decodeDraft, forms, lantern, limit } from "../src/studio-model.js";
import { enamel, Parts } from "../src/studio-mesh.js";
import { coatings } from "../src/environment.js";

it("pins one model per version and batches copies across terrain and co-op edits", async () => {
  const m = lantern(),
    pose = { x: 500, y: 0, z: 0, yaw: 45, scale: 100 };
  const one = putModel(undefined, m, pose),
    two = putModel(one, m, { ...pose, x: -500 });
  expect(two).toHaveLength(1);
  expect(two[0].hash).toBe(await sha256Hex(canonical(m)));
  m.parts[0].x = 35;
  const three = putModel(two, m, pose);
  expect(three).toHaveLength(2);
  expect(three[0].hash).not.toBe(assetId(m));
  const before = { ...studio(), models: two },
    after = { ...studio(), models: three };
  expect(applyEdit({ ...newRecipe(1), studio: before }, difference(before, after)).studio?.models).toEqual(three);
  const group = new T.Group(),
    placed = new PlacedModels(group);
  placed.apply(two, () => 0);
  expect(group.children.filter(o => o.name.startsWith("forge-object-"))).toHaveLength(4);
  expect((group.getObjectByName("studio-contact") as T.InstancedMesh).count).toBe(2);
  const mesh = group.children[0] as T.InstancedMesh;
  expect(mesh.count).toBe(2);
  placed.apply(two, () => 2);
  expect(group.children[0]).toBe(mesh);
  const transform = new T.Matrix4();
  mesh.getMatrixAt(1, transform);
  expect(transform.elements.slice(12, 15)).toEqual([-0.5, 2, 0]);
  placed.apply([], () => null);
  expect(group.children).toHaveLength(0);
  for (const invalid of [
    [{ ...one[0], model: m }],
    [...one, ...one],
    [{ ...one[0], poses: Array(65).fill(pose) }],
    [{ ...one[0], poses: [{ ...pose, x: 99999 }] }],
  ])
    expect(() => readAssets(invalid)).toThrow();
});
it("keeps part identities, selection and undo local to a draft", () => {
  const d = new Draft(),
    first = d.part,
    raw = JSON.stringify(d.model);
  d.add();
  expect(d.part.id).not.toBe(first.id);
  const clone = d.part;
  d.remove();
  d.history();
  expect(d.part).toEqual(clone);
  d.history();
  expect(d.part).toEqual(first);
  d.history(true);
  expect(d.part).toEqual(clone);
  d.restore(raw);
  expect(d.model).toEqual(lantern());
  d.history();
  expect(d.part).toEqual(clone);
  d.add("Plane");
  expect(d.future).toHaveLength(0);
});
it("rejects unsupported or malformed drafts before replacing the working copy", () => {
  const d = new Draft(),
    raw = JSON.stringify(d.model);
  for (const patch of [
    { id: 2 },
    { x: -2001 },
    { depth: 0 },
    { yaw: 360 },
    { name: "" },
    { height: 1.5 },
    { finish: "unknown" },
    { shape: "script" },
    { behavior: "code" },
  ]) {
    const m = lantern();
    Object.assign(m.parts[0], patch);
    expect(() => d.restore(JSON.stringify(m))).toThrow();
    expect(JSON.stringify(d.model)).toBe(raw);
  }
  expect(() => decodeDraft(" ".repeat(48001))).toThrow();
  for (const shape of forms) d.add(shape);
  while (d.model.parts.length < limit) d.add();
  expect(d.model.parts).toHaveLength(limit);
  expect(() => d.add()).toThrow();
});
it("reuses the kit layer format, batches by finish and omits the preview transform", () => {
  expect(coatings({ finishes: { gray: enamel } }).finishes?.gray).toEqual(enamel);
  const d = new Draft(),
    parts = new Parts();
  parts.draw(d.model);
  expect(parts.triangles).toBeLessThan(MODEL_BUDGET.triangles);
  expect(parts.meshes[0].material).toBe(parts.meshes[1].material);
  parts.group.position.set(40, 40, 40);
  const glb = parts.compact();
  expect(glb.children).toHaveLength(4);
  const box = new T.Box3().setFromObject(glb, true);
  expect(box.min.y).toBeCloseTo(0);
  expect(box.max.y).toBeCloseTo(0.498);
  for (const m of glb.children) (m as T.Mesh).geometry.dispose();
  for (const shape of forms) d.add(shape);
  parts.draw(d.model);
  const all = parts.compact();
  expect(all.children.length).toBeLessThanOrEqual(5);
  for (const m of all.children) (m as T.Mesh).geometry.dispose();
  parts.dispose();
});

it("adds a ring that looks like one: a round band with a hole to see through", () => {
  const d = new Draft(), parts = new Parts();
  d.add("Ring");
  parts.draw(d.model);
  const mesh = parts.meshes.at(-1)!, at = mesh.geometry.attributes.position!, size = new T.Vector3(), p = new T.Vector3();
  const out: number[] = [], deep: number[] = [];
  mesh.updateMatrix();
  size.setFromMatrixScale(mesh.matrix);
  for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).multiply(size); out.push(Math.hypot(p.x, p.y)); deep.push(p.z); }
  const band = Math.max(...out) - Math.min(...out), depth = Math.max(...deep) - Math.min(...deep);
  expect(depth / band).toBeGreaterThan(.7);
  expect(depth / band).toBeLessThan(1.4);
  expect(Math.min(...out) * 2).toBeGreaterThan(.08);
  parts.dispose();
  expect(decodeDraft(JSON.stringify(d.model))).toEqual(d.model);
});
it("keeps a grip attached to a valid part and restores place-only versions exactly", () => {
  const draft = new Draft(), original = JSON.stringify(draft.model);
  draft.index = draft.model.parts.findIndex(p => p.name === "Bail");
  const id = draft.part.id;
  draft.change((m, p) => { m.grip = p.id; });
  expect(assetId(draft.model)).not.toBe(assetId(lantern()));
  for (const grip of [null, 0, String(id), draft.model.next, 1.5])
    expect(() => decodeDraft(JSON.stringify({ ...draft.model, grip }))).toThrow();
  draft.remove();
  expect(draft.model.grip).toBeUndefined();
  draft.history();
  expect(draft.model.grip).toBe(id);
  draft.restore(original);
  expect(JSON.stringify(draft.model)).toBe(original);
  draft.history();
  expect(draft.model.grip).toBe(id);
});

it("fits the upper arc in published coordinates independent of the workbench pose", () => {
  const model = lantern(), parts = new Parts();
  const ring = model.parts.find(p => p.name === "Bail")!;
  const grip = () => {
    parts.draw(model);
    const object = parts.compact();
    const bounds = new T.Box3().setFromObject(object);
    const size = bounds.getSize(new T.Vector3()).multiplyScalar(0.5).toArray();
    const fit = studioGrip(model, object, size);
    for (const mesh of object.children) (mesh as T.Mesh).geometry.dispose();
    return fit;
  };
  expect(grip()).toBeUndefined();
  expect(handlePoint(ring).y).toBeCloseTo(0.492);
  model.grip = ring.id;
  ring.yaw = 90;
  const before = grip()!;
  expect(before.fingers).toEqual([-1, 0, 0]);
  expect(before.at[1]).toBeCloseTo(0.246, 3);
  for (const p of model.parts) { p.x += 100; p.z -= 100; p.y += 35; }
  expect(grip()).toEqual(before);
  parts.dispose();
});

it("keeps live tracks while independent Studio batches arrive and leave", () => {
  const model = lantern(), pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
  const moving = putModel(undefined, model, { ...pose, track: lift });
  const other = lantern();
  other.parts[0].x = 35;
  const both = putModel(moving, other, pose);
  const group = new T.Group(), placed = new PlacedModels(group);
  placed.apply(moving, () => 0);
  const initial = group.children.length, track = placed.tracks[0]!;
  track.time = 200;
  placed.apply(both, () => 0, undefined, true);
  expect(group.children.length).toBeGreaterThan(initial);
  placed.apply(moving, () => 0, undefined, true);
  expect(group.children).toHaveLength(initial);
  expect(placed.tracks).toHaveLength(1);
  expect(placed.tracks[0]).toBe(track);
  expect(track.time).toBe(200);
});

it("prepares Studio geometry off-scene, then uses the newly committed ground and reuses the version", () => {
  const pose = {x:1000,y:500,z:2000,yaw:45,scale:100};
  const assets = putModel(undefined, lantern(), pose);
  const scene = new T.Group(), placed = new PlacedModels(scene);
  const pending = placed.prepare(assets)!;
  let slices = 0;
  for (const _ of pending.build()) {
    slices++;
    expect(scene.children).toHaveLength(0);
    expect(placed.paintTarget({hash:assets[0].hash,copy:0,part:assets[0].model.parts[0].id})).toBeUndefined();
  }
  expect(slices).toBeGreaterThan(5);
  placed.apply(assets,()=>4,undefined,true,pending);
  pending.dispose();
  expect(placed.prepare(assets)).toBeUndefined();
  const mesh = scene.children[0] as T.InstancedMesh;
  const matrix = new T.Matrix4();
  mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[13]).toBe(4);
  const other = lantern();
  other.parts[0].x++;
  const cancelled = placed.prepare(putModel(undefined,other,pose))!;
  const job = cancelled.build();
  expect(job.next().done).toBe(false);
  job.return();
  cancelled.dispose();
  expect(scene.children[0]).toBe(mesh);
  placed.apply(assets,()=>6,undefined,true);
  mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[13]).toBe(6);
  placed.apply([]);
  expect(scene.children).toHaveLength(0);
});

it("keeps the enamel texture byte-identical when baking in short strips", () => {
  const parts = new Parts();
  parts.draw(lantern());
  const image = parts.meshes.find(m=>m.material.map)?.material.map?.image;
  const reference = bake(enamel,64).slice(0,64*64*4);
  const rgb = new T.Color();
  for (let i=0; i<reference.length; i+=4) {
    rgb.setRGB(reference[i]/255,reference[i+1]/255,reference[i+2]/255).convertLinearToSRGB();
    reference[i]=Math.round(rgb.r*255);
    reference[i+1]=Math.round(rgb.g*255);
    reference[i+2]=Math.round(rgb.b*255);
  }
  expect(Buffer.from(image.data).equals(reference)).toBe(true);
  parts.dispose();
});
