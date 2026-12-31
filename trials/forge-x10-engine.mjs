// node trials/forge-x10-engine.mjs <joined dist> <out> headset [focus]
import assert from "node:assert/strict";
import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

function pretend(backendPath) {
  const log=window.visitLog={calls:[],settings:[],labels:[],probes:0};
  // Only the builds made for this test are asked, and the made-up headset names itself a Quest's own browser.
  Object.defineProperty(navigator,"userAgent",{configurable:true,get:()=>"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-30-speed VR Safari/537.36"});
  let level=0;
  window.labelFor=id=>{
    const item=window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(i=>i.id===id);
    if(!item || (typeof item.hidden==="function"?item.hidden():item.hidden))return;
    return typeof item.label==="function"?item.label():item.label;
  };
  window.nswp={
    can:name=>["gpuTime","testSofterEdges"].includes(name),
    testSofterEdges(n){
      log.settings.push(n);
      if(n===4 || (window.oldEdges && n>5))return false;
      level=n??0;
      return true;
    },
    async gpuTime(seconds,copyTrial=false){
      if(seconds===3){
        // Like the previous build, the first answer has neither path nor counters.
        if(++log.probes===1)return {gpuMs:3100};
        log.offeredTooSoon=!!window.labelFor("fg-engine");
      } else {
        log.calls.push([seconds,level,copyTrial]);
        log.labels.push(window.labelFor("fg-engine"));
        if(!window.focusTrial && backendPath==="angle-gles" && log.calls.length===2){
          window.__off=true;
          setTimeout(()=>window.__on(),5800);
        }
      }
      const gpuMs=copyTrial?2750:3100;
      return {backendPath,copyTrial,seconds,gpuMs,gpuMHz:640,interrupted:0,stale:0,
        readings:Array.from({length:seconds},()=>({gpuMs,gpuMHz:640})),
        width:1680,height:1760,samples:4,route:"base",resolve:"inPlace",foveation:level,
        foveationDriver:level===5&&!window.focusTrial?0:level||null,foveationWhy:level===5?8:level?0:null,
        foveationTest:level?96:null,pointTest:level?98:null,
        pictures:39,targetReturns:4,flushBetween:2,splitPictures:5,depthBeforeBreak:1};
    },
  };
}

const [dist,out,mode,check]=process.argv.slice(2);
assert.ok(dist&&out&&mode==="headset"&&existsSync(resolve(dist,"x10/index.html"))&&existsSync(resolve(dist,"vercel.json")),
  "Expected <joined dist> <out> headset");
