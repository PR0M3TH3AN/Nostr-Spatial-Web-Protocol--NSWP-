// The guard bunker with its light finished ahead of time: whether it stands still while somebody walks, and how long a frame takes.
//
//   sh trials/forge-place-light.sh       builds, runs this, prints what to send back, and opens the room
//
// Each part is written down as soon as it is done. Started again on the same build it goes on with the part after that; FRESH=1
// does them all anew. One pixel is read after every frame, so that the graphics chip has finished it. That costs time of its
// own, so these times compare one build with another on this machine. Nothing here speaks for a headset.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { picture } from "./forge-atmosphere-page.mjs";
import { forgeWorld, steps, tellPlaces, timeFrames, walkAndLook } from "./forge-place-page.mjs";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/place-light");
mkdirSync(out, { recursive: true });
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };
const build = git("rev-parse", "--short", "HEAD") + " " + Math.round(statSync(join(dist, "app.js")).mtimeMs), kept = join(out, "parts.json");
let done = existsSync(kept) && !process.env.FRESH ? JSON.parse(readFileSync(kept, "utf8")) : {};
if (done.build !== build) done = { build };
const sort = (gaps) => gaps.map((g) => g[0]).sort((a, b) => a - b), at = (list, share) => list[Math.floor(share * (list.length - 1))];
const desk = [4.4, 7.2, 275, -6], bunk = [4.4, 7.2, 355, -12];

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
/** The room in a page of its own, with its walls' fine surfaces in. */
async function room({ old = false, tell = false, scale = 2 } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1128, height: 752 }, deviceScaleFactor: scale });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  if (tell) await ctx.addInitScript(`(${tellPlaces})()`);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (!/KHR_parallel_shader_compile/.test(m.text()) && /THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard" + (old ? "&light=old" : "&extras=off"));
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 90000 });
  const ready = await page.evaluate(() => new Promise((ok) => {
    const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, from = performance.now();
    // In the background a page may draw too little for the fine surfaces to come in by themselves.
    const look = () => { if ((rooms.ready && f.blockout.coatings.fine?.on !== false) || performance.now() - from > 30000) ok({ ready: rooms.ready, fine: f.blockout.coatings.fine?.on, placed: !!rooms.place?.ready, lamps: f.blockout.roomLamps.length }); else requestAnimationFrame(look); };
    look();
  }));
  if (!ready.ready || (!old && !ready.placed)) throw Error("The room's light wasn't there: " + JSON.stringify(ready));
  return { page, ready, async close() { await ctx.close(); if (errors.length) throw Error(errors.slice(0, 3).join("\n")); } };
}
/** One part: what it found, or why it couldn't. The others go on. */
async function part(name, work) {
  if (done[name] && !done[name].failed) { console.log(`  ${name}: done before`); return done[name]; }
  try { done[name] = await work(); } catch (e) { done[name] = { failed: String(e.message ?? e).split("\n")[0].slice(0, 300) }; }
  writeFileSync(kept, JSON.stringify(done));
  console.log(`  ${name}: ${done[name].failed ? "could not be done, " + done[name].failed : "done"}`);
  return done[name];
}
const still = async (page, view) => { const g = sort(await page.evaluate(timeFrames, { view, count: 60 })); return { median: at(g, .5), ninth: at(g, .9), worst: g.at(-1), frames: g.length }; };
const set = (page, how) => page.evaluate(async (how) => {
  const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, e = f.group.userData.evening;
  rooms.place.uniforms.fgPlaceOn.value = how !== "bare";
  e.on = how === "evening";
  const from = performance.now();
  do await new Promise((next) => requestAnimationFrame(next)); while (how === "evening" && !(e.effects?.baked && e.effects.settled) && performance.now() - from < 20000);
}, how);

