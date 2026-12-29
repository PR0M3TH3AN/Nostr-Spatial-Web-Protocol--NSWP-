// Giving one piece or one face a pattern of its own (world format 47), by hand and by an agent. A build without --own-looks makes none.
import { beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => { (globalThis as Record<string, unknown>).__ownLooks = true; });
import { checked } from "../src/library.js";
import { ownLooks } from "../src/new-kinds.js";
import { brickStart, claddingColors, finishFace, finishPiece, shade, slideRange } from "../src/room-material.js";
import { RoomSkins, SkinRows } from "../src/skin-draw.js";
import { transformBlock } from "../src/transform-selection.js";
import { each } from "../src/voxel/long-path.js";
import { formatNeeded, newRecipe, recipeText } from "../src/voxel/recipe.js";
import { onFace, pieceBasis, patternAt, type Look } from "../src/voxel/skins.js";
import { toPlan } from "../src/voxel/frame.js";
import { trace, type Point } from "../src/voxel/sketch.js";
import { studio, type Block, type Studio } from "../src/voxel/studio.js";
import { commands } from "../src/workshop.js";
import { made } from "./workshop-page.js";

const wall = (more: Partial<Block> = {}): Block => ({ type: "wall", x: 0, y: 4000, z: 0, w: 4000, d: 200, h: 3000, thickness: 200, finish: "orange", ...more });
const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 10000, y: 4000, z: 1000, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", ...more });
const path = (points: Point[], more: Partial<Block> = {}): Block => ({ ...trace("path", points, 4000, 3000, 200, "orange", 1000), ...more });
const scene = (...blocks: Block[]) => checked({ ...newRecipe(37), studio: { ...studio(), blocks } });
const look: Look = { pattern: "brick", joint: 0x123456, scale: 80, turn: 30, x: 120, y: 250 };
/** What the pattern shows at a place of the world, on the side that faces this way. */
const shows = (b: Block, way: [number, number, number], [x, y, z]: number[]) => { const p = toPlan(b.frame, x!, z!, true); return patternAt(b.look!, onFace(pieceBasis(way), [p.x, y!, p.z])); };
const same = (a: Point, b: Point) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));
beforeEach(() => { ownLooks.open = true; });

it("puts brick on the chosen path and on nothing else, and takes it off again to the same bytes", () => {
  const before = scene(path([[0, 0], [3000, 0], [6000, 0]]), path([[6000, 0], [9000, 0], [9000, 4000]]), path([[0, 9000], [5000, 9000]]), wall({ x: 20000 }), room({ z: 20000 })), s = structuredClone(before.studio!);
  each(s, 0, (b) => finishPiece(b, { pattern: "brick" }));
  const after = checked({ ...before, studio: s });
  expect([before.format, after.format]).toEqual([before.format, 47]); expect(formatNeeded(before.studio)).not.toBe(47);
  expect(after.studio!.blocks.map((b) => [b.look?.pattern, b.tint, b.finish])).toEqual([["brick", brickStart.tint, "orange"], ["brick", brickStart.tint, "orange"], [undefined, undefined, "orange"], [undefined, undefined, "orange"], [undefined, undefined, "gray"]]);
  expect(after.studio!.blocks.slice(2)).toEqual(before.studio!.blocks.slice(2));
  const back = structuredClone(after.studio!);
  each(back, 1, (b) => finishPiece(b, { pattern: "none" }));
  expect(recipeText(checked({ ...before, studio: back }))).toBe(recipeText(before));
});

it("begins brick in brick's colors and size, and keeps what somebody chose", () => {
  const plain = wall(); finishPiece(plain, { pattern: "brick" });
  expect([plain.tint, plain.look]).toEqual([brickStart.tint, { pattern: "brick", joint: brickStart.joint, scale: 50 }]);
  finishPiece(plain, { pattern: "planks" });
  expect([plain.tint, plain.look]).toEqual([undefined, { pattern: "planks" }]);
  const chosen = wall({ tint: 0x224466 }); finishPiece(chosen, { pattern: "brick", joint: 0xffffff, scale: 75, turn: 45 }); finishPiece(chosen, { x: 500 });
  expect([chosen.tint, chosen.look]).toEqual([0x224466, { pattern: "brick", joint: 0xffffff, x: 500, turn: 45, scale: 75 }]);
  finishPiece(chosen, { pattern: "cells", joint: "none" });
  expect([chosen.tint, chosen.look]).toEqual([0x224466, { pattern: "cells", x: 500, turn: 45, scale: 75 }]);
  const boards = wall({ cladding: "boards", tint: claddingColors.boards }); finishPiece(boards, { pattern: "brick" });
  expect([boards.cladding, boards.tint]).toEqual([undefined, brickStart.tint]);
  scene(plain, chosen, boards);
});

