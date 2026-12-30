// The same light in every world: pictures of our levels with the engine's light and with what they had before it was on everywhere, from the same spot in the
// same page, at noon, dusk and night, and what each costs the graphics chip. No server, no login, nothing saved, nothing leaves this
// machine. After a build with --tree-gen --quest-tour, run with tsx, through the machine's lock:
//   node --import tsx trials/forge-one-light.mjs pictures <dist> <out> [level …]    probes and sun shadows off, then on
//   node --import tsx trials/forge-one-light.mjs garage <dist> <out>                "Garage at night" (forge-garage-scene.mjs)
//   node --import tsx trials/forge-one-light.mjs walk <dist> <out> [level …]         does the bounced light ever jump, walking and as it comes
//   node --import tsx trials/forge-one-light.mjs bunk <dist> <out>                  a lamp's shadow behind a bunk, along each of the paths a room can be lit by
//   node --import tsx trials/forge-one-light.mjs opened <dist> <out> [level …]       each level just as it opens, to hold one build against another
//   node --import tsx trials/forge-one-light.mjs moves <dist> <out> [level …]        does anything jump while a lamp moves, dims and the sun goes along
//   node --import tsx trials/forge-one-light.mjs table <dist> <out> [stop …]        what lights what in each level, and how strongly
// HEADSET=1: the page takes itself for a Quest's own browser (flat). HOURS=720,1050,0. TIME=1 also times A,B,B,A. PART=probes|shadows|both.
// VIEWS=a,b: only those views, in "opened". REACH=30: that shadow covers so many metres each way, in "opened". POINTS=2048: the sun's shadow with so many points across, in "opened".
// FURNITURE=<a build made with --library-furniture>: where the pieces for "ferry" come from, if <dist> has none itself.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { garage, garageAtNight } from "./forge-garage-scene.mjs";
import { checked } from "../sites/forge/src/library.ts";
import { castsShadows, resolveSky } from "../sites/forge/src/solar.ts";

const [what = "pictures", site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/one-light"), ...only] = process.argv.slice(2);
const HOURS = (process.env.HOURS ?? "720,1050,0").split(",").map(Number), PART = process.env.PART ?? "both", worn = !!process.env.HEADSET;
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
/** Which way to turn at `from` to look at `to`, both x and z. */
const toward = (from, to) => Math.atan2(from[0] - to[0], from[1] - to[1]) * 180 / Math.PI;
const from = (at, to, pitch = 0) => [...at, toward(at, to), pitch];
/** Two plain rooms in the open, one without a roof and one with a gable, windows and trim; a low wall and three thin posts. No lamp, no plant. */
const plainRooms = () => {
  const base = garageAtNight({ lamps: 0, minutes: 720 }), s = base.studio, stone = { finish: "gray", tint: 0xb9b2a4 };
  return checked({ ...base, studio: { ...s, effects: undefined, models: undefined, cast: undefined, lights: [], plants: undefined, marks: undefined, blocks: [
    { type: "room", x: -3000, y: 0, z: -2500, w: 6000, d: 5000, h: 3000, thickness: 200, doorWidth: 1200, doorHeight: 2200, ...stone },
    { type: "room", x: 8000, y: 0, z: -2500, w: 6000, d: 5000, h: 3000, thickness: 200, roof: true, roofStyle: "gable", windows: true, trim: true, doorWidth: 1200, doorHeight: 2200, ...stone },
    { type: "wall", x: -8000, y: 0, z: -2000, w: 200, d: 4000, h: 1000, thickness: 200, ...stone },
    ...[0, 1, 2].map(i => ({ type: "wall", x: -9500 + 700 * i, y: 0, z: 4000, w: 100, d: 100, h: 1500, thickness: 100, ...stone })),
  ] } });
};
/** In the page: where to stand to see the side of a room that is turned from the sun (or to it), whole or down along its foot. */
const beside = ({ room: [cx, cz], half: [hx, hz], lit, near }) => {
  const f = window.__forge.theForge(), [sx, , sz] = f.blockout.atmosphere.reading().sun, sign = lit ? 1 : -1;
  const alongX = Math.abs(sx) > Math.abs(sz), n = alongX ? [sign * Math.sign(sx), 0] : [0, sign * Math.sign(sz)], side = [n[1], n[0]];
  const off = (alongX ? hx : hz) + (near ? .9 : 4.6), x = cx + n[0] * off + side[0] * (near ? 1.6 : .8), z = cz + n[1] * off + side[1] * (near ? 1.6 : .8);
  const to = near ? [cx + n[0] * (off - .9) - side[0] * 1.2, cz + n[1] * (off - .9) - side[1] * 1.2] : [cx, cz];
  return [x, z, Math.atan2(x - to[0], z - to[1]) * 180 / Math.PI, near ? -24 : 2];
};
const open = { room: [0, 0], half: [3, 2.5] }, roofed = { room: [11, 0], half: [3, 2.5] };
/** Level: page, and where to stand: x, z, turn, tilt. Without a place: as one arrives. */
const levels = {
  garage: { path: "/?example=pump-dusk", recipe: () => garageAtNight(), views: { inside: from([-2.4, -5.6], [1.4, 1], -4), yard: from([-2.2, 8.6], [1.2, 0], -2) } },
  cabin: { path: "/?tour=cabin" }, lantern: { path: "/?tour=lantern" }, guard: { path: "/?tour=guard" }, "pump-dusk": { path: "/?tour=pump-dusk" },
  woodland: { path: "/?tour=woodland" }, orchard: { path: "/?tour=orchard", views: { outside: null, inside: from([0, -8.4], [0, -15]) } }, "lantern-tarn": { path: "/?tour=lantern-tarn" }, daylight: { path: "/?tour=daylight" }, crowded: { path: "/?tour=crowded-1" },
  // An ordinary level with six pieces of our own furniture put into its room. Needs a build with --library-furniture as well.
  ferry: { path: "/", furnish: { pieces: ["armchair", "table", "locker", "barrel", "crate", "lamp"], row: [0, -11.2], spread: .85 }, eye: [0, -8.4], views: { room: [0, -8.4, 0, -14] } },
  // Furniture out in the sun, a chair with thin spindles among it: what the sun's shadow of models is judged by. Same build as for "ferry".
  yard: { path: "/?example=pump-dusk", recipe: () => plainRooms(), furnish: { here: true, pieces: ["armchair", "table", "chair", "barrel", "crate", "bench"], row: [0, 6.4], spread: 1.7 }, eye: [0, 10.6], hours: [720, 1020], views: { sun: from([.6, 10.8], [0, 6.2], -14) } },
  // The guard quarters as a world of somebody's own, so without their finished light.
  bunk: { path: "/?example=pump-dusk", recipe: () => JSON.parse(readFileSync(join(site, "tour-guard.json"), "utf8")), views: { bunk: from([4.7, 7.3], [4.2, 4.9], -4), wall: from([3.2, 6.6], [4.8, 4.9], -8) } },
  // Plain rooms of 3 m walls in the open: what the sun's shadow on, under and beside a wall is judged by.
  walls: { path: "/?example=pump-dusk", recipe: () => plainRooms(), hours: [720, 540, 1020], views: {
    shaded: { beside: open }, foot: { beside: { ...open, near: true } }, lit: { beside: { ...open, lit: true } }, inside: [1.4, 1.2, 40, -4],
    "roofed-shaded": { beside: roofed }, "roofed-lit": { beside: { ...roofed, lit: true } }, "roofed-inside": [12.4, 1.2, 40, 8], posts: [-6.4, 7, 38, -14] } },
  shelf: { path: "/?tour=cabin", views: { shelf: "turn -25" } },
  "split-falls": { path: "/?tour=split-falls" }, bellwater: { path: "/?tour=bellwater" },
};
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] });