try {
  let shared;
  const page = async () => (shared ??= await room()).page;
  await part("machine", async () => (await page()).evaluate(() => {
    const gl = window.__forge.theForge().renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"), chip = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    // Software drawing says nothing about any of this.
    if (/swiftshader|llvmpipe|software/i.test(chip ?? "")) throw Error("Chrome draws in software here, so nothing can be timed");
    return { chip, pixels: gl.drawingBufferWidth + " x " + gl.drawingBufferHeight, lampsLeft: window.__forge.theForge().blockout.roomLamps.length };
  }));
  await part("still, first", async () => ({ desk: await still(await page(), desk), bunk: await still(await page(), bunk) }));
  await part("walk", async () => {
    const path = steps(.08), p = await page(), rounds = [];
    for (let i = 0; i < 2; i++) { const got = await p.evaluate(timeFrames, { path }), g = sort(got); rounds.push({ frames: g.length, median: at(g, .5), ninth: at(g, .9), worst: got.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([ms, i]) => [ms, ...path[i].slice(0, 2)]) }); }
    return { rounds };
  });
  await part("without the light's picture", async () => { const p = await page(); await set(p, "bare"); try { return { desk: await still(p, desk) }; } finally { await set(p, "built"); } });
  await part("evening, all effects", async () => { const p = await page(); await set(p, "evening"); try { const d = await still(p, desk); await picture(p, join(out, "evening.png")).catch(() => {}); return { desk: d }; } finally { await set(p, "built"); } });
  await part("pictures", async () => {
    const p = await page(), files = [];
    for (const [name, x, z, turn, tilt] of [["bunk", ...bunk], ["desk", 4.5, 6.9, 285, -18], ["entrance", 1.9, 4.6, 130, -8], ["corridor", 0, 3.6, 0, -6]]) {
      await p.evaluate(async ([x, z, turn, tilt]) => { const k = window.__nswpTest; k.teleport(x, z); k.face(turn, tilt); for (let i = 0; i < 30; i++) await new Promise((next) => requestAnimationFrame(next)); }, [x, z, turn, tilt]);
      await picture(p, join(out, name + ".png")); files.push(name + ".png");
    }
    return { files };
  });
  await part("still, last", async () => ({ desk: await still(await page(), desk) }));
  if (shared) { const s = shared; shared = undefined; await part("no errors on the page", async () => { await s.close(); return {}; }); }
  await part("steadiness", async () => {
    const r = await room({ tell: true, scale: 1 });
    try { await r.page.evaluate(forgeWorld); return await r.page.evaluate(walkAndLook, { path: steps(.25) }); } finally { await r.close(); }
  });
  await part("before, with today's live lamps", async () => { const r = await room({ old: true }); try { return { desk: await still(r.page, desk) }; } finally { await r.close(); } });
} finally { await browser.close(); }

const ms = (n) => n.toFixed(1) + " ms", line = (name, tell) => { const d = done[name]; return !d ? `${name}: not done` : d.failed ? `${name}: could not be done, ${d.failed}` : tell(d); };
const first = done["still, first"], last = done["still, last"];
const said = [
  `Guard bunker, light finished ahead of time, build ${build.split(" ")[0]}`,
  line("machine", (d) => `${d.chip}, ${d.pixels}, lamps left for the shaders: ${d.lampsLeft}`),
  line("still, first", (d) => `Standing still: desk ${ms(d.desk.median)}, bunk ${ms(d.bunk.median)}` + (last?.desk ? `. Desk again at the end ${ms(last.desk.median)}` + (Math.abs(last.desk.median - first.desk.median) / first.desk.median > .15 ? ", so this machine's speed changed during the run" : "") : "")),
  line("walk", (d) => d.rounds.map((r, i) => `Walk, ${i ? "second" : "first"} time round: usual frame ${ms(r.median)}, one in ten over ${ms(r.ninth)}, worst ${r.worst.map(([t]) => t.toFixed(0)).join(", ")} ms (the worst at ${r.worst[0].slice(1).map((v) => v.toFixed(1)).join(", ")}), ${r.frames} frames`).join("\n")),
  line("without the light's picture", (d) => `The room without its light, desk: ${ms(d.desk.median)}`),
  line("evening, all effects", (d) => `Evening with all effects, desk: ${ms(d.desk.median)}`),
  line("before, with today's live lamps", (d) => `Before, live lamps, desk: ${ms(d.desk.median)}`),
  line("steadiness", (d) => `Light on ${d.places} fixed places, seen ${d.looks} times from ${d.steps} steps: differs by ${d.spread[0]}% usually, ${d.spread[2]}% at most. Unsteady: ${d.unsteady}${d.unsteady ? " FAILED, " + JSON.stringify(d.worst) : d.places < 50 ? " (too few places to count as a pass)" : ", passed"}`),
  line("pictures", (d) => "Pictures: " + d.files.join(", ")),
  ...(done["no errors on the page"]?.failed ? ["Errors on the page: " + done["no errors on the page"].failed] : []),
];
writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n");
console.log("\n" + said.join("\n"));
if (done.steadiness?.failed || done.steadiness?.unsteady) process.exitCode = 1;
