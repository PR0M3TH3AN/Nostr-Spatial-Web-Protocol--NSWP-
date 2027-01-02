// node trials/forge-x10-effects.mjs <joined folder> <results folder> [--pace half]
// Stop and restart the effects test with one non-default graphics setting.
// No external reports or account. IWER frames are laptop samples, never headset timings.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, out] = process.argv.slice(2);
// The local IWER device follows canvas size. Give it the requested size
// and independently verify what was passed to the XRWebGLLayer constructor.
const profile=process.argv[4]==="--pace"?process.argv[5]:null;
const scale=profile===null?1:new Map([["full",1],["native",1],["72",.75],["fast",.6],["half",.5],["stress",.4]]).get(profile);
assert.ok(scale,"--pace requires full, native, 72, fast, half or stress");
const { build } = JSON.parse(readFileSync(resolve(dist, "x10/nswp-build.json")));
mkdirSync(out, { recursive:true });
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx = await browser.newContext({serviceWorkers:"block",viewport:{width:3360*scale,height:1760*scale},deviceScaleFactor:1,
    userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36"});
  await ctx.routeWebSocket(/^wss?:/, w=>w.close());
  await headset(ctx);
  await serveForge(ctx,resolve(dist));
  await ctx.route("https://bitlogin.network/signer/**",r=>r.fulfill({status:200,contentType:"text/html",body:"<!doctype html>"}));
  await ctx.route(origin+"/sounds/**",r=>{const asset=new URL(r.request().url()).pathname;return r.fulfill({contentType:"audio/ogg",body:readFileSync(resolve(dist,"x10"+asset))})});
  const reports=[];
  await ctx.route(url=>url.origin!==origin,route=>{
    const request=route.request();
    if(request.method()==="POST" && request.url().endsWith("/v1/automatic")){
      const body=JSON.parse(request.postData());
      if(body.v===19)reports.push(body);
    }
    return request.method()==="POST"
    ? route.fulfill({status:204,headers:{"access-control-allow-origin":origin}}) : route.fallback();});
  const page = await ctx.newPage(), errors=[];
  page.on("requestfailed",q=>console.log("Request failed",q.url().split("?")[0].slice(0,128)));
  page.on("pageerror",e=>console.log("error",e.message.slice(0,160)));page.setDefaultTimeout(130000);
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(m.type()==="error" || /GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push(m.text().slice(0,300));});
  await page.goto(origin+"/x10/?pace=native");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.costs);
  if(profile)await page.evaluate(()=>{
    window.XRWebGLLayer=class extends XRWebGLLayer{
      constructor(session,gl,settings){super(session,gl,settings);window.layerScale=settings?.framebufferScaleFactor;}
    };
  });
  await page.evaluate(()=>{ window.__xr.position.set(0,1.6,0); window.__nswpTest.controls.run("vr"); });
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return window.__nswpTest.state.xr==="presenting" && f.group.userData.x10Tour && !f.group.userData.x10Tour.host.busy() &&
      f.blockout.coatings.shade.rooms.place.ready && !f.settling && !f.roomView?.preparing;
  });
  const hardware=await page.evaluate(()=>{
    const f=window.__forge.theForge(), gl=f.renderer.getContext(), ext=gl.getExtension("WEBGL_debug_renderer_info");
    return {renderer:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),views:f.renderer.xr.getCamera().cameras.map(c=>c.viewport.toArray())};
  });
  console.log(build,hardware);
  assert.equal(hardware.views.length,2);
  const run=()=>page.evaluate(()=>window.__nswpTest.controls.run("fg-x10-effects-test"));
  await page.evaluate(()=>{
    const f=window.__forge.theForge(), g=f.fx, pane=g.fixtures.get(g.list.findIndex(s=>s.kind==="Glass" && s.z===7697));
    const c=window.__nswpTest.controls;
    window.check={pane,geo:pane.geometry,vis:pane.visible,soft:()=>c.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-graphics-soft")?.on,flash:0};
    const flash=f.torch.flash.bind(f.torch);
    f.torch.flash=(...a)=>{window.check.flash++;return flash(...a)};
    c.run("fg-graphics-soft");
    // Read the new value only after the controls have refreshed.
    const say=c.say.bind(c);
    c.say=(...args)=>{console.log("MSG",args[0]);return say(...args)};
  });
  page.on("console",m=>{if(m.text().startsWith("MSG"))console.log(m.text())});
  await page.waitForFunction(()=>window.check.soft()===false);
  await page.evaluate(()=>window.check.before=window.check.soft());
  assert.ok(await run());
  await page.waitForFunction(()=>!!window.__forge.theForge().standingTest);
  await page.waitForTimeout(1800);
  assert.ok(await run());
  await page.waitForFunction(()=>!window.__forge.theForge().standingTest);
  await page.waitForTimeout(300);
  await page.waitForFunction(()=>window.check.soft()===window.check.before);
  // Local diagnosis only. Keep per-frame records off the production page.
  // The engine supplies these values at the end of each main stereo render.
  await page.evaluate(()=>{
    const f=window.__forge.theForge(), c=window.__nswpTest.controls;
    const add=c.add.bind(c);
    let dirty=true, label="", start=0, frame;
    window.samples=[];
    c.add=(...a)=>{dirty=true;return add(...a);};
    Object.defineProperty(f,"sceneFrame",{
      configurable:true,
      get:()=>frame,
      set(fn){
        frame=fn&&function(now,calls,triangles,work){
          if(dirty){
            const row=c.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-x10-effects-test");
            if(row?.label!==label){label=row?.label;start=now;}
            dirty=false;
          }
          const map=f.torch.sun?.shadow?.map;
          window.samples.push([label,now-start,now,calls,triangles,work,f.torch.shines,f.fx.batch.live,f.renderer.info.programs?.length,map?.width,map?.height,f.torch.sun?.castShadow]);
          return fn(now,calls,triangles,work);
        };
      },
    });
  });
  assert.ok(await run());
  let prev="";
  for(let n=0;n<275;n++){
    await page.waitForTimeout(1000);
    const row=await page.evaluate(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-x10-effects-test")?.label);
    if(prev!==row)console.log(n,prev=row);
    if(row?.startsWith("Test bunker"))break;
  }
  await page.waitForFunction(()=>window.check.soft()===window.check.before);
  const result=await page.evaluate(()=>{
    const f=window.__forge.theForge(),c=window.check;
    return {lines:window.__nswpTest.controls.view().sections.flatMap(s=>s.items).filter(t=>/^fg-x10-effect-\d/.test(t.id)).map(r=>r.label),flash:c.flash,
      flags:[c.pane.geometry===c.geo,c.pane.visible===c.vis,!f.standingTest,!f.sceneFrame,c.before,c.soft()],restored:c.pane.geometry===c.geo && c.pane.visible===c.vis && !f.standingTest && !f.sceneFrame && c.before===c.soft(),motion:f.kit.controls.theme.motion};
  });
  console.log(JSON.stringify(result),errors.slice(0,3));
  assert.ok(result.restored);
  assert.equal(result.lines.length,result.motion?16:10);
  for(const label of ["Rifle + gloves","Mounted flashlight","Mounted laser"])assert.ok(result.lines.some(l=>l.startsWith(label)));
  if(result.motion){
    assert.ok(result.flash>=7);
    for(const label of ["First shot to frame","Glass shot to frame","Shoot glass","Firing + impacts"])assert.ok(result.lines.some(l=>l.startsWith(label)));
  }
  writeFileSync(resolve(out,"reports.json"),JSON.stringify(reports));
  assert.deepEqual(reports.map(r=>r.suite),["x10-desk","x10-window"]);
  assert.ok(reports.every(r=>r.synthetic && r.build===build && JSON.stringify(r).length<=4096));
  assert.deepEqual(errors,[]);
  const frames=await page.evaluate(()=>window.samples);
  const columns=["mode","elapsedMs","frameStartMs","draws","triangles","cpuMs","lit","particles","programs","shadowWidth","shadowHeight","sunCasts"];
  writeFileSync(resolve(out,"bunker-effects.json"),JSON.stringify({build,hardware,...result,columns,frames}));
}finally{await browser.close()}
