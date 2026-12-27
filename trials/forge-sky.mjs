// node --import tsx trials/forge-sky.mjs <dist> <out> desk|headset
// A still Pump House yard, then the same view after a cloud has travelled.
// The only source of files is the build. No account, relays or server.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [folder, output, device] = process.argv.slice(2);
assert.ok(folder && output && ["desk", "headset"].includes(device), "Supply dist, out and desk or headset");
const dist = resolve(folder), xr = device === "headset", out = resolve(output);
mkdirSync(out, { recursive: true });
const file = name => join(out, "forge-sky-" + device + "-" + name);
const started = Date.now(), errors = [], results = [];
const stop = setTimeout(() => { console.error("Forge sky exceeded 58 s"); process.exit(2); }, 58000);
stop.unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: xr ? 1600 : 1280, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many active/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
  const press = async id => assert.ok(await page.evaluate(id => window.__nswpTest.controls.run(id), id), id);
  // XR replaces the camera orientation every frame. Pitch the simulated
  // headset too, so the solar disc is in view on both devices.
  const face = (yaw,pitch) => page.evaluate(([yaw,pitch])=>{
    window.__nswpTest.face(yaw,pitch);
    if(window.__xr){
      const a=pitch*Math.PI/360;
      window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));
    }
  },[yaw,pitch]);
  const shot = async name => {
    await page.waitForTimeout(200);
    return page.screenshot({ path: file(name + ".png") });
  };
  const compare = async (name, a, b) => {
    const data = await page.evaluate(async shots => {
      const images = await Promise.all(shots.map(encoded => createImageBitmap(new Blob(
        [Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], { type:"image/png" }))));
      const canvas = document.createElement("canvas"), { width, height } = images[0];
      canvas.width = width*2;
      canvas.height = height+46;
      const g=canvas.getContext("2d");
      g.fillStyle="#13212b";
      g.fillRect(0,0,canvas.width,canvas.height);
      g.fillStyle="white";
      g.font="bold 22px sans-serif";
      images.forEach((im,i)=>{
        g.drawImage(im,i*width,46);
        g.fillText(i?"B    Cloud towers":"A    Cloud banks",i*width+18,31);
        im.close();
      });
      return canvas.toDataURL().split(",")[1];
    }, [a,b].map(p => p.toString("base64")));
    writeFileSync(file(name+"-comparison.png"),Buffer.from(data,"base64"));
  };
  await page.goto(origin + "/?recipe=/pump-house.json", { timeout: 15000 });
  await page.waitForFunction(() => {
    const f = window.__forge?.theForge();
    return window.__nswpTest?.state?.["forge-ready"] && f?.ready && f.root && !f.switching && !f.transitioning;
  }, null, { timeout: 20000 });
  let root = await page.evaluate(() => {
    const f = window.__forge.theForge(), b = f.blockout;
    if (b.atmosphere.cloudShadows || !b.state.plants?.length || !b.state.atmosphere) throw Error("Expected Pump House with preview off");
    // As for a slider drag, keep this sky out of the recipe. Hold the clock between shots.
    window.yardSky = () => b.atmosphere.apply({ ...b.state,
      atmosphere: { ...b.state.atmosphere, speed: 0, clouds: 52, pattern: 80, stretch: 30 } }, b.water.sky, b.water.sunlight);
    window.yardSky();
    return f.root;
  });
  if (xr) {
    await page.evaluate(() => window.__xr.position.set(0, 1.6, 0));
    if (!await page.evaluate(() => window.__nswpTest.state.xr === "presenting")) await press("vr");
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting" && window.__forge.theForge().inXR);
    await page.evaluate(() => window.__forge.freezeBudget(true));
    await press("arm-sky");
  } else {
    await page.getByLabel("Forge workspace", { exact: true }).locator('[data-tool="Sky"]').click();
  }
  // Exercise the actual row twice. A second press must still be available on the wrist.
  for (const on of [false, true]) {
    await shot("control-" + (on ? "on" : "off"));
    if (xr) await press("fg-day-cloud-shadows");
    else await page.getByLabel("Forge inspector", { exact: true }).locator('[data-id="fg-day-cloud-shadows"]').click();
    await page.waitForFunction(want => {
      const f = window.__forge.theForge();
      return f.blockout.atmosphere.cloudShadows === want &&
        (!want || !!f.kit.scene.getObjectByName("forge-daylight").material.uniforms.cloudMask?.value.y);
    }, !on);
  }
  if (!xr) await page.getByLabel("Forge inspector", { exact: true }).getByRole("button", { name: "Close", exact: true }).click();
  await press(xr ? "arm-explore" : "fg-explore");
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return f.ready && f.exploring && !f.view.active && !f.transitioning;
  });
  await page.evaluate(() => {
    window.yardSky();
    window.__nswpTest.teleport(0, 9);
    window.__nswpTest.face(0, -6);
  });
  await page.waitForTimeout(650);
  // Stay in Explore for each pair. No editor panel, tool or change of pose between states.
  const take = async (name, on) => {
    await page.evaluate(on => window.__forge.theForge().blockout.atmosphere.setCloudShadows(on), on);
    await page.waitForTimeout(350);
    const data = await page.evaluate(async () => {
      const f = window.__forge.theForge(), b = f.blockout, readings = [], gpu = f.testClock.gpu;
      if (f.sceneFrame || f.benchmarkFrame) throw Error("Another measurement is running");
      gpu.stop();
      f.sceneFrame = (start, calls, triangles, work) => readings.push({ start, calls, triangles, work });
      await new Promise(done => setTimeout(done, 1400));
      f.sceneFrame = undefined;
      const gpuMs = gpu.take();
      gpu.stop();
      const u = f.kit.scene.getObjectByName("forge-daylight").material.uniforms;
      return { root: f.root, sun: b.atmosphere.reading().sunPower, glint: b.water.sunlight.w,
        pose: f.camera.matrixWorld.toArray(), eyes: window.__nswpTest.drawn().views, mask: u.cloudMask.value.toArray(),
        style:u.cloudStyle.value, gpuMs, readings };
    });
    results.push({ name, on, ...data });
    assert.equal(data.root, root);
    assert.equal(data.eyes, xr ? 2 : 1);
    assert.ok(data.readings.length > 0);
    assert.equal(data.mask[1] > 0, on);
    if (xr) assert.equal(data.mask[3], 0);
    await shot(name + "-" + (on ? "on" : "off"));
    return data;
  };
  for (const name of ["yard", "later"]) {
    if (name === "later") await page.evaluate(() => {
      const b = window.__forge.theForge().blockout, a = b.atmosphere;
      a.apply(b.state, b.water.sky, b.water.sunlight);
      a.update(240, true, false, false, 0, 0, false, b.wind.vector.value);
      window.yardSky();
    });
    const off = await take(name, false), on = await take(name, true);
    assert.ok(on.pose.every((n, i) => Math.abs(n-off.pose[i]) < .001), "View moved between pictures");
    assert.ok(Math.abs(on.glint / off.glint - on.sun / off.sun) < 1e-5, "Glints and sun disagree");
  }
  assert.ok(Math.abs(results[1].sun - results[3].sun) > .01, "A cloud should pass the sun");
  // Look directly at the disc through the very same 240 s of drift. This
  // bearing puts the torn edge across the sun instead of a gap in the bank.
  const passage=await page.evaluate(()=>{
    const f=window.__forge.theForge(), b=f.blockout;
    const u=f.kit.scene.getObjectByName("forge-daylight").material.uniforms;
    const later=u.drift.value.toArray();
    const set=t=>{
      u.drift.value.set(later[0]*t,later[1]*t);
      b.atmosphere.apply({...b.state,azimuth:337,atmosphere:{...b.state.atmosphere,
        speed:0,clouds:52,pattern:10,stretch:30}},b.water.sky,b.water.sunlight);
    };
    window.sunPatch=set;
    set(0);
    return later;
  });
  await face(89.12,46.06);
  for(const [name,t] of [["sun-covered",0],["sun-clear",1]]){
    await page.evaluate(t=>window.sunPatch(t),t);
    await shot(name);
    results.push({ name, drift:passage.map(n=>n*t), ...await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      return {sun:b.atmosphere.reading().sunPower,glint:b.water.sunlight.w};
    })});
  }
  assert.ok(results.at(-1).sun>results.at(-2).sun,"The sun must brighten as the cloud clears");
  // Query the driver only after the timed pictures. Count arrays by length.
  const programs = await page.evaluate(() => {
    const { renderer } = window.__forge.theForge(), gl = renderer.getContext();
    const types = new Set(["SAMPLER_2D", "SAMPLER_3D", "SAMPLER_CUBE", "SAMPLER_2D_ARRAY",
      "SAMPLER_2D_SHADOW", "SAMPLER_CUBE_SHADOW", "SAMPLER_2D_ARRAY_SHADOW",
      ...["INT", "UNSIGNED_INT"].flatMap(t => ["2D","3D","CUBE","2D_ARRAY"].map(s => t+"_SAMPLER_"+s))].map(k => gl[k]));
    const found = [];
    for (const { program } of renderer.info.programs) {
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      const uniforms = Array.from({ length: count }, (_, i) => gl.getActiveUniform(program, i));
      const has = name => uniforms.some(u => u.name === name);
      if (!has("cloudMask")) continue;
      const kind = has("skyNoise") ? "sky" : has("forgeLayers") ? "terrain" : has("forgeTile") ? "building" : has("forgeWind") ? "tree" : "other";
      const slots = uniforms.filter(u => types.has(u.type)).map(u => ({ name: u.name, count: u.size }));
      found.push({ kind, slots, combined: slots.reduce((n, s) => n + s.count, 0) });
    }
    return found;
  });
  results[3].programs = programs;
  for (const kind of ["sky", "terrain", "building", "tree"])
    assert.ok(programs.some(p => p.kind === kind), "No linked cloud program for " + kind);
  for (const { kind, combined } of programs) assert.ok(combined <= 16, kind + " uses " + combined + " texture units");
  // Warm dome timing excludes the offscreen map. Time its eight slices
  // separately, outside the main GPU queries. No readback in a timed frame.
  const bodies = async name => {
    await page.evaluate(() => {
      const f=window.__forge.theForge(), r=f.renderer, render=r.render, gl=r.getContext();
      const ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
      const queries=[], timings=[];
      r.render=function(scene,camera){
        if(!scene.children[0]?.material?.uniforms?.sourceSky) return render.apply(this,arguments);
        const q=ext && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY) && gl.createQuery();
        if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
        const t=performance.now();
        try{return render.apply(this,arguments);}
        finally{
          timings.push(performance.now()-t);
          if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q);}
        }
      };
      window.finishSlices=()=>{
        r.render=render;
        const valid=ext && !gl.getParameter(ext.GPU_DISJOINT_EXT);
        const gpu=queries.map(q=>{
          const ms=valid && gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)?gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6:null;
          gl.deleteQuery(q);
          return ms;
        });
        return {cpu:timings,gpu};
      };
    });
    const shots=[];
    const flat=await take(name+"-flat",true);
    for(const mode of ["billows","towers"]){
      await page.evaluate(mode=>window.__forge.theForge().blockout.atmosphere.setSkyEffect(mode,true),mode);
      await page.waitForFunction(mode=>{
        const a=window.__forge.theForge().blockout.atmosphere.skyPreview;
        return mode==="billows"?a.uniforms.cloudStyle.value===1:a.uniforms.cloudStyle.value>=2;
      },mode);
      if(mode==="billows"){
        await page.waitForTimeout(200);
        flat.slices=await page.evaluate(()=>window.finishSlices());
        assert.ok(flat.slices.cpu.length>=8);
      }
      const sample=await take(name+"-"+mode,true);
      assert.ok(flat.pose.every((p,i)=>Math.abs(sample.pose[i]-p)<.001),"Cloud comparison moved");
      shots.push(readFileSync(file(name+"-"+mode+"-on.png")));
    }
    await compare(name,...shots);
    await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("towers",false));
  };
  await page.evaluate(()=>{
    const b=window.__forge.theForge().blockout;
    b.atmosphere.apply({...b.state,azimuth:90,atmosphere:{...b.state.atmosphere,
      minutes:423,clouds:48,pattern:48,stretch:8,speed:0}},b.water.sky,b.water.sunlight);
    window.__nswpTest.teleport(14,6);
  });
  await face(180,-5);
  await page.waitForTimeout(700);
  await shot("moor-off");
  await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("valley",true));
  await page.waitForFunction(()=>window.__forge.theForge().blockout.atmosphere.skyPreview.uniforms.valley.value.x>0);
  await shot("moor-on");
  await page.evaluate(async ()=>{
    await window.__forge.theForge().blockout.atmosphere.setSkyEffect("valley",false);
  });
  await face(0,22);
  await bodies("below");
  await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("front",true));
  for(const [name,seconds] of [["wind",3],["dark",7],["rain",12],["light",15.25],["thunder",18]]){
    await page.evaluate(t=>{window.__forge.theForge().blockout.atmosphere.skyPreview.phase=t;},seconds);
    await shot("front-"+name);
    const sample=await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout, a=b.atmosphere.skyPreview;
      return {sun:b.atmosphere.reading().sunPower,gust:b.wind.front,flash:a.uniforms.stormFlash.value,
        rain:b.weather.batch?.mesh.visible,rumble:a.rain.sound};
    });
    results.push({name,...sample});
  }
  await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("front",false));
  // A real river and ridge at dawn. Reenter the simulated headset on the new page.
  await page.goto(origin+"/?recipe=/split-falls.json",{timeout:15000});
  await page.waitForFunction(()=>{
    const f = window.__forge?.theForge();
    return window.__nswpTest?.state?.["forge-ready"] && f?.ready && f.root && !f.switching && !f.transitioning;
  },null,{timeout:15000});
  if(xr){
    await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await press("vr");
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting" && window.__forge.theForge().inXR);
    await page.evaluate(()=>window.__forge.freezeBudget(true));
  }
  await press(xr?"arm-explore":"fg-explore");
  await page.waitForFunction(()=>window.__forge.theForge().exploring && !window.__forge.theForge().transitioning);
  root=await page.evaluate(()=>{
    const f=window.__forge.theForge(), b=f.blockout;
    b.atmosphere.apply({...b.state,azimuth:270,atmosphere:{...b.state.atmosphere,
      minutes:423,clouds:48,pattern:48,stretch:8,speed:0}},b.water.sky,b.water.sunlight);
    window.__nswpTest.teleport(.5,2);
    return f.root;
  });
  await face(0,-3);
  await page.waitForTimeout(850);
  await shot("river-off");
  await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("valley",true));
  await page.waitForFunction(()=>window.__forge.theForge().blockout.atmosphere.skyPreview.uniforms.valley.value.x>0);
  await shot("river-on");
  await page.evaluate(()=>{
    window.__nswpTest.teleport(2,-15);
  });
  await face(180,13);
  await page.waitForTimeout(1100);
  await shot("hill-mist");
  await page.evaluate(()=>window.__forge.theForge().blockout.atmosphere.setSkyEffect("valley",false));
  await shot("hill-clear");
  await bodies("hill");
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(file("readings.json"), JSON.stringify({ device, elapsedMs: Date.now()-started, errors, results }, null, 2));
  await browser.close();
  clearTimeout(stop);
}
