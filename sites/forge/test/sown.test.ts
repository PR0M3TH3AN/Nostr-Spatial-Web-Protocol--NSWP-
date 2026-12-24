import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { Landscape, small } from "../src/landscape.js";
import { Later, off } from "../src/sown.js";
import { FORMAT, normalize } from "../src/voxel/recipe.js";
import { layout, studio, type Mark, type Plant } from "../src/voxel/studio.js";

const jungle: Mark = {
  kind: "forest", radius: 14000, scale: 90, fringe: 40, points: [[-12000, -4000, 0], [10000, 6000, 0]],
  sow: { v: 1, seed: 90713, plants: [["treefern", 25], ["banana", 25], ["bamboo", 10], ["coconut", 15], ["swordfern", 40], ["longgrass", 30]] },
};
const grown = (marks: Mark[], plants: Plant[] = [], allow = (_: Plant) => true) =>
  new Landscape().compile(layout({ ...studio(), marks, ...(plants.length ? { plants } : {}) }), plants, allow);
const mark = (more: Partial<Mark> & { kind: Mark["kind"] }): Mark => ({ radius: 5000, points: [[0, 0, 0]], ...more });
const text = (plants: Plant[]) => plants.map((p) => [p.kind, p.x, p.z, p.scale ?? 100].join()).join("\n");
const world = (sow: unknown, more = {}) => ({ seed: 1, studio: { ...studio(), marks: [{ ...jungle, ...more, sow }] } }) as never;

it("a sown wood is the same wood for good: change nothing here, make a version 2", () => {
  const plants = grown([jungle]);
  expect(createHash("sha256").update(text(plants)).digest("hex")).toMatchInlineSnapshot(`"2423af541fd2e424970eb69d1ffe86fa86ea08fb4d6d0320ccbbb6f4005edd44"`);
  expect(new Set(plants.map((p) => p.kind)).size).toBe(6);
  for (const p of plants) expect(Math.hypot(p.x + 1000, p.z - 1000)).toBeLessThan(28000);
});

it("asks for format 21, and is saved the one way it is read", () => {
  const saved = normalize(world({ ...jungle.sow, gap: 100, vary: 20 }));
  expect(saved.format).toBe(21);
  expect(FORMAT).toBeGreaterThanOrEqual(21);
  expect(saved.studio!.marks![0].sow).toEqual(jungle.sow);
  expect(normalize(saved)).toEqual(saved);
  expect(normalize({ seed: 1, studio: { ...studio(), marks: [mark({ kind: "forest" })] } }).format).toBeUndefined();
});

it("refuses what it can't grow", () => {
  for (const sow of [null, {}, { v: 1, seed: 1, plants: [] }, { v: 1, seed: 1, plants: [["triffid", 5]] }, { v: 1, seed: 1, plants: [["oak", 0]] },
    { v: 1, seed: 1, plants: [["oak", 5], ["oak", 5]] }, { v: 1, seed: 1, plants: [["oak", 60], ["pine", 60]] }, { v: 1, seed: -1, plants: [["oak", 5]] },
    { v: 1, seed: 1, plants: [["oak", 5]], gap: 10 }]) expect(() => normalize(world(sow)), JSON.stringify(sow)).toThrow();
  expect(() => normalize(world({ v: 2, seed: 1, plants: [["oak", 5]] }))).toThrow(/newer Forge/);
  expect(() => normalize(world(jungle.sow, { kind: "clear", fringe: undefined }))).toThrow("Invalid planted area.");
  expect(() => normalize(world(jungle.sow, { mix: [1, 1, 1, 1] }))).toThrow("Invalid planted area.");
});

it("one wood goes under another, and keeps off plants placed by hand", () => {
  const palms = { ...jungle, sow: { v: 1 as const, seed: 5, plants: [["coconut", 80]] as [Plant["kind"], number][] } };
  const ferns = { ...jungle, sow: { v: 1 as const, seed: 5, plants: [["swordfern", 80]] as [Plant["kind"], number][] } };
  const alone = grown([palms]), both = grown([palms, ferns]);
  expect(alone.length).toBeGreaterThan(10);
  expect(text(both.filter((p) => !small(p)))).toBe(text(alone));
  expect(both.length).toBeGreaterThan(alone.length + 100);
  const own: Plant = { kind: "coconut", x: 0, z: 0 }, around = grown([palms], [own]);
  expect(around[0]).toEqual(own);
  for (const p of around.slice(1)) expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(4500);
});

