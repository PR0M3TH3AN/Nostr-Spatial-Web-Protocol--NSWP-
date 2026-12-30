// Build with --speed-tests. node --import tsx trials/forge-sun-near.mjs <dist> <out> desk|phone|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { checked } from "../sites/forge/src/library.ts";
import { architecture } from "../sites/forge/src/voxel/architecture.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";
import { noon } from "../sites/forge/src/environment.ts";

const [folder, out, mode] = process.argv.slice(2);
assert.ok(folder && out && ["desk","phone","headset"].includes(mode));
const xr = mode === "headset", phone = mode === "phone";
const file = name => join(out, "sun-near-" + mode + "-" + name);
mkdirSync(out, { recursive: true });
const start = Date.now(), errors = [], results = { mode, errors, turns: [], walk: [] };
const save = () => writeFileSync(file("results.json"), JSON.stringify({...results,ms:Date.now()-start},null,2));
const timer = setTimeout(() => { errors.push("195 s timeout"); save(); process.exit(2); },195000);
timer.unref();
// One outdoor test strip. The stair guard uses the engine's own dimensions.
// No test room or extra world is installed in the build.
const recipe = checked({ seed:17, terrain:{heightMm:0}, edits:[], studio:{
  ...studio(), surface:"natural", azimuth:300, sun:195, fill:115,
  atmosphere:{...noon, minutes:530, clouds:0, speed:0, shadows:true},
  blocks:[{type:"wall",x:-8200,z:-1150,y:0,w:16400,h:3900,d:200,thickness:200,finish:"gray"}],
  plants:[{kind:"oak",x:4000,z:0,scale:500}, ...Array.from({length:16},(_,i)=>({
    kind:"oak",x:6200+(i%4)*2400,z:-1800-Math.floor(i/4)*2600,scale:800
  }))],
}});
const rails = architecture({type:"room",x:-3000,z:-1900,y:0,w:6000,d:6000,h:3000,thickness:200,
  finish:"gray",roof:true,floors:{above:"-Z"}}).filter(p=>p.banister && p.z>=0);