/** In the page: what the pictures and the times are made of. */
const inside = () => {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), kit = window.__nswpTest, b = f.blockout, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), wait = (ms) => new Promise(g => setTimeout(g, ms));
  const main = (then) => new Promise((done, fail) => { const draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no main picture")); }, 60000);
    r.render = function (scene, camera) { if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera); r.render = draw; clearTimeout(late); try { done(then(() => draw.call(r, scene, camera))); } catch (e) { fail(e); } }; });
  const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
  const kept = {}, tourRoom = /tour=(cabin|lantern|daylight)$/.test(location.search);
  const png = async (d) => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, up = new Uint8ClampedArray(d.length); for (let y = 0; y < h; y++) up.set(d.subarray(4 * w * (h - 1 - y), 4 * w * (h - y)), 4 * w * y); for (let i = 3; i < up.length; i += 4) up[i] = 255;
    const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0); const a = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
  const light = (d) => { const v = []; for (let i = 0; i < d.length; i += 4 * 17) v.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]); const n = v.length, mean = v.reduce((x, y) => x + y, 0) / n; v.sort((x, y) => x - y); return { dark: +v[Math.floor(n * .05)].toFixed(1), middle: +v[n >> 1].toFixed(1), bright: +v[Math.floor(n * .95)].toFixed(1), mean: +mean.toFixed(1) }; };
  const one = window.__one = {
    wait, main, read, kept, png, light,
    /** `at`: x, z, turn, tilt, or how far to turn from the way one arrives. */
    async look(at) { const [x, z, yaw, pitch = 0] = typeof at === "string" ? [...kit.where().slice(0, 2), kit.heading() + Number(at.split(" ")[1])] : at; kit.teleport(x, z); kit.face(yaw, pitch); await wait(900); },
    /** One picture of the world, without the page's bars. `as`: kept under that name for a comparison. */
    async shot(as) { const d = await main((draw) => { draw(); return read(); }); if (as) kept[as] = d; return { png: await png(d), light: light(d) }; },
    /** How far the first is from the second: how many pixels, and by how much on the whole. */
    apart(a, c) { let over = 0, sum = 0; const p = kept[a], q = kept[c]; for (let i = 0; i < p.length; i += 4) { const v = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (v > 3) over++; sum += v; } return { over: +(400 * over / p.length).toFixed(1), mean: +(4 * sum / p.length).toFixed(2) }; },
    async less(a, c, gain = 3) { const d = new Uint8Array(kept[a].length); let lit = 0, sum = 0; for (let i = 0; i < d.length; i++) { const v = Math.max(0, kept[a][i] - kept[c][i]); d[i] = Math.min(255, gain * v); if (i % 4 === 1) { sum += v; if (v > 3) lit++; } } return { png: await png(d), lit: +(400 * lit / d.length).toFixed(1), mean: +(4 * sum / d.length).toFixed(2) }; },
    /** Graphics time of the picture: each way in turn, forth and back. */
    async time(a, c, rounds = 6) {
      const q = [], ways = { a, c };
      for (let n = 0; n < rounds; n++) for (const name of ["a", "c", "c", "a"]) { await one.set(ways[name]); await main((draw) => { draw(); for (let i = 0; i < 5; i++) { const t = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, t); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push([name, t]); } gl.flush(); }); await wait(60); }
      while (!gl.getQueryParameter(q.at(-1)[1], gl.QUERY_RESULT_AVAILABLE)) await wait(30);
      const torn = gl.getParameter(ext.GPU_DISJOINT_EXT), of = (name) => { const l = q.filter(([m]) => m === name).map(([, t]) => gl.getQueryParameter(t, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y); return { ms: +l[l.length >> 1].toFixed(2), low: +l[Math.floor(l.length * .1)].toFixed(2), high: +l[Math.floor(l.length * .9)].toFixed(2) }; };
      return { torn, a: of("a"), c: of("c") };
    },
    /** The parts on or off. A build from before has the probes as a view of the editor. */
    async set({ probes, shadows, rooms = true }) {
      const p = b.coatings.shade.probes, a = b.atmosphere, room = b.coatings.shade.rooms;
      // A room with finished light has no other, and the stops that came with live light had their field before.
      if (!b.placeLit) { room.enabled = room.bounce = rooms || tourRoom; if (room.running) room.warm(b); }
      if ("here" in p) p.here = probes; else f.previewMode.choose("game", probes ? "bounce" : "off");
      a.shadowsHere = shadows;
    },
    /** A walk, every picture drawn twice from the same eye, with the bounced light and without: how far the one is from the other, in patches of
     *  the picture, must change little by little. Tells the largest change from one picture to the next, of 255, and where. `fresh`: it starts with none. */
    async walk([x, z, yaw, pitch = 0], to, seconds, fresh) {
      const p = b.coatings.shade.probes, eye = p.uniforms.fgProbeEye.value, across = 16, down = 10, steps = [], from = performance.now();
      kit.teleport(x, z); kit.face(yaw, pitch); await wait(1500);
      if (fresh) { p.here = false; await wait(60); p.here = true; }
      let last, worst = { by: 0 }, most = 0, start = performance.now();
      for (let t = 0; t < 1;) {
        t = Math.min(1, (performance.now() - start) / 1000 / seconds); kit.teleport(x + (to[0] - x) * t, z + (to[1] - z) * t);
        const d = await main((draw) => { draw(); const on = read(), w = eye.w; eye.w = 0; draw(); const off = read(); eye.w = w; draw();
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, sum = new Float64Array(across * down), n = new Float64Array(across * down);
          for (let y = 0; y < H; y += 3) for (let i = 0; i < W; i += 3) { const k = 4 * (i + W * y), c = Math.floor(i / W * across) + across * Math.floor(y / H * down); sum[c] += on[k] + on[k + 1] + on[k + 2] - off[k] - off[k + 1] - off[k + 2]; n[c] += 3; }
          return sum.map((v, i) => v / n[i]); });
        if (last) for (let i = 0; i < d.length; i++) { const by = Math.abs(d[i] - last[i]); most = Math.max(most, Math.abs(d[i])); if (by > worst.by) worst = { by: +by.toFixed(2), at: +t.toFixed(3), patch: [i % across, down - 1 - Math.floor(i / across)] }; }
        steps.push(1); last = d;
      }
      return { pictures: steps.length, most: +most.toFixed(1), worst };
    },
    /** What the picture does while something moves for five seconds. The largest step of any patch from one picture to the next, of 255; how far that patch
     *  went on the whole; and `lone`: the largest step that wasn't part of an even change, the pictures before and after it having gone the other way or not at all. */
    async moves(move, seconds = 5) {
      const before = structuredClone(b.state), noon = before.atmosphere?.minutes, across = 16, down = 10, trace = [], tone = [], power = b.lights.map(l => l.intensity);
      const lamp = before.lights?.length ? before.lights.map((l, i) => [i, Math.hypot(l.x / 1000 - f.localEye.x, l.z / 1000 - f.localEye.z)]).sort((x, y) => x[1] - y[1])[0][0] : -1;
      if (move !== "still" && move !== "sun" && lamp < 0) return "no lamp"; if (move === "sun" && noon === undefined) return "no sun that moves";
      let sent = -1, going = Promise.resolve(); const start = performance.now();
      for (let t = 0; t < 1.3;) {
        t = (performance.now() - start) / 1000 / seconds; const k = Math.min(1, t), step = Math.floor(k * 25);
        if (step !== sent && move !== "still") { sent = step; const part = step / 25;
          if (move === "sun") one.hour(noon + 90 * part);
          else { const next = structuredClone(before), l = next.lights[lamp]; if (move === "lamp") l.x += Math.round(1000 * part); else if (move === "undo") l.x += part > .2 ? 1000 : 0; else l.power = Math.max(1, Math.round(l.power * (1 - .8 * part))); going = going.then(() => f.change(next)); } }
        const rooms = b.coatings.shade.rooms, slots = rooms.uniforms.fgRoomBulbs.value.map((v, i) => `${b.roomOwners[i]}:${v.w}` + (v.w === 2 ? "+" + Math.hypot(v.x - rooms.live.lamps[i][0], v.y - rooms.live.lamps[i][1], v.z - rooms.live.lamps[i][2]).toFixed(2) : "")).join(" ");
        trace.push(`${Math.round(performance.now() - start)}ms #${rooms.live?.room}${rooms.live?.holdField ? "h" : ""} ${slots}`);
        tone.push(await main((draw) => { draw(); const d = read(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, sum = new Float64Array(across * down), n = new Float64Array(across * down);
          for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const k = 4 * (x + W * y), c = Math.floor(x / W * across) + across * Math.floor(y / H * down); sum[c] += (d[k] + d[k + 1] + d[k + 2]) / 3; n[c]++; } return sum.map((v, i) => v / n[i]); }));
      }
      await going; let worst = { by: 0 }, lone = { by: 0 };
      for (let i = 0; i < across * down; i++) for (let n = 1; n < tone.length; n++) {
        const by = tone[n][i] - tone[n - 1][i], where = { by: +Math.abs(by).toFixed(2), picture: n, patch: [i % across, down - 1 - Math.floor(i / across)] };
        if (where.by > worst.by) worst = { ...where, whole: +Math.abs(tone.at(-1)[i] - tone[0][i]).toFixed(1) };
        const near = [n - 2, n - 1, n + 1, n + 2].filter(m => m > 0 && m < tone.length).map(m => (tone[m][i] - tone[m - 1][i]) * Math.sign(by)), odd = Math.abs(by) - Math.max(0, ...near);
        if (odd > lone.by) lone = { ...where, by: +odd.toFixed(2) };
      }
      if (move === "sun") one.hour(noon); else if (move !== "still") await f.change(before);
      return { pictures: tone.length, darkest: +Math.min(...tone.map(t => t.reduce((x, y) => x + y, 0) / t.length)).toFixed(1), worst, lone, shadows: new Set(trace.map(t => t.split(" ")[1])).size, about: worst.picture ? trace.slice(Math.max(0, worst.picture - 4), worst.picture + 4) : [], course: worst.patch ? tone.map(t => +t[worst.patch[0] + across * (down - 1 - worst.patch[1])].toFixed(1)) : [] };
    },
    /** Until the probes that belong here are in the picture, and stay as they are. */
    async probed(most = 9000) { const p = b.coatings.shade.probes, stop = performance.now() + most; while (performance.now() < stop) { if (p.resting ? p.resting() : p.ready && !p.pending && !p.collect) break; await wait(100); } await wait(300); },
    hour(minutes) { const s = b.state, a = s.atmosphere; if (!a) return false; const next = { ...s, atmosphere: { ...a, minutes } }; b.atmosphere.apply(next, b.water.sky, b.water.sunlight); return true; },
    /** What each kind of thing's program really reads: asked of the graphics chip, not of the source. */
    kinds() {
      const kinds = {}, seen = new Set(), of = (o, fragment) => { const n = o.name || o.parent?.name || "";
        return /water|pond|sea|river|falls/i.test(n) ? "water" : /leaf|leaves|wood|tree|plant|grass|meadow|fern|flower|specimen|canopy|branch|sprig|card/i.test(n) ? "plants" : /fgAir/.test(fragment) ? /fgRoomInverse/.test(fragment) || o.isSkinnedMesh ? "models" : /landWeights|forgeGrass|exposureMask/.test(fragment) ? "ground" : "walls" : o.isSkinnedMesh ? "people" : /rock|crag|stone|outcrop/i.test(n) ? "rocks" : "other"; };
      f.kit.scene.traverseVisible((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) {
        const program = m && r.properties.get(m).currentProgram; if (!program) continue;
        const shaders = gl.getAttachedShaders(program.program), text = Object.fromEntries(shaders.map(x => [gl.getShaderParameter(x, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER ? "f" : "v", gl.getShaderSource(x)]));
        const kind = of(o, text.f + (/fgRoomInverse/.test(text.v) ? " fgRoomInverse" : "") + (/landWeights/.test(text.v) ? " landWeights" : "")), key = kind + program.id + (o.name || ""); if (seen.has(key)) continue; seen.add(key);
        const u = new Set(); for (let i = 0; i < gl.getProgramParameter(program.program, gl.ACTIVE_UNIFORMS); i++) u.add(gl.getActiveUniform(program.program, i).name.split(/[[.]/)[0]);
        const k = kinds[kind] ??= { names: new Set(), lit: 0, all: 0, lamps: 0, lampShadow: 0, bounce: 0, sunShadow: 0 };
        k.names.add(o.name || m.type); k.all++; if (u.has("directionalLights") || u.has("sunlight")) k.lit++; if (u.has("pointLights") || u.has("fgPlaceWalls")) k.lamps++; if (u.has("fgRoomDepth") || u.has("fgPlaceWalls")) k.lampShadow++; if (u.has("fgProbeEye") || u.has("fgRoomFlux")) k.bounce++; if (u.has("directionalShadowMap")) k.sunShadow++;
      } });
      return Object.fromEntries(Object.entries(kinds).map(([n, k]) => [n, { ...k, names: [...k.names].slice(0, 12) }]));
    },
    level() { const s = b.state, e = s.effects ?? [], rooms = b.coatings.shade.rooms, p = b.coatings.shade.probes, { light, atmosphere, climate, sun, fill, azimuth, elevation, sky } = s;
      return { wide: b.halfExtent / 500, lamps: b.lampTotal, slots: b.lights.length, spots: e.filter(x => x.kind === "Lamp").length, fires: e.filter(x => x.kind === "Fire").length, rooms: s.blocks.filter(x => x.type === "room").length, roomLight: rooms.enabled, roomBounce: rooms.bounce, finished: !!b.placeLit, path: b.placeLit ? "finished place light" : rooms.enabled ? "live lamps with shadows (old way)" : "live lamps without shadows", probes: p.drawn ?? +(f.previewMode.lighting !== "off"), sunShadow: b.roomSun.castShadow, reading: b.atmosphere.reading(), studio: { light, atmosphere, climate, sun, fill, azimuth, elevation, sky } }; },
    busy() { const p = b.planting, rooms = b.coatings.shade.rooms; return Object.entries({ ground: !f.ready, landing: f.switching, refining: f.refining, crossing: f.kit.crossingActive?.(), fine: b.settling, cards: p.cards.taking, trees: p.generated.taking || p.generated.arrived.size, fading: p.fading.size, mirror: f.surroundings?.busy, room: rooms.running && !rooms.ready, programs: !b.coatings.shade.programs.settled }).filter(([, on]) => !!on).map(([n]) => n); },
  };
};
export async function openLevel(path, { recipe, viewport = { width: 1280, height: 800 } } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport, ...(worn && { userAgent: QUEST }) }), errors = [], said = [];
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  await serveForge(ctx, resolve(site));
  if (recipe) await ctx.route("**/pump-dusk.json*", route => route.fulfill({ contentType: "application/json", body: JSON.stringify(recipe) }));
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.stack ?? e.message));
  page.on("console", m => { said.push(m.text().slice(0, 300)); if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
  await page.goto(origin + path, { waitUntil: "load" });
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready, undefined, { timeout: 60000 }).catch(async (e) => {
    throw Error(path + " did not get ready: " + JSON.stringify([errors.slice(0, 6), said.slice(-12), await page.evaluate(() => [window.__nswpTest?.state, document.body.innerText.slice(0, 400)]).catch(String)]) + e.message.slice(0, 80)); });
  const refused = await page.evaluate(() => window.__nswpTest.state["forge-error"]);
  if (refused) throw Error(path + " did not open: " + said.slice(-6));
  await page.evaluate(inside);
  // An example's visitor arrives where the example has its door, whatever level is put in its place: on the hill over a bunker. So go in by the level's own.
  if (recipe) { await page.evaluate(() => { const f = window.__forge.theForge(); if (f.blockout.state.entities?.some(e => e.kind === "spawn")) f.arrivePublished(); }); await page.waitForTimeout(1500); }
  const rest = async (most = 45) => { let busy = [], calm = 0; for (let t = 0; calm < 3 && t < most; t++) { await page.waitForTimeout(500); busy = await page.evaluate(() => window.__one.busy()); calm = busy.length ? 0 : calm + 1; } return busy; };
  const busy = await rest();
  const save = (name, { png }) => { const file = join(out, name + ".png"); writeFileSync(file, Buffer.from(png, "base64")); return file; };
  return { ctx, page, errors, rest, save, busy, ev: (fn, arg) => page.evaluate(fn, arg) };
}

