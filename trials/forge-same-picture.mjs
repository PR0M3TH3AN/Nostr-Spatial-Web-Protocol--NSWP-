// node trials/forge-same-picture.mjs <joined dist> <out> headset [doorways|pool|walls-once|outside|land|culling|batches|masks|windows|light|automatic|places]
// For masks (terrain layers) and windows (terrain behind deep openings), append
// 72 or native. Keep the profile, finish, batches and camera fixed in all three draws.
// For places pass two further paths, the exact placeVertex GLSL from this build and its candidate.
// In each revision, from the repository root, capture the chunk with:
// node --import tsx --input-type=module -e 'await import("./sites/forge/place-switches.js");process.stdout.write((await import("./sites/forge/src/place-light.ts")).placeVertex)' > place.glsl
// LIGHT_BASELINE=1 with light tests the address switch and keeps old lighting in both pictures.
// LAND_FINISH_BASELINE=1 keeps the old finish branch in both pictures of the land control run.
// culling keeps the native ground shader and batching fixed. Each pose prints
// reference, culled, reference counts for each eye. "triangles" counts terrain,
// "plants" counts vegetation. Compare the middle rows across revisions for
// incremental gains. The first row disables all FarLand cuts, including older ones.
// Read back all three pictures in the same XR animation frame and pose.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { watch, LIMITS, holdLights } from "./program-limits.mjs";

