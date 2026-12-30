// Round two reproductions through the wrist dispatcher and visiting workshop.
import {it,expect,vi} from "vitest";
import {setup} from "./agent-plan-page.js";
import {planCommand} from "../src/workshop.js";
import {connectPlans} from "../src/agent-plan-controls.js";
import {LocalPlans} from "../src/agent-ask.js";
import {opening} from "../src/opening.js";
import {createControls} from "../../../packages/sdk/src/ui/model.js";
import {createMenuDrawing,boxAt} from "../../../packages/sdk/src/menu-drawing.js";
import {pressMenu} from "../../../packages/sdk/src/menu-press.js";

import {Installed,additions} from "../src/agent-installed.js";
import {studio} from "../src/voxel/studio.js";
import {Builder} from "../src/builder.js";
import {Sprite} from "three";

const light=(x:number)=>({do:"use",asset:"light",set:{x,z:0}});
async function wrist(){
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const controls=createControls({title:"Forge"});
  controls.addSection({id:"forge",label:"Forge",icon:"home"});
  connectPlans(f,controls,()=>{});
  vi.stubGlobal("Path2D",class {});
  const drawing=createMenuDrawing(controls);
  drawing.openOn("forge");
  const opts={measure:()=>10,section:()=>"forge",setSection(){}};
  const offer=async(x:number)=>expect(await planCommand(f,"propose",{steps:[light(x)]})).toMatchObject({ok:true});
  const build=vi.spyOn(LocalPlans.prototype,"build");
  async function press(id:string){
    expect(drawing.held).toBe(false);
    const n=build.mock.calls.length;
    const box=boxAt(drawing.sheetLayout!,"act:"+id,drawing.rowsScroll)!;
    const hit=drawing.sheetAt(box.x+box.w/2,box.y+box.h/2);
    expect(hit).toBe("act:"+id);
    pressMenu(controls,drawing,hit!,opts);
    drawing.paint(); // console-sheet.ts:599, before controls.run's microtask
    await new Promise(done=>setTimeout(done,0));
    if(build.mock.calls.length>n) await build.mock.results.at(-1)!.value;
  }
  function shown(label:string){
    drawing.paint();
    const item=controls.view().sections.flatMap(s=>s.items).find(i=>i.label===label);
    expect(item).toBeDefined();
    return item!.id;
  }
  return {f,offer,press,shown,drawing,controls,opts};
}
it("R2-A. Same case as U via pressMenu. A stale wrist hit cannot install the unseen proposal",async()=>{
  const {f,offer,press,shown}=await wrist();
  await offer(0);
  const id=shown("Build it");
  await press(shown("No"));
  await offer(2);
  // Reuse the actual target id without showing another frame.
  await press(id);
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([]);
});
it("R2-B. Same case as W via pressMenu. No second approval before the changed ground is displayed",async()=>{
  const {f,offer,press,shown}=await wrist();
  await offer(0);
  const id=shown("Build it");
  await f.change({...f.blockout.state,fill:211});
  f.blockout.terrain=()=>4100;
  await press(id);
  expect(f.blockout.state.lights).toHaveLength(0);
  await press(id);
  expect(f.blockout.state.lights.map(l=>l.y)).toEqual([]);
});
it("R2-C. Control. Shown wrist button works via pressMenu",async()=>{
  const {f,offer,press,shown}=await wrist();
  await offer(2);
  await press(shown("Build it"));
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([2000]);
});
it("R2-D. Take it back after an unrelated fill edit removes both identical agent lamps",async()=>{
  const {f,plans}=await setup();
  expect(await plans.run("propose",{steps:[light(0),light(0)]})).toMatchObject({ok:true});
  await plans.build();
  expect(f.blockout.state.lights).toHaveLength(2);
  await f.change({...f.blockout.state,fill:211});
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.recipe.studio?.fill).toBe(211);
  expect(reopened.recipe.studio?.lights).toHaveLength(0);
});
it("R2-E. Control. Both separated agent lamps go after the same fill edit",async()=>{
  const {f,plans}=await setup();
  expect(await plans.run("propose",{steps:[light(0),light(2)]})).toMatchObject({ok:true});
  await plans.build();
  expect(f.blockout.state.lights).toHaveLength(2);
  await f.change({...f.blockout.state,fill:211});
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  expect(f.blockout.state.lights).toHaveLength(0);
  expect(f.blockout.state.fill).toBe(211);
});

