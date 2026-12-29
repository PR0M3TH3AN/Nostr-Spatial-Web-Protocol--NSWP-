// node trials/speed-forge.mjs <quest-tour dist> <out> desk|headset
// Compare the same build settings before/after. Keep timing and instrumented runs separate.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, out, mode] = process.argv.slice(2);
assert.ok(dist && out && ["desk","headset"].includes(mode));
mkdirSync(out, {recursive:true});
const results = {mode, errors:[], stops:{}};
const save = () => writeFileSync(join(out,"speed-"+mode+".json"),JSON.stringify(results,null,2));
setTimeout(()=>{ results.errors.push("Time limit"); save(); process.exit(2); },195000).unref();
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(), ...GRAPHICS,"--mute-audio"]});
try {
  const ctx = await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:850}});
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  if(mode==="headset") await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page = await ctx.newPage();
  page.setDefaultTimeout(50000);
  page.on("pageerror",e=>results.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")results.errors.push(m.text());});
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("HeapProfiler.enable");
  await page.goto(origin+"/?tour=guard&extras=off");

  async function sample(stop) {
    await page.waitForFunction(id=>window.__nswpTest?.state["forge-ready"] &&
      window.__nswpTest.state["forge-tour"]===id && window.__forge.theForge().ready,stop);
    if(mode==="headset"){
      await page.evaluate(()=>{
        window.__xr.position.set(0,1.6,0);
        const t=window.__nswpTest;
        if(t.state.xr!=="presenting")t.controls.run("vr");
      });
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await page.waitForFunction(()=>!window.__forge.theForge().settling);
    await page.evaluate(()=>window.__forge.theForge().frameBudget.hold());
    await page.waitForTimeout(2500);
    await page.screenshot({path:join(out,mode+"-"+stop+".png")});
    const result=results.stops[stop]=await page.evaluate(async()=>{
      const f=window.__forge.theForge(), frames=[];
      if(f.sceneFrame)throw Error("Another measurement is active");
      let gpuMedianMs;
      try {
        f.sceneFrame=(at,draws,triangles,work)=>frames.push({at,draws,triangles,work});
        await new Promise(done=>setTimeout(done,4000));
        gpuMedianMs=f.testClock.gpu.take();
      } finally { f.sceneFrame=undefined; f.testClock.gpu.stop(); }
      if(!frames.length)throw Error("No main render");
      const work=frames.map(frame=>frame.work).filter(Number.isFinite).sort((a,b)=>a-b);
      if(!work.length)throw Error("No measured frame work");
      return {frames,gpuMedianMs,workMedianMs:work[Math.floor(work.length/2)],
        workP95Ms:work[Math.floor(.95*work.length)],over50ms:work.filter(t=>t>50).length,
        particles:f.fx.batch.live,level:f.frameBudget.level,programs:f.renderer.info.programs?.length};
    });
    // Count the specific repeated operations separately from timing and CDP.
    result.operations=await page.evaluate(async()=>{
      const f=window.__forge.theForge(), b=f.blockout, counts={}, undo=[];
      let floorDepth=0;
      function wrap(target, key, label) {
        const original=target[key], own=Object.hasOwn(target,key);
        counts[label]=0;
        target[key]=function(...args) {
          counts[label]++;
          if(key!=="floor")return original.apply(this,args);
          floorDepth++;
          try {return original.apply(this,args);} finally {floorDepth--;}
        };
        undo.push(()=>{if(own)target[key]=original;else delete target[key];});
      }
      try {
        wrap(f.testClock,"frameStart","frames");
        wrap(f,"recipe","recipeReads");
        wrap(f,"sample","fieldQueries");
        wrap(b,"floor","floorCalls");
        wrap(Object.getPrototypeOf(f.localEye),"copy","vectorCopies");
        wrap(Object.getPrototypeOf(f.fx.batch.eyes[0].volume.planes[0]),"distanceToPoint","planeDistances");
        counts.floorBounds=0;
        for (const group of b.ranges) {
          const descriptor=Object.getOwnPropertyDescriptor(group,"bounds");
          Object.defineProperty(group,"bounds",{configurable:true,get(){
            if(floorDepth)counts.floorBounds++;
            return descriptor.value;
          }});
          undo.push(()=>Object.defineProperty(group,"bounds",descriptor));
        }
        const recipe=f.recipe(), read=f.reader(recipe);
        counts.fieldEvaluations=0;
        f.readers.set(recipe,new Proxy(read,{apply(target, receiver, args) {
          counts.fieldEvaluations++;
          return Reflect.apply(target,receiver,args);
        }}));
        undo.push(()=>f.readers.set(recipe,read));
        // A fresh reader identity starts cold. Discard that interval.
        await new Promise(done=>setTimeout(done,1000));
        for(const key in counts)counts[key]=0;
        await new Promise(done=>setTimeout(done,3000));
        if(!counts.frames)throw Error("No update during operations sample");
        for(const key in counts)if(key!=="frames")counts[key]/=counts.frames;
        return counts;
      } finally {for(const restore of undo.reverse())restore();}
    });
    // V8 coverage records all invoked page functions, including unnamed and
    // minified ones by script offset. Allocation sampling is approximate.
    await cdp.send("HeapProfiler.startSampling",{samplingInterval:1024,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
    await cdp.send("Profiler.startPreciseCoverage",{callCount:true,detailed:false});
    const n=await page.evaluate(async()=>{
      const f=window.__forge.theForge(),clock=f.testClock, original=clock.frameStart;
      let count=0;
      clock.frameStart=function(...a){count++;return original.apply(this,a);};
      try {await new Promise(done=>setTimeout(done,3500));}
      finally {clock.frameStart=original;}
      return count;
    });
    const {result:coverage}=await cdp.send("Profiler.takePreciseCoverage");
    await cdp.send("Profiler.stopPreciseCoverage");
    const {profile}=await cdp.send("HeapProfiler.stopSampling");
    assert.ok(n>0);
    result.sampleFrames=n;
    result.calls=coverage.filter(s=>s.url.startsWith(origin)).flatMap(s=>s.functions.filter(f=>f.ranges[0].count)
      .map(f=>({url:s.url,name:f.functionName,offset:f.ranges[0].startOffset,perFrame:f.ranges[0].count/n}))).sort((a,b)=>b.perFrame-a.perFrame);
    result.bytes=[];
    function collect(node) {
      const {url,functionName,lineNumber,columnNumber}=node.callFrame;
      if(node.selfSize && url.startsWith(origin))result.bytes.push({url,functionName,lineNumber,columnNumber,perFrame:node.selfSize/n});
      for(const child of node.children??[])collect(child);
    }
    collect(profile.head);
    result.bytes.sort((a,b)=>b.perFrame-a.perFrame);
    await page.evaluate(()=>window.__forge.theForge().frameBudget.release());
    assert.ok(result.calls.length);
    save();
  }
  await sample("guard");
  if(mode==="headset") {
    await page.evaluate(()=>{
      const left=window.__xr.controllers.left;
      left.position.set(.17,1.24,-.43);
      left.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:my-worlds");
    });
    await page.waitForFunction(()=>window.__nswpTest.console.sheet.whereIs("All tour stops"));
    assert.ok(await page.evaluate(()=>window.__nswpTest.console.pressLabelled("All tour stops")));
  } else {
    await page.getByRole("navigation",{name:"Quest tour"}).locator("[data-id=fg-tour-worlds]").click();
    await page.getByRole("button",{name:/All tour stops/}).click();
  }
  // The destination can be below the fold. Use the same action as its row.
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(
    s=>s.items.some(i=>i.id==="fg-visit-bellwater640")));
  assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fg-visit-bellwater640")));
  await page.waitForURL(u=>u.search==="?tour=bellwater640");
  await sample("bellwater640");
  assert.deepEqual(results.errors,[]);
} catch(e) {
  results.errors.push(String(e));
  throw e;
} finally {
  save();
  await browser.close();
}
