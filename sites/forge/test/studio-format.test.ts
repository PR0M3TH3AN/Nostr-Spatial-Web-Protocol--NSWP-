import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as T from "three";
import { ITEM_CLOSES, readGlb } from "@nswp/core";
import { MeshDesk } from "../src/mesh/edit.js";
import { edge } from "../src/mesh/core.js";
import { placesOf, setPlaces } from "../src/mesh/places.js";
import { furnitureModels } from "../src/furniture-models.js";
import { assetId, bodyBounds, modelTriangles, needsStudio39, readAssets } from "../src/studio-assets.js";
import { copies } from "../src/studio-repeat.js";
import { prepareModel } from "../src/studio-export.js";
import { readModel, writeModel } from "../src/studio-file.js";
import { closes, tidy, type Clip } from "../src/studio-kit.js";
import { clipAt, moveAt, restOf } from "../src/studio-motion.js";
import { openMesh, saveMesh } from "../src/studio-mesh-data.js";
import { Parts } from "../src/studio-mesh.js";
import { decodeDraft, Draft, lantern, type Model, type Part } from "../src/studio-model.js";
import { FORMAT, formatNeeded, needsNewer, newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";

beforeAll(() => {
  vi.stubGlobal("FileReader", class {
    result?: ArrayBuffer;
    onloadend?: () => void;
    async readAsArrayBuffer(blob: Blob) { this.result = await blob.arrayBuffer(); this.onloadend!(); }
  });
});
afterAll(() => vi.unstubAllGlobals());

const mesh = (...commands: Parameters<MeshDesk["run"]>[0]) => { const d = new MeshDesk(); d.run(commands); return d.state; };
function part(id: number, m: ReturnType<typeof mesh>, more: Partial<Part> = {}): Part {
  const finish = more.finish ?? "Iron", { mesh: saved, middle: [x, y, z] } = saveMesh(m, more.material ? "#" + more.material : finish);
  return { id, name: "Part " + id, shape: "Mesh", finish, x, y, z, width: saved.size[0], height: saved.size[1], depth: saved.size[2], yaw: 0, mesh: saved, ...more };
}
const box = (at: [number, number, number], size: [number, number, number]) => mesh(["box", at, size]);
/** A small thing with everything the rifle asks of the form. */
function tool(): Model {
  const hash = "ab".repeat(32);
  return {
    version: 2, next: 100,
    parts: [
      part(1, box([0, 160, 0], [40.4, 60, 400])),
      part(2, box([0, 110, 106], [6, 30, 8]), { path: [20], finish: "Brass" }),
      part(3, box([0, 60, 36], [22, 120, 60]), { path: [21], material: 40 }),
      part(4, box([0, 90, 36], [10, 10, 50]), { path: [21, 22], finish: "Brass" }),
      part(5, box([0, 120, 36], [10, 10, 50]), { path: [23], finish: "Brass" }),
      { id: 6, name: "Pin", shape: "Cylinder", finish: "Brass", x: 0, y: 160, z: 50, width: 8, height: 60, depth: 8, yaw: 0, tilt: [0, 0, 9000], nudge: [5, 0, 0] },
    ],
    materials: [{ id: 40, name: "Dark polymer", color: 0x22252a, rough: 700, metal: 0, pictures: { color: hash } }],
    moves: [
      { group: 20, name: "trigger", pivot: [0, 1360, 1060], swing: [1000, 0, 0, 0, 1400] },
      { group: 21, name: "magazine", pivot: [0, 1200, 360], path: [[0, -400, 0, 300, 0, 0], [0, -1000, 100, 900, 0, 0], [0, -1400, 300, 1200, 0, 0]] },
      { group: 22, name: "rounds", pivot: [0, 900, 360], slide: [0, 1000, 0, 0, 140], stops: [0, 500, 1000] },
      { group: 23, name: "loose round", pivot: [0, 1200, 360], hidden: 1 },
    ],
    points: [
      { id: 50, name: "main hand", kind: "Main hand", at: [0, 1300, 1650], forward: [0, 0, -1000], up: [0, 1000, 0], hand: { palm: [0, -1000, 0], fingers: [0, 0, -1000], close: "wrap", closed: 700, trigger: [0, 1360, 1060] } },
      { id: 51, name: "other hand", kind: "Other hand", at: [0, 1320, -1500], forward: [0, 0, -1000], up: [0, 1000, 0] },
      { id: 52, name: "sight", kind: "Sight", at: [0, 1900, 580], forward: [0, 0, -1000], up: [0, 1000, 0], zoom: 600 },
      { id: 53, name: "muzzle", kind: "Muzzle", at: [0, 1600, -2000], forward: [0, 0, -1000], up: [0, 1000, 0], sends: "bullet" },
      { id: 54, name: "casing port", kind: "Casing port", at: [200, 1800, 660], forward: [900, 300, 300], up: [0, 1000, 0] },
      { id: 55, name: "magazine well", kind: "Mount", at: [0, 1200, 360], forward: [0, 0, -1000], up: [0, 1000, 0] },
    ],
    elements: [
      { id: 60, name: "flashlight", kind: "Light", point: 53, off: 1, light: { form: "Spot", color: 0xfff1dd, power: 900, reach: 30000, angle: 2400, soft: 400, shadow: 1 } },
      { id: 61, name: "laser", kind: "Light", point: 53, off: 1, light: { form: "Line", color: 0xff2020, power: 50, reach: 100000 } },
      { id: 62, name: "muzzle flash", kind: "Effect", point: 53, off: 1, effect: { format: 38, settings: { kind: "Flash", rate: 40, layers: [1, 2] } } },
      { id: 63, name: "fire", kind: "Sound", point: 53, sound: { hash, ms: 900, bytes: 42000 } },
    ],
    clips: [
      { name: "fire", ms: 120, rows: [{ move: 20, keys: [{ at: 0, along: 0 }, { at: 40, along: 1000 }, { at: 120, along: 0 }] }], marks: [{ at: 0, element: 62 }, { at: 0, element: 63 }, { at: 50, point: 54 }] },
      { name: "reload", ms: 2000, rows: [
        { move: 21, keys: [{ at: 0, along: 0 }, { at: 700, along: 1000, hide: 1 }, { at: 1000, along: 1000 }, { at: 1800, along: 0 }] },
        { move: 23, keys: [{ at: 0, ease: "Step" }, { at: 500, place: [0, -300, 0], turn: [0, 4500, 0], hide: 1 }] }] },
      ...Array.from({ length: 31 }, (_, i): Clip => ({ name: "pose" + i, ms: 1, rows: [{ move: 22, keys: [{ at: 0, along: Math.round(1000 * i / 30) }] }] })),
    ],
  };
}

it("keeps every model made before to the letter, in version 1", () => {
  expect(closes).toEqual(ITEM_CLOSES);
  expect(assetId(lantern())).toBe("5c435589fd17e4cdc09dcfa2eafd432168133d13826c837983f0969faa61dece");
  for (const build of [lantern, ...Object.values(furnitureModels)]) {
    const model = build(), text = JSON.stringify(model);
    expect(JSON.stringify(decodeDraft(text))).toBe(text);
    expect(JSON.stringify(tidy(structuredClone(model)))).toBe(text);
    expect(model.version).toBe(1);
    const asset = readAssets([{ hash: assetId(model), model, poses: [{ x: 0, y: 0, z: 0, yaw: 0, scale: 100 }] }])[0]!;
    expect(needsStudio39(asset)).toBe(false);
    expect(formatNeeded({ blocks: [], lights: [], models: [asset] } as never)).toBeLessThanOrEqual(35);
  }
  // Version 2 says something of version 2, and version 1 nothing of it.
  expect(() => decodeDraft(JSON.stringify({ ...lantern(), version: 2 }))).toThrow();
  expect(() => decodeDraft(JSON.stringify({ ...tool(), version: 1 }))).toThrow();
});

it("saves a mesh with its sharp edges, finishes, colours, shades, places and open steps, and opens the same one", () => {
  const d = new MeshDesk();
  d.run([["box", [10, 20, 30], [40.4, 60, 81.3]], ["select", { kind: "face", ids: [0] }], ["inset", .3], ["extrude", [0, 0, 12.7]],
    ["paint", 0x334455, "Brass"], ["name", "front"], ["select", { kind: "edge", ids: [edge(0, 1)] }], ["crease", 1], ["tint", [10, 20, 30], 400, [.4, .5, .6]]] as never);
  const m = d.state;
  for (const f of m.faces) if (f) setPlaces(f.v, f.v.flatMap((_, i) => [i / 8, m.faces.indexOf(f) / 16]));
  m.modifiers = [["smooth", 1]];
  const one = saveMesh(m, "Iron"), again = openMesh(one.mesh, "Iron");
  expect(one.mesh.slots).toEqual(["Brass"]);
  expect(one.mesh.colors).toEqual([0x334455]);
  expect(saveMesh(again, "Iron").mesh).toEqual(one.mesh);
  expect(saveMesh(again, "Iron").middle).toEqual([0, 0, 0]);
  expect(again.faces.length).toBe(m.faces.filter(Boolean).length);
  expect(again.creases.size).toBe(1);
  expect(again.groups.get("front")!.ids.length).toBe(m.groups.get("front")!.ids.length);
  for (const [was, now] of one.points) again.points[now]!.forEach((n, i) => expect(Math.abs(n + one.middle[i]! - m.points[was]![i]!)).toBeLessThan(.0501));
  for (const [was, now] of one.faces) {
    expect(placesOf(again.faces[now]!.v)!.map(n => Math.round(n * 4096))).toEqual(placesOf(m.faces[was]!.v)!.map(n => Math.round(n * 4096)));
    expect(again.faces[now]!.material).toBe(m.faces[was]!.material === "Brass" ? "Brass" : "Iron");
  }
  // A changed face loses its places. It never keeps wrong ones.
  const e = new MeshDesk(again);
  e.run([["select", { kind: "face", ids: [0] }], ["flip"]] as never);
  expect(placesOf(e.state.faces[0]!.v)).toBeUndefined();
});

it("refuses a damaged mesh in words, never half of it", () => {
  const good = saveMesh(box([0, 50, 0], [100, 100, 100]), "Iron").mesh;
  const bad = (more: object) => expect(() => openMesh({ ...good, ...more } as never, "Iron"), JSON.stringify(more)).toThrow();
  bad({ points: good.points.slice(4) });
  bad({ points: good.points + "A" });
  bad({ faces: good.faces.slice(0, -4) });
  bad({ size: [10, 100, 100] });
  bad({ size: [100, 100, 100.5] });
  bad({ more: 1 });
  bad({ slots: ["Brass"] });
  bad({ slots: ["Iron"], use: "AQY" });
  bad({ edges: "AAAA" });
  bad({ modifiers: [["melt", 1]] });
  bad({ modifiers: [] });
  bad({ places: "AAAA" });
  bad({ sets: [{ name: "a", kind: "face", ids: "Zw" }] });
  for (let i = 0; i < good.faces.length; i++) for (const c of "A/z") {
    const faces = good.faces.slice(0, i) + c + good.faces.slice(i + 1);
    try { expect(saveMesh(openMesh({ ...good, faces }, "Iron"), "Iron", good.size).mesh.faces).toBe(faces); }
    catch (e) { expect((e as Error).message).toMatch(/mesh|triangles/); }
  }
});

it("keeps the whole tool in a file and in a world of level 39, and says what is wrong by name", () => {
  const model = decodeDraft(JSON.stringify(tool())), text = writeModel(model, "Trial tool");
  expect(readModel(text)).toEqual({ model, name: "Trial tool" });
  expect(writeModel(readModel(text).model, "Trial tool")).toBe(text);
  const poses = [{ x: 0, y: 0, z: 0, yaw: 0, scale: 100 }];
  const world = normalize({ ...newRecipe(1), format: 39, studio: { blocks: [], lights: [], sky: 0, fill: 100, sun: 200, azimuth: 0, elevation: 45, surface: "natural", models: [{ hash: assetId(model), model, poses }] } } as never);
  expect(formatNeeded(world.studio)).toBe(39);
  expect(normalize(JSON.parse(recipeText(world)))).toEqual(world);
  for (const n of [26, 36, 37, 38, 40]) { expect(needsNewer({ format: n })).toBe(true); expect(() => normalize({ seed: 1, format: n })).toThrow(/newer Forge/); }
  expect(FORMAT).toBe(39);

  const no = (words: RegExp, change: (m: Model) => void) => { const m = tool(); change(m); expect(() => decodeDraft(JSON.stringify(m))).toThrow(words); };
  no(/“recoil” isn't known/, m => { (m.moves![0] as never as { recoil: number }).recoil = 1; });
  no(/its group has no parts/, m => { m.moves![0]!.group = 77; });
  no(/used twice/, m => { m.points![0]!.id = 60; });
  no(/used twice/, m => { m.points![1]!.name = "main hand"; });
  no(/doesn't move/, m => { m.points![0]!.move = 99; });
  no(/slides and swings, not both/, m => { m.moves![1]!.swing = [0, 1000, 0, 0, 100]; });
  no(/no way of its own/, m => { m.clips![0]!.rows[0]!.move = 23; });
  no(/one part of the model showing/, m => { m.parts = [m.parts[4]!]; m.moves = [m.moves![3]!]; m.points = m.elements = m.clips = undefined; });
  no(/kind isn't known/, m => { (m.elements![0] as { kind: string }).kind = "Smoke"; });
  no(/needs a whole number/, m => { m.points![0]!.at[0] = .5; });
  no(/two places/, m => { m.parts[3]!.path = [22]; m.parts.push({ ...m.parts[3]!, id: 9, path: [21, 22] }); });
});

it("holds twelve thousand triangles, and says so when a model has too many", () => {
  const plate = (n: number) => { const d = new MeshDesk(); d.run([["box", [0, 200, 0], [400, 300, 200]]] as never); const m = d.state; m.modifiers = []; for (let i = 0; i < n; i++) m.modifiers.push(["smooth", 1]); return m; };
  // A solid sheet of 60 x 50 squares, two sides.
  const m = box([0, 0, 0], [1, 1, 1]);
  m.points = []; m.faces = [];
  for (const y of [0, 5]) for (let i = 0; i <= 60; i++) for (let j = 0; j <= 50; j++) m.points.push([i * 5.3, y + Math.sin(i + j), j * 5.1]);
  const at = (s: number, i: number, j: number) => s * 61 * 51 + i * 51 + j;
  for (let i = 0; i < 60; i++) for (let j = 0; j < 50; j++) for (const s of [0, 1]) {
    const v = [at(s, i, j), at(s, i, j + 1), at(s, i + 1, j + 1), at(s, i + 1, j)];
    m.faces.push({ v: s ? v : v.reverse(), color: 0xffffff, material: "Iron" });
    setPlaces(m.faces.at(-1)!.v, m.faces.at(-1)!.v.flatMap(k => [Math.floor(k / 51) % 61 / 61, k % 51 / 51]));
  }
  const model: Model = { version: 2, next: 10, parts: [part(1, m, { y: 100 })] }, text = writeModel(model);
  expect(modelTriangles(model)).toBe(12000);
  expect(text.length).toBeLessThan(200000);
  expect(assetId(readModel(text).model)).toBe(assetId(model));
  model.parts.push({ ...model.parts[0]!, id: 2 });
  expect(() => decodeDraft(JSON.stringify(model))).toThrow(/20,000 triangles/);
  expect(() => part(1, plate(4)).mesh && decodeDraft(JSON.stringify({ version: 2, next: 3, parts: [part(1, plate(4))] }))).not.toThrow();
});

it("moves along a slide, a swing and a curve, and through a clip", () => {
  const [trigger, magazine, rounds, loose] = tool().moves!;
  expect(moveAt(rounds!, 500).place).toEqual([0, 7, 0]);
  expect(restOf({ ...rounds!, slide: [0, 0, 1000, -100, 300] })).toBe(250);
  const q = new T.Quaternion(...moveAt(trigger!, 1000).turn);
  expect(q.angleTo(new T.Quaternion()) * 180 / Math.PI).toBeCloseTo(14);
  expect(moveAt(magazine!, 0)).toMatchObject({ place: [0, 0, 0] });
  expect(moveAt(magazine!, 1000).place).toEqual([0, -140, 30]);
  // Through every place of the path, a third of the way each.
  expect(moveAt(magazine!, 1000 / 3).place[1]).toBeCloseTo(-40);
  const [fire, reload] = tool().clips!;
  expect(clipAt(trigger!, fire!, 20).turn[0]).toBeCloseTo(moveAt(trigger!, 500).turn[0]);
  expect(clipAt(loose!, fire!, 20).hidden).toBe(true);
  expect(clipAt(loose!, reload!, 499)).toMatchObject({ hidden: false, place: [0, 0, 0] });
  expect(clipAt(loose!, reload!, 501)).toMatchObject({ hidden: true, place: [0, -30, 0] });
  expect(clipAt(magazine!, reload!, 800).hidden).toBe(true);
});

it("draws a full mesh where it stands, by finish, turned freely, without what is hidden", () => {
  const model = decodeDraft(JSON.stringify(tool())), parts = new Parts();
  parts.draw(model);
  const boxOf = (i: number) => new T.Box3().setFromObject(parts.meshes[i]!);
  expect(boxOf(0).min.toArray().map(n => Math.round(n * 10000))).toEqual([-202, 1300, -2000]);
  // The pin lies across, half a mm to the right.
  expect(boxOf(5).min.toArray().map(n => Math.round(n * 10000))).toEqual([-295, 1560, 460]);
  const names = parts.compact().children.map(m => ((m as T.Mesh).material as T.Material).name).sort();
  expect(names).toEqual(["Brass", "Dark polymer", "Iron"]);
  const b = bodyBounds(model, 100);
  expect(b.h).toBeGreaterThanOrEqual(190);
  // Sides look out, also where the part is stretched.
  const g = parts.meshes[0]!.geometry, n = new T.Vector3().fromBufferAttribute(g.attributes.normal!, 0), p = new T.Vector3().fromBufferAttribute(g.attributes.position!, 0);
  expect(n.dot(p)).toBeGreaterThan(0);
  expect(parts.miniature().geometry.attributes.color!.count).toBeGreaterThan(0);

  const d = new MeshDesk(box([0, 50, 0], [100, 100, 100]));
  d.run([["select", { kind: "face", ids: [0] }], ["paint", 0xff0000, "Brass"]] as never);
  parts.draw(decodeDraft(JSON.stringify({ version: 2, next: 3, parts: [part(1, d.state)] })));
  expect(Array.isArray(parts.meshes[0]!.material)).toBe(true);
  const both = parts.compact().children as T.Mesh[];
  expect(both.map(m => m.geometry.index!.count / 3).sort()).toEqual([10, 2]);
  expect(both.every(m => m.geometry.attributes.color)).toBe(true);
  parts.dispose();
});

it("goes on with the tools there are: copy, mirror, undo, and what stood on a part goes with it", () => {
  const d = new Draft();
  d.restore(JSON.stringify(tool()));
  expect(d.model.version).toBe(2);
  d.index = 1;
  d.selection.depth = 9;
  const mirror = copies(d, { mode: "mirror", axis: "x" });
  expect(mirror.model.parts).toHaveLength(7);
  d.remove();
  // Its group went with it, and so did the moving part and its row in a clip. The clip still has its marks.
  expect(d.model.moves!.map(m => m.name)).toEqual(["magazine", "rounds", "loose round"]);
  expect(d.model.clips![0]).toMatchObject({ name: "fire", rows: [] });
  d.history();
  expect(d.model).toEqual(tool());
  d.restore(JSON.stringify(lantern()));
  expect(JSON.stringify(d.model)).toBe(JSON.stringify(lantern()));
});

it("exports each moving part as its own node, with its clips and its hands", async () => {
  const model = decodeDraft(JSON.stringify(tool())), made = await prepareModel(model, "Trial tool");
  const bytes = made.files.model.bytes, read = readGlb(bytes);
  expect(read.ok).toBe(true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true))));
  const named = (n: string) => json.nodes.find((x: { name?: string }) => x.name === n), child = (n: string) => named(n).children.map((i: number) => json.nodes[i].name);
  expect(child("magazine")).toContain("rounds");
  expect(named("loose round").scale).toEqual([0, 0, 0]);
  expect(named("magazine").translation.map((n: number) => Math.round(n * 1000))).toEqual([0, 120, 36]);
  expect(named("muzzle")).toBeTruthy();
  expect(json.animations.map((a: { name: string }) => a.name)).toEqual(tool().clips!.map(c => c.name));
  expect(json.meshes.length).toBeLessThanOrEqual(40);
  expect(made.item.grips).toHaveLength(2);
  expect(made.item.grips![0]!.palm).toEqual([0, -1, 0]);
  expect(made.item.aim!.zoom).toBe(.6);
});
