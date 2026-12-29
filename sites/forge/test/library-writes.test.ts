import {expect, it, vi} from "vitest";
import type {UiAction} from "nswp-sdk/ui";
import {Workbench} from "../src/studio-bench.js";
import {assetId,readAssets,putModel} from "../src/studio-assets.js";
import {replaceModel} from "../src/studio-place.js";
import type {StudioSlider} from "../src/studio-controls.js";
import {blank} from "../src/studio-tree.js";
import {normalize, newRecipe} from "../src/voxel/recipe.js";
import {studio, type Studio} from "../src/voxel/studio.js";
import {made} from "./workshop-page.js";
import {AgentWorkshop} from "../src/workshop.js";

vi.hoisted(()=>{
  vi.stubGlobal("__forgeLibrary",true);
  vi.stubGlobal("__roomFittings",false);
  vi.stubGlobal("__treeGenWrite",false);
});

function world(count:number, width=200) {
  const models=readAssets(Array.from({length:count},(_,i)=>{
    const model=blank();
    model.parts[0].name="Piece "+(i+1);
    model.parts[0].width=width;
    return {hash:assetId(model),model,poses:[{x:500*i,y:0,z:0,yaw:0,scale:100}]};
  }));
  return normalize({...newRecipe(7), studio:{...studio(),models}});
}

function desk(count:number) {
  const state=world(count).studio!;
  const change=vi.fn(async (_:Studio)=>{});
  const f={panel:"studio",inXR:false,blockout:{state},change,warning:(m:string)=>{throw Error(m)}};
  const bench=new Workbench(f as never,{controls:{add(){}}} as never);
  const rows=new Map<string,UiAction>();
  bench.actions(r=>rows.set(r.id,r));
  const pick=rows.get("fg-studio-pick-version")!;
  expect(pick.hidden?.()).toBe(false);
  expect((pick.slider as StudioSlider).studio!.choices!()).toHaveLength(count);
  return {state,bench,pick,change,run:(id:string)=>rows.get("fg-studio-"+id)!.act()};
}

it.each([[9,8],[32,8],[32,31],[32,0]])("in %i versions, opens and removes only index %i",async(count,index)=>{
  const {state,bench,pick,change,run}=desk(count);
  if(!index)await pick.act("7");
  await pick.act(String(index)); // The desktop selector sends the zero-based option.
  await run("recall");
  expect.soft(bench.draft.source).toBe(state.models![index].hash);
  await run("remove-last");
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0].models!.map(a=>a.hash))
    .toEqual(state.models!.filter((_,i)=>i!==index).map(a=>a.hash));
});

it("ignores a stale version index instead of wrapping around to an unrelated copy",async()=>{
  const {pick}=desk(3);
  await pick.act("2");
  await pick.act("4");
  expect(pick.slider!.value()).toBe(2);
});

async function shelf(count:number,width?:number){
  const t=made(world(count,width)), before=t.state().models!;
  const look=await t.run("look",{x:0,z:0,within:32,kinds:["thing"]});
  const pieces=look.pieces as {piece:string,model:string}[];
  expect(pieces).toHaveLength(count);
  const remove=(index:number)=>({do:"remove",piece:pieces.find(p=>p.model===before[index].hash.slice(0,12))!.piece});
  return {t,before,remove};
}
const place=(model="lantern")=>({do:"place",kind:"thing",set:{x:9,z:0,y:0,model}});

it.each([8,9,32])("takes back a removal from %i versions with the original definition and pose",async count=>{
  const {t,remove,before}=await shelf(count);
  expect(await t.build("clear",[remove(count-1)])).toMatchObject({ok:true});
  expect(t.state().models).toHaveLength(count-1);
  expect(await t.back("clear")).toMatchObject({ok:true,putBack:1,stays:[]});
  expect(t.state().models).toEqual(before);
});

