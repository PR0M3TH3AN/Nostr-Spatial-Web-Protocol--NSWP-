// node trials/speed-guard.mjs <quest-tour dist> <out> desk|headset
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
const [dist,out,mode]=process.argv.slice(2);
assert.ok(dist&&out&&["desk","headset"].includes(mode));
mkdirSync(out,{recursive:true});
const result={mode,errors:[]}, save=()=>writeFileSync(join(out,"guard-"+mode+".json"),JSON.stringify(result,null,2));
setTimeout(()=>{result.errors.push("Time limit");save();process.exit(2);},195000).unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:850}});
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  if(mode==="headset")await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror",e=>result.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")result.errors.push(m.text());});
  await page.goto(origin+"/?tour=guard");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] &&
    window.__nswpTest.state["forge-tour"]==="guard" && window.__forge.theForge().ready);
  if(mode==="headset"){
    await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return !f.settling && f.blockout.placeLit && !!f.group.getObjectByName("forge-damage") &&
      !!f.group.getObjectByName("forge-beam-air");
  });
  result.quality=await page.evaluate(()=>{
    const f=window.__forge.theForge(), r=f.renderer, gl=r.getContext();
    if(f.frameBudget.holding)throw Error("Another measurement holds the frame budget");
    f.frameBudget.hold();
    const {close,evening}=f.group.userData;
    return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
      views:r.xr.isPresenting?r.xr.getCamera().cameras.length:1,
      close:close?.setup,evening:evening?.setup,level:f.frameBudget.level};
  });
  assert.equal(result.quality.views,mode==="headset"?2:1);
  await page.waitForTimeout(3500);
  await page.screenshot({path:join(out,"guard-"+mode+".png")});
  result.timing=await page.evaluate(async()=>{
    const f=window.__forge.theForge(), frames=[];
    if(f.sceneFrame)throw Error("Another measurement is active");
    try {
      f.sceneFrame=(at,draws,triangles,work)=>frames.push({at,draws,triangles,work});
      await new Promise(done=>setTimeout(done,5000));
      if(!frames.length)throw Error("No main render");
      return {frames,gpuMedianMs:f.testClock.gpu.take(),programs:f.renderer.info.programs?.length};
    } finally {f.sceneFrame=undefined;f.testClock.gpu.stop();}
  });
  result.draws=await page.evaluate(async()=>{
    const f=window.__forge.theForge(), r=f.renderer, gl=r.getContext(), draw=r.renderBufferDirect;
    const t=f.blockout.coatings.shade.rooms.place.uniforms.fgPlaceBook.value;
    const counts={},upload=gl.texSubImage2D;
    let frames=0,updates=0,bytes=0;
    try{
      gl.texSubImage2D=function(...a){
        if(a[8]===t.image.data){updates++;bytes+=16*a[4]*a[5];}
        return upload.apply(this,a);
      };
      r.renderBufferDirect=function(camera,scene,g,m,o,...rest){
        const target=r.getRenderTarget();
        const key=(target && !target.isXRRenderTarget?"secondary ":"main ")+
          (m.isMeshDepthMaterial?"depth ":"")+(o.name||o.parent?.name||m.type);
        const row=counts[key]??={calls:0,triangles:0};
        const prev=r.info.render.triangles, n=r.info.render.calls;
        const answer=draw.call(this,camera,scene,g,m,o,...rest);
        row.calls+=r.info.render.calls-n;row.triangles+=r.info.render.triangles-prev;
        return answer;
      };
      f.sceneFrame=()=>frames++;
      await new Promise(done=>setTimeout(done,12000));
      return {frames,counts,updates,bytes,textureSize:t.image.data.byteLength};
    }finally{f.sceneFrame=undefined;f.testClock.gpu.stop();r.renderBufferDirect=draw;gl.texSubImage2D=upload;}
  });
  assert.ok(result.draws.frames);
  // Replay one picture before the next clock tick. IWER in the local
  // harness uses the ordinary side-by-side canvas for its XRWebGLLayer.
  const {before,after,...pair}=await page.evaluate(()=>new Promise((done,fail)=>{
    const f=window.__forge.theForge(), r=f.renderer, draw=r.render, canvas=r.domElement;
    const book=f.blockout.coatings.shade.rooms.place.uniforms.fgPlaceBook.value;
    const limit=setTimeout(()=>{r.render=draw;fail(Error("No main picture"));},20000);
    r.render=function(scene,camera){
      if(scene!==f.kit.scene || camera!==f.kit.drawnWith.camera)return draw.call(this,scene,camera);
      r.render=draw;
      clearTimeout(limit);
      const restore=[];
      const info=()=>({calls:r.info.render.calls,triangles:r.info.render.triangles});
      const snapshot=()=>{
        const a=document.createElement("canvas");
        a.width=canvas.width;a.height=canvas.height;
        const c=a.getContext("2d");
        c.drawImage(canvas,0,0);
        const pixels=c.getImageData(0,0,a.width,a.height).data;
        if(!pixels.some((v,i)=>v!==pixels[i%4]))throw Error("Uniform canvas");
        return {picture:a.toDataURL(),pixels,work:info()};
      };
      try{
        draw.call(r,scene,camera);
        const b=snapshot();
        f.group.traverse(m=>{
          if(m.name.startsWith("chunk ") && Object.hasOwn(m,"intersectsFrustum")){
            const test=m.intersectsFrustum;
            restore.push(()=>{m.intersectsFrustum=test;});
            delete m.intersectsFrustum;
          }
          if(m.name.startsWith("forge-damage") && Object.hasOwn(m,"onBeforeRender")){
            const {onBeforeRender,onAfterRender}=m;
            restore.push(()=>Object.assign(m,{onBeforeRender,onAfterRender}));
            delete m.onBeforeRender;delete m.onAfterRender;
          }
        });
        book.clearUpdateRanges();
        book.needsUpdate=true;
        draw.call(r,scene,camera);
        const a=snapshot();
        let changed=0;
        for(let i=0;i<a.pixels.length;i+=4)
          if(a.pixels[i]!==b.pixels[i] || a.pixels[i+1]!==b.pixels[i+1] || a.pixels[i+2]!==b.pixels[i+2] || a.pixels[i+3]!==b.pixels[i+3])changed++;
        done({before:a.picture,after:b.picture,changed,beforeWork:a.work,afterWork:b.work,
          hooks:restore.length,width:canvas.width,height:canvas.height});
      }catch(e){fail(e);}finally{for(const reset of restore)reset();}
    };
  }));
  await page.evaluate(()=>window.__forge.theForge().frameBudget.release());
  result.pair=pair;
  for(const [tag,url] of Object.entries({before,after}))
    writeFileSync(join(out,"guard-"+mode+"-"+tag+".png"),Buffer.from(url.split(",")[1],"base64"));
  assert.equal(pair.changed,0,"Guard picture changed");
  assert.ok(pair.afterWork.triangles>0 && pair.beforeWork.triangles>=pair.afterWork.triangles);
  assert.ok(result.draws.updates>0,"No lamp updates sampled");
  assert.deepEqual(result.errors,[]);
}catch(error){result.errors.push(String(error));throw error;}
finally{save();await browser.close();}
