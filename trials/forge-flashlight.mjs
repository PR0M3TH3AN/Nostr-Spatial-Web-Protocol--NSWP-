// The flashlight on a held thing in the Forge: its shadows lie where they have to, and off it isn't there.
//
//   node trials/forge-flashlight.mjs <dist> <out> [desk|day|headset|casters …]      no server, no login, about a minute
//
// After a build with the live Forge's switches, without which the guard quarters don't open:
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --cost-changes --build-mode --library --library-destination --library-furniture --read-survey-van --cast
//
// In the guard quarters a thin post stands between a held lamp and a wall. From where the lens is, where the post stands and how far
// the wall is, this works out where the post's shadow has to be and looks there in the picture: dark, and lit on both sides of it. Then
// the hand turns by 10 degrees (at a desk, where the thing is held still before the eye, the visitor steps aside) and it looks again. In a headset both eyes have to see it at the same place of the wall. Also: taking the
// thing changes nothing in the picture, no picture takes long at the first press, and every program fits a Quest 3S, with other
// people's lamps on as well. In four worlds everything solid in the light has to throw a shadow (all but grass), and behind the post of a
// bunk the wall has to be dark. By day, where the sun has a shadow of its own in the same picture, the light has to shine and the pictures go on.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";
import { LIMITS, watch } from "./program-limits.mjs";

const [distArg = join(ROOT, "sites/forge/dist"), outArg = join(ROOT, ".shots/flashlight"), ...asked] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), cases = asked.length ? asked : ["desk", "day", "headset", "casters"], origin = "https://forge.bitblocks.network", headers = siteRules(dist);
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
/** The longest a picture may take when the light is first turned on, in ms. */
const LONGEST = 50;
let bad = 0;
const check = (good, text) => { console.log((good ? "ok   " : "FAIL ") + text); if (!good) bad++; };

