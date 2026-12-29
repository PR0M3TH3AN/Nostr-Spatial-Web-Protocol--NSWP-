// A world with characters (world format 50) opens in every finished Forge, also one that offers no tool to place them: they are drawn,
// kept with every word when the world is changed, undone and opened again, and no Characters button stands there. A world of before
// says what it said. With `cost` as the third word: what a picture of 1, 4 and 8 of them takes the graphics chip, against none.
//
//   node --import tsx trials/forge-reads-characters.mjs [dist] [out] [cost]
//
// Nothing is published. Every host but the page itself is refused.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/reads-characters"), costOnly = process.argv[4] === "cost";
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-reads-characters: over 5 minutes"); process.exit(2); }, 300000).unref();
let bad = 0;
const shots = {};
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "ok    " : "FAIL  ") + name + (ok || got === undefined ? "" : "  " + JSON.stringify(got).slice(0, 600))); };

/** The same words and numbers, in whatever order they stand. */
const inOrder = (x) => Array.isArray(x) ? x.map(inOrder) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, inOrder(x[k])])) : x ?? null;
const alike = (a, b) => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));

const people = ["villager", "child", "robot", "dog", "spider", "spirit", "mara", "wolf"];
const crowd = (n, mode = (i) => i % 2 ? "roam" : "stay") => people.slice(0, n).map((who, i) => ({ id: i + 1, who, mode: mode(i), x: -4500 + 3000 * (i % 4), y: 0, z: -2000 + 4000 * (i >> 2), size: 100, ring: 2000, turn: 0 }));
const land = (cast) => normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), ...(cast ? { cast } : {}) } });
const texts = { "/plain.json": recipeText(land()), "/cast.json": recipeText(land(crowd(8))) };
check("the world asks for format 50", JSON.parse(texts["/cast.json"]).format === 50, JSON.parse(texts["/cast.json"]).format);

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const inside = (page, f) => page.evaluate("(" + f + ")(window.__forge.theForge())");
try {
  if (!costOnly) {
  for (const path of Object.keys(texts)) {
    const name = path.slice(1, -5), errors = [];
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route((u) => u.pathname === path, (r) => r.fulfill({ contentType: "application/json", body: texts[path] }));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + "/?recipe=" + path);
    await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.refining; }, undefined, { timeout: 60000 });
    const now = () => inside(page, (f) => ({ root: f.root, format: f.recipe().format ?? 0, cast: f.recipe().studio?.cast ?? null, drawn: f.cast?.stats().members?.length ?? 0, writes: !!f.cast?.writable }));
    const first = await now(), want = JSON.parse(texts[path]);
    check(name + ": opens and says its format", first.format === (want.format ?? 0), [first.format, want.format]);
