import { describe, expect, it } from "vitest";
import { HeadsetClock, type CostPage } from "../src/room-costs.js";
import { copyTime, engineEntry, focusSummary, summary, measureEngine, probeEngine, type EngineAPI } from "../src/x10-engine.js";
import { enginePiece, engineStep, type EnginePath, type EngineStep } from "../src/x10-engine-body.js";

const reply = (level = 0, copyTrial = false, backendPath: EnginePath = "angle-gles") => ({
  backendPath, copyTrial, route: "base", width: 1680, height: 1760, samples: 4, resolve: "inPlace",
  foveation: level, foveationDriver: level || null, foveationWhy: level ? 0 : null,
  foveationTest: 100, pointTest: 100, stale: 0, interrupted: 0, seconds: 17, gpuMs: 3030, gpuMHz: 640,
  pictures: 39, targetReturns: 20, flushBetween: 4, depthBeforeBreak: 1, splitPictures: 21,
});
const head = { run:"1".repeat(32), build:"2".repeat(32), hz:72, session:"xr", lamps:"finished",
  backendPath:"angle-gles", ran:{browser:"bitbrowser", browserVersion:"1.5", engineVersion:150, browserBuild:"2026-12-30-example",
  device:"quest_3s", deviceFrom:null, os:null, kit:"0.188.0", day:"2026-12-30"} } as const;
