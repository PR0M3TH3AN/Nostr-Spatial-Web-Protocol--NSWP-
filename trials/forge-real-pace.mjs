// Sculpting at a real pace: ordinary brushes at a desk, on the same made-up 640 m map with 50, 500 and 5,000 strokes in it.
// node --import tsx trials/forge-real-pace.mjs     (after building Forge; DIST=<folder>, MAPS=50,500,5000, PARTS=first,finish,pace (also quick,freeze,still), ROUNDS=1, SEE=close, LANDS=low,tall (also wood,river,lowwood,lowhills), REST=0, SKIP= (quick: raise), ONLY= (pace: tunnel), UNCAP=1, OUT=)
// Two lines quickly one after the other, as somebody sculpts: 0.8 s each, the second pressed 150 ms after letting go of the first.
//   behind    from the hand's move to the ground on screen that shows it        finished  from letting go to the finished ground
//   next      from the second press to the first ground that shows it           still     the longest time without a new picture
// Before that, the first touch: a long winding line over ground nobody has drawn on since the map was opened, then the same line
// again twice, each undone first. The third against the second says how much is chance. Each kind of line opens the map anew.
//   press     from the press to the first ground on screen       begin     what the press itself takes the page
// And letting go, on a low map (no broad stroke: its hills are solid pieces) as on a tall one, 500 strokes: a long line, a short one, each twice, seen from close by.
//   made again    pieces and helper time between letting go and the finished ground: what is kept from the preview isn't in it
//   all quiet     from letting go until the page has nothing left to do but the lighter copies for a distance, which are told by themselves
//   page/helpers  what one preview waits for: the page (sending, putting it in the scene, the picture), or the helpers
// It says what it stands on, or stops: a graphics card, pictures at a steady pace before anything is drawn, and the ground under the
// brush as fine as the page shows it to somebody whose brush is there. SEE=close (as one works) or map (the whole map in view).
// The brush is moved by the page itself: finding the place under the mouse is not in these figures. No headset either.
// Half of the older strokes lie in a heap 40 m wide, the rest over 240 m, all but one of them taps: more than 2,700 ordinary lines don't fit.
// Sealed: nothing leaves the page.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { crowded } from "../sites/forge/src/crowded.ts";
import { newRecipe, normalize as whole } from "../sites/forge/src/voxel/recipe.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", rounds = Number(process.env.ROUNDS ?? 1);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\s*\(\)\s*=>\s*([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");

/** The smaller map is the beginning of the larger one: the number of strokes is all that differs. */
export function map(count, land = "tall") {
  if (land === "wood" || land === "river") return crowded();
  let n = 77;
  const between = (a, b) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
  // The low map with the woods of the crowded one, also where the strokes lie thickest. Its sea lies lower, or the woods would drown.
  const kinds = [{ op: "add" }, { op: "dig" }, { op: "smooth", strength: 2 }, { op: "erode", pattern: "runoff", strength: 2 }], base = newRecipe(7, 640);
  // Weathered ground stays blocks. "lowhills" is "lowwood" with smoothing in its place, so all of it is plain hills.
  if (land === "lowhills") delete Object.assign(kinds[3], { op: "smooth" }).pattern;
  const edits = Array.from({ length: count }, (_, i) => {
    const reach = i % 2 ? 20000 : 120000, radiusMm = between(8, 24) * 250, x = between(-reach, reach), z = between(-reach, reach), y = between(3000, 7000), kind = kinds[i % 4];
    return { id: i + 1, ...kind, radiusMm, pointsMm: [[x, y, z], [x + Math.round(radiusMm / 4), y, z]], profile: { curve: "round", core: 35, height: between(100, 500), noise: 0, scale: 4000 } };
  });
  // The first one is broad, from the map view: it gives the map high ground, as every map has that was once made with the large brush.
  if (land === "tall" && count) edits[0] = { id: 1, op: "add", radiusMm: 32000, pointsMm: [[-12000, 6000, 0], [12000, 6000, 4000]], profile: { curve: "round", core: 35, height: 6000, noise: 0, scale: 8000, pitchMm: 1000 } };
  return whole({ ...base, edits, ...(land === "lowwood" || land === "lowhills" ? { studio: { ...crowded().studio, sea: 0, marks: crowded().studio.marks.filter((m) => m.kind === "forest") } } : {}) });
}

/**
 * What the page did in one go, from `from` to `to` (ms after the marker): each piece over `least` ms with the functions that filled it.
 * A piece ends where the page had nothing to do for a millisecond. `tree` names a function once it holds a twentieth of its piece.
 */
export function pieces({ nodes, samples, timeDeltas, startTime }, from, to, least = 25) {
  const by = new Map(nodes.map((n) => [n.id, n])), up = new Map(nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const name = (n) => (n.callFrame.functionName || "(no name)") + (n.callFrame.url ? ` ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1}` : "");
  let t = startTime; const at = timeDeltas.map((d) => (t += d) / 1000), mark = samples.findIndex((id) => by.get(id).callFrame.functionName === "nswpMark");
  if (mark < 0) throw Error("The marker isn't in the profile.");
  const zero = at[mark], out = []; let now = null, quiet = 0;
  const close = () => { if (now && now.end - now.start >= least) out.push(now); now = null; };
  for (let i = 0; i < samples.length - 1; i++) {
    const a = at[i] - zero, ms = at[i + 1] - at[i]; if (a < from || a > to) continue;
    if (by.get(samples[i]).callFrame.functionName === "(idle)") { quiet += ms; if (quiet >= 1) close(); continue; }
    quiet = 0; now ??= { start: a, end: a, ms: new Map() }; now.end = a + ms;
    for (let id = samples[i], last = true; id !== undefined; id = up.get(id), last = false) { const m = now.ms.get(id) ?? [0, 0]; m[0] += ms; if (last) m[1] += ms; now.ms.set(id, m); }
  }
  close();
  return out.map(({ start, end, ms }) => {
    const all = end - start, tree = [], root = nodes.find((n) => n.callFrame.functionName === "(root)");
    const walk = (n, depth) => { for (const c of (n.children ?? []).map((id) => by.get(id)).filter((c) => (ms.get(c.id)?.[0] ?? 0) >= all / 20).sort((a, b) => ms.get(b.id)[0] - ms.get(a.id)[0])) { const [whole, own] = ms.get(c.id); tree.push({ depth, name: name(c), ms: whole, own }); walk(c, depth + 1); } };
    walk(root, 0); return { start, ms: all, tree };
  });
}

const maps = (process.env.MAPS ?? "50,500,5000").split(",").map(Number), places = [["in the heap", [0, 0]], ["away from it", [90, 90]]];
const brushes = [["smooth", 2], ["smooth", 5], ["smooth", 10], ["smooth", 25], ["raise", 5], ["raise", 10], ["raise", 25], ["dig", 5], ["dig", 10], ["erode", 5], ["erode", 10], ["tunnel", 2], ["tunnel", 5]].filter(([tool]) => !process.env.ONLY || process.env.ONLY.split(",").includes(tool));
const see = process.env.SEE ?? "close", parts = (process.env.PARTS ?? "first,finish,pace").split(","), long = [["smooth", 10.25], ["smooth", 5], ["raise", 10.25], ["tunnel", 3]], lands = (process.env.LANDS ?? "low,tall").split(","), ending = 500;
// REST=500: before a line, the hand rests that long (ms) with its brush where the line begins, as somebody does who aims. A Forge
// that gets ground ready for a resting brush can only show it this way. 0: the hand comes from 30 m away and presses at once.
// The brush goes along with the hand all the time, as under a mouse.
const rest = Number(process.env.REST ?? 0), paceLands = process.env.LANDS ? lands.filter((l) => l === "low" || l === "tall") : ["tall"];
// Two places on the sculpting test's crowded map (457 strokes, 320 m): with woods on the ground, and across a river in a wood.
const found = { wood: [0, 0], river: [80, -60] };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--enable-features=Vulkan", "--mute-audio", ...(process.env.UNCAP ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [])] });
let bad = 0, stillMs = null;
const rows = [], check = (what, ok, got) => { if (ok) return; console.log("FAIL", what, got ?? ""); bad++; };
const mid = (v) => v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null, most = (v) => v.length ? Math.round(Math.max(...v)) : null;
const keep = () => { mkdirSync(SHOTS, { recursive: true }); writeFileSync(process.env.OUT ?? join(SHOTS, "forge-real-pace.json"), JSON.stringify(rows)); };
setTimeout(() => { keep(); console.error("over 32 minutes: the rows so far are kept"); process.exit(2); }, 1920000).unref();
try {
  // The first page of a new browser can lose its graphics once (trials/forge-empty-room.mjs): a plain page that draws takes that.
  const plain = await browser.newPage();
  await plain.evaluate(async () => {
    const gl = document.body.appendChild(document.createElement("canvas")).getContext("webgl2"); if (!gl) return;
    for (const from = performance.now(); performance.now() - from < 2500 || (gl.isContextLost() && performance.now() - from < 8000);) { gl.clearColor(Math.random(), 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); await new Promise(requestAnimationFrame); }
  });
  const empty = await plain.evaluate(() => new Promise((done) => { const at = [], go = (t) => { at.push(t); if (at.length < 61) return requestAnimationFrame(go); const g = at.slice(1).map((v, i) => v - at[i]).sort((a, b) => a - b); done(g[g.length >> 1]); }; requestAnimationFrame(go); }));
  console.log(`an empty page: ${empty.toFixed(1)} ms a picture`); rows.push({ part: "empty page", ms: empty });
  await plain.close();
  console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").trim());
  const open = async (count, told, land) => {
    const made = JSON.stringify(map(count, land)), ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [];
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      if (u.origin !== site) return route.abort();
      if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: made });
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
      return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: u.pathname === "/app.js" ? opened : readFileSync(file) });
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    // Handing a job to a helper copies it on the page's own time.
    await page.addInitScript(() => { const send = Worker.prototype.postMessage; window.__posts = []; Worker.prototype.postMessage = function () { const a = performance.now(); try { return send.apply(this, arguments); } finally { window.__posts.push([a, performance.now() - a]); } }; });
    // PARTS=still: what a picture costs the page (its own callbacks) and the graphics (a timer query round the one that draws).
    if (parts.includes("still")) await page.addInitScript(() => {
      const ask = window.requestAnimationFrame.bind(window), draws = new WeakSet(), m = window.__meter = { gl: null, drawn: 0, skip: null, frames: [], gpu: [], open: [] };
      window.requestAnimationFrame = (cb) => ask((t) => {
        const { gl } = m, ext = gl && (m.ext ??= gl.getExtension("EXT_disjoint_timer_query_webgl2")), before = m.drawn; let q = null;
        if (ext && draws.has(cb)) {
          while (m.open.length && gl.getQueryParameter(m.open[0], gl.QUERY_RESULT_AVAILABLE)) { const o = m.open.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) m.gpu.push(gl.getQueryParameter(o, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(o); }
          if (m.open.length < 8 && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) gl.beginQuery(ext.TIME_ELAPSED_EXT, q = gl.createQuery());
        }
        const a = performance.now();
        try { return cb(t); } finally {
          const ms = performance.now() - a, last = m.frames.at(-1); if (last?.[0] === t) last[1] += ms; else m.frames.push([t, ms]);
          if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); m.open.push(q); }
          if (m.drawn > before) draws.add(cb);
        }
      });
    });
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const got = await Promise.resolve().then(f).catch(() => null); if (got || Date.now() > end) return got; } };
    const settle = () => until(() => ev(() => window.__forge.theForge().ready && window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy));
    const from = Date.now();
    await page.goto(site + "/?recipe=/made.json");
    const there = await until(() => ev((n) => window.__nswpTest?.state?.["forge-ready"] === true && window.__forge.theForge().recipe().edits.length === n, count), 120000);
    check(count + " strokes: the map opens", there);
    if (!there) { await ctx.close(); return; }
    if (told) console.log(`\n${count} strokes, ${(made.length / 1048576).toFixed(2)} MiB, open after ${((Date.now() - from) / 1000).toFixed(1)} s`);
    await ev(() => {
      const f = window.__forge.theForge(), say = f.kit.controls.say; if (!f.view.active) f.toggleView(true);
      window.__said = []; f.kit.controls.say = function (t) { window.__said.push(String(t)); return say.apply(this, arguments); };
      window.__pics = []; const tick = () => { window.__pics.push(performance.now()); requestAnimationFrame(tick); }; tick();
      window.__hand = (p, radius) => { f.brush.position.copy(p); f.brush.scale.setScalar(radius); f.brush.visible = true; };
      // Brings the brush to a point in `way` ms, and rests there. Answers with how many pieces the page has asked its helpers to
      // get ready so far, or null where a Forge doesn't.
      window.__aim = (at, radius, rest, way = 300, off = f.brush.position.clone().set(at.x + 30, at.y, at.z)) => new Promise((go) => {
        const from = performance.now(), hold = () => {
          const t = performance.now() - from;
          window.__hand(off.clone().lerp(at, Math.min(1, t / way)), radius);
          if (t < way + rest) return setTimeout(hold, 11);
          go(f.jobs?.seen?.keys?.size ?? null);
        }; hold();
      });
    });
    await page.waitForTimeout(1500); await settle();
    const card = await ev(() => { const gl = window.__forge.theForge().renderer.getContext(), x = gl.getExtension("WEBGL_debug_renderer_info"); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); });
    if (/swiftshader|llvmpipe|software/i.test(card)) throw Error("No graphics card: " + card + ". Every picture would be the processor's, and hide the rest.");
    const pace = await ev(() => new Promise((done) => { window.__pics.length = 0; setTimeout(() => { const g = window.__pics.slice(1).map((p, i) => p - window.__pics[i]).sort((a, b) => a - b); done([g[g.length >> 1], g.at(-1)]); }, 2000); }));
    // What every figure below stands on. Told each time a map opens, and kept in the JSON as part "stands on".
    console.log(`  card: ${card.slice(0, 90)} | still picture: ${pace[0].toFixed(1)} ms, longest ${Math.round(pace[1])} | ${count} strokes, ${land ?? "tall"} map`);
    rows.push({ part: "stands on", count, land: land ?? "tall", card, stillMs: pace[0], stillLongestMs: pace[1] });
    keep();
    const drawn = await ev(() => { const f = window.__forge.theForge(), gl = f.renderer.getContext(), i = f.renderer.info.render, a = window.__forge.adaptive?.(); return { pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight], ratio: f.renderer.getPixelRatio(), calls: i.calls, triangles: i.triangles, adaptive: a && JSON.parse(JSON.stringify(a)) }; }).catch((e) => String(e).slice(0, 120));
    rows.at(-1).drawn = drawn; console.log("  one picture:", JSON.stringify(drawn).slice(0, 700)); keep();
    // A slow computer goes on: somebody has it at home. Its still picture stands beside every figure. Only software drawing stops a run.
    stillMs = pace[0]; if (!(pace[0] <= 20)) console.log(`  SLOW: a still picture takes ${pace[0].toFixed(1)} ms here, and every figure below stands on that.`);
    /** Shows a place from there, and waits for the ground the page would show under a brush of this size. Says how fine it is. */
    const look = async (x, z, radius, scale) => {
      await ev(([x, z, radius, scale]) => {
        const f = window.__forge.theForge(), y = f.reader(f.recipe()).top(x * 1000, z * 1000) / 1000;
        f.probeFocus = undefined; f.view.fit(f.camera, false);
        if (scale) f.view.zoom(x, y, z, scale, [0, 5, 0]);
        f.brush.position.set(x, y, z); f.brush.scale.setScalar(radius); f.brush.visible = true;
        // Without a mouse there is no brush over the map: what it would ask for is asked once, and held.
        f.probeFocus = f.detailFocus(f.localEye, undefined);
      }, [x, z, radius, scale]);
      const there = await until(() => ev(() => { const f = window.__forge.theForge(); return f.focus === f.probeFocus && !f.refining && f.ready; }), 30000);
      await page.waitForTimeout(300);
      const fine = there && await ev(([x, z]) => {
        const f = window.__forge.theForge(), under = [...f.tiles.values()].filter((t) => x >= t.x && x < t.x + t.span && z >= t.z && z < t.z + t.span);
        return under.length ? { span: under[0].span, kind: under[0].surface || under[0].span > 8 && !under[0].volume ? "hillside" : "solid", want: f.probeFocus.minSpan ?? 8, scale: f.view.model.scale.x } : null;
      }, [x, z]);
      check(`${count} strokes: the ground at ${x}, ${z} is as fine as a brush of ${radius} m asks`, fine && fine.span <= fine.want, JSON.stringify(fine));
      return fine;
    };
    const undo = async (before) => {
      for (let back = 0; back < 4; back++) {
        const left = await ev((b) => window.__forge.theForge().recipe().edits.length - b, before); if (left <= 0) break;
        await ev(() => window.__nswpTest.controls.run("forge-undo"));
        await until(() => ev((n) => window.__forge.theForge().ready && window.__forge.theForge().recipe().edits.length === n, before + left - 1), 30000); await settle();
      }
      return ev((b) => window.__forge.theForge().recipe().edits.length === b, before);
    };
    return { ctx, ev, until, settle, page, errors, undo, look };
  };
  const jobs = [];
  if (parts.includes("first")) for (const count of maps) jobs.push({ part: "first", count, land: "tall", tools: long, passes: ["first", "second", "third"], title: `${count} strokes, a long line over ground not drawn on yet, and the same one again` });
  if (parts.includes("finish")) for (const land of lands) jobs.push({ part: "finish", count: found[land] ? crowded().edits.length : ending, land, at: found[land], far: found[land] && [-130, -130], tools: long.slice(0, 3), passes: ["first long", "long", "long again", "short", "short again"], title: `${found[land] ? "The crowded map" : ending + " strokes on a " + land + " map"}${land === "river" ? ", across the river" : ""}, from letting go to the finished ground` });
  // What fills the standstill after a line. For readable names, build with NSWP_MINIFY=0. The plain pass says how long it is unwatched.
  if (parts.includes("freeze")) for (const land of lands) jobs.push({ part: "freeze", count: found[land] ? crowded().edits.length : land.startsWith("low") && land !== "low" ? maps.at(-1) : ending, land, at: found[land], far: found[land] && [-130, -130], tools: long.slice(0, 1), passes: ["plain", "watched", "watched again"], title: `${land}: what the page does after a long line` });
  for (const { part, count, land, tools, passes, title, at = [0, 0], far = [-200, -200] } of jobs) {
    console.log(`\n${title}:`);
    for (const [tool, radius] of tools) {
      const here = await open(count, false, land); if (!here) continue;
      const { ctx, ev, until, settle, page, errors, undo, look } = here;
      // Two dabs far from there first, so that neither the code nor the drawing is new when the line begins.
      const draw = (what, x, z, span, ms) => ev(([tool, radius, x, z, span, ms, rest]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top, n = Math.max(2, Math.round(ms / 25));
        f.setMode({ raise: "add", tunnel: "dig" }[tool] ?? tool); f.volume = tool === "tunnel"; f.radiusM = radius;
        const way = Array.from({ length: n }, (_, i) => { const a = x + (i / (n - 1) - .5) * span, b = z + Math.sin(i / n * Math.PI * 3) * Math.min(8, span / 5); return new V(a, top(a * 1000, b * 1000) / 1000, b); });
        window.__forge.strokes(true); window.__pics.length = window.__said.length = window.__posts.length = 0;
        const count = f.recipe().edits.length; window.__landed = 0;
        const watch = () => { if (f.recipe().edits.length > count) window.__landed = performance.now(); else requestAnimationFrame(watch); }; watch();
        window.__aim(way[0], radius, rest).then((ready) => {
          const pressed = performance.now(), ok = f.begin(way[0].clone(), "mouse"), begin = performance.now() - pressed; let step = 0;
          if (!ok) return done({ ok, begin, pressed });
          const go = () => {
            const s = performance.now() - pressed;
            if (s < ms && f.stroke) { const a = performance.now(), to = way[Math.min(n - 1, Math.floor(s / 25))]; window.__hand(to, radius); f.extend(to.clone()); step = Math.max(step, performance.now() - a); return setTimeout(go, 11); }
            const early = !f.stroke; void f.end(); done({ ok, begin, pressed, step, early, ready });
          };
          setTimeout(go, 11);
        });
      }), [what, radius, x, z, span, ms, rest]);
      const watch = async () => {
        const eye = await ctx.newCDPSession(page);
        await eye.send("Profiler.enable"); await eye.send("Profiler.setSamplingInterval", { interval: 250 }); await eye.send("Profiler.start");
        const zero = await ev(() => { function nswpMark() { const a = performance.now(); while (performance.now() - a < 25); return a; } return nswpMark(); });
        return { zero, stop: async () => { const { profile } = await eye.send("Profiler.stop"); await eye.detach(); return profile; } };
      };
      const landed = () => until(() => ev(() => { const s = window.__forge.strokes(); return s.ends.length && s.ends.every((e) => e.shown !== undefined) && window.__landed ? { ...s, pics: window.__pics, posts: window.__posts, landed: window.__landed } : null; }), 90000);
      const near = see === "map" ? 0 : radius > 5 && part === "first" ? 0.006 : 0.012;
      const before = await ev(() => window.__forge.theForge().recipe().edits.length);
      await look(...far, radius, near);
      for (const z of [far[1], far[1] + 15]) { await draw(tool, far[0], z, 4, 200); await landed(); await settle(); }
      let undone = await undo(before);
      const fine = await look(...at, radius, near);
      if (fine) console.log(`  ${tool} ${radius} m: ${fine.kind} in pieces of ${fine.span} m under the brush, the map at ${fine.scale.toFixed(4)}`);
      for (const [n, pass] of passes.entries()) {
        if (!undone) { check(`${count} · ${tool} ${radius} m: Undo`, false); break; }
        const what = `${part === "finish" ? land + " · " : ""}${count} · ${tool} ${radius} m · ${pass}`, short = pass.startsWith("short"), eye = pass.startsWith("watched") && await watch(), drew = await draw(tool, ...at, short ? 6 : 44, short ? 400 : 2500), got = drew.ok && await landed();
        if (!got) { check(what + " time: the line is finished", false, (await ev(() => window.__said)).join(" ; ")); break; }
        const shown = got.batches.filter((b) => b.shown !== undefined), behind = shown.map((b) => b.shown - b.asked), end = got.ends.at(-1), [one, ...later] = shown;
        const gaps = got.pics.slice(1).map((p, i) => p - got.pics[i]);
        // Sending happens before the helpers begin, so it is taken out of their share.
        const sending = (a, b) => got.posts.reduce((all, [at, ms]) => at >= a && at < b ? all + ms : all, 0);
        const shares = shown.map((b) => { const post = sending(b.sent, b.answered); return { wait: b.sent - b.asked, post, helpers: b.answered - b.sent - post, put: b.drawn - b.answered, picture: b.shown - b.drawn }; });
        const share = (list) => ["wait", "post", "helpers", "put", "picture"].map((k) => mid(list.map((v) => v[k])) ?? "-").join(" / ");
        const quiet = await until(() => ev(() => { const f = window.__forge.theForge(); if (f.ready && !f.pending && !window.__forge.adaptive().busy) { const t = window.__quiet ??= performance.now(); return performance.now() - t > 400 ? t : null; } window.__quiet = undefined; return null; }), 60000);
        await ev(() => { window.__quiet = undefined; });
        // A build that keeps what the hand has drawn makes the lighter copies for a distance after a pause of its own.
        const copies = await until(() => ev(() => { const f = window.__forge.theForge(); return f.heavy?.size || f.lightening ? null : performance.now(); }), 60000);
        const row = { part, land, stillMs, rest, ready: drew.ready, shares, landed: got.landed - end.released, quiet: quiet ? quiet - end.released : null, copies: copies ? copies - end.released : null, kept: end.kept ?? 0, steps: { queue: end.started - end.released, prepare: end.prepared - end.started, helpers: end.meshed - end.prepared, put: end.drawn - end.meshed, picture: end.shown - end.drawn }, again: end.patches, againMs: end.workMs, count, tool, radius, pass, press: one ? one.shown - drew.pressed : null, begin: drew.begin, step: drew.step, behind, finished: end.shown - end.released, still: Math.max(...gaps), early: drew.early, pieces: shown.map((b) => b.patches) };
        rows.push(row);
        console.log(`  ${what}: press ${one ? Math.round(row.press) : "nothing shown"} (${one?.patches ?? 0} pieces, begin ${Math.round(drew.begin)}, helpers ${one ? Math.round(one.answered - one.sent) : "-"}, slowest piece ${one ? Math.round(one.slowestMs) : "-"}) | behind the hand after that ${mid(later.map((b) => b.shown - b.asked))}, longest ${most(later.map((b) => b.shown - b.asked))} (slowest piece ${most(later.map((b) => b.slowestMs))}, a batch waits on the hand's side ${most(later.map((b) => b.sent - b.asked))}) | finished ${Math.round(row.finished)} | still ${Math.round(row.still)} | one step at most ${Math.round(drew.step)}${drew.early ? " | STOPPED EARLY" : ""}`);
        console.log(`      one preview (wait / sending / helpers / into the scene / picture): first ${share(shares.slice(0, 1))}, then ${share(shares.slice(1))} | letting go: finished ${Math.round(row.finished)} (queue ${Math.round(row.steps.queue)}, prepare ${Math.round(row.steps.prepare)}, helpers ${Math.round(row.steps.helpers)}, page ${Math.round(row.steps.put)}, picture ${Math.round(row.steps.picture)}), kept ${row.kept} pieces, made again ${row.again}, ${Math.round(row.againMs)} ms of helpers; in the world after ${Math.round(row.landed)}, all quiet after ${row.quiet === null ? "more than a minute" : Math.round(row.quiet)}, lighter copies there after ${row.copies === null ? "more than a minute" : "at most " + Math.round(row.copies)}`);
        if (eye) {
          const profile = await eye.stop(), file = (process.env.OUT ?? join(SHOTS, "forge-real-pace.json")).replace(/\.json$/, "") + `-${land}-${n}.cpuprofile`;
          mkdirSync(SHOTS, { recursive: true }); writeFileSync(file, JSON.stringify(profile));
          // Without the marker the recording is still whole, only its starting time is missing: read it by hand.
          try { row.long = pieces(profile, end.released - eye.zero, end.released - eye.zero + 3000).map((v) => ({ ...v, start: v.start + eye.zero - end.released })); }
          catch (e) { row.long = []; console.log(`      NOT READ: ${e.message} It is kept in ${file}`); }
          console.log(`      ground in the scene ${Math.round(end.drawn - end.released)} ms after letting go, first picture with it ${Math.round(end.shown - end.released)}. Pieces of page work over 25 ms: ${row.long.length}`);
          for (const v of row.long) { console.log(`      from ${Math.round(v.start)} ms, ${Math.round(v.ms)} ms in one go:`); for (const q of v.tree) console.log(`      ${"  ".repeat(Math.min(q.depth, 20) + 1)}${q.ms.toFixed(1)} (own ${q.own.toFixed(1)}) ${q.name}`); }
        }
        await settle(); undone = await undo(before); await page.waitForTimeout(300);
      }
      check(`${land} · ${count} · ${tool}: no page errors`, !errors.length, errors.join(" ; ")); await ctx.close(); keep();
    }
  }
  if (parts.includes("pace")) for (const land of paceLands) for (const count of maps) {
    const here = await open(count, true, land); if (!here) continue;
    const { ctx, ev, until, settle, page, errors, undo, look } = here;
    for (const [place, at] of places) for (let round = 0; round < rounds; round++) for (const [tool, radius] of brushes) {
      const what = `${land} · ${count} · ${place} · ${tool} ${radius} m`, before = await ev(() => window.__forge.theForge().recipe().edits.length);
      const fine = await look(...at, radius, see === "map" ? 0 : radius > 5 ? 0.006 : 0.012); await settle();
      const drew = await ev(([tool, radius, x, z, rest]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top;
        f.setMode({ raise: "add", dig: "dig", tunnel: "dig" }[tool] ?? tool); f.volume = tool === "tunnel"; f.radiusM = radius; if (tool === "erode") f.pattern = "runoff";
        const ways = [0, 1].map((k) => Array.from({ length: 33 }, (_, i) => { const a = x + (i / 16 - 1) * radius * 1.5, b = z + (k - .5) * radius; return new V(a, top(a * 1000, b * 1000) / 1000, b); }));
        window.__forge.strokes(true); window.__pics.length = window.__said.length = 0;
        const marks = [], own = [];
        const line = (k, then) => {
          const pressed = performance.now(), mark = { pressed }; marks.push(mark);
          const press = () => {
            const a = performance.now(), ok = f.begin(ways[k][0].clone(), "mouse"); own.push(performance.now() - a);
            if (!ok) { if (performance.now() - pressed > 5000) { mark.refused = true; return then(); } return setTimeout(press, 16); }
            mark.began = performance.now();
            const go = () => {
              const s = performance.now() - mark.began;
              if (s < 800 && f.stroke) { const a = performance.now(), to = ways[k][Math.min(32, Math.floor(s / 25))]; window.__hand(to, radius); f.extend(to.clone()); own.push(performance.now() - a); return setTimeout(go, 11); }
              mark.stopped = !f.stroke; mark.let = performance.now(); void f.end(); then();
            };
            setTimeout(go, 11);
          };
          press();
        };
        window.__aim(ways[0][0], radius, rest).then((ready) => line(0, () => window.__aim(ways[1][0], radius, 0, 150, ways[0][32]).then(() => line(1, () => done({ marks, ready, own: Math.max(...own) })))));
      }), [tool, radius, ...at, rest]);
      const wanted = drew.marks.filter((m) => m.began).length;
      const got = wanted ? await until(() => ev((n) => { const s = window.__forge.strokes(); return s.ends.length >= n && s.ends.every((e) => e.shown !== undefined) ? { ...s, pics: window.__pics } : null; }, wanted), 45000) : { batches: [], ends: [], pics: [] };
      const said = await ev(() => [...new Set(window.__said)]);
      if (!got) { check(what + ": both lines are finished", false, said.join(" ; ")); break; }
      const shown = got.batches.filter((b) => b.shown !== undefined), second = drew.marks[1], opening = shown.find((b) => b.asked >= drew.marks[0].pressed), first = second?.began && shown.find((b) => b.asked >= second.pressed);
      const gaps = got.pics.slice(1).map((p, i) => p - got.pics[i]), part = (a, b) => mid(got.ends.map((e) => e[b] - e[a]));
      const row = { land, stillMs, count, place, tool, radius, rest, ready: drew.ready, press: opening ? opening.shown - drew.marks[0].pressed : null, behind: shown.map((b) => b.shown - b.asked), finished: got.ends.map((e) => e.shown - e.released), next: first ? first.shown - second.pressed : null, still: most(gaps), own: Math.round(drew.own), refused: drew.marks.filter((m) => m.refused).length, stopped: drew.marks.filter((m) => m.stopped).length, said };
      rows.push(row);
      console.log(`${what} (${fine ? fine.kind + " " + fine.span : "?"} m, ${mid(shown.map((b) => b.patches))} pieces): behind ${mid(row.behind)}, longest ${most(row.behind)} (to send ${mid(shown.map((b) => b.sent - b.asked))}, helpers ${mid(shown.map((b) => b.answered - b.sent))}, page ${mid(shown.map((b) => b.drawn - b.answered))}) | finished ${row.finished.map(Math.round).join(" and ")} (queue ${part("released", "started")}, prepare ${part("started", "prepared")}, helpers ${part("prepared", "meshed")}, page ${part("meshed", "drawn")}) | next ${row.next === null ? "never shown before it was finished" : Math.round(row.next)} | still ${row.still} | one step of the hand at most ${row.own}`
        + (row.refused || row.stopped || said.length ? ` | refused ${row.refused}, stopped early ${row.stopped}: ${said.join(" ; ").slice(0, 160)}` : ""));
      if (!await undo(before)) { check(what + ": Undo", false); break; }
    }
    check(count + " strokes: no page errors", !errors.length, errors.join(" ; ")); await ctx.close(); keep();
  }
  // Somebody who sculpts fast: 12 short strokes, each begun where the last one ended or beside it, twice over the same ground.
  // Between two strokes the hand moves for 120 ms, and rests for REST. Nothing is undone and nothing is waited for.
  // Nobody draws: what one picture costs, whole and without one of its parts, close by and with the whole map in view.
  if (parts.includes("still")) for (const land of ["empty", ...lands.filter((l) => l !== "low" && l !== "tall")]) {
    const here = await open(land === "empty" ? 0 : found[land] ? crowded().edits.length : maps.at(-1), false, land); if (!here) continue;
    const { ctx, ev, settle, page, look } = here;
    await ev(() => {
      const f = window.__forge.theForge(), { renderer } = f, m = window.__meter, direct = renderer.renderBufferDirect; m.gl = renderer.getContext(); m.ratio = renderer.getPixelRatio();
      // Which part a mesh belongs to, from whoever keeps it. Asked anew for each pass: the page may have exchanged some.
      m.sort = () => {
        const kind = m.kind = new Map(), gather = (from, name, depth) => {
          if (!from || typeof from !== "object" || depth < 0) return;
          if (from.isMesh || from.isPoints || from.isLine) { if (!kind.has(from)) kind.set(from, name); return; }
          if (from.isObject3D || from.isMaterial || from.isTexture || from.isBufferGeometry || ArrayBuffer.isView(from)) return;
          for (const v of from instanceof Map ? from.values() : Array.isArray(from) || from instanceof Set ? from : Object.values(from)) gather(v, name, depth - 1);
        };
        gather(f.meshes, "ground", 2); gather(f.terrainBatches, "ground", 4); gather(f.horizon, "ground", 3);
        gather(f.blockout.planting, "plants", 4); gather(f.woods, "plants", 5); gather(f.blockout.water, "water", 4);
      };
      renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        // Without a scene it is the shadow map that is drawn.
        const part = m.kind?.get(object) ?? "other", shade = !scene; m.drawn++;
        if (m.skip?.(part, shade)) return;
        const n = (geometry.index ?? geometry.attributes.position)?.count ?? 0, tris = Math.min(n, geometry.drawRange.count) / 3 * (object.isInstancedMesh ? object.count : geometry.instanceCount && geometry.instanceCount !== Infinity ? geometry.instanceCount : 1), at = `${shade ? "shadow of " : ""}${part}`;
        if (m.count) { const c = m.count[at] ??= [0, 0]; c[0]++; c[1] += tris; if (part === "other") { const o = m.others[object.name || object.type + " " + material.type] ??= [0, 0]; o[0]++; o[1] += tris; } }
        return direct.apply(this, arguments);
      };
    });
    const skips = { whole: null, "half the pixels": null, "without plants": ["plants"], "without the ground": ["ground"], "without water": ["water"], "without other things": ["other"], "without any shadow": "shade", "without the plants' shadow": "plants' shade", "nothing drawn": "all", "whole again": null };
    for (const [view, scale] of [["close", 0.012], ["whole map", 0]]) {
      await look(0, 0, 10.25, scale); await settle(); let whole;
      for (const [name, skip] of Object.entries(skips)) {
        if (land === "empty" && name !== "whole") continue;
        const got = await ev(async ([name, skip]) => {
          const f = window.__forge.theForge(), m = window.__meter, nap = (ms) => new Promise((g) => setTimeout(g, ms)), mid = (v) => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : null;
          if (name === "half the pixels") f.renderer.setPixelRatio(m.ratio * Math.SQRT1_2);
          m.sort(); m.skip = !skip ? null : skip === "all" ? () => true : skip === "shade" ? (_, shade) => shade : skip === "plants' shade" ? (part, shade) => shade && part === "plants" : (part) => skip.includes(part);
          await nap(600); m.frames.length = m.gpu.length = 0; m.count = {}; m.others = {};
          await nap(2000); const { frames, gpu, count, others } = m, n = frames.length; m.count = null;
          const gaps = frames.slice(1).map(([t], i) => t - frames[i][0]), out = { picture: mid(gaps), longest: Math.max(...gaps), page: mid(frames.map(([, ms]) => ms)), gpu: mid(gpu), readings: gpu.length, pixels: [m.gl.drawingBufferWidth, m.gl.drawingBufferHeight],
            parts: Object.fromEntries(Object.entries(count).map(([k, [c, t]]) => [k, [Math.round(c / n), Math.round(t / n)]])), others: Object.entries(others).map(([k, [c, t]]) => [k, Math.round(c / n), Math.round(t / n)]).sort((a, b) => b[2] - a[2]).slice(0, 6) };
          if (name === "half the pixels") f.renderer.setPixelRatio(m.ratio); m.skip = null;
          return out;
        }, [name, skip]);
        rows.push({ part: "still", land, view, name, at: new Date().toISOString(), ...got }); keep(); whole ??= got;
        const less = (k) => whole === got || got[k] === null ? "" : ` (${got[k] <= whole[k] ? "-" : "+"}${Math.abs(whole[k] - got[k]).toFixed(1)})`;
        console.log(`  ${land} · ${view} · ${name}: a picture every ${got.picture?.toFixed(1)} ms, longest ${Math.round(got.longest)} | page ${got.page?.toFixed(1)}${less("page")} | graphics ${got.gpu === null ? "no reading" : got.gpu.toFixed(1) + less("gpu")} | ${got.pixels.join(" x ")}`);
        if (whole === got) console.log(`      draws and triangles: ${Object.entries(got.parts).map(([k, [c, t]]) => `${k} ${c}, ${(t / 1000).toFixed(0)}k`).join(" | ")}${got.others.length ? ` || other: ${got.others.map(([k, c, t]) => `${k} ${c}, ${(t / 1000).toFixed(1)}k`).join("; ")}` : ""}`);
      }
    }
    await ctx.close();
  }
  if (parts.includes("quick")) for (const land of lands) for (const count of found[land] ? [crowded().edits.length] : maps) {
    console.log(`\n${land} · ${count} strokes: 12 short strokes one after the other, the hand resting ${rest} ms before each:`);
    for (const [tool, radius] of [["smooth", 10.25], ["smooth", 5], ["raise", 10.25], ["tunnel", 5]].filter(([tool]) => !(process.env.SKIP ?? "").split(",").includes(tool))) {
      const here = await open(count, false, land); if (!here) continue;
      const { ctx, ev, until, settle, page, errors, look } = here, [X, Z] = found[land] ?? [0, 0];
      await look(X, Z, radius, see === "map" ? 0 : 0.012); await settle();
      for (const pass of ["first time", "again"]) {
        const what = `${land} · ${count} · ${tool} ${radius} m · ${pass}`;
        const drew = await ev(([tool, radius, X, Z, rest]) => new Promise((done) => {
          const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top, marks = [], had = f.recipe().edits.length; let astray = 0;
          f.setMode({ raise: "add", tunnel: "dig" }[tool] ?? tool); f.volume = tool === "tunnel"; f.radiusM = radius;
          const ways = Array.from({ length: 12 }, (_, k) => Array.from({ length: 17 }, (_, i) => { const a = X - 21 + (k % 6) * 7 + i / 16 * 6, b = Z + (k < 6 ? -5 : 5); return new V(a, top(a * 1000, b * 1000) / 1000, b); }));
          window.__forge.strokes(true); window.__pics.length = window.__said.length = 0;
          const next = async (k) => {
            if (k === ways.length) return done({ had, astray, marks: marks.map(({ at, ...m }) => m), ready: f.jobs?.seen?.keys?.size ?? null });
            await (k ? window.__aim(ways[k][0], radius, rest, 120, ways[k - 1][16]) : window.__aim(ways[0][0], radius, rest));
            const mark = { pressed: performance.now() }; marks.push(mark);
            const press = () => {
              if (!f.begin(ways[k][0].clone(), "mouse")) { if (performance.now() - mark.pressed > 5000) { mark.refused = true; return next(k + 1); } return setTimeout(press, 16); }
              mark.began = performance.now();
              const go = () => {
                const s = performance.now() - mark.began;
                if (s < 400 && f.stroke) { const to = ways[k][Math.min(16, Math.floor(s / 25))]; if (mark.at) astray = Math.max(astray, f.brush.visible ? f.brush.position.distanceTo(mark.at) : 999); mark.at = to; window.__hand(to, radius); f.extend(to.clone()); return setTimeout(go, 11); }
                mark.stopped = !f.stroke; mark.let = performance.now(); void f.end(); next(k + 1);
              };
              setTimeout(go, 11);
            };
            press();
          };
          void next(0);
        }), [tool, radius, X, Z, rest]);
        const began = drew.marks.filter((m) => m.began), got = await until(() => ev((n) => { const s = window.__forge.strokes(); return s.ends.length >= n && s.ends.every((e) => e.shown !== undefined) ? { ...s, pics: window.__pics } : null; }, began.length), 90000);
        const said = await ev(() => [...new Set(window.__said)]);
        if (!got || !began.length) { check(what + ": all strokes are finished", false, `${began.length} of 12 begun; ${said.join(" ; ").slice(0, 200)}`); break; }
        const shown = got.batches.filter((b) => b.shown !== undefined), gaps = got.pics.slice(1).map((p, i) => p - got.pics[i]);
        // From pressing to the first ground of that very stroke. One that showed nothing before the next press has none.
        const press = began.map((m, k) => { const b = shown.find((v) => v.asked >= m.pressed && v.asked < (began[k + 1]?.pressed ?? Infinity)); return b ? b.shown - m.pressed : null; });
        const row = { part: "quick", land, stillMs, count, tool, radius, pass, rest, ready: drew.ready, press, behind: shown.map((b) => b.shown - b.asked), finished: got.ends.map((e) => e.shown - e.released), helpers: got.ends.map((e) => e.meshed - e.prepared), begin: began.map((m) => m.began - m.pressed), still: most(gaps), all: Math.max(...got.ends.map((e) => e.shown)) - began.at(-1).let, refused: 12 - began.length, stopped: began.filter((m) => m.stopped).length, said };
        rows.push(row); keep();
        const seen = press.filter((v) => v !== null), landed = await until(() => ev((n) => window.__forge.theForge().recipe().edits.length === n, drew.had + began.length), 30000);
        check(what + ": every stroke is in the world", landed); check(what + ": the brush went along with the hand", drew.astray < 0.01, drew.astray);
        console.log(`  ${what} (${began.length} strokes ${landed ? "landed" : "NOT ALL LANDED"}, brush at most ${drew.astray.toFixed(2)} m from the hand, asked to get ready ${drew.ready ?? "nothing"}): press ${mid(seen)}, longest ${most(seen)}${seen.length < press.length ? ` (${press.length - seen.length} showed nothing in time)` : ""} | behind ${mid(row.behind)}, longest ${most(row.behind)} | finished ${mid(row.finished)}, longest ${most(row.finished)} | all done ${Math.round(row.all)} after the last | still ${row.still}${row.refused || row.stopped || said.length ? ` | refused ${row.refused}, stopped early ${row.stopped}: ${said.join(" ; ").slice(0, 160)}` : ""}`);
        await settle(); await page.waitForTimeout(300);
      }
      check(`${land} · ${count} · ${tool}: no page errors`, !errors.length, errors.join(" ; ")); await ctx.close(); keep();
    }
  }
  if (parts.includes("first")) {
    console.log("\nFirst touch against the second time (press / longest behind the hand / finished):");
    for (const count of maps) for (const [tool, radius] of long) {
      const of = (pass) => { const q = rows.find((r) => r.part === "first" && r.count === count && r.tool === tool && r.radius === radius && r.pass === pass); return q ? `${q.press === null ? "-" : Math.round(q.press)} / ${most(q.behind.slice(1))} / ${Math.round(q.finished)}` : "no figure"; };
      console.log(`  ${count} · ${tool} ${radius} m: first ${of("first")} | second ${of("second")} | third ${of("third")}`);
    }
  }
  if (parts.includes("finish")) {
    console.log("\nFrom letting go to the finished ground, twice each (pieces made again), and all quiet:");
    for (const land of lands) for (const [tool, radius] of long.slice(0, 3)) {
      const of = (kind) => { const q = rows.filter((r) => r.part === "finish" && r.land === land && r.tool === tool && r.radius === radius && r.pass.startsWith(kind)); return q.length ? q.map((r) => `${Math.round(r.finished)} (${r.again}), ${r.quiet === null ? "-" : Math.round(r.quiet)}`).join(" and ") : "no figure"; };
      console.log(`  ${land} · ${tool} ${radius} m: long ${of("long")} | short ${of("short")}`);
    }
  }
  if (parts.includes("pace")) console.log("\nGoal: behind 50, finished 300, the next line never waits. All lines together, middle and longest:");
  if (parts.includes("pace")) for (const land of paceLands) for (const count of maps) for (const [place] of places) {
    const mine = rows.filter((r) => !r.part && r.land === land && r.count === count && r.place === place), next = mine.flatMap((r) => r.next ?? []);
    console.log(`  ${land} · ${count} · ${place}: first press ${mid(mine.flatMap((r) => r.press ?? []))} / ${most(mine.flatMap((r) => r.press ?? []))} | behind ${mid(mine.flatMap((r) => r.behind))} / ${most(mine.flatMap((r) => r.behind))} | finished ${mid(mine.flatMap((r) => r.finished))} / ${most(mine.flatMap((r) => r.finished))} | next ${mid(next)} / ${most(next)}`);
  }
} finally { await browser.close(); }
console.log(bad ? bad + " failed" : "all lines drawn");
process.exitCode = bad ? 1 : 0;
