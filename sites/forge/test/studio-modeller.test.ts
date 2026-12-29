import { expect, it } from "vitest";
import { Draft, lantern, limit, type Model } from "../src/studio-model.js";
import { also, blank, choose, chosenKey, duplicate, erase, gather, nest, rename, rows } from "../src/studio-tree.js";
import { modelFileName, readModel, writeModel } from "../src/studio-file.js";
import { replaceModel } from "../src/studio-place.js";
import { assetId, putModel } from "../src/studio-assets.js";
import { looseProp } from "../src/fx-data.js";
import { studio } from "../src/voxel/studio.js";

const three = (): Model => ({ version: 1, next: 4, parts: [1, 2, 3].map(id => ({
  id, name: "Box " + id, shape: "Box" as const, finish: "Iron" as const, x: id * 100 - 200, y: 50, z: 0, width: 60, height: 60, depth: 60, yaw: 0 })) });
function draft(m = three()) {
  const d = new Draft();
  d.restore(JSON.stringify(m), "Shelf");
  d.past = [];
  return d;
}
const shown = (d: Draft) => rows(d.model, d.name).map(r => " ".repeat(r.level) + r.label);
const find = (d: Draft, label: string) => rows(d.model, d.name).find(r => r.label === label)!;

it("lists parts and groups inside groups, and picks each of them", () => {
  const d = draft();
  gather(d, [1, 2]);
  expect(shown(d)).toEqual(["Shelf", " Group 4", "  Box 1", "  Box 2", " Box 3"]);
  expect(chosenKey(d)).toBe("g4");
  gather(d, [1, 2, 3]);
  expect(shown(d)).toEqual(["Shelf", " Group 5", "  Group 4", "   Box 1", "   Box 2", "  Box 3"]);
  for (const label of ["Shelf", "Group 5", "Group 4", "Box 2"]) {
    const row = find(d, label);
    choose(d, row);
    expect(chosenKey(d)).toBe(row.key);
    expect(d.members.map(p => p.id)).toEqual(row.members);
  }
  // One undo each, and the first undo brings the first group back.
  expect(d.past).toHaveLength(2);
  d.history();
  expect(shown(d)).toEqual(["Shelf", " Group 4", "  Box 1", "  Box 2", " Box 3"]);
});

it("moves a part and a group in the list, never a group into itself", () => {
  const d = draft();
  gather(d, [1, 2]);
  nest(d, find(d, "Box 3"), [4]);
  expect(shown(d)).toEqual(["Shelf", " Group 4", "  Box 1", "  Box 2", "  Box 3"]);
  nest(d, find(d, "Box 1"), []);
  expect(d.model.parts[0]).not.toHaveProperty("path");
  gather(d, [2, 3]);
  // Both were in group 4 and nothing else was: the new group goes round it.
  expect(shown(d)).toEqual(["Shelf", " Box 1", " Group 5", "  Group 4", "   Box 2", "   Box 3"]);
  expect(() => nest(d, find(d, "Group 5"), [5, 4])).toThrow("itself");
  expect(() => nest(d, find(d, "Shelf"), [5])).toThrow("whole model");
  nest(d, find(d, "Group 4"), []);
  expect(shown(d)).toEqual(["Shelf", " Box 1", " Group 4", "  Box 2", "  Box 3"]);
  expect(chosenKey(d)).toBe("g4");
});

it("copies and deletes a whole group in one step and keeps one part", () => {
  const d = draft();
  gather(d, [1, 2]);
  duplicate(d);
  expect(d.model.parts).toHaveLength(5);
  expect(shown(d).filter(s => s.startsWith(" Group"))).toHaveLength(2);
  expect(d.members).toHaveLength(2);
  expect(new Set(d.model.parts.map(p => p.id)).size).toBe(5);
  erase(d);
  expect(shown(d)).toEqual(["Shelf", " Group 4", "  Box 1", "  Box 2", " Box 3"]);
  choose(d, find(d, "Shelf"));
  expect(() => erase(d)).toThrow("at least one part");
  choose(d, find(d, "Box 1"));
  duplicate(d);
  expect(d.model.parts.at(-1)!.path).toEqual([4]);
  rename(d, "  Back   board ");
  expect(d.part.name).toBe("Back board");
  expect(() => rename(d, "<b>")).toThrow("letters");
  const full = draft({ version: 1, next: limit + 1, parts: Array.from({ length: limit }, (_, i) => ({ ...three().parts[0], id: i + 1 })) });
  expect(() => duplicate(full)).toThrow("up to " + limit);
});