const turn = {name:"full",frames:450,seconds:16,longestMs:94,cpuMs:12,gpuMs:30,MHz:640,readings:15,draws:78,triangles:125000,programs:190};
describe("X10 new engine", () => {
  it("requires both capabilities and the new engine's affirmative response", async () => {
    const api = {can:()=>true,testSofterEdges:()=>true,gpuTime:async()=>reply()};
    expect(await probeEngine(undefined)).toBeUndefined();
    expect(await probeEngine({...api,can:()=>false})).toBeUndefined();
    for (const bad of [{backendPath:"software"},{copyTrial:undefined},{foveationWhy:undefined},{pictures:undefined}])
      expect(await probeEngine({...api,gpuTime:async()=>({...reply(),...bad})})).toBeUndefined();
    expect(await probeEngine(api)).toBe("angle-gles");
  });
  it("requires driver confirmation, keeps refusals and excludes invalid counters", () => {
    expect(engineStep(2,reply(4),turn,true).accepted).toBe(true);
    for(const bad of [{foveationDriver:null},{foveationWhy:null},{foveationWhy:64},{foveationWhy:256+2048},{foveationWhy:1024},{foveationWhy:32768},{foveation:"refused"},{foveationDriver:3},{copyTrial:true}])
      expect(engineStep(2,{...reply(4),...bad},turn,true).accepted).toBe(false);
    expect(engineStep(3,{...reply(5),splitPictures:2},turn,true)).toMatchObject({pictures:null,targetReturns:null});
    // No scaled tiles, or no answer to a question beforehand: the driver took the strength all the same.
    for(const foveationWhy of [2,4,8,16+4,32+2048])
      expect(engineStep(2,{...reply(4),foveationWhy},turn,true).accepted).toBe(true);
    expect(engineStep(10,reply(),turn,true).accepted).toBe(false);
    expect(engineStep(3,reply(5),turn,false).accepted).toBe(false);
  });
  it("bounds all pieces and keeps a single fixed-word answer separate", () => {
    const levels=[0,3,4,5,0,5,4,3,0,0,0,0,0];
    const steps=levels.map((level,i)=>engineStep(i,{...reply(level,i===10||i===11),url:"PRIVATE",foveationWhy:65535},turn,true));
    const bodies=[0,3,6,9].map(i=>enginePiece(head,i,steps.slice(i,i+(i===9?4:3))));
    bodies.push(enginePiece(head,13,[],"little"));
    for(const b of bodies) {
      expect(b).toMatchObject({v:18,run:head.run,map:"x10-control",backendPath:"angle-gles"});
      expect(JSON.stringify(b)).not.toContain("PRIVATE");
      expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeLessThan(4096);
    }
    expect(new Set(bodies.map(b=>b!.nonce)).size).toBe(5);
    expect(enginePiece(head,0,steps.slice(0,2))).toBeUndefined();
    expect(enginePiece({...head,backendPath:"angle-vulkan"},13,[],"none")).toBeUndefined();
    expect(enginePiece(head,13,[],"other" as "none")).toBeUndefined();
  });
  it("keeps the piece when one step has no numbers to give", () => {
    const steps=[0,3,4].map((level,i)=>engineStep(i,reply(level),i===1?{...turn,longestMs:9000}:turn,true));
    expect(steps[1]).toMatchObject({accepted:false,counted:null});
    expect(enginePiece(head,0,steps)?.steps.map(s=>s.accepted)).toEqual([true,false,true]);
  });
  it("excludes copy transition seconds and refuses a clock change in the kept readings", () => {
    const readings=Array.from({length:19},(_,i)=>({gpuMs:i<2||i===18?5000:3000+i,gpuMHz:640}));
    const r={...reply(),seconds:19,readings};
    expect(copyTime(r)).toBe(3009.5);
    expect(copyTime({...r,seconds:18})).toBeNull();
    expect(copyTime({...r,readings:readings.slice(0,15),seconds:15})).toBeNull();
    readings[8]!.gpuMHz=490;
    expect(copyTime(r)).toBeNull();
  });
  it("never credits an inconsistent Off, incomplete picture or changed middle view", () => {
    expect(engineStep(0,{...reply(),foveationDriver:3},turn,true).accepted).toBe(false);
    const steps=[0,3,4,5,0,5,4,3,0,0,0,0,0].map((level,i)=>{
      const b=i===10||i===11;
      return engineStep(i,reply(level,b),{...turn,gpuMs:b?25:30,readings:i>=9?19:15},true);
    });
    expect(summary(steps).join(" ")).toContain("5.0 ms");
    steps[4]=engineStep(4,reply(),{...turn,triangles:70000},true);
    expect(summary(steps).join(" ")).toContain("Off views differed");
    steps[12]=engineStep(12,reply(),turn,true);
    expect(summary(steps).join(" ")).not.toContain("5.0 ms");
    steps[12]=engineStep(12,{...reply(),height:null},{...turn,readings:19},true);
    expect(summary(steps).join(" ")).not.toContain("5.0 ms");
    expect(enginePiece(head,0,Array(3))).toBeUndefined();
  });
  for (const path of ["angle-gles","angle-vulkan"] as const)
    it("uses the fixed order, continues after a refusal and repeats only a spoiled call on "+path, async () => {
      let level = 0, visible = true, interrupts=0, now=performance.now(), draw: Parameters<CostPage["listen"]>[0];
      const calls:number[][]=[], settings:(number|null)[]=[], received:number[]=[];
      const page:CostPage={inXR:()=>true,picture:()=>"1680,1760,base",seen:()=>visible,interruptions:()=>interrupts,
        listen:f=>{draw=f;},hold(){},load:()=>undefined,graphics:()=>null,programs:()=>1};
      const api:EngineAPI={can:()=>true,testSofterEdges(l){settings.push(l);level=l??0;return l!==4;},
        async gpuTime(seconds,copy=false){calls.push([seconds,+copy]);return {...reply(level,copy,path),foveationDriver:level===5?0:level};}};
      const room={ready:()=>true,inPlace:()=>true,lend(){},away(){}};
      const run=measureEngine(page,room,api,path,new HeadsetClock(page,()=>{}),()=>{},(i,s)=>received.push(s.accepted?i:-i));
      run.start();
      let paused=false;
      for(let i=0;i<6000 && run.running;i++) {
        draw?.(now+=100,88,123000,11); await Promise.resolve(); await Promise.resolve();
        if(!paused && calls.length===2){
          paused=true; visible=false; interrupts++; draw?.(now+=100,88,123000,11);
          now+=180000; visible=true; interrupts++;
        }
      }
      expect(run.running).toBe(false);
      expect((await run.done).why).toBe("");
      expect(received).toEqual(path==="angle-gles"?[0,1,-2,-3,4,-5,-6,7,8,9,10,11,12]:[9,10,11,12]);
      expect(calls.filter(c=>c[0]===20).map(c=>c[1])).toEqual(path==="angle-gles"?[0,1,1,0]:[0,1,1,1,0]);
      expect(settings.at(-1)).toBeNull();
      expect(draw).toBeUndefined();
    });
});

