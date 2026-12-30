// Detail levels that blend both ways: the same tree, the same wood and the same meadow from eight distances walking in and the same eight
// walking out, how bright each level is beside the next, and what the blend costs in a made-up headset.
// node --import tsx trials/forge-level-blend.mjs <dist> <out> walk|turn|late|table|light|eyes|dots|cost [cost: another dist to hold it against; walk: only these walks, as in wood,meadow]
// In every picture each plant has to be there, and all whole and middle shapes together stay inside the allowance. One picture that breaks this fails the run.
// About a minute each. Sealed: every host but the Forge is refused, and the Forge is the folder given.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [folder, output, what, other] = process.argv.slice(2), dist = resolve(folder), out = resolve(output), quick = ["desk","phone","headset"].includes(what), xr = what === "headset" || what === "cost" || what === "eyes";
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-level-blend: timed out"); process.exit(2); }, quick ? 195000 : 720000).unref();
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
const problems = [], fail = (text) => { problems.push(text); console.log("FAIL " + text); };
async function open(dist, worker) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: what === "phone" ? { width: 844, height: 390 } : { width: 1600, height: 900 }, hasTouch: what === "phone", isMobile: what === "phone" });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  if (worker) await ctx.route("**/plant-card-worker.js*", worker);
  await ctx.route(origin + "/plants.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: recipeText(world) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (quick && m.type() === "error" || /THREE\.WebGLProgram|shader error|GL_INVALID|too many active/i.test(m.text())) problems.push(m.text().slice(0, 900)); });
  await page.goto(origin + "/?recipe=/plants.json");
  await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.transitioning; });
  await page.evaluate(() => { window.__forge.freezeBudget?.(true); });
  await page.evaluate(() => {
    const pl = window.__forge.theForge().blockout.planting, own = pl.viewer.bind(pl);
    window.seen = { frames: 0, missing: 0, trees: 0, cover: 0, held: 0 };
    // After each look, what the graphics chip is given. A plant is there if one of its levels is drawn in colour. In a pair only the finer one counts.
    pl.viewer = (...a) => {
      const held = pl.held ?? 0; own(...a);
      const w = window.seen, there = new Map(); let trees = 0, cover = 0;
      for (const m of pl.batches.values()) if (m.visible && m.count) {
        const g = m.geometry, colour = g.drawRange.count > 0, level = g.getAttribute("forgeLevel"), slot = /^plant/.test(m.name.slice(6));
        if (colour) { let n = 0; for (let i = 0; i < m.count; i++) if (!level || level.getX(i) >= 0) n++; there.set(m.userData.formKey, (there.get(m.userData.formKey) ?? 0) + n); }
        if (m.userData.detail && (slot || !m.userData.low)) { const t = m.count * g.index.count / 3; slot ? cover += t : trees += t; }
      }
      let gone = 0; const wanted = new Map();
      for (const p of pl.instances) if (!p.hidden) wanted.set(p.key, (wanted.get(p.key) ?? 0) + 1);
      if (window.whole) for (const [key, n] of wanted) gone += Math.max(0, n - (there.get(key) ?? 0));
      if (window.only) gone = Math.max(0, 1 - (there.get(window.only) ?? 0));
      w.frames++; w.missing = Math.max(w.missing, gone); w.trees = Math.max(w.trees, trees); w.cover = Math.max(w.cover, cover); w.held += (pl.held ?? 0) > held ? 1 : 0;
    };
  });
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
/** What the run has seen in every picture since the last time. The allowances are planting.ts's own. */
const judge = async (page, name) => {
  const w = await page.evaluate(() => { const w = window.seen; window.seen = { frames: 0, missing: 0, trees: 0, cover: 0, held: 0 }; return w; });
  if (!w.frames) fail(name + ": no picture was looked at");
  if (w.missing) fail(`${name}: ${w.missing} plants missing in a picture`);
  if (w.trees > 50000 || w.cover > 18000) fail(`${name}: ${w.trees} triangles of trees, ${w.cover} of ground plants`);
  console.log(`${name}: ${w.frames} pictures, none without a plant: ${!w.missing}, at most ${w.trees} triangles of trees and ${w.cover} of ground plants, limit needed in ${w.held}`);
  return w;
};
const face = (page, yaw, pitch) => page.evaluate(([yaw, pitch]) => { window.__nswpTest.face(yaw, pitch); if (window.__xr) { const a = pitch * Math.PI / 360; window.__xr.quaternion.set(Math.sin(a), 0, 0, Math.cos(a)); } }, [yaw, pitch]);
const go = async (page, x, z, pitch = 4) => {
  await page.evaluate(([x, z]) => window.jump(x, z), [x, z]); await face(page, 0, pitch); await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.grown(), null, { timeout: 90000 }); await page.waitForTimeout(500);
  // From here on every plant's shape and picture is there, so every plant has to be.
  await page.evaluate(() => { window.whole = true; window.seen.missing = 0; });
};
/** In the page: pictures as pixels, to hold against each other. */
const tools = (page) => page.evaluate(() => {
  window.pixels = async (b64) => { const im = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" })), c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
  window.differs = async (a, b) => { const [p, q] = [await window.pixels(a), await window.pixels(b)]; let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(p.data[i + k] - q.data[i + k]))) > 12) n++; return n; };
});
const clip = what === "phone" ? { x: 0, y: 0, width: 844, height: 390 } : { x: 400, y: 50, width: 800, height: 700 }, shot = (page, name) => page.screenshot({ path: join(out, name + ".png"), clip }).then((b) => b.toString("base64"));
const results = {};
try {
  if (what === "late") for (const broken of [false, true]) {
    // Someone walks away from the oak while its picture is still on its way, or never comes from the worker.
    const page = await open(dist, async (route) => { if (broken) return route.abort(); await new Promise((d) => setTimeout(d, 20000)); await route.fallback(); }); await tools(page);
    const { at: [x, z] } = walks.oak, name = broken ? "without the worker" : "with a slow picture";
    await page.evaluate(([x, z]) => window.jump(x, z), [x, z + 9]); await face(page, 0, 4); await page.waitForTimeout(700);
    const key = await page.evaluate(() => { const pl = window.__forge.theForge().blockout.planting, k = pl.trunks.find((p) => p.kind === "oak").key; window.only = k; window.seen.missing = 0; return k; });
    const waits = () => page.evaluate((k) => !window.__forge.theForge().blockout.planting.cards.has(k), key);
    const first = await waits();
    for (const d of [12, 15, 18]) { await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + d]); await shot(page, `late-${broken ? "broken" : "slow"}-${d}`); }
    if (!broken && !(first && await waits())) fail("the picture came too early to try this");
    await page.waitForFunction((k) => window.__forge.theForge().blockout.planting.cards.has(k), key, { timeout: 60000 });
    for (let i = 0; i < 4; i++) { await shot(page, `late-${broken ? "broken" : "slow"}-comes-${i}`); }
    await page.waitForTimeout(600); await shot(page, `late-${broken ? "broken" : "slow"}-there`);
    if (await page.evaluate((k) => { const pl = window.__forge.theForge().blockout.planting; return pl.trunks.find((p) => p.key === k).detail; }, key)) fail(name + ": the full shape is still there");
    results[name] = await judge(page, name); await page.context().close();
  }
  const page = await open(dist); await tools(page);
  if (quick) {
    for (const name of ["tree", "oak", "meadow"]) {
      const { at: [x, z], stops } = walks[name];
      // Near first, as in the walks below. From 24 m no plant of the meadow is to be seen, so the Forge has not asked for their shape yet.
      // These steps of 0.8 m a picture are on it before it comes. At a walk it is there long before the plants have faded in (23 m to 16 m).
      await go(page, x, z + stops.at(-1)); await go(page, x, z + stops[0]);
      for (const [frame, i] of [0, 2, 5, 7, 5, 2, 0].entries()) {
        const d = stops[i];
        await page.evaluate(([x, z]) => window.walkTo(x, z, .8), [x, z + d]);
        await page.waitForTimeout(250);
        await shot(page, what + "-" + name + "-" + frame);
      }
      results[name] = await judge(page, name);
    }
  }
  if (what === "walk") for (const [name, { at: [x, z], stops }] of Object.entries(walks).filter(([n]) => !other || other.split(",").includes(n))) {
    await go(page, x, z + stops.at(-1)); await go(page, x, z + stops[0]);
    const there = [], rows = [];
    for (const [i, d] of stops.entries()) { await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + d]); await page.waitForTimeout(1000); there.push(await shot(page, `${name}-in-${i}`)); }
    await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + stops.at(-1) - 3]);
    for (const [i, d] of [...stops.entries()].reverse()) {
      await page.evaluate(([x, z]) => window.walkTo(x, z), [x, z + d]); await page.waitForTimeout(1000);
      rows[i] = { d, ...await page.evaluate(async ([a, b]) => { const [p, q] = [await window.pixels(a), await window.pixels(b)]; let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(p.data[i + k] - q.data[i + k]))) > 12) n++; return { differs: n }; }, [there[i], await shot(page, `${name}-out-${i}`)]) };
    }
    results[name] = rows; results[name + " seen"] = await judge(page, name); console.log(name, rows.map((r) => `${r.d} m: ${r.differs}`).join(", "));
  }
  if (what === "turn") for (const [name, d] of [["wood", 16], ["wood", 4], ["pines", 8], ["meadow", 4]]) {
    // Someone looks away from the wood, and then round to it: at once, in half a second, and at a stroll.
    const { at: [x, z] } = walks[name], id = `${name}-${d}`; await go(page, x, z + d); const before = await shot(page, `turn-${id}-before`), rows = [];
    for (const frames of [1, 36, 144]) {
      await face(page, 180, 4); await page.waitForTimeout(1200);
      await page.evaluate(async (frames) => { for (let i = 1; i <= frames; i++) { window.__nswpTest.face(180 * (1 - i / frames), 4); await new Promise(requestAnimationFrame); } }, frames);
      await shot(page, `turn-${id}-${frames}-first`); await page.waitForTimeout(1200);
      rows.push({ turned: frames, differs: await page.evaluate(async ([a, b]) => window.differs(a, b), [before, await shot(page, `turn-${id}-${frames}-rest`)]), ...await judge(page, `turn ${id} in ${frames} pictures`) });
      if (rows.at(-1).differs > 400) fail(`turn ${id}: ${rows.at(-1).differs} points differ after the turn`);
    }
    results["turn " + id] = rows; console.log("turn", id, rows.map((r) => `${r.turned}: ${r.differs}`).join(", "));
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
    results.table = rows; await judge(page, "table"); console.log("table", JSON.stringify(rows));
  }
  if (what === "light") for (const [name, d, finer, coarser] of [["tree", 30, 2, 1], ["tree", 62, 1, 0], ["oak", 12, 2, 0], ["pines", 14, 2, 0], ["meadow", 6, 2, 0]]) {
    // The same place with only one of the two levels, with both in equal parts, and with none, which says where the plants are.
    const { at: [x, z] } = walks[name]; await go(page, x, z + d); const seen = {};
    for (const mode of ["none", "finer", "coarser", "both", "live"]) {
      await page.evaluate(([mode, finer, coarser]) => {
        const p = window.__forge.theForge().blockout.planting; window.own ??= { divide: p.divide, share: p.borders.map((b) => b.clone()) };
        p.divide = mode === "live" || mode === "none" ? window.own.divide : function (list, room, count, near, far, inner, outer, ranks) {
          window.own.divide.call(this, list, room, count, near, far, inner, outer, ranks);
          const edge = finer === 2 ? inner : outer, b = this.borders[edge];
          for (const q of list) mode === "both" ? this.change(q, finer, coarser, edge) : this.change(q, mode === "finer" ? finer : coarser);
          if (mode === "both") { b.z = -1e6; b.w = 1e6; ranks.set(-1e6, 1e6, -1e6, 1e6); }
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
  if (what === "eyes") for (const [name, stops] of [["oak", [14.5, 13, 12.4, 11.8, 11.2, 10.2]], ["tree", [37, 34, 31, 29, 27]], ["wood", [4]], ["meadow", [6]]]) {
    // Both eyes, before, in and after the blend. The plant must not grow darker, brighter or thinner on the way.
    const { at: [x, z] } = walks[name], rows = [];
    for (const d of stops) {
      await go(page, x, z + d); const seen = {};
      for (const mode of ["plants", "none"]) {
        await page.evaluate((mode) => window.__forge.theForge().blockout.planting.group.traverse((o) => { if (o.userData.formKey !== undefined) o.layers[mode === "none" ? "disableAll" : "enable"](0); }), mode);
        await page.waitForTimeout(300); seen[mode] = (await page.screenshot(mode === "plants" ? { path: join(out, `eyes-${name}-${d}.png`) } : {})).toString("base64");
      }
      await page.evaluate(() => window.__forge.theForge().blockout.planting.group.traverse((o) => { if (o.userData.formKey !== undefined) o.layers.enable(0); }));
      rows.push({ d, ...await page.evaluate(async ([a, b]) => { const [p, q] = [await window.pixels(a), await window.pixels(b)], sum = [0, 0, 0]; let n = 0; for (let i = 0; i < p.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(p.data[i + k] - q.data[i + k]) > 10)) { n++; for (const k of [0, 1, 2]) sum[k] += p.data[i + k]; } return { covers: n, colour: sum.map((v) => +(v / n).toFixed(1)) }; }, [seen.plants, seen.none]) });
    }
    // The dots are chosen for the middle between the eyes. Were that one of the eyes, the other would be twice as far off as the overlap allows for.
    const off = await page.evaluate(() => { const f = window.__forge.theForge(), pl = f.blockout.planting, at = f.renderer.xr.getCamera().cameras.map((c) => pl.group.worldToLocal(c.position.clone().setFromMatrixPosition(c.matrixWorld)).distanceTo(pl.head)); return Math.abs(at[0] - at[1]); });
    if (off > .001) fail(`eyes ${name}: the plants' head is ${(off * 1000).toFixed(1)} mm nearer to one eye`);
    await judge(page, "eyes " + name); results["eyes " + name] = rows; console.log("eyes", name, rows.map((r) => `${r.d} m: ${r.covers} points × d² ${Math.round(r.covers * r.d * r.d / 1000)}, ${r.colour}`).join("; "));
  }
  if (what === "dots") {
    // The Forge's own shader lines, on two surfaces one behind the other: a leaf in front of the stem and the picture at the stem, seen by two eyes 64 mm apart with a Quest 3S's 1150 pixels to a tangent of 1.
    const { blendVertexPars, blendFragmentPars, blendFragment } = await import(join(ROOT, "sites/forge/src/level-blend.ts"));
    results.dots = await page.evaluate(([v, fp, f]) => {
      const size = 1024, pixels = 1150, gap = .032, c = new OffscreenCanvas(size, size), gl = c.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true }), p = gl.createProgram();
      const add = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, "#version 300 es\nprecision highp float; precision highp int;\n" + text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); };
      add(gl.VERTEX_SHADER, `#define attribute in\n#define varying out\n${v}\nin vec2 corner; uniform vec4 at; uniform vec3 eye;\nvoid main() { vec3 q = vec3(eye.xy + corner * .6 * (eye.z - at.z), at.z); if (!forgePart(vec2(0., 1.), vec3(0.), 0.)) { gl_Position = vec4(2.); return; } vForgeDot = forgeDot(q, vec3(0.)); vec3 to = q - eye; float k = ${(2 * pixels / size).toFixed(6)}; gl_Position = vec4(to.xy * k, -to.z * 1.001 - .1, -to.z); }`);
      add(gl.FRAGMENT_SHADER, `#define varying in\n${fp}\nuniform vec4 tint; out vec4 o; void main() { ${f} o = tint; }`);
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
      const u = (n) => gl.getUniformLocation(p, n), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const l = gl.getAttribLocation(p, "corner"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, size, size);
      const rows = [], tall = 5;
      const draw = (x, d, share, list, gap) => {
        gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform3f(u("eye"), x, 1.6, d); gl.uniform3f(u("forgeEye"), 0, 1.6, d); gl.uniform3f(u("forgeAhead"), 0, 0, 0); gl.uniform2f(u("forgeLens"), pixels, gap); gl.uniform4f(u("forgeTrees"), 1e8, 2e8, 1e8, 2e8);
        const level = gl.getAttribLocation(p, "forgeLevel");
        for (const [z, edge, tint] of list) { gl.vertexAttrib3f(level, edge, d / (20 - 4 * share), tall); gl.uniform4f(u("at"), 0, 0, z, 0); gl.uniform4f(u("tint"), ...tint, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        const px = new Uint8Array(size * size * 4); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
      };
      // Distances at which a point of the surface lies a whole number of pixels apart in the two eyes, so that both ask for the very same point.
      for (const [name, z, edge, tint] of [["leaf", 2.5, 1, [1, 0, 0]], ["picture", 0, -1, [0, 1, 0]]]) for (const share of [.2, .5, .8]) for (const shift of [4, 8]) {
        const d = 2 * gap * pixels / shift + z, [a, b] = [-gap, gap].map((x) => draw(x, d, share, [[z, edge, tint]], gap)), k = edge > 0 ? 0 : 1; let differ = 0, n = 0, on = 0;
        for (let y = 100; y < 900; y++) for (let i = 100; i < 900; i++) { const q = a[(y * size + i + shift) * 4 + k], r = b[(y * size + i) * 4 + k]; n++; on += q > 0; differ += (q > 0) !== (r > 0); }
        rows.push({ name, metres: +d.toFixed(1), share, differ: +(differ / n).toFixed(5), kept: +(on / n).toFixed(3) });
      }
      for (const [d, z] of [[11.7, 2.5], [18, 1.1], [38, 3]]) for (const share of [.2, .5, .8]) for (const eyes of [gap, 0]) {
        const px = draw(eyes, d, share, [[z, 1, [1, 0, 0]], [0, -1, [0, 1, 0]]], eyes); let sky = 0, leaf = 0, n = 0;
        for (let y = 100; y < 900; y++) for (let i = 100; i < 900; i++) { const q = (y * size + i) * 4; n++; if (!px[q] && !px[q + 1]) sky++; if (px[q]) leaf++; }
        rows.push({ name: eyes ? "both levels, one eye of two" : "both levels, at the desk", metres: d, share, sky: +(sky / n).toFixed(5), leaf: +(leaf / n).toFixed(3) });
      }
      return rows;
    }, [blendVertexPars, blendFragmentPars, blendFragment]);
    for (const row of results.dots) { console.log(JSON.stringify(row)); if (row.differ > .01) fail(`${row.name} at ${row.metres} m: ${row.differ} of its dots differ between the eyes`); if (row.sky > .015) fail(`${row.name} at ${row.metres} m: ${row.sky} looks through`); }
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
          return { gpu: ms, work: mid("work"), calls: mid("calls"), triangles: mid("triangles"), most: Math.max(...rows.map((r) => r.triangles)), frames: rows.length };
        }, mode));
      }
      const number = (v) => typeof v === "number" ? v : v?.median ?? v?.ms ?? NaN, mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
      results[spot] = Object.fromEntries(Object.entries(runs).filter(([, l]) => l.length).map(([m, l]) => [m, { gpuMs: +mid(l.map((r) => number(r.gpu))).toFixed(3), quarterMs: +l.map((r) => number(r.gpu)).sort((a, b) => a - b)[l.length >> 2].toFixed(3), all: l.map((r) => +number(r.gpu).toFixed(2)), workMs: mid(l.map((r) => r.work)), calls: Math.max(...l.map((r) => r.calls)), triangles: mid(l.map((r) => r.triangles)), mostTriangles: Math.max(...l.map((r) => r.most)) }]));
      await judge(page, spot);
      console.log(spot, JSON.stringify(results[spot]), JSON.stringify(runs.blend[0].gpu));
    }
  }
} catch (e) { problems.push("STOPPED " + String(e.stack ?? e).slice(0, 900)); } finally { await browser.close(); }
writeFileSync(join(out, what + ".json"), JSON.stringify({ results, problems }, null, 1));
console.log(problems.length ? "PROBLEMS " + problems.slice(0, 5).join("\n") : "no page or shader errors"); process.exit(problems.length ? 1 : 0);
