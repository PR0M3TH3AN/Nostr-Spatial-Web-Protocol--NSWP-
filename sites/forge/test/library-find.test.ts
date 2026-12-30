import { afterEach, expect, it, vi } from "vitest";
import { Browse, catalog, front, plantGroups, search, sections, type Card } from "../src/library-list.js";
import { noRoom, pieces } from "../src/library-models.js";
import { assetId, checkPlacement, readAssets, type Asset } from "../src/studio-assets.js";
import { studio } from "../src/voxel/studio.js";
vi.hoisted(()=>{ vi.stubGlobal("__forgeLibrary",true); vi.stubGlobal("__roomFittings",false); });
afterEach(()=>vi.restoreAllMocks());

const cards=catalog(studio(),true);
const titles=(list:Card[])=>list.map(c=>c.title);

it("puts what a word means first, and leaves out what only holds its letters",()=>{
  const first=(q:string)=>search(cards,"All",q)[0]?.title;
  expect(Object.fromEntries(["oak","oaks","brick","lamp","table","chair","rain","fire","stone","night","manuka","spotlight"].map(q=>[q,first(q)]))).toEqual({
    oak:"English Oak", oaks:"English Oak", brick:"Brick", lamp:"Light without a lamp", table:"Trestle table", chair:"Oak seat", rain:"Rain",
    fire:"Fire", stone:"Stone", night:"Night", manuka:"Mānuka", spotlight:"Spotlight" });
  expect(titles(search(cards,"All","lamp"))).toEqual(expect.arrayContaining(["Spotlight","Lantern"]));
  expect(titles(search(cards,"All","rain"))).not.toContain("Grain Sorghum");
  expect(titles(search(cards,"All","table"))).toEqual(["Trestle table"]);
  // Every word counts, in any section.
  expect(titles(search(cards,"Lights","red oak"))[0]).toBe("Northern Red Oak");
  expect(search(cards,"All","?!")).toEqual([]);
});

it("opens with some of every section, and has no page of two thousand",()=>{
  const best=front(cards);
  expect(new Set(best.slice(0,6).map(c=>c.section))).toEqual(new Set(sections));
  expect(best).toHaveLength(6*4-2); // There are two lights.
  const b=new Browse();
  expect(b.page(cards,20)).toMatchObject({total:best.length,items:best});
  expect(b.page(cards,8).items).toEqual(best.slice(0,8));
  expect(titles(best.filter(c=>c.section==="Effects"))).toEqual(["Fire","Smoke","Paint fire","Sparks"]);
});

it("leads to a tree by its kind, twenty well-known ones first",()=>{
  const b=new Browse();
  b.select("Plants","","Trees");
  const page=b.page(cards,20);
  expect(titles(page.items)).toEqual(expect.arrayContaining(["English Oak","Silver Birch","Scots Pine","Red Maple","Coconut Palm"]));
  expect(page.items.every(c=>c.plant!.family==="tree")).toBe(true);
  for(const group of plantGroups.slice(1)){ b.select("Plants","",group); expect(b.page(cards,20).total,group).toBeGreaterThan(20); }
  expect(new Browse(JSON.stringify(b)).group).toBe(plantGroups.at(-1));
  b.select("Plants");
  expect(b.group).toBe("All");
});

it("shows the same page again after one of its plants was planted",()=>{
  const b=new Browse();
  b.select("Plants","","Trees");b.offset=40;
  const before=titles(b.page(cards,20).items), chosen=b.page(cards,20).items[3]!;
  const state=studio();
  state.paint={...state.paint!,garden:{treeA:{model:chosen.plant!.model!,height:900}}} as typeof state.paint;
  state.plants=[{kind:"treeA",x:0,z:0,scale:100,yaw:0}] as unknown as typeof state.plants;
  const after=catalog(state,true);
  expect(after.find(c=>c.id===chosen.id)!.plant!.kind).toBe("treeA");
  expect(titles(b.page(after,20).items)).toEqual(before);
});

it("has models that every Forge can read, and says when a level is full",async()=>{
  expect(titles(search(cards,"Models",""))).toEqual(["Trestle table","Oak seat","Stone fireplace","Lantern","Oak counter","River rock"]);
  for(const p of pieces())expect(()=>void checkPlacement(p.load() as never),p.id).not.toThrow();
  const model=await pieces()[0]!.load();
  const level=(n:number,each=1)=>Array.from({length:n},(_,i)=>({hash:String(i),model,poses:Array(each).fill({x:0,z:0})})) as unknown as Asset[];
  expect(noRoom(undefined,model)).toBeUndefined();
  expect(noRoom(level(7),model)).toBeUndefined();
  expect(noRoom(level(8),model)).toMatch(/eight different/);
  expect(noRoom(level(1,64),model)).toMatch(/64 models/);
});

it("still opens a level with more models than one may add, and says the same as ever past what it can read",()=>{
  const many=(n:number)=>Array.from({length:n},(_,i)=>{
    const model={version:1,next:2,parts:[{id:1,name:"Block",shape:"Box",finish:"Brass",x:0,y:50,z:0,width:100+10*i,height:100,depth:100,yaw:0}]} as unknown as Asset["model"];
    return {hash:assetId(model),model,poses:[{x:1000*i,y:0,z:0,yaw:0,scale:100}]} as Asset;
  });
  expect(readAssets(many(32),32000)).toHaveLength(32);
  expect(()=>readAssets(many(33),32000)).toThrow("Use up to eight Studio versions per world.");
});
