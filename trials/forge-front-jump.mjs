// node trials/forge-front-jump.mjs <joined dist> <out> desk
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { forgeWorld, tellPlaces } from "./forge-place-page.mjs";

// Match a patch in world metres, checking the actual face and rejecting its
// occluders. Light and albedo are linear. Colour has the page's tone and fog.
async function measure({ x, distance, targets }) {
  const f = window.__forge.theForge(), b = f.blockout, world = window.__placeWorld;
  const probes = b.coatings.shade.probes, eye = probes.uniforms.fgProbeEye.value;
  const { w, h, project } = await world.stand(x, 8 + distance, 0, -1, 0);
  const deadline = performance.now()+6000;
  while (!probes.resting() || !eye.w || Math.hypot(eye.x-x,eye.z-8-distance)>.025) {
    if (performance.now()>deadline) throw Error("Probes did not settle at "+[x,8+distance]+" (got "+eye.toArray()+")");
    await new Promise(resolve => requestAnimationFrame(resolve));
  }
  f.renderer.resetState();
  const point = world.read(1), light = world.read(4), paint = world.read(5), colour = world.read(6);
  const samples = {};
  for (const [name, at] of Object.entries(targets)) {
    const uv = project(at), ids = [];
    if (uv) {
      for (let j = Math.max(0, uv[1]-24); j < Math.min(h, uv[1]+25); j++)
        for (let i = Math.max(0, uv[0]-24); i < Math.min(w, uv[0]+25); i++) {
          const k = (i + j*w)*4;
          if (Math.abs(point[k+2]-at[2]) < .002 && Math.abs(point[k]-at[0]) < .043 && Math.abs(point[k+1]-at[1]) < .043) ids.push(k);
        }
    }
    const mean = data => [0,1,2,3].map(c => +(ids.reduce((s, i) => s+data[i+c],0)/ids.length).toFixed(5));
    samples[name] = { count: ids.length, point: mean(point), light: mean(light), paint: mean(paint), colour: mean(colour) };
  }
  return { eye: f.localEye.toArray(), probe: eye.toArray(), lamps:b.roomLamps.length, exposure: b.atmosphere.exposure, fill: b.roomFill.intensity,
    placed: b.coatings.shade.rooms.place.ready, flat: b.boxes.count, edges: b.near.mesh.count, samples };
}

const [dist,out,mode] = process.argv.slice(2);
assert.ok(dist && out && mode === "desk", "Expected <joined dist> <out> desk");
mkdirSync(out, { recursive:true });
const deadline = setTimeout(() => { console.error("190 s deadline"); process.exit(2); },190000);
const browser = await chromium.launch({ channel:"chrome", headless:true, args:[...SEALED(),...GRAPHICS,"--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers:"block", viewport:{ width:960, height:800 } });
  await ctx.routeWebSocket(/^wss?:/, socket => socket.close());
  await serveForge(ctx, resolve(dist));
  await ctx.route("https://collect.relay.bitblocks.network/v1/automatic", route => route.fulfill({
    status:204, headers:{ "access-control-allow-origin":origin, "access-control-allow-methods":"POST", "access-control-allow-headers":"content-type" },
  }));
  await ctx.addInitScript(`(${tellPlaces})(undefined,true)`);
  const page = await ctx.newPage(), errors = [], rows = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type()==="error" || /GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text())) errors.push(m.text().slice(0,500)); });
  page.setDefaultTimeout(80000);
  await page.goto(origin + "/x10/");
  await page.waitForFunction(() => {
    if (!window.__nswpTest?.state["forge-ready"]) return false;
    const f = window.__forge.theForge();
    return f.ready && f.group.visible && !f.transitioning && !f.kit.crossingActive?.() && f.group.userData.x10Tour && !f.group.userData.x10Tour.host.busy() && !f.settling && f.blockout.coatings.shade.rooms.place.ready;
  });
  await page.evaluate(forgeWorld, { appendTargets:false });
  const fourth = await page.evaluate(() => window.__forge.theForge().blockout.state.blocks.some(p => p.z===8000 && p.x===-1270 && p.d===630));
  const walks = [{ x:.2, targets:{ wall:[-1.55,1.45,8] } }];
  if (fourth) {
    Object.assign(walks[0].targets,{ frame:[-.925,1.5,8.32], lintel:[.3,2.69,8.63] });
    walks.push({ x:5, targets:{ ledge:[5,1.085,8.29] } });
  }
  for (const sky of ["evening","noon"]) {
    if (sky==="noon") await page.evaluate(() => {
      const b = window.__forge.theForge().blockout, s = b.state;
      b.atmosphere.apply({ ...s, atmosphere:{ ...s.atmosphere, minutes:720 } }, b.water.sky, b.water.sunlight);
    });
    for (const walk of walks) {
      const first = {};
      for (const distance of [7,6,5.6,5.2,5,4.6,4.1,3.9,3,6]) {
        const row = await page.evaluate(measure, { ...walk, distance });
        rows.push({ sky, distance, ...row });
        if (Math.hypot(row.eye[0]-walk.x, row.eye[2]-8-distance)>.05) errors.push("Wrong position " + row.eye);
        await page.screenshot({ path:resolve(out, rows.length+"-"+sky+"-"+walk.x+"-"+distance+".png") });
        for (const [name, sample] of Object.entries(row.samples)) {
          const where = [sky,name,distance].join(" ");
          if (sample.count<5) { errors.push(where+" missing patch"); continue; }
          const base = first[name] ??= sample;
          for (const key of ["light","colour"]) for (let c=0;c<3;c++) {
            const ref = base[key][c], value = sample[key][c];
            if (!(Math.abs(value-ref) <= .01+.15*ref)) errors.push(where+" "+key+"["+c+"] "+ref+" -> "+value);
          }
        }
      }
    }
  }
  writeFileSync(resolve(out,"front.json"), JSON.stringify({ fourth,rows,errors },null,2));
  assert.deepEqual(errors,[]);
} finally { await browser.close(); clearTimeout(deadline); }
