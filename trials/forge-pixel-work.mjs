// What each saving in a wall's pixel is worth, and that the picture stays the same (sites/forge/src/pixel-work.ts).
//
//   node trials/forge-pixel-work.mjs <quest-tour build> [saving,saving …|each|all] [out] [stop]      after building; no server, no login
//
// In a headset, at the size a Quest 3S draws for two eyes: one frozen picture of the room, drawn with a saving and without it by turns
// (A, B, B, A) with the graphics timer around each, and the two pictures held against each other. The savings are switched in the page,
// which makes the programs anew; a visitor's page never does that. "each": every one by itself against none, and then all.
// DEAR=1: with the close-up detail of a computer. ALLOWED=1: a saving that works a number out another way may round it the other way.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, which = "each", out, stop = "guard"] = process.argv.slice(2), ROUNDS = +(process.env.ROUNDS ?? 12), allowed = +(process.env.ALLOWED ?? 0);
if (!dist) throw Error("Expected <quest-tour build> [savings] [out] [stop]");
if (out) mkdirSync(resolve(out), { recursive: true });
/** x, height of the eyes, z, turn, tilt. */
const places = {
  guard: { arrive: [4.4, 1.6, 7.2, 275], bunk: [5.8, 1.5, 6.2, 0], desk: [5, 1.5, 6.2, 270], "concrete 1 m": [6.6, 1.5, 6.9, 270], "concrete 30 cm": [6.95, 1.5, 6.9, 270], floor: [5, 1.6, 6.4, 200, -50], "tiles 1 m": [5.8, 1.5, 5.3, 0], "wall 4 m": [3.2, 1.5, 5.9, 270], corridor: [1.2, 1.6, 5.8, 275] },
  cabin: { arrive: null }, lantern: { arrive: null, inside: [2.9, 1.7, .45, 200] },
}[stop];
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0;
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 3360, height: 1760 }, deviceScaleFactor: 1, userAgent: QUEST }), errors = [];
  await ctx.routeWebSocket(/^wss?:/, (w) => w.close());
  await headset(ctx);
  await serveForge(ctx, resolve(dist));
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 600)); });
  await page.goto(origin + "/?tour=" + stop);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().ready);
  await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  await page.waitForFunction((guard) => { const f = window.__forge.theForge(); return !f.settling && (!guard || !!f.group.getObjectByName("forge-damage")); }, stop === "guard");
  await page.evaluate(() => window.__forge.theForge().frameBudget.hold());
  // As on a computer: both kinds of holes, and two lamps on the relief.
  if (process.env.DEAR) await page.evaluate(() => { window.__forge.theForge().blockout.coatings.fine.close.uniforms.closeCheap.value = false; });
  await page.waitForTimeout(4000);
  const all = await page.evaluate(() => {
    const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), { work, shade } = f.blockout.coatings, keys = Object.keys(work), seen = new Set();
    let now = keys.join();
    /** The next pictures are drawn with these savings and no others. The first time makes the programs. */
    const use = (names) => { now = names.join(); for (const k of keys) work[k] = names.includes(k); shade.programs.now();
      const ms = new Set(); f.kit.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMaterial) ms.add(m); });
      for (const m of ms) { if (!seen.has(m)) { seen.add(m); const k = m.customProgramCacheKey; m.customProgramCacheKey = function () { return k.call(this) + "@" + now; }; } m.needsUpdate = true; } };
    window.__work = (kinds, rounds, keep) => new Promise((done, fail) => { const draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no main picture")); }, 60000);
      r.render = function (scene, camera) {
        if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera);
        r.render = draw; clearTimeout(late);
        let still = false; const names = Object.keys(kinds), q = [], pics = {}, go = (n) => { use(kinds[n]); draw.call(r, scene, camera); };
        try {
          for (const n of names) go(n);
          for (let i = 0; i < rounds; i++) for (const n of i % 2 ? [...names].reverse() : names) { use(kinds[n]); const one = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, one); draw.call(r, scene, camera); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push([n, one]); if (i % 4 === 3) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
          for (const n of names) { go(n); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); pics[n] = d; }
          { go(names[0]); const a = pics[names[0]], d = new Uint8ClampedArray(a.length); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, d); let i = 0; while (i < a.length && a[i] === d[i]) i++; still = i === a.length; }
          use(keys); draw.call(r, scene, camera);
        } catch (e) { return fail(e); }
        const poll = () => { if (!gl.getQueryParameter(q.at(-1)[1], gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 30);
          const w = gl.drawingBufferWidth, a = pics[names[0]], rep = {};
          for (const n of names) { const l = q.filter(([m]) => m === n).map(([, one]) => gl.getQueryParameter(one, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y), b = pics[n]; let differ = 0, over = 0, most = 0;
            for (let i = 0; i < a.length; i += 4) { const m = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (m) differ++; if (m > 2) over++; if (m > most) most = m; }
            rep[n] = { ms: l[l.length >> 1], differ, over, most }; }
          window.__kept = keep ? { w, pics } : undefined; done({ rep, still }); };
        setTimeout(poll, 100);
      }; });
    window.__png = async (n) => { const { w, pics } = window.__kept, d = pics[n], h = d.length / 4 / w, up = new Uint8ClampedArray(d.length); for (let y = 0; y < h; y++) up.set(d.subarray(4 * w * (h - 1 - y), 4 * w * (h - y)), 4 * w * y);
      for (let i = 3; i < up.length; i += 4) up[i] = 255; const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0); const a = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
    return keys;
  });
  const kinds = { none: [], ...(which === "each" ? Object.fromEntries(all.map((k) => [k, [k]])) : which === "all" ? {} : Object.fromEntries(which.split(" ").map((k) => [k, k.split(",")]))), all };
  const names = Object.keys(kinds), sums = {};
  for (const [place, at] of Object.entries(places)) {
    if (at) { await page.evaluate(([x, y, z, yaw, pitch = 0]) => { const kit = window.__nswpTest, d = window.__xr, b = pitch * Math.PI / 360; d.position.y = y; d.quaternion.set(Math.sin(b), 0, 0, Math.cos(b)); kit.teleport(x, z); kit.face(yaw, 0); }, at); await page.waitForTimeout(1500); }
    // Every draw moves the light in a room on a little until it has settled. Then two pictures differ without any saving, and it is tried again.
    let rep, still = false;
    for (let tries = 0; !still && tries < 4; tries++) { if (tries) await page.waitForTimeout(4000); ({ rep, still } = await page.evaluate(([k, r, keep]) => window.__work(k, r, keep), [kinds, ROUNDS, !!out])); }
    if (!still) { bad++; console.log(place + ": the picture never came to rest, so nothing can be said of it"); }
    console.log(place.padEnd(15) + names.map((n) => { const q = rep[n]; (sums[n] ??= []).push(q.ms); if (q.most > allowed) bad++; return `${n} ${q.ms.toFixed(1)}${n === "none" ? "" : ` (${(q.ms - rep.none.ms).toFixed(1)}; ${q.differ ? `${q.differ} differ, ${q.over} by over 2, most ${q.most}` : "equal"})`}`; }).join(" · "));
    if (out) for (const n of ["none", "all"]) writeFileSync(`${resolve(out)}/${stop}-${place.replace(/\W+/g, "-")}-${n}.png`, Buffer.from(await page.evaluate((n) => window.__png(n), n), "base64"));
  }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, none = mean(sums.none);
  console.log("mean           " + names.map((n) => `${n} ${mean(sums[n]).toFixed(2)}${n === "none" ? "" : ` (${(100 * (mean(sums[n]) / none - 1)).toFixed(1)}%)`}`).join(" · "));
  if (errors.length) { bad++; console.log(errors.slice(0, 4)); }
} finally { await browser.close(); }
if (bad) { console.log("NOT THE SAME, or an error: " + bad); process.exitCode = 1; }
