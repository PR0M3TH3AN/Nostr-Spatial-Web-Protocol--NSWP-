import { afterEach, expect, it, vi } from "vitest";
import { Group } from "three";
import { made } from "./workshop-page.js";
import { newRecipe, normalize, recipeText, FORMAT, needsNewer, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { asBackdrop, sceneryMesh, triangleLimit } from "../src/scenery.js";
import { Skybox } from "../src/skybox.js";
import { stateOf } from "../src/drafts.js";
import { estimate } from "../src/agent-budget.js";
import { skySpeed } from "../src/sky-speed.js";
import { TestClock } from "../src/test-readout.js";
import type { Forge } from "../src/forge.js";
import type { WorldKit } from "../../shared/world.js";

vi.hoisted(() => vi.stubGlobal("__farScenery", true));
const pines = (count: number) => Array.from({length:count}, (_, i) => ({
  kind:"pine" as const, x:((i%40)-20)*900, z:(Math.floor(i/40)-20)*900,
}));
const use = (set: object) => ({do:"use",asset:"far-scenery",set});
const snapshot = use({snapshot:true});
const hills = (n=0) => asBackdrop(normalize({...newRecipe(3), studio:{...studio(), plants:pines(n)}}));
async function rehearsal(r:Recipe) {
  const t=made(r);
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  await t.w.rehearse();
  return t;
}

it("rejects a 64 m snapshot that cannot be meshed before replacing the old copy", async()=>{
  const r=normalize({...newRecipe(41),studio:{...studio(),plants:pines(1600),backdrop:hills()}});
  expect(()=>sceneryMesh(asBackdrop(r).source)).toThrow(/too detailed/);
  const t=await rehearsal(r), before=recipeText(t.page.recipe());
  expect(await t.build("bad",[snapshot])).toMatchObject({ok:false,error:expect.stringMatching(/too detailed/)});
  expect(t.w.changes).toBe(0);
  expect(recipeText(t.page.recipe())===before).toBe(true);
});

function speed(mode:string) {
  vi.stubGlobal("document", Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal("location", new URL("http://localhost/?speed=1"));
  const skybox=new Skybox(new Group(),()=>{});
  skybox.mesh.geometry.setIndex([0,1,2]);
  const r=newRecipe(8), say=vi.fn();
  const f={skybox,recipe:()=>r,ready:true,group:new Group(),view:{active:false},previewMode:{mode,lighting:"off"},
    testClock:new TestClock(),frameBudget:{hold:()=>0,release:vi.fn()},blockout:{state:{backdrop:hills()},planting:{},water:{},atmosphere:{}}} as unknown as Forge;
  const s=skySpeed({controls:{add:vi.fn(),say}} as unknown as WorldKit,f,true);
  const rows=()=>s.rows("forge-speed","fg-speed-here",()=>false);
  return {f,s,rows,say};
}
afterEach(()=>{vi.unstubAllGlobals();vi.stubGlobal("__farScenery",true);});
for(const mode of ["wire","neutral"])it("cannot time invisible scenery in "+mode,async()=>{
  const {rows,s,say}=speed(mode);
  await rows()[0].act();
  expect(s.active).toBe(false);
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/Game lighting/));
});
it("checks lighting again while loading the test",async()=>{
  const {f,rows,s}=speed("game");
  const starting=rows()[0].act();
  f.previewMode.mode="wire";
  await starting;
  expect(s.active).toBe(false);
});
it("only shows an old copy on the table while editing scenery",()=>{
  const sky=new Skybox(new Group(),()=>{}), r=newRecipe(1,640), v=hills();
  sky.mesh.geometry.setIndex([0,1,2]);
  sky.place(r,v);
  sky.show(true);expect(sky.mesh.visible).toBe(false);
  sky.show(true,true);expect(sky.mesh.visible).toBe(true);
  sky.show(true,false);expect(sky.mesh.visible).toBe(false);
  sky.show(false);expect(sky.mesh.visible).toBe(true);
  sky.place(r,{...v,fit:true});
  sky.show(true);expect(sky.mesh.visible).toBe(true);
});
for (const explicit of [false,true])it("restores the exact starting layout, explicit="+explicit,async()=>{
  const r=normalize({...newRecipe(4),...(explicit?{studio:studio()}:{})});
  const t=await rehearsal(r), before=recipeText(t.page.recipe());
  expect(await t.build("sky",[snapshot])).toMatchObject({ok:true});
  expect(await t.back("sky")).toMatchObject({ok:true});
  expect(recipeText(t.page.recipe())===before).toBe(true);
  t.undo();expect(t.state().backdrop).toBeDefined();
  t.redo();expect(recipeText(t.page.recipe())===before).toBe(true);
});
it("does not erase another layout edit on take back",async()=>{
  const t=await rehearsal(newRecipe(4));
  await t.build("sky",[snapshot]);
  t.adam(s=>{s.sun=55;});
  await t.back("sky");
  expect(t.page.recipe().studio?.sun).toBe(55);
});
it("only offers the comparison on the dedicated speed page",()=>{
  const {s,rows}=speed("game");
  expect(rows()[0]?.id).toBe("fg-speed-here-scenery");
  for(const section of ["world-settings","travel","my-worlds","forge-comparison-trip"])
    expect(s.rows(section,"fg-access-test-map",()=>false)).toHaveLength(0);
  for(const url of ["/","/?speed=0","/visit/?speed=1"]){
    vi.stubGlobal("location",new URL(url,"http://localhost"));
    expect(rows()).toHaveLength(0);
  }
});
it("keeps one source across eight adjustments and can undo a real replacement",async()=>{
  const r=normalize({...newRecipe(4),studio:{...studio(),backdrop:hills(576)}}), t=await rehearsal(r);
  const size=JSON.stringify(r.studio!.backdrop!.source).length;
  for(let i=1;i<=8;i++)expect(await t.build("move",[use({turn:i})])).toMatchObject({ok:true});
  expect(JSON.stringify(t.w.memory()).length).toBeLessThan(size+8000);
  expect(await t.back("move")).toMatchObject({ok:true});
  expect(recipeText(t.page.recipe())===recipeText(r)).toBe(true);
  expect(await t.build("swap",[snapshot])).toMatchObject({ok:true});
  expect(t.state().backdrop?.source.seed).toBe(4);
  expect(await t.back("swap")).toMatchObject({ok:true});
  expect(recipeText(t.page.recipe())===recipeText(r)).toBe(true);
});
it("charges both eyes for a prepared mesh and reserves the limit while waiting",()=>{
  const s={...studio(), plants:pines(88).map((p,i)=>({...p,x:i*50,z:0}))}, at={x:0,z:0};
  const before=estimate(s,at), backdrop=hills();
  const unknown=estimate({...s,backdrop},at);
  expect(unknown.draws).toBe(before.draws+2);
  expect(unknown.triangles).toBe(before.triangles+2*triangleLimit);
  const count=sceneryMesh(backdrop.source).indices.length/3;
  const after=estimate({...s,backdrop},at);
  expect(after.triangles).toBe(before.triangles+2*count);
  expect(after.fits).toBe(false);
});
it("uses the recipe reader's exact supported formats in draft discovery",()=>{
  for(const format of [26,36,37,45,46,47,48,9000,9001,9002]){
    const r={...newRecipe(4),edits:[{id:1}],format};
    expect(stateOf("root",JSON.stringify(r),FORMAT)?.newer, String(format)).toBe(needsNewer(r));
  }
});

