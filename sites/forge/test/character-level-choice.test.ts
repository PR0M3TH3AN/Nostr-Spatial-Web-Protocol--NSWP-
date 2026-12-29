// A chosen character stays the chosen one, or none is: after somebody else's edit, and on the way from World to Build.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
import {buildPage,rooms} from "./build-page.js";
import {ChrLevel} from "../src/character-level.js";
import type {ChrAnchor} from "../src/character-level-data.js";
import {chooseMode} from "../src/build-mode.js";
import {AgentWorkshop} from "../src/workshop.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {layout,type Studio} from "../src/voxel/studio.js";

vi.hoisted(()=>{vi.stubGlobal("__forgeCast",true);vi.stubGlobal("__buildMode",true);});
vi.mock("../src/character-level-render.js",()=>({ChrLevelRender:class{
  browse(){} leaveShelf(){} clear(){} request(){} update(){} thumbnail(){} blocked(){} stats(){} ready(){return true;}
  at(){return new T.Vector3(-3,0,0);}
}}));
afterEach(()=>{vi.restoreAllMocks();});

const one=(id:number,who:ChrAnchor["who"],x:number):ChrAnchor=>({id,who,mode:"stay",x,y:0,z:0,size:100,ring:3000,turn:0});
const pair=()=>[one(1,"dog",-3000),one(2,"mara",-6000)];
async function level(cast=pair()){
  const p=await buildPage(normalize({...newRecipe(7),terrain:{baseMm:0,heightMm:0},studio:{...rooms(),cast}})),{f,b}=p;
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const c=f.cast=new ChrLevel(f.kit,f),added:any[]=[];
  c.actions(r=>added.push(r));
  const row=(id:string)=>added.find(r=>r.id===id);
  const theirs=async(edit:(s:Studio)=>void,own=false)=>{
    const s=structuredClone(b.state);edit(s);
    expect(await f.accept(normalize({...f.recipe(),studio:layout(s)}),()=>true,own)).toBe(true);
  };
  c.open();
  await vi.waitFor(()=>expect((c as any).view).toBeTruthy());
  row("fg-cast-pick-0").act();
  expect(c.stats().selected).toBe(1);
  return {...p,c,cast:row,theirs,who:()=>f.recipe().studio!.cast?.map(a=>a.who)};
}

it("nobody is chosen once somebody else took the chosen character, also where another one has its number now",async()=>{
  const p=await level();
  await p.theirs(s=>{s.cast=[one(1,"mara",-6000)];});
  expect(p.c.stats().selected).toBe(0);
  expect(p.c.chosen).toBeUndefined();
  expect(p.who()).toEqual(["mara"]);
});
it("nobody is chosen once somebody else changed the chosen character",async()=>{
  const p=await level();
  await p.theirs(s=>{s.cast![0].x=-4000;});
  expect(p.c.stats().selected).toBe(0);
});
it("a character nobody touched stays chosen while others change the rest, and Delete takes that one",async()=>{
  const p=await level();
  await p.theirs(s=>{s.cast!.reverse();s.blocks.shift();});
  expect(p.c.stats().selected).toBe(1);
  expect(p.c.chosen).toEqual({name:"dog"});
  await p.cast("fg-cast-remove").act();await p.settled();
  expect(p.who()).toEqual(["mara"]);
});
it("a change of one's own keeps the choice",async()=>{
  const p=await level();
  await p.theirs(s=>{s.cast![0].size=150;},true);
  expect(p.c.stats().selected).toBe(1);
  // From its own rows: never without a choice on the way.
  const seen:number[]=[],hold=p.c.holdChoice.bind(p.c);
  vi.spyOn(p.c,"holdChoice").mockImplementation(own=>{const find=hold(own);return ()=>{find();seen.push(p.c.stats().selected);};});
  await p.cast("fg-cast-mode-roam").act();await p.settled();
  expect(p.f.recipe().studio!.cast![0].mode).toBe("roam");
  expect(seen.length).toBeGreaterThan(0);
  expect([...new Set(seen)]).toEqual([1]);
  expect(p.c.stats().selected).toBe(1);
});
it("one's own Undo and Redo keep the chosen character, and leave none once they take it away",async()=>{
  const p=await level(),{f,b,c}=p,undo=async()=>{await f.undo();await p.settled();},redo=async()=>{await f.redo();await p.settled();};
  const change=async(edit:(s:Studio)=>void)=>{const s=structuredClone(b.state);edit(s);await f.change(layout(s));await p.settled();};
  await change(s=>{s.cast!.shift();});
  p.cast("fg-cast-pick-0").act();
  expect(c.chosen).toEqual({name:"character"});
  await undo();
  expect(p.who()).toEqual(["dog","mara"]);
  expect(c.chosen).toEqual({name:"character"});
  p.cast("fg-cast-pick-0").act();
  expect(c.chosen).toEqual({name:"dog"});
  await redo();
  expect([p.who(),c.stats().selected]).toEqual([["mara"],0]);
  await undo();
  expect(c.stats().selected).toBe(0);
});
it("an agent's change of the chosen character leaves none chosen, one of another character keeps it",async()=>{
  const p=await level(),shop=new AgentWorkshop(p.f.workshopPage()),tag=shop.author({name:"Builder",kind:"agent"});
  const run=async(id:string,step:object)=>expect(await shop.run(tag,"cast",{id,steps:[step]})).toMatchObject({ok:true});
  await run("other",{do:"change",character:2,turn:90});
  expect(p.c.stats().selected).toBe(1);
  await run("chosen",{do:"change",character:1,turn:90});
  expect(p.c.stats().selected).toBe(0);
});
it("a character chosen in World is let go in Build: Delete and a press there leave it alone",async()=>{
  const p=await level(),{f,b,c}=p;
  chooseMode(f,"Build");
  expect([b.building,c.active,c.stats().selected]).toEqual([true,false,0]);
  expect(p.cast("fg-cast-open").hidden()).toBe(true);
  b.pick=null;
  expect(p.row("forge-delete").hidden?.()).toBe(true);
  await p.row("forge-delete").act();
  expect(p.who()).toEqual(["dog","mara"]);
  // With Select in hand, on the dog itself.
  f.setMode("off","select");
  (c as any).hit=1;
  expect(c.taken(new T.Vector3(-3,0,0))).toBe(false);
  expect(c.active).toBe(false);
  // World takes it as before.
  chooseMode(f,"World");
  (c as any).hit=1;
  expect(c.taken(new T.Vector3(-3,0,0))).toBe(true);
  expect(c.stats().selected).toBe(1);
});
