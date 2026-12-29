import * as T from "three";
import { beforeAll, expect, it, vi } from "vitest";
import { clashes, depthStep, safeGap, type Clash, type Thing } from "../same-plane.js";

// Nothing the tour shows may flicker: no two faces with different looks in one plane, or nearer than the headset's depth
// picture can tell apart. To see the list with places and sizes: node --import tsx sites/forge/same-plane-scenes.ts
let scenes: typeof import("../same-plane-scenes.js");
beforeAll(async () => {
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" });
  scenes = await import("../same-plane-scenes.js");
}, 120000);
const tell = (list: Clash[]) => list.map((c) => `${c.a} | ${c.b}: ${c.area} mm² at ${c.at.join(", ")}, ${c.gap} mm apart`);

const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, more: Partial<Thing> = {}): Thing => {
  const g = new T.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
  return { name, look: name, solid: true, triangles: Float64Array.from(g.attributes.position!.array), ...more };
};
const wall = box("wall", 0, 0, 0, 2, 2, 0.2), find = (list: Thing[]) => clashes(list, { gap: safeGap(20) });

it("knows how near two faces may be", () => {
  expect(depthStep(1) * 1e6).toBeCloseTo(1.19, 1);
  expect([1, 3, 8, 20].map((z) => Number((safeGap(z) * 1000).toPrecision(2)))).toEqual([0.0048, 0.043, 0.31, 1.9]);
});

it("finds faces that flicker, and only those", () => {
  const front = (gap: number, more: Partial<Thing> = {}) => box("frame", 0.5, 0, 0.05 + gap, 0.4, 0.4, 0.1, more);
  const [spot] = find([wall, front(0)]);
  expect(spot).toMatchObject({ a: "wall", b: "frame", normal: [0, 0, 1], gap: 0 });
  expect(spot!.area).toBeCloseTo(160000, -2);
  expect(find([wall, front(0.001)])).toHaveLength(1);
  expect(find([wall, front(0.003)])).toHaveLength(0);
  expect(find([wall, front(-0.003)])).toHaveLength(0);
  // The same look, back to back, and covered by a third.
  expect(find([wall, front(0, { look: "wall" })])).toHaveLength(0);
  expect(find([wall, box("other", 0, 0, 0.2, 2, 2, 0.2)])).toHaveLength(0);
  expect(find([wall, front(0), box("cover", 0.5, 0, 0.2, 0.6, 0.6, 0.25)])).toHaveLength(0);
  // A mark has its own depth offset. A pane shows from behind too, whichever of the two comes first.
  expect(find([wall, front(0, { offset: -4 })])).toHaveLength(0);
  const pane = box("pane", 0, 0, 0.11, 1, 1, 0.02, { solid: false, twoSided: true });
  expect(find([wall, pane])).toHaveLength(1);
  expect(find([{ ...pane, triangles: pane.triangles.map((v, i) => (i % 3 ? v : v - 1)) }, wall])).toHaveLength(1);
  // A door slides: each of its places is judged, but not one against another.
  const leaf = (place: number) => box("leaf " + place, 0.5 + place, 0, 0.05, 0.4, 0.4, 0.1, { moves: { what: "door", place }, look: "leaf " + place, solid: !place });
  expect(find([wall, leaf(0), leaf(0.1)]).map((c) => [c.a, c.b].sort().join())).toEqual(["leaf 0,wall", "leaf 0.1,wall"]);
  // Shut, it hides nothing that shows when it is open.
  const gate = box("gate", 0, 0, 0.15, 2, 2, 0.1, { moves: { what: "gate", place: 0 } });
  expect(find([wall, front(0), gate]).map((c) => [c.a, c.b].sort().join())).toContain("frame,wall");
});

it.each(["guard", "cabin", "lantern", "daylight", "weather", "camp", "bunker", "shelf", "pump-house", "pump-dusk", "ferry", "houses", "neighbors", "doors"] as const)("shows no two faces in one plane: %s", async (id) => {
  expect(scenes.roomNames).toContain(id);
  const { things, hidden } = await scenes.tourRoom(id);
  // The scene is really there.
  expect(things.length).toBeGreaterThan({ guard: 1000, lantern: 1000, houses: 1000, neighbors: 2000, cabin: 500, bunker: 500, shelf: 300 }[id as string] ?? 10);
  expect(tell(clashes(things, { gap: safeGap(scenes.sight.room), hidden, least: 25 }))).toEqual([]);
}, 60000);

it("shows no two faces in one plane: furniture, the bunker's models and the rifle", async () => {
  const all = await scenes.allModels(), found: Record<string, string[]> = {};
  expect(all.length).toBeGreaterThan(45);
  for (const [name, model] of all) {
    const list = clashes(await scenes.modelThings(model), { gap: safeGap(scenes.sight.model), hidden: scenes.standing(name), least: 1 });
    if (list.length) found[name] = tell(list);
  }
  expect(found).toEqual({});
}, 60000);
