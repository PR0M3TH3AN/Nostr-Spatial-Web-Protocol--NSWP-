// Run the complete Travel tour at its ordinary pace on a local release folder.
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
const quality=process.argv[6]==="--quality"?process.argv[7]??"":null;
if(quality!==null){
  assert.equal(profile,"native","Measure the engine with full-size XR layers");
  assert.ok(["reference","balanced","lean"].includes(quality),"Unknown engine preset");
}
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
  await ctx.route(url=>url.origin!==origin,route=>route.request().method()==="POST"
    ? route.fulfill({status:204,headers:{"access-control-allow-origin":origin}}) : route.fallback());
  const page = await ctx.newPage(), errors=[];
  page.setDefaultTimeout(110000);
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(m.type()==="error" || /GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push(m.text().slice(0,300));});
  await page.goto(origin+"/x10/"+(process.argv[4]==="--bench"?"?costs=short":profile?"?pace="+profile+(quality?"&quality="+quality:""):"")+(["--bench","--looks","--pixels"].includes(process.argv[4])?"#diagnostics":""));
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
  if(profile){
    assert.equal(await page.evaluate(()=>window.layerScale),scale);
    assert.deepEqual(hardware.views,[[0,0,1680*scale,1760*scale],[1680*scale,0,1680*scale,1760*scale]]);
    if(process.argv[6]==="--pair") await (await import("./forge-x10-pair.mjs")).pair(page,out,profile,hardware,build,process.argv[7]);
    else await (await import("./forge-x10-pace.mjs")).measure(page,out,profile,hardware,build,quality);
    assert.deepEqual(errors,[]);
  } else if(process.argv[4]==="--looks"){
    await (await import("./forge-x10-looks.mjs")).compareLooks(page,out);
    assert.deepEqual(errors,[]);
  } else if(process.argv[4]==="--pixels"){
    await (await import("./forge-x10-bench.mjs")).compareShaders(page,out);
    assert.deepEqual(errors,[]);
  } else if(process.argv[4]==="--bench"){
    await (await import("./forge-x10-bench.mjs")).bench(page,out);
    assert.deepEqual(errors,[]);
  } else await tour();

  async function tour(){
    assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fg-x10-speed")));
    await page.waitForFunction(()=>window.__forge.theForge().group.userData.x10Tour.running);
    let n=0;
    for (;;) {
      await page.waitForTimeout(2000);
      const {running,list}=await page.evaluate(()=>{
        const t=window.__forge.theForge().group.userData.x10Tour;
        return {running:t.running,list:t.list};
      });
      if(list.length>n || !running){
        for(const r of list.slice(n))console.log(new Date().toISOString(),r.line,r.turns.length);
        n=list.length;
        writeFileSync(resolve(out,"tour.json"),JSON.stringify({build,hardware,list,errors},null,2));
      }
      if(!running){
        assert.equal(list.length,9);
        for(const r of list){
          assert.ok(r.fps>0 && r.turns.length>=4 && r.turns.at(-1).name==="full",r.line);
        }
        assert.deepEqual(errors,[]);
        break;
      }
    }
  }
} finally { await browser.close(); }