/** Runs in the page: a lamp in a hand, a post, and where the post's shadow has to be. */
function hands() {
  const forge = () => window.__forge.theForge(), scene = () => forge().kit.scene, V = () => forge().group.position.constructor, // In a headset the one that stands in the visitor's own frame; three's own for the two eyes has no parent.
  camera = () => forge().kit.drawnWith.camera;
  const eyesNow = () => { const f = forge(), { xr } = f.renderer, c = camera(); return xr.isPresenting ? xr.getCamera().cameras.map((e) => ({ seen: c.parent.matrixWorld.clone().multiply(e.matrix).invert(), projectionMatrix: e.projectionMatrix })) : [{ seen: c.matrixWorldInverse, projectionMatrix: c.projectionMatrix }]; };
  const lampOn = (who) => { const G = forge().group.constructor, m = new G(), p = new G(); p.name = "flashlight"; m.add(p); scene().add(m); forge().kit.lamps.hold(who, m); return m; };
  let model, post;
  const seenBy = (c, p) => { const q = p.clone().applyMatrix4(c.seen).applyMatrix4(c.projectionMatrix); return [q.x * .5 + .5, .5 - q.y * .5]; };
  window.__hand = {
    hold() { model = lampOn(""); },
    others() { for (const [i, x] of [-.4, .4].entries()) { const m = lampOn("someone" + i); m.position.copy(model.position).setX(model.position.x + x); m.quaternion.copy(model.quaternion); m.updateMatrixWorld(true); forge().kit.lamps.set("someone" + i, { lamp: true }); } },
    ready: () => forge().torch.prepared,
    /**
     * One picture, drawn again and again before the page goes on: without the lamp, with it in hand and off, and on. How many numbers differ
     * without it and with it off, whether two pictures alike are alike at all, and what the graphics chip takes for one off and on.
     */
    frozen: (rounds = 10) => new Promise((done, fail) => {
      const f = forge(), r = f.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), { lamps } = f.kit, draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no picture came")); }, 20000);
      const model = lamps.lamps.find((l) => l.own).model;
      r.render = function (scene, camera) {
        if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera);
        r.render = draw; clearTimeout(late);
        const go = () => draw.call(r, scene, camera), read = () => { const d = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
        const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; }, times = { off: [], on: [] };
        const kind = (n) => { if (n === "none") return lamps.hold("", null); if (!lamps.has("").lamp) lamps.hold("", model); lamps.set("", { lamp: n === "on" }); };
        try {
          kind("on"); go(); kind("none"); go(); go(); const a = read(); kind("off"); go(); const b = read(); kind("none"); go(); const c = read();
          for (let i = 0; i < rounds; i++) for (const n of i % 2 ? ["on", "off"] : ["off", "on"]) { kind(n); go(); const q = ext && gl.createQuery(); if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q); go(); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); times[n].push(q); } }
          kind("off"); go();
          const last = times.off.at(-1), poll = () => { if (last && !gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 30);
            const middle = (l) => l.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y)[l.length >> 1];
            done({ differ: differ(a, b), still: differ(a, c), off: middle(times.off), on: middle(times.on) }); };
          setTimeout(poll, 100);
        } catch (e) { fail(e); }
      };
    }),
    on: (lamp) => forge().kit.lamps.set("", { lamp }),
    /** The grip stands right of and below the eye; the lens is 35 cm ahead of it and moves as the hand turns. */
    aim(turn) {
      const e = camera().matrixWorld.elements, P = V(), x = new P(e[0], 0, e[2]).normalize(), z = new P(e[8], 0, e[10]).normalize();
      model.position.set(e[12], e[13] - .12, e[14]).addScaledVector(x, forge().renderer.xr.isPresenting ? .22 : .32).addScaledVector(z, -.1);
      model.lookAt(model.position.clone().add(z)); model.rotateY(turn * Math.PI / 180); model.translateZ(-.35); model.updateMatrixWorld(true);
    },
    stand() {
      // Of the kit's own scene, like a visitor: what throws no shadow in the room's own light.
      let like; forge().group.traverse((o) => { if (!like && o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position?.isBufferAttribute && !Array.isArray(o.material)) like = o; });
      const G = Object.getPrototypeOf(like.geometry.constructor.prototype).constructor, Geometry = G.name === "Object" || !G.prototype.setAttribute ? like.geometry.constructor : G, A = Object.getPrototypeOf(like.geometry.attributes.position.constructor.prototype).constructor, Attribute = A.prototype?.getX ? A : like.geometry.attributes.position.constructor;
      const g = new Geometry(), at = [], face = [], w = .015;
      for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) for (const s of [1, -1]) {
        const q = (a, b) => [0, 1, 2].map((k) => (n[k] * s + u[k] * a + v[k] * b) * (k === 1 ? .5 : w)), [a, b, c, d] = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)];
        for (const p of s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) { at.push(...p); face.push(...n.map((k) => k * s)); }
      }
      g.setAttribute("position", new Attribute(new Float32Array(at), 3)); g.setAttribute("normal", new Attribute(new Float32Array(face), 3));
      let plain; scene().traverse((o) => { for (const m of [o.material].flat()) if (!plain && o.isMesh && m?.isMeshStandardMaterial && !m.map && !m.transparent) plain = m; });
      const material = new plain.constructor({ color: 0x8a8f96, roughness: .8 });
      post = new like.constructor(g, material);
      const e = camera().matrixWorld.elements, P = V(), z = new P(e[8], 0, e[10]).normalize();
      post.position.set(e[12], e[13] - .15, e[14]).addScaledVector(z, -1.5);
      scene().add(post); post.updateMatrixWorld(true);
    },
    /** Behind a post of the bunk's ladder in the guard room: the wall where its shadow has to be, and beside it. */
    behind() { post = { position: new (V())(4.92, 1.14, 5.4) }; return this.places(.07); },
    /** The same places as they are seen now. */
    again: (places) => places.map(({ at }) => ({ at, seen: eyesNow().map((c) => seenBy(c, new (V())(...at))) })),
    /** Where on the wall the shadow's middle and a place on each side of it are, and those in each eye's picture, 0 to 1. */
    places(beside = .055) {
      const f = forge(), P = V(), lens = f.torch.own.position.clone(), inside = (p) => f.group.worldToLocal(p.clone());
      const e = camera().matrixWorld.elements, x = new P(e[0], 0, e[2]).normalize(), eyes = eyesNow();
      const wall = (to) => { const way = to.clone().sub(lens).normalize(); let a = .1, b = 12; if (!f.blockout.obstructed(inside(lens), inside(lens.clone().addScaledVector(way, b)))) return null; for (let i = 0; i < 24; i++) { const h = (a + b) / 2; if (f.blockout.obstructed(inside(lens), inside(lens.clone().addScaledVector(way, h)))) b = h; else a = h; } return lens.clone().addScaledVector(way, a); };
      return [0, -beside, beside].map((s) => { const p = wall(post.position.clone().addScaledVector(x, s)); return p && { at: p.toArray(), seen: eyes.map((c) => seenBy(c, p)) }; });
    },
  };
  /** What is in the picture, solid and lit and in the light, and isn't drawn into its depths, by name. */
  window.__missing = async () => {
    const f = forge(), { torch } = f, got = new Set(), seen = new Set(), out = new Set(), own = new Set(), heard = [];
    f.kit.lamps.lamps.find((l) => l.own).model.traverse((o) => own.add(o));
    f.kit.scene.traverse((o) => { if (!o.isMesh) return; const was = o.onBeforeShadow; heard.push([o, was, o.onBeforeRender]); const draw = o.onBeforeRender; o.onBeforeRender = function (...a) { if (a[2] === camera()) seen.add(o); return draw.apply(this, a); }; o.onBeforeShadow = function (r, thing, view, eye, ...a) { if (eye === torch.eye) got.add(o); return was.call(this, r, thing, view, eye, ...a); }; });
    await new Promise((done) => setTimeout(done, 400));
    for (const [o, was, draw] of heard) { o.onBeforeShadow = was; o.onBeforeRender = draw; }
    f.kit.scene.traverseVisible((o) => {
      if (!o.isMesh || o.count === 0 || own.has(o) || got.has(o) || !seen.has(o) || !o.intersectsFrustum(torch.cone)) return;
      const all = [o.material].flat();
      if (all.some((m) => m.transparent || !m.depthWrite || !m.colorWrite || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial))) return;
      // Grass, and the inside of a crater, for which the wall throws one.
      if (!/^forge-(grass|longgrass|damage.*)$/.test(o.name)) out.add(o.name || o.parent?.name || "without a name");
    });
    return { thrown: got.size, missing: [...out] };
  };
  window.__gaps = []; let last = 0;
  const { xr } = forge().renderer, tick = (t) => { if (last) window.__gaps.push(t - last); last = t; (xr.getSession?.() ?? window).requestAnimationFrame(tick); };
  (xr.getSession?.() ?? window).requestAnimationFrame(tick);
}

