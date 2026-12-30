// node trials/forge-triangle-bands.mjs <quest-tour dist> <out> desk|phone|headset
// Replay the same main picture with the pre-band draw ranges. The two
// renders share even the lamp phase, the current damage mask and both eyes.
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out,mode]=process.argv.slice(2);
assert.ok(dist && out && ["desk","phone","headset"].includes(mode));
mkdirSync(out,{recursive:true});
const prefix=join(out,"bands-"+mode), report={mode,views:[],errors:[]};
const save=()=>writeFileSync(prefix+".json",JSON.stringify(report,null,2));
setTimeout(()=>{report.errors.push("Time limit");save();process.exit(2);},190000).unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx=await browser.newContext({serviceWorkers:"block",...(mode==="phone" ?
    {isMobile:true,hasTouch:true,viewport:{width:390,height:844}} : {viewport:{width:1280,height:850}})});
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  if(mode==="headset")await headset(ctx);
  await serveForge(ctx,resolve(dist));
  // Dig in the disposable copy only. The tour itself is read-only.
  const world=JSON.parse(readFileSync(join(dist,"tour-guard.json"),"utf8"));
  world.edits.push({op:"dig",id:world.edits.length+1,radiusMm:1500,pointsMm:[[5000,500,10500],[5000,-3600,10500]]});
  await ctx.route(origin+"/tour-guard.json",route=>route.fulfill({json:world}));
  const page=await ctx.newPage();
  page.setDefaultTimeout(45000);
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")report.errors.push(m.text());});
  await page.goto(origin+"/?tour=guard");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] &&
    window.__nswpTest.state["forge-tour"]==="guard" && window.__forge.theForge().ready);
  if(mode==="headset"){
    await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return !f.settling && f.blockout.placeLit && f.group.userData.close?.room?.damage?.group.visible;
  });
  await page.evaluate(()=>window.__forge.theForge().frameBudget.hold());
  for(const [name,x,y,z,tx,ty,tz] of [
    ["arrival",4.4,1.6,7.2,7.2,1.55,6.9],["door",4.4,1.6,6,2.5,1.4,6],
    ["window",5,1.45,6.6,5,1.45,8],["wall",6.8,1.6,6.6,7.2,1.6,6.5],
    ["plaster",7.02,1.7,5.92,7.2,1.7,5.92],["tile",5.82,1.55,4.5,5.82,1.55,4.3],
    ["floor",5,1.6,6,4.42,0,6],["above",5,14,7,5,0,6],["shaft",5,1,10,5,-1,10.5],
  ]){
    // Walk from arrival toward the door on desktop. Use the same fixed
    // viewing marks in all modes, including leaning in and looking down.
    if(name==="door" && mode==="desk"){
      await page.evaluate(()=>window.__nswpTest.face(0,0));
      await page.keyboard.down("ArrowUp");
      try {await page.waitForFunction(()=>window.__nswpTest.where()[1]<6.5,null,{timeout:6000});}
      finally {await page.keyboard.up("ArrowUp");}
    }
    await page.evaluate(([x,y,z,tx,ty,tz])=>{
      const k=window.__nswpTest, pitch=Math.atan2(ty-y,Math.hypot(tx-x,tz-z));
      if(window.__xr){
        window.__xr.position.set(0,y,0);
        window.__xr.quaternion.set(Math.sin(pitch/2),0,0,Math.cos(pitch/2));
      }
      k.teleport(x,z);
      k.face(Math.atan2(x-tx,z-tz)*180/Math.PI,pitch*180/Math.PI);
    },[x,y,z,tx,ty,tz]);
    await page.waitForTimeout(750);
    const {before,after,...pair}=await page.evaluate(([x,y,z])=>new Promise((done,fail)=>{
      const f=window.__forge.theForge(),r=f.renderer,draw=r.render,canvas=r.domElement;
      const limit=setTimeout(()=>{r.render=draw;fail(Error("No main picture"));},12000);
      r.render=function(scene,camera){
        if(scene!==f.kit.scene || camera!==f.kit.drawnWith.camera)return draw.call(this,scene,camera);
        r.render=draw;
        clearTimeout(limit);
        const restore=[],direct=r.renderBufferDirect, rig=camera.parent, old=rig.position.clone();
        let work;
        try {
          // Pin the exact observation point even if walking would have
          // stopped at the desk or settled on the floor of the new hole.
          const at=camera.getWorldPosition(old.clone());
          rig.position.add(at.set(x-at.x,y-at.y,z-at.z));
          rig.updateMatrixWorld(true);
          r.renderBufferDirect=function(c,s,g,m,o,...rest){
            const target=r.getRenderTarget();
            const kind=o.name.startsWith("chunk ")?"terrain":o.name==="forge-damage"?"damage":null;
            if(!kind || (target && !target.isXRRenderTarget))return direct.call(this,c,s,g,m,o,...rest);
            const prev=r.info.render.triangles,n=r.info.render.calls,row=work[kind];
            const answer=direct.call(this,c,s,g,m,o,...rest);
            row.objects.add(o.id);
            row.draws+=r.info.render.calls-n;
            row.triangles+=r.info.render.triangles-prev;
            return answer;
          };
          const sample=()=>{
            const row=()=>({objects:new Set(),draws:0,triangles:0});
            work={terrain:row(),damage:row()};
            const start=performance.now();
            draw.call(r,scene,camera);
            const ms=performance.now()-start;
            for(const value of Object.values(work))value.objects=value.objects.size;
            const a=document.createElement("canvas");
            a.width=canvas.width;a.height=canvas.height;
            const c=a.getContext("2d");
            c.drawImage(canvas,0,0);
            const pixels=c.getImageData(0,0,a.width,a.height).data;
            if(!pixels.some((v,i)=>v!==pixels[i%4]))throw Error("Uniform canvas");
            return {picture:a.toDataURL(),pixels,work,ms};
          };
          const b=sample();
          f.group.traverse(m=>{
            if(!m.name.startsWith("chunk ") || !Object.hasOwn(m,"onBeforeRender"))return;
            const {onBeforeRender,onAfterRender}=m;
            restore.push(()=>Object.assign(m,{onBeforeRender,onAfterRender}));
            delete m.onBeforeRender;delete m.onAfterRender;
          });
          if(!restore.length)throw Error("No ground bands installed");
          // The original coarse window used exactly the same active places.
          const damage=f.group.userData.close.room.damage, {mesh,all,window:w}=damage.meshes.index;
          const proxy={geometry:mesh.geometry,matrixWorld:mesh.matrixWorld};
          const coarse=new w.constructor(proxy,damage.places,"index",all);
          const {onBeforeRender,onAfterRender}=mesh;
          restore.push(()=>Object.assign(mesh,{onBeforeRender,onAfterRender}));
          mesh.onBeforeRender=(...args)=>{
            coarse.reset();
            w.active.forEach((id,i)=>coarse.add(id,w.starts[i]));
            proxy.onBeforeRender(...args);
          };
          mesh.onAfterRender=proxy.onAfterRender;
          const a=sample();
          let changed=0;
          for(let i=0;i<a.pixels.length;i+=4)
            if(a.pixels[i]!==b.pixels[i] || a.pixels[i+1]!==b.pixels[i+1] ||
               a.pixels[i+2]!==b.pixels[i+2] || a.pixels[i+3]!==b.pixels[i+3])changed++;
          done({before:a.picture,after:b.picture,changed,beforeWork:a.work,afterWork:b.work,
            beforeMs:a.ms,afterMs:b.ms,eyes:r.xr.isPresenting?r.xr.getCamera().cameras.length:1});
        } catch(e){fail(e);}
        finally {
          r.renderBufferDirect=direct;
          for(const reset of restore)reset();
          rig.position.copy(old);rig.updateMatrixWorld(true);
        }
      };
    }),[x,y,z]);
    report.views.push({name,...pair});
    for(const [tag,url] of Object.entries({before,after}))
      writeFileSync(prefix+"-"+name+"-"+tag+".png",Buffer.from(url.split(",")[1],"base64"));
    assert.equal(pair.changed,0,name+" changed");
    assert.equal(pair.eyes,mode==="headset"?2:1);
    assert.deepEqual(report.errors,[]);
  }
  await page.evaluate(()=>window.__forge.theForge().frameBudget.release());
  for(const kind of ["terrain","damage"]){
    const total=key=>report.views.reduce((n,v)=>n+v[key][kind].triangles,0);
    assert.ok(total("beforeWork")>total("afterWork"),"No reduction in "+kind);
  }
  assert.deepEqual(report.errors,[]);
} catch(error){report.errors.push(String(error));throw error;}
finally {save();await browser.close();}