it("refuses in plain words, and leaves the piece as it was", () => {
  const b = wall(), was = structuredClone(b);
  expect(() => finishPiece(b, { turn: 20 })).toThrow("Choose a pattern first.");
  expect(() => finishPiece(b, { pattern: "brick", scale: 5 })).toThrow("limits");
  expect(() => finishFace({ ...studio(), blocks: [room()] }, 0, { on: "floor" }, { joint: 5 })).toThrow("Choose a pattern first.");
  ownLooks.open = false;
  expect(() => finishPiece(b, { pattern: "brick" })).toThrow("next update");
  expect(() => finishFace({ ...studio(), blocks: [room()] }, 0, { on: "floor" }, { pattern: "brick" })).toThrow("next update");
  expect(b).toEqual(was);
});

it("gives one face of a room its own bricks, and the room's finish back", () => {
  const before = scene(room()), s = structuredClone(before.studio!);
  finishFace(s, 0, { on: "+Z", side: "out" }, { pattern: "brick" });
  expect(s.blocks[0]!.skins).toEqual([{ on: "+Z", side: "out", finish: "gray", pattern: "brick", tint: brickStart.tint, joint: brickStart.joint, scale: 50 }]);
  finishFace(s, 0, { on: "+Z", side: "out" }, { joint: 0, x: 250 });
  expect(checked({ ...before, studio: s })).toMatchObject({ format: 47, studio: { blocks: [{ skins: [{ joint: 0, x: 250 }] }] } });
  finishFace(s, 0, { on: "+Z", side: "out" }, { pattern: "stone" });
  expect(s.blocks[0]!.skins).toEqual([{ on: "+Z", side: "out", finish: "gray", cladding: "stone", x: 250 }]);
  finishFace(s, 0, { on: "+Z", side: "out" }, { reset: true });
  expect(recipeText(checked({ ...before, studio: s }))).toBe(recipeText(before));
});

it("takes the pattern along when a path, a wall or a room is moved, and leaves it on a wall that follows its own bends", () => {
  const moved = (b: Block, ...ops: ["x" | "y" | "z" | "turn", number][]) => { const s: Studio = { ...studio(), blocks: [structuredClone(b)] }; for (const [op, v] of ops) transformBlock(s, 0, op, v); return checked({ ...newRecipe(37), studio: s }).studio!.blocks[0]!; };
  const p = path([[0, 0], [3000, 1000], [6000, 0]], { look }), up: [number, number, number] = [0, 1, 0];
  same(shows(moved(p, ["x", 1370], ["z", -2210]), up, [3000 + 1370, 4000, 1000 - 2210]), shows(p, up, [3000, 4000, 1000]));
  for (const [b, way, far] of [[wall({ look }), [0, 0, 1], [1370, 730, 5000]], [wall({ look, w: 200, d: 4000 }), [1, 0, 0], [900, 730, 1370]], [wall({ look, frame: { angle: 3000, x: 2000, z: 100 } }), [0, 0, 1], [1370, 730, 5000]]] as [Block, [number, number, number], number[]][]) {
    const at = [b.x + 700, b.y + 900, b.z + 50], a = shows(b, way, at), n = moved(b, ["x", far[0]!], ["y", far[1]!], ["z", far[2]!]);
    same(shows(n, way, at.map((v, i) => v + far[i]!)), a);
    expect(shows(moved(b, ["x", 1370], ["x", -1370]), way, at)).toEqual(a);
  }
  expect(moved(room({ look }), ["x", 1370], ["y", 730]).look).toEqual({ ...look, y: 980 });
  const bent = { ...trace("wall", [[0, 0], [2000, 800], [4000, 0]], 4000, 3000, 200, "orange", 0), look } as Block;
  expect(moved(bent, ["x", 1370], ["y", 730]).look).toEqual({ ...look, y: 980 });
  // The row that draws it moves with the wall too.
  const rows = new SkinRows(), a = wall({ look }), c = moved(a, ["x", 1370]);
  const u = (b: Block, x: number) => { const row = new RoomSkins(b, rows).box({ x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, d: b.d }, [0, 0, 0, 0, 0, 0])[2]! * 12; return rows.data[row]! * x + rows.data[row + 1]! * 5 + rows.data[row + 2]! * 0.2 + rows.data[row + 3]!; };
  expect(u(c, 2.37)).toBeCloseTo(u(a, 1), 5);
});

it("goes on from a wall or floor with the same pattern that it is moved up to, a turned one too", () => {
  for (const frame of [undefined, { angle: 3000, x: 9000, z: -4000 }]) {
    const still = wall({ look, ...(frame ? { frame } : {}) }), gone = wall({ x: 1000, z: 3000, look: { ...look, x: 777, y: 31 }, ...(frame ? { frame } : {}) });
    const s: Studio = { ...studio(), blocks: [still, gone] }, turn = ((frame?.angle ?? 0) * Math.PI) / 18000, go = (x: number, z: number) => { transformBlock(s, 1, "x", Math.round(x * Math.cos(turn) - z * Math.sin(turn))); transformBlock(s, 1, "z", Math.round(x * Math.sin(turn) + z * Math.cos(turn))); };
    go(3000, -3000);
    const b = s.blocks[1]!, joint = toPlan(still.frame, 4000, 100);
    const [one, two] = [still, b].map((p) => shows(p, [0, 0, 1], [joint.x, 5000, joint.z]));
    one!.forEach((v, i) => expect(Math.abs(v - two![i]!)).toBeLessThan(0.003));
    // Away again, and beside another pattern: it keeps its own.
    const own = b.look; go(900, 2000); expect(b === s.blocks[1]).toBe(false); expect(s.blocks[1]!.look).not.toEqual(own);
  }
  const s: Studio = { ...studio(), blocks: [wall({ look }), wall({ x: 9000, look: { ...look, pattern: "wood" } })] };
  transformBlock(s, 1, "x", -5000); expect(s.blocks[1]!.look).toEqual({ ...look, pattern: "wood", x: -4880 });
});