/** Worlds, and which ways to look in them. */
const WORLDS = { guard: [[4.9, 7.2, 16, -12], [5.9, 7.35, 325, -30], [7, 6.4, 95, -5]], cast: [0, 90, 180, 270], woodland: [0, 120, 240], cabin: [0, 90, 180, 270] };
async function run(name, browser, world) {
  const headset = name === "headset", size = headset ? { width: 1600, height: 900 } : { width: 1280, height: 800 };
  const ctx = await browser.newContext({ viewport: size, serviceWorkers: "block", ...(headset && { userAgent: QUEST }) });
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(watch, { limits: LIMITS, refuse: false });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    const path = url.pathname, file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    // The trial's own handle on the Forge.
    const body = file.endsWith("/app.js") ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(file);
    return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  const page = await ctx.newPage(), shaders = [], faults = [];
  // The kit goes on after a fault in a picture, and only says so.
  page.on("console", (m) => { if (m.type() === "error" && /world frame:/.test(m.text())) faults.push(m.text().slice(0, 300)); });
  page.on("console", (m) => { if (m.type() === "error" && /shader|program|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  const row = (id) => page.evaluate((id) => { const r = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((r) => r.id === id); return r && (typeof r.label === "function" ? r.label() : r.label); }, id);
  const hand = (what, ...a) => page.evaluate(([what, a]) => window.__hand[what](...a), [what, a]);
  const shot = async (n) => (await page.screenshot({ path: join(out, `${name}-${n}.png`) })).toString("base64");
  /** How bright a few points are, of 255. */
  const bright = (picture, points) => page.evaluate(async ([s, points]) => {
    const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0);
    return points.map(([x, y]) => { const d = c.getImageData(Math.round(x * i.width) - 2, Math.round(y * i.height) - 2, 5, 5).data; let n = 0; for (let k = 0; k < d.length; k += 4) n += d[k] + d[k + 1] + d[k + 2]; return n / 75; });
  }, [picture, points]);
  try {
    await page.goto(origin + (world ? "/?tour=" + world : name === "day" ? "/?tour=daylight" : "/?tour=guard"), { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 60_000 });
    if (headset) { await page.evaluate(() => window.__nswpTest.controls.run("vr")); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", undefined, { timeout: 20_000 }); }
    if (world) {
      await page.waitForFunction(() => !!window.__forge.theForge().camera, undefined, { timeout: 10_000 });
      await page.evaluate(hands); await page.evaluate(() => window.__forge.theForge().frameBudget.hold()); await page.waitForTimeout(1500);
      await hand("hold"); await hand("aim", 0);
      await page.waitForFunction(() => window.__hand.ready(), undefined, { timeout: 40_000 });
      const found = new Set(); let thrown = 0;
      for (const at of WORLDS[world]) {
        await page.evaluate((a) => { const t = window.__nswpTest; if (Array.isArray(a)) { t.teleport(a[0], a[1]); t.face(a[2], a[3]); } else t.face(a, -4); }, at); await page.waitForTimeout(500);
        await hand("aim", 0); await hand("on", true); await page.waitForTimeout(400);
        if (world === "guard" && at === WORLDS.guard[0]) {
          // Without the light the room's own is left, which is the same on both pictures.
          const points = (await hand("behind")).map((p) => p.seen[0]), on = await bright(await shot("bunk"), points);
          await hand("on", false); await page.waitForTimeout(150); const off = await bright(await shot("bunk-off"), points); await hand("on", true); await page.waitForTimeout(300);
          const lit = on.map((v, i) => v - off[i]), least = Math.min(lit[1], lit[2]);
          check(least > 12 && lit[0] < least * .35, `casters: behind the bunk's post the wall is darker than beside it (${lit.map((v) => v.toFixed(0)).join(", ")} of 255 more with the light)`);
        }
        const now = await page.evaluate(() => window.__missing()); thrown = Math.max(thrown, now.thrown); for (const n of now.missing) found.add(n);
      }
      check(!found.size && thrown > 0, `casters: in "${world}" everything solid in the light throws a shadow (up to ${thrown} things)${found.size ? ", but not " + [...found].join(", ") : ""}`);
      check(!faults.length && !shaders.length, `casters: in "${world}" no picture failed${faults.concat(shaders).slice(0, 1).map((t) => ": " + t)}`);
      return;
    }
    if (name === "day") {
      await page.waitForFunction(() => !!window.__forge.theForge().camera, undefined, { timeout: 10_000 });
      await page.evaluate(hands); await page.waitForTimeout(3000);
      await page.evaluate(() => { const f = window.__forge.theForge(); f.frameBudget.hold(); window.__hand.hold(); const m = f.kit.lamps.lamps.find((l) => l.own).model, e = f.camera.matrixWorld; m.position.setFromMatrixPosition(e); m.quaternion.setFromRotationMatrix(e); m.translateX(.2).translateY(-.15); m.updateMatrixWorld(true); });
      await page.waitForFunction(() => window.__hand.ready(), undefined, { timeout: 40_000 });
      await shot("off"); await hand("on", true); await page.waitForTimeout(700);
      const now = await page.evaluate(async () => { const f = window.__forge.theForge(), n = f.renderer.info.render.frame; await new Promise((done) => setTimeout(done, 1000)); return { drawn: f.renderer.info.render.frame - n, shines: f.torch.shines, sun: f.torch.sun.castShadow && f.torch.sun.shadow.intensity > 0, target: !!f.renderer.getRenderTarget() }; });
      await shot("on");
      check(now.shines && now.sun && !now.target && now.drawn > 5, `day: beside the sun's shadow the light shines and the pictures go on (${JSON.stringify(now)})`);
      await hand("on", false); await page.waitForTimeout(300);
      const same = await hand("frozen", 0).catch((e) => ({ differ: String(e.message).split("\n")[0], still: 0 }));
      check(same.still > 0 || same.differ === 0, `day: with a lamp in hand, off, the picture is the same as without it (${same.differ} numbers differ; ${same.still} between two alike)`);
      check(!faults.length, `day: no picture failed${faults.length ? ": " + faults[0] : ""}`);
      return;
    }
    // Nothing may move between two pictures but the light.
    for (const [id, still] of [["fg-evening-flicker", "Steady"], ["fg-evening-dust", "Off"]]) for (let i = 0; i < 6 && !(await row(id))?.endsWith(still); i++) { await page.evaluate((id) => window.__nswpTest.controls.run(id), id); await page.waitForTimeout(100); }
    await page.evaluate(() => { if (window.__xr) window.__xr.position.y = 1.5; window.__nswpTest.teleport(4.7, 6.4); window.__nswpTest.face(275, 0); });
    await page.waitForFunction(() => !!window.__forge.theForge().camera, undefined, { timeout: 10_000 });
    await page.evaluate(hands);
    // The turn is in the next pictures.
    await page.waitForTimeout(600);
    await hand("stand");
    await page.evaluate(() => window.__forge.theForge().frameBudget.hold());
    await page.waitForTimeout(4000);
    await hand("hold"); await hand("aim", 0);
    await page.waitForFunction(() => window.__hand.ready(), undefined, { timeout: 40_000 });
    await shot("off");
    // The longest picture depends on what else the computer does, and taking a picture of the page holds it up too. So the same time
    // without a press is measured first, and what must never happen, a program made at the press, is counted.
    const longest = async (press) => {
      await page.waitForTimeout(1200);
      const had = await page.evaluate(() => { window.__gaps.length = 0; const { programs } = window.__forge.theForge().renderer.info; window.__had = new Set(programs); return programs.length; });
      if (press) await hand("on", true);
      await page.waitForTimeout(700);
      const { gaps, programs, names } = await page.evaluate(() => ({ gaps: window.__gaps.slice().sort((a, b) => b - a), programs: window.__forge.theForge().renderer.info.programs.length, names: window.__forge.theForge().renderer.info.programs.filter((p) => !window.__had.has(p)).map((p) => p.name || p.type) }));
      return { most: gaps[0], usual: gaps[gaps.length >> 1], made: programs - had, names };
    };
    const calm = await longest(false), first = await longest(true);
    check(first.made === 0, `${name}: nothing had to be made at the first press (${first.made} programs${first.made ? ": " + first.names.join(", ") : ""})`);
    if (calm.most > LONGEST) console.log(`     ${name}: this computer is too busy to time the first press: ${first.most.toFixed(0)} ms, and ${calm.most.toFixed(0)} with nothing pressed`);
    else check(first.most <= LONGEST, `${name}: at the first press the longest picture took ${first.most.toFixed(0)} ms (nothing pressed: ${calm.most.toFixed(0)}, usual here: ${first.usual.toFixed(0)})`);
    let was;
    for (const turn of [0, 10]) {
      if (turn && !headset) { await page.evaluate(() => { window.__nswpTest.teleport(4.7, 6.2); window.__nswpTest.face(275, 0); }); await page.waitForTimeout(900); }
      await hand("aim", headset ? turn : 0); await page.waitForTimeout(250);
      const places = await hand("places"), on = await shot("on-" + turn);
      // The room's own light goes on settling for a while, so what is compared are two pictures right after each other.
      await hand("on", false); await page.waitForTimeout(150);
      const off = await shot("off-" + turn);
      await hand("on", true); await page.waitForTimeout(150);
      if (places.some((p) => !p)) { check(false, `${name}: there is no wall behind the post`); break; }
      for (let eye = 0; eye < (headset ? 2 : 1); eye++) {
        const points = (list) => list.map((p) => { const [x, y] = p.seen[eye]; return headset ? [(x + eye) / 2, y] : [x, y]; });
        const lit = await bright(on, points(places)), dark = await bright(off, points(places)), more = lit.map((v, i) => v - dark[i]), which = `${name}${headset ? [", left eye", ", right eye"][eye] : ""}, ${headset ? "hand turned by " + turn : turn ? "a step aside" : "standing"}`;
        check(Math.min(more[1], more[2]) > 12, `${which}: the wall is lit on both sides of the post's shadow (${more.slice(1).map((v) => v.toFixed(0)).join(" and ")} of 255 more)`);
        check(more[0] < Math.min(more[1], more[2]) * .35, `${which}: the shadow is where it has to be (${more[0].toFixed(0)} more there)`);
        if (turn) { was = await hand("again", was); const [old] = await bright(on, points(was)), [oldDark] = await bright(off, points(was)); check(old - oldDark > Math.min(more[1], more[2]) * .5, `${which}: it has left where it was`); }
      }
      was = places;
    }
    await hand("on", false); await page.waitForTimeout(250); await shot("off-again");
    // Every picture moves the light in a room on a little until it has settled. Then no two are alike, and it is tried again.
    let same; for (let i = 0; i < 5 && !(same && !same.still); i++) { if (i) await page.waitForTimeout(3000); same = await hand("frozen"); }
    check(same.still === 0 && same.differ === 0, `${name}: with a lamp in hand, off, the picture is the same as without it (${same.differ} numbers differ; ${same.still} between two alike)`);
    if (same.off) console.log(`     ${name}: ${same.off.toFixed(1)} ms of graphics on this computer with it off, ${same.on.toFixed(1)} on: ${(100 * (same.on / same.off - 1)).toFixed(0)}% more`);
    await hand("on", true); await hand("others");
    await page.waitForFunction(() => { let n = 0; window.__forge.theForge().kit.scene.traverseVisible((o) => { if (o.name === "forge-flashlight") n++; }); return n === 3; }, undefined, { timeout: 40_000 });
    await page.waitForTimeout(400); await shot("three-lamps");
    const list = await page.evaluate(() => window.__limits()), most = (k) => Math.max(0, ...list.map((r) => r[k])), over = list.filter((r) => r.over.length);
    check(!over.length, `${name}: ${list.length} programs fit a Quest 3S (most: ${most("f")} of 224, ${most("v")} of 256, ${most("t")} of 16 pictures)${over.slice(0, 4).map((r) => `\n       ${r.over.join(" ")} ${r.f} ${r.v} ${r.t} ${r.name} ${r.t > 16 ? r.pictures.join(" ") : r.most.slice(0, 6).map((x) => x.join(" ")).join(", ")}`).join("")}`);
    check(!faults.length, `${name}: no picture failed${faults.length ? ": " + faults[0] : ""}`);
    check(!shaders.length, `${name}: no shader was turned down${shaders.length ? ": " + shaders[0] : ""}`);
  } catch (e) { check(false, `${name}: ${String(e.message).split("\n")[0]}`); for (const s of [...faults, ...shaders].slice(0, 3)) console.log("       " + s); }
  finally { await ctx.close(); }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
// One after the other: the times are of a page that has the computer to itself.
try { for (const name of cases) if (name === "casters") for (const world of Object.keys(WORLDS)) await run(name + "-" + world, browser, world); else await run(name, browser); } finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "The flashlight's shadows are where they have to be.");
process.exit(bad ? 1 : 0);