const hand={x:2000,y:7000,z:0,power:55,range:8000,color:0xffdda0};

async function replaceTogether(x:number,moveBoth=false){
  const {f,plans}=await setup();
  await f.change({...f.blockout.state,lights:[hand]});
  expect(await plans.run("propose",{steps:[light(0)]})).toMatchObject({ok:true});
  await plans.build();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([2000,0]);
  const other=new Builder(f,{sign:()=>new Sprite()} as never,"Visitor");
  // Skip only the builder's walking animation.
  vi.spyOn(other.figure,"built").mockReturnValue(true);
  try{
    const found=await other.run("look",{x:0,z:0,within:5,kinds:["light"]});
    const list=found.pieces as {x:number;piece:string}[];
    const mine=list.find(l=>l.x===2)!.piece, pip=list.find(l=>l.x===0)!.piece;
    expect(mine).not.toBe(pip);
    const change=await other.run("build",{job:"relocate",id:"first",steps:[
      moveBoth?{do:"change",piece:pip,set:{x:4}}:{do:"remove",piece:pip},
      {do:"change",piece:mine,set:{x}}
    ]});
    expect(change,JSON.stringify(change)).toMatchObject({ok:true});
    const now=await other.run("look",{x:0,z:0,within:5,kinds:["light"]});
    expect(now.pieces).toContainEqual(expect.objectContaining({piece:mine,x}));
    if(moveBoth) expect(now.pieces).toContainEqual(expect.objectContaining({piece:pip,x:4}));
    else expect(now.pieces).toHaveLength(1);
  }finally{other.gone();}
  const keep=[{...hand,x:x*1000},...(moveBoth?[{...hand,x:4000}]:[])];
  expect(f.blockout.state.lights).toEqual(keep);
  await plans.takeBack();
  const saved=await opening(new URL("https://forge.test/?resume=1"));
  expect(saved.from).toBe("last");
  expect(saved.recipe.studio?.lights).toEqual(keep);
}
it("R2-F. A builder deletes Pip's lamp and moves my lamp to its spot in one command",()=>replaceTogether(0));
it("R2-G. Control. The same move ends ten centimeters away",()=>replaceTogether(.1));

it("R2-H. Move both lamps in a single build, so the number of lamps never changes",()=>replaceTogether(0,true));
it("R2-I. Control. Move both lamps but leave ten centimeters between the hand lamp and Pip's old spot",()=>replaceTogether(.1,true));

it("R2-J. A requested replacement after Change something still needs its own displayed approval",async()=>{
  const {f,offer,press,shown}=await wrist();
  await offer(0);
  const id=shown("Build it");
  await press(shown("Change something"));
  await offer(2);
  await press(id);
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([]);
});

it("R2-K. A skipped claim is reported and a hand edit stays",async()=>{
  const {f,plans}=await setup();
  await plans.run("propose",{steps:[light(0),light(2)]});
  await plans.build();
  const [a,b]=f.blockout.state.lights;
  await f.change({...f.blockout.state,lights:[a,{...b,x:3000}]});
  await plans.takeBack();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([3000]);
  expect(plans.line).toMatch(/skipped 1 piece/i);
});

