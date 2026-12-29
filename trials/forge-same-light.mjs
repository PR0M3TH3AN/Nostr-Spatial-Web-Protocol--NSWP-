// Every world has the same light. This opens all our levels, a new world and two saved ones from long ago, on a computer and as a
// headset's own browser, and fails where a part of the engine's light isn't on. No server, no login, nothing saved. After a build with
// --tree-gen --quest-tour, with tsx, through the machine's lock. Run it before every release:
//   node --import tsx trials/forge-same-light.mjs <dist> [desk|headset|both] [level …]      PART=1/3 takes a third of them
//
// What has to be on: the bounced light (its field is there, in the picture, and in the program of every wall, all ground, every model and
// every person or animal that is drawn); in a world with walls the light in rooms, with its lamps' shadows, on walls, models and people
// alike; and the sun's shadows, unless the world's own maker chose the bare light, or the soft light without them, or no sun is there
// to throw any: at night, or under a sky so overcast that none would show. Those are told by name.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { castsShadows, resolveSky } from "../sites/forge/src/solar.ts";

const [site = join(ROOT, "sites/forge/dist"), where = "both", ...only] = process.argv.slice(2);
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const elsewhere = new Set([...JSON.parse(readFileSync(join(ROOT, "sites/forge/dev-doors.json"), "utf8")).doors.map(d => d.id), "empty-room"]);
/** Worlds as they were saved before there was a word on light: a flat sky, and a day whose `shadows` says no as all of them did. */
const room = { type: "room", x: -3000, y: 0, z: -6000, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", door: "+Z", roof: true };
const old = (more) => ({ seed: 5, terrain: { baseMm: 0, heightMm: 0 }, edits: [], studio: { blocks: [room], lights: [{ x: 0, y: 2300, z: -3500, color: 0xffd9a0, power: 40, range: 9000 }], surface: "natural", sky: 0xaed2ea, sun: 195, fill: 115, azimuth: 45, elevation: 50, ...more } });
const saved = { "saved, flat sky": old({}), "saved, day without a word": old({ atmosphere: { minutes: 720, clouds: 20, scale: 65, speed: 0, haze: 8, shadows: false } }) };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] });
let failed = 0;
async function context(headset, recipe) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1000, height: 700 }, ...(headset && { userAgent: QUEST }) });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  await serveForge(ctx, resolve(site));
  if (recipe) await ctx.route("**/long-ago.json", route => route.fulfill({ contentType: "application/json", body: JSON.stringify(recipe) }));
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  return ctx;
}
const ready = page => page.waitForFunction(() => (window.__nswpTest?.state["forge-ready"] || window.__nswpTest?.state["forge-error"]) && window.__forge?.theForge?.()?.ready, undefined, { timeout: 90000 });
async function tour() {
  const ctx = await context(false);
  try {
    const page = await ctx.newPage();
    await page.goto(origin + "/?tour=worlds"); await ready(page);
    const ids = (await page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap(s => s.items).flatMap(i => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []))).filter(id => !elsewhere.has(id));
    if (ids.length < 20) throw Error("The tour's list has only " + ids.length + " stops.");
    return ids;
  } finally { await ctx.close(); }
}
/** Why the sun throws no shadows here, if there is a reason. */
function reason(s) {
  if (!castsShadows(s)) return s.light === "soft" ? "its maker chose the soft light without shadows" : "its maker chose the bare light";
  if (!s.atmosphere) return s.sun > 0 && s.elevation > 0 ? "" : "no sun";
  const sky = resolveSky(s, s.climate);
  return sky.sunPower <= 0 ? "no sun at this hour" : sky.deep && sky.shade <= .2 ? "overcast" : "";
}
async function visit(name, path, headset, recipe) {
  const ctx = await context(headset, recipe), faults = [];
  try {
    const page = await ctx.newPage();
    page.on("pageerror", e => faults.push(e.message));
    page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) faults.push(m.text().slice(0, 300)); });
    await page.goto(origin + path); await ready(page);
    const said = await page.evaluate(() => window.__nswpTest.state["forge-error"]);
    if (said) throw Error("it did not open: " + said);
    // As somebody sees it who walks about in it, not from above.
    await page.evaluate(() => { const f = window.__forge.theForge(); if (!f.playing) window.__nswpTest.controls.run("fg-explore"); });
    await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.probes.resting?.(), undefined, { timeout: 60000 }).catch(() => faults.push("the bounced light never came to rest"));
    await page.waitForFunction(() => { const s = window.__forge.theForge().blockout.coatings.shade; return !s.contacts.sources.length || s.rooms.place.ready || s.rooms.uniforms.fgRoomFade.value === 1; }, undefined, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(700);
    const now = await page.evaluate(() => {
      const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), b = f.blockout, p = b.coatings.shade.probes, sun = b.roomSun, rooms = b.coatings.shade.rooms, walls = b.coatings.shade.contacts.sources.length > 0, without = new Set(), seen = new Set();
      let programs = 0;
      const loose = { model: new Set(), character: new Set(), roomless: new Set() }, count = { model: 0, character: 0 };
      f.kit.scene.traverseVisible((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) {
        const program = m && r.properties.get(m).currentProgram; if (!program || seen.has(program.id)) continue; seen.add(program.id);
        const n = gl.getProgramParameter(program.program, gl.ACTIVE_UNIFORMS), has = new Set(); for (let i = 0; i < n; i++) has.add(gl.getActiveUniform(program.program, i).name.split(/[[.]/)[0]);
        // Whatever stands or walks here and takes light as solid things do: models, furniture, people and animals, what they hold. Plants,
        // rock and water are lit in a way of their own, and what lets light through isn't solid.
        const vertex = gl.getShaderSource(gl.getAttachedShaders(program.program).find(s => gl.getShaderParameter(s, gl.SHADER_TYPE) === gl.VERTEX_SHADER));
        const solid = (m.isMeshStandardMaterial || m.isMeshLambertMaterial) && !m.transparent, wall = b.coatings.shade.programs.has(m) && !m.customProgramCacheKey().includes("-forge-loose");
        const kind = !solid || wall ? "" : o.isSkinnedMesh ? "character" : m.customProgramCacheKey().includes("-forge-loose") ? "model" : "";
        if (kind && !/forgeFlex/.test(vertex)) {
          count[kind]++;
          if (!has.has("fgProbeEye")) loose[kind].add(o.name || m.name || m.type);
          if (walls && !has.has("fgRoomDepth") && !has.has("fgPlaceWalls")) loose.roomless.add(kind + " " + (o.name || m.name || m.type));
          continue;
        }
        // A wall or ground reads the shade of rooms and corners.
        const fragment = gl.getShaderSource(gl.getAttachedShaders(program.program).find(s => gl.getShaderParameter(s, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER));
        if (!/uniform highp sampler3D fgAir/.test(fragment) || /fgRoomInverse/.test(gl.getShaderSource(gl.getAttachedShaders(program.program)[0]))) continue;
        programs++; if (!has.has("fgProbeEye")) without.add(o.name || m.name || m.type);
      } });
      const { light, atmosphere, climate, sun: power, fill, azimuth, elevation, sky } = b.state;
      return { walls, room: rooms.place.ready || rooms.uniforms.fgRoomOn.value, count, loose: Object.fromEntries(Object.entries(loose).map(([n, s]) => [n, [...s]])), drawn: p.drawn, failed: p.failures, field: !!p.goal, programs, without: [...without], casts: sun.castShadow, map: !!sun.shadow.map, enabled: r.shadowMap.enabled, playing: f.playing, studio: { light, atmosphere, climate, sun: power, fill, azimuth, elevation, sky } };
    });
    if (now.drawn !== 1 || !now.field) faults.push("no bounced light in the picture" + (now.failed ? ", its worker failed" : ""));
    if (now.without.length) faults.push("walls or ground without it: " + now.without.join(", "));
    for (const kind of ["model", "character"]) if (now.loose[kind].length) faults.push(kind + "s without it: " + now.loose[kind].join(", "));
    if (now.walls && !now.room) faults.push("no light in its rooms");
    if (now.loose.roomless.length) faults.push("without the rooms' light: " + now.loose.roomless.join(", "));
    const why = reason(now.studio);
    if (!why && !(now.casts && now.map && now.enabled)) faults.push("the sun throws no shadows");
    console.log(`${faults.length ? "FAIL" : "ok  "} ${headset ? "headset" : "desk   "} ${name}: ${faults.length ? faults.join("; ") : `bounced light in ${now.programs} programs of walls and ground, ${now.count.model} of models, ${now.count.character} of people, ${now.walls ? "rooms lit, " : ""}${why ? "no shadows: " + why : "sun shadows"}`}${now.playing ? "" : " (from above)"}`);
  } catch (e) { faults.push(e.message); console.log(`FAIL ${headset ? "headset" : "desk   "} ${name}: ${String(e.message).split("\n")[0]}`); } finally { await ctx.close(); }
  if (faults.length) failed++;
}
try {
  const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number), own = { "a new world": ["/"], ...Object.fromEntries(Object.entries(saved).map(([n, r]) => [n, ["/?recipe=/long-ago.json", r]])) };
  const all = [...(only.length && only.every(n => !own[n]) ? [] : Object.keys(own)), ...(only.length ? only.filter(n => !own[n]) : await tour())].filter(n => !only.length || only.includes(n));
  for (const name of all.filter((_, i) => i % parts === part - 1)) for (const headset of where === "both" ? [false, true] : [where === "headset"])
    await visit(name, own[name]?.[0] ?? "/?tour=" + name, headset, own[name]?.[1]);
} finally { await browser.close(); }
console.log(failed ? failed + " places without all of the light" : "The light is on everywhere");
process.exitCode = failed ? 1 : 0;
