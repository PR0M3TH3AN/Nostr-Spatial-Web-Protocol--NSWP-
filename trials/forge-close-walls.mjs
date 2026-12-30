// node --import tsx trials/forge-close-walls.mjs <dist> <out> desk|headset   (--quest-tour build)
// Left and right are the same eye in ONE frame, with just the closest detail absent / present.
// Native pixels, no resizing or exposure correction. A window, a sign or a change of daylight can't pass as grain.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { watch, LIMITS, holdLights } from "./program-limits.mjs";
import { old } from "./forge-old-room.mjs";
import { newRecipe, recipeText } from "../sites/forge/src/voxel/recipe.ts";

const [dist, out, device] = process.argv.slice(2);
if (!out || !["desk", "headset"].includes(device)) throw Error("Expected <dist> <out> desk|headset");
const worn = device === "headset";
const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const fresh = newRecipe(77);
const made = recipeText({ ...fresh, terrain: { baseMm: 4000, heightMm: 0 }, studio: {
  ...old.studio, blocks: old.studio.blocks.map(b => ({ ...b, y: 4000 })), lights: old.studio.lights.map(l => ({ ...l, y: 6300 })) } });
const recipes = { "new-room": made, "saved-long-ago": JSON.stringify(old) };
// Surface point in world meters, foot height and direction looking squarely at it.
// On the east return at the pump house the brick runs uninterrupted past the end of the stained glass.
const walls = {
  ferry: [-1.8, -14.3, 4.05, 0], bunker: [-1.5, 4.3, .05, 0], cabin: [3, -.2, .15, 180],
  lantern: [0, -4.3, .17, 0], orchard: [3.5, -15.28, 4.85, 0], "pump-house": [3.8, -8.85, 4.15, -90],
  guard: [2.8, 6.9, .05, 90], "new-room": [0, -5.8, 4.05, 0], "saved-long-ago": [0, -5.8, .05, 0],
};

function pair() {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), fine = f.blockout.coatings.fine;
  const { closeSheets, closeParts } = fine.close.uniforms;
  if (!fine.close.on || !closeSheets.value || !closeParts.value[0]) throw Error("No close layer " + JSON.stringify(fine.told));
  return new Promise((resolve, reject) => {
    const draw = r.render;
    let skip = 2; // Wait in main pictures, including when only the XR session is ticking.
    r.render = function (scene, camera) {
      if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera || skip-- > 0) return draw.call(this, scene, camera);
      r.render = draw;
      const saved = closeParts.value;
      try {
        const vp = r.xr.isPresenting && r.xr.getCamera().cameras[0].viewport;
        const [x,y,w,h] = vp ? vp.toArray() : [0,0,gl.drawingBufferWidth,gl.drawingBufferHeight];
        const size = Math.min(320, w, h), n = size * size;
        const canvas = document.createElement("canvas");
        canvas.width = 2 * size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        function crop(parts, side) {
          closeParts.value = parts;
          draw.call(r, scene, camera);
          const pixels = new Uint8Array(4 * n), image = ctx.createImageData(size, size);
          gl.readPixels(x + ((w-size)>>1), y + ((h-size)>>1), size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          for (let j=0; j<size; j++) image.data.set(pixels.subarray(j*size*4,(j+1)*size*4), (size-1-j)*size*4);
          ctx.putImageData(image, side*size, 0);
          return Float32Array.from({ length:n }, (_,i) => .213*pixels[4*i]+.715*pixels[4*i+1]+.072*pixels[4*i+2]);
        }
        const left = crop([0,0,saved[2]], 0), right = crop(saved, 1), delta = right.map((v,i) => v-left[i]);
        // Luminance standard deviation and RMS difference from four neighbors two pixels away, in 8-bit steps.
        // Also measure the detail alone, across the crop, so even a high-contrast plain wall fails.
        function contrast(a) {
          let sum=0, squares=0, edges=0, changed=0;
          for (let i=0;i<n;i++) {
            const v=a[i]; sum+=v; squares+=v*v;
            if (i<size*2 || i>=n-size*2 || i%size<2 || i%size>=size-2) continue;
            const edge=v-.25*(a[i-2]+a[i+2]+a[i-2*size]+a[i+2*size]);
            edges+=edge*edge;
            if (Math.abs(edge)>.25) changed++;
          }
          return { mean:sum/n, rms:Math.sqrt(Math.max(0,squares/n-(sum/n)**2)), fine:Math.sqrt(edges/(size-4)**2), fraction:changed/(size-4)**2 };
        }
        resolve({ png:canvas.toDataURL(), eye:f.localEye.toArray(), size, off:contrast(left), on:contrast(right), detail:contrast(delta) });
      } catch (e) { reject(e); } finally { closeParts.value = saved; }
    };
  });
}

