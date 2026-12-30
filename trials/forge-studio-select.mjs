// Build Forge with --studio-select. Run this file with <dist> <out> desk|headset.
// Input is through Studio buttons, the registered wrist rows, pointer events
// and the simulated right trigger. Read the bench only for aiming and checks.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";

const [folder, output, mode] = process.argv.slice(2);
assert(folder && output && ["desk","headset"].includes(mode), "Supply <dist> <out> desk|headset");
const xr=mode==="headset", out=resolve(output), start=Date.now();
mkdirSync(out,{recursive:true});
const results={mode,steps:[],errors:[],ok:false};
const save=()=>writeFileSync(join(out,mode+"-results.json"),JSON.stringify({...results,elapsedMs:Date.now()-start},null,2));
const timer=setTimeout(()=>{results.errors.push("Timed out");save();process.exit(2);},190000);
let browser;
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1504,height:1003}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(folder));
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>results.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error" || /THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) results.errors.push(m.text().slice(0,400));});
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{polling:20});
  const frames=async(n=2)=>{
    const at=await ev(()=>window.__nswpTest.framesDrawn());
    await wait(k=>window.__nswpTest.framesDrawn()>=k,at+n);
  };
  const run=async (id,value)=>{
    await wait(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
    assert(await ev(([id,value])=>window.__nswpTest.controls.run(id,value),[id,value]),id);
    await frames();
  };
  await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge()?.ready,null,{timeout:65000});
  const ui=page.locator('aside[aria-label="Studio"]');
  if(xr) {
    await ev(()=>{
      window.__xr.position.set(0,1.6,0);
      window.__xr.quaternion.set(-Math.sin(.19),0,0,Math.cos(.19));
      window.__nswpTest.controls.run("vr");
    });
    await wait(()=>window.__nswpTest.state.xr==="presenting" && window.__forge.theForge().studioController("right",true));
    await ev(()=>{
      window.__xr.controllers.left.position.set(-.65,.8,-.2);
      if(!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge");
    });
    await run("fg-tab-studio");
  } else {
    const begin=page.getByRole("button",{name:"Start creating"});
    if(await begin.isVisible())await begin.click();
    // With World, Build and Studio in one menu, or with a button of its own.
    const modes=page.locator(".mode-pick");
    if(await modes.isVisible()){
      await modes.click();
      await page.locator('.bm.menu [data-build="Studio"]').click();
    }else await page.getByRole("button",{name:"Studio",exact:true}).first().click();
    await ui.locator(".shelf").waitFor();
  }
  await wait(()=>!!window.__forge.theForge().bench?.view);
  const bytes=()=>ev(()=>JSON.stringify(window.__forge.theForge().bench.draft.model));
  const status=()=>ev(()=>window.__forge.theForge().bench.edit.command({action:"status"}));
  const shot=async name=>{
    await frames();
    const file=mode+"-"+name+".png";
    await page.screenshot({path:join(out,file)});
    results.steps.push({file,...await status()});
    save();
  };
  const press=async (key,menu)=>{
    const id="fg-studio-"+key;
    if(xr)return run(id);
    if(menu)await ui.getByRole("button",{name:menu+" ▾",exact:true}).click();
    await ui.locator('[data-id="'+id+'"]').first().click();
    await frames();
  };
  const select=key=>press("mesh-select-"+key,["through","wire"].includes(key)?"View":key==="separate"?undefined:"Select");
  // The right controller points from in front of the box. Both endpoints
  // are computed in part coordinates, so they follow the stand.
  const aim=async at=>{
    const xy=await ev(({at,xr})=>{
      const f=window.__forge.theForge(), m=f.bench.view.parts.meshes[0];
      const V=m.position.constructor, p=m.localToWorld(new V(...at));
      if(xr){
        const rig=f.studioController("right",true).parent, hand=window.__xr.controllers.right;
        const start=rig.worldToLocal(m.localToWorld(new V(0,0,4)));
        const q=m.quaternion.clone().setFromUnitVectors(new V(0,0,-1),rig.worldToLocal(p).sub(start).normalize());
        hand.position.set(...start.toArray());
        hand.quaternion.set(...q.toArray());
        return;
      }
      const r=f.renderer.domElement.getBoundingClientRect();
      p.project(f.editorCamera);
      return [r.left+(1+p.x)*r.width/2,r.top+(1-p.y)*r.height/2];
    },{at,xr});
    if(!xr)await page.mouse.move(...xy);
    await frames();
  };
  const hold=async on=>{
    if(xr)await ev(v=>window.__xr.controllers.right.updateButtonValue("trigger",Number(v)),on);
    else if(on)await page.mouse.down();else await page.mouse.up();
    await frames();
  };
  await press("new","File");
  if(xr) {
    await run("fg-wrist-mesh");
    await ev(()=>window.__nswpTest.console.setOpen(false));
  } else await press("look-front","View");
  await press("mesh-Face");
  const original=await bytes();
  assert.deepEqual((await status()).selected,[0]);
  if(xr)await select("menu");
  await select("through");
  await select("box");
  await aim([-.93,-.93,0]);
  await hold(true);
  await wait(()=>window.__forge.theForge().bench.edit.dragging);
  await aim([.93,.93,0]);
  await page.screenshot({path:join(out,mode+"-01-box.png")});
  await hold(false);
  await wait(()=>!window.__forge.theForge().bench.edit.dragging);
  assert.equal((await status()).selected.length,6);
  await shot("02-through");
  await run("forge-undo");
  assert.deepEqual((await status()).selected,[0]);
  await select("through");
  if(xr)await press("mesh-multi");else await page.keyboard.down("Shift");
  await aim([-.22,.14,.5]);
  await hold(true);
  await hold(false);
  if(xr)await press("mesh-multi");else await page.keyboard.up("Shift");
  assert.deepEqual((await status()).selected,[0,4]);
  await shot("03-adjacent");
  await press("mesh-Extrude");
  assert.notEqual(await bytes(),original);
  const extruded=await bytes();
  await shot("04-joined");
  await aim([-.24,.24,.65]);
  await hold(true);
  // On the face itself, and not on a grip that lies over it: that would be a change of its own.
  assert.deepEqual(await ev(()=>{const f=window.__forge.theForge();return [f.handles.dragging,f.bench.edit.dragging];}),[false,true]);
  await aim([-.24,.35,.65]);
  await page.screenshot({path:join(out,mode+"-05-measure.png")});
  await hold(false);
  await wait(()=>!window.__forge.theForge().bench.edit.dragging);
  const moved=await bytes();
  assert.notEqual(moved,extruded,"The drag changed the distance");
  await run("forge-undo");
  assert.equal(await bytes(),original);
  assert.deepEqual((await status()).selected,[0,4]);
  await run("forge-redo");
  assert.equal(await bytes(),moved);
  await select("separate");
  await press("mesh-Inset");
  const inset=await bytes();
  assert.notEqual(inset,moved);
  await shot("06-separate");
  await select("hide");
  assert.equal((await status()).hidden.length,2);
  await shot("07-hidden");
  await select("show");
  await press("mesh-Edge");
  await select("ring");
  assert((await status()).selected.length>1);
  await shot("08-ring");
  await press("mesh-Vertex");
  await select("grow");
  await select("lock");
  assert((await status()).lockedPoints.length>1);
  await shot("09-locked");
  await select("unlock");
  await select("all");
  const all=await status();
  assert.equal(all.selected.length,all.count);
  // "Move by" counts from its lowest, −100 mm: 15 mm.
  if(xr) await run("fg-studio-mesh-offset","115");
  else {
    const field=ui.locator('input[id="fg-studio-mesh-turn"]');
    if(!await field.isVisible())await ui.locator("summary").filter({hasText:"Transform"}).click();
    await field.fill("5");
    await field.press("Enter");
    await frames();
  }
  assert.notEqual(await bytes(),inset);
  await shot("10-transform");
  await run("forge-undo");
  assert.equal(await bytes(),inset);
  assert.deepEqual((await status()).selected,all.selected);
  await press("mesh-Object");
  if(xr)await run("fg-wrist-back");
  await press("save","File");
  await press("new","File");
  assert.equal(await bytes(),original);
  await press("load","File");
  assert.equal(await bytes(),inset);
  await shot("11-reopened");
  assert.deepEqual(results.errors,[]);
  results.ok=true;
} catch(e) {
  results.errors.push(String(e));
  throw e;
} finally {
  save();
  await browser?.close();
  clearTimeout(timer);
}
