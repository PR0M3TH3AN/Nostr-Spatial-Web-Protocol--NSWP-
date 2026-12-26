import * as THREE from "three";
import { beforeEach, expect, it } from "vitest";
import { Forge } from "../src/forge.js";
import type { Drawn } from "../src/voxel/drawn.js";
import type { Stroke } from "../src/voxel/recipe.js";

// The real `draw`, `clearPreviews` and `dropFinished` of the editor, over a made-up scene: who stands on the table, and who is let go of.
type Mesh = THREE.Mesh;
type Inside = {
  stroke: { s: Stroke } | null; lost: boolean; meshes: Map<string, Mesh>; previews: Map<string, Mesh | null>; finished: Map<string, Mesh>; heavy: Set<string>; group: THREE.Group;
  draw(answers: object[], preview: boolean, refining?: boolean, prepared?: undefined, of?: Drawn, past?: { edits: Stroke[]; tiles: Map<string, object> }): void;
  clearPreviews(): void; dropFinished(): void;
};
const line = (id: number): Stroke => ({ id, op: "add", radiusMm: 2000, pointsMm: [[0, 0, 0]] });
const one = line(1), two = line(2), tiles = new Map(["a", "b", "c"].map((k) => [k, {}]));
let f: Inside, gone: string[];
beforeEach(() => {
  gone = [];
  const none = { invalidate() {} };
  f = Object.assign(Object.create(Forge.prototype), {
    stroke: { s: one }, lost: false, built: true, meshes: new Map(), previews: new Map(), made: new Map(), finished: new Map(), heavy: new Set(), group: new THREE.Group(), retired: [],
    stats: { hillHits: 0, bytes: 0, triangles: 0, chunks: 0, fieldMs: [], meshMs: [], chunkMs: [], swapMs: [] }, terrainSample: none, terrainBatches: {},
    blockout: { atmosphere: none, planting: { restore() {} }, followSoil() {} },
    makeMesh({ name }: { name: string }) { const m = new THREE.Mesh(new THREE.BufferGeometry()); m.name = name; m.geometry.addEventListener("dispose", () => gone.push(name)); return m; },
  }) as Inside;
  f.draw(["a", "b", "c"].map((key) => ({ key, name: "old " + key })), false);
});
const drawn = (s: Stroke, base: Stroke[], ...keys: string[]) => f.draw(keys.map((key) => ({ key, name: s.id + key })), true, false, undefined, { base, stroke: s });
const table = () => f.group.children.filter((m) => m.visible).map((m) => m.name).sort();
/** Line one was let go of. `a` and `b` are the finished ground already, as they were drawn. */
const letGo = () => { f.stroke = null; for (const key of ["a", "b"]) f.finished.set(key, f.previews.get(key)!); };
const lands = (...keys: string[]) => f.draw(keys.map((key) => ({ key, name: "made " + key })), false, false, undefined, undefined, { edits: [one], tiles });

it("what was drawn becomes the ground, and nothing else is thrown away for it", () => {
  drawn(one, [], "a", "b", "c");
  expect(table()).toEqual(["1a", "1b", "1c"]);
  letGo(); lands("c");
  expect(table()).toEqual(["1a", "1b", "made c"]);
  expect(gone.sort()).toEqual(["1c", "old a", "old b", "old c"]);
  expect([f.previews.size, f.finished.size, [...f.heavy].sort()]).toEqual([0, 0, ["a", "b"]]);
});
it("the next line stays on the table while the last one comes in under it", () => {
  drawn(one, [], "a", "b"); letGo();
  f.stroke = { s: two }; drawn(two, [one], "b", "c");
  expect(table()).toEqual(["1a", "2b", "2c"]);
  lands("c");
  expect(table()).toEqual(["1a", "2b", "2c"]);
  expect(f.lost).toBe(false);
  // Given up, it uncovers the finished ground of the one before.
  f.stroke = null; f.clearPreviews();
  expect(table()).toEqual(["1a", "1b", "made c"]);
  expect(gone).not.toContain("1b");
});
it("a next line given up before the last one is in uncovers what was drawn, not the old ground", () => {
  drawn(one, [], "a", "b"); letGo();
  f.stroke = { s: two }; drawn(two, [one], "b", "c");
  f.stroke = null; f.clearPreviews();
  expect(table()).toEqual(["1a", "1b", "old c"]);
  lands("c");
  expect(table()).toEqual(["1a", "1b", "made c"]);
});
it("a line drawn on other ground, or on a piece that is no longer there, goes, and the page hears of it", () => {
  drawn(one, [], "a"); letGo(); f.finished.delete("b");
  f.stroke = { s: two }; drawn(two, [], "c");
  lands();
  expect([table(), f.lost]).toEqual([["1a", "old b", "old c"], true]);
});
it("a stroke that is refused puts the old ground back and leaves nothing behind", () => {
  drawn(one, [], "a", "b"); letGo();
  f.stroke = { s: two }; drawn(two, [one], "b");
  f.stroke = null; f.dropFinished(); f.clearPreviews();
  expect(table()).toEqual(["old a", "old b", "old c"]);
  expect(f.group.children).toHaveLength(3);
});