function install({doors,pool,once,outside,automatic,land,culling,batches,masks,windows,baseline,farBaseline,floodedBaseline,againBaseline,light,lightBaseline,places}) {
  const f = window.__forge.theForge(), { scene, drawnWith } = f.kit, r = f.renderer, gl = r.getContext();
  const { work } = f.blockout.coatings, keyed = new WeakSet(), sources = new WeakMap();
  const maskPrograms = new Map();
  const pack = batches && f.terrainBatches.begin;
  const ground = (land || automatic) && f.blockout.terrainMaterial(false);
  if (land && ground.coating?.groundActive !== false) throw Error("Expected X10 ground without finishes");
  // Read the submitted range while the per-eye cut is still in force, including packed
  // terrain whose source keys are absent from the outside draw tables. Both windings.
  function countLand(bands, eye, o, g, triangles) {
    const a = o.position.clone(), b = a.clone(), c = a.clone(), center = a.clone();
    const vertex = (v, i) => v.fromBufferAttribute(g.attributes.position, g.index.getX(i)).applyMatrix4(o.modelViewMatrix);
    const inside = p => Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
    const start = g.drawRange.start, end = start + 3 * triangles;
    if (o.isInstancedMesh || !g.index || end > g.index.count) throw Error("Unexpected land geometry");
    for (let i = start; i < end; i += 3) {
      vertex(a, i); vertex(b, i+1); vertex(c, i+2);
      const d = center.copy(a).add(b).add(c).length() / 3;
      const band = bands[d < 10 ? 0 : d < 40 ? 1 : d < 100 ? 2 : 3];
      band.sent++;
      a.applyMatrix4(eye.projectionMatrix); b.applyMatrix4(eye.projectionMatrix); c.applyMatrix4(eye.projectionMatrix);
      if (!inside(a) || !inside(b) || !inside(c)) continue;
      band.inside++;
      const area = Math.abs((b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x)) * 1680 * 1760 / 8;
      if (area < 2) band.small++;
    }
  }
  const plane = (doors||outside) && f.surroundings.plane, inside = plane?.inside;
  if ((doors||outside) && !inside) throw Error("Missing mirror hook");
  if (work.fades !== true) throw Error("Missing default fade branches");
  if (light && work.lightSavings !== !lightBaseline) throw Error("Wrong lighting default");
  const source = gl.shaderSource;
  gl.shaderSource = function (shader, text) {
    if (places && text.includes("void fgPlanePlaced(")) {
      if (!text.includes(places.before)) throw Error("Unexpected place vertex source");
      if (optimized) text = text.replace(places.before, () => places.after);
      sources.set(shader, { optimized });
    } else if (light && text.includes("fgPlaceRead(fgRoomP,fgRoomN);")) {
      const saved = text.includes("int fgGleams="), probes = text.includes("vec4 fgSeen=fgProbeLight");
      if (probes && saved !== text.includes("fgRoomFade>=1. && fgProbeEye.w==1.")) throw Error("Partial light variant");
      sources.set(shader, { saved, probes, length: text.length });
    } else if (!light && text.includes("fineEdge=edgeAxis") && text.includes("if(finishLight.w>.5)")) {
      const joint = text.includes("if(fineClose!=0.){"), shine = text.includes("if(finishLight.y!=0.)");
      if (joint !== shine || joint !== text.includes(".75*pow(clamp(1.-abs(dot(v,normal)")) throw Error("Partial fade variant");
      sources.set(shader, { joint, length: text.length });
    }
    return source.call(this, shader, text);
  };
  // Trial-only references for the three shader changes. Keep the old
  // zero-height rim lookup, shape tests inside the loop, and wet bank
  // calculations in the SAME frame as the optimized draw.
  const sphere = new WeakMap(), references = new Set();
  let optimized = true;
  function automaticView(on) {
    optimized = on;
    f.terrainBatches.far.enabled = on;
    scene.traverse(o => {
      const m = o.material;
      if (!m?.isMaterial) return;
      if (o.isInstancedMesh && o.name.startsWith("forge-object-") && !m.transparent) {
        if (!sphere.has(o)) sphere.set(o, o.intersectsFrustum);
        o.intersectsFrustum = on ? sphere.get(o) : function (view) { return view.intersectsObject(this); };
      }
      const part = m === ground ? "shore" : o.name === "forge-beam-air" ? "beam" : o.name === "forge-damage-far" ? "damage" : "";
      if (!part) return;
      if (!keyed.has(m)) {
        keyed.add(m);
        const key = m.customProgramCacheKey, compile = m.onBeforeCompile;
        m.customProgramCacheKey = function () { return key.call(this) + "@auto=" + part + optimized; };
        m.onBeforeCompile = function (shader, renderer) {
          compile.call(this, shader, renderer);
          if (optimized) return;
          const src = shader.fragmentShader;
          if (part === "shore") shader.fragmentShader = src.replace("if(depth+fleck>-.64){","{");
          if (part === "beam") shader.fragmentShader = src
            .replaceAll("kind==CONE","beamSpan.z>0.").replaceAll("kind==TUBE","beamThin>0.")
            .replace(/if\(beamSpan.z>0.\)sum=beamSum[^]+?part,SHAFT\);/,"sum=beamSum(o,d,t0,part,0);");
          if (part === "damage") shader.fragmentShader = src.replace("float high=0.;",`
            float rim[8]=float[8](0.,0.,0.,0.,0.,0.,0.,0.);
            float a=mod(atan(dot(way,closeB),dot(way,closeA))*1.273240+8.,8.);
            int i=int(a)%8,j=(i+1)%8;
            float high=mix(rim[i],rim[j],fract(a));`);
          if (src === shader.fragmentShader) throw Error("Missing reference for " + part);
          references.add(part);
        };
      }
      m.needsUpdate = true;
    });
  }
  // Force distinct Three program keys, including on the first comparison against already warmed walls.
  function use(on, name) {
    // X10's two wall finishes held coatOn true in the original shader.
    if (masks) {
      ground.landMasks(on);
      if (ground.customProgramCacheKey().includes("-vector") !== on) throw Error("Expected simple world masks");
      return;
    }
    if (windows) { f.roomView.outerTerrain = on; return; }
    if (land) {
      // Compare against the exact individual tile draws, keeping the finish
      // fixed. Do not rebuild or flush the settled cache between pictures.
      if (batches) f.terrainBatches.begin = on ? pack : () => {};
      const finish = !culling && !batches && (!on || baseline);
      if (ground.coating.groundActive !== finish) {
        ground.coating.groundActive = finish;
        ground.land(f.blockout.palette(f.blockout.state));
      }
      // The reference has live bake samplers but no baked pages.
      ground.bake.on.value = finish;
      f.terrainBatches.far.enabled = on && !farBaseline;
      return;
    }
    if (once) { f.roomView.wallsOnce = on; return; }
    if (doors||outside) {
      if (automatic) automaticView(on);
      plane.clear();
      if(outside) {
        // Change just the bank cut at this stop. Keep the joined doorway
        // and terrain visibility decisions identical across the three draws.
        f.roomView.fromOutside=name==="flooded" || on;
        plane.flooded=(!automatic && name==="flooded" || on) && !floodedBaseline;
      }
      if (pool) {
        const water = f.group.getObjectByName("forge-water").material;
        if (on) water.defines.FG_STILL = 1;
        else delete water.defines.FG_STILL;
        water.needsUpdate = true;
      }
      plane.inside = outside||pool||on ? inside : undefined;
      plane.measure = "smaller"; // Same XR dimensions, no alternate-frame reuse.
      // Schedule a fresh ground iterator. A second use of the old iterator would omit terrain.
      f.surroundings.reflect(r, f.meshes.values(), f.localEye, 0);
      if(outside && name==="flooded")f.surroundings.camera.ground.interior=on && !againBaseline;
      // In a dry room no water is near, and none is asked for either way.
      if (!plane.work) { if (!outside) throw Error("No scheduled mirror"); plane.count = 0; }
      return;
    }
    if (places) optimized = on;
    else if (light) work.lightSavings = on && !lightBaseline;
    else work.fades = on;
    scene.traverse(o => {
      for (const m of [o.material].flat()) if (m?.isMaterial) {
        if (!keyed.has(m)) {
          keyed.add(m);
          const key = m.customProgramCacheKey;
          m.customProgramCacheKey = function () { return key.call(this) + (places ? "@places=" + optimized : light ? "@light=" + work.lightSavings : "@fades=" + work.fades); };
        }
        m.needsUpdate = true;
      }
    });
  }
  window.compare = name => new Promise((done, fail) => {
    const render = r.render, direct = r.renderBufferDirect;
    r.render = function (s, c) {
      if (s !== scene || c !== drawnWith.camera || !r.xr.enabled) return render.call(this, s, c);
      r.render = render;
      let walls, measureLand, plants, poolDraws;
      if (pool && !f.group.getObjectByName("forge-water")?.material.defines.FG_STILL)
        throw Error("This sheet did not select the still shader");
      // Keep batching, finish, wind and pose fixed. Only switch the two
      // conservative culls off, on and back off inside this single frame.
      const crowns = new Map();
      if (culling) scene.traverse(o => { if (o.branches?.boxes) crowns.set(o, o.branches); });
      const sizes = land && [0,1].map(() => [0,10,40,100].map(from => ({ from, sent: 0, inside: 0, small: 0 })));
      r.renderBufferDirect = function (eye, world, g, m, o, ...rest) {
        const {calls,triangles} = r.info.render;
        const result = direct.call(this, eye, world, g, m, o, ...rest);
        const i = r.xr.getCamera().cameras.indexOf(eye);
        if (world === scene && i >= 0 && r.info.render.calls > calls) {
          if (land) {
            if (culling && o.userData.formKey !== undefined) plants[i] += r.info.render.triangles - triangles;
            if (m !== ground) return result;
            if (!walls[i].length) {
              const program = r.properties.get(m).currentProgram.program;
              if (masks) {
                const vector = ground.customProgramCacheKey().includes("-vector");
                if (maskPrograms.get(!vector) === program) throw Error("Terrain mask program did not switch");
                maskPrograms.set(vector,program);
              }
              const loc = gl.getUniformLocation(program, "coatOn");
              const active = ground.coating.groundActive;
              if (active ? !loc || gl.getUniform(program, loc) !== true : loc !== null)
                throw Error("Stale land uniform");
              // The 72 profile borrows the index sampler for distant slopes.
              const cached = (windows || masks) && !!r.properties.get(m).uniforms.forgeDistant?.value;
              for (const sampler of ["coatTable","coatStack","forgeBakeIndex","forgeBakeFine","forgeBakeCoarse"]) {
                const expected = active || (sampler === "forgeBakeIndex" && cached);
                if (!!gl.getUniformLocation(program, sampler) !== expected) throw Error("Unexpected binding for " + sampler);
              }
            }
            const count = r.info.render.triangles - triangles;
            if (measureLand) countLand(sizes[i], eye, o, g, count);
            walls[i].push([o.id, 0, count]);
            return result;
          }
          if (once) {
            walls[i].push([o.id,0,r.info.render.triangles-triangles,!!o.wallSource,o.name==="forge-water"]);
            return result;
          }
          if (pool && o.name === "forge-water") {
            const program = r.properties.get(m).currentProgram.program;
            if ((gl.getAttribLocation(program, "impact") < 0) !== !!m.defines.FG_STILL)
              throw Error("Wrong water program");
            poolDraws[i]++;
          }
          if (doors||outside) { walls[i].push([o.id, 0, r.info.render.triangles-triangles]); return result; }
          if (places) {
            const current = r.properties.get(m).currentProgram;
            const vertex = sources.get(current.vertexShader);
            if (vertex) {
              if (vertex.optimized !== optimized) throw Error("Stale place program");
              const location = gl.getUniformLocation(current.program, "fgPlaceOn");
              if (location && gl.getUniform(current.program, location))
                walls[i].push([o.id, 0, o.name.startsWith("forge-object-"), r.info.render.triangles - triangles]);
            }
            return result;
          }
          const variant = sources.get(r.properties.get(m).currentProgram?.fragmentShader);
          if (variant !== undefined) {
            if (light ? variant.saved !== work.lightSavings : variant.joint !== work.fades) throw Error("Stale wall program");
            walls[i].push([o.id, variant.length, variant.probes, m.isMeshStandardMaterial]);
          }
        }
        return result;
      };
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const captures = [];
      const draw = (on, capture) => {
        use(on, name);
        measureLand = land && on && capture;
        if (culling) {
          plants = [0, 0];
          for (const [tree, bounds] of crowns) tree.branches = on ? bounds : undefined;
        }
        if (pool) poolDraws = [0,0];
        walls = [[], []];
        render.call(r, s, c);
        if (!capture) return;
        if (places) captures.push(walls.map(list => ({
          draws: list.length, models: list.filter(a => a[2]).length,
          triangles: list.reduce((n,a) => n + a[3], 0),
        })));
        if (light) captures.push(walls.map(list => ({
          saved: work.lightSavings, probes: list.filter(a => a[2]).length, glossy: list.filter(a => a[3]).length,
          view: f.blockout.coatings.shade.probes.uniforms.fgProbeEye.value.w
        })));
        if (land) captures.push(walls.map((list, i) => ({
          ...(culling ? { plants: plants[i], crowns: crowns.size } : {}),
          coatOn: ground.coating.groundActive, calls: list.length, triangles: list.reduce((n, a) => n + a[2], 0)
        })));
        if (once) captures.push(walls.map(list=>({
          triangles:list.reduce((n,a)=>n+a[2],0),compact:list.some(a=>a[3]),water:list.reduce((n,a)=>n+(a[4]?a[2]:0),0),programs:r.info.programs.length
        })));
        if(outside){
          if(name==="flooded" && (plane.errors || plane.work || plane.reused || plane.status.share < 1))
            throw Error("Flooded reflection unavailable or unsettled");
          const desk = name==="desk" || automatic ? {draws:walls.flat().length, submitted:walls.flat().reduce((n,a)=>n+a[2],0)} : {};
          captures.push({eyes:plane.count,calls:plane.calls,triangles:plane.triangles,water:plane.status.water,...desk});
        }
        if (doors) {
          if (plane.errors || plane.work || plane.reused || plane.status.water !== -2 || plane.status.share < 1)
            throw Error("Mirror unavailable or unsettled");
          if (pool && !poolDraws.every(n => n > 0)) throw Error("No pool in one or both eyes");
          captures.push({ on, eyes: plane.count, calls: plane.calls, triangles: plane.triangles });
        }
        if (!windows && walls.some(a => !a.length)) throw Error("No verified draws in one or both eyes");
        const bytes = new Uint8ClampedArray(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("GL error or lost context");
        return { bytes, ids: JSON.stringify(walls.map(a => a.map(([id]) => id))), lengths: walls.flat().map(([, n]) => n) };
      };
      const b=f.blockout, prior=b.state;
      let door,at;
      // Scene.onBeforeRender calls HeldLight.follow on every redraw. Give
      // the glove lighting transition a single frame time for A/B/A, just
      // like the pose. All shaders still switch and all pixels are checked.
      const held = light && f.heldLight, frameTime = performance.now();
      const follow = held?.follow;
      try {
        if (held) held.follow = function (place, fill, eye, looks, model) {
          return follow.call(this, place, fill, eye, looks, model, frameTime);
        };
        if(once && name==="gate"){
          door=f.group.children.find(m=>m.name==="forge-effects")?.children.find(m=>m.name==="forge-gate" && Math.abs(m.position.z+8.5)<1.5);
          if(!door)throw Error("Missing lab gate");
          at=door.position.z;
          door.position.z=-9.9;
          door.updateMatrixWorld();
        }
        if(once && name==="cut"){
          const i=f.roomView.stats.room, block=prior.blocks[i];
          if(block?.type!=="room")throw Error("No room to cut");
          // Apply an arriving drawing directly to the renderer. No world edit or save.
          const cut={on:"-Z",depth:-block.thickness,points:[[1200,800],[3900,800],[3900,2100],[1200,2100]]};
          const blocks=prior.blocks.slice();
          blocks[i]={...block,cuts:[...(block.cuts??[]),cut]};
          b.apply({...prior,blocks});b.viewer(f.localEye);
        }
        draw(false); draw(true);
        // A wall just cut is a new drawing: what a ridge hides and what the light does are worked out again, a little a picture.
        if (once && name === "cut") {
          const list = () => JSON.stringify(draw(false, true).ids), kept = captures.length;
          for (let last, same = 0, n = 0; same < 6 && n < 120; n++) { const now = list(); same = now === last ? same + 1 : 0; last = now; }
          captures.length = kept;
          draw(true);
        }
        const before = draw(false, true), after = draw(true, true), repeat = draw(false, true);
        if ((!once && !outside && !land && before.ids !== after.ids) || before.ids !== repeat.ids) {
          const [x, y, z] = [before, after, repeat].map(d => JSON.parse(d.ids));
          const only = (p, q) => p.map((list, i) => list.filter(e => !q[i].some(o => String(o) === String(e))).slice(0, 8));
          throw Error("Different draw lists " + JSON.stringify({ name, lengths: [x, y, z].map(l => l.map(e => e.length)), gone: only(x, z), come: only(z, x) }));
        }
        const saved = before.lengths.map((n, i) => n - after.lengths[i]);
        if (!light && saved.some(n => n < 0)) throw Error("Longer fragment source");
        const views = r.xr.getCamera().cameras.map(c => c.viewport.toArray());
        const results = views.map(([x, y, width, height]) => {
          if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > w || y + height > h) throw Error("Invalid viewport");
          let changed = 0, unstable = 0, min = 255, max = 0;
          for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) {
            const p = 4 * (row * w + col);
            min = Math.min(min, before.bytes[p]); max = Math.max(max, before.bytes[p]);
            for (let k = p; k < p + 4; k++) {
              if (before.bytes[k] !== after.bytes[k]) changed++;
              if (before.bytes[k] !== repeat.bytes[k]) unstable++;
            }
          }
          if (min === max) throw Error("Blank eye");
          return { changed, unstable };
        });
        window.pair = { before: before.bytes, after: after.bytes, w, h };
        done({ views, results, captures, sizes, references: [...references], shorterBy: [...new Set(saved)] });
      } catch (e) { fail(e); }
      finally {
        if (held) delete held.follow;
        for (const [tree, bounds] of crowns) tree.branches = bounds;
        if (batches) { f.terrainBatches.begin = pack; f.terrainBatches.far.enabled = true; }
        r.renderBufferDirect = direct;
        if(door){door.position.z=at;door.updateMatrixWorld();}
        if(b.state!==prior && once && name==="cut"){b.apply(prior);b.viewer(f.localEye);}
        if (masks) ground.landMasks(); else use(true);
        render.call(r, s, c); if (doors||outside) plane.measure = undefined; }
    };
  });
  window.png = async name => {
    const { w, h, [name]: bytes } = window.pair, up = new Uint8ClampedArray(bytes.length);
    for (let y = 0; y < h; y++) up.set(bytes.subarray(4*w*y, 4*w*(y+1)), 4*w*(h-y-1));
    // Keep the raw comparison above RGBA. Display RGB even for transparent canvas backgrounds.
    for (let i = 3; i < up.length; i += 4) up[i] = 255;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0);
    return canvas.toDataURL().split(",")[1];
  };
}

