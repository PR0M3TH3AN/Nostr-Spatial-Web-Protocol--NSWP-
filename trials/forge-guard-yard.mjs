// node trials/forge-guard-yard.mjs <dist> <out> desk|headset
// The actual Guard stop in a --quest-tour --library build, with or without --survey-van.
import assert from "node:assert/strict";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { join,resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";

const [dist,root,device]=process.argv.slice(2);
assert(dist && root && ["desk","headset"].includes(device),"Supply <dist> <out> desk|headset");
const out=resolve(root,device), xr=device==="headset", start=Date.now();
mkdirSync(out,{recursive:true});
const report={device,shots:[],errors:[],ok:false};
const save=()=>writeFileSync(join(out,"yard.json"),JSON.stringify({...report,elapsedMs:Date.now()-start},null,2));
const timeout=setTimeout(()=>{report.errors.push("190 second deadline");save();process.exit(2);},190000);
const quest="Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
let browser;
try {
  const s=JSON.parse(readFileSync(join(dist,"tour-guard.json"),"utf8")).studio;
  const bed=s.blocks.find(b=>b.type==="floor" && b.x===22 && b.z===21400 && !b.sketch);
  assert(bed && s.blocks.some(b=>b.z===21400 && b.sketch),"Missing joined yard");
  report.van=!!s.vans?.length;
  const pool=s.marks.find(m=>m.kind==="pond" && m.points[0][0]===1020 && m.points[0][1]===22650);
  const water=pool.points[0][2]/1000;
  const rim=s.blocks.find(b=>b.z===21400 && b.sketch);
  const crest=(rim.y+rim.h)/1000;
  assert((bed.y+bed.h)/1000 < water && water < crest,"Water outside the broken slab");
  // The 24 cm horizontal and 32 cm vertical offsets make the close-up 40 cm.
  const views=[
    ["road",[-.48,.72,27.05],[-1.64,.15,20.1],-.84],
    ["door",[-1.58,.52,23.05],[-2.29,.54,23.13],-.84],
    ["pothole",[1.02,water+.32,22.89],[1.02,water,22.65],crest],
    ["drain",[-2.38,.42,16.35],[-3.94,-.55,15.73],-.47],
    ["gate",[0,1.55,14],[0,1.86,8],0],
  ];
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({viewport:{width:xr?1240:1040,height:760},serviceWorkers:"block",...(xr?{userAgent:quest}:{})});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|shader error|CONTEXT_LOST_WEBGL/i.test(m.text()))report.errors.push(m.text().slice(0,500));});
  await page.goto(origin+"/?tour=guard",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge()?.group.userData.close,null,{timeout:65000});
  if(xr){
    await page.evaluate(()=>window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.waitForFunction(()=>window.__nswpTest.state["forge-fine"]?.state==="drawn",null,{timeout:24000});
  await page.evaluate(()=>{
    const t=window.__nswpTest;
    t.console?.setOpen(false);
    t.controls.signal("hide:forge");
  });
  for(const light of ["dusk","noon"]){
    if(light==="noon")await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout,s=b.state;
      b.atmosphere.apply({...s,atmosphere:{...s.atmosphere,minutes:720}},b.water.sky,b.water.sunlight);
    });
    for(const [name,at,to,floor] of views){
      await page.evaluate(([at,to,floor])=>{
        const f=window.__forge.theForge(),t=window.__nswpTest;
        const [x,y,z]=at, dx=to[0]-x,dz=to[2]-z;
        const yaw=Math.atan2(-dx,-dz)*180/Math.PI, pitch=Math.atan2(to[1]-y,Math.hypot(dx,dz));
        t.teleport(x,z);t.face(yaw,window.__xr?0:pitch*180/Math.PI);
        f.groundOffset=floor;
        f.lastFoot=f.settle=f.walkingTarget=null;
        if(window.__xr){
          window.__xr.position.set(0,y-floor,0);
          window.__xr.quaternion.set(Math.sin(pitch/2),0,0,Math.cos(pitch/2));
        }else f.camera.position.y=y-floor;
      },[at,to,floor]);
      if(report.van && (name==="road"||name==="door"))
        await page.waitForFunction(()=>window.__forge.theForge().surveyVans?.copies[0]?.level==="near",null,{timeout:18000});
      const stats=await page.evaluate(async()=>{
        const f=window.__forge.theForge(),r=f.renderer,session=r.xr.getSession();
        for(let i=0;i<9;i++)await new Promise(done=>session?session.requestAnimationFrame(done):requestAnimationFrame(done));
        const eyes=session?r.xr.getCamera().cameras:[f.camera];
        const eye=eyes.map(c=>f.group.worldToLocal(f.group.position.clone().setFromMatrixPosition(c.matrixWorld)))
          .reduce((a,b)=>a.add(b)).divideScalar(eyes.length);
        return {eyes:eyes.length,eye:eye.toArray(),draws:r.info.render.calls,triangles:r.info.render.triangles,
          van:f.surveyVans?.copies[0]?.level,decals:f.blockout.state.decals?.length};
      });
      const png="yard-"+light+"-"+name+".png";
      await page.screenshot({path:join(out,png)});
      report.shots.push({png,at,to,...stats});save();
      assert.equal(stats.eyes,xr?2:1,png);
      assert.equal(stats.decals,s.decals.length,"wrong world");
      assert(Math.hypot(...stats.eye.map((x,i)=>x-at[i]))<(name==="pothole"?.04:.25),"Missed "+png);
      assert.deepEqual(report.errors,[]);
    }
  }
  report.ok=true;
} catch(e) {
  report.errors.push(String(e));
  throw e;
} finally {
  await browser?.close();clearTimeout(timeout);save();
}
