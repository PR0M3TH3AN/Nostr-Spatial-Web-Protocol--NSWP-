// Compare identical arrivals in a sealed browser. A desktop regression check, never a headset performance estimate.
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {serveForge,origin} from "./forge-seat-page.mjs";
import {resolve,join} from "node:path";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const [dist="sites/forge/dist",shots=".shots/quest/cost",...rooms]=process.argv.slice(2);
mkdirSync(shots,{recursive:true});
const moving = process.env.MOVING === "1";
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio","--disable-frame-rate-limit","--disable-gpu-vsync"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:moving?{width:1128,height:752}:{width:1280,height:800},deviceScaleFactor:moving?2:1});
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
    for(const mode of (process.env.QUICK?["default","plain"]:["default","noProbe","direct","off","plain"])){
      const result=await p.evaluate(async ({mode,moving,id})=>{
        const f=window.__forge.theForge(),b=f.blockout,r=b.coatings.shade.rooms;
        if(mode!=="default"){
          f.roomLight(null);
          r.enabled=mode==="direct"||mode==="noProbe";
          r.bounce=mode==="noProbe";
          r.reflections=false;
          if(mode==="plain")b.coatings.fine?.set(false);
        }
        const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        const fine=b.coatings.fine, warm=performance.now();
        while ((r.enabled&&!r.ready || mode!=="plain"&&fine&&!fine.on ||
            r.reflections&&!r.preview(b)) && performance.now()-warm<6000) await frame();
        const gl=f.renderer.getContext(),pixel=new Uint8Array(4);
        // Force completion of queued GPU work in this benchmark only.
        const finish=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        for(let i=0;i<12;i++){await frame();finish();}
        let before=performance.now();
        const gaps=[],calls=[],tris=[],jobs=new Set();
        const kit=window.__nswpTest, start=kit.framesDrawn(), then=performance.now();
        const yaw=id==="guard"?275:id==="cabin"?320:0;
        for(let i=0;i<30;i++){
          if(moving)kit.face(yaw+48*Math.sin(i*Math.PI/15),-6);
          await frame();finish();const t=performance.now();
          gaps.push(t-before);before=t;
          calls.push(f.renderer.info.render.calls);
          tris.push(f.renderer.info.render.triangles);
          jobs.add(r.reflectionJob);
        }
        const median=a=>a.sort((x,y)=>x-y)[15];
        return {mode,moving,fine:fine?.on,first:fine?.firstDrawMs,prep:fine?.elapsedMs,max:Math.round(Math.max(...gaps)),fps:Math.round((kit.framesDrawn()-start)*1000/(performance.now()-then)),medianMs:+median(gaps).toFixed(1),p90Ms:+gaps[26].toFixed(1),calls:median(calls),tris:median(tris),
          jobs:jobs.size,ready:r.ready,enabled:r.enabled,bounce:r.bounce,reflect:r.reflections,locked:r.testing,failed:r.failed};
      },{mode,moving,id});
      console.log(id,JSON.stringify(result));
      await p.screenshot({path:join(shots,id+"-"+mode+".png")});
      assert.equal(result.failed,false);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
}finally{await browser.close();}
