import {it,expect} from "vitest";
import {Group,Scene,Vector3} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {studio,layout,type Mark} from "../src/voxel/studio.js";
import {checked} from "../src/library.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {newRecipe,recipeText} from "../src/voxel/recipe.js";
import {Landscape,DRY} from "../src/landscape.js";
import {bedChunks} from "../src/voxel/field.js";
import {basin,bedAt,resolveMouths} from "../src/voxel/basins.js";

function lake(half:number):Mark {
  return {kind:"pond",natural:true,enclosed:true,radius:1000,depth:900,
    points:[[-half,-half,4000],[half,-half,4000],[half,half,4000],[-half,half,4000],[-half,-half,4000]]};
}

it.each([64,320,640] as const)("fills and carves even interior pages of a %i m world without sea",width=>{
  const span=width===64?12000:45000;
  const world=checked({...newRecipe(3,width),studio:{...studio(),marks:[lake(span)]}});
  const plan=new Landscape(width*4);
  plan.compile(world.studio!,[],()=>true);
  expect(world.format).toBe(3);
  const bed=basin(world)!;
  for(const x of [-250,0,250,span-5000]){
    expect(plan.level(x,0)).toBe(4000);
    expect(bedAt(bed.cut,x,0)).toBe(3100);
  }
  expect(bedAt(bed.fill!,span+1000,0,true)).toBeGreaterThan(4000);
  expect(plan.level(span+3000,0)).toBe(DRY);
  expect(bedChunks(world).some(c=>c.cx===0&&c.cz===0)).toBe(true);
  expect(checked(JSON.parse(recipeText(world)))).toEqual(world);
});

it("rounds and closes a freehand trace, with one level, undo and redo",()=>{
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  const before=checked({...newRecipe(3),studio:studio()});
  b.apply(before.studio!);
  b.tool="land"; b.layer="pond"; b.enclosePond=true;
  b.begin(new Vector3(-6,4,-6));
  for(const [x,z] of [[6,-6],[6,6],[-6,6]])b.move(new Vector3(x,3,z));
  const s=b.finishDrag(0);
  const m=s.marks![0];
  expect(m.enclosed).toBe(true);
  expect(m.points).toHaveLength(9);
  expect(m.points[0]).toEqual(m.points.at(-1));
  // The lowest ground the pointer met, not the first: the water must not stand above a bank.
  expect(m.points.every(q=>q[2]===2935)).toBe(true);
  const forward=difference(before.studio!,s);
  const next=applyEdit(before,forward);
  const restored=applyEdit(next,difference(s,before.studio!));
  expect(restored).toEqual(before);
  expect(applyEdit(restored,forward)).toEqual(next);
});

it("keeps a concave bay dry and joins a river within the lake",()=>{
  const m=lake(10000);
  m.points.splice(2,0,[10000,0,4000],[0,0,4000],[0,10000,4000]);
  m.points.splice(5,1);
  const plan=new Landscape();
  plan.compile({...studio(),marks:[m]},[],()=>true);
  expect(plan.level(5000,5000)).toBe(DRY);
  expect(plan.level(-5000,5000)).toBe(4000);
  const river:Mark={kind:"river",radius:500,points:[[-15000,5000,5000],[-5000,5000,4200]]};
  expect(resolveMouths([m,river])[1].points[1][2]).toBe(4000);
  expect(river.points[1][2]).toBe(4200);
});

it("rejects an open or out-of-map lake and keeps ordinary strokes unchanged",()=>{
  const m=lake(8000);
  expect(()=>layout({...studio(),marks:[{...m,points:m.points.slice(1)}]})).toThrow(/closed/);
  expect(()=>layout({...studio(),marks:[lake(31800)]})).toThrow(/bank/);
  const plan=new Landscape();
  plan.compile({...studio(),marks:[{...m,enclosed:undefined}]},[],()=>true);
  expect(plan.level(0,0)).toBe(DRY);
});