it("writes a model to a file and reads the same model back", () => {
  const m = lantern(), text = writeModel(m, "Ada's lamp");
  expect(readModel(text)).toEqual({ model: m, name: "Ada's lamp" });
  // The private draft on the account has this form too (cloud.ts, studioRead).
  expect(Object.keys(JSON.parse(text)).sort()).toEqual(["format", "hash", "model", "name"]);
  expect(JSON.parse(text)).toMatchObject({ format: "forge-studio/1", hash: assetId(m) });
  expect(modelFileName("Ada's lamp")).toBe("ada-s-lamp.forge-model.json");
  expect(readModel(writeModel(blank())).name).toBe("");
  for (const bad of ["", "glTF", "[]", "null", JSON.stringify(m), text.replace('"x":0', '"x":9')])
    expect(() => readModel(bad)).toThrow(/model file/);
  expect(() => readModel("x".repeat(200000))).toThrow("too large");
});

it("saves over the copies in a world and leaves the other models alone", () => {
  const pose = { x: 0, y: 0, z: 0, yaw: 30, scale: 150 };
  const a = blank(), b = three(), hash = assetId(a);
  let models = putModel(undefined, a, pose);
  models = putModel(models, b, pose);
  models = putModel(models, a, { ...pose, x: 4000, liftMm: 200 });
  const world = { ...studio(), models, effects: [looseProp(hash, 1)] };
  const next = structuredClone(a);
  next.parts[0].width = 200;
  next.parts[0].stamp = ["Fire", 0, 500, 0, -1];
  const saved = replaceModel(world, hash, next);
  expect(saved.models!.map(m => m.poses.length)).toEqual([2, 1]);
  expect(saved.models![0]).toMatchObject({ hash: assetId(next), poses: [pose, { x: 4000, liftMm: 200 }] });
  expect(saved.models![1]).toEqual(models[1]);
  expect(saved.effects!.map(e => (e.studioBody ?? e.studioFace)!.copy)).toEqual([1, 0, 1]);
  expect(saved.effects!.every(e => (e.studioBody ?? e.studioFace)!.hash === assetId(next))).toBe(true);
  // The world that was there is as it was, for Undo.
  expect(world.models[0].hash).toBe(hash);
  expect(world.effects).toHaveLength(1);
  // Turned into the other model, both sets of copies become one.
  const joined = replaceModel(world, hash, b);
  expect(joined.models).toHaveLength(1);
  expect(joined.models![0].poses).toHaveLength(3);
  expect(joined.effects![0].studioBody).toEqual({ hash: assetId(b), copy: 2 });
  expect(replaceModel(saved, assetId(next), next)).toBe(saved);
  expect(() => replaceModel(saved, hash, a)).toThrow("any more");
});

it("adds to what is selected, moves it together and takes one out again", () => {
  const d = draft();
  choose(d, find(d, "Box 1"));
  also(d, find(d, "Box 3"));
  expect(d.members.map(p => p.id)).toEqual([1, 3]);
  expect(d.part.id).toBe(3);
  d.transform({ ...d.part, y: 90 });
  expect(d.model.parts.map(p => p.y)).toEqual([90, 50, 90]);
  duplicate(d);
  expect(d.members.map(p => p.id)).toEqual([4, 5]);
  d.history();
  expect(d.selection.extra).toEqual([]);
  choose(d, find(d, "Box 1"));
  also(d, find(d, "Box 3"));
  also(d, find(d, "Box 3"));
  expect(d.members.map(p => p.id)).toEqual([1]);
  // What a model came from in the world goes back with it.
  d.restore(JSON.stringify(blank()), "", "abc");
  expect(d.source).toBe("abc");
  d.history();
  expect(d.source).toBe("");
});