const start = Date.now(), errors = [], results = {}, most = { f:0, v:0, t:0 };
mkdirSync(out, { recursive:true });
const browser = await chromium.launch({ channel:"chrome", headless:true, args:[...SEALED(), ...GRAPHICS, "--mute-audio"] });
const deadline = setTimeout(() => { errors.push("Trial deadline"); void browser.close(); }, 190000);
async function visit(id, [x,z,floor,yaw]) {
  const ctx = await browser.newContext({ serviceWorkers:"block", viewport:worn ? { width:1680,height:880 } : { width:1000,height:700 },
    ...(worn && { deviceScaleFactor:2, userAgent:quest }) });
  const row = results[id] = { views:{} };
  try {
    await ctx.routeWebSocket(/^wss?:/, ws => ws.close());
    await serveForge(ctx, resolve(dist));
    await ctx.addInitScript(watch, { limits:LIMITS, refuse:false });
    if (worn) await headset(ctx);
    if (recipes[id]) await ctx.route(origin+"/"+id+".json", route => route.fulfill({ contentType:"application/json", body:recipes[id] }));
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(id+" "+e.message));
    page.on("console", m => { if (m.type()==="error" || /shader error|GL_INVALID/i.test(m.text())) errors.push(id+" "+m.text().slice(0,350)); });
    await page.goto(origin+"/?"+(recipes[id] ? "recipe=/"+id+".json" : "tour="+id));
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready);
    await page.evaluate(({ id, tour, worn }) => {
      const t = window.__nswpTest, f = window.__forge.theForge();
      if (t.state["forge-error"] || t.state["forge-open"]?.refused || (tour && t.state["forge-tour"]!==id)) throw Error("World didn't open");
      if (!f.playing) t.controls.run("fg-explore");
      if (worn) { window.__xr.position.set(0,1.6,0); t.controls.run("vr"); }
    }, { id, tour:!recipes[id], worn });
    if (worn) await page.waitForFunction(() => window.__nswpTest.state.xr==="presenting", undefined, { polling:100 });
    for (const cm of [65,35]) for (const angle of [0,40]) {
      const turn=yaw+angle, rad=turn*Math.PI/180, key=[device,id,cm,angle].join("-");
      await page.evaluate(([x,z,floor,turn]) => {
        const f = window.__forge.theForge(), t = window.__nswpTest;
        t.teleport(x,z); f.groundOffset=floor; f.settle=f.lastFoot=f.walkingTarget=null; t.face(turn,0);
      }, [x+cm*.01*Math.sin(rad), z+cm*.01*Math.cos(rad), floor, turn]);
      await page.waitForFunction(() => {
        const f=window.__forge.theForge(), b=f.blockout, { fine, shade }=b.coatings, rooms=shade.rooms;
        return f.ready && !f.settling && !f.switching && !b.settling && fine.state==="drawn" && shade.programs.settled &&
          (!rooms.running || !(rooms.serves?.(b) ?? true) || rooms.ready || rooms.place?.ready);
      }, undefined, { timeout:16000, polling:150 });
      const { png, ...stats } = await page.evaluate(pair);
      writeFileSync(join(out,key+".png"), Buffer.from(png.split(",")[1],"base64"));
      const distance = Math.hypot(stats.eye[0]-x, stats.eye[2]-z);
      row.views[key]={ ...stats, distance };
      if (Math.abs(distance-cm/100)>.07) errors.push(key+" camera missed its mark at "+distance+" m");
      const { off,on,detail }=stats;
      console.log(key, "RMS", off.rms.toFixed(2), on.rms.toFixed(2), "fine", off.fine.toFixed(2), on.fine.toFixed(2), "added", detail.fine.toFixed(2));
      if (on.fine<.08 || detail.fine<.06 || detail.fraction<.005) errors.push(key+" missing close detail");
    }
    // Count the linked programs after the shots so the beam cannot wash out the surface.
    await page.evaluate(holdLights);
    await page.waitForFunction(() => {
      let count=0;
      window.__forge.theForge().kit.scene.traverseVisible(o => { if (o.name==="forge-flashlight") count++; });
      return count===3 && window.__limits().some(p => p.shown && p.torch && p.wall && p.pictures.includes("fineSheet"));
    }, undefined, { timeout:12000, polling:200 }).catch(() => { throw Error("No close wall drawn with flashlights"); });
  } finally {
    const page=ctx.pages()[0];
    if (page && !page.isClosed()) {
      const report = await page.evaluate(() => ({
        programs:window.__limits?.().map(({ f,v,t,torch,shown,wall,pictures }) => ({ f,v,t,torch,shown,wall,grain:pictures.includes("fineSheet") })),
        refused:window.__limits?.unlinked(), state:window.__forge?.theForge?.()?.blockout?.coatings.fine?.told
      })).catch(() => null);
      if (report?.refused?.length || !report?.programs?.length) errors.push(id+" missing or refused program");
      Object.assign(row, report);
      const lit = row.programs?.filter(p => p.wall && p.shown && p.torch && p.grain) ?? [];
      if (lit.length) {
        row.litWall = Object.fromEntries(Object.keys(most).map(k => [k,Math.max(...lit.map(p => p[k]))]));
        console.log(id,"lit wall high water marks",row.litWall);
      }
      for (const p of row.programs ?? []) for (const name of Object.keys(most)) {
        most[name]=Math.max(most[name],p[name]);
        if (p[name]>LIMITS[name]) errors.push(id+" "+name+" "+p[name]+" > "+LIMITS[name]);
      }
    }
    await ctx.close();
  }
}
try {
  for (const [id, wall] of Object.entries(walls)) {
    if (!browser.isConnected()) break;
    try { await visit(id,wall); } catch (e) { errors.push(id+" "+e.message.slice(0,400)); }
  }
} finally {
  clearTimeout(deadline);
  await browser.close();
  const seconds=(Date.now()-start)/1000;
  writeFileSync(join(out,device+"-walls.json"),JSON.stringify({ seconds,most,limits:LIMITS,errors,results },null,2));
  console.log(device,seconds,"s, program peaks",most);
}
if (errors.length) throw Error(errors.join("\n"));