it("later strokes clear, enlarge and shrink it; earlier ones don't", () => {
  const all = grown([jungle]), hole = mark({ kind: "clear" }), inside = (p: Plant) => p.x * p.x + p.z * p.z < 4000 ** 2;
  expect(all.some(inside)).toBe(true);
  expect(grown([jungle, hole]).some(inside)).toBe(false);
  expect(text(grown([hole, jungle]))).toBe(text(all));
  const size = (list: Plant[]) => list.filter(inside).reduce((n, p) => n + (p.scale ?? 100), 0) / list.filter(inside).length;
  expect(size(grown([jungle, mark({ kind: "grow" })]))).toBeGreaterThan(size(all) * 1.1);
  expect(size(grown([jungle, mark({ kind: "shrink" })]))).toBeLessThan(size(all) * 0.9);
});

it("taking plants out, water, a cut or a road makes no other plant appear or go", () => {
  const second: Mark = { ...jungle, sow: { ...jungle.sow!, seed: 12 } }, all = grown([jungle, second]), lines = new Set(text(all).split("\n"));
  const one = all.find((p) => p.kind === "banana")!, out = { ...jungle, sow: { ...jungle.sow!, without: [[one.x, one.z] as [number, number]] } };
  expect(normalize(world(out.sow)).studio!.marks![0].sow).toEqual(out.sow);
  const less = text(grown([out, second])).split("\n");
  expect(less.length).toBe(all.length - 1);
  for (const list of [less, text(grown([jungle, second], [], (p) => p.x > 0)).split("\n"), text(grown([jungle, second, mark({ kind: "clear", radius: 900, points: [[one.x, one.z, 0]] })])).split("\n")]) {
    expect(list.length).toBeLessThan(all.length);
    expect(list.every((line) => lines.has(line))).toBe(true);
  }
  // What is sown after a clear stroke does get the room.
  const inside = (p: Plant) => p.x * p.x + p.z * p.z < 4000 ** 2;
  expect(grown([jungle, mark({ kind: "clear" }), second]).filter(inside).length).toBeGreaterThan(20);
});

it("the far skyline knows the same trees and the stroke they came from", () => {
  const s = layout({ ...studio(), marks: [mark({ kind: "clear" }), jungle] }), far = new Landscape().skyline(s, () => true);
  expect(text(far.map(({ p }) => p))).toBe(text(grown(s.marks!).filter((p) => !small(p))));
  expect(new Set(far.map(({ source }) => source))).toEqual(new Set([1]));
});

it("a wood over the whole of the largest map stays within its limits", () => {
  const s = layout({ ...studio(), marks: [{ ...jungle, radius: 160000, points: [[0, 0, 0]] }] }, 320000);
  const plants = new Landscape(1280).compile(s, [], () => true);
  expect(plants.filter(small).length).toBeLessThanOrEqual(32768);
  expect(plants.filter((p) => !small(p)).length).toBeLessThanOrEqual(12288);
  expect(JSON.stringify(s.marks).length).toBeLessThan(400);
  // Two of them would hold up a page for seconds: refused before anything grows.
  expect(() => layout({ ...studio(), marks: [0, 1].map(() => s.marks![0]) }, 320000)).toThrow(/Too much planted/);
});

it("a plant looks only at the later strokes that reach it, and finds the same as if it looked at all", () => {
  let n = 7;
  const random = (most: number) => ((n = Math.imul(n, 1103515245) + 12345) >>> 8) % most, place = (): [number, number, number] => [random(60000) - 30000, random(60000) - 30000, 0];
  const marks = Array.from({ length: 60 }, (_, i): Mark => ({ kind: (["clear", "grow", "shrink", "forest"] as const)[i % 4]!, radius: 250 + random(9000), points: Array.from({ length: 1 + random(5) }, place) }));
  const later = new Later(marks);
  let found = 0;
  for (let k = 0; k < 2000; k++) {
    const [x, z] = place(), index = random(60);
    const all = marks.flatMap((e, i) => (i > index && e.kind !== "forest" && off(e, x, z) < e.radius ** 2 ? [[i, off(e, x, z)]] : []));
    expect([...later.at(index, x, z)].map(({ i, d2 }) => [i, d2])).toEqual(all);
    found += all.length;
  }
  expect(found).toBeGreaterThan(1000);
});
