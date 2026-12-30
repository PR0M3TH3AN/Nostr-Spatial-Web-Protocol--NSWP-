// The Path tool with paths of any length, and materials that belong to the chosen piece (the owner, 28 December 2026).
import { expect, it, vi } from "vitest";
import { Group, Scene, Vector3 } from "three";
import type { UiAction } from "nswp-sdk/ui";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { deletePiece } from "../src/delete-chosen.js";
import { materialLink, sharedBy, sharedWords } from "../src/material-links.js";
import { transformBlock } from "../src/transform-selection.js";
import { boxOfPath, each, piecesOf, whole } from "../src/voxel/long-path.js";
import { distance, knots, rail, sides, worldPoint, type Point } from "../src/voxel/sketch.js";
import { footprint, layout, studio, type Block, type Studio } from "../src/voxel/studio.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";

const m = 1000, wide = newRecipe(39, 640);
const hill = (x: number, z: number) => 4000 + 30000 * Math.exp(-(x * x + z * z) / 6e9), hollow = (x: number, z: number) => 8000 - hill(x, z);
function model(scale = 1, ground?: (x: number, z: number) => number) {
  const root = new Group(), b = new Blockout(new Scene(), root, groundMaterial());
  b.halfExtent = 320000; b.maxHeightM = 384;
  b.tool = "path"; b.free = true; b.pathWidth = 3000; b.follow = !!ground; b.terrain = ground;
  (b as unknown as { model: Group }).model.scale.setScalar(scale);
  return b;
}
function draw(b: Blockout, line: Point[]) {
  b.begin(new Vector3(line[0][0] / m, 4, line[0][1] / m));
  for (const [x, z] of line.slice(1)) b.move(new Vector3(x / m, 4, z / m));
  const s = b.finishDrag();
  b.state = s;
  return { s };
}
const straight = Array.from({ length: 1001 }, (_, i): Point => [(i / 2 - 250) * m, 10 * m]);
const winding = Array.from({ length: 601 }, (_, i): Point => [Math.round((i / 2 - 150) * m), Math.round(5000 * Math.sin((i / 40) * 2 * Math.PI)) || 0]);
const edges = (b: Block) => { const s = sides(rail(b), b.sketch!.width!, false); return [s[0], s[s.length - 1]].map((e) => e.map((p) => worldPoint(b, p))); };
function onePath(s: Studio, at = 0) {
  const line = piecesOf(s.blocks, at);
  for (let i = 1; i < line.length; i++) {
    const a = s.blocks[line[i - 1]], b = s.blocks[line[i]], end = edges(a)[1], start = edges(b)[0];
    for (const k of [0, 1]) expect(distance(end[k], start[k])).toBeLessThan(0.001);
    expect(b.y + (b.sketch!.grades?.[0] ?? 0)).toBe(a.y + (a.sketch!.grades?.at(-1) ?? 0));
  }
  return line;
}

it("draws 500 m straight and 300 m winding, flat, over a hill and across a hollow, at the table and on foot", () => {
  for (const line of [straight, winding]) for (const ground of [undefined, hill, hollow]) for (const scale of [0.004, 1]) {
    const b = model(scale, ground), { s } = draw(b, line);
    expect(b.aside).toBeUndefined();
    expect(whole(s.blocks)).toHaveLength(1);
    const path = onePath(s).map((i) => s.blocks[i]);
    expect(knots(path[0])[0]).toEqual(line[0]);
    expect(knots(path.at(-1)!).at(-1)).toEqual(line.at(-1));
    expect(path.every((p) => !!p.sketch!.grades === !!ground)).toBe(true);
  }
}, 30_000);

it("keeps what was drawn when it can't go on, and says why in one line", () => {
  const b = model(1, (x, z) => (x > 60 * m ? NaN : 4000)), { s } = draw(b, straight), box = boxOfPath(s.blocks, piecesOf(s.blocks, 0));
  expect(b.aside).toMatch(/^The path ends here: there is no ground/);
  expect(box.w).toBeGreaterThan(290 * m);
  onePath(s);
  b.terrain = () => NaN;
  expect(() => draw(b, straight)).toThrow(/no ground/);
});

