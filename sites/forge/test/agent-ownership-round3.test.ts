import {it,expect,vi} from "vitest";
import {setup} from "./agent-plan-page.js";
import {opening} from "../src/opening.js";
import {authoring} from "../src/tools.js";
import {createControls} from "../../../packages/sdk/src/ui/model.js";
import {specimenKey} from "../src/voxel/studio.js";

const light=(x:number)=>({do:"use",asset:"light",set:{x,z:0}});
async function editor(){
  const {f,plans}=await setup();
  const controls=createControls({title:"Forge"});
  vi.stubGlobal("__askAgent",true);
  vi.stubGlobal("Path2D",class {});
  vi.stubGlobal("location",new URL(document.baseURI));
  vi.stubGlobal("window",new EventTarget());
  vi.stubGlobal("document",Object.assign(new EventTarget(),document));
  vi.stubGlobal("addEventListener",window.addEventListener.bind(window));
  authoring(Object.assign((f as any).kit,{controls}),f,[]);
  return {f,plans,controls};
}

for(const index of ["mine",0,1,2] as const)it("R3. Delete lamp "+index+" through the editor and take back the rest",async()=>{
  const {f,plans,controls}=await editor();
  const mine=index==="mine";
  if(mine)await f.change({...f.blockout.state,lights:[{x:-5000,y:7000,z:0,power:55,range:8000,color:0xffdda0}]});
  expect(await plans.run("propose",{steps:[light(0),light(2),light(4)]})).toMatchObject({ok:true});
  await plans.build();
  const positions=()=>f.blockout.state.lights.map(l=>l.x);
  const all=mine?[-5000,0,2000,4000]:[0,2000,4000];
  expect(positions()).toEqual(all);
  f.panel="lighting";
  const at=mine?0:index;
  f.blockout.pick={light:true,index:at};
  const change=vi.spyOn(f,"change");
  expect(controls.run("fg-lighting-delete")).toBe(true);
  await new Promise(done=>setTimeout(done,0));
  expect(change).toHaveBeenCalledTimes(1);
  await change.mock.results[0].value;
  expect(positions()).toEqual(all.filter((_,i)=>i!==at));
  expect(f.blockout.pick).toBeNull();
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.from).toBe("last");
  expect(reopened.recipe.studio?.lights.map(l=>l.x)??[],plans.line).toEqual([]);
});

it("R3. Remove an effect through its editor row and take back the two survivors",async()=>{
  const {f,plans,controls}=await editor();
  const steps=[0,2,4].map(x=>({do:"use",asset:"effect:Smoke",set:{x,z:0}}));
  expect(await plans.run("propose",{steps})).toMatchObject({ok:true});
  await plans.build();
  f.panel="entities";
  f.blockout.tool="effect";
  f.fx.selected=0;
  const change=vi.spyOn(f,"change");
  expect(controls.run("fg-fx-remove")).toBe(true);
  await new Promise(done=>setTimeout(done,0));
  expect(change).toHaveBeenCalledTimes(1);
  await change.mock.results[0].value;
  expect(f.blockout.state.effects?.map(e=>e.x)).toEqual([2000,4000]);
  await plans.takeBack();
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.from).toBe("last");
  expect(reopened.recipe.studio?.effects??[],plans.line).toEqual([]);
});

it("R3. An unknown compound edit could have moved my lamp and removed Pip’s",async()=>{
  const {f,plans}=await setup();
  await f.change({...f.blockout.state,lights:[{x:-5000,y:7000,z:0,power:55,range:8000,color:0xffdda0}]});
  expect(await plans.run("propose",{steps:[light(0)]})).toMatchObject({ok:true});
  await plans.build();
  const [mine,pip]=f.blockout.state.lights;
  const moved={...mine,x:0};
  expect(moved).toEqual(pip);
  await f.change({...f.blockout.state,lights:[moved]});
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([moved]);
});

it("R3. Deleting a hand-planted specimen does not claim the following ferns",async()=>{
  const {f,plans,controls}=await editor();
  await f.change({...f.blockout.state,plants:[{x:-5000,z:0,kind:"oak",form:{style:3}}]});
  const steps=[0,2].map(x=>({do:"use",asset:"plant:fern",set:{x,z:0}}));
  expect(await plans.run("propose",{steps})).toMatchObject({ok:true});
  await plans.build();
  f.blockout.tool="plant";
  f.blockout.specimen=specimenKey(f.blockout.state.plants![0]);
  const change=vi.spyOn(f,"change");
  expect(controls.run("forge-delete")).toBe(true);
  await new Promise(done=>setTimeout(done,0));
  expect(change).toHaveBeenCalledTimes(1);
  await change.mock.results[0].value;
  expect(f.blockout.state.plants?.map(p=>p.x)).toEqual([0,2000]);
  await plans.takeBack();
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.from).toBe("last");
  expect(reopened.recipe.studio?.plants??[],plans.line).toEqual([]);
});

it("R3. A replacement with equal contents in the same editor slot is the person’s",async()=>{
  const {f,plans}=await setup();
  expect(await plans.run("propose",{steps:[light(0),light(2)]})).toMatchObject({ok:true});
  await plans.build();
  const draft=f.localPlan!.copy(f.blockout.state);
  draft.lights[0]={...draft.lights[0]};
  await f.change(draft);
  await plans.takeBack();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([0]);
});

it("R3. Model copies follow their own positions after a deletion, leaving the edited copy",async()=>{
  const {f,plans}=await setup();
  const steps=[0,2,4].map(x=>({do:"use",asset:"library:seat",set:{x,z:0}}));
  expect(await plans.run("propose",{steps})).toMatchObject({ok:true});
  await plans.build();
  const draft=f.localPlan!.copy(f.blockout.state);
  const poses=draft.models![0].poses;
  expect(poses).toHaveLength(3);
  poses.shift();
  poses[0].x=3000;
  await f.change(draft);
  await plans.takeBack();
  expect(f.blockout.state.models?.[0].poses.map(p=>p.x)).toEqual([3000]);
});