describe("X10 local sharp-center comparison", () => {
  async function visit(level:6|7, refusal=false, cancel=false) {
    let now=performance.now(), draw:Parameters<CostPage["listen"]>[0], actual:number|null=null;
    const calls:number[]=[], rows:EngineStep[]=[];
    const page:CostPage={inXR:()=>true, picture:()=>"1680,1760,base", seen:()=>true, interruptions:()=>0,
      listen:f=>{draw=f;},hold(){},load:()=>undefined,graphics:()=>null,programs:()=>1};
    const api:EngineAPI={can:()=>true,testSofterEdges(l){if(refusal && l===level)return false;actual=l;return true;},
      async gpuTime(seconds,copy){expect(copy).toBe(false);calls.push(actual!);
        return {...reply(actual!),seconds,gpuMs:actual===5?2150:1920};}};
    const run=measureEngine(page,{ready:()=>true,inPlace:()=>true},api,"angle-gles",new HeadsetClock(page,()=>{}),
      ()=>{},(_,s)=>rows.push(s),false,level);
    run.start();
    for(let i=0;i<3000 && run.running;i++){
      draw?.(now+=50,80,100000,10);await Promise.resolve();await Promise.resolve();
      if(cancel && actual===level)run.stop();
    }
    expect(run.running).toBe(false);
    expect(actual).toBeNull();
    expect(draw).toBeUndefined();
    return {calls,rows,why:(await run.done).why};
  }
  for(const level of [6,7] as const) it("compares "+level+" with Strongest in both directions and restores the visitor's setting",async()=>{
    const {calls,rows,why}=await visit(level);
    expect(why).toBe("");
    expect(calls).toEqual([5,level,level,5]);
    expect(rows.every(s=>s.accepted)).toBe(true);
    expect(enginePiece(head,0,rows.slice(0,3))).toBeUndefined();
    expect(focusSummary(rows,level).join(" ")).toContain("2.3 ms");
    expect(focusSummary(rows,level===6?7:6).join(" ")).not.toContain("2.3 ms");
    rows[1]=engineStep(1,reply(5),turn,true,level);
    expect(rows[1].accepted).toBe(false);
    expect(focusSummary(rows,level).join(" ")).not.toContain("2.3 ms");
  });
  it("requires confirmation and comparable visits before claiming a gain",()=>{
    const rows=[5,6,6,5].map((l,i)=>engineStep(i,reply(l),{...turn,gpuMs:l===5?22:20},true,l as 5|6));
    expect(focusSummary(rows,6).join(" ")).toContain("Saved at least 2 ms");
    for (const patch of [{MHz:599},{draws:200},{triangles:90000},{readings:1},{gpuMs:18}]) {
      rows[2]=engineStep(2,reply(6),{...turn,gpuMs:20,...patch},true,6);
      expect(focusSummary(rows,6).join(" ")).not.toContain("Saved");
    }
    for (const patch of [{foveationDriver:5},{foveationWhy:512},{interrupted:2},{width:1000}]) {
      rows[2]=engineStep(2,{...reply(6),...patch},{...turn,gpuMs:20},true,6);
      expect(focusSummary(rows,6).join(" ")).not.toContain("Saved");
    }
    expect(engineStep(3,reply(6),turn,true).drawing.foveation).toBeNull();
  });
  it("stops on refusal and resets on cancellation",async()=>{
    const refused=await visit(6,true);
    expect(refused.why).toMatch(/refused/i);
    expect(refused.calls).toEqual([5]);
    expect((await visit(7,false,true)).why).toBe("Stopped.");
  });
});

describe("X10 explicit local engine diagnostic",()=>{
  it("allows a Chromium 159 BitBrowser without a legacy build tag only on the dedicated entry",()=>{
    const ran={...head.ran,engineVersion:159,browserBuild:null};
    const address={pathname:"/x10/",search:"?diagnostic=engine&pace=native&quality=reference",hash:"#diagnostics"};
    expect(engineEntry(address,ran)).toBe("local");
    for(const change of [{pathname:"/"},{hash:""},{search:""},{search:"?diagnostic=engine&diagnostic=engine"}])
      expect(engineEntry({...address,...change},ran)).toBeUndefined();
    expect(engineEntry({...address,search:""},{...ran,browserBuild:"2026-12-30-speed"})).toBe("legacy");
    expect(engineEntry(address,{...ran,browser:"other"})).toBeUndefined();
  });
  it("requires repeat wins, actual driver confirmation, unchanged work and both copy directions",()=>{
    const steps=[0,3,4,5,0,5,4,3,0,0,0,0,0].map((level,i)=>{
      const alt=i===10||i===11;
      return engineStep(i,reply(level,alt),{...turn,gpuMs:alt?25:level===3?22:30,readings:19},true);
    });
    const lines=()=>summary(steps).join(" ");
    expect(lines()).toContain("8.00 ms faster both ways");
    expect(lines()).toContain("Alternate copy setting");
    for(const patch of [{foveationWhy:32768},{foveationDriver:0},{interrupted:1},{width:1500}]){
      steps[7]=engineStep(7,{...reply(3),...patch},{...turn,gpuMs:22},true);
      expect(lines()).not.toContain("faster both ways");
    }
    steps[7]=engineStep(7,reply(3),{...turn,gpuMs:22,draws:400},true);
    expect(lines()).not.toContain("faster both ways");
    steps[11]=engineStep(11,reply(0,true),{...turn,gpuMs:30,readings:19},true);
    expect(lines()).not.toContain("Alternate copy setting");
    steps[11]=steps[9]!;
    expect(lines()).toContain("could not be confirmed");
  });
});