/** Our own furniture put into Ferry Inn, as somebody would who builds there. */
async function furnished(l, name, furnish, eye) {
  const models = Object.fromEntries(furnish.pieces.map(id => [id, JSON.parse(readFileSync(join(process.env.FURNITURE ?? site, "shelf", id + ".json"), "utf8"))]));
  if (!furnish.here) await l.ev(() => window.__nswpTest.controls.run("fg-ferry")); await l.page.waitForTimeout(1500); await l.rest();
  if (await l.ev(() => window.__forge.theForge().view.active)) { await l.ev(() => window.__forge.theForge().toggleView(false)); await l.rest(); }
  await l.ev((at) => window.__one.look([...at, 0]), eye);
  console.log(name, JSON.stringify(await l.ev(async ({ pieces, row, spread, models }) => {
    const f = window.__forge.theForge(), s = structuredClone(f.blockout.state), floor = f.localEye.y - 1.6;
    const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v);
    s.models ??= [];
    for (const [i, id] of pieces.entries()) {
      const model = models[id], hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canon(model))))].map(b => b.toString(16).padStart(2, "0")).join("");
      const pose = { x: Math.round((row[0] + (i - (id === "lamp" ? 3.6 : 2.5)) * spread) * 1000), z: Math.round((row[1] + (id === "lamp" ? .8 : i % 2 ? -.35 : .2)) * 1000), y: Math.round(floor * 20) * 50, yaw: 0, scale: 100 };
      const there = s.models.find(a => a.hash === hash); if (there) there.poses.push(pose); else s.models.push({ hash, model, poses: [pose] });
    }
    await f.change(s);
    return { put: f.blockout.state.models?.length, refused: f.refused?.why };
  }, { ...furnish, models })));
  await l.rest();
  await l.ev(() => { const f = window.__forge.theForge(); if (!f.playing) window.__nswpTest.controls.run("fg-explore"); }); await l.rest();
}

