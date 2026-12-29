// Which face a finish of the Library goes on, with the Build tab in the same build.
import {vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);});
import "./library-target.test.js";
import {expect,it} from "vitest";
import {wrist} from "./library-wrist.js";

it("a finish from the Library waits for a face while a piece pulled out of a wall is chosen",async()=>{
  const {f,run,select,changes}=wrist(),b=f.blockout;
  b.state.blocks=[{type:"room",x:0,y:0,z:0,w:6000,d:6000,h:3000,thickness:200,finish:"gray",
    cuts:[{on:"-X",points:[[2000,500],[3000,500],[3000,1500],[2000,1500]],depth:200}]}];
  await run("arm-select");
  b.pick={light:false,index:0};b.wallTarget={index:0,wall:"-X",cut:-1};
  b.penFace.select(b.state.blocks[0],0,0);
  expect(b.penFace.selected).toBeDefined();
  await run("arm-library");await select("Materials");await select("Brick");
  expect([changes.mock.calls.length,b.state.blocks[0].skins,f.library!.painting]).toEqual([0,undefined,true]);
});
