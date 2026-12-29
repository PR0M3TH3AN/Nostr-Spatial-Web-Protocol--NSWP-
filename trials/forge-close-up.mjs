// The guard bunker's finished light by itself, and then each part of the walls' close-up detail on top of it: what each costs, on one build.
//
//   sh trials/forge-close-up.sh          builds, runs this, prints what to send back, and opens the room
//
// Each part is held against the same room without any, right before and right after it, and the list is gone through there and back. Each
// view is written down as soon as it is done. Started again on the same build it goes on with what is left; FRESH=1 does it all anew. A picture
// that fails stops nothing. These times compare one thing with another on this machine. Nothing here speaks for a headset.
//
// CHECK=1 is for trying the script itself without a graphics chip. Its times mean nothing and say so.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { picture } from "./forge-atmosphere-page.mjs";
import { forgeWorld, steps, tellPlaces, timeFrames, walkAndLook } from "./forge-place-page.mjs";
import { drawClose, middleFrame, standAt } from "./forge-close-up-page.mjs";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/close-up"), check = !!process.env.CHECK;
mkdirSync(out, { recursive: true });
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };
const build = git("rev-parse", "--short", "HEAD") + " " + Math.round(statSync(join(dist, "app.js")).mtimeMs), kept = join(out, "parts.json");
let done = existsSync(kept) && !process.env.FRESH ? JSON.parse(readFileSync(kept, "utf8")) : {};
if (done.build !== build) done = { build };

const none = { grain: false, depth: false, relief: false, damage: "off", mirror: "off", cheaper: false, distance: 100 };
const full = { grain: true, depth: true, relief: true, damage: "shapes", mirror: "off", cheaper: false, distance: 100 };
const walls = [["Fine grain", { grain: true }], ["Grain, holes and joints with depth", { grain: true, depth: true }], ["The same with relief shading", { grain: true, depth: true, relief: true }]];
const damage = [["Wall damage as real shapes", { damage: "shapes" }], ["Wall damage painted flat", { damage: "flat" }]];
const all = [["Everything", full], ["Everything, cheaper", { ...full, cheaper: true, distance: 75 }]];
// Where one stands, x and z, and where one looks: turn and tilt.
const desk = [4.4, 7.2, 275, -6], bunk = [4.4, 7.2, 355, -12];
const views = [["an arm's length from a bare wall", [3.4, 6.9, 90, 0], [...walls, ...all]], ["a step from the broken wall", [5.95, 5.95, 270, 2], [...walls, ...damage, ...all]], ["the room from the door", desk, all]];