it("does not swap in a new ninth version through build, try or Studio save",async()=>{
  const {t,remove,before}=await shelf(9);
  for(const dry of [true,false]){
    expect.soft((await t.build("swap",[remove(8),place()],{try:dry})).ok).toBe(false);
  }
  expect.soft(t.state().models).toEqual(before);
  expect(()=>replaceModel({...studio(),models:before},before[8].hash,blank())).toThrow(/eight/);
});

it("does not let a smaller final count disguise a new ninth version",async()=>{
  const {t,remove}=await shelf(10);
  expect((await t.build("swap",[remove(9),remove(8),place()])).ok).toBe(false);
});

it("allows unrelated work and copies of editable models already present in a wide world",async()=>{
  const {t,before}=await shelf(9);
  expect((await t.build("light",[{do:"place",kind:"light",set:{x:0,z:2,y:6}}])).ok).toBe(true);
  expect((await t.build("copy",[place(before[8].hash.slice(0,12))])).ok).toBe(true);
  expect(t.state().models![8].poses).toHaveLength(2);
  expect((await t.build("extra",[place()])).ok).toBe(false);
});

it("refuses a new copy of a playback-only model by hash, but can restore the original",async()=>{
  const {t,before,remove}=await shelf(1,4000);
  const a=before[0];
  expect(()=>putModel(before,a.model,{...a.poses[0],x:9000})).toThrow();
  expect((await t.build("copy",[place(a.hash.slice(0,12))])).ok).toBe(false);
  expect(t.state().models).toEqual(before);
  expect((await t.build("clear",[remove(0)])).ok).toBe(true);
  expect(await t.back("clear")).toMatchObject({ok:true,putBack:1,stays:[]});
  expect(t.state().models).toEqual(before);
});

it("cannot use take_back to combine an old eighth version with a newly placed eighth",async()=>{
  const {t,remove}=await shelf(8);
  expect((await t.build("clear",[remove(7)])).ok).toBe(true);
  expect((await t.build("other",[place()])).ok).toBe(true);
  expect(await t.back("clear")).toMatchObject({putBack:0});
  expect(t.state().models).toHaveLength(8);
});

it("restores the original nine hashes when the removed model was in the middle",async()=>{
  const {t,remove,before}=await shelf(9);
  expect((await t.build("clear",[remove(4)])).ok).toBe(true);
  expect(await t.back("clear")).toMatchObject({putBack:1,stays:[]});
  expect(t.state().models).toEqual(before);
});

it("does not infer an old nine-version layout from an unrelated hand placement after resuming",async()=>{
  const {t,remove}=await shelf(8);
  expect((await t.build("clear",[remove(7)])).ok).toBe(true);
  t.adam(s=>{s.models=putModel(s.models,blank(),{x:8000,y:0,z:0,scale:100,yaw:0});});
  const resumed=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory())));
  const answer=await resumed.run(t.claude,"take_back",{id:"undo",job:"clear"});
  expect(answer).toMatchObject({ok:true,putBack:0});
  expect(t.state().models).toHaveLength(8);
});

it("can take back a real wider removal in the original order after the seat resumes",async()=>{
  const {t,remove,before}=await shelf(9);
  expect((await t.build("clear",[remove(3)])).ok).toBe(true);
  const resumed=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory())));
  expect(await resumed.run(t.claude,"take_back",{id:"undo",job:"clear"})).toMatchObject({ok:true,putBack:1});
  expect(t.state().models!.map(a=>a.hash)).toEqual(before.map(a=>a.hash));
});

it.each([false,true])("reverses independent removals in either order (resume = %s)",async resume=>{
  for(const jobs of [["B","A"],["A","B"]]){
    const {t,before,remove}=await shelf(10);
    expect((await t.build("A",[remove(2)])).ok).toBe(true);
    expect((await t.build("B",[remove(6)])).ok).toBe(true);
    let w=t.w;
    for(const job of jobs){
      if(resume)w=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(w.memory())));
      const back=await w.run(t.claude,"take_back",{id:"back-"+job,job});
      expect(back).toMatchObject({ok:true,putBack:1,stays:[]});
    }
    expect(t.state().models).toEqual(before);
  }
});

