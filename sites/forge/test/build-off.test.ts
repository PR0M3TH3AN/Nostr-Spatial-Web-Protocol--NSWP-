// With Build mode's switch off the editor is the one from before it: the same rows, and the same world to the byte.
import {createHash} from "node:crypto";
import {afterEach,expect,it,vi} from "vitest";
import {recipeText} from "../src/voxel/recipe.js";
import {railGroups,topGroups} from "../src/workspace.js";
import {buildPage} from "./build-page.js";
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const digest=(s:string)=>createHash("sha256").update(s).digest("hex").slice(0,8);
it("adds no row or button and saves the same world",async()=>{
  const p=await buildPage(),{f,b,row,added,look,send,cuts}=p;
  const ids=[...new Set(added.mock.calls.flat().map(r=>r?.id).filter(id=>id))].sort();
  expect(ids.filter(id=>/^(arm-b-|fg-shape-|fg-(new|room|decal)-card-|fg-room-title-|fg-room-wall-entrance$|fg-skin-stay-)/.test(id))).toEqual([]);
  expect(railGroups).toContainEqual(["Build",["Wall","Room","Floor","Path"]]);
  expect(topGroups.flatMap(([,keys])=>[...keys])).toContain("World");
  b.pick={index:0,light:false};f.setMode("off","select");b.pick={index:0,light:false};
  for(const id of ["fg-fitting-skirting","fg-fitting-place-shelf","fg-room-floor-above","fg-room-floor-below"])expect((row(id).hidden as ()=>boolean)(),id).toBe(true);
  // A doorway in one wall, a turn, a new width, and the doorway taken out again.
  f.setMode("off","select");b.pick={index:0,light:false};
  const wall=[5.8,5.2,4];look([2,5.5,4],wall);
  await row("fg-room-wall-passage").act();
  send("pointerdown",wall);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,0]));
  const one=recipeText(f.recipe());
  await row("fg-angle").act("20");
  await row("fg-size-w").act("7");
  b.wallTarget={index:0,wall:"+X",cut:0};
  const two=recipeText(f.recipe());
  await row("fg-room-wall-remove").act();
  expect(cuts()).toEqual([0,0]);
  // Taken from the version before Build mode.
  expect([one,two,recipeText(f.recipe())].map(digest).join(" ")).toBe("942fef3c 0252f83f 56544c32");
});
