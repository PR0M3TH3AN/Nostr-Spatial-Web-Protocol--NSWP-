import {afterEach,expect,it,vi} from "vitest";
// As in a build with --open-sky. Without the switch every world keeps the sky it has (deep-light.test.ts).
vi.hoisted(() => { (globalThis as { __openSkyTrial?: boolean }).__openSkyTrial = true; });
import {existsSync,readFileSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {hasChosenSky,skyFor} from "../src/open-sky.js";
import {studio,type Studio} from "../src/voxel/studio.js";
import {normalize,newRecipe,recipeText,stateRoot} from "../src/voxel/recipe.js";
import {noon} from "../src/environment.js";
import {castsShadows} from "../src/solar.js";
import {buildPage} from "./build-page.js";
import {AgentWorkshop} from "../src/workshop.js";
import {pages} from "./coop-pages.js";

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const day={minutes:860,clouds:20,scale:65,speed:20,haze:12,shadows:true};
const old=join(homedir(),"Documents/agent-docs/codex-handover-2026-12-30/engine-pieces-tools/old-wall.json");
const choices:Partial<Studio>[]=[{sky:0x637185},{fill:114},{sun:196},{azimuth:44},{elevation:51},
  {atmosphere:{...noon}},{atmosphere:{...noon,space:true}},{light:"soft"},{light:"bare"},
  {climate:{kind:"Rain",amount:0,sound:0,channel:0}}];

it("recognizes only the unchanged start and preserves each single choice",()=>{
  expect(hasChosenSky()).toBe(false);
  const s=studio();
  expect(hasChosenSky(s)).toBe(false);
  expect(skyFor(s,0)).toBe(s);
  expect(skyFor(s,1).atmosphere).toEqual(day);
  expect(skyFor(s,2).atmosphere?.minutes).toBe(990);
  for(const mode of [1,2] as const){
    expect(castsShadows(skyFor(s,mode))).toBe(true);
    for(const change of choices){
      const chosen={...studio(),...change};
      expect(hasChosenSky(chosen)).toBe(true);
      expect(skyFor(chosen,mode)).toBe(chosen);
    }
  }
});

it("keeps the bytes and roots of 200 synthetic saves through a display and reopen",async()=>{
  for(let n=0;n<200;n++){
    const s={...studio(),...n%4===0?choices[(n/4)%choices.length]:{},surface:n%2?"natural":"gray"};
    const r=normalize({...newRecipe(n+1),...n%5?{studio:s}:{}});
    const bytes=recipeText(r),root=await stateRoot(r);
    const reopened=normalize(JSON.parse(bytes));
    skyFor(reopened.studio??studio(),n%2?1:2);
    expect(recipeText(reopened)).toBe(bytes);
    expect(await stateRoot(reopened)).toBe(root);
  }
});
it.skipIf(!existsSync(old))("draws the handover wall with daylight without rewriting a byte",async()=>{
  const bytes=readFileSync(old,"utf8").trimEnd(),r=normalize(JSON.parse(bytes));
  const {f,b}=await buildPage(r);
  expect(b.atmosphere.reading().clouds).toBeGreaterThan(0);
  expect(recipeText(f.recipe())).toBe(bytes);
  expect(f.root).toBe(await stateRoot(r));
});

for(const bare of [true,false])it("shows the start and saves the visible sky on first edit, then undoes it, bare="+bare,async()=>{
  const r=normalize({...newRecipe(37),...bare?{}:{studio:studio()}});
  const {f,b,row}=await buildPage(r);
  const start=f.root,reading=b.atmosphere.reading();
  expect(reading.clouds).toBeGreaterThan(0);
  expect(row("fg-day-time").slider!.value()).toBe(860);
  expect(row("fg-day-bearing").slider!.value()).toBe(109);
  expect(f.recipe().studio?.atmosphere).toBeUndefined();
  await row("fg-day-time").act("901");
  expect(f.recipe().studio?.atmosphere).toEqual({...day,minutes:901});
  expect(f.recipe().studio?.azimuth).toBe(109);
  await f.undo();
  expect(f.root).toBe(start);
  expect(b.atmosphere.reading().sun).toEqual(reading.sun);
  expect(f.recipe().studio?.atmosphere).toBeUndefined();
  await f.redo();
  expect(row("fg-day-time").slider!.value()).toBe(901);
});

it("keeps non-sky edits implicit and makes the explicit flat choice stick",async()=>{
  const {f,row}=await buildPage();
  await f.change({...f.recipe().studio!,surface:"natural"});
  expect(hasChosenSky(f.recipe().studio)).toBe(false);
  await row("fg-day-toggle").act();
  expect(f.recipe().studio?.atmosphere).toBeUndefined();
  expect(hasChosenSky(f.recipe().studio)).toBe(true);
  await f.undo();
  expect(row("fg-day-time").slider!.value()).toBe(860);
});

it("the agent adjusts haze without moving the sun",async()=>{
  const {f}=await buildPage();
  const w=new AgentWorkshop(f.workshopPage()),tag=w.author({kind:"agent",name:"Helper"});
  const result=await w.run(tag,"sky",{id:"one",job:"weather",haze:25});
  expect(result,result.error).toMatchObject({ok:true});
  expect(f.recipe().studio).toMatchObject({azimuth:109,atmosphere:{...day,haze:25}});
  await f.undo();
  expect(f.recipe().studio?.atmosphere).toBeUndefined();
});

for(const legacy of [false,true])it("co-op uses the common sky without a world edit, older peer="+legacy,async()=>{
  const r=newRecipe(5),start=await stateRoot(r);
  const group=await pages(r,{heard:(_,v)=>{
    if(legacy&&v?.reads)v.reads=v.reads.filter((n:number)=>n!==1002&&n!==1003);
    return v;
  }});
  try{
    await group.agree();
    for(const p of group.builders){
      expect(p.f.root).toBe(start);
      expect(p.b.atmosphere.reading().clouds>0).toBe(!legacy);
      expect(p.row("fg-day-time").slider!.value()).toBe(legacy?720:860);
    }
    await group.guest.row("fg-day-time").act("810");
    await group.agree();
    for(const p of group.builders)expect(p.f.recipe().studio?.atmosphere).toEqual({...legacy?noon:day,minutes:810});
    await group.guest.f.undo();
    await group.agree();
    for(const p of group.builders){
      expect(p.f.recipe().studio?.atmosphere).toBeUndefined();
      expect(p.b.atmosphere.reading().clouds>0).toBe(!legacy);
    }
    group.close();
    expect(group.host.b.atmosphere.reading().clouds).toBeGreaterThan(0);
  }finally{group.close();}
});

it("co-op Undo leaves a later time set by another builder alone",async()=>{
  const group=await pages(newRecipe(9));
  try{
    await group.guest.row("fg-day-time").act("810");
    await group.agree();
    await group.host.row("fg-day-time").act("930");
    await group.agree();
    await group.guest.f.undo();
    await group.agree();
    for(const p of group.builders)expect(p.f.recipe().studio).toMatchObject({azimuth:109,atmosphere:{...day,minutes:930}});
  }finally{group.close();}
});
