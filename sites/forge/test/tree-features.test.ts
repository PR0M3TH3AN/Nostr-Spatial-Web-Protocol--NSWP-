import { fernRoot } from "../src/fern.js";
import { stateRoot as fernHash } from "../src/voxel/recipe.js";
import {readFileSync} from "node:fs";
import {it,expect} from "vitest";
import {openPlant,openWood,plantFile,woodFile} from "../src/tree-files.js";
import {models} from "../src/tree-design.js";
import {growth} from "../src/growth.js";
import {buildPlant,maxTriangles} from "../src/tree-worker.js";
import {propose} from "../src/tree-description.js";
import {checked} from "../src/library.js";
import {Landscape} from "../src/landscape.js";

const text=(file:string)=>readFileSync(new URL("../examples/fern-falls"+file+".json",import.meta.url),"utf8");
it("transfers all eight Fern Falls plants without replacing an existing design or its paint",async()=>{
  const map=checked(JSON.parse(text(""))),s=map.studio!;
  expect(map.format).toBe(25);
  expect(await fernHash(map)).toBe(fernRoot);
  const wood=openWood(text(".wood"),{});
  expect(s.paint!.garden).toEqual(wood.next);
  expect(s.marks!.find(m=>m.sow)?.sow).toEqual(wood.sow);
  const roots=new Landscape().compile(s,s.plants!,()=>true);
  expect(new Set(roots.map(p=>p.kind)).size).toEqual(8);
  expect(roots.length).toBeGreaterThan(300);
  const prev={treeA:{model:0,lean:19},plantD:{model:101}};
  const {next,sow}=openWood(text(".wood"),prev);
  expect(next).toMatchObject(prev);
  expect(sow.plants.every(([k])=>!(k in prev))).toBe(true);
  expect(openWood(text(".wood"),next)).toEqual({next,sow});
  expect(woodFile(next,{...sow,without:[[34,56]]})).toEqual({v:1,type:"wood",sow,
    designs:Object.fromEntries(sow.plants.map(([k])=>[k,next[k]]))});
  expect(()=>openWood(JSON.stringify({...JSON.parse(text(".wood")),designs:{}}),{})).toThrow();
});
it("interprets the English description locally and persists only a reproducible hybrid",()=>{
  const bytes=readFileSync(new URL("../vendor/tree-gen/editor/tree-prompt/english.bin",import.meta.url));
  const f=propose("A 12 m English Oak with Silver Birch bark and Japanese Maple leaves, seed 42",bytes);
  expect(f).toEqual({model:0,seed:42,height:120,barkFrom:1,leafFrom:models.findIndex(([s])=>s==="Japanese Maple")});
  expect(openPlant(JSON.stringify(plantFile("treeH",f)),"treeD")).toEqual(f);
  expect(()=>openPlant(JSON.stringify(plantFile("treeH",f)),"plantD")).toThrow();
  expect(()=>growth({barkFrom:101},"treeA")).toThrow();
  const native=buildPlant({key:"a",kind:"treeA",form:{model:0,seed:42,height:120}});
  const result=buildPlant({key:"b",kind:"treeA",form:f});
  const cut=result.atlas.length/2;
  for(const start of [0,cut])expect(result.atlas.subarray(start,start+cut).some((b,i)=>b!==native.atlas[start+i])).toBe(true);
  expect(result.card.data.some((b,i)=>b!==native.card.data[i])).toBe(true);
},20000);
it("keeps site, habitat, root and calendar controls in bounds through both LODs",()=>{
  const site={years:75,soil:3,terrain:2,water:15,fertility:53,wind:92,stubs:54,epiphytes:60,
    host:2,slope:13,heading:112,rootReach:122,exposure:75};
  expect(()=>growth(site,"plantA")).toThrow();
  expect(()=>growth({years:501},"treeD")).toThrow();
  for(const [kind,form] of [["treeD",{model:0,...site}],["plantD",{model:279,day:192}]] as const){
    const result=buildPlant({key:"site",kind,form,compact:true});
    expect(result.shape.index.length/3).toBeLessThanOrEqual(maxTriangles(kind==="plantD"));
    expect(result.card.data.some((v,i)=>i%4===3&&v>102)).toBe(true);
  }
},20000);

it("reserves close detail for the trunk and individual fronds and keeps the mip chain complete",()=>{
  const fir=buildPlant({key:"fir",kind:"treeA",form:{model:37}});
  const fern=buildPlant({key:"fern",kind:"plantA",form:{model:392}});
  expect(fern.shape.index.length/3).toBeGreaterThan(80);
  expect(fir.shape.index.length/3).toBeLessThanOrEqual(maxTriangles(false));
  // Some firs keep even more than twelve sides. Find the return to
  // the first seam by looking for the first vertex of the next row.
  const ix=fir.shape.index;
  const row=ix.findIndex((id,i)=>i%6===0&&id===ix[5]);
  expect(row/6).toBeGreaterThanOrEqual(12);
  expect(new Set(ix.slice(0,row)).size).toBe(2*(row/6+1));
  expect(fir.shape.uv.some((v,i)=>i%2===1&&v<0)).toBe(true);
  expect(fir.shape.uv.some((v,i)=>i%2===1&&v>fir.barkOffset+1)).toBe(true);
  expect(fir.mips.map(m=>m.height)).toEqual([256,128,64,32,16,8,4,2,1]);
  const n=fir.shape.normal;
  for(let i=0;i<100;i+=3)expect(Math.hypot(n[i],n[i+1],n[i+2])).toBeCloseTo(1);
},15000);
