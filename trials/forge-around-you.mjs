// A house goes up around somebody: at a desk and in a made-up headset. The player walks, both have edited, one Undo, and the
// menu's own test "Watch a house go up", in Bellwater. Sealed: every host but Forge is refused.
// node --import tsx trials/forge-around-you.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// Then a small world, Bellwater (where the test builds) and Palm Bay, in the headset: the one step of a landing that can't be split ("in place"), what it is
// made of, and the longest picture round it.   ONLY=desk,menu,headset,Small,Bellwater,Palm Bay picks rounds.
// Its times come from this computer: they rank two builds and say nothing about a Quest.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, siteRules, SEALED, SHOTS } from "./lib.mjs";
import { BEFORE, house, PLACE } from "../sites/forge/src/watch-house.ts";
import { normalize as recipe, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";
import { stressWorld640 } from "../sites/forge/src/stress640.ts";
import { palmBay } from "../sites/forge/src/palm-bay.ts";
const root = process.cwd(), DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-around-you: over 11 minutes"); process.exit(2); }, 660000).unref();
const world = recipe({ seed: 4, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural" } });
const files = { "/flat.json": () => world, "/bellwater.json": () => recipe(stressWorld640()), "/palm.json": () => recipe(palmBay()) };
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("groundHere not found in app.js"); return out; };
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 700)); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

/** A page of its own with this world, on foot at (0, 14). */
async function enter(where, vr, file) {
  const posts = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  if (vr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    // Nothing reaches the collector. It is answered here as one that doesn't know this result yet.
    if (url.hostname === "collect.relay.bitblocks.network") { posts.push({ to: url.pathname, body: route.request().postData() }); return route.fulfill({ status: 400, headers: { "Access-Control-Allow-Origin": "*" }, body: "" }); }
    if (url.origin !== WORLD) return route.abort();
    if (Object.hasOwn(files, url.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: recipeText(files[url.pathname]()) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    const js = extname(on) === ".js";
    let body = readFileSync(on);
    if (js && /groundHere:\(\)=>/.test(body)) body = opened(body.toString("utf8"));
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|Content Security/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a), say = (n) => where + ": " + n;
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, where + "-" + n + ".png") });
  const row = (id) => ev((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return i ? String(typeof i.label === "function" ? i.label() : i.label) : ""; }, id);
  const go = async () => {
    await page.goto(WORLD + "/?tests=all&recipe=" + file);
    if (!await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 120000)) throw Error("the world never got ready");
    const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await start.isVisible().catch(() => false)) await start.click();
    if (vr) {
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)) throw Error("it never got into VR");
    }
    await ev(() => window.__forge.it().explore(true));
    await until(() => ev(() => { const f = window.__forge.it(); return f.playing && !f.view.active && !f.transitioning && f.ready; }), 15000);
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    await page.waitForTimeout(1500);
  };
  const end = async (e) => { if (e) { bad++; console.log("STOPPED", where, String(e).slice(0, 600)); await pic("stopped").catch(() => {}); } await ctx.close(); };
  const clean = () => { check(say("no shader failed"), !shaders.length, shaders); check(say("no page errors"), !errors.length, errors); };
  return { page, ev, say, until, pic, row, go, end, clean, posts };
}

