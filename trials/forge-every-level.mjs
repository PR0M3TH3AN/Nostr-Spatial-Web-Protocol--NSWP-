// Every level against every look of the engine (Decision 525). Opens each level of ours and a world made new, asks the running engine
// what it draws there, and prints a table. Never the address, and no list kept by hand: the levels come from the build itself, so a
// new one is in it by itself. No server, no login, nothing saved, nothing leaves this machine.
// Tech is the same everywhere, style is each level's own (the owner, 29 December 2026): how light, detail, plants, water, sky, models and
// people are drawn is judged; the hour, the clouds, the weather, the materials and which trees grow there are written down and never red.
// The only reasons for a "no": the level has none of it, a hard limit of the shaders, or its maker's own choice. Never speed or an address.
// After a build with --tree-gen --quest-tour, through the machine's lock:
//   sh scripts/heavy.sh node --import tsx trials/forge-every-level.mjs <dist> <out> [desk|headset] [level …]
// PLACES=<an earlier run's folder> stands where that one stood, for the same pictures again.
// It took over from forge-every-world.mjs, which asked fewer levels and looks. PART=2/6 does the second of six parts. PAGES=3 is how many pages it opens at once.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { fulfill, GRAPHICS, ROOT, SEALED, siteRules } from "./lib.mjs";
import { headset as wear, origin, serveForge } from "./forge-seat-page.mjs";
import { newLandscape } from "../sites/forge/src/new-landscape.ts";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { castsShadows, resolveSky } from "../sites/forge/src/solar.ts";

