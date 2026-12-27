import { expect, it } from "vitest";
import { Group, InstancedMesh, Mesh, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { finishFace } from "../src/room-material.js";
import { bunker } from "../src/bunker.js";
import { lakeside } from "../src/lakeside.js";
import { checked, pack, unpack } from "../src/library.js";
import { opening } from "../src/opening.js";
import { validateClearance } from "../src/voxel/architecture.js";
import { fieldReader } from "../src/voxel/field.js";
import { recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { onFace, patternAt, skinOf, worldBasis } from "../src/voxel/skins.js";

function build(r: Recipe) {
  const group = new Group(), b = new Blockout(new Scene(), group, groundMaterial());
  const field = fieldReader(r);
  b.soil = b.terrain = field.top;
  b.apply(r.studio!);
  let draws = 0, triangles = 0;
  group.traverseVisible(m => {
    if(m instanceof Mesh && m.name==="forge-room-pieces"){
      draws++;triangles+=m.geometry.drawRange.count/3;
    }
    if (!(m instanceof InstancedMesh) || !m.count) return;
    draws++;
    triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * m.count;
  });
  return { field, b, cost: { draws, triangles } };
}

for (const [name, make] of [["cabin", lakeside], ["bunker-materials", () => bunker(true)]] as const) {
  it(name + " opens by address and keeps its hash after packing", async () => {
    const r = make(), text = recipeText(r);
    const o = await opening(new URL("https://forge.test/?example=" + name));
    expect(o.refused).toBeUndefined();
    expect(recipeText(o.recipe)).toBe(text);
    expect(r.format).toBe(22);
    const bytes = await pack(new TextEncoder().encode(text));
    const again = checked(JSON.parse(new TextDecoder().decode(await unpack(bytes))));
    expect(await stateRoot(again)).toBe(await stateRoot(r));
    expect(() => validateClearance(again.studio!)).not.toThrow();
  });
}

it("keeps the lake below the windows and the ground below the whole floor", () => {
  const { field } = build(lakeside());
  expect(field.top(-2000, -15000)).toBeLessThan(-250);
  for (let z = -5000; z <= 0; z += 250) for (let x = -5000; x <= 5000; x += 250) {
    const y = field.top(x, z);
    expect(y).toBeLessThan(100);
    expect(y).toBeGreaterThanOrEqual(-100);
  }
});

it("has a clear path through the front door and study, with solid walls beside it", () => {
  const { b } = build(lakeside());
  for (let z = 1; z >= -2.5; z -= 0.1) expect(b.clear(-2, 0.1, z, 1.75)).toBe(true);
  for (let x = -2; x <= 3; x += 0.1) {
    expect(b.floor(x, -2.5, 1, 0)).toBeCloseTo(0.1);
    expect(b.clear(x, 0.1, -2.5, 1.75)).toBe(true);
  }
  expect(b.clear(1, 0.1, -1, 1.75)).toBe(false);
  expect(b.clear(-2, 0.1, -4.9, 1.75)).toBe(false);
});

it.each(["floor", "ceiling"] as const)("continues the %s through the passage", on => {
  const uv = lakeside().studio!.blocks.filter(p=>p.type==="room").map(p => patternAt(skinOf(p, on)!, onFace(worldBasis(p, on), [1000, 100, -2500])));
  expect(uv[0]).toEqual(uv[1]);
});

it("uses the existing batches for both rooms and their finishes", () => {
  const r = lakeside(), dressed = build(r).cost;
  for (const p of r.studio!.blocks) delete p.skins;
  expect(dressed).toEqual(build(r).cost);
  expect(dressed).toEqual({ draws: 3, triangles: 828 });
});

it("keeps the original bunker available and replaces lining blocks in the comparison", () => {
  const old = recipeText(bunker()), r = bunker(true);
  expect(recipeText(bunker())).toBe(old);
  expect(r.studio!.blocks.length).toBeLessThan(bunker().studio!.blocks.length);
  expect(build(r).cost).toEqual({ draws: 2, triangles: 3492 });
});

it("keeps both ways out of the bunker entrance passable", () => {
  const { b } = build(bunker(true));
  for (let x = 0; x <= 3.5; x += 0.1) expect(b.clear(x, 0, 6, 1.75)).toBe(true);
  for (let z = 6; z > 2; z -= 0.1) expect(b.clear(0, 0, z, 1.75)).toBe(true);
  expect(b.clear(2.5, 0, 5, 1.75)).toBe(false);
});

it("sends one wall adjustment as a small shared edit and can replay its inverse", async () => {
  const r = lakeside(), before = r.studio!, after = structuredClone(before);
  finishFace(after, 0, { on: "-X", side: "in" }, { finish: "rock", pattern: "stone", turn: 30, x: 125 });
  const delta = difference(before, after);
  expect(new TextEncoder().encode(JSON.stringify(delta)).length).toBeLessThan(3200);
  const result = applyEdit(r, delta);
  expect(await stateRoot(result)).toBe(await stateRoot({ ...r, studio: after }));
  expect(await stateRoot(applyEdit(result, difference(after, before)))).toBe(await stateRoot(r));
});

import { faceCuts } from "../src/new-kinds.js";
it.each([["cabin-cuts",3,912],["bunker-cuts",2,3624]] as const)("counts the finished shapes in %s",async(name,draws,triangles)=>{
  const url=new URL("https://forge.test/?example="+name);
  expect((await opening(url)).recipe.format).toBe(22);
  try{
    faceCuts.open=true;
    const {recipe}=await opening(url);
    expect(recipe.format).toBe(31);
    expect(build(recipe).cost).toEqual({draws,triangles});
    validateClearance(recipe.studio!);
  }finally{faceCuts.open=false;}
});

import {roomFittings} from "../src/new-kinds.js";
it.each([["cabin-cuts",4,1896],["bunker-cuts",3,7652],["cabin-floors",4,2580],["bunker-floors",3,8228]] as const)("counts room fittings in %s",async(name,draws,triangles)=>{
  try{
    roomFittings.open=faceCuts.open=true;
    const {recipe}=await opening(new URL("https://forge.test/?example="+name));
    expect(recipe.format).toBe(name.endsWith("floors")?33:32);
    expect(build(recipe).cost).toEqual({draws,triangles});
    validateClearance(recipe.studio!);
  }finally{roomFittings.open=faceCuts.open=false;}
});