async function round(where) {
  const vr = where === "headset", { page, ev, say, until, pic, row, go, end, clean } = await enter(where, vr, "/flat.json");
  let failed;
  try {
    await go();
    // Each picture's own gap, with and without building.
    await ev(() => { const g = (window.__gaps = { all: [], last: 0 }); const f = window.__forge.it(), was = f.updateEffects.bind(f); f.updateEffects = (dt) => { const t = performance.now(); if (g.last) g.all.push(t - g.last); g.last = t; was(dt); }; });
    const gaps = async () => ev(() => { const a = window.__gaps.all.splice(0).sort((p, q) => q - p); return { frames: a.length, longest: a.slice(0, 5).map((v) => +v.toFixed(1)), middle: +(a[a.length >> 1] ?? 0).toFixed(1) }; });
    await page.waitForTimeout(6000);
    const quiet = await gaps();
    await ev(async () => { window.__b = await window.__forge.builder("Claude"); window.__n = 0; });
    const send = (steps, job = "house") => ev(([steps, job]) => { window.__last = window.__b.run("build", { id: "b" + ++window.__n, job, steps }); return window.__last; }, [steps, job]);
    const root = () => ev(() => window.__nswpTest.state.forge.root), blocks = () => ev(() => window.__forge.recipe().studio?.blocks.length ?? 0), feet = () => ev(() => window.__forge.offset()), here = () => ev(() => window.__nswpTest.where());
    const empty = await root(), from = await here(), parts = house(0, 0, 4.06);
    // The player walks to the side the whole time.
    if (vr) await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 1, 0)); else await page.keyboard.down("KeyD");
    const first = send(parts[0]);
    check(say("light shapes show first"), await until(() => ev(() => window.__b.figure.group.children.some((o) => o.isInstancedMesh && o.visible && o.count > 3)), 8000));
    await pic("1-shapes");
    const one = await first;
    check(say("the room stands"), one.ok && await blocks() === 1, one);
    if (vr) await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0)); else await page.keyboard.up("KeyD");
    const to = await here();
    check(say("they walked meanwhile"), Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.5, [from, to]);
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    for (const [i, steps] of parts.slice(1).entries()) { const a = await send(steps); check(say("part " + (i + 2)), a.ok, a.ok ? undefined : a); }
    await page.waitForTimeout(500);
    await pic("2-house");
    const busy = await gaps(), figures = await ev(() => Object.fromEntries([...window.__b.landing.figures].sort((a, b) => b[1].most - a[1].most).map(([k, v]) => [k, { n: v.n, most: +v.most.toFixed(1) }])));
    console.log("     " + where + " pictures without building", JSON.stringify(quiet), "\n     with", JSON.stringify(busy), "\n     parts (ms)", JSON.stringify(figures));
    const lantern = await ev(() => window.__forge.recipe().studio.models.flatMap((m) => m.poses).map((p) => [p.y, p.liftMm]));
    check(say("the lantern stands on the table"), lantern.length === 2 && lantern.some(([, lift]) => lift === 780), lantern);
    // On the floor of it, and into its wall.
    await ev(() => window.__nswpTest.teleport(2, 1.5));
    await page.waitForTimeout(1500);
    const stand = await feet();
    check(say("they stand on its floor"), Math.abs(stand - 4.06) < 0.1, stand);
    check(say("its wall is solid, its door is open"), await ev(() => !window.__forge.canStand(3.9, 2.4) && window.__forge.canStand(0, 2.9)));
    const near = await send([{ do: "place", kind: "wall", set: { from: [1.5, 1], to: [2.5, 1], y: 4.06, h: 2 } }]);
    check(say("nothing lands on them"), !near.ok && /too near/.test(near.error), near);
    await pic("3-inside");
    // Both have edited: the person changes the light by hand, then takes back one step.
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    await page.waitForTimeout(800);
    const built = await root();
    await ev(async () => { const f = window.__forge.it(); await f.change({ ...f.blockout.state, sun: 120 }); });
    const both = await root(), more = await send([{ do: "place", kind: "wall", set: { from: [-9, 0], to: [-9, 4], y: 4 } }]);
    await ev(() => window.__forge.it().undo());
    check(say("one Undo takes back only the last command"), built !== both && more.ok && await root() === both);
    await ev(() => window.__forge.it().undo());
    check(say("the next one their own change"), await root() === built);
    const back = await ev(() => window.__b.run("take_back", { id: "back", job: "house" }));
    check(say("taking it back leaves the world as it was"), back.ok && await root() === empty, back);
    await ev(() => window.__b.gone());
    check(say("nothing of the builder is left"), await ev(() => !window.__forge.it().group.getObjectByName("forge-builder")));
    clean();
  } catch (e) { failed = e; } finally { await end(failed); }
}