it("pulls a dot, moves, raises, sizes and deletes the whole path, and Undo has one step for each", () => {
  const b = model(), { s } = draw(b, straight), n = s.blocks.length, box = boxOfPath(s.blocks, onePath(s));
  b.apply(s);
  b.tool = "select"; b.pick = { index: 0, light: false }; b.highlight();
  expect(b.chosenPieces).toHaveLength(n);
  // The last dot belongs to the last piece.
  const beads = b.handles.beads, end = beads.at(-1)!;
  expect(end.index).toBe(piecesOf(s.blocks, 0).at(-1));
  const from = new Vector3(250, 4.04, 10), ray = new Vector3(0, -1, 0);
  expect(b.aim(new Vector3(250, 30, 10), ray)).toBeTruthy();
  expect(b.begin(from)).toBe(true);
  b.move(new Vector3(250, 4.04, 30));
  const pulled = b.finishDrag();
  expect(pulled.blocks).toHaveLength(n);
  expect(knots(pulled.blocks[end.index]).at(-1)).toEqual([250 * m, 30 * m]);
  expect(pulled.blocks.filter((p, i) => JSON.stringify(p) !== JSON.stringify(s.blocks[i]))).toHaveLength(1);
  onePath(pulled);
  const change = (edit: (t: Studio) => void) => { const t = structuredClone(s); edit(t); return layout(t, 320000, true); };
  const up = change((t) => transformBlock(t, 3, "y", 2000));
  expect(up.blocks.every((p, i) => p.y === s.blocks[i].y + 2000)).toBe(true);
  onePath(up);
  const small = change((t) => transformBlock(t, 3, "size", 0.5, b.pathRules));
  expect(boxOfPath(small.blocks, onePath(small)).w / box.w).toBeCloseTo(0.5, 2);
  expect(change((t) => deletePiece(t, 4)).blocks).toHaveLength(0);
});

it("gives one of two orange paths its own material: the other path, a floor and a wall keep theirs, also saved and opened again", async () => {
  const b = model();
  draw(b, straight);
  const { s } = draw(b, winding.map(([x, z]): Point => [x, z + 60 * m]));
  s.blocks.push(footprint("wall", [0, 4, -20], [0, 4, -14], 500, 3000, 200, "orange"), footprint("floor", [9, 4, -20], [15, 4, -14], 500, 3000, 200, "orange"));
  expect(whole(s.blocks)).toHaveLength(4);
  const chosen = piecesOf(s.blocks, 2), next = structuredClone(s);
  each(next, 2, (p) => { p.finish = "gray"; p.cladding = "stone"; p.tint = 0xa59e93; });
  const kept = normalize(JSON.parse(JSON.stringify(normalize({ ...wide, studio: next }))));
  const blocks = kept.studio!.blocks;
  expect(chosen.length).toBeGreaterThan(5);
  blocks.forEach((p, i) => {
    if (chosen.includes(i)) expect(p).toMatchObject({ cladding: "stone", tint: 0xa59e93 });
    else expect(p).toEqual(s.blocks[i]);
  });
  expect(await stateRoot(kept)).toBe(await stateRoot(normalize(JSON.parse(JSON.stringify(kept)))));
});

