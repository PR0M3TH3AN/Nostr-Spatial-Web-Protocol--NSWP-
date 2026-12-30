// node sites/forge/build.mjs --painted-models
// node --import tsx trials/forge-painted-models.mjs .shots/forge-painted-models .shots/painted-pictures desk|headset
// Append --tour to desk to traverse the read-only exhibit as well.
// One local build, no account and no online assets. Headset uses the emulated
// wrist's registered actions. Hardware grip, latency and frame time need Quest.
import { goTo, inMore } from "./forge-tools.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";
import { readGlb } from "@nswp/core";

const [folder, pictures, mode]=process.argv.slice(2);
assert(folder && pictures && ["desk","headset"].includes(mode));
const dist=resolve(folder), out=resolve(pictures), xr=mode==="headset";
mkdirSync(out,{recursive:true});
const file=join(dist,"Tidekeeper.glb");
const original=readFileSync(file);
assert(readGlb(original).ok);
const timer=setTimeout(()=>{ console.error("Studio trial timed out"); process.exit(2); },59000);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx=await browser.newContext({serviceWorkers:"block",acceptDownloads:true,viewport:{width:1440,height:940}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx,dist);
  const page=await ctx.newPage(), errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,300));});
  page.setDefaultTimeout(9000);
  await page.goto(origin+"/");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:25000});
  const shot=async name=>{
    await page.waitForTimeout(280);
    await page.screenshot({path:join(out,mode+"-"+name+".png")});
  };
  const panel=page.locator('aside[aria-label="Studio"]');
  const act=async id=>{
    if(xr) {
      await page.waitForFunction(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
      assert(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),id);
    } else await inMore(panel,id);
    await page.waitForTimeout(130);
  };
  const setNumber=async (key,value)=>{
    const field=panel.locator('input[type=number][data-id="fg-studio-import-'+key+'"]');
    await field.fill(String(value));
    await field.press("Enter");
    await page.waitForTimeout(130);
  };
  if(xr) {
    await page.evaluate(()=>{
      window.__xr.position.set(0,1.6,0);
      window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await page.waitForTimeout(950);
    await page.evaluate(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);
      l.quaternion.set(-.270598,-.653281,.270598,.653281);
      if(!window.__nswpTest.console.section)window.__nswpTest.controls.signal("show:forge");
    });
    await act("fg-tab-studio");
  } else {
    const start=page.getByRole("button",{name:"Start creating"});
    if(await start.isVisible())await start.click();
    await goTo(page,"Studio");
  }
  await page.waitForFunction(()=>!!window.__forge.theForge().bench?.view);
  const draft=()=>page.evaluate(()=>JSON.stringify(window.__forge.theForge().bench.draft.model));
  const before=await draft();
  await shot("01-original");
  if(xr)await act("fg-studio-example-tidekeeper");
  else {
    const choosing=page.waitForEvent("filechooser");
    await act("fg-studio-import");
    const chooser=await choosing;
    assert.match(await chooser.element().getAttribute("accept"),/\.glb/);
    await chooser.setFiles(file);
  }
  await page.waitForFunction(()=>!!window.__forge.theForge().bench.importedHistory);
  const present=()=>page.evaluate(()=>window.__forge.theForge().bench.view.root.getObjectByName("forge-imported-model")?.visible===true);
  // There is a history to step through as soon as the file is being opened.
  await page.waitForFunction(()=>!!window.__forge.theForge().bench.model);
  assert(await present());
  if(xr)await act("fg-wrist-import-shape");
  await shot("02-shape-off");
  if (xr) await act("fg-studio-import-scale-1");
  else await setNumber("stretch",110);
  await page.waitForFunction(()=>window.__forge.theForge().bench.importedHistory.canUndo);
  await shot("03-shape-on");
  await page.evaluate(()=>window.__forge.theForge().undo());
  await page.waitForFunction(()=>window.__forge.theForge().bench.importedHistory.canRedo);
  await shot("04-shape-undone");
  if(!xr) {
    const title = panel.locator('input[id="fg-studio-import-name"]');
    assert.equal(await title.inputValue(),"Tidekeeper");
    await title.fill("Harbor flags"); // Clicking download must apply a name even before Enter.
    const waiting=page.waitForEvent("download");
    await act("fg-studio-import-download");
    const download=await waiting;
    assert.equal(download.suggestedFilename(),"harbor-flags-edited.glb");
    assert.equal(await title.inputValue(),"Harbor flags");
    assert.deepEqual(readFileSync(await download.path()),original);
    await act("fg-studio-import-close");
    assert(!await present());
    await shot("05-closed");
  }
  assert.equal(await draft(),before);
  if (!xr) {
    await page.goto(origin+"/?studio=tidekeeper");
    try {
      await page.waitForFunction(()=>!!window.__forge?.theForge()?.bench?.importedHistory,null,{timeout:15000});
    } catch (error) {
      await shot("06-failed");
      console.error(errors,await page.evaluate(()=>{
        const f=window.__forge?.theForge();
        return [f?.ready,f?.view.active,f?.panel,f?.bench?.active,window.__nswpTest?.state["forge-ready"]];
      }));
      throw error;
    }
    await shot("06-stand");
    // Project a point inside the front of the right pennant into the canvas.
    const flag=async y=>page.evaluate(y=>{
      const f=window.__forge.theForge(), rect=f.renderer.domElement.getBoundingClientRect();
      const model=f.bench.view.root.getObjectByName("forge-imported-model");
      const v=model.localToWorld(model.position.clone().set(.604,y,-.081)).project(f.editorCamera);
      return [rect.left+(1+v.x)*rect.width/2,rect.top+(1-v.y)*rect.height/2];
    },y);
    await page.mouse.click(...await flag(1.05));
    await shot("07-flag");
    assert(await panel.getByText(/56 vertices/).isVisible());
    await setNumber("stretch",110);
    await setNumber("offset",-50);
    await act("fg-studio-import-paint");
    await act("fg-studio-import-color-sea");
    await setNumber("radius",7);
    await page.mouse.move(...await flag(1.19));
    await page.mouse.down();
    await page.mouse.move(...await flag(.65),{steps:18});
    await page.mouse.up();
    await shot("08-painted");
    const copy=page.waitForEvent("download");
    await act("fg-studio-import-download");
    const painted=join(out,"Tidekeeper-painted.glb");
    await (await copy).saveAs(painted);
    const edited=readFileSync(painted);
    assert(readGlb(edited).ok && !edited.equals(original));
    assert.equal(readFileSync(file).equals(original),true);
    await act("fg-studio-import-undo");
    await shot("09-unpainted");
    await act("fg-studio-import-undo");
    await act("fg-studio-import-undo");
    const saving=page.waitForEvent("download");
    await act("fg-studio-import-download");
    assert.deepEqual(readFileSync(await (await saving).path()),original);
    console.log("PASS Tidekeeper shortcut, right pennant, stretch, move, paint and three undos.");
  }
  if (!xr && process.argv.includes("--tour")) {
    await page.goto(origin+"/?tour=tidekeeper");
    await page.waitForFunction(()=>window.__nswpTest?.state["forge-tour"]==="tidekeeper");
    const arrived=await page.evaluate(()=>{
      const f=window.__forge.theForge(), controls=window.__nswpTest.controls;
      const model=f.group.getObjectByName("quest-tidekeeper");
      const rows=controls.view().sections.find(s=>s.id==="my-worlds")?.items;
      return [f.published,!!f.bench,model?.visible,rows?.some(r=>r.id==="fg-tour-return"),
        rows?.some(r=>r.id==="fg-tour-tidekeeper-yaw")];
    });
    assert.deepEqual(arrived,[true,false,true,true,true]);
    await shot("10-visit");
    assert(await page.evaluate(()=>window.__nswpTest.controls.run("fg-tour-tidekeeper-yaw","180")));
    await page.waitForFunction(()=>window.__forge.theForge().group.getObjectByName("quest-tidekeeper").rotation.y===Math.PI);
    await shot("11-reverse");
    console.log("PASS read-only tour stop and turntable.");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",mode,"Studio imported a painted GLB, stretched a piece and undid the edit.");
} finally {
  await browser.close();
  clearTimeout(timer);
}
