// node trials/forge-studio-parts.mjs <dist> <out> desk|phone|headset
// Use the --library --library-furniture build. Read Studio only to aim and check.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";

const [dist, folder, device] = process.argv.slice(2);
assert(dist && folder && ["desk","phone","headset"].includes(device));
const phone=device==="phone", xr=device==="headset", out=resolve(folder,device);
mkdirSync(out,{recursive:true});
const result={pictures:[],errors:[],ok:false};
const save=()=>writeFileSync(join(out,"parts.json"),JSON.stringify(result,null,2));
const timer=setTimeout(()=>{result.errors.push("190 second deadline");save();process.exit(2);},190000);
let browser;
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:phone,isMobile:phone,
    viewport:phone?{width:390,height:844}:{width:1504,height:1003}});
  await ctx.routeWebSocket("**/*",ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>result.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error" || /THREE\.WebGLProgram|GL_INVALID/.test(m.text()))result.errors.push(m.text());});
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const frames=async()=>{
    const n=await ev(()=>window.__nswpTest.framesDrawn());
    await page.waitForFunction(n=>window.__nswpTest.framesDrawn()>=n+3,n);
  };
  const read=()=>ev(()=>{
    const d=window.__forge.theForge().bench.draft;
    return {model:d.model,depth:d.selection.depth,count:d.members.length};
  });
  const shot=async name=>{
    await frames();
    const file="parts-"+name+".png";
    await page.screenshot({path:join(out,file)});
    result.pictures.push(file);
  };
  const run=async id=>{
    await page.waitForFunction(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
    assert(await ev(id=>window.__nswpTest.controls.run(id),id),id);
    await frames();
  };
  const press=async el=>{if(phone)await el.tap();else await el.click();await frames();};
  const ui=phone?page.getByLabel("Forge inspector",{exact:true}):page.locator('aside[aria-label="Studio"]');
  const row=k=>ui.locator('[data-id="fg-studio-'+k+'"]').first();
  await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge()?.ready,null,{timeout:65000});
  if(xr){
    await ev(()=>{
      window.__xr.position.set(0,1.6,0);
      window.__xr.quaternion.set(-Math.sin(.19),0,0,Math.cos(.19));
      window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting" && window.__forge.theForge().studioController("right",true));
    await ev(()=>{
      window.__xr.controllers.left.position.set(-.65,.8,-.2);
      if(!window.__nswpTest.console.section)window.__nswpTest.controls.signal("show:forge");
    });
    await run("fg-tab-studio");
  }else{
    for(const selector of ["#forge-welcome footer > :first-child","#forge-stroke-tip button"])
      if(await page.locator(selector).isVisible())await press(page.locator(selector));
    const dock=page.getByLabel("Forge workspace",{exact:true});
    const button=page.getByRole("button",{name:"Studio",exact:true}).first();
    if(await dock.locator(".mode-pick").isVisible()){
      await press(dock.locator(".mode-pick"));
      await press(dock.locator('.bm.menu [data-build="Studio"]'));
    }else if(phone && !await button.isVisible()){
      await press(dock.locator('[data-tool="Entities"]'));
      await press(ui.locator('[data-id="fg-tab-studio"]'));
    }else await press(button);
  }
  await page.waitForFunction(()=>!!window.__forge.theForge().bench?.view);
  if(xr){
    await run("fg-studio-new");
    await run("fg-studio-add");
  }else{
    if(!phone)await press(ui.getByRole("button",{name:"File ▾",exact:true}));
    await press(row("new"));
    await press(row(phone?"add":"new-Box"));
  }
  assert.equal((await read()).model.parts.length,2);
  await shot("added");
  if(xr){
    await ev(()=>{
      window.__nswpTest.console.setOpen(false);
      const f=window.__forge.theForge(), m=f.bench.view.parts.meshes[0], V=m.position.constructor;
      const rig=f.studioController("right",true).parent, hand=window.__xr.controllers.right;
      const start=rig.worldToLocal(m.localToWorld(new V(0,0,4)));
      const delta=rig.worldToLocal(m.localToWorld(new V())).sub(start);
      hand.position.set(...start.toArray());
      hand.quaternion.set(...m.quaternion.clone().setFromUnitVectors(new V(0,0,-1),delta.normalize()).toArray());
    });
    await frames();
    for(const down of [1,0]){
      await ev(v=>{
        const hand=window.__xr.controllers.right;
        hand.updateButtonValue("a-button",v);
        hand.updateButtonValue("trigger",v);
      },down);
      await frames();
    }
    assert.equal((await read()).count,2);
    await ev(()=>window.__nswpTest.controls.signal("show:forge"));
    await run("fg-wrist-groups");
    await shot("groups");
    await run("fg-studio-group-make");
    await run("fg-wrist-back");
    await run("fg-wrist-finish");
    await run("fg-studio-finish-17");
  }else{
    if(phone){
      await press(row("group-mark"));
      await row("pick-part").selectOption("0");
      await press(row("group-join"));
    }else{
      await page.keyboard.press("Escape");
      await frames();
      assert.equal((await read()).depth,0);
      const tree=ui.getByRole("treeitem");
      await press(tree.nth(1));
      await tree.nth(2).click({modifiers:["Control"]});
      await press(row("group-make"));
      if(!await row("pick-finish").isVisible())await press(ui.locator("summary").filter({hasText:/^Finish/}));
    }
    assert.equal(await row("pick-finish").locator("option:not([disabled])").count(),18);
    await row("pick-finish").selectOption({label:"Linen"});
  }
  await shot("linen");
  const {model:{parts}}=await read();
  assert(parts.every(p=>p.path?.length===1 && p.path[0]===parts[0].path[0] && p.finish==="Linen"));
  await run("forge-undo");
  await shot("undo");
  const restored=(await read()).model.parts;
  assert.deepEqual(restored.map(p=>p.finish),["Porcelain","Brass"]);
  assert.deepEqual(restored.map(p=>p.path),parts.map(p=>p.path));
  assert.deepEqual(result.errors,[]);
  result.ok=true;
} catch(e) {
  result.errors.push(String(e));
  throw e;
} finally {
  await browser?.close();
  save();
  clearTimeout(timer);
}
