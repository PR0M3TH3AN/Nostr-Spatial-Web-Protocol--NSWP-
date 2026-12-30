// The finished light of our worlds (sites/forge/places) in pictures: each place with it and with the live lamps, from the same spot, and
// the guard quarters beside them, which are the measure. No server, no login, nothing leaves this machine. After a build with --quest-tour:
//   node trials/forge-finished-light.mjs <dist> <out> [level …]      WAYS=now,live   VIEWS=parts of views' names   LATE=1
// Fails where a world that has a file doesn't draw with it, a shader is refused, or the outside of a house is far darker than the live light
// has it by day: every house is seen from its four sides, from the nearest spot where one can stand. `LATE=1`: the light's file comes after 12 s, and pictures show how it takes its place.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";

const [site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/finished-light"), ...only] = process.argv.slice(2), ways = (process.env.WAYS ?? "now,live").split(","), wanted = (process.env.VIEWS ?? "").split(",").filter(Boolean), late = process.env.LATE === "1";
/** Where to stand and what to look at, x and z; the floor's height; how far to look down. */
const at = (from, to, floor = .1, pitch = -5) => ({ from, floor, yaw: Math.atan2(from[0] - to[0], from[1] - to[1]) * 180 / Math.PI, pitch });
/** Eyes at `eye`, half a meter or so from a small thing at `thing`: x, height, z. */
const near = (eye, thing) => ({ ...at([eye[0], eye[2]], [thing[0], thing[2]], eye[1] - 1.6), pitch: Math.atan2(thing[1] - eye[1], Math.hypot(thing[0] - eye[0], thing[2] - eye[2])) * 180 / Math.PI });
/** A house from its four sides: its middle, half its width and depth, the ground's height and how far off one stands. */
const around = ([x, z], [w, d], floor, off) => ({ "side-south": at([x, z + d + off], [x, z], floor, 2), "side-north": at([x, z - d - off], [x, z], floor, 2), "side-east": at([x + w + off, z], [x, z], floor, 2), "side-west": at([x - w - off, z], [x, z], floor, 2) });
const levels = {
  "pump-house": { hall: at([-2.9,-3.8], [1,-9.1], 4.1), gate: at([0,-8.9], [0,-3.1], 4.1), ...around([0,-6.75], [4,3.75], 4, 5) },
  "cabin-cuts": { niche: at([-.3,-.9], [-4.6,-3.7]), study: at([1.7,-.85], [4.7,-4]), return: at([-4.1,-2.4], [2.7,-2.5]), ...around([0,-2.5], [5,2.5], 0, 6) },
  bunker: {
    0: at([-1.9,7], [2,4.5], 0), 1: at([3.15,4.7], [7,7.5], 0), 2: at([0,2], [0,-9], 0),
    3: at([2,1.6], [6.8,-1.8], 0), 4: at([-2.2,2.4], [-8,-3], 0), 5: at([-3,-6.8], [-6.8,-10.5], 0), 6: at([2.3,-5.5], [12,-11], 0),
    7: at([0,-23], [0,-17], -3, 20), 8: at([2.5,-21.6], [12,-23], -3), 9: at([5.6,-24.4], [8.4,-27.6], -3),
    10: at([5.2,-20.4], [9.8,-17], -3), 11: at([14,-23.4], [15.8,-17], -3, 10), 12: at([15,-11.6], [15,-16], 0),
    ...around([3.5,-10], [13,18], 0, 6)
  },
  guard: { room: at([4.4, 7.2], [2.6, 5.4], 0), bunk: at([4.7, 7.3], [4.2, 4.9], 0, -4), locker: at([-2.2, 2.4], [-8, -3], 0), lower: at([-2.4, 2.2], [-8, -3], -3), steps: at([-4.6, -.6], [-6.4, -3.6], -3),
    7: at([0, -23], [0, -17], -3), 8: at([2.5, -21.6], [12, -23], -3), 9: at([5.6, -24.4], [8.4, -27.6], -3), 10: at([5.2, -20.4], [9.8, -17], -3), 11: at([14, -23.4], [15.8, -17], -3), ...around([2, -6], [12, 15], 0, 6) },
  cabin: { lounge: at([-.4, -.7], [-3.6, -3.8]), study: at([1.6, -.8], [4, -3.8]), doorway: at([-2.6, -1.6], [3, -2.5]), bedroom: at([.3, -.8], [-3.6, -4], 3.1), cellar: at([.3, -.8], [-3.6, -4], -2.9), outside: at([-1, 6], [-.6, 0], 0, 0), stairs: at([1.6, .2], [-2.4, -3.6], .1, -12),
    "near-books": near([4.05, 1.7, -2.1], [4.5, 1.5, -2.2]), "near-shelf": near([4.1, 1.7, -2.6], [4.5, 1.35, -2.5]), "near-lamp": near([2.6, 1.7, -2.6], [2.53, 1.0, -2.73]), "near-picture": near([4.33, 1.7, -3.35], [4.78, 1.67, -3.51]), ...around([0, -2.5], [5, 2.5], 0, 6) },
  lantern: { taproom: at([2.8, 3.4], [-2, -2.5]), bar: at([1.6, -2], [-3, 2]), snug: at([5, 2.8], [9, -2]), guest: at([10.2, 3], [5, -2], 3.1), cellar: at([10.2, 3], [5, -2], -2.9), outside: at([-1.5, 10.5], [0, 4.5], 0, 0),
    "near-lantern": near([2.42, 1.72, 2.3], [2.17, 1.3, 2.08]), "near-cap": near([2.17, 1.72, 2.5], [2.17, 1.42, 2.08]), "near-bar": near([1.7, 1.72, -.95], [1.6, 1.2, -1.4]), ...around([3.5, 0], [7.5, 4.5], 0, 6) },
  highlands: { hall: at([9, -11], [4.5, -15], 4.5), tower: at([13, -12.6], [10.2, -15.6], 4.5), store: at([17, -8.6], [13, -11.6], 4.5), outside: at([4, -4], [6.4, -10.5], 4.5, 0), front: at([12, -2.5], [14.6, -8], 4, 0), ...around([10.5, -12], [7, 4], 4, 6) },
};
// Straight at the closed leaf, beyond its 2.7 m opening range. The whole facade can pass while the door fails.
levels.lantern.leaf = near([0, 1.6, 8], [0, 1.3, 4.44]);
levels.cabin.leaf = near([-2, 1.6, 3.5], [-2, 1.3, -.06]);
/** A room from two of its corners, its lowest and highest x and z as the light's file has them. */
const across = (name, [x0, z0, x1, z1], floor, inset = .9) => ({ [name]: at([x0 + inset, z1 - inset], [x1 - inset, z0 + inset], floor), [name + "-back"]: at([x1 - inset, z0 + inset], [x0 + inset, z1 - inset], floor) });
Object.assign(levels, {
  arches: across("hall", [-5, -4, 5, 4], 0),
  daylight: { ...across("room", [-3, -3, 3, 3], .1), ...around([0, 0], [3, 3], 0, 6),
    "window-am": at([2.3, 2.4], [0, -1.5], .1, -10), "window-pm": at([2.3, 2.4], [0, -1.5], .1, -10) },
  weather: { ...across("left", [-5, -5, 1, 0], .1), ...across("right", [1, -5, 5, 0], .1), ...around([0, -2.5], [5, 2.5], 0, 6) },
  ferry: { ...across("room", [-4.5, -14.5, 4.5, -5.5], 4), ...across("shed", [101.1, -206.9, 106.9, -201.1], 102.8), ...around([0, -10], [4.5, 4.5], 4, 6) },
  "pump-dusk": { ...across("hall", [-4, -10.5, 4, -3], 4.1), ...around([0, -6.75], [4, 3.75], 4, 5) },
  orchard: { ...across("cottage", [-5.4, -15.5, 5.4, -7.5], 4.8), ...around([0, -11.5], [5.4, 4], 4.8, 6) },
  "lantern-tarn": { ...across("tower", [-34.5, 51, -26.5, 58], 5.25), ...across("west", [-63.9, 48.4, -56.6, 54.9], 5.45), ...across("shed", [-31.5, 63.5, -25.5, 68.5], 5.55), ...around([-30.5, 54.5], [4, 3.5], 5.25, 6) },
  bellwater640: {
    hall: at([4.3,-11.3], [8.5,-14.5], 4.5),
    street: at([121,5], [125,8], 4.4), between: at([128,1], [133,6], 4.4),
    opposite: at([131,5], [135,8], 4.4), tower: at([298,4], [302,7], 4.4),
    last: at([298,17], [302,20], 4.4), return: at([4.3,-11.3], [8.5,-14.5], 4.5),
  },
  bellwater: { ...across("hall", [3.5, -15.5, 9.5, -10.5], 4.45), ...across("tower", [9.6, -16, 13.6, -12], 4.45), ...across("store", [12.5, -12, 17.5, -8], 4.45),
    ...across("street-1", [20.5, -3.1, 25.95, 1.8], 4.3), ...across("street-last", [86.2, 11.3, 91.65, 16.2], 4.3), ...around([10.5, -12], [7, 4], 4.4, 6) },
});
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] }), report = {};
let bad = 0;
/** In the page: the next whole picture of the world, without the page's bars, as it is drawn. */
const shot = () => new Promise((done, fail) => {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no picture")); }, 30000);
  r.render = function (scene, camera) {
    draw.call(this, scene, camera);
    if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return;
    r.render = draw; clearTimeout(late);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(4 * w * h), up = new Uint8ClampedArray(4 * w * h), tones = [];
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (let y = 0; y < h; y++) up.set(d.subarray(4 * w * (h - 1 - y), 4 * w * (h - y)), 4 * w * y);
    for (let i = 0; i < d.length; i += 68) tones.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]);
    tones.sort((a, b) => a - b);
    const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0);
    // How bright it is, in squares of 40 points: the average of each.
    const side = 40, wide = Math.floor(w / side), high = Math.floor(h / side), squares = new Array(wide * high).fill(0);
    for (let y = 0; y < high * side; y++) for (let x = 0; x < wide * side; x++) { const k = 4 * (y * w + x); squares[Math.floor(y / side) * wide + Math.floor(x / side)] += (.2126 * up[k] + .7152 * up[k + 1] + .0722 * up[k + 2]) / side ** 2; }
    void c.convertToBlob({ type: "image/png" }).then((b) => b.arrayBuffer()).then((b) => { const a = new Uint8Array(b); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
      done({ png: btoa(s), squares: squares.map(Math.round), tones: [.05, .25, .5, .75, .95].map((q) => Math.round(tones[Math.floor(q * tones.length)])) }); });
  };
});
for (const [level, views] of Object.entries(levels)) {
  if (only.length && !only.includes(level)) continue;
  const seen = {}, stood = {};
  for (const way of ways) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } }), errors = [], said = [], name = `${level}-${way}`;
    try {
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await serveForge(ctx, resolve(site));
      await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
      if (late) await ctx.route(/\/places\/.*\.light$/, async (route) => { await new Promise((go) => setTimeout(go, 12000)); await route.fallback(); });
      const page = await ctx.newPage(), began = Date.now();
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { const t = m.text(); if (/finished light/.test(t)) said.push(t); if (m.type()==="error" || /THREE\.WebGLProgram|shader error|GL_INVALID/i.test(t)) errors.push(t.slice(0, 900)); });
      await page.goto(`${origin}/?tour=${level}${way === "live" ? "&light=old" : ""}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready, undefined, { timeout: 90000 });
      const row = report[name] = { ready: Date.now() - began };
      const rest = async () => { for (let calm = 0, t = 0; calm < 3 && t < 60; t++) { await page.waitForTimeout(400); calm = await page.evaluate(() => { const f = window.__forge.theForge(), b = f.blockout, s = b.coatings.shade; return f.ready && !f.switching && !b.settling && s.programs.settled && !(s.rooms.running && !s.rooms.ready); }) ? calm + 1 : 0; } };
      if (late) {
        const { from, floor, yaw, pitch } = Object.values(views)[0], told = [];
        await page.evaluate(([from, floor, yaw, pitch]) => { const f = window.__forge.theForge(); f.groundOffset = floor; window.__nswpTest.teleport(...from); window.__nswpTest.face(yaw, pitch); }, [from, floor, yaw, pitch]);
        for (let i = 0, after = 0; i < 90 && after < 6; i++) {
          const { png, tones } = await page.evaluate(shot), now = await page.evaluate(() => { const b = window.__forge.theForge().blockout, { place, uniforms } = b.coatings.shade.rooms; return { ready: place.ready, coming: place.coming, lamps: +place.live.toFixed(2), up: +uniforms.fgRoomFade.value.toFixed(2), why: place.why }; });
          if (now.coming || now.ready || !i) { writeFileSync(join(out, `${name}-late-${String(i).padStart(2, "0")}.png`), Buffer.from(png, "base64")); told.push({ ms: Date.now() - began, ...now, tones: tones.join("/") }); }
          if (now.ready && now.up === 1) after++;
          await page.waitForTimeout(60);
        }
        row.late = told;
      }
      await rest();
      Object.assign(row, await page.evaluate(() => { const b = window.__forge.theForge().blockout, p = b.coatings.shade.rooms.place; return { finished: p.ready, why: p.why, rooms: p.shown?.book.rooms.length, chipMB: +(p.bytes / 1048576).toFixed(1), lamps: b.lampTotal, live: b.lights.filter((l) => l.intensity > 0).length }; }));
      if (way === "now" && !row.finished || errors.length) bad++;
      row.views = {};
      for (const [view, { from, floor, yaw, pitch }] of Object.entries(views)) {
        if (wanted.length && !wanted.some((w) => /^\d+$/.test(w) ? w === view : view.includes(w))) continue;
        // Water, a rock or a steep slope keeps one off some spots beside a house: the next one along that side is taken, for either light the same.
        stood[view] ??= await page.evaluate(async ([from, floor, yaw, pitch, side]) => {
          const f = window.__forge.theForge(), kit = window.__nswpTest, a = yaw * Math.PI / 180, back = [Math.sin(a), Math.cos(a)];
          for (const [off, along] of side ? [[0, 0], [-2, 0], [2, 0], [0, 4], [0, -4], [-3.5, 0], [-2, 4], [-2, -4], [4, 0], [6, 3], [-4.5, 0], [-4.5, 4], [-4.5, -4], [-5.2, 6], [-5.2, -6]] : [[0, 0]]) {
            const x = from[0] + off * back[0] + along * back[1], z = from[1] + off * back[1] - along * back[0];
            f.groundOffset = floor; kit.teleport(x, z); kit.face(yaw, pitch);
            await new Promise((r) => setTimeout(r, 500));
            // On a steep slope one stands for a moment and is then set back: it has to hold.
            if (side) await new Promise((r) => setTimeout(r, 900));
            const eye = f.localEye;
            if (!side) return { from: [x, z], floor };
            // Not under water, nor down in a ditch.
            if (Math.hypot(eye.x - x, eye.z - z) < .5 && eye.y > floor + 1) return { from: [x, z], floor };
          }
          return { from, floor, nowhere: true };
        }, [from, floor, yaw, pitch, view.startsWith("side")]);
        if (stood[view].nowhere) { (row.nowhere ??= []).push(view); continue; }
        await page.evaluate(async ([from, floor, yaw, pitch]) => {
          const f = window.__forge.theForge(), kit = window.__nswpTest;
          // While the ground still comes in, a step may be refused, and one stands a little high: until it holds.
          for (let i = 0, y = NaN; i < 8; i++) {
            f.groundOffset = floor; kit.teleport(...from); kit.face(yaw, pitch);
            await new Promise((r) => setTimeout(r, 500));
            const eye = f.localEye, held = Math.hypot(eye.x - from[0], eye.z - from[1]) < .5 && Math.abs(eye.y - y) < .02;
            y = eye.y;
            if (held) break;
          }
        }, [stood[view].from, stood[view].floor, yaw, pitch]);
        await rest();
        if (level === "daylight" && view.startsWith("window-")) {
          const hour = view.endsWith("pm") ? "3:30 pm" : "8:30 am";
          if (hour === "3:30 pm") await page.evaluate(() => window.__nswpTest.controls.run("fg-window-switch"));
          await page.waitForFunction(([hour, finished]) => {
            const row = window.__nswpTest.controls.view().sections.flatMap(s => s.items).find(i => i.id === "fg-window-hour");
            const p = window.__forge.theForge().blockout.coatings.shade.rooms.place;
            return (typeof row?.label === "function" ? row.label() : row?.label) === hour &&
              (finished ? p.ready && p.mood === (hour === "3:30 pm" ? "afternoon" : "built") : !p.ready);
          }, [hour, way === "now"], { timeout: 15000 });
          await rest();
        }
        // Two pictures from two places say nothing about their light.
        const eye = await page.evaluate(() => window.__forge.theForge().localEye.toArray()), first = stood[view].eye ??= eye;
        if (Math.hypot(eye[0] - stood[view].from[0], eye[2] - stood[view].from[1]) > .5 || Math.hypot(...eye.map((v, k) => v - first[k])) > .3) { bad++; (row.moved ??= []).push(view); }
        const { png, tones, squares } = await page.evaluate(shot), file = join(out, `${name}-${view}.png`);
        writeFileSync(file, Buffer.from(png, "base64"));
        // From outside, by day, a house has at least half of what the live lamps, the sun and the sky give it. A square that is dark in both says nothing.
        // At dusk it is no measure: there the live lamps shine through the walls onto the ground outside.
        (seen[view] ??= {})[way] = squares;
        const { now, live } = seen[view];
        if (view === "leaf" && now && live) {
          // Middle four by four squares in the 1280 x 800 view, clear of the jambs.
          const mean = a => a.filter((_, i) => i % 32 >= 14 && i % 32 < 18 && i >= 8*32 && i < 12*32)
            .reduce((sum, v) => sum + v, 0) / 16;
          row.door = { now: mean(now), live: mean(live) };
          if (!row.door.live || row.door.now < .75 * row.door.live || row.door.now > 1.3 * row.door.live) bad++;
        }
        if (/side|outside|front/.test(view) && now && live && squares.slice().sort((a, b) => a - b)[squares.length >> 1] > 40) {
          const dark = live.filter((v, i) => v > 24 && now[i] < .55 * v).length;
          (row.darker ??= {})[view] = dark;
          if (dark > 6) bad++;
        }
        row.views[view] = { tones: tones.join("/"), eye: await page.evaluate(() => window.__forge.theForge().localEye.toArray().map((v) => +v.toFixed(2)).join()),
          open: await page.evaluate(() => window.__forge.theForge().blockout.doors.map((d) => +d.offset.toFixed(2)).join()) };
      }
      // One room's picture is taken away: that room has the live lamps again, and the others stay as they are.
      if (way === "now" && level === "cabin" && !wanted.length && await page.evaluate(() => "leave" in window.__forge.theForge().blockout.coatings.shade.rooms.place)) for (const view of ["study", "lounge", "doorway"]) {
        const { from, floor, yaw, pitch } = views[view];
        await page.evaluate(async ([from, floor, yaw, pitch]) => {
          const f = window.__forge.theForge(), { place } = f.blockout.coatings.shade.rooms, kit = window.__nswpTest;
          if (!place.left) place.leave(place.shown.book.rooms.findIndex((r) => r.min[0] >= .9 && r.min[1] < 1 && !r.around));
          f.groundOffset = floor; kit.teleport(...from); kit.face(yaw, pitch);
          await new Promise((r) => setTimeout(r, 900));
        }, [from, floor, yaw, pitch]);
        const { png, tones } = await page.evaluate(shot);
        writeFileSync(join(out, `${name}-${view}-left.png`), Buffer.from(png, "base64"));
        row.views[view + "-left"] = { tones: tones.join("/"), why: await page.evaluate(() => window.__forge.theForge().blockout.coatings.shade.rooms.place.why) };
      }
      row.errors = errors.slice(0, 3); row.said = said;
    } catch (e) { bad++; report[name] = { ...report[name], failed: e.message.slice(0, 400), errors: errors.slice(0, 3) }; }
    console.log(name, JSON.stringify(report[name]));
    await ctx.close();
  }
}
writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1));
await browser.close();
process.exit(bad ? 1 : 0);