it("never refuses a move for a pattern that lies too far off", () => {
  const s: Studio = { ...studio(), blocks: [wall({ look: { ...look, x: 999000 } })] };
  transformBlock(s, 0, "x", 5000); expect(s.blocks[0]!.look!.x).toBe(999000); scene(s.blocks[0]!);
  expect([slideRange("x", 5000, () => 999000).high(), slideRange("x", 5000, () => -12300).low(), slideRange("scale", 0, () => 50).low()]).toEqual([1000000, -20000, 10]);
  expect(shade(0xffffff)).toBe(0xaaaaaa);
});

it("lets an agent give a piece its pattern, change one thing of it and take it back", async () => {
  const w = made(scene(path([[0, 0], [1000, 0], [2000, 0]]), path([[2000, 0], [3000, 0], [4000, 0]]), wall({ z: 8000 }), room({ z: 12000 }))), first = recipeText(w.page.recipe());
  const all = async () => (await w.run("look", { x: 0, z: 0, within: 40 })).pieces as { piece: string; kind: string; path?: string; pattern?: object }[];
  const p = (await all()).find((a) => a.path)!, r = (await all()).find((a) => a.kind === "room")!, side = (await all()).find((a) => a.kind === "wall")!;
  expect((await w.build("brick", [{ do: "change", piece: p.piece, set: { pattern: { pattern: "brick", joint: "#e0d8c8", x: 0.12 } } }])).error).toBeUndefined();
  const bricks = { pattern: "brick", joint: 0xe0d8c8, x: 120, scale: 50 };
  expect(w.state().blocks.map((b) => b.look)).toEqual([bricks, bricks, undefined, undefined]);
  expect((await w.build("brick", [{ do: "change", piece: p.piece, set: { pattern: { turn: 90 }, color: "#336699" } }])).error).toBeUndefined();
  expect(w.state().blocks.slice(0, 2).map((b) => [b.look, b.tint])).toEqual([0, 1].map(() => [{ ...bricks, turn: 90 }, 0x336699]));
  // What it reads is what it can send.
  const read = (await all()).find((a) => a.piece === p.piece)!.pattern!;
  expect((await w.build("wall", [{ do: "change", piece: side.piece, set: { pattern: read } }])).error).toBeUndefined();
  expect(w.state().blocks[2]!.look).toEqual({ ...bricks, turn: 90 });
  expect((await w.build("face", [{ do: "change", piece: r.piece, set: { surfaces: [{ on: "+Z", side: "in", pattern: "brick", joint: "#000000" }] } }])).error).toBeUndefined();
  expect(w.state().blocks[3]!.skins).toMatchObject([{ on: "+Z", side: "in", pattern: "brick", joint: 0 }]);
  expect((await w.build("new", [{ do: "place", kind: "wall", set: { from: [-9, -9], to: [-5, -9], y: 4, pattern: { pattern: "planks" } } }])).error).toBeUndefined();
  expect(w.state().blocks[4]!.look).toEqual({ pattern: "planks" });
  for (let i = 0; i < 5; i++) w.undo();
  expect(recipeText(w.page.recipe())).toBe(first);
  for (let i = 0; i < 5; i++) w.redo();
  for (const job of ["new", "face", "wall", "brick"]) expect((await w.back(job)).ok).toBe(true);
  expect(w.state().blocks).toEqual(checked(JSON.parse(first)).studio!.blocks);
});

it("tells an agent in plain words what doesn't go", async () => {
  const w = made(scene(wall())), [p] = (await w.run("look", { x: 0, z: 0, within: 24 })).pieces as { piece: string }[], ask = async (set: object) => (await w.build("x", [{ do: "change", piece: p!.piece, set }])).error;
  expect(await ask({ pattern: { pattern: "brick" }, cladding: "stone" })).toContain("not both");
  expect(await ask({ pattern: { turn: 5 } })).toContain("Choose a pattern first.");
  expect(await ask({ pattern: {} })).toContain("Say what changes");
  expect(await ask({ pattern: { pattern: "tartan" } })).toContain("must be one of");
  expect(await ask({ pattern: { pattern: "brick", joint: "red" } })).toContain("#rrggbb");
  expect(JSON.stringify(commands)).toContain('"joint"');
});
