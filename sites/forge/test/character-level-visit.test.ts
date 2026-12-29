import {afterEach,expect,it,vi} from "vitest";
import {Group,Vector3} from "three";
import {made} from "./workshop-page.js";
import {normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {ChrLevel} from "../src/character-level.js";
import {chrPick} from "../src/character-level-edit.js";
import {ChrLevelRender} from "../src/character-level-render.js";
import {figure} from "../src/figure-index.js";
import type {ChrAnchor} from "../src/character-level-data.js";

vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
// The numbers go up from 1 here, so that they can be named.
chrPick.free=taken=>{let id=1;while(taken(id))id++;return id;};
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const dormant:ChrAnchor={id:1,who:"dog",mode:"follow",x:-3000,y:0,z:0,size:100,ring:3000,turn:0};
const figures=new Map<string,ReturnType<typeof figure>>();
function fixture(who:string){
  if(!figures.has(who))figures.set(who,figure(who));
  return figures.get(who)!;
}
const clear={clear:()=>true};
function level(anchors:ChrAnchor[]=[dormant]){
  const t=made(normalize({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),...(anchors.length?{cast:anchors}:{})}}));
  const f={recipe:t.page.recipe,workshopPage:()=>t.page,gameSession:1,ready:true,handles:{dragging:false,show(){}},editorCamera:{},group:new Group(),setMode(){},
    footing:(_r:unknown,_x:number,_z:number,top:number)=>top>=3?3:0,view:{active:false},displays:clear,volumes:clear,fx:{clear:()=>true},
    blockout:{bodyClear:()=>true,planting:clear,water:{waterLevel:()=>-Infinity}}};
  const kit={controls:{add(){},say(s:string){throw Error(s);}},head:new Vector3(0,1.6,0)};
  const cast=t.page.cast=new ChrLevel(kit as any,f as any);
  const controls=new Map<string,any>();
  cast.actions(a=>controls.set(a.id,a));
  async function press(name:string,v?:string){
    const row=controls.get("fg-cast-"+name);
    expect(row.hidden?.(),name).toBe(false);await row.act(v);
  }
  const scale=(by:number)=>{let grips:any;(f as any).handles={dragging:false,show:(s:any)=>{grips=s;}};cast.handles(false);return grips.commit("size",by);};
  let id=0;
  const edit=(...steps:object[])=>t.run("cast",{id:"req-"+(++id),steps});
  return {f,t,cast,press,edit,scale};
}

it("R1: reactivating Follows me after load is undone before the previous size edit",async()=>{
  vi.spyOn(ChrLevelRender.prototype,"browse").mockImplementation(()=>{}); // no shelf pictures needed for editing
  const {t,press,cast,scale}=level();
  await press("open");await press("pick-0");
  await scale(1.25); // the first change in this visit
  expect(cast.followed(1)).toBe(false);
  await press("mode-follow");
  expect(cast.followed(1)).toBe(true);
  t.undo();
  expect({size:t.state().cast![0].size,following:cast.followed(1)}).toEqual({size:125,following:false});
});

it("R2: a stale remove request cannot delete a different replacement",async()=>{
  const {t,edit}=level();
  const dog=((await t.run("characters")).characters as {character:number}[])[0];
  expect(await edit({do:"remove",character:dog.character})).toMatchObject({ok:true});
  expect(await edit({do:"place",who:"mara",x:5,z:0})).toMatchObject({ok:true});
  // A second builder still has the first list, sends a different request id.
  await t.run("cast",{id:"delayed",steps:[{do:"remove",character:dog.character}]},t.w.author({name:"Second",kind:"agent"}));
  expect(t.state().cast?.map(v=>v.who)??[]).toEqual(["mara"]);
});

it("R3: undoing replacement restores the previous dormant follower without inviting it",async()=>{
  const {t,edit,cast}=level();
  expect(cast.followed(1)).toBe(false);
  expect(await edit({do:"remove",character:1})).toMatchObject({ok:true});
  expect(await edit({do:"place",who:"spider",x:5,z:0,mode:"follow"})).toMatchObject({ok:true});
  t.undo();t.undo();
  expect(t.state().cast![0].who).toBe("dog");
  expect((await t.run("characters")).characters).toMatchObject([{who:"dog",mode:"stay"}]);
});

function worker(){
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){this.onmessage?.({data:{result:fixture(who)}});}
    terminate(){}
  });
}
it("R4: close and reopen Characters, then select the same walker and see its walking ring",async()=>{
  vi.spyOn(ChrLevelRender.prototype,"browse").mockImplementation(()=>{}); // exercising ring drawing, not all nine models
  worker();
  const {f,press,cast}=level([{...dormant,mode:"roam"}]);
  const points=()=>f.group.children.find((g:any)=>g.name==="Character ring")?.geometry.getAttribute("position")?.count??0;
  await press("open");await press("pick-0");
  await vi.waitFor(()=>{cast.update(.02);expect(points()).toBeGreaterThan(0);});
  cast.close();cast.update(.02);
  await press("open");await press("pick-0");
  cast.update(.02);
  expect(points()).toBeGreaterThan(0);
});

