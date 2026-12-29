// A stroke changes only what the picture shows (world format 46): each brush at three zooms on a 640 m map with a stair and a tunnel cut
// by hand. What changed on foot, against what changed in the ground that is drawn. The stair and the tunnel lie aside: next to them strokes are of another kind. Undo gives the same bytes.
// node --import tsx trials/forge-coarse-strokes.mjs      (after building Forge with --coarse-strokes; DIST=<folder>, SHOTS=<folder>)
// FINE=1 for a build without the switch: the same strokes, only measured. About a minute and a half. Sealed.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { GRAPHICS, siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-coarse-strokes: over 5 minutes"); process.exit(2); }, 300000).unref();

const { fieldReader } = await import(join(root, "sites/forge/src/voxel/field.ts"));
const cut = { curve: "level", core: 85, height: 400, noise: 0, scale: 2000 };
// An Erode's channels are a few points wide, and between two points the drawn ground is flat where the stroke is rounded: there the
// points themselves have to agree, and 99 of 100 places within a tenth of the brush's height.
const byHand = [...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, op: "dig", radiusMm: 500, pointsMm: [[60000 + i * 700, 5600 - i * 250, -1500], [60000 + i * 700, 5600 - i * 250, 1500]], profile: cut })),
  { id: 7, op: "dig", radiusMm: 1200, pointsMm: [[60000, 3500, 6000], [66000, 3000, 6000]] }];