it("keeps the live geometry across errors and consumes one verified worker result", async()=>{
  const jobs: Fake[]=[];
  class Fake {
    constructor(){jobs.push(this);}
    terminate=vi.fn();
    postMessage=vi.fn();
    onmessage!:(m:{data:unknown})=>void;
  }
  vi.stubGlobal("document",{baseURI:"http://localhost/"});
  vi.stubGlobal("Worker",Fake);
  const sky = new Skybox(new Group(),vi.fn());
  const old={...newRecipe(4),studio:{...studio(),backdrop:hills()}};
  const data={positions:new Float32Array([0,0,0,1,0,0,0,1,0]),normals:new Float32Array(9),colors:new Float32Array(9),indices:new Uint32Array([0,1,2])};
  sky.apply(old);
  jobs[0].onmessage({data});
  sky.show(false);
  const g=sky.mesh.geometry, next=asBackdrop(newRecipe(5));
  const bad=sky.prepare(next.source);
  jobs[1].onmessage({data:{error:"Too detailed"}});
  await expect(bad).rejects.toThrow(/detailed/);
  expect(sky.mesh.visible).toBe(true);
  expect(sky.mesh.geometry).toBe(g);
  const stale=sky.prepare(newRecipe(12)), current=sky.prepare(next.source);
  await expect(stale).rejects.toThrow();
  jobs[2].onmessage({data:{...data,indices:new Uint32Array(6)}});
  jobs[3].onmessage({data});
  await expect(current).resolves.toBe(1);
  expect(sky.mesh.geometry).toBe(g);
  sky.apply(normalize({...old,studio:{...old.studio,backdrop:next}}));
  expect(sky.mesh.geometry.index!.array).toBe(data.indices);
  expect(jobs).toHaveLength(4);
  expect(jobs.every(j=>j.terminate.mock.calls.length===1)).toBe(true);
  sky.place(old,{...next,yaw:91});
  expect(jobs).toHaveLength(4);
});

