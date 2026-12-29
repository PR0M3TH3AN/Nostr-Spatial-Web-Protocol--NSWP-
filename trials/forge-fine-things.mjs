// The locker and the desk of the guard quarters from close by: painted steel, rust, steel and iron with their own fine detail (build with
// --quest-tour; sites/forge/src/surface-things.ts).
//
//   node trials/forge-fine-things.mjs <dist> <out> [pictures|headset|walk|time …]      no server, no login
//
// pictures  the eye 20 cm, 50 cm, 1 m and 4 m from the locker's door and the desk's top, and closer looks at single things
// headset   the same from a made-up Quest 3S, both eyes
// walk      slow steps towards the door and past it: how much of the picture changes from one step to the next
// parts     what each part of the shader takes: it is drawn without one of them at a time
// savings   each way to make it cheaper, by itself: graphics time as below, one view and one group of them at a time (VIEWS, GROUPS, SECONDS)
// kinds     a picture of each of those
// soft      wood and cloth, in the cabin and the guard quarters: a picture of each without it, in the headset's short kind and in full
// softtime  graphics time of the same three there, as `savings` (VIEWS, SECONDS)
// time      graphics time by A, B, B, A in one page, 1680 x 1760 for each of two eyes, with the layer and without it
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [distArg = "sites/forge/dist", outArg = ".shots/fine-things", ...asked] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), jobs = asked.length ? asked : ["pictures", "headset", "walk", "time"];
mkdirSync(out, { recursive: true });
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
/** What is looked at, and from which side: the eye stands on that line. Metres of the room. The door's face is at x 6.51, the desk's top at y .76. */
const spots = {
  "locker-door": { at: [6.511, 1.24, 4.93], from: [-1, 0, 0] },
  "locker-slant": { at: [6.511, .72, 4.90], from: [-.72, .28, .63] },
  "desk-top": { at: [6.86, .76, 6.24], from: [-.42, .9, .12] },
  "desk-low": { at: [6.42, .76, 6.62], from: [-.90, .36, .25] },
};
const far = [.2, .5, 1, 4];
/** Single things, once each: the eye, and what it looks at. */
const looks = {
  "iron-and-steel-latch": [[6.27, 1.09, 4.90], [6.49, 1.03, 5.07]], "bunk-steel": [[4.95, 1.30, 5.62], [5.25, 1.18, 5.35]],
  "desk-edge": [[6.12, .92, 6.55], [6.34, .75, 6.40]], "locker-plate": [[6.24, 1.74, 4.93], [6.50, 1.70, 4.93]], "old-brass": [[6.24, 1.0, 6.14], [6.40, .80, 6.19]], "rust-foot": [[6.10, .34, 4.95], [6.50, .10, 4.93]], "room": [[4.4, 1.6, 7.2], [6.6, 1.15, 5.4]],
};
/** Wood and cloth, by the room they are in: the eye, and what it looks at. The table's top is at y .75, oak with ends of walnut. */
const soft = {
  cabin: { stand: [[1.2, 4.2], [-2.0, -.9]], spots: { "table": { at: [3.57, .75, -2.95], from: [-.40, .85, -.10] }, "board": { at: [2.75, .75, -2.62], from: [.15, .85, .5] } },
    looks: { "table-slant": [[2.9, .93, -2.35], [3.45, .75, -2.70]], "table-end": [[3.80, .86, -2.02], [3.65, .72, -2.29]], "chair": [[2.95, 1.12, -1.25], [3.22, .80, -1.70]], "stool-and-rack": [[4.05, 1.35, -1.75], [4.50, 1.15, -2.05]], "room": [[1.4, 1.6, -1.0], [3.3, .6, -2.6]] } },
  // Lamplight. The bar's top is at y 1.19: oak, and a rail of walnut along its front.
  lantern: { stand: [[1, 3], [-.9, .6]], spots: { "bar": { at: [2.0, 1.19, -1.53], from: [.10, .60, .75] } }, looks: { "bar-slant": [[1.45, 1.33, -1.10], [2.0, 1.18, -1.60]], "bar-front": [[1.8, 1.15, -1.0], [2.0, .95, -1.55]], "room": [[2.2, 1.72, .5], [1.9, .9, -1.7]] } },
  guard: { stand: [[3.4, 6], [4.7, 7.3]], spots: { "log-cover": { at: [6.74, .79, 5.90], from: [-.60, .75, .28] }, "blanket": { at: [4.75, 1.48, 4.95], from: [.12, .72, .68] } },
    looks: { "blanket-slant": [[4.5, 1.62, 5.55], [4.85, 1.45, 5.00]], "blanket-low": [[4.6, .95, 5.75], [4.75, .50, 5.15]], "room": [[5.9, 1.6, 7.0], [4.6, .9, 4.9]] } },
};
const eyeOf = ({ at, from }, away) => { const n = Math.hypot(...from); return at.map((v, i) => v + from[i] / n * away); };
let bad = 0;
const check = (good, text) => { console.log((good ? "ok   " : "FAIL ") + text); if (!good) bad++; };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function room({ vr = false, view = { width: 1000, height: 750 }, scale = 1, tour = "guard" } = {}) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: scale, serviceWorkers: "block", ...(vr && { userAgent: QUEST }) });
  if (vr) await headset(ctx);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (!/KHR_parallel_shader_compile/.test(m.text()) && /THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 1500)); });
  await page.goto(origin + "/?tour=" + tour);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  // The other rooms hand the Forge out under another name, and have neither the evening nor the walls' rows.
  await page.evaluate((stand) => { window.__forge.theForge ??= window.__forge.it; window.__stand = stand; }, soft[tour].stand);
  if (tour === "guard") await page.waitForFunction(() => window.__forge.theForge().group.userData.close, null, { timeout: 90000 });
  if (vr) { await page.evaluate(() => window.__nswpTest.controls.run("vr")); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); }
  await page.waitForFunction(() => window.__nswpTest.state["forge-fine"]?.state === "drawn" || (!window.__forge.theForge().group.userData.close && window.__forge.theForge().blockout.coatings.fine?.state === "drawn"), null, { timeout: 60000 });
  await page.evaluate(async () => {
    const f = window.__forge.theForge(), e = f.group.userData.evening;
    // Nothing may move between two pictures: a steady bulb, no dust.
    if (e) e.held = { ...e.setup, flicker: "steady", dust: "off" };
    f.frameBudget.hold();
    const own = f.renderer.render;
    // The eye goes where a trial wants it, for this one picture only.
    window.__eye = null;
    window.__shown = 0;
    f.renderer.render = function (scene, camera) {
      const want = window.__eye;
      if (!want || f.renderer.getRenderTarget() || !camera.isPerspectiveCamera || f.renderer.xr.isPresenting) return own.call(this, scene, camera);
      const cam = (window.__cam ??= camera.clone(false));
      window.__scene = scene;
      cam.fov = want.fov ?? 60; cam.near = .02; cam.aspect = camera.aspect; cam.position.set(...want.eye); cam.up.set(0, 1, 0);
      cam.lookAt(...want.to); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      own.call(this, scene, cam);
      window.__shown++;
      if (window.__want) { const done = window.__want; window.__want = null; done(f.renderer.domElement.toDataURL("image/png")); }
    };
  });
  // With it or without, at once: the menu's row would make the other programs beside the picture.
  await page.evaluate(() => {
    const { fine, shade } = window.__forge.theForge().blockout.coatings;
    window.__things = "things" in fine ? (on) => { fine.things = fine.thingsHeld = on; shade.programs.now(); } : null;
    window.__things?.(true);
  });
  await page.waitForTimeout(1500);
  return { page, errors, close: () => ctx.close() };
}
/** One picture with the eye there. The visitor stands near by, so that what is near is there in full. */
async function shoot(page, eye, to, file, fov) {
  const url = await page.evaluate(async ({ eye, to, fov }) => {
    const [x, z] = window.__stand; window.__nswpTest.teleport(Math.min(x[1], Math.max(x[0], eye[0])), Math.min(z[1], Math.max(z[0], eye[2])));
    window.__eye = { eye, to, fov };
    for (let i = 0; i < 6; i++) await new Promise((next) => requestAnimationFrame(next));
    return new Promise((done) => { window.__want = done; });
  }, { eye, to, fov });
  const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  if (file) writeFileSync(join(out, file + ".png"), bytes);
  return bytes;
}
/** In the page: draws both ways from any place, without a frame of the visitor's own in between. */
async function bench(page, [eye, to] = [[5.6, 1.3, 5.6], [6.6, 1.1, 5.2]]) {
  await shoot(page, eye, to);
  return page.evaluate(() => {
    const f = window.__forge.theForge(), R = f.renderer, gl = R.getContext(), fine = f.blockout.coatings.fine, scene = window.__scene, cam = window.__cam.clone(false);
    const was = [R.domElement.width, R.domElement.height, R.getPixelRatio()], range = [fine.uniforms.fineRange.value.x, fine.uniforms.fineRange.value.y];
    window.__bench = {
      gl, fine, chip: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), can: !!window.__things, range,
      size(w, h) { R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; cam.near = .02; cam.updateProjectionMatrix(); },
      back() { R.setPixelRatio(was[2]); R.setSize(was[0] / was[2], was[1] / was[2], false); },
      look(eye, to, fov, side = 0) {
        cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.set(...eye); cam.lookAt(...to); cam.translateX(side);
        cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      },
      draw() { window.__eye = null; R.render(scene, cam); },
    };
    return { chip: window.__bench.chip, can: window.__bench.can, range };
  });
}
/** Each saving by itself, on the full kind, and the headset's own kind (`lean`) with and without what is left of it. */
const groups = {
  order: ["off", "off, inner parts first", "full", "full, inner parts first"],
  reads: ["off", "full", "one sheet", "gloss from numbers", "no tilt", "gone below a pixel", "all four, edge kept"],
  best: ["off", "lean", "all four, edge kept"],
  lean: ["off", "off, tile read once", "full", "lean", "lean, no edge", "lean, no tilt"],
};
/** In the page: sets one of them for every thing in the room. */
async function kinds(page) {
  await page.evaluate(() => {
    const { fine } = window.__forge.theForge().blockout.coatings;
    window.__things(true);
    const materials = new Set(), shapes = new Map();
    window.__scene.traverse((o) => {
      for (const m of [o.material].flat()) if (Object.keys(m?.defines ?? {}).some((k) => k.startsWith("FG_THING_"))) materials.add(m);
      if (o.isMesh && o.parent?.name.startsWith("forge-object-") && o.geometry.index) shapes.set(o.geometry, null);
    });
    // Put on last is drawn first in this build. Backwards it is the order from before.
    for (const g of shapes.keys()) {
      const out = g.index, inner = out.clone(), n = out.count;
      for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) inner.array[i + k] = out.array[n - 3 - i + k];
      shapes.set(g, { out, inner });
    }
    const cut = (name) => (s) => s.replace(new RegExp(name + "=thingSheet\\([^;]*\\);", "g"), name + "=vec4(0.);"), must = (a, b) => (s) => { if (!s.includes(a)) return s; return s.replace(a, b); }, all = (...f) => (s) => f.reduce((t, g) => g(t), s);
    const small = "(1.-smoothstep(.0007,.001,thingPixel))", once = all(must("#include <metalnessmap_fragment>", "float metalnessFactor=metalness;\n#ifdef USE_METALNESSMAP\nmetalnessFactor*=texelRoughness.b;\n#endif\n"),
      must("#include <normal_fragment_maps>", "#ifdef USE_BUMPMAP\nnormal=perturbNormalArb(-vViewPosition,normal,bumpScale*vec2(dFdx(texelRoughness.r),dFdy(texelRoughness.r)),faceDirection);\n#endif\n"));
    // Paint keeps the sheet its ragged edge comes from, bare metal its grain.
    const oneSheet = (s) => (s.includes("vec4 worn") ? cut("worn")(/vec2 gate=/.test(s) ? cut("grain")(s) : s) : s), numbers = must("if(thingGlow>0.)", "if(false)");
    const flat = (s) => s.replace("normal=normalize(normal-thingNear*sign(det)*grad/max(abs(det),1.e-10));", ""), gone = (s) => s.replace(/thingNear=\(1\.-smoothstep\([^;]*?thingFar\)\)/, "thingNear=" + small);
    const readsGone = (s) => s.replace(/float mid=[^;]*?,level=/, "float mid=" + small + ",close=mid,level=");
    const make = {
      "off": [false], "off, inner parts first": [false, , , true], "off, tile read once": [false, false, once], "full": [true], "full, inner parts first": [true, , , true],
      "one sheet": [true, false, oneSheet], "gloss from numbers": [true, false, numbers], "no tilt": [true, false, flat], "gone below a pixel": [true, false, gone], "all four, edge kept": [true, false, all(oneSheet, numbers, flat, readsGone)],
      "lean": [true, true], "lean, no edge": [true, true, (s) => s.replace("if(worn){", "if(false){")], "lean, no tilt": [true, true, (s) => s.replace(/normal=normalize\(abs\(det\)\*normal[^;]*;/, "")],
    };
    let now = "off", backwards = false; const missed = new Set(Object.keys(make).filter((k) => make[k][2]));
    for (const m of materials) {
      const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
      m.onBeforeCompile = function (shader, r) { compile.call(this, shader, r); const change = make[now][2]; if (change) { const was = shader.fragmentShader; shader.fragmentShader = change(was); if (was !== shader.fragmentShader) missed.delete(now); } };
      m.customProgramCacheKey = function () { return key.call(this) + "|" + (make[now][2] ? now : make[now][0] ? make[now][1] ? "lean" : "full" : "off"); };
    }
    window.__kinds = {
      names: Object.keys(make), missed, count: materials.size,
      set(name) {
        const [on, lean = false, , inner = false] = make[(now = name)];
        fine.thingsLean = lean; window.__things(on);
        for (const m of materials) m.needsUpdate = true;
        if (inner !== backwards) { backwards = inner; for (const [g, o] of shapes) g.setIndex(inner ? o.inner : o.out); }
      },
    };
  });
}
/** The eye for a headset's picture. */
const headsetViews = { "50 cm": [eyeOf(spots["locker-door"], .5), spots["locker-door"].at], "20 cm": [eyeOf(spots["locker-door"], .2), spots["locker-door"].at], "middle of the room": [[5, 1.6, 6], [6.6, 1.0, 5.6]] };
/** Graphics time of each of `names` against "off" just before and after it, 1680 x 1760 for each of two eyes. */
async function measured(page, [eye, to], names, seconds) {
  return page.evaluate(async ({ eye, to, names, seconds }) => {
    const b = window.__bench, k = window.__kinds, gl = b.gl, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), rows = Object.fromEntries(names.map((n) => [n, []])), base = [];
    const two = () => { for (const side of [-.032, .032]) { b.look(eye, to, 90, side); b.draw(); } };
    const once = async (name) => {
      k.set(name); two();
      const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); two(); two(); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush();
      for (let i = 0; i < 500 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((next) => setTimeout(next, 0));
      const ms = gl.getParameter(ext.GPU_DISJOINT_EXT) ? NaN : gl.getQueryParameter(q, gl.QUERY_RESULT) / 2e6; gl.deleteQuery(q); return ms;
    };
    b.size(1680, 1760);
    try {
      for (const name of names) { k.set(name); two(); two(); gl.finish(); }
      const until = performance.now() + seconds * 1000;
      while (performance.now() < until) for (const name of names) { const a = await once("off"), x = await once(name), y = await once(name), z = await once("off"); rows[name].push((x + y - a - z) / 2); base.push(a, z); }
    } finally { k.set("full"); b.back(); }
    const sorted = (x) => x.filter(Number.isFinite).sort((p, q) => p - q), at = (x, q) => +x[Math.floor(q * (x.length - 1))].toFixed(2);
    return { base: at(sorted(base), .5), ...Object.fromEntries(Object.entries(rows).map(([n, x]) => { const s = sorted(x); return [n, { more: at(s, .5), from: at(s, .25), to: at(s, .75), n: s.length }]; })) };
  }, { eye, to, names, seconds });
}
function tellRows(title, rows, names) {
  console.log(`     ${title}: ${rows.base.toFixed(2)} ms without it; more than that:`);
  for (const name of names) console.log(`       ${name.padEnd(26)}${rows[name].more.toFixed(2).padStart(6)}   (half between ${rows[name].from.toFixed(2)} and ${rows[name].to.toFixed(2)}, ${rows[name].n} rounds)`);
}
const chosen = (list, env) => (process.env[env] ? process.env[env].split(";") : list);
const jobsOf = {
  async savings() {
    const { page, errors, close } = await room(), told = await bench(page), seconds = +(process.env.SECONDS ?? 55), result = {};
    check(!/swiftshader|llvmpipe|software/i.test(told.chip), "drawn by the graphics chip: " + told.chip);
    await kinds(page);
    for (const view of chosen(Object.keys(headsetViews), "VIEWS")) for (const group of chosen(Object.keys(groups), "GROUPS")) {
      const [eye, to] = headsetViews[view];
      const rows = await measured(page, [eye, to], groups[group], seconds);
      (result[view] ??= {})[group] = rows;
      tellRows(`${view}, ${group}`, rows, groups[group]);
    }
    const missed = await page.evaluate(() => [...window.__kinds.missed]), asked = chosen(Object.keys(groups), "GROUPS").flatMap((g) => groups[g]);
    check(!missed.some((n) => asked.includes(n)), "savings: each change found its place" + (missed.length ? "; not used or not found: " + missed.join(", ") : ""));
    writeFileSync(join(out, `savings-${Date.now()}.json`), JSON.stringify({ chip: told.chip, result }, null, 1));
    check(!errors.length, "savings: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async kinds() {
    const { page, errors, close } = await room();
    await shoot(page, [5.6, 1.3, 5.6], [6.6, 1.1, 5.2]);
    await kinds(page);
    const views = { ...headsetViews, "80 cm": [eyeOf(spots["locker-door"], .8), spots["locker-door"].at], "slant": [eyeOf(spots["locker-slant"], .5), spots["locker-slant"].at], "desk": [eyeOf(spots["desk-low"], .5), spots["desk-low"].at], "latch": looks["iron-and-steel-latch"], "foot": looks["rust-foot"], "bunk": looks["bunk-steel"] };
    for (const name of await page.evaluate(() => window.__kinds.names)) {
      await page.evaluate((name) => window.__kinds.set(name), name);
      for (const [view, [eye, to]] of Object.entries(views)) await shoot(page, eye, to, `kind-${name}-${view}`.replace(/[ ,]+/g, "-"), 60);
    }
    check(!(await page.evaluate(() => window.__kinds.missed.size)), "kinds: each change found its place");
    check(!errors.length, "kinds: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async soft() {
    for (const [tour, { spots, looks }] of Object.entries(soft)) {
      const { page, errors, close } = await room({ tour });
      await shoot(page, ...looks.room);
      await kinds(page);
      const views = { ...Object.fromEntries(Object.entries(spots).flatMap(([name, spot]) => [.2, .5, .8].map((away) => [`${name}-${away * 100}cm`, [eyeOf(spot, away), spot.at]]))), ...looks };
      for (const name of ["off", "lean", "full"]) {
        await page.evaluate((name) => window.__kinds.set(name), name);
        for (const [view, [eye, to]] of Object.entries(views)) await shoot(page, eye, to, `soft-${tour}-${view}-${name}`, 60);
      }
      check(!errors.length, `soft, ${tour}: no shader was turned down` + (errors.length ? ": " + errors[0] : ""));
      await close();
    }
  },
  async softtime() {
    const seconds = +(process.env.SECONDS ?? 40), names = ["off", "lean", "full"], result = {};
    for (const [tour, { spots, looks }] of Object.entries(soft)) {
      const views = Object.fromEntries([...Object.entries(spots).flatMap(([name, spot]) => [.5, .2].map((away) => [`${tour}, ${name}, ${away * 100} cm`, [eyeOf(spot, away), spot.at]])), [`${tour}, middle of the room`, looks.room]]), mine = chosen(Object.keys(views), "VIEWS").filter((v) => views[v]);
      if (!mine.length) continue;
      const { page, errors, close } = await room({ tour }), told = await bench(page, looks.room);
      check(!/swiftshader|llvmpipe|software/i.test(told.chip), "drawn by the graphics chip: " + told.chip);
      await kinds(page);
      for (const view of mine) { result[view] = await measured(page, views[view], names, seconds); tellRows(view, result[view], names); }
      check(!errors.length, `softtime, ${tour}: no shader was turned down` + (errors.length ? ": " + errors[0] : ""));
      await close();
    }
    writeFileSync(join(out, `softtime-${Date.now()}.json`), JSON.stringify(result, null, 1));
  },
  async pictures() {
    const { page, errors, close } = await room();
    // The same page without the layer, where the build has one: what is compared differs in nothing else.
    const sides = await page.evaluate(() => !!window.__things) ? [[true, ""], [false, "-without"]] : [[null, ""]];
    for (const [on, end] of sides) {
    if (on !== null) await page.evaluate((on) => window.__things(on), on);
    for (const [name, spot] of Object.entries(spots)) for (const away of far) {
      let eye = eyeOf(spot, away);
      // Four metres don't fit between the door and the wall behind: along the room.
      if (away > 2) eye = [3.1, 1.55, name.startsWith("desk") ? 7.3 : 7.0];
      await shoot(page, eye, spot.at, `${name}-${away * 100}cm${end}`);
    }
    for (const [name, [eye, to]] of Object.entries(looks)) await shoot(page, eye, to, name + end);
    }
    check(!errors.length, "pictures: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async headset() {
    const { page, errors, close } = await room({ vr: true, view: { width: 1680, height: 880 } });
    for (const [name, spot] of Object.entries(spots)) for (const away of far.slice(0, 3)) {
      const eye = eyeOf(spot, away), d = spot.at.map((v, i) => v - eye[i]);
      await page.evaluate(({ eye, yaw, pitch }) => {
        const xr = window.__xr, s = Math.sin(pitch / 2), c = Math.cos(pitch / 2);
        xr.position.y = eye[1]; xr.quaternion.set(s, 0, 0, c);
        window.__nswpTest.face(yaw, 0); window.__nswpTest.teleport(eye[0], eye[2]);
      }, { eye, yaw: Math.atan2(-d[0], -d[2]) * 180 / Math.PI, pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) });
      await page.waitForTimeout(500);
      writeFileSync(join(out, `headset-${name}-${away * 100}cm.png`), await page.screenshot());
    }
    check(!errors.length, "headset: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async walk() {
    const { page, errors, close } = await room(), told = await bench(page), result = {};
    if (!told.can) { check(false, "walk: this build has no such layer"); return close(); }
    for (const [name, spot] of Object.entries(spots)) result[name] = await page.evaluate(({ at, from }) => {
      const b = window.__bench, W = 840, H = 880, n = Math.hypot(...from), eye = (d) => at.map((v, i) => v + from[i] / n * d), FOV = 60;
      const bytes = new Uint8Array(W * H * 4), read = () => { b.gl.readPixels(0, 0, W, H, b.gl.RGBA, b.gl.UNSIGNED_BYTE, bytes); const out = new Uint8Array(W * H); for (let i = 0; i < out.length; i++) out[i] = (bytes[4 * i] * 54 + bytes[4 * i + 1] * 183 + bytes[4 * i + 2] * 19) >> 8; return out; };
      const both = (go) => ["on", "off"].map((how) => { window.__things(how === "on"); b.draw(); return go(); });
      b.size(W, H);
      try {
        // Towards it, from 2.5 m to 20 cm, three hundredths nearer each time. A pop is one step that changes far more than those beside it.
        const pop = both(() => {
          const steps = []; let last;
          for (let d = 2.5; d > .2; d *= .97) {
            b.look(eye(d), at, FOV); b.draw(); const now = read(); let sum = 0, light = 0;
            for (let i = 0; i < now.length; i++) { light += now[i]; if (last) sum += Math.abs(now[i] - last[i]); }
            if (last) steps.push([sum / now.length, light / now.length]); last = now;
          }
          let worst = 0;
          for (let i = 2; i < steps.length - 2; i++) worst = Math.max(worst, steps[i][0] / Math.max(.2, [steps[i - 2], steps[i - 1], steps[i + 1], steps[i + 2]].map((x) => x[0]).sort((x, y) => x - y)[2]));
          return { worst, light: [steps[0][1], steps.at(-1)[1]] };
        });
        // Sideways by a quarter of a point of the picture: what flickers there changes its light over and over.
        const restless = Object.fromEntries([.3, .6, 1, 1.6, 2.4].map((d) => [d, both(() => {
          const N = 12, step = 2 * d * Math.tan(FOV / 2 * Math.PI / 180) / H / 4, all = [];
          for (let k = 0; k < N; k++) { b.look(eye(d), at, FOV, k * step); b.draw(); all.push(read()); }
          let flips = 0;
          // Lighter, darker and lighter again within one point's width is nothing a sharp picture does.
          for (let i = 0; i < W * H; i++) { let f = 0; for (let k = 1; k + 1 < N; k++) { const p = all[k][i] - all[k - 1][i], q = all[k + 1][i] - all[k][i]; if (p * q < 0 && Math.min(Math.abs(p), Math.abs(q)) >= 6) f++; } if (f >= 2) flips++; }
          return +(100 * flips / (W * H)).toFixed(3);
        })]));
        return { pop, restless };
      } finally { window.__things(true); b.back(); }
    }, spot);
    writeFileSync(join(out, "walk.json"), JSON.stringify(result, null, 1));
    for (const [name, { pop, restless }] of Object.entries(result)) {
      check(pop[0].worst < Math.max(1.6, pop[1].worst * 1.25), `${name}: no step stands out (${pop[0].worst.toFixed(2)} times its neighbours, ${pop[1].worst.toFixed(2)} without)`);
      check(Object.values(restless).every(([on, off]) => on < off + .5), `${name}: nothing flickers while moving, per cent of the picture with and without: ${JSON.stringify(restless)}`);
    }
    check(!errors.length, "walk: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async parts() {
    const { page, errors, close } = await room(), told = await bench(page), result = {};
    if (!told.can) { check(false, "parts: this build has no such layer"); return close(); }
    const views = { "whole room": looks.room, "door, 50 cm": [eyeOf(spots["locker-door"], .5), spots["locker-door"].at] };
    for (const [name, [eye, to]] of Object.entries(views)) result[name] = await page.evaluate(async ({ eye, to }) => {
      const b = window.__bench, gl = b.gl, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), read = (name) => (s) => s.replace(new RegExp(name + "=thingSheet\\([^;]*\\);", "g"), name + "=vec4(0.);");
      const change = {
        all: (s) => s, "no mirror": (s) => s.replace("if(thingGlow>0.)", "if(false)"), "no worn": read("worn"), "no grit": read("grit"), "no grain": read("grain"),
        "no run": (s) => s.replace("if(film*mid>.1)", "if(false)"), "near never": (s) => s.replace("if(thingNear>0.){", "if(thingNear>99.){").replace("if(thingGlow>0.)", "if(false)"),
      };
      window.__things(true);
      const materials = new Set(); window.__scene.traverse((o) => { for (const m of [o.material].flat()) if (Object.keys(m?.defines ?? {}).some((k) => k.startsWith("FG_THING_"))) materials.add(m); });
      let now = "all"; const same = new Set();
      for (const m of materials) {
        const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
        m.onBeforeCompile = function (shader, r) { compile.call(this, shader, r); const was = shader.fragmentShader; if (was.includes("thingNear")) { shader.fragmentShader = change[now](was); if (now !== "all" && shader.fragmentShader === was) same.add(now); } };
        m.customProgramCacheKey = function () { return key.call(this) + "|" + now; };
      }
      const set = (how) => { if (how !== "off") now = how; window.__things(how !== "off"); for (const m of materials) m.needsUpdate = true; };
      const two = () => { for (const side of [-.032, .032]) { b.look(eye, to, 90, side); b.draw(); } }, rows = Object.fromEntries(["off", ...Object.keys(change)].map((k) => [k, []]));
      b.size(1680, 1760);
      try {
        const once = async (how) => {
          set(how); two();
          const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); two(); two(); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush();
          for (let i = 0; i < 500 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((next) => setTimeout(next, 0));
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 2e6; gl.deleteQuery(q); return ms;
        };
        for (const how of Object.keys(rows)) { set(how); two(); two(); }
        // The chip's clock wanders: each is held against its two neighbours without the layer, and only those.
        for (let round = 0; round < 16; round++) for (const how of Object.keys(rows)) {
          const a = await once("off"), x = await once(how), y = await once(how), z = await once("off");
          rows[how].push((x + y - a - z) / 2);
        }
      } finally { now = "all"; b.back(); }
      const middle = (x) => { const s = [...x].sort((p, q) => p - q); return +s[s.length >> 1].toFixed(2); };
      return { materials: materials.size, untouched: [...same], ...Object.fromEntries(Object.entries(rows).map(([k, x]) => [k, middle(x)])) };
    }, { eye, to });
    console.log(JSON.stringify(result, null, 1));
    check(!errors.length, "parts: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
  async time() {
    const { page, errors, close } = await room(), told = await bench(page), result = {};
    if (!told.can) { check(false, "time: this build has no such layer"); return close(); }
    check(!/swiftshader|llvmpipe|software/i.test(told.chip), "drawn by the graphics chip: " + told.chip);
    const views = { "whole room": looks.room, "both, from 1.2 m": [[5.4, 1.45, 5.5], [6.6, 1.0, 5.4]], "door, 50 cm": [eyeOf(spots["locker-door"], .5), spots["locker-door"].at], "door, 20 cm": [eyeOf(spots["locker-door"], .2), spots["locker-door"].at], "desk, 50 cm": [eyeOf(spots["desk-top"], .5), spots["desk-top"].at] };
    for (const [name, [eye, to]] of Object.entries(views)) result[name] = await page.evaluate(async ({ eye, to, rounds }) => {
      const b = window.__bench, gl = b.gl, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!ext) return null;
      const rows = { a1: [], b1: [], b2: [], a2: [] };
      const two = () => { for (const side of [-.032, .032]) { b.look(eye, to, 90, side); b.draw(); } };
      const settle = () => new Promise((next) => setTimeout(next, 0));
      b.size(1680, 1760);
      try {
        for (const on of [true, false]) { window.__things(on); two(); two(); gl.finish(); }
        for (let round = 0; round < (rounds ?? 40); round++) for (const [slot, on] of [["a1", false], ["b1", true], ["b2", true], ["a2", false]]) {
          window.__things(on); two();
          const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); two(); two(); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush();
          for (let i = 0; i < 500 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await settle();
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) rows[slot].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 2e6); else rows[slot].push(NaN);
          gl.deleteQuery(q);
        }
      } finally { window.__things(true); b.back(); }
      const middle = (x) => { const s = [...x].sort((p, q) => p - q); return s[s.length >> 1]; };
      // The chip's clock wanders: each round is held against itself, and the middle one of those counts. `same`: what this makes of no difference at all.
      const each = (go) => rows.a1.map((_, i) => go(rows.a1[i], rows.b1[i], rows.b2[i], rows.a2[i]));
      const more = each((a, x, y, z) => (x + y - a - z) / 2).filter(Number.isFinite).sort((p, q) => p - q), n = more.length;
      return { off: middle([...rows.a1, ...rows.a2].filter(Number.isFinite)), more: middle(more), half: [more[n >> 2], more[(3 * n) >> 2]], same: middle(each((a, x, y, z) => (a - z + y - x) / 2).filter(Number.isFinite)), n };
    }, { eye, to, rounds: name === "whole room" ? 200 : 40 });
    writeFileSync(join(out, "time.json"), JSON.stringify({ chip: told.chip, result }, null, 1));
    for (const [name, r] of Object.entries(result)) {
      const text = `${name}: ${r ? `${r.off.toFixed(2)} ms without, ${r.more.toFixed(2)} more with it (half of all rounds between ${r.half.map((x) => x.toFixed(2)).join(" and ")}); no difference measures ${r.same.toFixed(2)}, ${r.n} rounds` : "no timer here"}`;
      // The goal is the room's. With the eye at a door the door fills the picture, and that is only told.
      if (name === "whole room") check(r && r.more <= .3, text); else console.log("     " + text);
    }
    check(!errors.length, "time: no shader was turned down" + (errors.length ? ": " + errors[0] : ""));
    await close();
  },
};
try { for (const name of jobs) await jobsOf[name](); } finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
