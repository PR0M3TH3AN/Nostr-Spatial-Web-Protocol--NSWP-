// Characters and models from the Library in one level: one thing is chosen at a time, and Delete takes that one.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
vi.hoisted(()=>{for(const flag of ["__forgeCast","__buildMode","__forgeLibrary"])vi.stubGlobal(flag,true);});
import {buildPage,rooms} from "./build-page.js";
import {ChrLevel} from "../src/character-level.js";
import type {ChrAnchor} from "../src/character-level-data.js";
import {chosen} from "../src/delete-chosen.js";
import {ModelInHand} from "../src/model-in-hand.js";
import {removeCopy} from "../src/remove-copy.js";
import {assetId} from "../src/studio-assets.js";
import {lantern} from "../src/studio-model.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {layout,type Studio} from "../src/voxel/studio.js";
import {railGroups} from "../src/workspace.js";
vi.mock("../src/character-level-render.js",()=>({ChrLevelRender:class{
  browse(){} leaveShelf(){} clear(){} request(){} update(){} thumbnail(){} blocked(){} stats(){} ready(){return true;}
  at(){return new T.Vector3(-3,0,0);}
}}));
afterEach(()=>{vi.restoreAllMocks();});

const model=lantern(),hash=assetId(model),pose=(x:number)=>({x,y:0,z:-3000,scale:100,yaw:0});
const one=(id:number,who:ChrAnchor["who"],x:number):ChrAnchor=>({id,who,mode:"stay",x,y:0,z:0,size:100,ring:3000,turn:0});
async function level(){
  const p=await buildPage(normalize({...newRecipe(7),terrain:{baseMm:0,heightMm:0},
    studio:{...rooms(),models:[{hash,model,poses:[pose(0),pose(2000),pose(4000)]}],cast:[one(1,"dog",-3000),one(2,"mara",-6000)]}})),{f,b}=p;
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const c=f.cast=new ChrLevel(f.kit,f),rows:any[]=[];
  c.actions(r=>rows.push(r));
  const theirs=async(edit:(s:Studio)=>Studio)=>
    expect(await f.accept(normalize({...f.recipe(),studio:layout(edit(structuredClone(b.state)))}),()=>true,false)).toBe(true);
  const dog=async()=>{c.open();await vi.waitFor(()=>expect((c as any).view).toBeTruthy());rows.find(r=>r.id==="fg-cast-pick-0").act();};
  return {...p,c,theirs,dog,pick:()=>{f.setMode("off","select");b.copy={hash,copy:1};b.highlight();}};
}

it("the rail has both, and the format is that of characters",async()=>{
  expect(railGroups[0][1]).toEqual(["Select","Clear","Characters","Library"]);
  expect((await level()).f.recipe().format).toBe(50);
});
it("choosing one lets the other go, and Delete takes the one that is chosen",async()=>{
  const p=await level(),{f,b,c}=p;
  p.pick();
  expect(chosen(f)).toEqual({name:"model"});
  await p.dog();
  expect([b.copy,chosen(f)]).toEqual([undefined,{name:"dog",row:"fg-cast-remove"}]);
  p.pick();
  expect([c.active,c.stats().selected,chosen(f)]).toEqual([false,0,{name:"model"}]);
  await p.row("forge-delete").act();await p.settled();
  expect(b.state.models![0].poses.map(q=>q.x)).toEqual([0,4000]);
  expect(b.state.cast).toHaveLength(2);
});
it("a model in hand lets the character go, and nothing is there to delete",async()=>{
  const p=await level(),{f,c}=p;
  await p.dog();
  expect(new ModelInHand(f).take(model,100,true)).toBe(true);
  expect([c.active,chosen(f)]).toEqual([false,undefined]);
});
it("after others' edits each stays the chosen one, or nothing is",async()=>{
  const p=await level(),{f,b,c}=p;
  p.pick();
  await p.theirs(s=>({...s,...removeCopy(s,hash,0),cast:[s.cast![1]]}));
  expect(b.selectedCopy?.x).toBe(2000);
  await p.theirs(s=>({...s,...removeCopy(s,hash,0)}));
  expect([b.copy,chosen(f)]).toEqual([undefined,undefined]);
  await p.dog();
  expect(chosen(f)?.name).toBe("character");
  await p.theirs(s=>({...s,cast:[one(2,"dog",-3000)]}));
  expect([c.stats().selected,chosen(f)]).toEqual([0,undefined]);
});
