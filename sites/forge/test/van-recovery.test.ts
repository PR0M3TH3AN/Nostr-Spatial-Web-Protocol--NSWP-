import {readFileSync} from "node:fs";
import {afterAll,afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {made} from "./workshop-page.js";
import {LocalReflection} from "../src/local-reflection.js";
import {VanLine} from "../src/van-line.js";
import {clearVans} from "../src/van-placement.js";

import {Landing,CHANGED} from "../src/landing.js";
vi.hoisted(()=>{
  vi.stubGlobal("__readSurveyVan",true);
  vi.stubGlobal("__surveyVan",true);
  vi.stubGlobal("Image",class {});
});

it("Undo while preparing a removal must not redirect it to a different van",async()=>{
  const t=made();
  t.page.ground=()=>0;
  for(const x of [-5,5])expect((await t.run("van",{id:"p"+x,do:"place",x,z:0})).ok).toBe(true);
  t.adam(s=>{s.vans!.shift();}); // only the east van is left
  expect(t.state().vans!.map(v=>v.x)).toEqual([5000]);
  const landing=new Landing({recipe:t.page.recipe} as any);
  const take=t.page.take;
  let first=true;
  t.page.take=async(s,...rest)=>{
    if(!first)return take(s,...rest);
    first=false;
    expect(s.vans).toBeUndefined();
    const prepared=landing.land(s,true);
    await landing.giveWay(async()=>t.undo()); // west van returns as number 1
    expect(await prepared).toBe(CHANGED);
    return CHANGED;
  };
  const reply=await t.run("van",{id:"remove-east",do:"remove",number:1});
  expect(first).toBe(false);
  expect({ok:reply.ok,remaining:t.state().vans?.map(v=>v.x)}).toEqual({ok:false,remaining:[-5000,5000]});
});
afterEach(()=>vi.useRealTimers());
afterAll(()=>vi.unstubAllGlobals());

function road(grade=0) {
  vi.stubGlobal("location",new URL("http://127.0.0.1/"));
  vi.stubGlobal("document",{baseURI:"http://127.0.0.1/"});
  const files=vi.fn((url:URL)=>{
    if(!url.pathname.startsWith("/survey-van/"))throw Error("unexpected path");
    return new Response(new Uint8Array(readFileSync(new URL(".."+url.pathname,import.meta.url))));
  });
  vi.stubGlobal("fetch",files);
  const warn=vi.fn(),soil=(_:number,z:number)=>Math.round(grade*z);
  const line=new VanLine(new T.Group(),new LocalReflection(),warn,soil);
  return {files,warn,line};
}

it.each([[0,0],[.10,0],[-.07,90],[.05,30]])("all four tires meet the road on grade %s at yaw %s",async (grade,yaw)=>{
  const t=made();
  t.page.ground=(_,z)=>Math.round(grade*z*1000)/1000;
  const result=await t.run("van",{id:"place",do:"place",x:0,z:0,yaw});
  expect(result.ok).toBe(true);
  const {line}=road(grade);
  try{
    const tick=()=>line.update(t.state().vans,new T.Vector3(0,1.6,4));
    await vi.waitFor(()=>{tick();expect(line.copies[0].level).toBe("near");},{timeout:5000});
    const mesh=line.copies[0].body!;
    mesh.updateWorldMatrix(true,false);
    const p=mesh.geometry.getAttribute("position"),q=new T.Vector3(),clearance=[Infinity,Infinity,Infinity,Infinity];
    for(let i=0;i<p.count;i++){
      q.fromBufferAttribute(p,i);
      if(Math.abs(Math.abs(q.x)-.72)>.15||Math.abs(Math.abs(q.z)-1.33)>.36)continue;
      const j=(q.x>0?2:0)+(q.z>0?1:0);
      q.applyMatrix4(mesh.matrixWorld);
      clearance[j]=Math.min(clearance[j],Math.round((q.y-grade*q.z)*1000));
    }
    // Wheel bottoms are authored 6 mm above a flat surface.
    expect(clearance.filter(mm=>Math.abs(mm)>20)).toEqual([]);
  }finally{line.dispose();}
});

it("a temporary failure should not leave invisible solid vans for the rest of a small map",async()=>{
  const {line,warn,files}=road();
  try{
    files.mockImplementationOnce(()=>new Response(null,{status:503}));
    const v={x:0,y:0,z:0,yaw:0},eye=new T.Vector3(0,1.6,26);
    line.update([v],eye);
    await vi.waitFor(()=>expect(warn).toHaveBeenCalledOnce());
    expect(line.copies[0].root.visible).toBe(false);
    vi.useFakeTimers();
    for(let i=0;i<60;i++){
      await vi.advanceTimersByTimeAsync(1000);
      line.update([v],eye);
    }
    vi.useRealTimers();
    // Turn the van, then add a second copy. Every file is available now.
    const vans=[{...v,yaw:15},{...v,x:5000}];
    line.update(vans,eye);
    expect(clearVans(vans,0,0,0,1.6)).toBe(false);
    await vi.waitFor(()=>{
      line.update(vans,eye);
      expect({requests:files.mock.calls.length,visible:line.copies.map(c=>c.root.visible)})
        .toEqual({requests:2,visible:[true,true]});
    });
  }finally{line.dispose();}
});

it("a queued change cannot silently select a new van after renumbering",async()=>{
  const t=made();
  t.page.ground=()=>0;
  for(const x of [-5,5])expect((await t.run("van",{id:"p"+x,do:"place",x,z:0})).ok).toBe(true);
  const delayed=t.run("van",{id:"west",do:"turn",number:1,yaw:90});
  t.adam(s=>{s.vans!.shift();});
  expect((await delayed).ok).toBe(false);
  expect(t.state().vans).toEqual([{x:5000,y:0,z:0,yaw:0}]);
});

it("a turn that rounds back to the same pose keeps Redo intact",async()=>{
  const t=made();
  t.page.ground=()=>0;
  await t.run("van",{id:"place",do:"place",x:0,z:0});
  await t.run("van",{id:"turn",do:"turn",yaw:30});
  t.undo();
  const take=vi.spyOn(t.page,"take");
  expect((await t.run("van",{id:"same",do:"turn",yaw:359.9})).ok).toBe(true);
  expect(take).not.toHaveBeenCalled();
  t.redo();
  expect(t.state().vans![0].yaw).toBe(30);
});

it("one brief close-up failure retries without dropping the far mesh or looping each frame",async()=>{
  const {line,warn,files}=road();
  try{
    const vans=[{x:0,y:0,z:0,yaw:20}],eye=new T.Vector3(0,1.6,4);
    const tick=()=>line.update(vans,eye);
    tick();
    await vi.waitFor(()=>expect(line.copies[0].level).toBe("far"));
    files.mockImplementationOnce(()=>new Response(null,{status:503}));
    tick();
    await vi.waitFor(()=>expect(warn).toHaveBeenCalledOnce());
    for(let i=0;i<150;i++)tick();
    expect(files).toHaveBeenCalledTimes(2);
    expect(line.copies[0].level).toBe("far");
    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(10000);
    tick();
    vi.useRealTimers();
    await vi.waitFor(()=>expect(line.copies[0].level).toBe("near"),{timeout:5000});
    expect(files).toHaveBeenCalledTimes(3);
  }finally{line.dispose();}
},10000);

it("rejects a raised corner on move without disturbing the parked van",async()=>{
  const t=made();
  t.page.ground=()=>0;
  await t.run("van",{id:"place",do:"place",x:0,z:0});
  const before=t.page.recipe();
  t.page.ground=(x,z)=>x>6&&z>0?.1:0;
  expect(await t.run("van",{id:"move",do:"move",x:6,z:0})).toMatchObject({ok:false,error:expect.stringMatching(/flatter/)});
  expect(t.page.recipe()).toBe(before);
});

it("backs off persistent failures, stops on departure and resets on return",async()=>{
  const {line,warn,files}=road();
  files.mockImplementation(()=>new Response(null,{status:503}));
  vi.useFakeTimers();
  try{
    const eye=new T.Vector3(0,1.6,4),tick=()=>line.update([{x:0,y:0,z:0,yaw:0}],eye);
    tick();
    await vi.advanceTimersByTimeAsync(1999);tick();
    expect(files).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);tick();
    await vi.advanceTimersByTimeAsync(3999);tick();
    expect(files).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    line.update(undefined,eye);
    await vi.advanceTimersByTimeAsync(90000);
    expect(files).toHaveBeenCalledTimes(2);
    tick();
    expect(files).toHaveBeenCalledTimes(3);
  }finally{line.dispose();}
});
