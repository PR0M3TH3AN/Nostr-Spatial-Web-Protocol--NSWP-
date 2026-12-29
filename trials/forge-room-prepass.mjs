// LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-room-prepass.mjs
// A/B inside the same frame on a frozen desktop tour build. This test
// deliberately synchronizes the GPU. Use forge-lit-walk for real movement.
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {serveForge,origin} from "./forge-seat-page.mjs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const dist=resolve(process.env.DIST??"sites/forge/dist"),rooms=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio","--disable-frame-rate-limit","--disable-gpu-vsync"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1128,height:752},deviceScaleFactor:2});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await serveForge(ctx,dist);
  for(const id of rooms.length?rooms:["guard","cabin","lantern"]){
    assert.ok(["guard","cabin","lantern"].includes(id));
    const p=await ctx.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text()))errors.push(m.text().slice(0,300));});
    await p.goto(origin+"/?tour="+id);
    await p.waitForFunction(id=>window.__nswpTest?.state["forge-tour"]===id,id,{timeout:60000});
    console.log(id,await p.evaluate(()=>{
      const f=window.__forge.theForge(),gl=f.renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
      return [ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),gl.drawingBufferWidth,gl.drawingBufferHeight];
    }));
    const data=await p.evaluate(async id=>{
      const f=window.__forge.theForge(),b=f.blockout,r=b.coatings.shade.rooms,R=f.renderer,gl=R.getContext();
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve)),kit=window.__nswpTest;
      const warm=performance.now();
      // Solver readiness can precede the end of the initial half-second fade.
      const settled=()=>r.ready&&r.uniforms.fgRoomFade.value===1&&b.coatings.fine?.on;
      while (!settled()&&performance.now()-warm<7500)await frame();
      const pixel=new Uint8Array(4),finish=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const boxes=b.boxes,near=b.near.mesh;
      let skip=false,cam,scene,draws=0;
      // Leave all lighting, culling, order, materials and poses untouched.
      // The reference draw skips only the optional depth submissions.
      const orig=R.renderBufferDirect;
      R.renderBufferDirect=function(c,s,g,m,o,group){
        if(!R.getRenderTarget()&&(o===boxes||o===near)){
          if(m.colorWrite){cam=c;scene=s;}
          else if(m.isMeshDepthMaterial){
            if(skip)return;
            draws++;
          }
        }
        return orig.call(this,c,s,g,m,o,group);
      };
      const yaw=id==='guard'?275:id==='cabin'?320:0,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const rows=[];
      const render=()=>{draws=0;R.render(scene,cam);finish()};
      const read=()=>{const im=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,im);return im};
      for(let i=0;i<6;i++){await frame();finish()}
      if(!cam||!settled())throw Error("Room failed to warm for depth comparison");
      const median=a=>{a.sort((x,y)=>x-y);return +((a[4]+a[5])/2).toFixed(2);};
      for(const angle of [0,-45,42,105,180,-110]){
        kit.face(yaw+angle,-6);
        for(let i=0;i<5;i++){await frame();finish()}
        const timings={base:[],depth:[]};
        // The render hooks can publish a new lighting field while the
        // camera is fixed. Count only comparisons bracketed by identical
        // reference draws. Never retry an actual prepass discrepancy.
        let pixels=0,worst=0,passes=0,unstable=0;
        for(;;){
          skip=true;render();const a=read();
          skip=false;render();const im=read();
          passes=draws;
          skip=true;render();const control=read();
          if(a.some((v,i)=>control[i]!==v)){
            if(++unstable===4)throw Error("Room failed to settle at "+angle);
            await frame();
            continue;
          }
          for(let i=0;i<a.length;i+=4){
            const d=Math.max(Math.abs(a[i]-im[i]),Math.abs(a[i+1]-im[i+1]),Math.abs(a[i+2]-im[i+2]));
            if(d){pixels++;worst=Math.max(worst,d);}
          }
          break;
        }
        for(let k=0;k<10;k++){
          for(const m of k%2?['base','depth']:['depth','base']){
            skip=m==='base';const start=performance.now();render();timings[m].push(+(performance.now()-start).toFixed(1));
          }
        }
        skip=false;
        rows.push({angle,pixels,worst,unstable,draws:passes,baseMs:median(timings.base),depthMs:median(timings.depth)});
      }
      R.renderBufferDirect=orig;
      return {rows,lit:r.uniforms.fgRoomOn.value&&r.uniforms.fgRoomIndirect.value};
    },id);
    console.log(JSON.stringify(data));
    assert.ok(data.lit,"Both direct and bounced light must stay enabled");
    assert.ok(data.rows.every(r=>r.pixels===0),'RGB equality failed');
    assert.ok(data.rows.some(r=>r.draws>0),'Depth prepass missing');
    assert.deepEqual(errors,[]);
    await p.close();
  }
}finally{await browser.close();}