it("honors the separate ten- and nine-version snapshots in a round one cache",async()=>{
  const {t,before,remove}=await shelf(10);
  expect((await t.build("A",[remove(2)])).ok).toBe(true);
  const nine=t.state().models!.map(a=>a.hash);
  expect((await t.build("B",[remove(6)])).ok).toBe(true);
  const memory=t.w.memory();
  memory.priorVersions![memory.log.find(r=>r.job==="B")!.n]=nine;
  const w=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(memory)));
  for(const job of ["A","B"])
    expect(await w.run(t.claude,"take_back",{id:job,job})).toMatchObject({putBack:1,stays:[]});
  expect(t.state().models).toEqual(before);
});

it("keeps the original order through removals below eight, a partial reversal and another removal",async()=>{
  const {t,before,remove}=await shelf(10);
  for(const i of [1,2,3,4])expect((await t.build("cut"+i,[remove(i)])).ok).toBe(true);
  expect(await t.back("cut1")).toMatchObject({putBack:1});
  expect((await t.build("cut6",[remove(6)])).ok).toBe(true);
  const w=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory())));
  for(const i of [3,2,6,4]){
    const ask={id:"back"+i,job:"cut"+i};
    expect(await w.run(t.claude,"take_back",{...ask,try:true})).toMatchObject({putBack:1,try:true});
    expect(await w.run(t.claude,"take_back",ask)).toMatchObject({putBack:1,stays:[]});
  }
  expect(t.state().models).toEqual(before);
});

it("keeps other builders' jobs separate and never combines a hand placement with prior wide sets",async()=>{
  const {t,remove,before}=await shelf(10);
  const other=t.w.author({name:"Another",kind:"agent"});
  expect((await t.build("A",[remove(2)])).ok).toBe(true);
  expect((await t.run("build",{id:"cut",job:"B",steps:[remove(6),remove(7)]},other)).ok).toBe(true);
  expect((await t.back("B")).ok).toBe(false);
  t.adam(s=>{s.models=putModel(s.models,blank(),{x:8000,y:0,z:0,scale:100,yaw:0});});
  const changed=t.state().models!;
  expect(changed).toHaveLength(8);
  expect(before.some(a=>a.hash===changed[7].hash)).toBe(false);
  const w=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory())));
  for(const [by,job] of [[t.claude,"A"],[other,"B"]]){
    expect(await w.run(by,"take_back",{id:"back",job})).toMatchObject({ok:true,putBack:0});
    expect(t.state().models).toEqual(changed);
  }
});

it.each([false,true])("can restore a copy when a second job removed its last sibling (last first = %s)",async lastFirst=>{
  const r=world(9), a=r.studio!.models![8];
  a.poses.push({...a.poses[0],x:7000});
  const t=made(normalize(r)), before=t.state().models!;
  const {pieces}=await t.run("look",{x:0,z:0,within:32,kinds:["thing"]});
  const copies=(pieces as {piece:string,model:string,x:number}[]).filter(p=>p.model===a.hash.slice(0,12)).sort((a,b)=>a.x-b.x);
  expect(copies).toHaveLength(2);
  if(lastFirst)copies.reverse();
  for(const [i,p] of copies.entries())expect((await t.build("copy"+i,[{do:"remove",piece:p.piece}])).ok).toBe(true);
  const w=new AgentWorkshop(t.page,undefined,"Adam",JSON.parse(JSON.stringify(t.w.memory())));
  for(const job of ["copy0","copy1"]){
    expect(await w.run(t.claude,"take_back",{id:job,job})).toMatchObject({ok:true,putBack:1,stays:[]});
    if(job==="copy0")expect(t.state().models![8].poses.map(p=>p.x)).toEqual([copies[0].x*1000]);
  }
  expect(t.state().models).toEqual(before);
});
