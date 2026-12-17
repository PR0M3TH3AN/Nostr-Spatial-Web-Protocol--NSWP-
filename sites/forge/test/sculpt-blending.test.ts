import { expect, it } from "vitest";
import { BrushCache, chunkField, contact, fieldAt, fieldReader } from "../src/voxel/field.js";
import { normalize, recipeText, type Stroke } from "../src/voxel/recipe.js";

const brush: Stroke = {
  id: 1, op: "add", radiusMm: 2000,
  profile: { curve: "round", core: 15, height: 900, noise: 0, scale: 1500 },
  pointsMm: [[0, 6000, 0]],
};
const flat = (...edits: Stroke[]) => normalize({ seed: 13, terrain: { heightMm: 0 }, edits });

it.each(["add", "dig"] as const)("keeps a strong %s gesture grazing a slope attached to one continuous surface", (op) => {
  const sign = op === "add" ? 1 : -1;
  for (const height of [0, 1000, 1500, 1900, 1950, 2000]) {
    const pass: Stroke = { ...brush, op, pointsMm: [[0, 4000+height*sign, 0]] };
    const sample = fieldReader(flat(pass));
    let edges = 0;
    for (let y = 2500; y <= 5500; y += 25)
      if (sample(0,y-25,0) <= 0 && sample(0,y,0) > 0) edges++;
    expect(edges).toBe(1);
    if (height <= 1000) expect(sample.top(0,0)).toBe(4000+900*sign);
    if (height >= 1900) expect(Math.abs(sample.top(0,0)-4000)).toBeLessThan(35);
  }
});

it("keeps successive Level passes connected over a steep bank", () => {
  const level: Stroke = {
    ...brush, profile: { ...brush.profile!, curve: "level" }, pointsMm: [[0,2200,0]],
  };
  const read = fieldReader(flat(level,{...level,id:2}));
  let edges = 0;
  for (let y = 1500; y <= 4500; y += 25)
    if (read(0,y-25,0) <= 0 && read(0,y,0) > 0) edges++;
  expect(edges).toBe(1);
  expect(read.top(0,0)).toBeLessThan(3900);
});

const bend: Stroke = {
  ...brush, op: "smooth", strength: 3,
  pointsMm: [[-500,3600,-4000],[-500,3600,4000],[500,4400,4000],[500,4400,-4000]],
};

it("blends competing smooth passes without erasing either centre or favouring a denser side", () => {
  const dense: Stroke = { ...bend, pointsMm: [
    [-500,3600,-4000],[-500,3600,-3000],[-500,3600,-750],[-500,3600,0],[-500,3600,500],
    ...bend.pointsMm.slice(1),
  ] };
  const reverse: Stroke = { ...bend, pointsMm: [...bend.pointsMm].reverse() };
  const read = fieldReader(flat(bend));
  expect([read.top(-500,0),read.top(0,0),read.top(500,0)]).toEqual([3600,4000,4400]);
  expect(read.top(1,0)-read.top(-1,0)).toBeLessThan(5);
  for (let x = -500; x <= 500; x+=25) {
    const target = contact(bend,x,0)!.target;
    expect(contact(dense,x,0)!.target).toBeCloseTo(target,6);
    expect(contact(reverse,x,0)!.target).toBeCloseTo(target,6);
  }
  const r = normalize(JSON.parse(recipeText(flat(dense))));
  const cache = new BrushCache().prepare(r);
  for (const cx of [-1,0]) {
    const c = {cx,cy:0,cz:0};
    const f = cache(c);
    expect(Buffer.from(f.values.buffer).equals(Buffer.from(chunkField(r,c).values.buffer))).toBe(true);
    for (const x of [-250,0,250]) {
      const q = x/250-f.origin[0]+f.size*(16-f.origin[1]-f.size*f.origin[2]);
      expect(f.values[q]).toBe(fieldAt(r,x,4000,0));
      expect(f.values[q]).toBe(read(x,4000,0));
    }
  }
});

it("retains separate floors, the level anchor and the exact volume brush", () => {
  const upper: Stroke = {
    ...bend, pointsMm: [[-500,4000,-4000],[-500,4000,4000],[500,9000,4000],[500,9000,-4000]],
  };
  expect(contact(upper,-1,0)!.target).toBe(4000);
  expect(contact(upper,1,0)!.target).toBe(9000);
  const level = { ...brush, profile: {...brush.profile!, curve:"level" as const}, pointsMm:bend.pointsMm };
  expect(fieldReader(flat(level)).top(400,0)).toBeLessThan(3650);
  expect(fieldReader(flat({...brush,profile:undefined})).top(0,0)).toBe(8000);
});
