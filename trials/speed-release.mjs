// node trials/speed-release.mjs <dist> <out> desk|phone|headset
// Repeat with HISTORY=5000. PEER=1 measures the local receiver after validation
// on the same two short edits, without opening a room or contacting a peer.
import "tsx/esm";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
const { crowded } = await import("../sites/forge/src/crowded.ts");
const { applyEdit } = await import("../sites/forge/src/collaboration.ts");
const { normalize, recipeText, stateRoot } = await import("../sites/forge/src/voxel/recipe.ts");
const [dist,out,mode] = process.argv.slice(2);
assert.ok(dist && out && ["desk","phone","headset"].includes(mode));
mkdirSync(out,{recursive:true});
const world = crowded();
if (process.env.HISTORY === "5000") {
  while (world.edits.length < 5000) {
    const i = world.edits.length;
    world.edits.push({id:world.edits.at(-1).id+1,op:"add",radiusMm:500,
      pointsMm:[[-140000+(i%100)*2000,5000,25000+Math.floor(i/100)*2000]]});
  }
}
const peer = process.env.PEER==="1";
const made = normalize(world), history = made.edits.length, prefix = (peer?"receive-":"release-")+mode+"-"+history;
const results = {mode,history,peer,errors:[],runs:[]};
const save = () => writeFileSync(join(out,prefix+".json"), JSON.stringify(results,null,2));
setTimeout(()=>{results.errors.push("Time limit");save();process.exit(2);},195000).unref();
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const phone = mode==="phone";
  const ctx = await browser.newContext({serviceWorkers:"block",isMobile:phone,hasTouch:phone,
    viewport:phone ? {width:390,height:844} : {width:1280,height:800}});
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  if (mode==="headset") await headset(ctx);
  await serveForge(ctx,resolve(dist));
  await ctx.route(origin+"/made.json",route=>route.fulfill({json:made}));
  const page=await ctx.newPage();
  page.on("pageerror",error=>results.errors.push(error.message));
  page.on("console",m=>{if(m.type()==="error")results.errors.push(m.text());});
  page.setDefaultTimeout(60000);
  await page.goto(origin+"/?recipe=/made.json");
  await page.waitForFunction(n=>window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().strokes===n,history);
  if (mode==="headset") {
    await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.evaluate(()=>{const f=window.__forge.theForge();if(!f.view.active)f.toggleView(true);});
  const settle=()=>page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready && !f.unfinished && !f.settling && !window.__forge.adaptive().busy;
  });
  const before = await page.evaluate(()=>window.__forge.theForge().root);
  const lines = [["cold-river",81,-60,7,32],["wood",0,24,5,25],["river",81,-60,25,72],
    ["near",60,-60,1.5,1],["20m",80,-60,1.5,1]];
  for (const [label,x,z,radius,length] of peer ? lines.slice(-2) : lines) {
    await settle();
    await page.evaluate(({x,z,radius})=>{
      const f=window.__forge.theForge();
      const focus=radius===1.5 ? 60 : x;
      f.view.zoom(focus,f.reader(f.recipe()).top(focus*1000,z*1000)/1000,z,radius>10 ? .0034 : .012,[0,5,0]);
      f.setMode("add"); f.volume=false; f.radiusM=radius;
      Object.assign(f.profile,{core:35,height:radius>10?22000:1500,noise:30,scale:4000});
    },{x,z,radius});
    await page.waitForTimeout(1200);
    await settle();
    const incoming = peer ? applyEdit(made,{stroke:{id:history+1,op:"add",radiusMm:1500,
      pointsMm:[[x*1000,6000,z*1000]],profile:{curve:"round",core:35,height:1500,noise:30,scale:4000}}}) : null;
    if (peer) assert.equal(await stateRoot(made),before);
    // Capture before the gesture so screenshot readback never pauses the hand at release.
    await page.screenshot({path:join(out,prefix+"-"+label+"-before.png")});
    // Feed a deterministic path to the same brush handlers as the desk and XR tools.
    if (!peer) await page.evaluate(async({x,z,length})=>{
      const f=window.__forge.theForge(), V=f.brush.position.constructor, top=f.reader(f.recipe()).top;
      const line=Array.from({length},(_,i)=>{
        const u=x+i-Math.floor(length/2);
        return new V(u,top(u*1000,z*1000)/1000,z);
      });
      window.__forge.strokes(true);
      if(!f.begin(line[0],"mouse"))throw Error("Raise did not begin");
      for(const point of line.slice(1)){
        await new Promise(done=>setTimeout(done,30));
        f.extend(point);
      }
    },{x,z,length});
    const run=await page.evaluate(async({incoming,before})=>{
      const f=window.__forge.theForge(), b=f.blockout, clock=f.testClock;
      const spans=[],starts=[],drawn=[],restore=[];
      let release;
      function timed(fn,name) {
        return function(...args) {
          const at=performance.now();
          const answer=fn.apply(this,args);
          spans.push({name,at:at-release,ms:performance.now()-at});
          if ((name==="refreshStroke"||name==="continuation") && typeof answer==="function")
            return timed(answer,"continuation");
          return answer;
        };
      }
      function wrap(object,key,fn) {
        const own=Object.hasOwn(object,key), original=object[key];
        object[key]=fn(original);
        restore.push(()=>{if(own)object[key]=original;else delete object[key];});
      }
      try {
        wrap(clock,"frameStart",fn=>function(...a){starts.push(performance.now());return fn.apply(this,a);});
        wrap(f.strokeClock,"frame",fn=>function(...a){drawn.push(performance.now());return fn.apply(this,a);});
        // Worker promises overlap. Report each window separately, never sum them.
        for(const key of ["prepare","run","shore","heights"])wrap(f.jobs,key,fn=>function(...args){
          const at=performance.now();
          return fn.apply(this,args).then(result=>{
            spans.push({name:"worker."+key,at:at-release,ms:performance.now()-at,
              count:key==="prepare"?result.plan?.keys.length:args[1]?.length/(key==="heights"?2:1)});
            return result;
          });
        });
        for(const [object,keys] of [[b,["refreshStroke","plantPlaces","refreshPlants"]],
          [b.plan,["mulch","pack"]],[b.planting,["selectDetail","draw","lift","raise"]],
          [b.water,["rebuild"]],[b.water.coast,["update"]]]) {
          for(const key of keys)if(typeof object?.[key]==="function")wrap(object,key,fn=>timed(fn,key));
        }
        release=performance.now();
        starts.push(release);
        if (incoming) {
          if(!await f.accept(incoming,()=>f.root===before))throw Error("Receiver refused the edit");
        } else await f.end();
        const finalMs=performance.now()-release, count=starts.length, frames=drawn.length;
        while(starts.length<count+2 || drawn.length===frames)await new Promise(done=>setTimeout(done,8));
        const gaps=starts.slice(1).map((v,i)=>v-starts[i]);
        const end=incoming ? null : window.__forge.strokes().ends.at(-1);
        if(!incoming && !end?.shown)throw Error("No finished ground frame");
        const pieces=spans.filter(s=>s.name==="refreshStroke"||s.name==="continuation").map(s=>s.ms);
        return {finalMs,channelMs:end?.channelShown ? end.channelShown-end.released : null,
          pieces,longestPiece:Math.max(0,...pieces),shownMs:end ? end.shown-end.released : null,firstFrameAfterFinalMs:drawn[frames]-release,
          longestGap:Math.max(...gaps),gaps,spans,end,root:f.root,points:f.recipe().edits.at(-1).pointsMm.length,
          saved:f.displayed.saved,text:f.displayed.text,recipe:f.recipe()};
      } finally {for(const undo of restore.reverse())undo();}
    },{incoming,before});
    const {recipe,text,...measurements}=run;
    assert.equal(recipe.edits.length,history+1);
    assert.ok(text===recipeText(recipe),"Canonical ground bytes changed");
    assert.equal(run.root,await stateRoot(incoming??recipe));
    assert.ok(run.saved,"The edited ground was not saved");
    results.runs.push({label,...measurements});
    save();
    await page.screenshot({path:join(out,prefix+"-"+label+"-final.png")});
    if (peer) {
      const back=applyEdit(incoming,{remove:incoming.edits.at(-1).id});
      assert.equal(await stateRoot(back),before);
      assert.ok(await page.evaluate(({back,root})=>{
        const f=window.__forge.theForge();
        return f.accept(back,()=>f.root===root);
      },{back,root:run.root}));
    } else await page.evaluate(()=>window.__nswpTest.controls.run("forge-undo"));
    await page.waitForFunction(n=>window.__forge.theForge().strokes===n,history);
    await settle();
    assert.equal(await page.evaluate(()=>window.__forge.theForge().root),before,"Undo changed the original ground");
    if (!peer && label==="river") {
      await page.screenshot({path:join(out,prefix+"-river-undo.png")});
      await page.evaluate(()=>window.__nswpTest.controls.run("forge-redo"));
      await page.waitForFunction(n=>window.__forge.theForge().strokes===n,history+1);
      await settle();
      assert.equal(await page.evaluate(()=>window.__forge.theForge().root),run.root,"Redo changed the hill");
      await page.screenshot({path:join(out,prefix+"-river-redo.png")});
      await page.evaluate(()=>window.__nswpTest.controls.run("forge-undo"));
      await page.waitForFunction(n=>window.__forge.theForge().strokes===n,history);
      await settle();
      assert.equal(await page.evaluate(()=>window.__forge.theForge().root),before);
    }
  }
  assert.deepEqual(results.errors,[]);
} catch(e) {
  results.errors.push(String(e));
  throw e;
} finally {
  save();
  await browser.close();
}
