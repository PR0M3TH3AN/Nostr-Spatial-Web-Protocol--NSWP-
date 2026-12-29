import { expect, it } from "vitest";
import { made } from "./workshop-page.js";
import { recipeText, stateRoot } from "../src/voxel/recipe.js";
import { entranceSizes, wallMaterials } from "../src/new-kinds.js";
import { onFace, patternAt, worldBasis } from "../src/voxel/skins.js";

const room = (x = 0, extra = {}) => ({ do: "place", kind: "room", set: { x, z: 0, w: 6, d: 5, y: 5, roof: "gable", ...extra } });
const change = (piece: string, ...surfaces: object[]) => ({ do: "change", piece, set: { surfaces } });
const wall = { on: "-Z", side: "in", finish: "cobble", pattern: "stone", x: 0.25, y: -0.1, turn: 15, scale: 125 };

it("uses metres both ways for a room's entrance and each surface", async () => {
  const t = made(), set = { doorWidth: 2, doorHeight: 2.5, surfaces: [wall] };
  const r = await t.build("lake", [room(0, set)]);
  expect(r.ok, r.error).toBe(true);
  expect(t.state().blocks[0]).toMatchObject({ doorWidth: 2000, doorHeight: 2500, skins: [{ x: 250, y: -100, turn: 15, scale: 125 }] });
  expect((await t.run("look", { x: 0, z: 0 })).pieces).toMatchObject([set]);
});

it("supports one press around the corner in a single job with Undo and Redo", async () => {
  const t = made(), [piece] = (await t.build("lake", [room()])).pieces;
  const before = await stateRoot(t.page.recipe());
  const r = await t.build("walls", [change(piece, wall, { on: "+X", side: "in", lineUp: true })]);
  expect(r.ok, r.error).toBe(true);
  const p = t.state().blocks[0];
  const uv = p.skins!.map(k => patternAt(k, onFace(worldBasis(p, k.on, k.side), [2800, 6300, -2300])));
  expect(uv[0]).toEqual(uv[1]);
  const after = await stateRoot(t.page.recipe());
  t.undo(); expect(await stateRoot(t.page.recipe())).toBe(before);
  t.redo(); expect(await stateRoot(t.page.recipe())).toBe(after);
});

it("lines up across the passage and resets just one floor", async () => {
  const t = made(), [a, b] = (await t.build("lake", [room(), room(6)])).pieces;
  const r = await t.build("boards", [change(a, { on: "floor", finish: "gray", pattern: "boards", turn: 90, x: 0.2 }), change(b, { on: "floor", lineUp: true })]);
  expect(r.ok, r.error).toBe(true);
  expect(t.state().blocks[1].skins).toEqual([{ on: "floor", cladding: "boards", finish: "gray", turn: 90, x: -5800 }]);
  await t.build("reset", [change(b, { on: "floor", reset: true })]);
  expect(t.state().blocks[1].skins).toBeUndefined();
  expect(t.state().blocks[0].skins).toHaveLength(1);
});

it("does not write an earlier change if another surface is invalid", async () => {
  const t = made(), [piece] = (await t.build("lake", [room()])).pieces, before = recipeText(t.page.recipe());
  for (const bad of [{ on: "ceiling", side: "in" }, { on: "-X" }, { on: "other" }, { on: "floor", turn: 360 }]) {
    expect((await t.build("walls", [change(piece, wall, { finish: "rock", ...bad })])).ok).toBe(false);
    expect(recipeText(t.page.recipe())).toBe(before);
  }
});

it("honors the same two switches as the hand tools", async () => {
  const t = made();
  try {
    wallMaterials.open = entranceSizes.open = false;
    for (const set of [{ surfaces: [wall] }, { doorWidth: 2 }]) expect((await t.build("lake", [room(0, set)])).ok).toBe(false);
    expect(t.state().blocks).toHaveLength(0);
  } finally { wallMaterials.open = entranceSizes.open = true; }
});
