// node trials/forge-guard-land.mjs <Forge dist> <out> desk|headset
// Open the editable road entrance in Play. The tour stop starts inside.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";
import "tsx/esm";

const [dist, out, device] = process.argv.slice(2);
assert(dist && out && ["desk","headset"].includes(device), "Expected <dist> <out> desk|headset");
const xr = device === "headset", start = Date.now();
const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
mkdirSync(out, { recursive:true });
const results = { device, errors:[], shots:[] };
const file = name => join(out, device+"-guard-land-"+name);
const save = () => writeFileSync(file("results.json"), JSON.stringify({ ...results, ms:Date.now()-start }, null, 2));
const watchdog = setTimeout(() => { results.errors.push("Over 195 seconds"); save(); process.exit(2); }, 195000);
let browser;
try {
  const { faceCuts, roomFittings } = await import("../sites/forge/src/new-kinds.ts");
  faceCuts.open = roomFittings.open = true;
  const { furnishedExample } = await import("../sites/forge/src/furniture-examples.ts");
  const { guardLand } = await import("../sites/forge/src/guard-land.ts");
  const { fieldReader } = await import("../sites/forge/src/voxel/field.ts");
  const { recipeText } = await import("../sites/forge/src/voxel/recipe.ts");
  const recipe = guardLand(await furnishedExample("bunker")), body = recipeText(recipe);
  const { top } = fieldReader(recipe);
  const surface = (x,z) => top(Math.round(x*1000), Math.round(z*1000))/1000;
  // Inspect both returns with feet on the yard and room to look up.
  // The two low curb ends and the walk are visible from the foot.
  const views = [
    ["arrival",0,20,-6,10], ["ten-meters",0,18,0,10],
    ["steps",0,17.55,0,-24], ["yard-up",0,11.8,0,87,0],
    ["left-seam",-1.55,10.8,27,42,0], ["right-seam",6.4,10.8,-26,42,0],
    ["top-down",2,7.97,171,-59],
    ["east-door",20.8,-13.5,90,6,0], ["east-view",18,10,109,-9],
    ["above",12,26,21,-64,48],
  ];
  browser = await chromium.launch({ channel:"chrome", headless:true, args:[...SEALED(),...GRAPHICS,"--mute-audio"] });
  const ctx = await browser.newContext({ serviceWorkers:"block", viewport:{width:1600,height:900}, ...(xr && {userAgent:quest}) });
  await ctx.routeWebSocket(/^wss?:\/\//, ws=>ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx,resolve(dist));
  await ctx.route(origin+"/guard-land.json", r=>r.fulfill({contentType:"application/json",body}));
  await ctx.addInitScript(()=>{ if(window===top) localStorage.setItem("kit:seen","1"); });
  const page = await ctx.newPage();
  page.on("pageerror", e=>results.errors.push(e.message));
  page.on("console", m=>{
    if(m.type()==="error" || /WebGLProgram|shader error|GL_INVALID/i.test(m.text())) results.errors.push(m.text().slice(0,500));
  });
  const ev = (fn,v)=>page.evaluate(fn,v);
  const rest = () => page.waitForFunction(()=>{
    const f=window.__forge?.theForge?.();
    return f?.ready && !f.transitioning && !f.switching && !f.refining && !f.kit.crossingActive?.();
  },null,{timeout:45000,polling:150});
  await page.goto(origin+"/?recipe=/guard-land.json",{waitUntil:"domcontentloaded"});
  const welcome = page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/});
  if(await welcome.isVisible()) await welcome.click();
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:60000});
  if(await welcome.isVisible()) await welcome.click();
  await rest();
  assert.equal(await ev(()=>window.__forge.theForge().recipe().edits.length),recipe.edits.length,"wrong world");
  if(xr) {
    await ev(()=>{
      window.__xr.position.set(0,1.65,0);
      if(window.__nswpTest.state.xr!=="presenting") window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting",null,{polling:100});
  }
  await ev(()=>{
    const f=window.__forge.theForge();
    window.__nswpTest.console?.setOpen(false);
    if(!f.playing) f.explore(true);
  });
  await rest();
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.playing && !f.view.active && !document.querySelector('[aria-label="Forge inspector"]')?.getClientRects().length;
  },null,{polling:150,timeout:8000});
  results.arrival=await ev(()=>window.__forge.theForge().checkEntrance());
  if(!results.arrival.ok) results.errors.push(results.arrival.message);
  // Play leaves a strip of shortcuts (Edit, Jump, Bag) on wide screens.
  // Keep it out of the photographs after verifying the inspector closed.
  await ev(()=>document.querySelector('[aria-label="Forge workspace"]')?.style.setProperty("visibility","hidden","important"));
  results.openMs=Date.now()-start;
  // A short stride at a time. Use the same clearance and footing tests as walking.
  // Only the separate overhead inspection needs its height held against gravity.
  await ev(()=>{
    const f=window.__forge.theForge(), follow=f.follow.bind(f);
    f.follow=(head,dt)=>{
      if(window.aerial===undefined) return follow(head,dt);
      f.groundOffset=window.aerial;
      f.group.position.y=-window.aerial;
      follow(head,0);
    };
  });
  const walkTo=z=>ev(async z=>{
    const f=window.__forge.theForge(), session=f.renderer.xr.getSession();
    const frame=()=>new Promise(done=>session?session.requestAnimationFrame(done):requestAnimationFrame(done));
    const start=f.lastHead.z, count=Math.ceil(Math.abs(start-z)/.24);
    for(let i=1;i<=count;i++) {
      const at=performance.now();
      const next=start+(z-start)*i/count;
      if(!f.canStand(0,next)) return "Walk blocked at z="+next;
      window.__nswpTest.teleport(0,next);
      do { await frame(); } while(performance.now()-at<90);
    }
  },z);
  for(const light of ["dusk","noon"]) {
    if(light==="noon") await ev(()=>{
      const b=window.__forge.theForge().blockout,s=b.state;
      b.atmosphere.apply({...s,atmosphere:{...s.atmosphere,minutes:720}},b.water.sky,b.water.sunlight);
    });
    for(const [name,x,z,yaw,pitch,base] of views) {
      const y=base??surface(x,z);
      const walking=["ten-meters","steps","yard-up"].includes(name);
      const blocked=walking && await walkTo(z);
      if(blocked) results.errors.push(blocked);
      await ev(([x,y,z,yaw,pitch,walked,above])=>{
        const kit=window.__nswpTest, f=window.__forge.theForge(), d=window.__xr;
        if(d) {
          const p=pitch*Math.PI/360;
          d.quaternion.set(Math.sin(p),0,0,Math.cos(p));
        }
        window.aerial=above?y:undefined;
        if(!walked) {
          kit.teleport(x,z);
          f.groundOffset=y;
          f.lastFoot=f.settle=f.walkingTarget=null;
        }
        kit.face(yaw,d?0:pitch);
      },[x,y,z,yaw,pitch,walking&&!blocked,name==="above"]);
      await page.waitForTimeout(name==="arrival"?1500:500);
      await rest();
      // Let the new pose reach both eyes, even with a slow software renderer.
      await ev(async()=>{
        const f=window.__forge.theForge(), session=f.renderer.xr.getSession();
        const frame=()=>new Promise(done=>session?session.requestAnimationFrame(done):requestAnimationFrame(done));
        await frame(); await frame(); await frame();
      });
      const stats=await ev(()=>{
        const f=window.__forge.theForge(), r=f.renderer.info.render;
        return {where:window.__nswpTest.where(),floor:f.groundOffset,playing:f.playing,draws:r.calls,triangles:r.triangles,
          rocks:f.blockout.water.crags.triangles,terrain:{...f.terrainStats},eyes:f.inXR?f.renderer.xr.getCamera().cameras.length:1};
      });
      const png=light+"-"+name+".png";
      await page.screenshot({path:file(png)});
      results.shots.push({png,x,y,z,yaw,pitch,...stats,ms:Date.now()-start});
      save();
      if(!stats.playing || stats.eyes!==(xr?2:1)) results.errors.push("Not in Play or wrong eyes at "+png);
      if(Math.hypot(stats.where[0]-x,stats.where[1]-z)>=.2 || Math.abs(stats.floor-y)>=.35) results.errors.push("Missed "+png);
    }
  }
  assert.deepEqual(results.errors,[]);
  console.log(results.shots.length+" pictures in "+Math.round((Date.now()-start)/1000)+" s");
} catch(e) {
  results.errors.push(String(e));
  throw e;
} finally {
  await browser?.close();
  clearTimeout(watchdog);
  save();
}