const [site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/every-level"), device = "desk", ...only] = process.argv.slice(2);
const dist = resolve(site), worn = device === "headset", QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
mkdirSync(out, { recursive: true });
/** A world somebody saved long before any of this. */
const old = { seed: 5, terrain: { baseMm: 0, heightMm: 0 }, edits: [], studio: { blocks: [{ type: "room", x: -3000, y: 0, z: -6000, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", door: "+Z", roof: true }],
  lights: [{ x: 0, y: 2300, z: -3500, color: 0xffd9a0, power: 40, range: 9000 }], surface: "natural", sky: 0xaed2ea, sun: 195, fill: 115, azimuth: 45, elevation: 50 } };
/** Worlds as somebody makes them today: the empty start, and land from the New World panel. */
const NEW = { "new-empty": "/", "new-hills": "/?recipe=/made-new.json", "saved-long-ago": "/?recipe=/long-ago.json" };
const made = recipeText(newLandscape(73, 320, "alpine", 100, 75, { erosion: 0, rivers: true, vegetation: true, sea: null }));

/** In the page. */
const inside = () => {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), b = f.blockout, kit = window.__nswpTest, { shade, fine } = b.coatings, rooms = shade.rooms, probes = shade.probes;
  const OLD = new Set(["oak", "pine", "fern", "swordfern", "grass", "longgrass"]);
  /** Which numbers and pictures each kind of thing in view really reads, asked of the graphics chip. */
  const kinds = () => {
    // Placed models, and what a hall shows: does it throw a shadow in the sun? A placed model has one simple shape for that, which no eye sees
    // (studio-instances.ts), and is left out of it when it is too small or too far away: then it says nothing here.
    const things = { solid: 0, cast: 0 }, casts = (o) => {
      const hash = /^forge-object-(.+)$/.exec(o.name || o.parent?.name || "")?.[1], shape = hash && f.fx.models?.groups?.get(hash)?.shade;
      if (!hash && !exhibit(o) || shape && !shape.count) return;
      things.solid++; if (o.castShadow || shape) things.cast++;
    };
    const exhibit = (o) => { while (o && !o.userData.hall) o = o.parent; return !!o; };
    const all = {}, seen = new Set();
    f.kit.scene.traverseVisible((o) => {
      if (!o.isMesh || o.count === 0) return;
      if ([o.material].flat().some((m) => m && !m.transparent)) casts(o);
      for (const m of [o.material].flat()) {
        const p = m && r.properties.get(m).currentProgram;
        if (!p) continue;
        const text = gl.getAttachedShaders(p.program).map((s) => gl.getShaderSource(s)).join("\n"), n = o.name || o.parent?.name || "";
        const kind = o.isSkinnedMesh ? "people" : /^forge-object-/.test(n) ? "models" : /water|pond|sea|river|falls/i.test(n) ? "water" : /leaf|leaves|wood|tree|plant|grass|meadow|fern|flower|canopy|sprig|card/i.test(n) ? "plants" : /landWeights|forgeGrass|exposureMask/.test(text) ? "ground" : /styleId/.test(text) ? "walls" : "other";
        const key = kind + p.id; if (seen.has(key)) continue; seen.add(key);
        const u = new Set(); for (let i = 0, c = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS); i < c; i++) u.add(gl.getActiveUniform(p.program, i).name.split(/[[.]/)[0]);
        const k = (all[kind] ??= { programs: 0, fine: 0, sunShadow: 0, bounce: 0, lampShadow: 0, names: [] });
        k.programs++; if (n && k.names.length < 8 && !k.names.includes(n)) k.names.push(n);
        if (u.has("fineSheet")) k.fine++;
        if (u.has("directionalShadowMap")) k.sunShadow++;
        if (u.has("fgRoomFlux") || u.has("fgProbes") || u.has("fgPlaceWalls") || u.has("fgProbeEye")) k.bounce++;
        if (u.has("fgRoomDepth") || u.has("fgPlaceWalls")) k.lampShadow++;
      }
    });
    all.things = things;
    return all;
  };
  // Each reading by itself: what a build hasn't, or has by another name, is told in its place and the rest is still read.
  let faults = [];
  const get = (what, way) => { try { return way(); } catch (e) { faults.push(what + ": " + e.message); } };
  window.__level = {
    busy() {
      const p = b.planting;
      return Object.entries({ ground: !f.ready, landing: f.switching, refining: f.refining, crossing: f.kit.crossingActive?.(), settling: b.settling, cards: p.cards?.taking, trees: p.generated.taking || p.generated.arrived.size, room: rooms.running && !rooms.ready && !b.placeLit, sheets: fine?.preparing, bounce: probes.resting && !probes.resting(), programs: !shade.programs.settled })
        .filter(([, on]) => !!on).map(([n]) => n);
    },
    /** What is on, here and now. */
    ask() {
      faults = [];
      const s = b.state, air = b.atmosphere, effects = s.effects ?? [], plants = { old: {}, chosen: 0, other: 0 }, plane = get("mirror", () => f.surroundings?.plane?.status), ripples = get("ripples", () => b.water.ripples?.status);
      for (const p of b.planting.instances) {
        // A plant of an old kind counts as new where the library's design is what is drawn for it.
        if (/^(tree|plant)[A-Z]$/.test(p.kind) || b.planting.generated.ready.has(p.key)) plants.chosen++; else if (OLD.has(p.kind)) plants.old[p.kind] = (plants.old[p.kind] ?? 0) + 1; else plants.other++;
      }
      return {
        xr: f.inXR, at: kit.where?.(),
        faults,
        // Before 29 December 2026 the bounced light had no fgProbeEye, and its switch was put back after every picture.
        light: get("light", () => ({ finished: !!b.placeLit && rooms.place.ready, asked: !!rooms.running, room: !!rooms.uniforms.fgRoomOn.value, bounce: !!rooms.uniforms.fgRoomIndirect.value, failed: rooms.failed, refused: rooms.refused, probes: probes.uniforms?.fgProbeEye?.value.w ?? +!!probes.ready, reflections: rooms.reflections })) ?? {},
        lamps: b.lampTotal + effects.filter((x) => x.kind === "Lamp" || x.kind === "Fire").length, rooms: (s.blocks ?? []).filter((x) => x.type === "room").length, blocks: (s.blocks ?? []).length,
        sun: { light: s.light ?? "deep", ...get("sun", () => ({ drawn: air.shadowsDrawn(), map: !!b.roomSun?.shadow?.map, wanted: air.requested, power: air.sun.intensity })) },
        fine: { there: !!fine, ...get("fine", () => ({ ...(fine ? fine.told : {}), drawnNow: !!fine?.on, close: !!fine?.close?.on, things: !!fine?.things, thingPrograms: !!shade.programs.shown.paint, lean: !!fine?.thingsLean })) },
        plants: { ...plants, lowPoly: b.planting.lowPoly },
        water: { has: !!(b.plan?.wet || s.sea !== undefined || s.ocean), sea: s.sea !== undefined, shows: f.reflections?.shows ?? null, plane: plane && { share: plane.share, frames: plane.frames, calls: plane.calls }, ripples: ripples && { active: ripples.active, failed: ripples.failed }, bed: !!b.water.bedLight },
        sky: { air: !!s.atmosphere, space: !!s.atmosphere?.space, minutes: s.atmosphere?.minutes, ...get("sky", () => ({ cover: air.reflection.coverage.value, shade: !!air.cloudShadows, soft: air.skyEffectOn("billows"), towers: air.skyEffectOn("towers") })) },
        weather: s.climate ? { kind: s.climate.kind, amount: s.climate.amount, fog: s.climate.fog } : null,
        people: { cast: s.cast?.length ?? 0, ranger: !!s.ranger }, playing: f.playing,
        studio: { light: s.light, atmosphere: s.atmosphere, climate: s.climate, sun: s.sun, fill: s.fill, azimuth: s.azimuth, elevation: s.elevation, sky: s.sky }, models: (s.models ?? []).length, kinds: kinds(),
      };
    },
    /** A dry spot at the edge of the nearest water, and which way it lies. */
    shore() {
      const half = b.halfExtent / 1000, recipe = f.recipe(), [ax, az] = kit.where(), wet = (x, z) => { const l = b.water.surfaceLevel(x * 1000, z * 1000), g = f.groundBelow(recipe, x, z, 500); return Number.isFinite(l) && g !== undefined && g !== null && g < l / 1000 - .15; };
      const step = Math.max(1, half / 90), found = [];
      for (let x = -half + 2; x < half - 2; x += step) for (let z = -half + 2; z < half - 2; z += step) if (wet(x, z)) found.push([x, z, Math.hypot(x - ax, z - az)]);
      found.sort((p, q) => p[2] - q[2]);
      for (const [x, z] of found.slice(0, 200)) for (let d = 1; d < 9; d++) for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, u = x + d * Math.cos(a), v = z + d * Math.sin(a);
        if (Math.max(Math.abs(u), Math.abs(v)) > half - 2 || wet(u, v)) continue;
        const g = f.groundBelow(recipe, u, v, 500), l = b.water.surfaceLevel(x * 1000, z * 1000) / 1000;
        if (g < l - .2 || g > l + 3) continue;
        return { at: [u, v], turn: Math.atan2(u - x, v - z) * 180 / Math.PI, wet: found.length, touch: [x, z] };
      }
      return { wet: found.length };
    },
    /** Whether the eye is inside a room, between its walls, its floor and its ceiling. */
    within(e = f.localEye) {
      return (b.state.blocks ?? []).some((q) => {
        let x = e.x * 1000, z = e.z * 1000; const y = e.y * 1000, t = q.frame;
        if (q.type !== "room") return false;
        if (t) { const a = t.angle * Math.PI / 18000, u = x - t.x, v = z - t.z; x = t.x + Math.cos(a) * u + Math.sin(a) * v; z = t.z - Math.sin(a) * u + Math.cos(a) * v; }
        return x > q.x && x < q.x + q.w && z > q.z && z < q.z + q.d && y > q.y && y < q.y + q.h;
      });
    },
    /** Water sleeps until something touches it: a hand's touch, where one looks. */
    async touch([x, z]) { for (let i = 0; i < 20; i++) { b.water.ripples?.stir?.(x, z, .3, .06); await new Promise((go) => setTimeout(go, 50)); if (b.water.ripples?.status?.active) return true; } return false; },
    /** The middle of a room, the nearest first, with a lamp in or beside it if there is one. */
    room() {
      const [ax, az] = kit.where(), lamps = b.renderLamps, list = (b.state.blocks ?? []).filter((x) => x.type === "room" && Math.min(x.w, x.d) > 1800).map((q) => {
        let x = q.x + q.w / 2, z = q.z + q.d / 2; const t = q.frame;
        if (t) { const a = t.angle * Math.PI / 18000, u = x - t.x, v = z - t.z; x = t.x + Math.cos(a) * u - Math.sin(a) * v; z = t.z + Math.sin(a) * u + Math.cos(a) * v; }
        return { wide: Math.hypot(q.w, q.d) / 2000, high: q.h / 1000, x: x / 1000, z: z / 1000, floor: q.y / 1000 + .05, far: Math.hypot(x / 1000 - ax, z / 1000 - az) + Math.abs(q.y) / 100 - (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 6000) ? 1000 : 0) };
      });
      const best = list.sort((p, q) => p.far - q.far)[0];
      return best && { at: [best.x, best.z, best.floor], ...best };
    },
    /** In front of that room, out in the open and facing it, as near to the arrival as can be. Nothing for a room under the ground. */
    outside({ x, z, wide, floor, high }) {
      const recipe = f.recipe(), half = b.halfExtent / 1000 - 2, [ax, az] = kit.where(), ground = (u, v) => f.groundBelow(recipe, u, v, 500), found = [];
      if ((ground(x, z) ?? floor) > floor + high / 2) return;
      for (const away of [6, 9, 4]) { for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, u = x + (wide + away) * Math.sin(a), v = z + (wide + away) * Math.cos(a), g = ground(u, v);
        if (Math.max(Math.abs(u), Math.abs(v)) > half || g === undefined || Math.abs(g - floor) > 2 || b.water.surfaceLevel(u * 1000, v * 1000) / 1000 > g || this.within({ x: u, y: g + 1.6, z: v })) continue;
        found.push({ at: [u, v], turn: a * 180 / Math.PI, far: Math.hypot(u - ax, v - az) });
      } if (found.length) break; }
      return found.sort((p, q) => p.far - q.far)[0];
    },
    /** Where the picture was taken from, so that the same can be taken again: PLACES. */
    place() { const [x, z] = kit.where(), e = f.localEye; return { at: [x, z, f.groundOffset], yaw: kit.heading(), pitch: Math.round(f.camera.rotation.x * 1800 / Math.PI) / 10, eye: [e.x, e.y, e.z].map((n) => Math.round(n * 1000) / 1000) }; },
  };
};