const [dist, out, mode, check] = process.argv.slice(2), pool = check === "pool", doors = pool || check === "doorways", once = check === "walls-once", automatic=check==="automatic", outside=check==="outside" || automatic;
const againBaseline = process.env.FLOODED_AGAIN_BASELINE === "1";
const floodedBaseline = process.env.FLOODED_MIRROR_BASELINE === "1";
const farBaseline = process.env.LAND_FAR_BASELINE === "1";
const light = check === "light", lightBaseline = light && process.env.LIGHT_BASELINE === "1";
const places = check === "places" && { before: readFileSync(process.argv[6],"utf8"), after: readFileSync(process.argv[7],"utf8") };
if (places) {
  assert.notEqual(places.before, places.after, "Identical place shaders");
  for (const source of Object.values(places)) assert.ok(source.includes("void fgPlanePlaced("));
}
const culling = check === "culling";
const masks = check === "masks", windows = check === "windows";
const pace = masks || windows ? process.argv[6] ?? "72" : undefined;
if (pace) assert.ok(pace === "native" || pace === "72");
const batches = check === "batches", land = check === "land" || batches || culling || masks || windows, baseline = process.env.LAND_FINISH_BASELINE === "1";
if (culling) assert.ok(!baseline && !farBaseline, "Run culling without land baseline overrides");
assert.ok(dist && out && mode === "headset", "Expected <joined dist> <out> headset");
mkdirSync(resolve(out), { recursive: true });
const timeout = setTimeout(() => { console.error("190 s deadline"); process.exit(2); }, 190000);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: pace === "72" ? { width: 2520, height: 1320 } : { width: 3360, height: 1760 }, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36" });
  await ctx.routeWebSocket(/^wss?:/, socket => socket.close());
  await headset(ctx);
  await ctx.addInitScript(watch, { limits: LIMITS, refuse: false });
  await serveForge(ctx, resolve(dist));
  await ctx.route("https://collect.relay.bitblocks.network/v1/automatic", route => route.fulfill({
    status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type" },
  }));
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(80000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" || /GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text())) errors.push((m.text()+" "+m.location().url).slice(0,500)); });
  await page.goto(origin + "/x10/" + (pace ? "?pace="+pace : lightBaseline ? "?light=baseline" : ""));
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.x10Tour);
  await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return window.__nswpTest.state.xr === "presenting" && f.blockout.coatings.shade.rooms.place.ready && !f.settling && !f.group.userData.x10Tour.host.busy();
  });
  await page.evaluate(install, {doors,pool,once,outside,automatic,land,culling,batches,masks,windows,baseline,farBaseline,floodedBaseline,againBaseline,light,lightBaseline,places});
  await page.evaluate(() => window.__forge.theForge().group.userData.x10Tour.host.begin());
  const poses = pool ? { flooded: { id: "flooded", pitch: -28 } } : automatic ? {
    desk:{id:"desk"}, corridor:{id:"corridor"}, control:{}, flooded:{id:"flooded",pitch:-28},
    yard:{id:"yard"}, road:{id:"road"}, mountain:{id:"mountain"},
    turn:{id:"mountain",turn:90}, ahead:{id:"mountain",forward:3}
  } : places ? {
    desk:{id:"desk"}, control:{}, gate:{id:"lab",yaw:90}, corridor:{id:"corridor"}, lab:{id:"lab"},
    flooded:{id:"flooded",pitch:-28}, yard:{id:"yard"}, road:{id:"road"}, mountain:{id:"mountain"},
  } : light || windows ? {
    desk:{id:"desk"}, corridor:{id:"corridor"}, control:{}, lab:{id:"lab"}, plant:{id:"plant"}, flooded:{id:"flooded",pitch:-28},
  } : land ? {
    yard: { id: "yard" }, road: { id: "road" }, mountain: { id: "mountain" },
    turn: { id: "mountain", turn: 90 }, ahead: { id: "mountain", forward: 3 },
  } : outside ? Object.fromEntries(["desk","corridor","control","lab","plant","flooded","yard","road","mountain"].map(id=>[id,{id}])) : once ? {
    desk:{id:"desk"},corridor:{id:"corridor"},control:{},turn:{yaw:105},lab:{id:"lab"},gate:{id:"lab",yaw:90},
    plant:{id:"plant"},flooded:{id:"flooded",pitch:-28},yard:{id:"yard"},road:{id:"road"},mountain:{id:"mountain"},cut:{yaw:0}
  } : doors ? {
    lab: { id: "lab", yaw: 90 }, corridor: { id: "corridor", yaw: 0 }, plant: { id: "plant", yaw: -90 },
    flooded: { id: "flooded", pitch: -28 }, edge: { id: "flooded", yaw: 90 },
  } : { control: {}, near: { x: 6.8, yaw: -90 }, fade: { x: 5.7, yaw: -90 }, floor: { pitch: -65 } };
  let mirrored = 0;
  const tested = new Set();
  for (const [name, pose] of Object.entries(poses)) {
    const target = await page.evaluate(async ({ pitch = 0, turn = 0, forward = 0, ...pose }) => {
      const tour = window.__forge.theForge().group.userData.x10Tour, b = pitch * Math.PI / 360;
      window.__xr.quaternion.set(Math.sin(b), 0, 0, Math.cos(b));
      const spot = { ...tour.spots.find(s => s.id === (pose.id ?? "control")), ...pose };
      spot.yaw += turn;
      spot.x -= forward * Math.sin(spot.yaw * Math.PI / 180);
      spot.z -= forward * Math.cos(spot.yaw * Math.PI / 180);
      await tour.host.move(spot);
      return spot;
    }, pose);
    await page.waitForFunction(({ x, z }) => {
      const f = window.__forge.theForge();
      return (!f.roomView.preparing) && !f.settling && Math.hypot(f.localEye.x - x, f.localEye.z - z) < .15;
    }, target);
    let pair;
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.waitForTimeout(2000);
      if (culling || masks || windows) await page.evaluate(async () => {
        // Large batches finish over several frames under a shared scan budget.
        const session = window.__forge.theForge().renderer.xr.getSession();
        for (let i = 0; i < 55; i++) await new Promise(resolve => session.requestAnimationFrame(resolve));
      });
      // Which land a ridge hides is worked out a third of a millisecond a picture. While that goes on, even the two
      // reference pictures draw different lists: look again, and fail only if it never comes to rest.
      try { pair = await page.evaluate(name => window.compare(name),name); }
      catch (e) { if (attempt === 2 || !/Different draw lists/.test(e.message)) throw e; console.log(name, "still settling"); continue; }
      if (pair.results.every(r => !r.unstable)) break;
    }
    if (pace) {
      const [w,h]=pace==="72"?[1260,1320]:[1680,1760];
      assert.deepEqual(pair.views,[[0,0,w,h],[w,0,w,h]]);
    }
    for (const part of pair.references) tested.add(part);
    console.log(name, land || light || places ? JSON.stringify(pair) : pair);
    if (places) {
      const [a,b,c] = pair.captures;
      assert.deepEqual(a,b);
      assert.deepEqual(a,c);
      if (name==="desk") assert.ok(a.every(eye => eye.models > 0 && eye.draws > eye.models));
    }
    if (light) for (const eye of [0,1]) {
      const draws = pair.captures.map(row => row[eye]);
      assert.deepEqual(draws.map(d => d.saved), [false, !lightBaseline, false]);
      assert.ok(draws.every(d => d.probes && d.view === 1), "Missing active room probes");
      if (name === "desk") assert.ok(draws.every(d => d.glossy), "No glossy surfaces at desk");
    }
    if (land) for (let i = 0; i < 2; i++) {
      const [a,b,c] = pair.captures.map(rows => rows[i]);
      assert.deepEqual(a, c);
      if (masks) { assert.deepEqual(a,b); continue; }
      if (windows) {
        if (name === "desk") assert.ok(a.calls > 0 && b.calls < a.calls && b.triangles < a.triangles, "No terrain saved at desk");
        continue;
      }
      if (batches) {
        assert.equal(a.coatOn, false);
        assert.equal(b.coatOn, false);
        if (name==="road") assert.ok(b.calls<a.calls, "No batching gain on the road");
        continue;
      }
      if (culling) {
        assert.equal(a.coatOn, false);
        assert.equal(b.coatOn, false);
        assert.ok(b.plants <= a.plants && b.triangles <= a.triangles && b.calls <= a.calls);
        if (name === "yard") assert.ok(a.crowns && b.plants < a.plants, "No hidden tree rejected");
        if (name === "mountain") assert.ok(b.triangles < a.triangles, "No hidden terrain rejected");
        continue;
      }
      assert.equal(a.coatOn, true);
      assert.equal(b.coatOn, baseline);
      assert.ok(b.calls <= a.calls && b.triangles <= a.triangles);
      if (farBaseline) assert.equal(b.triangles, a.triangles);
      else if (name === "mountain") assert.ok(b.triangles < a.triangles, "No distant land saved");
    }
    for (const k of ["before", "after"]) writeFileSync(resolve(out, name + "-" + k + ".png"), Buffer.from(await page.evaluate(k => window.png(k), k), "base64"));
    if (doors) {
      const wet = pose.id === "flooded";
      assert.deepEqual(pair.captures.map(m => m.eyes), [2, wet ? 2 : 0, 2]);
      if (pool) {
        const [a,b,c] = pair.captures;
        assert.deepEqual(a,c);
        assert.deepEqual({...a,on:true},b);
      }
      assert.ok(pair.captures[0].calls > 0 && pair.captures[1].calls <= pair.captures[0].calls);
    }
    if(outside && name==="flooded"){
      const [a,b,c]=pair.captures;
      assert.deepEqual(a,c);
      assert.equal(b.eyes,2);
      assert.equal(b.water,-2);
      assert.ok(b.calls>0 && b.calls<=a.calls);
      if(floodedBaseline||againBaseline)assert.deepEqual(a,b);
      else if (!automatic) assert.ok(b.triangles<a.triangles,"No flooded mirror triangles saved");
    }
    if(outside && ["yard","road","mountain"].includes(name))mirrored+=pair.captures[0].eyes;
    if(outside && ["yard","road","mountain"].includes(name)&&pair.captures[0].water===-2)
      assert.equal(pair.captures[1].eyes,0,"Hidden still mirror");
    if (once) for (let i=0;i<2;i++) {
      const [a,b,c]=pair.captures.map(rows=>rows[i]);
      assert.deepEqual(a,c);
      assert.equal(a.compact,false);
      assert.equal(a.programs,b.programs);
      if(name==="control")assert.ok(a.water && !b.water && b.compact && b.triangles<a.triangles);
      if(name==="flooded")assert.ok(b.water>0 && b.water<a.water,"Flooded sheet did not shrink");
      if(["yard","road","mountain"].includes(name))assert.ok(b.triangles<=a.triangles);
    }
    assert.equal(pair.results.length, 2);
    assert.ok(pair.results.every(r => !r.unstable && !r.changed), "Unstable or different picture");
  }
  if (automatic) assert.deepEqual([...tested].sort(), ["beam","damage","shore"]);
  if (outside && !automatic) assert.ok(mirrored > 0, "Outdoors nothing was mirrored before either, so this showed nothing");
  if (land && !windows) {
    await page.evaluate(holdLights);
    // Asked from outside: the live page's own rules refuse the reading's formulas inside a waiting function.
    const lit = () => page.evaluate(() => {
      let n = 0;
      window.__forge.theForge().kit.scene.traverseVisible(o => { if (o.name === "forge-flashlight") n++; });
      return [n, n === 3 && window.__limits().some(p => p.shown && p.torch && p.pictures.includes("forgeLayers"))];
    });
    let seen; const until = Date.now() + 20000;
    while (!(seen = await lit())[1] && Date.now() < until) await page.waitForTimeout(300);
    assert.ok(seen[1], seen[0] + " of 3 flashlights, or none of them on the land");
  }
  await page.evaluate(() => window.__forge.theForge().group.userData.x10Tour.host.restore());
  const limits = await page.evaluate(() => {
    const rows = window.__limits();
    const peak = Object.fromEntries(["f", "v", "t"].map(k => [k, Math.max(...rows.map(r => r[k]))]));
    return { count: rows.length, peak, errors: [...rows.filter(r => r.over.length), ...window.__limits.unlinked()] };
  });
  console.log("Linked programs", limits.count, "peak", limits.peak);
  assert.ok(limits.count);
  assert.deepEqual([...errors, ...limits.errors], []);
} finally { await browser.close(); clearTimeout(timeout); }
