// Detail levels that blend both ways: the same tree, the same wood and the same meadow from eight distances walking in and the same eight
// walking out, how bright each level is beside the next, and what the blend costs in a made-up headset.
// node --import tsx trials/forge-level-blend.mjs <dist> <out> walk|table|light|eyes|cost [cost: another dist to hold it against; walk: only these walks, as in wood,meadow]
// About a minute each. Sealed: every host but the Forge is refused, and the Forge is the folder given.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [folder, output, what, other] = process.argv.slice(2), dist = resolve(folder), out = resolve(output), xr = what === "cost" || what === "eyes";
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-level-blend: over 8 minutes"); process.exit(2); }, 480000).unref();
const { normalize, recipeText } = await import(join(ROOT, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(ROOT, "sites/forge/src/voxel/studio.ts"));
const { original } = await import(join(ROOT, "sites/forge/src/catalog.ts"));
const { LARGE_BOUNDS } = await import(join(ROOT, "sites/forge/src/voxel/strokes.ts"));
// Five places far enough from each other that none shares its triangles with the next.
const plants = [], field = (kind, x, z, n, apart) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) plants.push({ kind, x: Math.round((x + (i - n / 2 + .5) * apart) * 1000), z: Math.round((z - j * apart) * 1000) }); };
plants.push({ kind: "treeA", x: 0, z: -150000 }, { kind: "oak", x: 100000, z: -150000 });
field("treeA", -150, 0, 16, 3.5); field("pine", 150, 0, 20, 3); field("plantA", 0, 100, 24, .9);
const world = normalize({ seed: 4, boundsMm: LARGE_BOUNDS, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural", plants, paint: { ...original, garden: { treeA: { model: 3, seed: 63 }, oak: { style: 3 }, plantA: { model: 392 } } } } });
/** Where each walk goes to, from which side, and the eight distances. */
const walks = {
  tree: { at: [0, -150], stops: [72, 66, 61, 57, 34, 31, 28, 12] }, oak: { at: [100, -150], stops: [16, 13.4, 12.8, 12.2, 11.6, 11, 10.4, 6] },
  wood: { at: [-151.7, -28], stops: [60, 45, 32, 24, 16, 8, 4, 0] }, pines: { at: [151.5, -30], stops: [60, 45, 36, 30, 24, 16, 8, 0] }, meadow: { at: [.4, 100], stops: [24, 20, 16, 13, 10, 7, 4, 1] },
};

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const problems = [];
async function open(dist) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1600, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  await ctx.route(origin + "/plants.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: recipeText(world) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many active/i.test(m.text())) problems.push(m.text().slice(0, 900)); });
  await page.goto(origin + "/?recipe=/plants.json");
  await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.transitioning; });
  await page.evaluate(() => { window.__forge.freezeBudget?.(true); });
  if (xr) {
    await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting" && window.__forge.theForge().inXR);
  }
  await page.evaluate((xr) => { const c = window.__nswpTest.controls; if (window.__forge.theForge().view.active || !window.__forge.theForge().exploring) c.run(xr ? "arm-explore" : "fg-explore"); }, xr);
  await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && f.exploring && !f.view.active && !f.transitioning; });
  await page.evaluate(() => {
    const f = window.__forge.theForge(), b = f.blockout;
    // Nothing moves but the visitor.
    b.wind.direct({ strength: 0, gust: 0 });
    window.walkTo = async (x, z, step = .12) => {
      const at = f.localEye, frame = () => new Promise((done) => (f.inXR ? f.renderer.xr.getSession() : window).requestAnimationFrame(done));
      const sx = window.stood?.[0] ?? at.x, sz = window.stood?.[1] ?? at.z, n = Math.max(1, Math.ceil(Math.hypot(x - sx, z - sz) / step));
      for (let i = 1; i <= n; i++) { window.__nswpTest.teleport(sx + (x - sx) * i / n, sz + (z - sz) * i / n); await frame(); }
      window.stood = [x, z];
    };
    window.jump = (x, z) => { window.stood = [x, z]; window.__nswpTest.teleport(x, z); };
    window.grown = () => { const p = b.planting; return !p.cards.taking && !p.generated.taking && p.trunks.length > 0 && ![...p.batches.values()].some((m) => m.userData.treeLoading); };
  });
  return page;
}
const face = (page, yaw, pitch) => page.evaluate(([yaw, pitch]) => { window.__nswpTest.face(yaw, pitch); if (window.__xr) { const a = pitch * Math.PI / 360; window.__xr.quaternion.set(Math.sin(a), 0, 0, Math.cos(a)); } }, [yaw, pitch]);
const go = async (page, x, z, pitch = 4) => {
  await page.evaluate(([x, z]) => window.jump(x, z), [x, z]); await face(page, 0, pitch); await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.grown(), null, { timeout: 90000 }); await page.waitForTimeout(500);
};
/** In the page: pictures as pixels, to hold against each other. */
const tools = (page) => page.evaluate(() => {
  window.pixels = async (b64) => { const im = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" })), c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
});
const clip = { x: 400, y: 50, width: 800, height: 700 }, shot = (page, name) => page.screenshot({ path: join(out, name + ".png"), clip }).then((b) => b.toString("base64"));
const results = {};
try {
  const page = await open(dist); await tools(page);
  if (what === "walk") for (const [name, { at: [x, z], stops }] of Object.entries(walks).filter(([n]) => !other || other.split(",").includes(n))) {
    await go(page, x, z + stops.at(-1)); await go(page, x, z + stops[0]);
    const there = [], rows = [];
    for (const [i, d] of stops.entries()) { await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + d]); await page.waitForTimeout(1000); there.push(await shot(page, `${name}-in-${i}`)); }
    await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + stops.at(-1) - 3]);
    for (const [i, d] of [...stops.entries()].reverse()) {
      await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + d]); await page.waitForTimeout(1000);
      rows[i] = { d, ...await page.evaluate(async ([a, b]) => { const [p, q] = [await window.pixels(a), await window.pixels(b)]; let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(p.data[i + k] - q.data[i + k]))) > 12) n++; return { differs: n }; }, [there[i], await shot(page, `${name}-out-${i}`)]) };
    }
    results[name] = rows; console.log(name, rows.map((r) => `${r.d} m: ${r.differs}`).join(", "));
  }
  if (what === "table") {
    // The wood on the table, drawn larger step by step and smaller again.
    await go(page, walks.wood.at[0], walks.wood.at[1]);
    await page.evaluate(() => window.__forge.theForge().toggleView(true));
    await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.view.active && !f.transitioning && !f.switching; }); await page.waitForTimeout(1500);
    await page.evaluate(() => { const v = window.__forge.theForge().view; v.orbit(v.model.localToWorld(v.model.position.clone().set(0, 0, 0)), 0, -.6); v.zoom(-150, 0, -26, .004, [0, 0, 0]); window.size = .004; });
    const to = (size) => page.evaluate(async (size) => { const v = window.__forge.theForge().view, from = window.size, n = Math.max(1, Math.ceil(Math.abs(Math.log(size / from)) / .02)); for (let i = 1; i <= n; i++) { v.zoom(-150, 0, -26, from * (size / from) ** (i / n)); await new Promise(requestAnimationFrame); } window.size = size; await new Promise((d) => setTimeout(d, 1000)); return window.__forge.theForge().blockout.planting.trunks.filter((p) => p.lower !== undefined).length; }, size);
    const sizes = [.004, .01, .02, .035, .05, .07, .1, .15], there = [], rows = [];
    for (const [i, s] of sizes.entries()) { const blends = await to(s); there.push(await shot(page, `table-in-${i}`)); rows.push({ size: s, blends }); }
    await to(.2);
    for (const [i, s] of [...sizes.entries()].reverse()) { await to(s); rows[i].differs = await page.evaluate(async ([a, b]) => { const [p, q] = [await window.pixels(a), await window.pixels(b)]; let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(p.data[i + k] - q.data[i + k]))) > 12) n++; return n; }, [there[i], await shot(page, `table-out-${i}`)]); }
    results.table = rows; console.log("table", JSON.stringify(rows));
  }
  if (what === "light") for (const [name, d, finer, coarser] of [["tree", 30, 2, 1], ["tree", 62, 1, 0], ["oak", 12, 2, 0], ["pines", 14, 2, 0], ["meadow", 6, 2, 0]]) {
    // The same place with only one of the two levels, with both in equal parts, and with none, which says where the plants are.
    const { at: [x, z] } = walks[name]; await go(page, x, z + d); const seen = {};
    for (const mode of ["none", "finer", "coarser", "both", "live"]) {
      await page.evaluate(([mode, finer, coarser]) => {
        const p = window.__forge.theForge().blockout.planting; window.own ??= { divide: p.divide, share: p.borders.map((b) => b.clone()) };
        p.divide = mode === "live" || mode === "none" ? window.own.divide : function (list, room, count, near, far, inner, outer) {
          window.own.divide.call(this, list, room, count, near, far, inner, outer);
          const edge = finer === 2 ? inner : outer, b = this.borders[edge], from = mode === "both" ? -1e6 : 0;
          for (const q of list) mode === "both" ? this.change(q, finer, coarser, edge) : this.change(q, mode === "finer" ? finer : coarser);
          if (mode === "both") b.set(-1e6, 1e6, -1e6, 1e6);
        };
        p.group.traverse((o) => { if (o.userData.formKey !== undefined) o.layers[mode === "none" ? "disable" : "enable"](0); });
        p.selectDetail(); p.draw(); p.last.x = Infinity;
      }, [mode, finer, coarser]);
      await page.waitForTimeout(350); seen[mode] = await shot(page, `light-${name}-${finer}${coarser}-${mode}`);
    }
    results[`${name} ${finer} to ${coarser}`] = await page.evaluate(async (seen) => {
      const none = await window.pixels(seen.none), line = {};
      for (const mode of ["finer", "coarser", "both", "live"]) {
        const p = await window.pixels(seen[mode]), sum = [0, 0, 0]; let n = 0;
        for (let i = 0; i < p.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(p.data[i + k] - none.data[i + k]) > 10)) { n++; for (const k of [0, 1, 2]) sum[k] += p.data[i + k]; }
        line[mode] = { covers: n, colour: sum.map((v) => +(v / n).toFixed(1)) };
      }
      return line;
    }, seen);
    console.log(name, finer, coarser, JSON.stringify(results[`${name} ${finer} to ${coarser}`]));
  }
  if (what === "eyes") for (const [name, d] of [["tree", 30], ["oak", 12], ["wood", 4], ["meadow", 6]]) {
    const { at: [x, z] } = walks[name]; await go(page, x, z + d);
    await page.screenshot({ path: join(out, `eyes-${name}.png`) });
  }
  if (what === "cost") {
    const pages = { after: page, ...(other ? { before: await open(resolve(other)) } : {}) };
    for (const [spot, x, z] of [["in the wood", -151.7, -28], ["in the pines", 151.5, -30], ["in front of the wood", -151.7, 14]]) {
      for (const p of Object.values(pages)) { await p.evaluate(() => window.__on()); await go(p, x, z, 0); await p.evaluate(() => { window.__off = true; }); }
      const runs = { before: [], hard: [], blend: [] }, order = ["before", "hard", "blend", "blend", "hard", "before"].filter((m) => m !== "before" || other);
      for (let round = 0; round < 6; round++) for (const mode of order) {
        const p = mode === "before" ? pages.before : page;
        runs[mode].push(await p.evaluate(async (mode) => {
          const f = window.__forge.theForge(), pl = f.blockout.planting, gpu = f.testClock.gpu, rows = [];
          if (mode !== "before") {
            // Every tree at the level it has more of, as if there were no blend.
            window.both ??= pl.both;
            pl.both = mode === "blend" ? window.both : function (p, fade) { this.submit(p, p.lower === undefined || p.range < this.borders[p.edge].x * 1.1 && p.rank < this.borders[p.edge].z * 1.1 ? p.detail : p.lower, fade, 0); };
            pl.selectDetail(); pl.draw();
          }
          window.__on(); await new Promise((d) => setTimeout(d, 350)); gpu.stop();
          f.sceneFrame = (start, calls, triangles, work) => rows.push({ calls, triangles, work });
          await new Promise((d) => setTimeout(d, 1300));
          f.sceneFrame = undefined; const ms = gpu.take(); gpu.stop(); window.__off = true;
          const mid = (k) => rows.map((r) => r[k]).sort((a, b) => a - b)[rows.length >> 1];
          return { gpu: ms, work: mid("work"), calls: mid("calls"), triangles: mid("triangles"), frames: rows.length };
        }, mode));
      }
      const number = (v) => typeof v === "number" ? v : v?.median ?? v?.ms ?? NaN, mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
      results[spot] = Object.fromEntries(Object.entries(runs).filter(([, l]) => l.length).map(([m, l]) => [m, { gpuMs: +mid(l.map((r) => number(r.gpu))).toFixed(3), quarterMs: +l.map((r) => number(r.gpu)).sort((a, b) => a - b)[l.length >> 2].toFixed(3), all: l.map((r) => +number(r.gpu).toFixed(2)), workMs: mid(l.map((r) => r.work)), calls: l[0].calls, triangles: l[0].triangles }]));
      console.log(spot, JSON.stringify(results[spot]), JSON.stringify(runs.blend[0].gpu));
    }
  }
} catch (e) { problems.push("STOPPED " + String(e.stack ?? e).slice(0, 900)); } finally { await browser.close(); }
writeFileSync(join(out, what + ".json"), JSON.stringify({ results, problems }, null, 1));
console.log(problems.length ? "PROBLEMS " + problems.slice(0, 5).join("\n") : "no page or shader errors"); process.exit(problems.length ? 1 : 0);