it("cannot land a pending snapshot after opening another drawing",async()=>{
  const t=await rehearsal(newRecipe(2));
  let resolve!:(count:number)=>void;
  t.page.prepareScenery=()=>new Promise(done=>{resolve=done;});
  const work=t.build("sky",[snapshot]);
  await vi.waitFor(()=>expect(resolve).toBeTypeOf("function"));
  const next=newRecipe(56);
  t.open(next);
  resolve(4000);
  expect(await work).toMatchObject({ok:false});
  expect(t.page.recipe()).toBe(next);
  expect(t.w.changes).toBe(0);
});

it("checks for a real scenery draw instead of counting invisible warmups",async()=>{
  const {f,s,rows,say}=speed("game");
  await rows()[0].act();
  await new Promise(done=>setTimeout(done));
  for(const time of [0,1500,7500,7600,9100])f.sceneFrame?.(time,20,40,1);
  expect(s.active).toBe(false);
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/interrupted/));
  expect(rows()[2].hidden!()).toBe(true);
});

it("offers Stop until a lighting change interrupts the run",async()=>{
  const {f,s,rows}=speed("game");
  await rows()[0].act();
  f.previewMode.mode="wire";
  expect(rows()[0].hidden!()).toBe(false);
  expect((rows()[0].label as ()=>string)()).toMatch(/Stop/);
  f.sceneFrame!(1,20,40,1);
  expect(s.active).toBe(false);
});

it("keeps a later hand adjustment when taking back a replacement",async()=>{
  const t=await rehearsal(normalize({...newRecipe(7),studio:{...studio(),backdrop:hills()}}));
  expect(await t.build("swap",[snapshot])).toMatchObject({ok:true});
  t.adam(s=>{s.backdrop!.yaw=123;});
  const before=recipeText(t.page.recipe());
  expect(await t.back("swap")).toMatchObject({ok:true,stays:[{piece:"backdrop"}]});
  expect(recipeText(t.page.recipe())===before).toBe(true);
});

it("restores absence after the last of two jobs is taken back",async()=>{
  const r=newRecipe(9),t=await rehearsal(r);
  expect(await t.build("hills",[snapshot])).toMatchObject({ok:true});
  expect(await t.build("lamp",[{do:"place",kind:"light",set:{x:0,y:6,z:2}}])).toMatchObject({ok:true});
  await t.back("hills");
  expect(t.state().lights).toHaveLength(1);
  await t.back("lamp");
  expect(recipeText(t.page.recipe())===recipeText(r)).toBe(true);
});