check(name + ": every character is there", alike(first.cast, want.studio?.cast ?? null), first.cast);
    if (want.studio?.cast) check(name + ": all of them are drawn", !!await page.waitForFunction((n) => window.__forge.theForge().cast.stats().members?.length === n, want.studio.cast.length, { timeout: 30000 }).catch(() => null), await now());
    const button = await page.locator('[data-tool="Characters"]').count();
    check(name + ": the Characters button stands there only where they can be placed", !!button === first.writes, [button, first.writes]);
    await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(3000);
    shots[name] = (await page.screenshot({ path: join(out, name + ".png") })).toString("base64");
    await page.getByRole("button", { name: "Raise", exact: true }).first().click();
    await page.mouse.move(760, 600);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(760 + i * 9, 600 + i * 3); await page.waitForTimeout(25); }
    await page.mouse.up();
    const changed = (root, same) => page.waitForFunction(([r, s]) => { const f = window.__forge.theForge(); return f.ready && !f.refining && (f.root === r) === s; }, [root, same], { timeout: 20000 });
    await changed(first.root, false);
    const drawn = await now();
    check(name + ": a stroke leaves them and the format alone", alike(drawn.cast, first.cast) && drawn.format === first.format, drawn);
    await page.getByRole("button", { name: /^Undo/ }).first().click();
    await changed(first.root, true);
    check(name + ": Undo is the same world again", true);
    // Opened again from this device's own copy.
    await page.waitForFunction(() => window.__forge.theForge().displayed.saved, undefined, { timeout: 20000 }).catch(() => {});
    await page.goto(origin + "/?resume=1");
    await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.refining; }, undefined, { timeout: 60000 });
    const again = await now();
    check(name + ": opened again, it has them all", alike(again.cast, first.cast) && again.format === first.format, again);
    check(name + ": no errors", !errors.length, errors);
    await ctx.close();
  }
  // The same land with and without them: many points of the picture are others.
  const paper = await browser.newPage();
  const others = await paper.evaluate(async ([a, b]) => {
    const read = async (x) => { const i = await createImageBitmap(await (await fetch("data:image/png;base64," + x)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(300, 150, 700, 560).data; };
    const [p, q] = [await read(a), await read(b)];
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(q[i] - p[i]) + Math.abs(q[i + 1] - p[i + 1]) + Math.abs(q[i + 2] - p[i + 2]) > 60) n++;
    return n;
  }, [shots.plain, shots.cast]);
  check("cast: they are seen", others > 500, others);
  }
  if (costOnly) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1600, height: 1000 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route((u) => u.pathname === "/cast.json", (r) => r.fulfill({ contentType: "application/json", body: texts["/cast.json"] }));
    const page = await ctx.newPage();
    await page.goto(origin + "/?recipe=/cast.json");
    await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return f?.ready && !f.refining && f.cast.stats().members?.length === 8; }, undefined, { timeout: 60000 });
    await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 3000 }).catch(() => {});
    // On foot among them, so they are as large as a visitor sees them.
    if (!await page.evaluate(() => window.__nswpTest.controls.run("fg-explore"))) throw Error("no Explore");
    await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.playing && !f.view.active && !f.transitioning; }, undefined, { timeout: 30000 });
    await page.waitForTimeout(4000);
    console.log("      on foot among them");
    page.on("console", (m) => { if (m.text().startsWith("cost ")) console.log("      " + m.text()); });
    const got = await page.evaluate(async (crowds) => {
      const f = window.__forge.theForge(), r = f.renderer, whole = f.recipe(), recipe = f.recipe, gl = r.getContext(), timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!timer) return { none: "this browser has no graphics clock" };
      let scene = f.group; while (scene.parent) scene = scene.parent;
      const before = scene.onBeforeRender, after = scene.onAfterRender, rows = {}, waiting = []; let now = "", open = null;
      const draw = r.info.render, calls = {}, tris = {}, step = {}, cast = f.cast, was = cast.update;
      cast.update = function (dt) { const t = performance.now(); was.call(this, dt); if (now) (step[now] ??= []).push(performance.now() - t); };
      scene.onBeforeRender = function (...a) { before.apply(this, a);
        while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, to } = waiting.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) (rows[to] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
        if (now && !open && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { open = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, open); } };
      scene.onAfterRender = function (...a) { if (open) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting.push({ q: open, to: now }); open = null; calls[now] = draw.calls; tris[now] = draw.triangles; } after.apply(this, a); };
      const frames = (n) => new Promise((ok) => { const next = () => (n-- ? requestAnimationFrame(next) : ok()); next(); });
      // The page's own land, light and camera stay as they are. Only the list of characters is another.
      const worlds = Object.fromEntries([0, 1, 4, 8].map((n) => { const studio = { ...whole.studio }; if (n) studio.cast = crowds[n]; else delete studio.cast; return [n, { ...whole, studio }]; }));
      const show = async (n) => {
        now = ""; f.recipe = () => worlds[n];
        const there = () => { const m = cast.stats().members ?? []; return m.length === n && m.every((c) => !c.planning && !c.hidden); };
        for (let i = 0; i < 300 && !there(); i++) await frames(1);
        if (!there()) throw Error(n + " characters never stood there");
        await frames(20);
      };
      const mid = (v) => { const s = [...v].sort((p, q) => p - q); return +s[s.length >> 1].toFixed(3); }, out = {};
      for (const n of [1, 4, 8]) {
        for (const k of ["none", "with", "with", "none", "none", "with", "with", "none"]) { await show(k === "with" ? n : 0); now = k + n; await frames(40); now = ""; await frames(8); }
        console.log("cost " + n + " after " + Math.round(performance.now() / 1000) + " s");
        out[n] = { graphicsMsWithout: mid(rows["none" + n]), graphicsMsWith: mid(rows["with" + n]), callsWithout: calls["none" + n], callsWith: calls["with" + n], trianglesWithout: tris["none" + n], trianglesWith: tris["with" + n], scriptMsWithout: mid(step["none" + n]), scriptMsWith: mid(step["with" + n]), pictures: rows["with" + n].length };
      }
      f.recipe = recipe; await frames(60); scene.onBeforeRender = before; scene.onAfterRender = after; cast.update = was;
      return out;
    }, { 1: crowd(1), 4: crowd(4), 8: crowd(8) });
    await page.screenshot({ path: join(out, "cost-eight.png") });
    console.log("cost of a picture, 1600 x 1000, on this computer:\n" + JSON.stringify(got, null, 1));
    check("all three were timed, with and without", [1, 4, 8].every((n) => got[n]?.pictures > 40 && got[n].trianglesWith > got[n].trianglesWithout), got);
  }
} catch (e) { check("went to the end", false, e.message); }
finally { await browser.close(); }
console.log(bad ? "NOT GREEN" : "GREEN");
process.exit(bad ? 1 : 0);