// A hill far off: with it the map is of the taller kind from the start, and no stroke has to turn it into one.
byHand.push({ id: 8, op: "add", radiusMm: 64000, pointsMm: [[-200000, 6000, 200000]], profile: { curve: "round", core: 25, height: 6000, noise: 0, scale: 2000, pitchMm: 2000 } });
const base = recipes.newRecipe(4, 640), world = recipes.normalize({ ...base, terrain: { ...base.terrain, baseMm: 6000, heightMm: 3000 }, edits: byHand, studio: { ...studio(), surface: "natural" } });
const FINE = !!process.env.FINE;
const { coarseWriter } = await import(join(root, "sites/forge/src/coarse-writer.ts")), { coarseErosion } = await import(join(root, "sites/forge/src/brush-in-hand.ts"));
const coarse = (kind) => coarseWriter.erosion.includes(kind) && coarseErosion(kind, false);

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
// The page's own engine, for this trial only.
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
const opened = (js) => swap(js, /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&");
let bad = 0;
const saved = new Map();
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (saved.has(url.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: saved.get(url.pathname) });
    if (url.pathname === "/flat.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(world) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "coarse-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);

  const text = () => ev(() => JSON.stringify(window.__forge.it().recipe()));
  const open = async (more = "") => {
    await page.goto(WORLD + "/?recipe=/flat.json" + more);
    check("the world is ready" + more, await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled();
    if (!await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(true)); await page.waitForTimeout(900); await settled(); }
  };
  await open();
  const brushes = [["raise", "add"], ["dig", "dig"], ["runoff", "erode"], ["strata", "erode"], ["gullies", "erode"], ["scree", "erode"], ["smooth", "smooth"]];
  // One stroke: the brush in the hand, the ground that is drawn around it, and the stroke itself.
  const take = (name, op) => ev(([name, op]) => {
    const f = window.__forge.it(), hand = .06 / f.group.scale.x;
    f.volume = false; f.lowering = op === "dig"; f.setMode(op); if (op === "erode") f.pattern = name; f.paintErosion = false; f.strength = 2;
    f.radiusM = Math.round(hand * 4) / 4; Object.assign(f.profile, { curve: "round", core: 30, height: Math.min(8000, Math.round(hand * 250)), noise: 0, scale: 2000 });
  }, [name, op]);
  const look = () => ev(() => { const f = window.__forge.it(), r = Math.round(f.radiusM * 1000), step = Math.max(250, Math.round(r / 40 / 250) * 250), half = Math.ceil(1.5 * r / step) * step, at = [];
    for (let x = -half; x <= half; x += step) for (let z = -half; z <= half; z += step) at.push([x, z, f.blockout.soil(x, z)]); return at; });
  const draw = (name, op) => ev(async ([name, op]) => {
    const f = window.__forge.it(), V = f.brush.position.constructor, hand = .06 / f.group.scale.x, tick = () => new Promise((r) => requestAnimationFrame(r));
    const at = (i) => { const x = (i - 3) * hand / 3; return new V(x, f.reader(f.recipe()).top(Math.round(x * 1000), 0) / 1000, 0); };
    if (!f.begin(at(0), "mouse")) return { refused: f.refused?.text ?? true };
    for (let i = 1; i < 7; i++) { await tick(); await tick(); f.extend(at(i)); }
    const { radiusMm, profile } = f.stroke.s, t = performance.now();
    await f.end(); while (!f.ready || f.switching || f.pending) await tick();
    return { ms: Math.round(performance.now() - t), radiusMm, height: profile?.height, pitch: profile?.pitchMm, drawn: f.drawnPitch, line: f.detail };
  }, [name, op]);
  const table = [];
  for (const scale of [0, .0071, .014]) {
    if (scale) await ev((s) => { const f = window.__forge.it(); f.view.zoom(0, 5, 0, s); }, scale);
    await page.waitForTimeout(900); await settled();
    for (const [name, op] of brushes) {
      const before = await text();
      await take(name, op);
      // The hand is over the map: only then is the ground drawn as finely as under a brush.
      await page.mouse.move(800 + table.length % 2, 500); await page.waitForTimeout(250); await settled();
      const shown = await look();
      const made = await draw(name, op);
      const after = await text(), last = JSON.parse(after).edits.at(-1);
      if (scale === .0071 && name === "gullies") await pic(FINE ? "fine" : "gullies");
      if (made.refused || after === before) { check(name + " made a stroke", false, made); continue; }
      const a = fieldReader(JSON.parse(before)).top, b = fieldReader(JSON.parse(after)).top, p = made.drawn, off = [], points = [];
      await page.waitForTimeout(150); await settled();
      const now = await look(); let most = 0, moved = 0;
      for (const [i, [x, z, y]] of shown.entries()) {
        const foot = b(x, z) - a(x, z), drawn = now[i][2] - y;
        off.push(Math.abs(foot - drawn)); if (x % p === 0 && z % p === 0) points.push(Math.abs(foot - drawn)); most = Math.max(most, Math.abs(foot - drawn)); moved = Math.max(moved, Math.abs(foot));
      }
      off.sort((m, n) => m - n);
      const row = { zoom: +(await ev(() => window.__forge.it().group.scale.x)).toFixed(4), brush: name, radius: made.radiusMm / 1000, spacing: made.pitch ?? 250, drawn: p, height: made.height, moved: Math.round(moved), off: Math.round(most), atPoints: Math.max(...points), of99: Math.round(off[Math.floor(off.length * .99)]), part: +(100 * most / made.height).toFixed(1), ms: made.ms, bytes: JSON.stringify(last).length };
      table.push(row);
      // A kind whose pattern is too narrow for the picture's points stays as fine as it always was.
      if (!FINE && op === "erode" && !coarse(name)) check(name + " from " + (scale || "the whole map") + " keeps its fine ground", moved > 0 && row.spacing === 250, row);
      else if (!FINE && op !== "smooth") check(name + " from " + (scale || "the whole map") + ": on foot what was drawn", moved > 0 && (op === "erode" ? row.atPoints <= .01 * made.height && row.of99 <= .1 * made.height : row.part <= 5), row);
      await ev(async () => { const f = window.__forge.it(); await f.undo(); }); await settled();
      const undone = await text(); if (undone !== before) check(name + ": Undo gives the same bytes", false, [before.length, undone.length]);
    }
  }
  // An Erode between two drawn points: the place where the ground on foot is furthest from the drawn one, seen from above and at eye
  // height. And the same whole millimeters here, in the page, and after the world was opened again, in whatever order one asks.
  const heights = (order) => ev((order) => {
    const f = window.__forge.it(), top = f.reader(f.recipe()).top, at = [];
    for (let x = -36000; x <= 36000; x += 250) for (let z = -20000; z <= 20000; z += 1250) at.push([x, z]);
    const out = new Array(at.length); for (let n = 0; n < at.length; n++) { const i = order < 0 ? at.length - 1 - n : n * order % at.length; out[i] = top(...at[i]); }
    return out.join();
  }, order);
  const worst = [];
  if (!FINE) {
    for (const [name, op] of brushes.filter(([name, op]) => op === "erode" && coarse(name))) {
      await ev(() => { const f = window.__forge.it(); f.view.fit(f.camera, false, f.kit.head); }); await page.waitForTimeout(700); await settled();
      await take(name, op); await page.mouse.move(801, 500); await page.waitForTimeout(250); await settled();
      const before = await text(), shown = await look(), made = await draw(name, op); await page.waitForTimeout(150); await settled();
      const after = await text(), now = await look(), a = fieldReader(JSON.parse(before)).top, r = recipes.normalize(JSON.parse(after)), b = fieldReader(r).top, p = made.drawn;
      saved.set("/saved-" + name + ".json", after);
      let far = { by: -1 }, outside = 0;
      for (const [i, [x, z, y]] of shown.entries()) {
        const foot = b(x, z) - a(x, z), by = Math.abs(foot - (now[i][2] - y)), X = Math.floor(x / p) * p, Z = Math.floor(z / p) * p;
        const corner = [[X, Z], [X + p, Z], [X, Z + p], [X + p, Z + p]].map(([x, z]) => b(x, z) - a(x, z));
        outside = Math.max(outside, foot - Math.max(...corner), Math.min(...corner) - foot);
        if (by > far.by) far = { by, x, z, foot, drawn: now[i][2] - y };
      }
      // Where one sees it from, a few steps away on ground that is nearly level.
      let from;
      for (let d = 3; d <= 9; d += .5) for (let n = 0; n < 24; n++) {
        const t = n * Math.PI / 12, x = Math.round(far.x + d * 1000 * Math.cos(t)), z = Math.round(far.z + d * 1000 * Math.sin(t)), y = b(x, z), eye = y + 1600, goal = b(far.x, far.z) + 50;
        const tilt = Math.max(...[[400, 0], [-400, 0], [0, 400], [0, -400]].map(([i, j]) => Math.abs(b(x + i, z + j) - y)));
        let clear = true; for (let k = 1; k < 20; k++) if (b(Math.round(x + (far.x - x) * k / 20), Math.round(z + (far.z - z) * k / 20)) > eye + (goal - eye) * k / 20) clear = false;
        if (clear && (!from || tilt < from.tilt)) from = { x, z, y, tilt, pitch: Math.atan2(goal - eye, d * 1000) * 180 / Math.PI };
      }
      await page.mouse.move(30, 700);
      await page.screenshot({ path: join(SHOTS, "worst-" + name + "-1-above.png"), clip: { x: 720, y: 440, width: 160, height: 120 } });
      await ev(([x, y, z]) => window.__forge.it().view.zoom(x, y, z, .03), [far.x / 1000, b(far.x, far.z) / 1000, far.z / 1000]); await page.waitForTimeout(900); await settled(); await pic("worst-" + name + "-2-nearer");
      if (from) {
        await ev(([x, y, z]) => { const f = window.__forge.it(), V = f.brush.position.constructor; f.setMode("off"); f.toggleView(false, new V(x, y, z)); }, [from.x / 1000, from.y / 1000, from.z / 1000]);
        await until(() => ev(() => !window.__forge.it().view.active && window.__forge.it().ready), 6000);
        await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [from.x / 1000, from.z / 1000, Math.atan2(from.x - far.x, from.z - far.z) * 180 / Math.PI, from.pitch]);
        await page.waitForTimeout(1500); await settled(); await pic("worst-" + name + "-3-on-foot");
      }
      const onFoot = !await ev(() => window.__forge.it().view.active);
      const same = await heights(1), here = (() => { const out = []; for (let x = -36000; x <= 36000; x += 250) for (let z = -20000; z <= 20000; z += 1250) out.push(b(x, z)); return out.join(); })();
      worst.push({ brush: name, height: made.height, by: Math.round(far.by), foot: Math.round(far.foot), drawn: Math.round(far.drawn), x: far.x, z: far.z, outside, onFoot, stoodAt: from && [from.x, from.z, from.tilt].join(), same: same === here, heights: here });
      if (onFoot) { await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active), 6000); await page.waitForTimeout(600); await settled(); }
      await ev(async () => { await window.__forge.it().undo(); }); await settled();
    }
    for (const row of worst) {
      await page.goto(WORLD + "/?recipe=/saved-" + row.brush + ".json");
      await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000); await settled();
      row.again = (await heights(-1)) === row.heights && (await heights(7)) === row.heights; delete row.heights;
      check(row.brush + ": no place on foot stands out of its four drawn points", row.outside <= 1, row);
      check(row.brush + ": the same ground here, in the page and opened again", row.same && row.again, row);
    }
    console.table(worst);
  }
  // The smallest brush of each zoom: the size control stops there, and a closer look gives the small one back.
  const least = [];
  if (!FINE) await open();
  if (!FINE) for (const scale of [.0035, .0071, .014]) {
    await ev((s) => { const f = window.__forge.it(); f.view.zoom(0, 5, 0, s); }, scale); await page.waitForTimeout(900); await settled();
    await page.mouse.move(30, 700); // On the menu: the limit is the zoom's, not the picture's.
    least.push(await ev(async (scale) => {
      const f = window.__forge.it(), tick = () => new Promise((r) => requestAnimationFrame(r));
      f.volume = false; f.lowering = false; f.setMode("add"); f.profile.curve = "round"; f.profile.noise = 0; f.radiusM = .5;
      for (let i = 0; i < 4; i++) await tick();
      const radius = f.radiusM; for (let i = 0; i < 3; i++) f.resize(-.25);
      const row = { scale, drawn: f.drawnPitch, radius, shrunk: f.radiusM, held: f.atSmallest, pitch: f.brushPitch };
      f.profile.curve = "level"; for (let i = 0; i < 4; i++) await tick(); row.level = f.radiusM;
      f.profile.curve = "round"; for (let i = 0; i < 4; i++) await tick(); row.back = f.radiusM;
      return row;
    }, scale));
    if (scale === .0071) await pic("smallest");
  }
  if (!FINE) {
    console.table(least);
    for (const row of least) check("the smallest brush at " + row.scale, row.radius > .5
      ? row.shrunk === row.radius && row.held && row.pitch === 250 * row.radius && row.level === .5 && row.back === row.radius
      : row.radius === .5 && !row.held, row);
    // An agent has no zoom, so it says how fine; without a word it gets what it always got.
    // The command is only there on a page with the landforms tool.
    await open("&landforms=1"); await until(() => ev(() => !!window.__forge.it().landforms), 10000);
    const agent = await ev(async () => {
      const f = window.__forge.it(), out = {}, tick = () => new Promise((r) => requestAnimationFrame(r)), done = async () => { while (!f.ready || f.switching || f.pending) await tick(); };
      const ask = async (name, more) => {
        const before = f.recipe().edits.length;
        try { await f.landforms.apply({ tool: "mountain", pathMm: [[60000, 60000]], radiusMm: 32000, heightMm: 6000, ...more }); await done(); }
        catch (e) { out[name] = e.message; return; }
        const s = f.recipe().edits.at(-1); out[name] = f.recipe().edits.length > before ? s.profile.pitchMm : "nothing"; await f.undo(); await done();
      };
      await ask("without", {}); await ask("two", { detailM: 2 }); await ask("eight", { detailM: 8 }); await ask("small", { detailM: 16 }); await ask("odd", { detailM: 3 });
      out.after = f.askedPitch ?? "nothing held"; return out;
    });
    check("an agent's stroke has the detail it asked for", agent.without === 1000 && agent.two === 2000 && agent.eight === 8000 && agent.after === "nothing held", agent);
    check("and is told plainly what doesn't fit", /too small/.test(agent.small) && /Choose a detailM/.test(agent.odd), agent);
  }
  console.table(table);
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
