import {it,expect} from "vitest";
import {available,existing,families,library,matches,ownDesign,reserve,usedPlants} from "../src/plant-shelf.js";
import {designForm,models,trees,plants} from "../src/tree-design.js";
import {woodFile,openWood} from "../src/tree-files.js";
import type {Studio} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {mixWeights} from "../src/tree-tools.js";
import type {Sow} from "../src/sown.js";

it("opens with Silver Birch even on a planted map and finds every family",()=>{
  const old=[existing("pine"),existing("grass"),existing("treeC",{model:1,height:134})];
  const all=matches("","All",old);
  expect(all[0]).toBe(old[2]);
  expect(all.filter(p=>p.model===1)).toHaveLength(1);
  expect(matches("Birch SILVER","All",old)).toContain(old[2]);
  expect(matches("","In this world",old)).toEqual(old);
  const models=Object.keys(families).flatMap(f=>matches("",f,[])).filter(p=>p.model!==undefined);
  expect(new Set(models).size).toBe(library.length);
  expect(all).toContain(old[0]);
});
it("has the spruce and the palm with a drawing of their own in the first row, named apart from the library's, and no old oak, fern or grass",()=>{
  const all=matches("","All",[]),names=library.map(p=>p.name);
  expect(all.slice(0,4).map(p=>p.name)).toEqual(["Silver Birch","English Oak","Spruce","Palm"]);
  expect(all.slice(2,4).map(p=>p.kind)).toEqual(["pine","coconut"]);
  for(const name of ["Spruce","Palm"]){
    expect(names).not.toContain(name);
    // The library's own ones are still there to choose, beside it.
    const found=matches(name,"Trees",[]);
    expect(found[0].name).toBe(name);
    expect(found.length).toBeGreaterThan(8);
  }
  expect(all.some(p=>["oak","fern","grass","swordfern"].includes(p.kind!))).toBe(false);
  // Planted already, each is there once.
  for(const kind of ["pine","coconut"] as const)expect(matches("","All",[existing(kind)]).filter(p=>p.kind===kind)).toHaveLength(1);
});
it("protects the garden, implicit designs, forests and the pending mix during reclamation",()=>{
  const garden=Object.fromEntries(trees.slice(1).map((k,i)=>[k,{model:i+1}]));
  const forest:Sow={v:1,seed:1,plants:[["treeB",100]]};
  const pending:Sow={...forest,plants:[["treeC",100]]};
  const state={blocks:[],paint:{...original,garden},plants:[{kind:"treeA",x:0,z:1}],
    marks:[{kind:"forest",radius:4000,points:[[0,0,0]],sow:forest}]} as Studio;
  const before=JSON.stringify(state);
  const {next,taken}=available(state,pending);
  expect([...usedPlants(state)]).toEqual(["treeA","treeB"]);
  expect(reserve(library[30],next,taken)).toBe("treeD");
  expect(reserve(library[31],next,taken)).toBe("treeE");
  expect(JSON.stringify(state)).toBe(before);
  for(const key of trees)taken.add(key);
  expect(()=>reserve(library[32],next,taken)).toThrow(/In this world/);
  expect(reserve(library[1],next,taken)).toBe("treeB");
  expect(reserve(library[113],next,taken)).toBe(plants[0]);
});
it("keeps a saved forest portable and its two layers individually balanced",()=>{
  const sow:Sow={v:1,seed:34,plants:mixWeights([["treeA",1],["treeB",99],["plantA",13],["plantB",8]])};
  const g={treeA:{model:1},treeB:{model:3},plantA:{model:113},plantB:{model:114}};
  const file=JSON.stringify(woodFile(g,sow));
  const {next,sow:restored}=openWood(file,{treeA:{model:5}});
  expect(next.treeA).toEqual({model:5});
  expect(restored.plants.map(([k])=>next[k]?.model)).toEqual([1,3,113,114]);
  for(const layer of ["tree","plant"])expect(restored.plants.filter(([k])=>k.startsWith(layer)).reduce((sum,[,n])=>sum+n,0)).toBe(100);
});
it("plants a kind as wide as it is at its height, and doesn't call that a design of one's own",()=>{
  for(const name of ["Flowering Dogwood","White Oak","Christmas Fern"]){
    const model=models.findIndex(m=>m[0]===name),form=designForm(model);
    expect(form.spread??100,name).toBe(form.height);
    expect(ownDesign(form),name).toBe(false);
    // What a world saved before stays free to be taken over, too.
    expect(ownDesign({model,height:form.height}),name).toBe(false);
    expect(ownDesign({...form,spread:(form.spread??100)+7}),name).toBe(true);
  }
});
