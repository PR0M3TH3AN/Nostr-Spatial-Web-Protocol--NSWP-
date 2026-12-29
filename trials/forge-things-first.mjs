// Furniture near by is drawn before the walls it hides (BEFORE_WALLS, sites/forge/src/before-ground.ts). The picture has to be the same.
//
//   node trials/forge-things-first.mjs <quest-tour build> [out] [guard|cabin|lantern]      after building; no server, no login. About two minutes.
//
// In each furnished room of the tour, in a headset: one and the same picture with furniture after the walls and before them, standing
// and in centimetre steps. Told are the pixels that differ, which pieces meet there, how often a pixel is shaded and the graphics time of both.
// Where a piece touches a wall in the same plane, either may win at a single point of its edge. More than a few of those, or three
// next to each other, fail the trial.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, out, only] = process.argv.slice(2);
if (!dist) throw Error("Expected <quest-tour build> [out] [stop]");
if (out) mkdirSync(resolve(out), { recursive: true });
/** x, height of the eyes, z, turn, tilt. */
const places = {
  guard: { arrive: [4.4, 1.6, 7.2, 275], bunk: [5.8, 1.5, 6.2, 0], desk: [5, 1.5, 6.2, 270], floor: [5, 1.6, 6.4, 200, -50], corridor: [1.2, 1.6, 5.8, 275], "behind the door": [-1.5, 1.6, 5.8, 270] },
  cabin: { arrive: null, turned: [null, 1.6, null, 120], "other way": [null, 1.6, null, 240], down: [null, 1.6, null, 30, -40] },
  lantern: { arrive: null, inside: [2.9, 1.7, .45, 200], "inside, turned": [2.9, 1.7, .45, 20], stairs: [6.2, 1.7, 1.2, 90] },
};
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const STEPS = 24, most = 12;
let bad = 0;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const [stop, views] of Object.entries(places)) {
    if (only && stop !== only) continue;
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 3360, height: 1760 }, deviceScaleFactor: 1, userAgent: QUEST });
    await ctx.routeWebSocket(/^wss?:/, (w) => w.close());
    await headset(ctx);
    await serveForge(ctx, resolve(dist));
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/?tour=" + stop);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().ready);
    await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await page.waitForFunction(() => !window.__forge.theForge().settling);
    await page.evaluate(() => window.__forge.theForge().frameBudget.hold());
    await page.waitForTimeout(6000);
    await page.evaluate(() => {
      const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      /** The next main picture belongs to `what`: nothing in the room moves while it draws. */
      const main = (what) => new Promise((done, fail) => { const draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no main picture")); }, 30000);
        r.render = function (scene, camera) { if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera); r.render = draw; clearTimeout(late); try { done(what(() => draw.call(r, scene, camera))); } catch (e) { fail(e); } }; });
      const moved = () => { const l = []; f.kit.scene.traverse((o) => { if (o.isMesh && o.renderOrder === -1.5 && o.visible) l.push(o); }); return l; };
      const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
      const apart = (a, b) => { const l = [], p = new Uint32Array(a.buffer), q = new Uint32Array(b.buffer); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) l.push([i % gl.drawingBufferWidth, Math.floor(i / gl.drawingBufferWidth), Math.max(...[0, 1, 2].map((k) => Math.abs(a[4 * i + k] - b[4 * i + k])))]); return l; };
      window.__both = (names) => main((draw) => {
        const list = moved(), order = (n) => { for (const o of list) o.renderOrder = n; };
        order(0); draw(); let a = read(), again = 1;
        for (let i = 0; again && i < 8; i++) { draw(); const b = read(); again = apart(a, b).length; a = b; }
        order(-1.5); draw(); const b = read(), off = apart(a, b);
        const pieces = !names ? [] : off.slice(0, 6).map(([x, y]) => { const px = new Uint8Array(4), at = () => { gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.join(); }, found = new Set();
          for (const n of [0, -1.5]) { order(n); draw(); const was = at(), all = []; f.kit.scene.traverseVisible((o) => { if (o.isMesh && o.layers.mask) all.push(o); });
            for (const o of all) { const m = o.layers.mask; o.layers.mask = 0; draw(); if (at() !== was) found.add(o.name || o.type); o.layers.mask = m; } } return [...found]; });
        order(-1.5); draw(); return { first: list.length, again, count: off.length, box: off.length ? [0, 1].flatMap((k) => [off.reduce((n, p) => Math.min(n, p[k]), 1e9), off.reduce((n, p) => Math.max(n, p[k]), 0)]) : [], off: off.slice(0, 400), pieces };
      });
      window.__time = (rounds) => main((draw) => { const list = moved(), q = [];
        for (let i = 0; i < rounds; i++) for (const n of i % 2 ? [-1.5, 0] : [0, -1.5]) { for (const o of list) o.renderOrder = n; const one = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, one); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push([n, one]); if (i % 4 === 3) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
        for (const o of list) o.renderOrder = -1.5; draw(); return q; }).then((q) => new Promise((done) => { const poll = () => { if (!gl.getQueryParameter(q.at(-1)[1], gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 30);
          const mid = (n) => { const l = q.filter(([m]) => m === n).map(([, one]) => gl.getQueryParameter(one, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b); return l[l.length >> 1]; }; done({ after: mid(0), before: mid(-1.5) }); }; poll(); }));
    });
    const start = await page.evaluate(() => { const e = window.__forge.theForge().kit.drawnWith.camera.matrixWorld.elements; return [e[12], e[14]]; });
    for (const [name, at] of Object.entries(views)) {
      const go = (at, add = 0) => page.evaluate(([at, add]) => { const kit = window.__nswpTest, d = window.__xr, b = (at[4] ?? 0) * Math.PI / 360; d.position.y = at[1]; d.position.x = add; d.quaternion.set(Math.sin(b), 0, 0, Math.cos(b)); if (!add) { kit.teleport(at[0], at[2]); kit.face(at[3], 0); } }, [at, add]);
      if (at) { await go(at.map((v, i) => v ?? start[i ? 1 : 0])); await page.waitForTimeout(1500); }
      const still = await page.evaluate(() => window.__both(true)), time = await page.evaluate(() => window.__time(14));
      const steps = [];
      if (at) for (let i = 1; i <= STEPS; i++) { await go(at.map((v, i) => v ?? start[i ? 1 : 0]), i * .01); await page.waitForTimeout(60); const s = await page.evaluate(() => window.__both(false)); steps.push(s); }
      if (at) await go(at.map((v, i) => v ?? start[i ? 1 : 0]));
      const all = [still, ...steps].map((s) => s.off), touch = all.some((l) => l.some(([x, y]) => l.filter(([u, v]) => Math.abs(u - x) < 2 && Math.abs(v - y) < 2).length > 2)), worst = Math.max(still.count, ...steps.map((s) => s.count)), restless = Math.max(still.again, ...steps.map((s) => s.again));
      if (restless || worst > most || touch) bad++;
      console.log(`${stop} · ${name}: ${still.first} kinds first, ${time.after.toFixed(1)} -> ${time.before.toFixed(1)} ms, pixels that differ ${still.count}${steps.length ? `, over ${STEPS} steps ${steps.map((s) => s.count).join(" ")}` : ""}, most ${Math.max(0, ...all.flat().map((p) => p[2]))} of 255${touch ? ", TOUCHING in " + still.box.join() : ""}${restless ? ", RESTLESS " + restless : ""}`);
      for (const [i, p] of still.pieces.entries()) console.log("   at", still.off[i].join(), p.join(" | "));
      if (out) writeFileSync(`${resolve(out)}/${stop}-${name.replace(/\W+/g, "-")}.png`, await page.screenshot());
    }
    if (errors.length) { bad++; console.log(stop, errors.slice(0, 3)); }
    await ctx.close();
  }
} finally { await browser.close(); }
if (bad) { console.log(bad + " views failed"); process.exitCode = 1; }