const report = {};
const clock = (m) => ({ 540: "morning", 720: "noon", 1020: "evening", 1050: "dusk", 0: "night" })[m] ?? "at" + m;
try {
  if (what === "pictures") for (const [name, { path, recipe, furnish, eye, views = { arrival: null } }] of Object.entries(levels)) {
    if (only.length ? !only.includes(name) : false) continue;
    const l = await openLevel(path, { recipe: recipe?.() });
    if (furnish) await furnished(l, name, furnish, eye);
    if (l.busy.length) console.log(name, "still busy:", l.busy.join());
    const has = await l.ev(() => !!window.__forge.theForge().blockout.state.atmosphere);
    for (const [view, at] of Object.entries(views)) for (const hour of has ? HOURS : [null]) {
      if (at) await l.ev((at) => window.__one.look(at), at);
      if (hour !== null) await l.ev((m) => window.__one.hour(m), hour);
      const id = [name, view, hour === null ? "own" : clock(hour)].join("-"), ways = { before: { probes: PART === "shadows", shadows: PART === "probes", rooms: false }, after: { probes: true, shadows: true, rooms: true } };
      const row = report[id] = {};
      for (const [way, on] of Object.entries(ways)) {
        await l.ev((on) => window.__one.set(on), on); await l.rest(20); if (on.probes) await l.ev(() => window.__one.probed());
        const s = await l.ev((as) => window.__one.shot(as), way); l.save(id + "-" + way, s); row[way] = s.light;
      }
      row.apart = await l.ev(() => window.__one.apart("after", "before"));
      if (process.env.TIME) row.ms = await l.ev(([a, c]) => window.__one.time(a, c), [ways.before, ways.after]);
      console.log(id, JSON.stringify(row));
    }
    if (l.errors.length) console.log(name, "ERRORS", l.errors.slice(0, 4));
    await l.ctx.close();
  }
  if (what === "opened") for (const [name, { path, recipe, furnish, eye, hours: own, views = { arrival: null } }] of Object.entries(levels)) {
    if (only.length && !only.includes(name)) continue;
    const l = await openLevel(path, { recipe: recipe?.() });
    if (furnish) await furnished(l, name, furnish, eye);
    await l.ev(() => { const f = window.__forge.theForge(); if (!f.playing) window.__nswpTest.controls.run("fg-explore"); });
    if (process.env.POINTS) await l.ev((n) => { const b = window.__forge.theForge().blockout, s = b.sun.shadow; s.mapSize.set(n, n); s.map?.dispose(); s.map = null; b.atmosphere.place(); b.atmosphere.invalidate(); }, Number(process.env.POINTS));
    if (process.env.REACH) await l.ev((n) => { const b = window.__forge.theForge().blockout, s = b.sun.shadow; Object.assign(s.camera, { left: -n, right: n, top: n, bottom: -n }); s.camera.updateProjectionMatrix(); b.atmosphere.invalidate(); }, Number(process.env.REACH));
    const sky = await l.ev(() => !!window.__forge.theForge().blockout.state.atmosphere), hours = own ?? (process.env.HOURS && sky ? HOURS : [null]);
    for (const [view, at] of Object.entries(views)) for (const hour of hours) {
      if (process.env.VIEWS && !process.env.VIEWS.split(",").includes(view)) continue;
      if (hour !== null) await l.ev((m) => window.__one.hour(m), hour);
      if (at) await l.ev((at) => window.__one.look(at), at.beside ? await l.ev(beside, at.beside) : at);
      const busy = await l.rest(25), p = await l.ev(() => { const p = window.__forge.theForge().blockout.coatings.shade.probes; return "here" in p ? window.__one.probed().then(() => true) : false; });
      const s = await l.ev(() => window.__one.shot()), id = [name, view, hour === null ? "own" : clock(hour)].join("-"); l.save(id, s);
      report[id] = { ...s.light, probes: p, busy }; console.log(id, JSON.stringify(report[id]), l.errors.slice(0, 3));
    }
    await l.ctx.close();
  }
  if (what === "moves") for (const name of only.length ? only : ["bunk", "garage"]) {
    // Every picture against the one before, in patches of 80 by 80 points. A lamp that goes along evenly changes each patch evenly: a
    // patch that does much more in one picture than in those around it has jumped. The first row, with nothing moving, is the noise.
    const { path, recipe, views } = levels[name], l = await openLevel(path, { recipe: recipe?.() }), row = report[name] = {};
    await l.ev((at) => window.__one.look(at), Object.values(views)[0]); await l.rest(); await l.ev(() => window.__one.probed());
    for (const move of (process.env.MOVES ?? "still,lamp,undo,dims,sun").split(",")) {
      row[move] = await l.ev((move) => window.__one.moves(move), move); console.log(name, move, JSON.stringify(row[move]));
      await l.rest(20);
    }
    console.log(name, "errors", l.errors.slice(0, 4)); await l.ctx.close();
  }
  if (what === "garage") {
    const views = { inside: levels.garage.views.inside, yard: levels.garage.views.yard, "far-tree": from([6.8, 13.6], [1, 0]), "behind-wall": from([-9.4, 1], [-5.2, -4.4]) };
    const l = await openLevel(levels.garage.path, { recipe: garageAtNight() });
    const shots = async (kind) => { for (const [name, at] of Object.entries(views)) { await l.ev((at) => window.__one.look(at), at); await l.rest(12); await l.ev(() => window.__one.probed(3000)); const s = await l.ev((as) => window.__one.shot(as), kind + name); l.save(`garage-${name}-${kind}`, s); report[`${name}-${kind}`] = s.light; } };
    // As it opens; in a build where the room light had to be switched on, with that too; and with the lamp taken away, so that what the lamp does is seen by itself.
    await shots("opened"); const kinds = ["opened"];
    if (!await l.ev(() => window.__forge.theForge().blockout.coatings.shade.rooms.enabled)) { await l.ev(() => window.__nswpTest.controls.run("fg-access-room-light")); await l.rest(); await shots("room-light"); kinds.push("room-light"); }
    const left = await l.ev(async () => { const f = window.__forge.theForge(); await f.change({ ...structuredClone(f.blockout.state), lights: [] }); return f.blockout.state.lights?.length ?? 0; });
    if (left) throw Error("the lamp is still there"); await l.rest(); await shots("dark");
    for (const name of Object.keys(views)) for (const kind of kinds) { const s = await l.ev(([a, c]) => window.__one.less(a, c), [kind + name, "dark" + name]); l.save(`garage-${name}-lamp-only-${kind}`, s); report[`${name}-lamp-only-${kind}`] = { lit: s.lit, mean: s.mean }; }
    console.log(JSON.stringify(report, null, 1), l.errors.slice(0, 4), garage.lamp);
    await l.ctx.close();
  }
  if (what === "walk") for (const [name, to, seconds] of [["garage", [-1, 9], 9], ["cabin", null, 8], ["lantern", null, 8]]) {
    if (only.length && !only.includes(name)) continue;
    const { path, recipe } = levels[name], l = await openLevel(path, { recipe: recipe?.() });
    const [x, z] = await l.ev(() => window.__nswpTest.where()), yaw = await l.ev(() => window.__nswpTest.heading()), a = yaw * Math.PI / 180;
    // Without a way of its own: eight metres ahead of where one arrives.
    const way = to ? [from([-1, -6], to), to] : [[x, z, yaw], [x - 8 * Math.sin(a), z - 8 * Math.cos(a)]];
    report[name] = { walked: await l.ev(([at, to, s]) => window.__one.walk(at, to, s), [...way, seconds]), came: await l.ev(([at]) => window.__one.walk(at, at, 3, true), way) };
    console.log(name, JSON.stringify(report[name]), l.errors.slice(0, 3));
    await l.ctx.close();
  }
  if (what === "bunk") for (const [path, address] of [["finished", "/?tour=guard"], ["built", "/?tour=guard&extras=off"], ["live", "/?example=pump-dusk"], ["cabin", "/?tour=cabin"]]) {
    // `built`: the lamps as they were built, without the evening. That is what a live room is compared with.
    // The same room as a world of somebody's own: the finished light belongs to the tour's address only.
    if (only.length && !only.includes(path)) continue;
    const l = await openLevel(address, path === "live" ? { recipe: JSON.parse(readFileSync(join(site, "tour-guard.json"), "utf8")) } : {}), views = path === "cabin" ? { shelf: await l.ev(() => { const k = window.__nswpTest; return [...k.where().slice(0, 2), k.heading() - 25, 0]; }) } : { bunk: from([4.7, 7.3], [4.2, 4.9], -4), wall: from([3.2, 6.6], [4.8, 4.9], -8) };
    const ways = path === "finished" || path === "built" ? { "": {} } : { "room-field": { probes: false, bounce: true }, both: { probes: true, bounce: true }, probes: { probes: true, bounce: false }, neither: { probes: false, bounce: false }, "as-opened": { probes: true, bounce: false, shadows: false } };
    report[path] = { level: await l.ev(() => { const { studio, ...rest } = window.__one.level(); return rest; }) };
    for (const [view, at] of Object.entries(views)) {
      await l.ev((at) => window.__one.look(at), at);
      for (const [name, way] of Object.entries(ways)) {
        const { png, light, state } = await l.ev(async (way) => { const f = window.__forge.theForge(), { rooms, probes } = f.blockout.coatings.shade;
          if ("bounce" in way) { probes.here = way.probes; rooms.enabled = way.shadows !== false; rooms.bounce = way.bounce; if (rooms.running) rooms.warm(f.blockout); await window.__one.wait(6000); }
          // A lamp fails there in the evening: of fourteen moments the brightest, and how dark the darkest was.
          let best = await window.__one.shot(), least = best.light.mean; if (!("bounce" in way)) for (let i = 0; i < 13; i++) { await window.__one.wait(70); const s = await window.__one.shot(); least = Math.min(least, s.light.mean); if (s.light.mean > best.light.mean) best = s; }
          return { ...best, light: { ...best.light, least }, state: { mode: probes.uniforms?.fgProbeEye?.value.w, roomOn: rooms.uniforms.fgRoomOn.value, roomField: rooms.uniforms.fgRoomIndirect.value, fade: rooms.uniforms.fgRoomFade.value } }; }, way);
        const file = [path, name, view].filter(Boolean).join("-"); writeFileSync(join(out, file + ".png"), Buffer.from(png, "base64"));
        report[path][file] = { light, state }; console.log(file, JSON.stringify(report[path][file]));
      }
    }
    console.log(path, JSON.stringify(report[path].level), l.errors.slice(0, 3));
    await l.ctx.close();
  }
  if (what === "table") {
    const first = await openLevel("/?tour=worlds"), ids = only.length ? only : await first.ev(() => window.__nswpTest.controls.view().sections.flatMap(s => s.items).flatMap(i => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []));
    await first.ctx.close();
    const n = (v) => v.toFixed(2), sky = (s, minutes) => { if (!s.atmosphere) return { exposure: 1, sun: s.sun / 100, fill: s.fill / 100 }; const k = resolveSky({ ...s, atmosphere: { ...s.atmosphere, minutes } }, s.climate); return { exposure: k.exposure, sun: k.sunPower, fill: k.fillPower }; };
    for (const id of ids) {
      try {
        const l = await openLevel("/?tour=" + id), at = await l.ev(() => window.__nswpTest.state["forge-tour"]);
        if (at !== id) { await l.ctx.close(); continue; }
        const level = await l.ev(() => window.__one.level()), kinds = await l.ev(() => window.__one.kinds());
        report[id] = { ...level, casts: castsShadows(level.studio), hours: Object.fromEntries([720, 1050, 0].map(m => [clock(m), sky(level.studio, m)])), kinds };
        console.log([id, level.wide + " m", level.lamps + (level.spots ? "+" + level.spots + " spot" : "") + (level.fires ? "+" + level.fires + " fire" : ""), level.path + (level.probes ? " + probes" : ""), ...Object.entries(kinds).map(([k, v]) => `${k} ${v.lamps ? v.lampShadow ? "lamps+shadow" : "lamps" : "no lamps"}${v.bounce ? "+bounce" : ""}`), ...Object.entries(report[id].hours).map(([h, v]) => `${h} ${n(v.sun)}/${n(v.fill)}`)].join(" | "));
        await l.ctx.close();
      } catch (e) { console.log(id, "FAIL", String(e.message).split("\n")[0]); }
    }
  }
  writeFileSync(join(out, what + ".json"), JSON.stringify(report, null, 1));
} finally { await browser.close(); }