/** The menu's own test in the headset: its first panel, the arrival in Bellwater, the turns, the result and what would be sent. */
async function menu() {
  const { ev, say, until, pic, row, go, end, clean, page, posts } = await enter("menu", true, "/flat.json");
  let failed;
  try {
    await go();
    const root = () => ev(() => window.__nswpTest.state.forge.root), where = () => ev(() => window.__nswpTest.where()), flat = await root(), stood = await where();
    check(say("its row names the world"), /Bellwater/.test(await row("fg-test-house")), await row("fg-test-house"));
    await ev(() => window.__nswpTest.controls.run("fg-test-house"));
    await page.waitForTimeout(2500);
    const first = [await row("fg-house-what"), await row("fg-house-where"), await row("fg-house-goes")];
    console.log("     first panel:\n     " + first.join("\n     "));
    check(say("the first panel tells what comes"), /about three minutes/.test(first[0]) && /14 metres in front of the place/.test(first[1]) && /by itself/.test(first[2]) && !!(await row("fg-house-start")));
    const still = await where();
    check(say("nothing opened and nobody moved before Start"), await root() === flat && Math.hypot(still[0] - stood[0], still[1] - stood[1]) < 0.1, [stood, still]);
    // The head goes near enough to read it.
    const lean = async (n) => { await ev(() => window.__xr.position.set(0, 1.43, -0.24)); await page.waitForTimeout(1200); await pic(n); await ev(() => window.__xr.position.set(0, 1.6, 0)); await page.waitForTimeout(600); };
    await lean("1-first-panel");
    await ev(() => {
      const f = window.__forge.it(), was = f.updateEffects.bind(f), long = (window.__long = []);
      let last = performance.now();
      const now = () => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "fg-house-now"); return i ? String(typeof i.label === "function" ? i.label() : i.label).slice(0, 34) : ""; };
      f.updateEffects = (dt) => { const t = performance.now(); if (t - last > 250) long.push({ ms: Math.round(t - last), ended: Date.now(), during: now() }); last = t; was(dt); };
      window.__nswpTest.controls.run("fg-house-start");
    });
    check(say("the test begins"), await until(async () => /Nothing is built/.test(await row("fg-house-now")), 90000), await row("fg-house-now"));
    check(say("Bellwater is open"), await ev(() => window.__forge.recipe().boundsMm[3] === 320000 && window.__forge.recipe().studio.blocks.length > 200));
    const at = await where(), look = await ev(() => { const e = window.__forge.it().camera.matrixWorld.elements; return [-e[8], -e[10]]; }), to = [PLACE[0] - at[0], PLACE[1] - at[1]], far = Math.hypot(...to);
    check(say("they stand 14 m in front of the place"), Math.abs(far - BEFORE) < 0.5, { at, place: PLACE, metres: +far.toFixed(2) });
    check(say("and face it"), (look[0] * to[0] + look[1] * to[1]) / far / Math.hypot(...look) > 0.99, look);
    const arrived = await root();
    await page.waitForTimeout(4000);
    await pic("2-arrival");
    check(say("a house goes up"), await until(async () => /A house goes up/.test(await row("fg-house-now")), 40000));
    await page.waitForTimeout(11000);
    await pic("3-house");
    check(say("it ends by itself"), await until(async () => !!(await row("fg-house-again")), 170000));
    // A computer that was stopped to cool has such pictures, too: compare the times.
    console.log("     pictures over 250 ms since Start:", JSON.stringify(await ev(() => window.__long)));
    const after = await where();
    check(say("the world is as it was, they stay, and nothing is left to undo or keep"), await root() === arrived && Math.hypot(after[0] - at[0], after[1] - at[1]) < 0.5 && await ev(() => { const f = window.__forge.it(); return !f.changes.length && !f.cursor && !f.unkept; }), await ev(() => { const f = window.__forge.it(); return [f.changes.length, f.cursor, f.unkept]; }));
    const lines = [await row("fg-house-result-0"), await row("fg-house-result-1"), await row("fg-house-result-2"), await row("fg-house-result-3"), await row("fg-house-result-4")];
    console.log("     " + lines.filter(Boolean).join("\n     "));
    check(say("with a result and nothing gone wrong"), /pictures a second/.test(lines[2]) && !lines[4], lines[4]);
    check(say("one plain line above the figures says whether it holds"), /^(It holds|It doesn't hold|Nearly|No answer): /.test(lines[0]), lines[0]);
    check(say("the panel tells the longest pieces of building work"), /^Longest pieces of building work in ms: .*in place/.test(lines[3]), lines[3]);
    await until(() => posts.length, 10000);
    const sent = JSON.parse(posts[0]?.body ?? "null");
    console.log("     what would be sent, to " + posts[0]?.to + " (" + (posts[0]?.body?.length ?? 0) + " bytes):\n     " + posts[0]?.body);
    check(say("one result would be sent, marked as ours, without a place"), posts.length === 1 && posts[0].to === "/v1/automatic" && sent.v === 11 && sent.synthetic === true && sent.without.frames > 0 && sent.with.frames > 0 && sent.pieces.some((p) => p.part === "in place") && !/"[xyz]"/.test(posts[0].body), posts.length);
    check(say("not taken, the panel says so"), await until(async () => /BitPulse doesn't take this result yet/.test(await row("fg-house-status")), 5000), await row("fg-house-status"));
    await page.waitForTimeout(1500);
    await lean("4-result");
    clean();
  } catch (e) { failed = e; } finally { await end(failed); }
}

/** The step that can't be split, in a large world: how long it takes, what of, and the longest picture round it. */
async function large(where, file, near = [0, 0]) {
  const { page, ev, say, until, pic, go, end, clean } = await enter(where, true, file);
  let failed;
  try {
    await go();
    await ev(async () => { window.__b = await window.__forge.builder("Claude"); window.__n = 0; });
    const missing = await ev(() => {
      const f = window.__forge.it(), b = f.blockout, steps = (window.__steps = []), gaps = (window.__gaps = []), stack = [], missing = [];
      let on, last = 0;
      const wrap = (o, n, label) => {
        const was = o?.[n];
        if (typeof was !== "function") return void missing.push(label);
        o[n] = function (...a) {
          if (!on) return was.apply(this, a);
          const t = performance.now();
          stack.push(0);
          try { return was.apply(this, a); } finally { const all = performance.now() - t; on[label] = (on[label] ?? 0) + all - stack.pop(); if (stack.length) stack[stack.length - 1] += all; }
        };
      };
      for (const [o, names, pre] of [[f, ["draw", "follow", "settleOnto", "seen"], ""], [f.terrainBatches, ["rebuild"], "ground batches."], [b, ["apply", "applyLand", "updateLights", "fixedShapes", "highlight", "resolvedLand", "refreshPlants"], "blockout."],
        [b.cladding.shade, ["finish"], "shade."], [b.cladding.shade.contacts, ["bake", "install"], "contacts."], [b.water.coast, ["update"], "coast."], [b.water.crags, ["rebuild"], "crags."], [b.water.ribbons, ["rebuild"], "ribbons."], [b.planting, ["apply"], "planting."]])
        for (const n of names) wrap(o, n, pre + n);
      const install = f.installLanding;
      f.installLanding = function* (...a) {
        const { maps } = a[3];
        if (maps.structures) wrap(maps.structures, "install", "the building put in");
        if (maps.vegetation) wrap(maps, "vegetation", "the plants put in");
        for (const work = install.apply(this, a); ; ) {
          const at = performance.now();
          let step;
          on = {};
          const parts = on;
          try { step = work.next(); } finally { on = undefined; }
          if (step.value === "in place") steps.push({ at, ms: performance.now() - at, parts });
          if (step.done) return step.value;
          yield step.value;
        }
      };
      const was = f.updateEffects.bind(f);
      f.updateEffects = (dt) => { const t = performance.now(); if (last) gaps.push([last, t]); last = t; was(dt); };
      return missing;
    });
    check(say("every part to be timed is there"), !missing.length, missing);
    const spot = await ev(async ([X, Z]) => {
      // Things stand below 20 m, and Palm Bay has no flat place down there. A cut that changes the water goes up at once, as before: so it looks from a drier spot.
      for (const slope of [1.5, 5]) for (let ring = 0; ring < 30; ring++) for (const [u, v] of ring ? [[ring, 0], [-ring, 0], [0, ring], [0, -ring], [ring, ring], [-ring, -ring]] : [[0, 0]]) {
        const x = X + u * 10, z = Z + v * 10, g = await window.__b.run("ground", { x, z, w: 16, d: 16 });
        if (g.ok && g.free && !g.paintedNear && g.highest - g.lowest < slope && g.highest < 20) return [x, z, Math.round((g.highest + 0.06) * 100) / 100];
      }
    }, near);
    if (!spot) throw Error("no free place for the house");
    await ev(([x, z]) => { window.__nswpTest.teleport(x, z + 14); window.__nswpTest.face(0); }, spot);
    // The ground near them gets its detail first.
    await page.waitForTimeout(5000);
    const quiet = await ev(() => { const a = window.__gaps.splice(0).slice(-200).map(([p, q]) => q - p).sort((p, q) => q - p); return { frames: a.length, longest: +a[0].toFixed(1), middle: +a[a.length >> 1].toFixed(1) }; });
    console.log("     " + where, "house at", JSON.stringify(spot), "· pictures without building", JSON.stringify(quiet));
    const names = ["room", "floor and wall", "fences", "lamp", "table and lantern", "oak and sign", "take it back"], all = [];
    for (const [i, steps] of [...house(...spot), undefined].entries()) {
      const a = await ev((steps) => (steps ? window.__b.run("build", { id: "b" + ++window.__n, job: "house", steps }) : window.__b.run("take_back", { id: "back", job: "house" })), steps);
      check(say(names[i]), a.ok, a.ok ? undefined : a);
      await page.waitForTimeout(400);
      // The picture it ran in and the one after, which draws and uploads what is new.
      const got = await ev(() => { const gaps = window.__gaps.splice(0), steps = window.__steps.splice(0); window.__most = Math.max(...gaps.map(([p, q]) => q - p)); return steps.map(({ at, ms, parts }) => { const k = gaps.findIndex(([p, q]) => q > at); return { ms, parts, round: k < 0 ? [] : gaps.slice(k, k + 2).map(([p, q]) => q - p) }; }); });
      check(say(names[i] + " landed in its own step"), got.length > 0, got.length ? undefined : "all at once, the longest picture " + (await ev(() => window.__most)).toFixed(1) + " ms");
      for (const g of got) {
        all.push({ name: names[i], ...g });
        console.log("     " + names[i].padEnd(18), "in place", g.ms.toFixed(1), "ms · pictures round it", g.round.map((v) => v.toFixed(1)).join(", "), "·", Object.entries(g.parts).sort((p, q) => q[1] - p[1]).slice(0, 5).map(([k, v]) => k + " " + v.toFixed(1)).join(", "));
      }
      if (i === 5) await pic("house");
    }
    const most = all.sort((p, q) => q.ms - p.ms)[0], part = Object.entries(most?.parts ?? {}).sort((p, q) => q[1] - p[1])[0];
    if (most) console.log("     " + where + ": the longest is", most.name, most.ms.toFixed(1), "ms" + (most.ms > 8 ? ", over 8: most of it " + part[0] + " " + part[1].toFixed(1) : ""), "· longest picture round any", Math.max(...all.flatMap((g) => g.round)).toFixed(1), "ms");
    await ev(() => window.__b.gone());
    clean();
  } catch (e) { failed = e; } finally { await end(failed); }
}
const only = process.env.ONLY?.split(",");
for (const [name, run] of [["desk", () => round("desk")], ["menu", menu], ["headset", () => round("headset")], ["Small", () => large("Small", "/flat.json")], ["Bellwater", () => large("Bellwater", "/bellwater.json", PLACE)], ["Palm Bay", () => large("Palm Bay", "/palm.json", [-240, 100])]])
  if (!only || only.includes(name)) await run();
await browser.close();
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
