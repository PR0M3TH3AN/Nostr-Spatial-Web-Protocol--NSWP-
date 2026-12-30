// node trials/forge-speed-tests.mjs sites/forge/dist .shots/speed desk|phone|headset
// Let the current view finish, reload during the next part, then press
// Go on and Stop. Only the sealed network boundary substitutes a collector.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";
import { headset, origin } from "./forge-seat-page.mjs";

const [build, folder, mode] = process.argv.slice(2);
assert.ok(build && folder && ["desk","phone","headset"].includes(mode), "Expected <dist> <out> desk|phone|headset");
const dist = resolve(build), out = resolve(folder), xr = mode === "headset";
mkdirSync(out,{recursive:true});
const errors = [], reports = [], results = {mode,errors,reports}, headers = siteRules(dist);
const file = name => join(out,mode+"-"+name);
const types = {".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",
  ".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml",".ogg":"audio/ogg",".wasm":"application/wasm"};
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const deadline = setTimeout(() => {errors.push("Trial timed out"); void browser.close();},185000);
let page;
try {
  const ctx = await browser.newContext({viewport:mode==="phone"?{width:412,height:860}:{width:1280,height:860},hasTouch:mode==="phone",isMobile:mode==="phone",serviceWorkers:"block"});
  if (xr) await headset(ctx);
  await ctx.route("**/*",route => {
    const u = new URL(route.request().url());
    if (["blob:","data:"].includes(u.protocol)) return route.continue();
    if (u.origin !== origin) {
      if (u.pathname==="/v1/automatic" && route.request().method()==="POST") {
        const body=route.request().postDataJSON();
        reports.push(body);
      }
      return fulfill(route,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type"},body:""});
    }
    const path = resolve(dist,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
    if (!path.startsWith(dist+sep) || !existsSync(path)) return route.abort();
    return fulfill(route,{headers:headers(u.pathname),contentType:types[extname(path)]??"application/octet-stream",body:readFileSync(path)});
  });
  page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on("console",m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror",e => errors.push(e.message));
  page.on("dialog",d => { errors.push(d.type()); void d.dismiss(); });
  const shot = async name => {
    await page.waitForTimeout(350);
    await page.screenshot({path:file(name+".png")});
  };
  const panel = page.locator("nswp-hud");
  const wrist = async () => {
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await page.evaluate(() => {
      const left = window.__xr.controllers.left;
      left.position.set(.17,1.24,-.43);
      left.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:forge-speed");
    });
  };
  const enter = async () => {
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"],null,{timeout:65000});
    const begin = page.getByRole("button",{name:"Start creating",exact:true});
    if (await begin.isVisible()) await begin.click();
    if (xr) {
      await page.evaluate(() => {
        window.__xr.position.set(0,1.6,0);
        window.__nswpTest.controls.run("vr");
      });
      await wrist();
    }
  };
  const press = async id => {
    if (!xr) return panel.locator('[data-row="'+id+'"]').click();
    await page.waitForFunction(id => {
      const t = window.__nswpTest;
      const row = t.controls.view().sections.find(s=>s.id==="forge-speed")?.items.find(i=>i.id===id);
      return row && t.console.sheet.whereIs(row.label);
    },id);
    assert.ok(await page.evaluate(id => {
      const t=window.__nswpTest;
      return t.console.pressLabelled(t.controls.view().sections.find(s=>s.id==="forge-speed").items.find(i=>i.id===id).label);
    },id),id);
  };
  const visible = id => page.waitForFunction(id => window.__nswpTest.controls.view().sections
    .find(s=>s.id==="forge-speed")?.items.some(i=>i.id===id),id);
  const read = () => page.evaluate(()=>JSON.parse(localStorage.getItem("forge:speed-run:1")));
  // The hall entry is provided by the Dev world. Follow its exact URL.
  await page.goto(origin+"/?speed=1");
  await enter();
  await visible("fg-speed-start");
  const placement=()=>page.evaluate(()=>window.__nswpTest.controls.view().sections.flatMap(section=>
    section.items.filter(item=>item.id.startsWith("fg-speed-")).map(item=>[section.id,item.id])));
  results.placement=await placement();
  assert.ok(results.placement.every(([tab,id])=>tab==="forge-speed" && id!=="fg-speed-tests"));
  assert.equal(results.placement.filter(([,id])=>id==="fg-speed-start").length,1);
  assert.equal(await read(),null);
  await shot("01-entry");
  if (!xr) await panel.locator('[data-row="fg-speed-start"]').waitFor({state:"visible"});
  // Check the estimate and sharing message before the single Start press.
  const intro=await page.evaluate(()=>window.__nswpTest.controls.view().sections
    .find(s=>s.id==="forge-speed").items.map(i=>i.label));
  assert.ok(intro.some(s=>s.includes("You can stop any time")));
  assert.ok(intro.some(s=>s.includes("BitPulse") || s.includes("stay on this device")));
  results.intro=intro;
  await press("fg-speed-start");
  await visible("fg-speed-stop");
  await shot("02-running");
  assert.equal((await read()).started,"map");
  await page.waitForFunction(()=>{
    const run=JSON.parse(localStorage.getItem("forge:speed-run:1"));
    return run?.started && run.attempts.length>0;
  },null,{timeout:85000});
  const initial=await read();
  assert.equal(initial.attempts[0].key,"map");
  assert.equal(initial.attempts[0].outcome,"done");
  for(const field of ["geometries","textures","programs"]) {
    assert.ok(Number.isInteger(initial.attempts[0].before[field]));
    assert.ok(Number.isInteger(initial.attempts[0].after[field]));
  }
  // The editor's own drawing is private. This view must stay on the device.
  assert.equal(reports.length,0);
  if (xr) assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");
  await page.reload();
  await enter();
  await visible("fg-speed-resume");
  results.before = await read();
  assert.equal(results.before.run,initial.run);
  assert.equal(results.before.started,results.before.queue[0]);
  assert.ok(results.before.started && results.before.started!=="map");
  assert.deepEqual(results.before.attempts[0],initial.attempts[0]);
  assert.ok(results.before.before);
  await shot("03-recovery");
  await press("fg-speed-start");
  await page.waitForFunction(n=>JSON.parse(localStorage.getItem("forge:speed-run:1"))?.attempts.length>n,results.before.attempts.length);
  results.resumed = await read();
  assert.equal(results.resumed.run,results.before.run);
  assert.equal(results.resumed.queue.at(-1),results.before.started);
  assert.equal(results.resumed.attempts[results.before.attempts.length].note,"Stopped here");
  assert.deepEqual(results.resumed.attempts[0],initial.attempts[0]);
  if (xr) await wrist();
  else await page.evaluate(()=>window.__nswpTest.controls.signal("show:forge-speed"));
  await visible("fg-speed-stop");
  await shot("04-stop");
  await press("fg-speed-stop");
  await visible("fg-speed-result");
  results.summary = await page.evaluate(()=>window.__nswpTest.controls.view().sections
    .find(s=>s.id==="forge-speed").items.find(i=>i.id==="fg-speed-result").label);
  assert.match(results.summary,/Stopped .* sent during this run .* in the outbox/);
  await shot("05-summary");
  results.after = await read();
  assert.equal(results.after.finished,"stopped");
  assert.equal(results.after.started,undefined);
  await press("fg-speed-back");
  // Back goes to the library without taking away the sole route to time the drawing chosen there.
  await visible("fg-speed-start");
  assert.ok((await placement()).every(([section])=>section==="forge-speed"));
  await page.evaluate(()=>window.__nswpTest.controls.signal("show:forge-speed"));
  await visible("fg-speed-here");
  if (xr) assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");
  assert.deepEqual(errors,[]);
  results.pass=true;
} catch (error) {
  results.failure=String(error);
  await page?.screenshot({path:file("failure.png"),timeout:2000}).catch(()=>{});
  throw error;
} finally {
  clearTimeout(deadline);
  writeFileSync(file("results.json"),JSON.stringify(results,null,2));
  await browser.close();
}