it("the accepted snapshot and subsequent turns use the submitted count",async()=>{
  const t=await rehearsal(newRecipe(12));
  const before=estimate(t.state(),{x:0,z:0});
  const prepare=vi.spyOn(t.page,"prepareScenery");
  expect(await t.build("hills",[snapshot])).toMatchObject({ok:true});
  const count=await prepare.mock.results[0].value;
  expect(estimate(t.state(),{x:0,z:0}).triangles).toBe(before.triangles+count*2);
  await t.build("pose",[use({turn:50})]);
  expect(prepare).toHaveBeenCalledOnce();
  expect(estimate(t.state(),{x:0,z:0}).triangles).toBe(before.triangles+count*2);
});

it("releases the last reference and charges distinct sources to the byte limit",async()=>{
  const {FarHistory}=await import("../src/far-history.js");
  const history=new FarHistory(), v=hills();
  const pack=()=>({steps:history.pack([["add","rest","backdrop",{is:v}]])});
  const first=pack(),again=pack();
  expect(history.snapshots()).toHaveLength(1);
  history.release(first as never);
  expect(history.snapshots()).toHaveLength(1);
  history.release(again as never);
  expect(history.snapshots()).toHaveLength(0);
  const rows=[];
  for(let i=0;i<5;i++){
    Object.assign(v.source,{seed:i+1,padding:"a".repeat(900000)});
    rows.push(pack());
  }
  expect(history.full).toBe(true);
  history.release(rows[0] as never);
  expect(history.full).toBe(false);
});

it.each(["undo","back"])("keeps a default layout created by hand after %s removed the original",async action=>{
  const t=await rehearsal(newRecipe(9));
  await t.build("first",[snapshot]);
  if(action==="undo")t.undo();else await t.back("first");
  expect(t.page.recipe().studio).toBeUndefined();
  t.adam(s=>{s.sun=55;});
  t.adam(s=>{s.sun=studio().sun;});
  const before=recipeText(t.page.recipe());
  await t.build("second",[snapshot]);
  expect(await t.back("second")).toMatchObject({ok:true,removed:1});
  expect(recipeText(t.page.recipe())).toBe(before);
});

it("restores absence for the original job after Undo and Redo",async()=>{
  const t=await rehearsal(newRecipe(9));
  await t.build("first",[snapshot]);
  t.undo();
  t.redo();
  expect(await t.back("first")).toMatchObject({ok:true,removed:1});
  expect(t.page.recipe().studio).toBeUndefined();
});

it("uses a ready copy while the initial load of the same source is still pending",async()=>{
  const jobs:Job[]=[];
  class Job {
    constructor(){jobs.push(this);}
    terminate=vi.fn();
    postMessage(){}
    onmessage!:(m:{data:unknown})=>void;
  }
  vi.stubGlobal("document",{baseURI:"http://localhost/"});
  vi.stubGlobal("Worker",Job);
  const report=vi.fn(),sky=new Skybox(new Group(),report);
  const r=normalize({...newRecipe(4),studio:{...studio(),backdrop:hills()}});
  sky.apply(r);
  sky.apply(r);
  expect(jobs).toHaveLength(1);
  const ready=sky.prepare(r.studio!.backdrop!.source);
  const data={positions:new Float32Array([0,0,0,1,0,0,0,1,0]),normals:new Float32Array(9),colors:new Float32Array(9),indices:new Uint32Array([0,1,2])};
  jobs[1].onmessage({data});
  await ready;
  sky.apply(r);
  jobs[0].onmessage({data:{error:"Late reply"}});
  expect(sky.triangles).toBe(1);
  expect(jobs[0].terminate).toHaveBeenCalledOnce();
  expect(report).not.toHaveBeenCalledWith("Late reply");
});
