import {expect,it,vi} from "vitest";
vi.hoisted(()=>{
  vi.stubGlobal("__forgeLibrary",true);
  vi.stubGlobal("__roomFittings",false);
  vi.stubGlobal("__treeGenWrite",false);
});
import {putModel} from "../src/studio-assets.js";
import {blank} from "../src/studio-tree.js";
import {normalize,newRecipe} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {made} from "./workshop-page.js";
import {AgentWorkshop} from "../src/workshop.js";
import {removeLastCopy} from "../src/fx-tools.js";

it.each([false,true])("Remove last copy keeps the oldest after restoring another copy (resume=%s)",async resume=>{
  const model=blank(),pose=(x:number)=>({x:x*1000,y:0,z:0,yaw:0,scale:100});
  const models=putModel(putModel(undefined,model,pose(1)),model,pose(3));
  const t=made(normalize({...newRecipe(7),studio:{...studio(),models}}));
  const cuts=async(job:string,x:number)=>{
    const {pieces}=await t.run("look",{x:0,z:0,kinds:["thing"]});
    const piece=(pieces as {x:number,piece:string}[]).find(p=>p.x===x)!.piece;
    expect(await t.build(job,[{do:"remove",piece}])).toMatchObject({ok:true});
  };
  const at=()=>t.state().models![0].poses.map(p=>p.x/1000);
  await cuts("first",1);
  t.adam(s=>{s.models=putModel(s.models,model,pose(5));});
  expect(at()).toEqual([3,5]);
  await cuts("latest",5);
  expect(await t.back("first")).toMatchObject({ok:true,putBack:1,stays:[]});
  await cuts("middle",3);
  expect(at()).toEqual([1]);
  const w=resume?new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory()))):t.w;
  expect(await w.run(t.claude,"take_back",{id:"restore",job:"latest"})).toMatchObject({ok:true,putBack:1,stays:[]});
  const left=removeLastCopy(t.state(),t.state().models![0]).models![0].poses.map(p=>p.x/1000);
  console.log({restored:at(),left});
  expect.soft(at()).toEqual([1,5]);
  expect(left).toEqual([1]);
});