const sort = (gaps) => gaps.map((g) => g[0]).sort((a, b) => a - b), at = (list, share) => list[Math.floor(share * (list.length - 1))], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const ms = (n) => n.toFixed(1) + " ms", capital = (s) => s[0].toUpperCase() + s.slice(1);
/** What there is so far, in the file to send back. */
function tell() {
  const line = (name, say) => { const d = done[name]; return !d ? [] : d.failed ? [`${name}: could not be done, ${d.failed}`] : [say(d)].flat(); };
  const walk = (what) => (d) => d.rounds.map((r, i) => `${what}, ${i ? "second" : "first"} time round: usual frame ${ms(r.median)}, one in ten over ${ms(r.ninth)}, worst ${r.worst.map((t) => t.toFixed(0)).join(", ")} ms`);
  const said = [
    `Guard bunker: finished light, then close-up detail on top. Build ${build.split(" ")[0]}`,
    ...(check ? ["CHECK ONLY: drawn without a graphics chip. These times mean nothing."] : []),
    ...line("machine", (d) => `${d.chip}, ${d.pixels}, lamps left for the shaders: ${d.lampsLeft}`),
    "THE LIGHT ALONE",
    ...line("light, standing still", (d) => `  Desk ${ms(d.desk)}, bunk ${ms(d.bunk)}`),
    ...line("light, walking", walk("  Walk")),
    ...line("light left out", (d) => `  The room without its light, desk: ${ms(d.desk)}`),
    ...line("before, with live lamps", (d) => `  Before, live lamps, desk: ${ms(d.desk)}`),
    "CLOSE-UP DETAIL ON TOP",
    ...views.flatMap(([name]) => line(name, (d) => [`  ${capital(name)}: ${ms(d.bare)} without any`, ...d.rows.map(([what, runs]) => `    ${what}: ${mean(runs) >= 0 ? "adds" : "saves"} ${ms(Math.abs(mean(runs)))}${Math.abs(runs[0] - runs.at(-1)) > 1.5 ? ` (its two runs differ by ${Math.abs(runs[0] - runs.at(-1)).toFixed(1)})` : ""}`)])),
    ...line("walking with everything", walk("  Walk with all of it")),
    ...line("evening effects with everything", (d) => `  With the evening's effects too, desk: ${ms(d.desk)}`),
    ...line("steadiness", (d) => `  Light on ${d.places} fixed places, seen ${d.looks} times from ${d.steps} steps with all of it: differs by ${d.spread[0]}% usually, ${d.spread[2]}% at most. Unsteady: ${d.unsteady}${d.unsteady ? ", " + JSON.stringify(d.worst) : d.places < 50 ? " (too few places to count as a pass)" : ", passed"}`),
    ...line("the light alone again", (d) => `  Desk, the light alone again at the end: ${ms(d.desk)}` + (done["light, standing still"]?.desk && Math.abs(d.desk / done["light, standing still"].desk - 1) > .15 ? ", so this machine's speed changed during the run" : "")),
    ...line("pictures", (d) => "Pictures: " + d.files.join(", ") + (d.missed.length ? ". Not taken: " + d.missed.join("; ") : "")),
    ...line("no errors on the page", () => []),
  ];
  writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n");
  return said;
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
/** The room in a page of its own, with its walls' fine surfaces in and nothing switched on. */
async function room({ old = false, places = false, scale = 2 } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1128, height: 752 }, deviceScaleFactor: scale });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  if (places) await ctx.addInitScript(`(${tellPlaces})()`);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // A browser without that extension only compiles one after the other: nothing is drawn wrongly.
  page.on("console", (m) => { if (!/KHR_parallel_shader_compile/.test(m.text()) && /THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard" + (old ? "&light=old" : "&extras=off"));
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard" && window.__forge.theForge().group.userData.close, null, { timeout: 90000 });
  await page.waitForFunction(() => { const c = window.__forge.theForge().blockout.coatings; return c.shade.rooms.ready && c.fine?.on !== false; }, null, { timeout: 60000 });
  if (!old && !(await page.evaluate(() => window.__forge.theForge().blockout.coatings.shade.rooms.place.ready))) throw Error("The room's light wasn't there");
  return { page, async close() { await ctx.close(); if (errors.length) throw Error([...new Set(errors)].slice(0, 3).join(" | ")); } };
}
/** One part: what it found, or why it couldn't. The others go on. */
async function part(name, work) {
  if (done[name] && !done[name].failed) { console.log(`  ${name}: done before`); return; }
  try { done[name] = await work(); } catch (e) { done[name] = { failed: String(e.message ?? e).split("\n")[0].slice(0, 300) }; }
  writeFileSync(kept, JSON.stringify(done));
  tell();
  console.log(`  ${name}: ${done[name].failed ? "could not be done, " + done[name].failed : "done"}`);
}
const n = check ? { n: 2, before: 2 } : {}, still = async (page, view) => { await page.evaluate(standAt, view); return page.evaluate(middleFrame, n); };
const walkRound = async (page) => { const rounds = [], path = steps(check ? 4 : .08); for (let i = 0; i < (check ? 1 : 2); i++) { const g = sort(await page.evaluate(timeFrames, { path })); rounds.push({ frames: g.length, median: at(g, .5), ninth: at(g, .9), worst: g.slice(-5).reverse() }); } return { rounds }; };

try {
  let shared;
  const page = async () => (shared ??= await room()).page;
  /** The open room with just these parts drawn, and none afterwards, whatever happens. */
  const withParts = async (parts, work) => { const p = await page(); try { await p.evaluate(drawClose, parts); return await work(p); } finally { await p.evaluate(drawClose, { close: null }); } };
  await part("machine", async () => {
    const m = await (await page()).evaluate(() => {
      const f = window.__forge.theForge(), gl = f.renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      return { chip: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "graphics chip not known", pixels: gl.drawingBufferWidth + " x " + gl.drawingBufferHeight, lampsLeft: f.blockout.roomLamps.length };
    });
    // Software drawing says nothing about any of this.
    if (!check && /swiftshader|llvmpipe|software/i.test(m.chip)) throw Error("Chrome draws in software here, so nothing can be timed");
    return m;
  });
  if (done.machine.failed) throw Error(done.machine.failed);
  await part("light, standing still", async () => ({ desk: await still(await page(), desk), bunk: await still(await page(), bunk) }));
  await part("light, walking", async () => walkRound(await page()));
  await part("light left out", async () => {
    const p = await page(), on = (is) => p.evaluate((is) => { window.__forge.theForge().blockout.coatings.shade.rooms.place.uniforms.fgPlaceOn.value = is; }, is);
    await on(false); try { return { desk: await still(p, desk) }; } finally { await on(true); }
  });
  for (const [name, stand, list] of views) await part(name, async () => withParts({ close: full }, async (p) => {
    await p.evaluate(standAt, stand);
    const take = async (set) => { await p.evaluate(drawClose, { close: { ...none, ...set } }); return p.evaluate(middleFrame, n); };
    // Every program once, before the clock.
    for (const [, set] of [...list, ["", none]]) await take(set);
    const runs = list.map(() => []), bare = [await take(none)];
    for (const order of check ? [list] : [list, [...list].reverse()]) for (const row of order) {
      const t = await take(row[1]), after = await take(none);
      runs[list.indexOf(row)].push(t - (bare.at(-1) + after) / 2);
      bare.push(after);
    }
    return { bare: mean(bare), rows: list.map(([what], i) => [what, runs[i]]) };
  }));
  await part("walking with everything", () => withParts({ close: full }, walkRound));
  await part("evening effects with everything", () => withParts({ close: full, evening: true }, async (p) => ({ desk: await still(p, desk) })));
  await part("the light alone again", async () => ({ desk: await still(await page(), desk) }));
  await part("pictures", async () => {
    const files = [], missed = [];
    for (const [name, view, parts] of [["wall", views[1][1], { close: full }], ["wall-without", views[1][1], { close: null }], ["bare-wall", views[0][1], { close: full }], ["room", desk, { close: full }], ["room-evening", desk, { close: full, evening: true }]]) {
      try { await withParts(parts, async (p) => { await p.evaluate(standAt, view); await picture(p, join(out, name + ".png")); }); files.push(name + ".png"); } catch (e) { missed.push(name + ", " + String(e.message ?? e).split("\n")[0].slice(0, 120)); }
    }
    return { files, missed };
  });
  if (shared) { const s = shared; shared = undefined; await part("no errors on the page", async () => { await s.close(); return {}; }); }
  await part("steadiness", async () => {
    const r = await room({ places: true, scale: 1 });
    try { await r.page.evaluate(drawClose, { close: full }); await r.page.evaluate(forgeWorld); const { pictures: _, ...got } = await r.page.evaluate(walkAndLook, { path: steps(check ? 2 : .25) }); return got; } finally { await r.close(); }
  });
  await part("before, with live lamps", async () => { const r = await room({ old: true }); try { return { desk: await still(r.page, desk) }; } finally { await r.close(); } });
} catch (e) { console.log(String(e.message ?? e)); process.exitCode = 1; } finally { await browser.close(); }
console.log("\n" + tell().join("\n"));
if (done.steadiness?.failed || done.steadiness?.unsteady) process.exitCode = 1;