it("counts a long path once and says how many pieces a shared material changes", () => {
  const b = model(), { s } = draw(b, straight);
  s.blocks.forEach((p) => (p.finish = "orange"));
  expect(s.blocks.length).toBeGreaterThan(5);
  expect(sharedWords({ ...s, surface: "natural" }, "orange")).toBe("Edit the orange material ›");
  s.surface = "natural";
  for (const x of [0, 3, 6, 9, 12]) s.blocks.push(footprint("wall", [x, 4, -20], [x, 4, -14], 500, 3000, 200, "orange"));
  expect(sharedWords(s, "orange")).toBe("Change all 6 orange pieces ›");
  expect(sharedWords({ ...s, surface: "orange" }, "orange")).toBe("Change all 6 orange pieces and the ground ›");
  // Boards, stone and panels are a piece's own: the shared material doesn't show there.
  Object.assign(s.blocks.at(-1)!, { cladding: "boards", tint: 0xb78a61 });
  expect(sharedBy(s, "orange")).toEqual({ pieces: 5, ground: false });
  const rows = new Map<string, UiAction>(), open = vi.fn();
  materialLink((a) => rows.set(a.id, a), { id: "x", hidden: () => false, slot: () => "orange", owner: () => "path", name: () => "Orange", color: () => "#fff", open, words: (slot) => sharedWords(s, slot) });
  expect(rows.get("x")!.hidden!()).toBe(true);
  expect((rows.get("x-edit")!.label as () => string)()).toBe("Change all 5 orange pieces ›");
});

it("goes on from a path's end as the same path, from either end and up to another one, without a gap or a step", () => {
  for (const ground of [undefined, hill]) for (const end of [250, -250]) {
    const b = model(0.004, ground), top = (x: number, z: number) => (ground?.(x, z) ?? 4000) / m;
    draw(b, straight);
    b.finish = "orange";
    b.state.blocks.forEach((p) => (p.cladding = "stone"));
    const n = b.state.blocks.length, away = Math.sign(end);
    // The hand begins a meter beside the end, on the path, and draws a bend.
    const at = (i: number) => [end + away * (i / 2 - 0.4), 10.8 + 12 * Math.sin(i / 30)] as const;
    b.begin(new Vector3(at(0)[0], top(at(0)[0] * m, 10 * m), at(0)[1]));
    for (let i = 1; i < 110; i++) b.move(new Vector3(at(i)[0], top(at(i)[0] * m, at(i)[1] * m), at(i)[1]));
    const s = b.finishDrag();
    expect(s.blocks.length).toBeGreaterThan(n);
    expect(whole(s.blocks)).toHaveLength(1);
    onePath(s, n);
    // It looks like the path it goes on from.
    expect(s.blocks.every((p) => p.cladding === "stone")).toBe(true);
  }
  // Two paths apart, and a third that closes the gap between them.
  const b = model(0.004, hill), stretch = (from: number, to: number) => Array.from({ length: 61 }, (_, i): Point => [Math.round((from + ((to - from) * i) / 60) * m), 0]);
  draw(b, stretch(-100, -40)); draw(b, stretch(100, 40));
  expect(whole(b.state.blocks)).toHaveLength(2);
  const gap = stretch(-40.5, 40.6);
  b.begin(new Vector3(gap[0][0] / m, hill(...gap[0]) / m, 0));
  for (const [x, z] of gap.slice(1)) b.move(new Vector3(x / m, hill(x, z) / m, z / m));
  const s = b.finishDrag();
  // The second one was drawn towards the first: one of them would have to be turned round, so the drawing just ends there.
  expect(whole(s.blocks)).toHaveLength(2);
  const c = model(0.004, hill);
  draw(c, stretch(-100, -40)); draw(c, stretch(40, 100));
  c.begin(new Vector3(gap[0][0] / m, hill(...gap[0]) / m, 0));
  for (const [x, z] of gap.slice(1)) c.move(new Vector3(x / m, hill(x, z) / m, z / m));
  const joined = c.finishDrag();
  expect(whole(joined.blocks)).toHaveLength(1);
  onePath(joined);
});

it("draws back over a path as a path of its own", () => {
  const b = model(1);
  draw(b, straight);
  const { s } = draw(b, Array.from({ length: 60 }, (_, i): Point => [(249.8 - i / 2) * m, (10 + i / 4) * m]));
  expect(whole(s.blocks)).toHaveLength(2);
});
