// After the Orchestrator's --fittings build. No account, relay or listening socket.
// node --import tsx trials/forge-materials.mjs .shots/forge-cuts <out> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [build, pictures, device] = process.argv.slice(2);
assert.ok(build && pictures && ["desk", "headset"].includes(device), "Expected <dist> <out> desk|headset");
const started = Date.now(), xr = device === "headset", out = resolve(pictures);
mkdirSync(out, { recursive: true });
const path = name => join(out, "forge-materials-" + device + "-" + name);
const browser = await chromium.launch({
  channel: "chrome", headless: true, timeout: 10000,
  args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const ending = setTimeout(() => { void browser.close(); }, Math.max(1, 56000 - (Date.now()-started)));
const errors = [], observations = [];

try {
  const ctx = await browser.newContext({serviceWorkers:"block", viewport:{width:xr?1600:1280, height:800}});
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, resolve(build));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => {
    if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many texture/i.test(msg.text())) errors.push(msg.text().slice(0,800));
  });
  const wait = () => page.waitForFunction(() => {
    const f = window.__forge?.theForge?.();
    return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.refining && !f.pending && !f.transitioning;
  });
  const pose = async (x,z,yaw,floor=.1) => {
    await page.evaluate(([x,z,yaw,floor]) => {
      window.__forge.theForge().groundOffset=floor;
      window.__nswpTest.teleport(x,z);
      window.__nswpTest.face(yaw,0);
    }, [x,z,yaw,floor]);
    await page.waitForTimeout(180);
  };
  const load = async name => {
    await page.goto(origin + "/?example=" + name + "-cuts");
    await wait();
    assert.equal(await page.evaluate(() => window.__forge.theForge().blockout.coatings.fine?.on),false,"Use --fittings, default off");
    if (xr) {
      await page.evaluate(() => {
        window.__xr.position.set(0,1.6,0);
        if (window.__nswpTest.state.xr!=="presenting") window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await page.waitForTimeout(500);
    }
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      f.panel="terrain";
      f.materialsOpen=true;
      f.wrist.open("materials");
      window.__beforeFine=JSON.stringify(f.recipe());
    });
  };
  const toggle = async on => {
    const pressed=await page.evaluate(on=>{
      const f=window.__forge.theForge();
      if(f.blockout.coatings.fine.on===on) return true;
      return window.__nswpTest.controls.run("fg-mat-fine");
    },on);
    assert.ok(pressed, "Wall detail control unavailable");
    await page.waitForFunction(on=>{
      const fine=window.__forge.theForge().blockout.coatings.fine;
      return !fine.preparing && fine.on===on;
    },on,{polling:40});
  };
  // Count actual linked samplers (both stages) on the building material. The
  // camera and tool state must be unchanged within each off/on pair.
  const shot = async (name,on) => {
    const start=performance.now();
    await toggle(on);
    await page.waitForFunction(on=>{
      const f=window.__forge.theForge(), mat=f.blockout.boxes.material;
      const props=f.renderer.properties.get(mat);
      return props.__version===mat.version && props.currentProgram?.cacheKey.includes("-fine")===on;
    },on,{polling:40});
    const switchMs=performance.now()-start;
    // Small paired samples for triage, not a physical headset measurement.
    // Keep all screenshots and WebGL queries outside this timing window.
    const intervals = ["wood-0.5","stone-0.5","bunker-guard"].includes(name)
      ? await page.evaluate(()=>new Promise(resolve=>{
          const clock=window.__forge.theForge().headset ?? window, samples=[];
          let last, warm=4;
          function frame(now) {
            if(warm--<=0) samples.push(now-last);
            last=now;
            if(samples.length===16)resolve(samples);
            else clock.requestAnimationFrame(frame);
          }
          clock.requestAnimationFrame(frame);
        })) : [];
    const result=await page.evaluate(()=>{
      const f=window.__forge.theForge(), r=f.renderer, gl=r.getContext();
      const program=r.properties.get(f.blockout.boxes.material).currentProgram.program;
      const types=new Set([gl.SAMPLER_2D,gl.SAMPLER_CUBE,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,gl.SAMPLER_CUBE_SHADOW,
        gl.INT_SAMPLER_2D,gl.INT_SAMPLER_3D,gl.INT_SAMPLER_CUBE,gl.INT_SAMPLER_2D_ARRAY,
        gl.UNSIGNED_INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_3D,gl.UNSIGNED_INT_SAMPLER_CUBE,gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
      const samplers={};
      for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
        const u=gl.getActiveUniform(program,i);
        if(types.has(u.type))samplers[u.name]=u.size;
      }
      return {samplers, count:Object.values(samplers).reduce((a,b)=>a+b,0),
        pose:f.camera.matrixWorld.toArray(), range:f.blockout.coatings.fine.uniforms.fineRange.value.toArray(),
        performance:window.__forge.performance()};
    });
    assert.equal(result.samplers.fineSheet??0,Number(on));
    assert.ok(result.count<=16,JSON.stringify(result.samplers));
    if(on)assert.equal(result.range[0],xr?2.6:3);
    const file=name+(on?"-on":"-off")+".png";
    await page.screenshot({path:path(file)});
    observations.push({file,switchMs,frameIntervalsMs:intervals,...result});
    assert.deepEqual(errors,[]);
    return result;
  };
  const pair=async (name,x,z,yaw,floor)=>{
    await pose(x,z,yaw,floor);
    const before=await shot(name,false),after=await shot(name,true);
    assert.equal(after.count,before.count+1);
    assert.ok(before.pose.every((v,i)=>Math.abs(v-after.pose[i])<.001),"View moved at "+name);
  };
  const finish=async()=>{
    await toggle(false);
    assert.ok(await page.evaluate(()=>window.__beforeFine===JSON.stringify(window.__forge.theForge().recipe())),"A preview changed the recipe");
  };
  await load("cabin");
  await pose(-2,-4,180);
  await page.waitForFunction(()=>window.__forge.theForge().blockout.doors.some(d=>d.index===0 && d.offset===0));
  // Hold the cabin door closed for this optical comparison. Normally it
  // slides into the wall as soon as a visitor comes within 2.3 metres.
  await page.evaluate(()=>{window.__forge.theForge().blockout.doors.length=0;});
  for(const d of [.5,1.5,4]){
    await pair("wood-"+d,-4,-.2-d,180);
    await pair("stone-"+d,-4.8+d,-2.5,90);
    await pair("door-"+d,-2,-.14-d,180);
    // Shelves and lamp bodies are separate meshes. Check their backing walls.
    await pair("shelves-"+d,-4.2,-4.8+d,0);
    await pair("lamp-"+d,.1,-4.8+d,0);
  }
  // Exterior, so the full approach fits. Extra samples around the fade.
  for(const d of [6,3.1,2.9,2.5,2,1,.5]){
    await pose(-4,d,0);
    await shot("approach-"+d,true);
  }
  await finish();
  await load("bunker");
  await pair("bunker-guard",4.8,7.2,0,0);
  await pair("bunker-door",-5,-1,-90,0);
  await finish();
  assert.deepEqual(errors,[]);
  console.log("PASS",device,observations.length,"pictures in", Date.now()-started,"ms");
} finally {
  clearTimeout(ending);
  writeFileSync(path("readings.json"),JSON.stringify({device,errors,observations},null,2));
  await browser.close();
}