assert.ok(rails.length >= 5);
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx = await browser.newContext({serviceWorkers:"block",viewport:{width:phone?844:xr?1600:1280,height:phone?390:900},
    ...(phone?{hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (Linux; Android 14; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36"}:
      xr?{userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 OculusBrowser/41.0 Chrome/146.0 VR Safari/537.36"}:{})});
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if(xr) await headset(ctx);
  await serveForge(ctx,resolve(folder));
  await ctx.route("**/pump-dusk.json*", route=>route.fulfill({contentType:"application/json",body:JSON.stringify(recipe)}));
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(m.type()==="error" || /WebGLProgram|shader error|GL_INVALID|world frame:/i.test(m.text())) errors.push(m.text().slice(0,800));});
  await page.goto(origin+"/?sunNear=0&recipe=/pump-dusk.json");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge()?.ready);
  const press = id=>page.evaluate(id=>window.__nswpTest.controls.run(id),id);
  if(xr){
    await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting")) await press("vr");
    await page.waitForFunction(()=>window.__forge.theForge().inXR);
    await page.evaluate(()=>window.__forge.freezeBudget(true));
  }
  await press(xr?"arm-explore":"fg-explore");
  await page.waitForFunction(()=>{const f=window.__forge.theForge();return f.exploring && !f.view.active && !f.transitioning;});
  await page.evaluate(rails=>{
    const f=window.__forge.theForge(), b=f.blockout, near=b.atmosphere.nearSun;
    if(near.points) throw Error("The comparison needs --speed-tests");
    const scene=f.kit.scene, Mesh=scene.getObjectByName("forge-daylight").constructor;
    let Lambert;
    scene.traverse(o=>{if(o.material?.isMeshLambertMaterial)Lambert=o.material.constructor;});
    const paint=new Lambert({color:0xa69880});
    paint.defines={...paint.defines,FG_SOLID:1};
    function beam(x,y,z,w,h,d,angle=0){
      const o=new Mesh(b.boxes.geometry,paint);
      o.position.set(x,y,z); o.rotation.z=angle; o.scale.set(w,h,d);
      o.castShadow=o.receiveShadow=true;
      o.onBeforeShadow=(_r,_o,_c,from,_g,depth)=>{if(!from.userData.farSide)depth.side=2;};
      f.group.add(o);
    }
    beam(-4,1.44,0,.22,3.3,.38,-.43);
    for(const p of rails)beam((p.x+p.w/2)/1000,(p.y-3180+p.h/2)/1000,(p.z+p.d/2)/1000,p.w/1000,p.h/1000,p.d/1000);
    b.atmosphere.invalidate();
    const r=f.renderer, draw=r.renderBufferDirect;
    const nearWork={calls:0,triangles:0};
    r.renderBufferDirect=function(camera,...args){
      const before=r.info.render.triangles;
      const result=draw.call(this,camera,...args);
      if(camera===near.camera){nearWork.calls++;nearWork.triangles+=r.info.render.triangles-before;}
      return result;
    };
    window.sunRead=()=>{
      const s=b.roomSun.shadow, map=s.map;
      return {...near.counts,...nearWork,eye:f.localEye.toArray(),views:window.__nswpTest.drawn().views,
        far:s.mapSize.x,points:near.points,width:map?.width,height:map?.height,bytes:map?.width*map?.height*8};
    };
  },rails);
  const pose=async(x,yaw=0,pitch=-12)=>{
    await page.evaluate(([x,yaw,pitch])=>{
      window.__nswpTest.teleport(x,2); window.__nswpTest.face(yaw,pitch);
      window.__xr?.quaternion.set(Math.sin(pitch*Math.PI/360),0,0,Math.cos(pitch*Math.PI/360));
    },[x,yaw,pitch]);
    await page.waitForTimeout(380);
  };
  const read=()=>page.evaluate(()=>window.sunRead());
  const shot=name=>page.screenshot({path:file(name+".png")});
  const change=async enabled=>{
    await page.evaluate(on=>window.__forge.theForge().blockout.atmosphere.nearSun.compare(on),enabled);
    await page.waitForTimeout(400);
    const t=await read();
    assert.equal(t.views,xr?2:1);
    assert.equal(t.far,mode==="desk"?2048:1024);
    assert.equal(t.width,t.far+t.points);
    assert.equal(t.points>0,enabled);
  };
  for(const [label,x] of [["buttress",-4],["rail",0],["branch",4]]){
    await pose(x,0,x===0?-18:0);
    const eye=(await read()).eye;
    assert.ok(Math.abs(eye[0]-x)<.2 && Math.abs(eye[2]-2)<.2,JSON.stringify(eye));
    for(const enabled of [false,true]){
      await change(enabled);
      const sample=await read();
      assert.ok(Math.hypot(...sample.eye.map((v,i)=>v-eye[i]))<.08);
      await shot(label+(enabled?"-new":"-old"));
    }
  }
  for(const [name,x,yaw] of [["wall",-4,0],["woods",4,-55]]){
    await pose(x,yaw,0);
    for(const enabled of [false,true,true,false]){
      await change(enabled);
      const data=await page.evaluate(async()=>{
        const f=window.__forge.theForge(), gpu=f.testClock.gpu, frames=[], before=window.sunRead();
        gpu.stop();
        try{
          await new Promise(done=>{f.sceneFrame=(start,calls,triangles,work)=>{
            frames.push({start,calls,triangles,work});
            if(frames.length===60){f.sceneFrame=undefined;done();}
          };});
          return {before,after:window.sunRead(),frames,gpuMs:gpu.take()};
        }finally{f.sceneFrame=undefined;gpu.stop();}
      });
      results.turns.push({name,enabled,...data}); save();
    }
  }
  await change(true);
  await pose(-4);
  const first=await read();
  for(let i=0;i<=16;i++){
    if(i)await pose(-4+i*.5);
    const sample=await read();
    assert.ok(Math.abs(sample.eye[0]+4-i*.5)<.2);
    results.walk.push(sample);
    await shot("walk-"+String(i).padStart(2,"0"));
  }
  const last=results.walk.at(-1);
  results.cost=Object.fromEntries(["far","near","moves","calls","triangles"].map(k=>[k,last[k]-first[k]]));
  assert.ok(results.cost.near>=3 && results.cost.calls>0);
  assert.deepEqual(errors,[]);
} catch(e){errors.push(e.message);throw e;}
finally {save();await browser.close();clearTimeout(timer);}
