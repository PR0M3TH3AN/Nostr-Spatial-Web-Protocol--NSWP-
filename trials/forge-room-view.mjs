// What a closed room doesn't show is left out of the picture (sites/forge/src/room-view.ts), and the picture stays the same.
//
//   node trials/forge-room-view.mjs <quest-tour build> [stop] [walk|times|jumps]      after building; no server, no login
//
// In a headset, both eyes: one frozen picture is drawn without the saving, with it, and twice without it again. A pixel counts as
// different if none without the saving has it: here and there one takes turns from picture to picture all by itself. "walk" (the default) finds its places itself: every closed room of the stop, a grid of places in it and some
// close to each of its openings and right in it, looking all the way round, up and down. It then turns by 180 degrees in ten pictures.
// PLACES=<file>: {"name": [x, eye height, z, turn, tilt]} instead. ROOMS=1,3: only these. "times" says what a picture costs the page.
// "jumps": the very first picture after each jump, from room to room and in from outside, against the same jump without the saving.
// Every run also counts the pictures drawn beside the eyes' own (reflections, captures): all of them must have the whole world.
// MIRROR=1: with the guard room's reflections on, whose pictures are made then.
// DESK=1: on a computer instead, where the sun casts shadows.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, stop = "guard", what = "walk"] = process.argv.slice(2), desk = !!process.env.DESK;
if (!dist) throw Error("Expected <quest-tour build> [stop] [walk|times|jumps]");
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0;
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1680, height: 880 }, deviceScaleFactor: 1, ...(desk ? {} : { userAgent: QUEST }) }), errors = [];
  await ctx.routeWebSocket(/^wss?:/, (w) => w.close());
  if (!desk) await headset(ctx);
  await serveForge(ctx, resolve(dist));
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 600)); });
  await page.goto(origin + "/?tour=" + stop);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().ready);
  if (!desk) {
    await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  }
  await page.waitForFunction(() => !window.__forge.theForge().settling);
  await page.evaluate(() => window.__forge.theForge().frameBudget.hold());
  await page.waitForTimeout(4000);
  if (desk) console.log("shadows: " + await page.evaluate(() => { const f = window.__forge.theForge(); return f.renderer.shadowMap.enabled && f.blockout.roomSun.castShadow; }));
  const rooms = await page.evaluate(() => {
    const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), view = f.roomView, kit = window.__nswpTest, frame = () => new Promise((go) => window.__xr ? setTimeout(go, 30) : requestAnimationFrame(go));
    window.__look = async ([x, y, z, yaw, pitch = 0, floor]) => { const d = window.__xr, b = pitch * Math.PI / 360; if (d) { d.position.y = y; d.quaternion.set(Math.sin(b), 0, 0, Math.cos(b)); } kit.teleport(x, z); kit.face(yaw, d ? 0 : pitch * Math.PI / 180);
      // A jump lands on the topmost ground. Down in a cellar the world is moved to that floor, as an arrival there does it.
      if (floor !== undefined) { f.groundOffset = floor; f.settle = f.lastFoot = f.walkingTarget = null; }
      await frame(); await frame(); };
    // What is drawn beside the picture for the eyes, and how long the choice takes.
    const beside = (window.__beside = { pictures: 0, without: 0, ms: 0 }), own = r.render, begin = view.begin;
    r.render = function (scene, camera) { if (scene !== f.kit.scene || camera !== f.kit.drawnWith?.camera) { beside.pictures++; if (view.hidden.length) beside.without++; } return own.call(this, scene, camera); };
    view.begin = function (...a) { const at = performance.now(); begin.apply(this, a); beside.ms = Math.max(beside.ms, performance.now() - at); };
    // The first picture that is drawn at all after a jump: nothing has been seen from there before.
    window.__jump = (place, on) => { const first = main((go) => { go(on); const b = read(), left = view.stats.left, room = view.stats.room; go(false); const a = read(); let differ = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++; return { differ, left, room }; }); return window.__look(place).then(() => first); };
    const main = (then) => new Promise((done, fail) => { const draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no main picture")); }, 60000);
      r.render = function (scene, camera) { if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera); r.render = draw; clearTimeout(late); try { done(then((on) => { view.enabled = on; draw.call(r, scene, camera); })); } catch (e) { fail(e); } finally { view.enabled = true; } }; });
    const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return new Uint32Array(d.buffer); };
    const count = () => ({ calls: r.info.render.calls, triangles: r.info.render.triangles });
    window.__pair = () => main((go) => { go(true); go(false); const a = read(), before = count(); go(true); const b = read(), after = count(), stats = { ...view.stats }; go(false); const c = read(); go(false); const d = read(); let differ = 0, still = true; for (let i = 0; i < a.length; i++) { if (a[i] !== b[i] && b[i] !== d[i]) differ++; if (a[i] !== c[i]) still = false; } return { differ, still, before, after, ...stats }; });
    // The page's own work for a picture, by turns, the chip's not waited for.
    window.__times = (n) => main((go) => { const t = { on: [], off: [] }; go(true); go(false); for (let i = 0; i < n; i++) for (const on of i % 2 ? [true, false] : [false, true]) { const at = performance.now(); go(on); t[on ? "on" : "off"].push(performance.now() - at); if (i % 4 === 3) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1]; return [mid(t.off), mid(t.on)]; });
    return f.blockout.state.blocks.flatMap((b, i) => b.type === "room" && !b.sketch ? [{ i, b, m: f.blockout.roomGeometry.plans[i].matrix.elements.slice() }] : []);
  });
  if (process.env.MIRROR) {
    for (let i = 0; i < 5; i++) { const label = await page.evaluate(() => { const c = window.__nswpTest.controls, row = c.view().sections.flatMap((s) => s.items).find((i) => i.id === "fg-close-mirror"), l = typeof row.label === "function" ? row.label() : row.label; if (!l.endsWith("Room and lamps")) c.run("fg-close-mirror"); return l; }); if (label.endsWith("Room and lamps")) break; }
    await page.waitForTimeout(8000);
  }
  const pair = async (place) => { await page.evaluate((p) => window.__look(p), place); let q; for (let i = 0; i < 6; i++) { if (i) await page.waitForTimeout(500 * i); q = await page.evaluate(() => window.__pair()); if (q.still) break; } return q; };
  const said = (q) => `${q.differ ? q.differ + " PIXELS DIFFER" : "equal"}${q.still ? "" : ", but it never came to rest"} · room ${q.room}, ${q.openings} openings in view, ${q.left} left out · draws ${q.before.calls} → ${q.after.calls} · triangles ${q.before.triangles} → ${q.after.triangles}`;
  if (what === "jumps") { /* below */ } else if (process.env.PLACES) for (const [name, place] of Object.entries(JSON.parse(readFileSync(process.env.PLACES, "utf8")))) {
    const q = await pair(place), times = what === "times" ? await page.evaluate(() => window.__times(60)) : undefined;
    if (q.differ || !q.still) bad++;
    console.log(name.padEnd(18) + said(q) + (times ? ` · page ${times.map((n) => n.toFixed(2)).join(" → ")} ms` : ""));
  } else for (const { i, b, m } of rooms) {
    if (process.env.ROOMS && !process.env.ROOMS.split(",").includes(String(i))) continue;
    const world = (x, z) => [m[0] * x + m[8] * z + m[12], m[2] * x + m[10] * z + m[14]], t = b.thickness, spots = [];
    const [x0, x1, z0, z1] = [b.x + t, b.x + b.w - t, b.z + t, b.z + b.d - t].map((n) => n / 1000), put = (x, z, y = 1.6) => spots.push([x, z, y]);
    for (const u of [.12, .5, .88]) for (const v of [.12, .5, .88]) put(x0 + (x1 - x0) * u, z0 + (z1 - z0) * v);
    // Along each wall, a hand's length from it, and in the thickness of the wall where a door lets one stand.
    for (let k = 0; k < 4; k++) { const u = x0 + (x1 - x0) * (k + .5) / 4, v = z0 + (z1 - z0) * (k + .5) / 4; for (const n of [-.15, .2]) { put(u, z0 + n, 1.4); put(u, z1 - n, 1.4); put(x0 + n, v, 1.4); put(x1 - n, v, 1.4); } }
    let pictures = 0, off = 0, restless = 0, left = 0, saved = 0, inside = 0;
    for (const [n, [x, z, y]] of spots.entries()) for (let k = 0; k < 6; k++) {
      const [wx, wz] = world(x, z), place = [wx, y, wz, (n * 17 + k * 60) % 360, [0, 0, -25, 0, 30, -60][k], b.y / 1000], q = await pair(place);
      pictures++;
      if (q.room >= 0) { inside++; left += q.left; saved += q.before.triangles - q.after.triangles; }
      if (!q.still) restless++;
      else if (q.differ) { off++; bad++; if (off < 6) console.log(`  room ${i} at ${place.map((n) => n.toFixed(2))}: ${said(q)}`); }
    }
    console.log(`room ${i}: ${pictures} pictures, ${off} differ, ${restless} never came to rest · ${inside} from within a room, there ${(left / Math.max(1, inside)).toFixed(0)} things and ${Math.round(saved / Math.max(1, inside))} triangles left out on average`);
  }
  if (what === "jumps") {
    const spots = rooms.map(({ b, m }) => { const x = (b.x + b.w / 2) / 1000, z = (b.z + b.d / 2) / 1000; return [m[0] * x + m[8] * z + m[12], 1.6, m[2] * x + m[10] * z + m[14], 0, 0, b.y / 1000]; }), outside = [spots[0][0] + 14, 1.6, spots[0][2] + 24, 0];
    let changed = 0, plain = 0, n = 0;
    for (let k = 0; k < spots.length * 3; k++) { const to = [...spots[(k * 5) % spots.length]], from = k % 3 ? spots[(k * 5 + 3) % spots.length] : outside; to[3] = (k * 100) % 360;
      const jump = async (on) => { await page.evaluate((p) => window.__look(p), from); await page.waitForTimeout(150); return page.evaluate(([p, on]) => window.__jump(p, on), [to, on]); };
      const off = await jump(false), on = await jump(true); n++;
      if (off.differ) plain++;
      if (on.differ) { changed++; console.log(`  jump ${k} into room ${on.room}: ${on.differ} pixels differ, ${on.left} left out; the same jump without the saving: ${off.differ}`); }
      if (on.differ && !off.differ) bad++;
    }
    console.log(`${n} jumps: the first picture differs from the next in ${changed}, without the saving in ${plain}`);
  }
  if (what === "walk" && !process.env.PLACES) {
    const { b, m } = rooms.find((r) => String(r.i) === (process.env.ROOMS ?? "").split(",")[0]) ?? rooms[0], x = (b.x + b.w / 2) / 1000, z = (b.z + b.d / 2) / 1000;
    let off = 0;
    for (let k = 0; k <= 10; k++) { const q = await pair([m[0] * x + m[8] * z + m[12], 1.6, m[2] * x + m[10] * z + m[14], 18 * k, 0, b.y / 1000]); if (q.differ) off++; }
    console.log(`half a turn in ten pictures: ${off} differ`); bad += off;
  }
  const beside = await page.evaluate(() => window.__beside);
  if (beside.without) bad++;
  console.log(`beside the eyes' own: ${beside.pictures} pictures, ${beside.without} without the whole world · the longest choice took ${beside.ms.toFixed(1)} ms`);
  if (errors.length) { bad++; console.log("ERRORS " + errors.slice(0, 5).join("\n")); }
} finally { await browser.close(); }
console.log(bad ? "RED" : "GREEN");
process.exitCode = bad ? 1 : 0;
