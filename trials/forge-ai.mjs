// node trials/forge-ai.mjs <built Forge> <pictures> desk|headset [tavern|chapel|cabin|skylight|hut|friendly]
// One disposable drawing. No invitation, account, agent process, service worker or relay.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS, fulfill, siteRules } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { campDrawing, campsite } from "./forge-ai-camp.mjs";

import { slowPictures } from "./forge-ai-frames.mjs";
import { orders,order } from "./forge-ai-orders.mjs";
import { orderDrawing } from "./forge-ai-sites.mjs";
import { enterRoom,prepareRoom,finishedFrame } from "./forge-ai-light.mjs";
import { tavern } from "./forge-ai-inn.mjs";

const [folder, out, mode, place="campsite"] = process.argv.slice(2);
assert.ok(folder && out && ["desk", "headset"].includes(mode), "Give dist, out and desk or headset.");
const requested=Object.hasOwn(orders,place);
assert.ok(requested||["campsite","tavern"].includes(place));
const inn=place==="tavern";
const dist = resolve(folder), xr = mode === "headset", file = name => join(out, "forge-ai-" + (inn||requested?place+"-":"") + mode + "-" + name);
mkdirSync(out, { recursive: true });
const started = Date.now();
const deadline = setTimeout(() => { console.error(place+" exceeded 58 seconds"); process.exit(2); }, 58000);
deadline.unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: xr ? 1600 : 1280, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  const flat = requested?orderDrawing(place):campDrawing(), plants = flat.studio.plants;
  await ctx.route(origin + "/camp.json", route => fulfill(route, { status: 200, headers: siteRules(dist)("/camp.json"),
    contentType: "application/json", body: JSON.stringify(flat) }));
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 500)); });
  await page.goto(origin + "/?recipe=/camp.json", { timeout: 20000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"], null, { timeout: 22000 });
  const start = page.getByRole("button", { name: "Start creating", exact: true });
  if (await start.isVisible()) await start.click();
  if (xr) {
    await page.evaluate(() => {
      window.__xr.position.set(0, 1.6, 0);
      if (window.__nswpTest.state.xr !== "presenting") window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  }
  await page.evaluate(() => window.__forge.theForge().explore(true));
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return f.playing && !f.view.active && f.ready && !f.transitioning;
  });
  // Outside the timed frames. Include arrays and both stages, so this is a conservative count.
  const slots = () => page.evaluate(() => {
    const renderer = window.__forge.theForge().renderer, gl = renderer.getContext();
    const samplers = new Set([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE_SHADOW,
      gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D,
      gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D,
      gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
    const programs = [];
    for (const { name, program } of renderer.info.programs) {
      if (!program || !gl.isProgram(program) || !gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
      const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS), textures = [];
      let count = 0;
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(program, i);
        if (!u || !samplers.has(u.type)) continue;
        count += u.size;
        textures.push([u.name, u.size]);
      }
      if (count) programs.push({ name, count, textures });
    }
    return { max: Math.max(0, ...programs.map(p => p.count)), programs };
  });
  if(inn||requested)await prepareRoom(page);
  if(requested){
    const root=await page.evaluate(async()=>{
      window.__nswpTest.teleport(0,23);
      const f=window.__forge.theForge();
      if(f.guest?.allowed.open)throw Error("Invitation open");
      const b=window.campBuilder=await window.__forge.builder("Pip");
      b.landing.keeps=false;
      await b.workshop.rehearse();
      return f.root;
    });
    const off=await slots();
    let changed=false;
    const run=async(command,input)=>{
      if(command==="inspect"&&!input.steps&&(changed||place==="friendly")){
        const [x,,z]=input.views.find(v=>v.name==="threshold").eye;
        await enterRoom(page,x,z);
      }
      const a=await page.evaluate(([c,i])=>window.campBuilder.run(c,i),[command,input]);
      if(command==="inspect"&&!input.steps&&!changed&&place==="friendly")await page.evaluate(()=>{
        window.__forge.theForge().roomLight(false);
        window.__nswpTest.teleport(0,23);
      });
      if(command==="build"&&a.ok&&!input.try)changed=true;
      return a;
    };
    const result=await order(orders[place],run);
    const on=await slots();
    writeFileSync(file("order.json"),JSON.stringify({...result,textureSlots:{off,on},elapsedMs:Date.now()-started}));
    for(const phase of ["before","after"])for(const p of result[phase].images){
      assert.match(p.name,/^[a-z]+$/);
      writeFileSync(file(phase+"-"+p.name+".png"),Buffer.from(p.png.split(",")[1],"base64"));
    }
    assert.equal(await page.evaluate(async()=>{
      const f=window.__forge.theForge();
      window.__nswpTest.teleport(0,23);
      f.roomLight(null);
      await f.undoBuilt();
      window.campBuilder.gone();
      return f.root;
    }),root,"One Undo restores the drawing");
    assert.equal(result.kept,false);
    assert.ok(on.max&&off.max&&on.max<=16&&off.max<=16,"Check shader samplers");
    assert.deepEqual(result.missing.filter(name=>name!=="chapel bell"),[],"Join store furniture and build with fittings");
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.before.images.map(i=>[i.eye,i.aim]),result.after.images.map(i=>[i.eye,i.aim]));
    assert.equal(result.before.source,"Rendered world");
    assert.equal(result.after.lighting,"passed",JSON.stringify(result.after.issues));
    assert.deepEqual(result.after.issues,[]);
    console.log(place,mode,result.notes,result.budget.line);
  }else{
  // Trial-only split of the page clock. Nested timings overlap and must not be added.
  await page.evaluate(() => {
    const f=window.__forge.theForge(), scene=f.kit.scene;
    window.costs={};
    window.timePart=(host,key,name)=>{
      const original=host[key];
      if(typeof original!=="function")throw Error("Missing frame probe "+name);
      host[key]=function(...args){
        const start=performance.now();
        try { return original.apply(this,args); }
        finally { window.costs[name]=(window.costs[name]??0)+performance.now()-start; }
      };
    };
    const before=scene.onBeforeRender;
    scene.onBeforeRender=function(...args) {
      const renderer=args[0],xr=renderer.xr;
      if(xr.isPresenting ? xr.enabled && args[2]===xr.getCamera() : !renderer.getRenderTarget())
        window.renderAt=performance.now();
      return before.apply(this,args);
    };
    for(const [host,key,label] of [[f.objects,"apply","synchronousModels"],[f.skybox,"apply","skybox"],
      [f.displays,"apply","signs"],[f.blockout.weather,"update","weather"],[f.blockout,"apply","layout"],[f.blockout,"refreshPlants","plants"],
      [f.blockout.atmosphere,"apply","sky"],[f.blockout.cladding,"apply","paint"],[f.fx,"apply","effects"],
      [f.blockout.planting,"viewer","plant view"],[f.blockout.planting,"draw","plant draw"],
      [f.blockout.planting,"flush","plant bounds"],[f.blockout.planting,"selectDetail","plant detail"],
      [f.blockout,"updateLights","lighting"],[f.objects,"viewer","object view"],
      [f.renderer,"initTexture","texture upload"],[f.renderer,"compile","compile"],[f.fx,"tick","effectsTick"],[f,"updateDetail","detail"]])
      window.timePart(host,key,label);
  });
  const shot = async name => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: file(name + ".png") });
    return page.evaluate(() => window.__nswpTest.where());
  };
  const sample = async (work) => {
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      window.campFrames = [];
      let previous, totals=Object.fromEntries([...f.landing?.figures??[]].map(([k,v])=>[k,v.ms]));
      window.costs={};
      f.sceneFrame = (began, draws, triangles, work) => {
        const steps={};
        for(const [key,value] of f.landing?.figures??[]){
          const delta=value.ms-(totals[key]??0);
          if(delta>0)steps[key]=delta;
          totals[key]=value.ms;
        }
        const landingMs=Object.values(steps).reduce((a,b)=>a+b,0);
        if (window.campFrames.length < 6000) window.campFrames.push({ began, draws, triangles, work,
          frameInterval:previous===undefined?null:began-previous,steps,landingMs,
          beforeRender:window.renderAt-began,render:began+work-window.renderAt,parts:window.costs,
          glow:f.fx.glow?.intensity??0 });
        previous=began;
        window.costs={};
      };
    });
    if (work) await work();
    else await page.waitForTimeout(1200);
    return page.evaluate(() => {
      const f = window.__forge.theForge();
      f.sceneFrame = undefined;
      f.testClock.gpu.stop();
      return window.campFrames;
    });
  };
  await page.evaluate(inn=>{
    window.__nswpTest.teleport(0,inn?13:4.4);
    window.__nswpTest.face(0,inn?8:-15);
    const tilt=inn?Math.PI/45:-Math.PI/24;
    if(window.__xr)window.__xr.quaternion.set(Math.sin(tilt),0,0,Math.cos(tilt));
  },inn);
  await page.waitForTimeout(500);
  const quiet=await sample();
  const before = await page.evaluate(async () => {
    const f = window.__forge.theForge();
    window.campBuilder = await window.__forge.builder("Pip");
    window.campBuilder.landing.keeps = false;
    window.timePart(window.campBuilder,"update","builder");
    return { root: f.root, plants: f.recipe().studio.plants.length, open: f.guest?.allowed.open ?? false };
  });
  assert.equal(before.plants, plants.length);
  assert.equal(before.open, false);
  const run = (command, input) => page.evaluate(([c, i]) => window.campBuilder.run(c, i), [command, input]);
  assert.equal((await run("search", {})).ok, false);
  const from = await shot("off"), off = await sample(), beforeSlots = await slots();
  let built;
  const building = await sample(async () => {
    await page.evaluate(() => window.campBuilder.workshop.rehearse());
    if(inn){
      const world=await run("world",{});
      for(const name of ["bar","stool","barrel","tankard","bottles","lantern","chandelier","bench","trestle"])
        assert.ok(world.store.includes("store:"+name),"Join the tavern store and build with fittings. Missing "+name);
      built=await tavern(run,0,0,{deferInspection:true});
    }else built=await campsite(run,0,0);
  });
  assert.equal(built.kept, false);
  await page.waitForFunction(inn => {
    const e = window.__forge.effects();
    if(inn)return window.__forge.theForge().kit.scene.getObjectByName("forge-weather")?.visible;
    return e.particles > 0 && e.firelight >= 0 && e.shadow;
  },inn);
  const to = await shot("on"), on = await sample();
  let afterSlots = await slots();
  assert.deepEqual(to, from, "The same viewpoint for both pictures");
  assert.ok(on.length && off.length && quiet.length);
  const landing=await page.evaluate(()=>Object.fromEntries(window.campBuilder.landing.figures));
  const s = await page.evaluate(() => window.__forge.recipe().studio);
  let inside=[];
  if(inn){
    assert.match(built.standIn,/robot/);
    assert.equal(s.climate.kind,"Rain");
    assert.equal(s.ranger.actor.name,"Mara");
    assert.equal(s.rules.length,8);
    const hall=await enterRoom(page,0,2.6);
    await page.evaluate(()=>{
      window.__nswpTest.face(0,-7);
      if(window.__xr)window.__xr.quaternion.set(-.06,0,0,Math.sqrt(1-.06**2));
    });
    // The rain outside stays, to be seen through the windows. In here it's dry: the roof is above the visitor.
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge(), scene=f.kit.scene;
      return window.__forge.effects().particles>0 && scene.getObjectByName("forge-station-figure")?.visible && f.blockout.weather.sheltered && f.displays.signals.rules!==undefined;
    });
    await page.waitForTimeout(500);
    inside=await sample();
    const indoors=await slots();
    if(indoors.max>afterSlots.max)afterSlots=indoors;
    const frame=await finishedFrame(page,file("inside.png"));
    const y=s.blocks.find(b=>b.type==="room").y/1000;
    const table=(name,x,z,side)=>({name,eye:[x,y+1.27,z+side*1.04],aim:[x,y+1.26,z-side*.98]});
    const overview=await run("inspect",{});
    const seats=await run("inspect",{views:[table("fireside",-2.25,.48,1),table("return",-2.25,.48,-1)]});
    const snug=await enterRoom(page,5,1.1);
    const side=await run("inspect",{views:[table("snug",6,-.54,1),table("window",6,-.54,-1)]});
    const indoorsSnug=await slots();
    if(indoorsSnug.max>afterSlots.max)afterSlots=indoorsSnug;
    const reviews=[overview,seats,side];
    for(const r of reviews)assert.ok(r.ok,r.error);
    const images=reviews.flatMap(r=>r.images);
    built.review={source:overview.source,frame,hall,snug,images:images.map(({png,...details})=>details),
      lighting:reviews.every(r=>r.source==="Rendered world"&&r.lighting==="passed")&&!frame.tooDark&&!frame.tooOrange?"passed":"failed",
      issues:reviews.flatMap(r=>r.issues)};
    for(const p of images)writeFileSync(file("check-"+p.name+".png"),Buffer.from(p.png.split(",")[1],"base64"));
    writeFileSync(file("check.json"),JSON.stringify({...built.review,standIn:built.standIn,passes:built.passes},null,2));
    await page.evaluate(()=>{
      window.__forge.theForge().roomLight(null);
      window.__nswpTest.teleport(0,13);
    });
  }else{
  assert.equal(s.atmosphere.minutes, 1095);
  assert.equal(s.effects.filter(e => e.kind === "Lamp").length, 1);
  assert.equal(s.lights.length, 1);
  assert.equal(s.paint.effects.light.shadow, 1);
  assert.equal(s.paint.effects.shade.fire, 125);
  assert.ok(s.marks.some(m => m.kind === "clear" && m.radius === 1050));
  assert.equal(s.plants.length, plants.length - 2);
  assert.equal(s.models[0].poses.length,10);
  assert.ok([2,4].includes(s.models[1].poses.length));
  }
  assert.ok(new Set((inn?inside:on).map(f => f.glow).filter(v => v > 0)).size > 1, "Firelight flickers");
  assert.equal(await page.evaluate(async () => {
    const f = window.__forge.theForge();
    await f.undoBuilt();
    return f.root;
  }), before.root, "One Undo restores the grass and the hour");
  await page.evaluate(() => window.campBuilder.gone());
  assert.deepEqual(errors, []);
  function summarize(frames) {
    const ms = frames.map(f => f.work).filter(Number.isFinite).sort((a,b) => a-b);
    const worst=frames.reduce((worst,f)=>f.work>worst.work?f:worst,frames[0]);
    assert.ok(ms.length,"Missing page work");
    const spikes=frames.filter(f=>f.work>4).map(f=>({work:f.work,render:f.render,beforeRender:f.beforeRender,builder:f.parts.builder??0}));
    return { count: ms.length, medianMs:ms[Math.floor(ms.length/2)], worst, spikes,
      peakStepWork:Math.max(...frames.map(f=>f.landingMs)),
      peakInterval:Math.max(...frames.map(f=>f.frameInterval??0)), p95Ms: ms[Math.ceil(ms.length * .95) - 1], maxMs: ms.at(-1), over4ms: ms.filter(t => t > 4).length };
  }
  const pageWork = { quiet:summarize(quiet), ...(inn?{inside:summarize(inside)}:{}), off: summarize(off), building: summarize(building), on: summarize(on) };
  const textureSlots = { off: beforeSlots, on: afterSlots };
  // The scene clock ends before stage generators resume. Count them alongside the next
  // picture as a conservative additional charge and also keep intervals in the raw data.
  const addedMs=Math.max(...building.filter(f=>Number.isFinite(f.work)).map(f=>f.work+f.landingMs))-pageWork.off.medianMs;
  const report = { mode, place, quiet, inside, landing, addedMs, within4ms:addedMs<=4, budget:built.budget, textureSlots, elapsedMs: Date.now() - started, from, to, notes: built.notes, pageWork, off, building, on };
  writeFileSync(file("frames.json"), JSON.stringify(report));
  const spikes=slowPictures(report);
  writeFileSync(file("spikes.json"),JSON.stringify(spikes,null,2));
  console.table(spikes.map(s=>({phase:s.phase,index:s.index,page:s.pageMs,render:s.renderMs,
    landing:s.landingMs,largestPart:s.parts[0]?.join(" "),largestStep:s.steps[0]?.join(" ")})));
  if(inn)console.log("Inspection",built.review.issues,built.standIn);
  console.log("Landing",landing,"Peak above baseline in ms",addedMs);
  console.log(place, mode, report.elapsedMs, "ms. Page work", pageWork, "Max samplers off/on", beforeSlots.max, afterSlots.max);
  assert.ok(beforeSlots.max && afterSlots.max && afterSlots.max <= 16, "Check linked programs against the 16-slot limit");
  if(inn){
    assert.equal(built.review.images.length,8);
    assert.equal(built.review.lighting,"passed",JSON.stringify(built.review));
    assert.deepEqual(built.review.issues,[]);
  }
  }
} finally {
  await browser.close();
  clearTimeout(deadline);
}