import {Motion} from "../src/timeline.js";
import {site} from "../src/fx-data.js";

it("R5: two visitors at the same time agree after the gate closes and neither walks into it",async()=>{
  // Only the first visitor sees the open gate during planning. Both visitors
  // then see an identical closed gate, level, home, ring and wall clock.
  worker();
  const a={...dormant,mode:"roam" as const,ring:4000};
  const {f}=level([a]);
  const door={...site("Gate"),x:-3000,y:1100,z:1600};
  f.recipe().studio!.effects=[door];
  const gate=new Motion(door,new Vector3(-3,1.1,1.6));
  f.fx=gate as any;
  const eye=new Vector3(8,1.6,6);
  const clock=vi.spyOn(Date,"now").mockReturnValue(1000000);
  const tick=(r:ChrLevelRender)=>r.update(1/72,eye,new Set(),undefined,false);
  async function arrive(){
    let done!:()=>void;
    const ready=new Promise<void>(resolve=>done=resolve);
    const r=new ChrLevelRender(f as any,done,err=>{throw Error(err);});
    tick(r);await ready;
    for(let i=0;i<500&&!r.at(1);i++)tick(r);
    expect(r.at(1)).toBeDefined();
    return r;
  }
  gate.gate(3,true,true,eye);
  expect(gate.clear(-3,0,1.6,.9)).toBe(true);
  const early=await arrive();
  gate.gate(3,false,true,eye);
  expect(gate.clear(-3,0,1.6,.9)).toBe(false);
  const late=await arrive();
  let gap=0, earlyBlocked=0, lateBlocked=0;
  for(let i=0;i<2160;i++){
    clock.mockReturnValue(1000000+Math.floor(i*1000/72));
    tick(early);tick(late);
    const p=early.at(1)!,q=late.at(1)!;
    if(!gate.clear(p.x,p.y,p.z,.9))earlyBlocked++;
    if(!gate.clear(q.x,q.y,q.z,.9))lateBlocked++;
    gap=Math.max(gap,Math.hypot(p.x-q.x,p.z-q.z));
  }
  expect({earlyBlocked,lateBlocked,diverged:gap>.01,maxGapMeters:+gap.toFixed(2)}).toEqual({earlyBlocked:0,lateBlocked:0,diverged:false,maxGapMeters:0});
});

it("R6: an accepted file with a legal high number and eleven free slots can add a person",async()=>{
  const {edit,t}=level([{...dormant,id:2147483647}]);
  expect(await t.run("characters")).toMatchObject({available:11});
  expect(await edit({do:"place",who:"mara",x:5,z:0})).toMatchObject({ok:true,available:10});
});

it("R7: effective follow mode in a write response agrees with the next list",async()=>{
  const {t,edit}=level();
  const response=await edit({do:"place",who:"mara",x:5,z:0});
  expect(response.ok).toBe(true);
  expect(response.characters).toEqual((await t.run("characters")).characters);
});

it("R8: an agent cannot leave the hand looking at the wrong behavior after a try",async()=>{
  const {t,cast}=level();
  const before=t.page.recipe();
  expect(await t.run("cast",{try:true,steps:[{do:"change",character:1,mode:"follow"}]})).toMatchObject({ok:true});
  expect(cast.followed(1)).toBe(false);
  expect(t.page.recipe()).toBe(before);
});

import {chrPeople} from "../src/character-level-data.js";
const eye=new Vector3(8,1.6,6);
const nextRecipe=(seed:number,cast:ChrAnchor[]=[])=>normalize({seed,terrain:{baseMm:0,heightMm:0},studio:{...studio(),...(cast.length?{cast}:{})}});
function loader(fail:(who:string)=>boolean){
  const calls:string[]=[];
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){
      calls.push(who);
      this.onmessage?.({data:fail(who)?{error:"one failed request"}:{result:fixture(who)}});
    }
    terminate(){}
  });
  return calls;
}
it("R9: a transient failure does not hide the same figure in a later read-only visit",async()=>{
  const {t,f}=level();
  let offline=true;
  const calls=loader(()=>offline),warnings:string[]=[];
  const view=new ChrLevelRender(f as any,()=>{},e=>warnings.push(e));
  const tick=()=>view.update(.02,eye,new Set(),undefined,false);
  tick();
  await vi.waitFor(()=>expect(warnings.length).toBeGreaterThan(0));
  offline=false;
  t.open(nextRecipe(8));f.gameSession++;view.clear();
  t.open(nextRecipe(9,[dormant,{...dormant,id:2,x:5000,who:"mara",mode:"stay"}]));f.gameSession++;
  tick();
  await vi.waitFor(()=>expect(view.ready("mara")).toBe(true),{timeout:5000});
  tick();
  expect({calls:calls.slice().sort(),dogPresent:!!view.at(1),maraPresent:!!view.at(2)}).toEqual({calls:["dog","dog","mara"],dogPresent:true,maraPresent:true});
},10000);

