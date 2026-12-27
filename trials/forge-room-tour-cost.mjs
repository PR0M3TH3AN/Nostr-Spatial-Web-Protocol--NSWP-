// Compare identical arrivals in a sealed browser. A desktop regression check, never a headset performance estimate.
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {serveForge,origin} from "./forge-seat-page.mjs";
import {resolve,join} from "node:path";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const [dist="sites/forge/dist",shots=".shots/quest/cost",...rooms]=process.argv.slice(2);
mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio","--disable-frame-rate-limit","--disable-gpu-vsync"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:800}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await serveForge(ctx,resolve(dist));
  for(const id of rooms.length?rooms:["guard","cabin","lantern"]){
    assert.ok(["guard","cabin","lantern","daylight"].includes(id));
    const p=await ctx.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text()))errors.push(m.text().slice(0,300));});
    await p.goto(origin+"/?tour="+id);
    await p.waitForFunction(id=>window.__nswpTest?.state["forge-tour"]===id,id,{timeout:60000});
    console.log(id,await p.evaluate(()=>{
      const f=window.__forge.theForge(),gl=f.renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
      return [ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),gl.drawingBufferWidth,gl.drawingBufferHeight];
    }));
    for(const mode of ["default","noProbe","direct","off","plain"]){
      const result=await p.evaluate(async mode=>{
        const f=window.__forge.theForge(),b=f.blockout,r=b.coatings.shade.rooms;
        if(mode!=="default"){
          f.roomLight(null);
          r.enabled=mode==="direct"||mode==="noProbe";
          r.bounce=mode==="noProbe";
          r.reflections=false;
          if(mode==="plain")b.coatings.fine?.set(false);
        }
        const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        for(let i=0;i<10;i++)await frame();
        let before=await frame();
        const gaps=[],calls=[],tris=[],jobs=new Set();
        for(let i=0;i<30;i++){
          const t=await frame();
          gaps.push(t-before);before=t;
          calls.push(f.renderer.info.render.calls);
          tris.push(f.renderer.info.render.triangles);
          jobs.add(r.reflectionJob);
        }
        const median=a=>a.sort((x,y)=>x-y)[15];
        return {mode,medianMs:+median(gaps).toFixed(1),p90Ms:+gaps[26].toFixed(1),calls:median(calls),tris:median(tris),
          jobs:jobs.size,ready:r.ready,enabled:r.enabled,bounce:r.bounce,reflect:r.reflections,locked:r.testing,failed:r.failed};
      },mode);
      console.log(id,JSON.stringify(result));
      await p.screenshot({path:join(shots,id+"-"+mode+".png")});
      assert.equal(result.failed,false);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
}finally{await browser.close();}
