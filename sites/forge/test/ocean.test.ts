import { difference, applyEdit } from "../src/collaboration.js";
import { expect, it } from "vitest";
import { Group, Mesh } from "three";
import { Landscape } from "../src/landscape.js";
import { Wind } from "../src/wind.js";
import { Water, waterGeometry } from "../src/water.js";
import { oceanRing } from "../src/water-geometry.js";
import { studio, layout } from "../src/voxel/studio.js";
import { normalize, recipeText } from "../src/voxel/recipe.js";

it("stores a horizon only on explicit opt-in with a sea level", () => {
  const s = {...studio(),sea:0};
  const world=normalize({seed:1,studio:s});
  const enabled=normalize({...world,studio:{...s,ocean:true}});
  expect(enabled.format).toBe(2);
  expect(applyEdit(world,difference(world.studio!,enabled.studio!))).toEqual(enabled);
  expect(applyEdit(enabled,difference(enabled.studio!,world.studio!))).toEqual(world);
  expect(normalize(JSON.parse(recipeText(enabled))).studio?.ocean).toBe(true);
  expect(recipeText({...enabled,studio:s})).toBe(recipeText(world));
  expect(()=>layout({...studio(),ocean:true})).toThrow(/water level/);
  expect(()=>layout({...s,ocean:1})).toThrow();
});

it.each([32,160,320])("keeps the playable square clear at half width %i", half=>{
  const ring=oceanRing(half);
  const p=ring.getAttribute("position"), index=ring.index!;
  expect(index.count).toBe(24);
  for(let i=0;i<index.count;i+=3){
    const face=[0,1,2].map(j=>index.getX(i+j));
    expect([1,-1].some(sign=>face.every(j=>sign*p.getX(j)>=half)||face.every(j=>sign*p.getZ(j)>=half))).toBe(true);
  }
});

it("reuses water shading and leaves finite pages untouched when toggling",()=>{
  const group=new Group(),water=new Water(group,new Wind()),plan=new Landscape();
  const s={...studio(),sea:2100};
  plan.compile(s,[],()=>true);
  const ring=group.getObjectByName("forge-ocean") as Mesh;
  const pages=plan.pages;
  water.rebuild(plan,"Lagoon");
  expect(ring.visible).toBe(false);
  water.rebuild(plan,"Lagoon",waterGeometry(plan),2100);
  expect(ring.visible).toBe(true);
  expect(ring.material).toBe((group.getObjectByName("forge-water") as Mesh).material);
  expect(ring.position.y).toBe(2.1);
  expect(plan.pages).toEqual(pages);
  water.rebuild(undefined,"Lagoon");
  expect(ring.visible).toBe(false);
});
