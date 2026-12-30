import { expect, it } from "vitest";
import type { Studio } from "../src/voxel/studio.js";
import { AgentWorkshop } from "../src/workshop.js";
import { setup } from "./agent-plan-page.js";

async function editor(){
  const { f, network }=await setup();
  const page=f.workshopPage(), w=new AgentWorkshop(page);
  const tag=w.author({name:"Pip",kind:"agent"});
  return {f,page,network,w,run:(name:string,input:object)=>w.run(tag,name,input)};
}
const brush={x:3,z:-3,radius:2};
const tools=[
  ["paint_ground",{...brush,kind:"sand"},(s:Studio)=>s.marks?.at(-1)?.kind==="sand"],
  ["water",brush,(s:Studio)=>s.marks?.at(-1)?.kind==="pond"],
  ["sky",{hour:17,clouds:30},(s:Studio)=>s.atmosphere?.minutes===1020&&s.atmosphere.clouds===30],
] as const;
for(const [name,fields,changed] of tools)it(name+" previews, lands once, undoes, redoes and takes back",async()=>{
  const {f,run,network}=await editor(),before=f.root;
  const input={job:"garden",...fields};
  expect(await run(name,{...input,try:true})).toMatchObject({ok:true});
  expect(f.root).toBe(before);
  const result=await run(name,{...input,id:"one"});
  expect(result,result.error).toMatchObject({ok:true});
  expect(changed(f.recipe().studio!)).toBe(true);
  const after=f.root;
  expect(after).not.toBe(before);
  expect(await run(name,{...input,id:"one"})).toEqual(result);
  await f.undo();expect(f.root).toBe(before);
  await f.redo();expect(f.root).toBe(after);
  expect(await run("take_back",{id:"back",job:"garden"})).toMatchObject({ok:true});
  expect(f.root).toBe(before);
  expect(network).not.toHaveBeenCalled();
});
it("a single native land stroke previews and undoes without consuming another step",async()=>{
  const {f,run}=await editor(),before=f.root;
  const input={...brush,op:"add"},ground=Math.round(1000*f.workshopPage().ground(brush.x,brush.z));
  expect(await run("shape_land",{...input,try:true})).toMatchObject({ok:true});
  expect(f.root).toBe(before);
  const result=await run("shape_land",{...input,id:"one"});
  expect(result,result.error).toMatchObject({ok:true});
  expect(f.recipe().edits.at(-1)).toMatchObject({op:"add",radiusMm:2000,pointsMm:[[3000,ground,-3000]]});
  await f.undo();expect(f.root).toBe(before);
  await f.redo();expect(f.recipe().edits).toHaveLength(1);
});
it("leaves later work alone and rejects extra fields, invalid ground and blocked edits",async()=>{
  const {f,page,run}=await editor();
  expect(await run("sky",{id:"one",job:"garden",hour:17})).toMatchObject({ok:true});
  await page.take({...f.recipe().studio!,atmosphere:{...f.recipe().studio!.atmosphere!,minutes:99}});
  const before=f.root;
  await run("take_back",{id:"back",job:"garden"});
  for(const fields of [{url:"https://example.invalid"},{script:"run"},{pubkey:"a".repeat(64)},{hour:NaN}])
    expect((await run("sky",{hour:12,id:"bad",job:"garden",...fields})).ok).toBe(false);
  for(const fields of [{radius:9999},{x:99999},{radius:0}])
    expect((await run("water",{job:"garden",id:"bad",...brush,...fields})).ok).toBe(false);
  page.busy=()=>"Editing.";
  expect((await run("shape_land",{...brush,op:"dig",id:"two"})).ok).toBe(false);
  expect(f.root).toBe(before);
});
it("drops a pond if a hand edit lands during the check",async()=>{
  const {page,run,f}=await editor();
  let resume!:()=>void, started!:()=>void;
  const start=new Promise<void>(r=>started=r);
  page.check=async()=>{started();await new Promise<void>(r=>resume=r);return undefined;};
  const pending=run("water",{...brush,job:"pond",id:"one"});
  await start;
  await page.take({...f.recipe().studio!,sky:123});
  const hand=f.root;
  resume();
  expect((await pending).ok).toBe(false);
  expect(f.root).toBe(hand);
  expect(f.recipe().studio!.marks).toBeUndefined();
});
it("keeps later hand paint when taking back work through a live landing",async()=>{
  const {f,run}=await editor();
  const {Landing}=await import("../src/landing.js");
  f.landing=new Landing(f.landingSite());
  try{
    const sky=await run("sky",{hour:8,id:"dawn",job:"garden"});
    expect(sky,sky.error).toMatchObject({ok:true});
    const grass=await run("paint_ground",{...brush,kind:"grass",job:"garden",id:"plants"});
    expect(grass,grass.error).toMatchObject({ok:true});
    const s=f.recipe().studio!;
    await f.change({...s,marks:[...s.marks!,{kind:"sand",radius:900,points:[[-2500,2300,4000]]}]});
    const hand=f.root;
    const back=await run("take_back",{job:"garden",id:"back"});
    expect(back,back.error).toMatchObject({ok:true});
    expect(f.recipe().studio!.marks).toHaveLength(2);
    expect(f.recipe().studio!.atmosphere).toBeUndefined();
    await f.undo();
    expect(f.root).toBe(hand);
  }finally{f.landing?.end();}
});
it("asks mayTouch before a terrain stroke or preview reaches the page",async()=>{
  const {w,f,page,run}=await editor(),root=f.root;
  let strokes=0,requests=0;
  page.sculpt=async()=>{strokes++;return undefined;};
  w.mayTouch=(kind,name,stroke)=>{
    requests++;
    expect([kind,name]).toEqual(["stroke","edits"]);
    expect(stroke).toMatchObject({op:"dig",x:3000,z:-3000,radius:2000});
    return "Leave this ground alone.";
  };
  for(const preview of [true,false])
    expect(await run("shape_land",{...brush,op:"dig",id:"dig",try:preview})).toMatchObject({ok:false,error:"Leave this ground alone."});
  expect([requests,strokes,f.root]).toEqual([2,0,root]);
});