it("R2-L. A single hand edit with two changed lamps cannot transfer removal rights",async()=>{
  const {f,plans}=await setup();
  await f.change({...f.blockout.state,lights:[hand]});
  await plans.run("propose",{steps:[light(0)]});
  await plans.build();
  const [mine,pip]=f.blockout.state.lights;
  const keep=[{...mine,x:0},{...pip,x:4000}];
  await f.change({...f.blockout.state,lights:keep});
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual(keep);
});

it("R2-M. Old approval ids cannot cycle back after several offers, and the latest drawing works",async()=>{
  const {f,offer,press,shown}=await wrist();
  const ids=new Set<string>();
  for(const x of [0,1,2,3,4]){
    await offer(x);
    const id=shown("Build it");
    expect(ids.has(id)).toBe(false);
    ids.add(id);
    if(x===4)await press(id);
    else await press(shown("No"));
  }
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([4000]);
});

it("R2-N. Every tracked kind retires touched objects even at the same slot and value",async()=>{
  const {f,plans}=await setup();
  const steps=[light(0),...["library:seat","plant:fern","effect:Smoke"].map((asset,i)=>({do:"use",asset,set:{x:2*i+2,z:0}}))];
  const proposal=await plans.run("propose",{steps});
  expect(proposal,JSON.stringify(proposal)).toMatchObject({ok:true});
  await plans.build();
  const old=f.recipe().studio!;
  const slots=additions(studio(),old);
  expect(slots.map(s=>s.list).sort()).toEqual(["effects","lights","plants","poses"]);
  const all=[old.lights[0],old.models![0].poses[0],old.plants![0],old.effects![0]];
  for(const changed of all){
    const installed=new Installed();
    installed.placed(old,slots);
    const copy=structuredClone(old);
    installed.follow(copy,piece=>piece===changed);
    const left=installed.remaining(copy);
    expect(left).toHaveLength(3);
    expect(left).not.toContainEqual(changed);
  }
});

it("R2-O. Dispatched Take it back from a prior job cannot remove the new one",async()=>{
  const {f,offer,press,shown,drawing,controls,opts}=await wrist();
  await offer(0);
  await press(shown("Build it"));
  const old=shown("Take it back");
  await press(shown("Keep it"));
  await offer(2);
  await press(shown("Build it"));
  const current=shown("Take it back");
  expect(current).not.toBe(old);
  const back=vi.spyOn(LocalPlans.prototype,"takeBack");
  pressMenu(controls,drawing,"act:"+old,opts);
  await new Promise(done=>setTimeout(done,0));
  expect(back).not.toHaveBeenCalled();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([0,2000]);
});
it("R2-P. Take it back clears the wrist once it is done, and after a refusal it says why and can be pressed again",async()=>{
  const {f,offer,press,shown,drawing,controls}=await wrist();
  const back=vi.spyOn(LocalPlans.prototype,"takeBack");
  const rows=()=>{drawing.paint();return controls.view().sections.flatMap(s=>s.items).filter(i=>i.id.startsWith("fg-agent-plan-")).map(i=>i.label);};
  await offer(0);
  await press(shown("Build it"));
  const held=vi.spyOn(f,"held").mockReturnValue([{}] as never);
  await press(shown("Take it back"));
  await back.mock.results.at(-1)!.value;
  expect(f.blockout.state.lights).toHaveLength(1);
  expect(rows()).toEqual(["Put down the selected piece first.","Take it back","Keep it"]);
  held.mockRestore();
  // Held open in the middle: only the line stands there, and nothing can be pressed.
  const undo=f.undoBuilt.bind(f);
  let go!:()=>void;
  const wait=new Promise<void>(done=>{go=done;});
  vi.spyOn(f,"undoBuilt").mockImplementation(async()=>{await wait;await undo();});
  await press(shown("Take it back"));
  expect(rows()).toEqual(["Taking back the plan…"]);
  go();
  await back.mock.results.at(-1)!.value;
  expect(f.blockout.state.lights).toHaveLength(0);
  expect(rows()).toEqual([]);
});