mkdirSync(out,{recursive:true});
const errors=[],visits=[],sent=[];
const save=()=>writeFileSync(resolve(out,"engine.json"),JSON.stringify({errors,visits,sent},null,2));
const limit=setTimeout(()=>{errors.push("190 s deadline");save();process.exit(2);},190000);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  for(const path of ["angle-gles","angle-vulkan"]){
    const gles=path==="angle-gles";
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:900}});
    await ctx.routeWebSocket(/^wss?:/,s=>s.close());
    await headset(ctx);
    await serveForge(ctx,resolve(dist));
    await ctx.addInitScript(pretend,path);
    await ctx.route("https://collect.relay.bitblocks.network/v1/automatic",route=>{
      if(route.request().method()==="POST"){
        const b=route.request().postDataJSON();
        if(b.v===18)sent.push(b);
      }
      return route.fulfill({status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST","access-control-allow-headers":"content-type"}});
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(82000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error"||/GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push(m.text().slice(0,300));});
    await p.goto(origin+"/x10/#diagnostics");
    await p.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge.theForge().group.userData.engineVisit);
    await p.evaluate(()=>{
      if(window.labelFor("fg-engine"))throw Error("Offered outside VR");
      window.__xr.position.set(0,1.6,0);
      window.__nswpTest.controls.run("vr");
    });
    await p.waitForFunction(()=>window.labelFor("fg-engine")==="Test the new engine · about 5 minutes");
    await p.evaluate(()=>{
      const f=window.__forge.theForge(),rig=f.kit.drawnWith.camera.parent;
      window.pose=()=>[...rig.position.toArray(),...rig.rotation.toArray(),f.groundOffset,f.frameBudget.holding];
      window.visitLog.before=window.pose();
    });
    if(check==="focus"){
      assert.equal(await p.evaluate(()=>!!window.labelFor("fg-engine-focus-6")),gles);
      if(gles){
        await p.evaluate(()=>{
          window.focusTrial=window.oldEdges=true;
          window.__nswpTest.controls.run("fg-engine-focus-6");
        });
        await p.waitForFunction(()=>window.visitLog.settings.length>=2);
        assert.deepEqual(await p.evaluate(()=>window.visitLog.settings),[6,null]);
        for(const level of [6,7]){
          await p.evaluate(n=>{
            window.oldEdges=false;
            window.visitLog.calls.length=0;
            window.__nswpTest.controls.run("fg-engine-focus-"+n);
          },level);
          await p.waitForFunction(()=>window.__forge.theForge().group.userData.engineVisit.active);
          await p.waitForFunction(()=>window.labelFor("fg-engine-blur"));
          await p.screenshot({path:resolve(out,"focus-"+level+".png")});
          const data=await p.evaluate(()=>{
            const f=window.__forge.theForge(), v=f.group.userData.engineVisit;
            return {calls:window.visitLog.calls, last:window.visitLog.settings.at(-1),
              same:JSON.stringify(window.visitLog.before)===JSON.stringify(window.pose()),
              restored:!v.active&&!v.placed&&!f.sceneFrame&&!f.standingTest,
              prompt:window.labelFor("fg-engine-blur"),records:v.records.length};
          });
          visits.push(data);
          assert.ok(data.same && data.restored && data.last===null && !data.records);
          assert.ok(data.prompt.includes(level===6?"Extreme":"Maximum"));
          assert.deepEqual(data.calls,[5,level,level,5].map(n=>[17,n,false]));
          await p.evaluate(()=>window.__nswpTest.controls.run("fg-engine-none"));
          await p.waitForFunction(()=>!window.labelFor("fg-engine-blur"));
        }
      }
      await ctx.close();
      assert.deepEqual(sent,[]);
      assert.deepEqual(errors,[]);
      continue;
    }
    await p.evaluate(()=>{
      if(!window.__nswpTest.controls.run("fg-engine"))throw Error("Start failed");
    });
    // A row's action begins a moment after its press.
    await p.waitForFunction(()=>window.__forge.theForge().group.userData.engineVisit.active,undefined,{timeout:5000});
    await p.waitForFunction(()=>window.visitLog.calls.length>0);
    await p.screenshot({path:resolve(out,path+"-running.png")});
    await p.waitForFunction(()=>!window.__forge.theForge().group.userData.engineVisit.active);
    await p.screenshot({path:resolve(out,path+"-end.png")});
    const data=await p.evaluate(async()=>{
      const f=window.__forge.theForge(),{engineVisit}=f.group.userData;
      const prompt=window.labelFor("fg-engine-blur");
      const buttons=["none","little","much"].map(k=>window.labelFor("fg-engine-"+k));
      const beforeAnswer=engineVisit.records.map(r=>r.first);
      if(prompt){
        window.__nswpTest.controls.run("fg-engine-little");
        // This press, too, acts a moment later.
        for(let i=0;i<50&&window.labelFor("fg-engine-blur");i++)await new Promise(done=>setTimeout(done,50));
      }
      return {...window.visitLog,after:window.pose(),prompt,buttons,beforeAnswer,records:engineVisit.records,
        switched:window.labelFor("fg-engine-vulkan"),askedAgain:!!window.labelFor("fg-engine-blur"),
        restored:!f.sceneFrame&&!f.standingTest&&!engineVisit.placed};
    });
    visits.push(data);
    await ctx.close();
    assert.equal(data.offeredTooSoon,false);
    assert.ok(data.restored&&!data.askedAgain);
    assert.deepEqual(data.after,data.before);
    assert.equal(data.settings.at(-1),null);
    assert.deepEqual(data.calls.filter(a=>a[0]===20),[false,true,true,false].map(b=>[20,0,b]));
    assert.deepEqual(data.calls.filter(a=>a[0]===17).map(a=>a[1]),gles?[0,3,3,5,0,5,3,0]:[]);
    assert.deepEqual(data.beforeAnswer,gles?[0,3,6,9]:[9]);
    assert.ok(data.records.every(r=>r.backendPath===path&&r.synthetic&&Buffer.byteLength(JSON.stringify(r))<=4096));
    assert.equal(new Set(data.records.map(r=>r.run)).size,1);
    const steps=data.records.flatMap(r=>r.steps);
    assert.ok(steps.slice(-4).every(s=>s.accepted&&s.counted?.[3]===(s.copyTrial?2750:3100)&&s.pictures===39&&s.splitPictures===5));
    if(gles){
      assert.deepEqual(steps.slice(0,9).map(s=>s.level),[0,3,4,5,0,5,4,3,0]);
      assert.deepEqual(steps.slice(0,9).map(s=>s.accepted),[true,true,false,false,true,false,false,true,true]);
      assert.ok(data.labels[1].includes("Look to the sides with your eyes only. Don't turn your head."));
      assert.ok(data.labels.some(s=>s.includes("was not confirmed")));
      assert.equal(data.prompt,"Did the edges look blurry?");
      assert.deepEqual(data.buttons,["Not at all","A little","Too much"]);
      assert.equal(data.records.at(-1).blur,"little");
      assert.match(data.switched,/Developer Options.*Vulkan for worlds/);
    } else assert.ok(!data.prompt&&!data.switched);
    assert.deepEqual(errors,[]);
  }
  assert.ok(sent.every(r=>r.synthetic&&visits.some(v=>v.records.some(b=>b.nonce===r.nonce))));
  console.log("PASS X10 engine visits");
} finally {
  clearTimeout(limit);
  save();
  await browser.close();
}