it("R10: leaving a level while its first model is pending skips unused queued requests",async()=>{
  const {t,f}=level(chrPeople.map((who,i)=>({...dormant,id:i+1,x:-12000+3000*i,z:-6000,who,mode:"stay"})));
  const calls:string[]=[];
  let deliver!:()=>void;
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){
      calls.push(who);
      const finish=()=>this.onmessage?.({data:{result:fixture(who)}});
      if(calls.length===1)deliver=finish;else finish();
    }
    terminate(){}
  });
  const view=new ChrLevelRender(f as any,()=>{},e=>{throw Error(e);});
  view.update(.02,eye,new Set(),undefined,false);
  expect(calls).toEqual(["villager"]);
  t.open(nextRecipe(8));f.gameSession++;
  if(view.occupied)view.clear(); // same guard as ChrLevel.update when the new world is empty
  deliver();
  await new Promise(resolve=>setTimeout(resolve,0)); // drain the worker promise chain
  expect(calls).toEqual(["villager"]);
},15000);

it("R11: one failed standing model does not suppress the six moving thumbnails",async()=>{
  vi.stubGlobal("document",{createElement:()=>({style:{},getContext:()=>({
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}
  })})});
  const renderer={xr:{enabled:true},getRenderTarget:()=>null,setRenderTarget(){},render(){},readRenderTargetPixels(){}};
  for(const fail of [false,true]){
    const {f}=level([]);
    loader(who=>fail&&who==="wolf");
    let done!:()=>void;
    const ready=new Promise<void>(resolve=>done=resolve);
    const warnings:string[]=[];
    const view=new ChrLevelRender(f as any,done,e=>warnings.push(e));
    view.browse();await ready;
    expect(warnings.length).toBe(fail?1:0);
    expect(chrPeople.slice(0,6).every(who=>view.ready(who))).toBe(true);
    for(let i=0;i<3;i++)view.update(.1,eye,new Set(),undefined,true,renderer as any);
    expect(renderer.xr.enabled).toBe(true);
    expect(chrPeople.slice(0,6).filter((_,i)=>view.thumbnail(i,true)).length,fail?"wolf failed":"all loaded").toBe(6);
  }
},20000);

it("R12: unchanged character-free text, every build reads, only --cast writes, strict format gaps",async()=>{
  const ordinary=nextRecipe(10),withDog=nextRecipe(11,[dormant]);
  let text:string|undefined;
  for(const mode of [undefined,false,true]){
    vi.resetModules();
    vi.stubGlobal("__forgeCast",mode);
    const {recipeText}=await import("../src/voxel/recipe.js");
    const {chrLevelCommands}=await import("../src/character-level-edit.js");
    text??=recipeText(ordinary);
    expect(recipeText(ordinary)).toEqual(text);
    expect(chrLevelCommands.length).toBe(mode?2:0);
    expect(JSON.parse(recipeText(withDog)).studio.cast).toEqual([dormant]);
    for(const format of [26,37,45,52,8999])expect(()=>recipeText({...ordinary,format})).toThrow(/newer Forge/);
  }
});


it("a single job undoes and redoes both size and a local invitation, leaving the file dormant",async()=>{
  const {t,cast,edit,f}=level();
  const step={do:"change",character:1,mode:"follow",size:120};
  expect(await edit(step)).toMatchObject({ok:true});
  expect(cast.followed(1)).toBe(true);
  expect(await edit(step)).toMatchObject({ok:true}); // no extra Undo for identical state
  t.undo();
  expect([t.state().cast![0].size,cast.followed(1)]).toEqual([100,false]);
  t.redo();
  expect([t.state().cast![0].size,cast.followed(1)]).toEqual([120,true]);
  f.gameSession++;
  t.undo();t.redo();
  expect(cast.followed(1)).toBe(false);
});

it("Undo and a new branch reserve issued numbers, previews and rejected jobs do not",async()=>{
  const {t,edit}=level([]);
  const step={do:"place",who:"dog",x:5,z:0};
  expect(await t.run("cast",{try:true,steps:[step]})).toMatchObject({ids:[1]});
  t.page.why="Try again.";
  expect(await edit(step)).toMatchObject({ok:false});
  t.page.why=undefined;
  expect(await edit(step)).toMatchObject({ids:[1]});
  t.undo();
  expect(await edit({...step,who:"wolf"})).toMatchObject({ids:[2]});
  expect(await edit({do:"change",character:1,size:150})).toMatchObject({ok:false});
  expect(t.state().cast![0].size).toBe(100);
});