const doors = JSON.parse(readFileSync(join(dist, "forge-doors.json"), "utf8")).map((d) => (d.row ?? d).slug).filter(Boolean);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function context() {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1000, height: 700 }, ...(worn && { userAgent: QUEST }) });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  for (const [file, body] of [["made-new", made], ["long-ago", JSON.stringify(old)]]) await ctx.route((u) => u.origin === origin && u.pathname === `/${file}.json`, (route) => route.fulfill({ contentType: "application/json", body }));
  // A published world has an address of its own, and the site answers there with its one page.
  await ctx.route((u) => u.origin === origin && doors.includes(u.pathname.slice(1)), (route) => fulfill(route, { status: 200, headers: siteRules(dist)(new URL(route.request().url()).pathname), contentType: "text/html", body: readFileSync(join(dist, "index.html")) }));
  if (worn) await wear(ctx);
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  return ctx;
}
/** The stops of the tour and the doors that are published, as this build has them. */
async function levels() {
  const ctx = await context();
  try {
    const page = await ctx.newPage();
    await page.goto(origin + "/?tour=worlds", { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90000 });
    const ids = await page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).flatMap((i) => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []));
    const other = new Set(JSON.parse(readFileSync(join(ROOT, "sites/forge/dev-doors.json"), "utf8")).doors.map((d) => d.id));
    return { ...Object.fromEntries(ids.filter((id) => !other.has(id)).map((id) => [id, "/?tour=" + id])), ...Object.fromEntries(doors.map((slug) => ["door:" + slug, "/" + slug])), 
      // The rooms of the tour once more as ordinary levels: the same room has to look the same however it is opened.
      ...Object.fromEntries(readdirSync(dist).flatMap((n) => /^tour-(cabin|lantern|guard)\.json$/.exec(n)?.[1] ?? []).map((n) => ["as-level:" + n, `/?recipe=/tour-${n}.json`])), ...NEW };
  } finally { await ctx.close(); }
}
/** Places of an earlier run, to take the same pictures again: PLACES=<that run's folder>. */
const again = process.env.PLACES ? Object.assign({}, ...readdirSync(process.env.PLACES).filter((n) => n.startsWith(device) && n.endsWith(".json")).map((n) => Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(process.env.PLACES, n), "utf8"))).map(([id, r]) => [id, r.places])))) : {};
const report = {}, name = (id) => id.replace(/\W+/g, "-");
async function open(id, path) {
  const ctx = await context(), errors = [];
  try {
    const page = await ctx.newPage(), began = Date.now();
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + path, { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready, undefined, { timeout: 90000 });
    const said = await page.evaluate(() => ({ stop: window.__nswpTest.state["forge-tour"], error: window.__nswpTest.state["forge-error"], open: window.__nswpTest.state["forge-open"] }));
    if (said.error || (path.startsWith("/?tour=") && said.stop !== id) || said.open?.refused) throw Error("It did not open: " + JSON.stringify(said));
    // As somebody who walks about in it, not from above.
    await page.evaluate(() => { const f = window.__forge.theForge(); if (!f.playing) window.__nswpTest.controls.run("fg-explore"); });
    if (worn) { await page.evaluate(() => window.__nswpTest.controls.run("vr")); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", undefined, { timeout: 60000 }); }
    await page.evaluate(inside);
    const rest = async (most) => { let busy = [], calm = 0; for (let t = 0; calm < 3 && t < 2 * most; t++) { await page.waitForTimeout(500); busy = await page.evaluate(() => window.__level.busy()); calm = busy.length ? 0 : calm + 1; } return busy; };
    const row = (report[id] = { path, busy: await rest(30), places: {} }), known = again[id] ?? {};
    const look = async (where) => { const said = await page.evaluate(() => window.__level.ask()); row.places[where] = await page.evaluate(() => window.__level.place()); await page.screenshot({ path: join(out, `${name(id)}-${device}-${where}.png`) }).catch(() => {}); return said; };
    // A jump lands on the topmost ground. Down in a bunker the world is moved to that floor, as an arrival there does it.
    const go = async ([x, z, floor], turn, pitch = -12) => { await page.evaluate(([x, z, floor, turn, pitch]) => { const f = window.__forge.theForge(); window.__nswpTest.teleport(x, z); if (floor !== undefined) { f.groundOffset = floor; f.settle = f.lastFoot = f.walkingTarget = null; } if (turn !== undefined) window.__nswpTest.face(turn, pitch); }, [x, z, floor, turn, pitch]); await page.waitForTimeout(1500); return rest(15); };
    /** The place of the earlier pictures, or the one worked out now. */
    const stand = (where, at, turn, pitch) => known[where] ? go(known[where].at, known[where].yaw, known[where].pitch) : go(at, turn, pitch);
    if (known.arrival) await stand("arrival");
    row.arrival = await look("arrival");
    const room = row.arrival.rooms ? await page.evaluate(() => window.__level.room()) : undefined, front = room && await page.evaluate((r) => window.__level.outside(r), room);
    if (room) { row.roomBusy = await stand("room", room.at); row.within = await page.evaluate(() => window.__level.within()); row.room = await look("room"); }
    if (front || known.outside) { row.outsideBusy = await stand("outside", front?.at, front?.turn, -2); row.outside = await look("outside"); }
    if (row.arrival.water.has) { const s = (row.shore = await page.evaluate(() => window.__level.shore())); if (s.at) { row.waterBusy = await stand("water", s.at, s.turn); row.touched = await page.evaluate((at) => window.__level.touch(at), s.touch); row.water = await look("water"); } }
    row.errors = errors; row.seconds = Math.round((Date.now() - began) / 1000);
    console.log(id.padEnd(22), line(row));
  } catch (e) { report[id] = { ...report[id], path, failed: String(e.message).split("\n")[0], errors }; red++; console.log(id.padEnd(22), "FAILED", report[id].failed, errors.slice(0, 2)); } finally { await ctx.close(); }
}
const yes = (why = "") => ["yes", why], none = (why) => ["none", why], no = (why) => ["NO", why], part = (why) => ["PART", why], unbuilt = (why) => ["unbuilt", why];
/** Every piece of tech, from everywhere one stood. NO and PART are red. "none": the level has none of it, or its maker chose so. "unbuilt": no level has it, for the engine hasn't. */
function judge(row) {
  const all = [row.arrival, row.room, row.outside, row.water].filter(Boolean), a = row.arrival, some = (is) => all.some(is), s = a.studio;
  const of = (kind, what) => all.reduce((n, x) => n + (x.kinds[kind]?.[what] ?? 0), 0), there = (kind) => of(kind, "programs") > 0, share = (kind, what, why) => !there(kind) ? none("none here") : of(kind, what) === of(kind, "programs") ? yes() : of(kind, what) ? part(why) : no(why);
  const sky = s.atmosphere ? resolveSky(s, s.climate) : undefined, w = row.water?.water, olds = Object.entries(a.plants.old).map(([k, n]) => n + " " + k).join(", ");
  const finished = some((x) => x.light.finished), probes = some((x) => x.light.probes > 0), room = some((x) => x.light.bounce), fine = some((x) => x.fine.state === "drawn"), walls = a.blocks > 0;
  const shore = row.shore && !row.shore.wet ? none("water only under the ground") : ["?", "no shore found"];
  const quiet = a.sun.light === "bare" ? "its maker chose bare light" : a.sun.light === "soft" && !castsShadows(s) ? "its maker chose soft light" : sky && sky.sunPower <= 0 ? "no sun at this hour" : sky?.deep && sky.shade <= .2 ? "overcast" : "";
  return {
    // The guard quarters' look: the light of every lamp and the sky worked out ahead. The live light of the rows below is not yet that.
    "finished light": finished ? yes() : !a.rooms ? none("no rooms") : no("live light only"),
    "bounced light": finished ? yes("finished ahead") : probes ? yes(room ? "outside and in rooms" : "") : room ? part("only in the room one stands in") : no("off"),
    "sun shadows": some((x) => x.sun.drawn) ? yes() : quiet ? none(quiet) : no(!s.atmosphere ? "flat sky" : a.sun.wanted ? "off on this device" : "never asked for"),
    "models' sun shadows": !of("things", "solid") ? none("no models") : !some((x) => x.sun.drawn) ? quiet ? none(quiet) : no("no sun shadows") : of("things", "cast") === of("things", "solid") ? yes() : (of("things", "cast") ? part : no)("only the soft dark spot under them"),
    "lamp shadows": !a.lamps ? none("no lamps") : finished ? yes("finished ahead") : all.every((x) => x.light.room) ? yes() : some((x) => x.light.room) ? part("not everywhere one stood") : no("lamps shine through"),
    "fine walls": !walls ? none("no walls") : fine ? yes() : no(a.fine.there ? "sheets " + a.fine.state : "not made at this address"),
    "fine models": !there("models") ? none("no models") : fine && some((x) => x.fine.thingPrograms) ? yes() : no(!a.fine.there ? "not made at this address" : a.fine.things ? "sheets " + a.fine.state : "off on this device"),
    "fine ground": !there("ground") ? none("no ground") : of("ground", "fine") ? yes() : unbuilt(""),
    // Gloves and sleeves on what one holds. This row asks the engine once there is something to ask.
    "own hands": unbuilt("not started"),
    "fine people": !there("people") ? none("nobody") : of("people", "fine") ? yes() : unbuilt(""),
    "models in room light": !there("models") || !a.rooms ? none(there("models") ? "no rooms" : "no models") : share("models", "bounce", "lit as if outdoors"),
    "people in room light": !there("people") || !a.rooms ? none(there("people") ? "no rooms" : "nobody") : share("people", "bounce", "lit as if outdoors"),
    "new plants": a.plants.lowPoly ? none("chosen low") : olds ? (a.plants.chosen ? part : no)(olds) : a.plants.chosen ? yes() : none(a.plants.other ? "palms and such" : "no plants"),
    "water mirror": !a.water.has ? none("no water") : !w ? shore : w.plane?.share > 0 && w.plane.frames > 0 ? yes() : no(w.shows === null ? "not in this build" : "nothing mirrored"),
    "ripples": !a.water.has ? none("no water") : !w ? shore : w.ripples?.active ? yes() : no(w.ripples?.failed ? "refused by the graphics chip" : w.ripples ? "still when touched" : "not in this build"),
    "sky": a.sky.space ? none("space") : a.sky.air ? yes() : no("one flat color"),
    "soft clouds": a.sky.space || a.sky.air && !a.sky.cover ? none("clear") : a.sky.soft ? yes() : no(a.sky.air ? "flat clouds" : "flat sky"),
    "clouds shade the land": a.sky.space || a.sky.air && !a.sky.cover ? none("clear") : a.sky.shade ? yes() : no(""),
  };
}
/** What is the level's own, and stays: never red. */
const style = ({ arrival: a }) => [a.sky.air ? "at " + Math.floor(a.sky.minutes / 60) + ":" + String(a.sky.minutes % 60).padStart(2, "0") + ", clouds " + Math.round(a.sky.cover * 100) : "no hour", a.weather ? a.weather.kind + " " + a.weather.amount : "dry", a.lamps + " lamps", a.plants.chosen + Object.values(a.plants.old).reduce((n, v) => n + v, 0) + a.plants.other + " plants"].join(", ");
let red = 0;
function line(row) {
  row.tech = judge(row); row.style = style(row) + (row.within === false ? ", NOT INSIDE ITS ROOM" : "");
  const bad = Object.entries(row.tech).filter(([, [say]]) => say === "NO" || say === "PART" || say === "?"); if (bad.length || row.errors.length || row.arrival.faults.length) red++;
  return `${bad.length ? "RED" : "ok "} ${bad.map(([n, [say, why]]) => `${say === "PART" ? "part of " : say === "?" ? "unknown " : "no "}${n}${why ? " (" + why + ")" : ""}`).join(" | ")} || ${row.style}${row.busy.length ? " | still busy: " + row.busy.join() : ""}${row.arrival.faults.length ? " | NOT READ " + row.arrival.faults.join("; ") : ""}${row.errors.length ? " | ERRORS " + row.errors[0] : ""} | ${row.seconds} s`;
}
try {
  let list = Object.entries(await levels());
  if (only.length) list = list.filter(([id]) => only.includes(id));
  const [n, of] = (process.env.PART ?? "1/1").split("/").map(Number), todo = list.filter((_, i) => i % of === n - 1);
  console.log(device, dist, JSON.parse(readFileSync(join(dist, "nswp-build.json"), "utf8")).build, todo.length, "of", list.length, "levels");
  await Promise.all(Array.from({ length: Number(process.env.PAGES ?? 3) }, async () => { while (todo.length) await open(...todo.shift()); }));
} finally { await browser.close(); }
writeFileSync(join(out, `${device}${process.env.PART ? "-" + process.env.PART.replace("/", "of") : ""}.json`), JSON.stringify(report, null, 1));
// One table of every part and device looked at so far with this <out>.
const files = readdirSync(out).filter((n) => /^(desk|headset)(-\d+of\d+)?\.json$/.test(n)).sort(), seen = files.flatMap((n) => Object.entries(JSON.parse(readFileSync(join(out, n), "utf8"))).map(([id, r]) => [id, n.startsWith("desk") ? "desk" : "headset", r]));
const heads = Object.keys(seen.find(([, , r]) => r.tech)?.[2].tech ?? {});
writeFileSync(join(out, "table.md"), [["level", "device", ...heads, "its own style"], ["---", "---", ...heads.map(() => "---"), "---"], ...seen.sort((p, q) => p[0].localeCompare(q[0]) || p[1].localeCompare(q[1])).map(([id, d, r]) => [id, d, ...(r.tech ? heads.map((h) => r.tech[h].filter(Boolean).join(": ")) : [r.failed, ...heads.slice(1).map(() => "")]), r.style ?? ""])].map((r) => `| ${r.join(" | ")} |`).join("\n") + "\n");
console.log(red ? red + " of these lack some of the tech without a reason" : "Every one of these has all of it");
process.exitCode = red ? 1 : 0;
