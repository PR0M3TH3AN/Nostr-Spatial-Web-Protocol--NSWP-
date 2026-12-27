import {model} from "../src/landscape-model.js";
import type { ModelRequest, ModelReply } from "../src/new-world-view.js";
import { expect,it,vi } from "vitest";
import { checkArrival, entrance } from "../src/entities.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { heightLimit,newLandscape } from "../src/new-landscape.js";
import { identityCurve } from "../src/voxel/elevation-curve.js";
import { hillsHeight, fieldAt } from "../src/voxel/field.js";
import { checked } from "../src/library.js";
import { recipeText } from "../src/voxel/recipe.js";

it("places an entrance on dry ground without changing the seeded terrain",()=>{
  const seed=2654435761;
  const original=landscapeWorld(seed,64,"islands");
  const r=newLandscape(seed,64,"islands");
  expect(r.terrain).toEqual(original.terrain);
  const h=(x:number,z:number)=>hillsHeight(r,x,z);
  const test=checkArrival(entrance(r.studio?.entities),{
    height:h,water:()=>r.studio!.sea!,clear:(x,y,z)=>fieldAt(r,x,y+1600,z)>0,
  });
  expect(test.ok).toBe(true);
  expect(checked(JSON.parse(recipeText(r)))).toEqual(r);
  expect(original.studio!.entities).toBeUndefined();
});

it("fits the curve inside the small map and leaves a large map alone",()=>{
  expect(heightLimit(64,200)).toBe(82);
  const opts={erosion:0,vegetation:false,rivers:false,curve:{...identityCurve(),scale:200,terraces:8}};
  const r=newLandscape(Math.imul(10,2654435761)>>>0,64,"alpine",150,20,opts);
  expect(r.terrain.heightMm*2+4000).toBeLessThan(23750);
  expect(newLandscape(73,640,"alpine",150,20,opts).terrain.heightMm).toBe(180000);
  expect(()=>newLandscape(73,64,"islands",100,60,{...opts,sea:24000})).toThrow(/Lower the sea/);
});

it("keeps rolling terrain and finds room for all eight on a slope",()=>{
  const seed=Math.imul(6,2654435761)>>>0;
  const r=newLandscape(seed,64,"rolling");
  expect(r.terrain).toEqual(landscapeWorld(seed,64,"rolling").terrain);
  expect(checkArrival(entrance(r.studio?.entities),{
    height:(x,z)=>hillsHeight(r,x,z),water:()=>-Infinity,clear:()=>true,
  }).ok).toBe(true);
});

it("projects the actual ground from two directions without editing it",()=>{
  const r=newLandscape(73,64,"volcano");
  const saved=recipeText(r),a=model(r,32,38,260,64),b=model(r,132,38,260,64);
  expect(a.pixels.some(n=>n===255)).toBe(true);
  expect(a.pixels.some((n,i)=>n!==b.pixels[i])).toBe(true);
  expect(a.min).toBeLessThan(4000);
  expect(a.max).toBeGreaterThan(4000);
  expect(recipeText(r)).toBe(saved);
});

it("fits the last visitor on the terraced island at survey index 17",()=>{
  const r=newLandscape(2175734977,64,"islands",100,100,{erosion:0,rivers:true,vegetation:true,
    sea:4000,curve:{...identityCurve(),scale:200,terraces:8}});
  const result=checkArrival(entrance(r.studio?.entities),{
    height:(x,z)=>hillsHeight(r,x,z),water:()=>4000,clear:()=>true,
  });
  expect(result.ok).toBe(true);
});

it("returns the recipe the worker drew, including erosion, streams, plants and a custom curve",async()=>{
  const replies:ModelReply[]=[];
  const worker={
    onmessage:undefined as undefined|((e:{data:{model:ModelRequest}})=>Promise<void>),
    postMessage:(reply:ModelReply,opts?:StructuredSerializeOptions)=>replies.push(structuredClone(reply,opts)),
  };
  vi.stubGlobal("self",worker);
  try{
    await import("../src/world-preview-worker.js");
    const settings:ModelRequest["settings"]=[73,64,"valley",110,64,{erosion:60,rivers:true,vegetation:true,
      sea:4000,curve:{...identityCurve(),scale:115}}];
    const request=(quality:ModelRequest["quality"],turn=32)=>worker.onmessage!({data:{model:{settings,quality,turn,tilt:38}}});
    await request("draft");
    expect(replies[0].frame?.width).toBe(360);
    expect(replies[0].recipe).toBeUndefined();
    await request("final");
    const full=replies[1],expected=newLandscape(...settings);
    expect(full.error).toBeUndefined();
    expect(recipeText(full.recipe!)).toBe(recipeText(expected));
    const pixels=model(expected,32,38,840,128).pixels;
    expect(pixels.every((v,i)=>full.frame!.pixels[i]===v)).toBe(true);
    await request("rotate",90);
    expect(recipeText(replies[2].recipe!)).toBe(recipeText(expected));
    expect(pixels.some((v,i)=>replies[2].frame!.pixels[i]!==v)).toBe(true);
    settings[5]!.sea=24000;
    await request("final");
    expect(replies[3].error).toContain("Lower the sea");
    expect(replies[3].recipe).toBeUndefined();
  }finally{vi.unstubAllGlobals();}
},30000);
