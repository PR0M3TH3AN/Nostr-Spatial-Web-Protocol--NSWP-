import {expect,it} from "vitest";
import {effectLines,effectOrder} from "../src/x10-effects-test.js";

it("compares lighting to the same flame and honors reduced motion",()=>{
  expect(effectOrder(false).flat()).not.toContain("flash");
  expect(effectOrder(false).flat()).not.toContain("flame");
  expect(effectOrder(true)[0]).toEqual(expect.arrayContaining(["normal","dry","steam","hard","unlit","flash","flame"]));
  expect(effectOrder(true)[1]).toEqual(["pane","flat","pane","openings","pane","broken","pane","aimed","shootGlass","aimed"]);
  expect(effectOrder(false).flat()).not.toContain("shootGlass");
  expect(effectOrder(false).flat()).not.toContain("firing");
  expect(effectOrder(false).flat()).toEqual(expect.arrayContaining(["held","beam","laser"]));
  const turns=effectOrder(true).flat().map(name=>{
    const ms=({dry:9,flame:15,flash:25,broken:28,pane:20} as Record<string,number>)[name]??10;
    return {name,seconds:ms/10,frames:100,longestMs:ms*2,gpuMs:null,MHz:null,readings:0,cpuMs:null,draws:null,triangles:null,programs:null};
  });
  expect(effectLines(turns)).toHaveLength(14);
  expect(effectLines(turns)).toContain("Shoot glass · 100.0 fps · 0.0 ms · worst 20 vs 20 ms");
  expect(effectLines(turns)).toContain("Wet floor · +1.0 ms · worst 20 vs 18 ms");
  expect(effectLines(turns)).toContain("Light + shadows · +10.0 ms · worst 50 vs 30 ms");
  expect(effectLines(turns)).toContain("Breaking glass · +8.0 ms · worst 56 vs 40 ms");
  expect(effectLines(turns.filter(t=>t.name==="flash"))).toEqual([]);
});

import {MeasuredRun,type CostPage} from "../src/room-costs.js";
it("counts the first event stall and the new program instead of timing a later retry",async()=>{
  let frame:Parameters<CostPage["listen"]>[0],programs=2;
  const page:CostPage={listen:fn=>{frame=fn;},hold(){},inXR:()=>false,picture:()=>"same",seen:()=>true,
    programs:()=>programs,graphics:()=>null,load:()=>undefined,interruptions:()=>0};
  const test=new MeasuredRun<"burst">({ready:()=>true,inPlace:()=>true,lend(){},away(){},measuringEvent:name=>name==="burst"},
    page,["burst"],()=>{},{settleMs:1,countMs:100,warmMs:1},()=>["full"],true);
  const done=test.start();
  for(let n=0;n<20&&!test.countingFrames;n++)frame!(10*n,10,100,3);
  expect(test.countingFrames).toBe(true);
  programs=5;frame!(620,10,100,3);
  const results=await done;
  expect(results.turns).toHaveLength(1);
  expect(results.turns[0]!.longestMs).toBeGreaterThan(400);
  expect(results.turns[0]!.programs).toBe(5);
});

import { effectTable } from "../src/effect-report.js";
it("reports aggregate timing only and keeps glass latency on the shot",()=>{
  const turn={frames:288,seconds:4,longestMs:18.22,gpuMs:null,MHz:null,readings:0,cpuMs:6.3,draws:101,triangles:1200,programs:85};
  const group=effectTable(true,[{...turn,name:"aimed"},{...turn,name:"shootGlass"}],41.35);
  expect(group.suite).toBe("x10-window");
  expect(group.rows[0]!.at(-1)).toBeNull();
  expect(group.rows[1]).toEqual(["shoot-glass",7200,288,400000,1822,630,null,101,1200,85,4135]);
  expect(group.rows[1]).toHaveLength(group.columns.length+1);
});