it("a canceled placement cannot grant an invitation to the next resident",async()=>{
  const {cast,edit}=level([]);
  const step={do:"place",who:"dog",x:5,z:0,mode:"follow"};
  await edit(step,{do:"remove",character:1});
  expect(cast.followed(1)).toBe(false);
});

it("plans around a gate through its intermediate slide and turn, regardless of the visitor's local animation",async()=>{
  const {chrLand}=await import("../src/character-level-route.js");
  const {f}=level();
  const door={...site("Gate"),x:4000,y:1100,z:0};
  door.track={...door.track!,dy:0,dx:5000,keys:[{at:50,dx:0,dy:0,dz:3000,turn:90}]};
  f.recipe().studio!.effects=[door];
  const {clear}=chrLand(f as any,dormant);
  expect(clear(4,1.5,0)).toBeNull();
  expect(clear(4,3.75,0)).toBeNull();
  expect(clear(4,3.75,3)).toBe(3);
  expect(clear(10,8,0)).toBe(0);
});

it("a pure invitation is reversible without saving, and a duplicate does not eat Redo",async()=>{
  const {t,cast,edit}=level();
  const original=t.page.recipe();
  await edit({do:"change",character:1,mode:"follow"});
  expect(t.page.recipe()).toBe(original);
  t.undo();
  expect(cast.followed(1)).toBe(false);
  t.redo();
  expect(cast.followed(1)).toBe(true);
  await edit({do:"change",character:1,size:125});
  t.undo();
  await edit({do:"change",character:1,mode:"follow"});
  t.redo();
  expect(t.state().cast![0].size).toBe(125);
});

it("a queued retry cannot remove the same number from another world",async()=>{
  const {CHANGED}=await import("../src/landing.js");
  const {t,f,edit}=level();
  const take=t.page.take;
  t.page.take=async()=>{
    t.page.take=take;
    t.open(nextRecipe(17,[{...dormant,who:"spider"}]));
    f.gameSession++;
    return CHANGED;
  };
  const reply=await edit({do:"remove",character:1});
  expect({ok:reply.ok,left:t.state().cast?.[0]?.who}).toEqual({ok:false,left:"spider"});
});

it("a headless Workshop forgets invitations on opening another level",async()=>{
  const t=made(nextRecipe(7,[dormant]));
  const reply=await t.run("cast",{id:"follow",steps:[{do:"change",character:1,mode:"follow"}]});
  expect(reply.characters).toMatchObject([{mode:"follow"}]);
  t.open(nextRecipe(8,[{...dormant,who:"spider"}]));
  expect((await t.run("characters")).characters).toMatchObject([{who:"spider",mode:"stay"}]);
});

it("a ring is rebuilt when the same character is reselected before the next frame",async()=>{
  vi.spyOn(ChrLevelRender.prototype,"browse").mockImplementation(()=>{});
  worker();
  const {f,press,cast}=level([{...dormant,mode:"roam"}]);
  const points=()=>f.group.children.find((g:any)=>g.name==="Character ring")?.geometry.getAttribute("position")?.count??0;
  await press("open");await press("pick-0");
  await vi.waitFor(()=>{cast.update(.02);expect(points()).toBeGreaterThan(0);});
  cast.close();
  await press("open");await press("pick-0");
  cast.update(.02);
  expect(points()).toBeGreaterThan(0);
});

it("a successful callback without a layout swap must not issue a character or a number",async()=>{
  const {t,edit}=level([]);
  const take=t.page.take;
  t.page.take=async()=>undefined;
  const step={do:"place",who:"wolf",x:4,z:0};
  expect(await edit(step)).toMatchObject({ok:false});
  t.page.take=take;
  expect(await edit(step)).toMatchObject({ids:[1]});
});

it("the same path cannot use a lift at two different heights",async()=>{
  const {chrLand}=await import("../src/character-level-route.js");
  const {f}=level();
  f.recipe().studio!.effects=[{...site("Lift"),x:5000,y:0,z:0}];
  for(const liftTop of [.1,3.1]){
    f.footing=(_r,_x,_z,top)=>liftTop<=top?liftTop:0;
    expect(chrLand(f as any,dormant).clear(5,0,0)).toBeNull();
  }
});

it("a job that cancels its only placement cannot expose a handle for a different future figure",async()=>{
  const {edit}=level([]);
  const canceled=await edit({do:"place",who:"dog",x:5,z:0},{do:"remove",character:1});
  expect(canceled.ok).toBe(true);
  const replacement=await edit({do:"place",who:"spider",x:5,z:0});
  expect(replacement.ok).toBe(true);
  expect(canceled.ids).not.toContain((replacement.ids as number[])[0]);
});
