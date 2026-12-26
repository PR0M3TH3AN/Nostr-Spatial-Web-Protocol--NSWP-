import {afterEach,expect,it,vi} from "vitest";
import {memory} from "./device-memory.js";
import {open} from "./worlds-page.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {newLandscape} from "../src/new-landscape.js";
import type { ModelRequest } from "../src/new-world-view.js";

afterEach(()=>vi.unstubAllGlobals());
async function begin(edited=false){
  vi.stubGlobal("localStorage",memory().store);
  const initial=newRecipe(1);
  initial.terrain.heightMm=0;
  if(edited)initial.edits=[{op:"add",id:1,radiusMm:500,pointsMm:[[0,4000,0]]}];
  const page=await open(initial,true);
  expect(await page.until(()=>!!page.label("fg-flat"))).toBe(true);
  const jobs:{job:ModelRequest;reply:(data:unknown)=>void}[]=[];
  vi.stubGlobal("ImageData",class {});
  vi.stubGlobal("Worker",class {
    onmessage!:(e:unknown)=>void;
    postMessage({model}:{model:ModelRequest}){
      const reply=this.onmessage;
      if(model)jobs.push({job:structuredClone(model),reply:data=>reply({data})});
      else queueMicrotask(()=>(this as any).onerror?.());
    }
    terminate(){}
  });
  await page.press("fg-flat");
  await page.press("fg-terrain-flat");
  const frame={pixels:new Uint8ClampedArray(4),width:1,height:1,min:4000,max:4000};
  function finish(){
    jobs.at(-1)!.reply({frame});
    const {job,reply}=jobs.at(-1)!;
    expect(job.quality).toBe("final");
    const recipe=newLandscape(...job.settings);
    reply({frame,recipe});
    return recipe;
  }
  return {page,jobs,finish,frame};
}

it("drops old previews, retries failure and opens exactly the pictured recipe once",async()=>{
  const {page,jobs,finish,frame}=await begin();
  const load=vi.spyOn(page.f,"load");
  await page.press("fg-seed","123");
  await page.press("fg-seed","0");
  jobs[0].reply({frame,recipe:newRecipe(123)});
  expect(page.label("fg-new")).toBe("");
  expect(jobs[1].job.settings[0]).toBe(0);
  jobs[1].reply(null);
  expect(page.label("fg-landscape-details")).toMatch(/unavailable/);
  await page.press("fg-preview-retry");
  const recipe=finish();
  expect(page.label("fg-new")).toBe("Create world");
  await Promise.all([page.press("fg-new"),page.press("fg-new")]);
  expect(load).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0][0]).toBe(recipe);
},30000);

it("holds creation while the open world needs saving and remembers ten seeds",async()=>{
  const {page,jobs,finish,frame}=await begin(true);
  const before=page.root();
  for(let i=1;i<=12;i++)await page.press("fg-seed",String(i));
  for(let i=0;i<10;i++)await page.press("fg-seed-back");
  expect(page.label("fg-seed-back")).toBe("");
  jobs[0].reply({frame});
  expect(jobs.at(-1)!.job.settings[0]).toBe(2);
  finish();
  expect(page.label("fg-save-first")).toBe("Save first");
  await page.press("fg-new");
  expect(page.root()).toBe(before);
  await page.press("fg-save-first");
  expect(await page.until(()=>!!page.label("fg-new"),3000),page.warned.join()).toBe(true);
  expect(page.root()).toBe(before);
  await page.press("fg-worlds-home");
  expect(page.label("fg-tile-0")).toBeTruthy();
},30000);

it("can show a new draft during an older full pass and ignores the late final",async()=>{
  const {page,jobs,frame}=await begin();
  jobs[0].reply({frame});
  expect(jobs[1].job.quality).toBe("final");
  await page.press("fg-world-size","2");
  expect(jobs[2].job.quality).toBe("draft");
  jobs[2].reply({frame});
  jobs[1].reply({frame,recipe:newRecipe(7)});
  expect(page.label("fg-new")).toBe("");
  expect(jobs[3].job.settings[1]).toBe(640);
  jobs[3].reply({frame,recipe:newLandscape(...jobs[3].job.settings)});
  await page.press("fg-new");
  expect(page.f.recipe().boundsMm[3]).toBe(320000);
},30000);

it("does not silently substitute the last valid seed when a typed seed is out of range",async()=>{
  const {page,finish}=await begin();
  const before=page.root();
  finish();
  await page.press("fg-seed","4294967296");
  expect(page.label("fg-seed-issue")).toContain("4294967295");
  expect(page.label("fg-copy-seed")).toBe("");
  expect(page.label("fg-new")).toBe("");
  await page.press("fg-new");
  expect(page.root()).toBe(before);
  await page.press("fg-seed","4294967295");
  expect(finish().seed).toBe(4294967295);
  expect(page.label("fg-seed-issue")).toBe("");
  expect(page.label("fg-new")).toBe("Create world");
});

it("resumes the picture gallery after returning during an unfinished draft",async()=>{
  const {page,jobs,frame}=await begin();
  const {newWorldView}=await import("../src/new-world-view.js");
  const view=newWorldView(()=>{});
  try{
    view.show([9,64,"moor"],30,45);
    const draft=jobs.at(-1)!;
    view.tile([73,64,"alpine"]);
    view.show([10,64,"moor"],30,45);
    view.tile([73,64,"valley"]);
    draft.reply({frame});
    const current=jobs.at(-1)!;
    expect(current.job.settings[0]).toBe(10);
    current.reply({frame});
    const tile=jobs.at(-1)!;
    expect(tile.job.quality).toBe("tile");
    expect(tile.job.settings[2]).toBe("valley");
    tile.reply({frame});
  }finally{
    view.close();
    await page.press("fg-worlds-home");
  }
});
