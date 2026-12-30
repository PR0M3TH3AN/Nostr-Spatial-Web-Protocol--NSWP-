// The finished light of our worlds (sites/forge/places) in pictures: each place with it and with the live lamps, from the same spot, and
// the guard quarters beside them, which are the measure. No server, no login, nothing leaves this machine. After a build with --quest-tour:
//   node trials/forge-finished-light.mjs <dist> <out> [level …]      WAYS=now,live
// Fails where a world that has a file doesn't draw with it, or a shader is refused.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";

const [site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/finished-light"), ...only] = process.argv.slice(2), ways = (process.env.WAYS ?? "now,live").split(",");
/** Where to stand and what to look at, x and z; the floor's height; how far to look down. */
const at = (from, to, floor = .1, pitch = -5) => ({ from, floor, yaw: Math.atan2(from[0] - to[0], from[1] - to[1]) * 180 / Math.PI, pitch });
const levels = {
  guard: { room: at([4.4, 7.2], [2.6, 5.4], 0), bunk: at([4.7, 7.3], [4.2, 4.9], 0, -4), locker: at([-2.2, 2.4], [-8, -3], 0), lower: at([-2.4, 2.2], [-8, -3], -3) },
  cabin: { lounge: at([-.4, -.7], [-3.6, -3.8]), study: at([1.6, -.8], [4, -3.8]), doorway: at([-2.6, -1.6], [3, -2.5]), bedroom: at([.3, -.8], [-3.6, -4], 3.1), cellar: at([.3, -.8], [-3.6, -4], -2.9), outside: at([-1, 6], [-.6, 0], 0, 0) },
  lantern: { taproom: at([2.8, 3.4], [-2, -2.5]), bar: at([1.6, -2], [-3, 2]), snug: at([5, 2.8], [9, -2]), guest: at([10.2, 3], [5, -2], 3.1), cellar: at([10.2, 3], [5, -2], -2.9), outside: at([-1.5, 10.5], [0, 4.5], 0, 0) },
  highlands: { hall: at([9, -11], [4.5, -15], 4.5), tower: at([13, -12.6], [10.2, -15.6], 4.5), store: at([17, -8.6], [13, -11.6], 4.5), outside: at([4, -4], [6.4, -10.5], 4.5, 0) },
};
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
    void c.convertToBlob({ type: "image/png" }).then((b) => b.arrayBuffer()).then((b) => { const a = new Uint8Array(b); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
      done({ png: btoa(s), tones: [.05, .25, .5, .75, .95].map((q) => Math.round(tones[Math.floor(q * tones.length)])) }); });
  };
});
for (const [level, views] of Object.entries(levels)) {
  if (only.length && !only.includes(level)) continue;
  for (const way of level === "guard" ? ["now"] : ways) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } }), errors = [], said = [], name = `${level}-${way}`;
    try {
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await serveForge(ctx, resolve(site));
      await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
      const page = await ctx.newPage(), began = Date.now();
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { const t = m.text(); if (/finished light/.test(t)) said.push(t); if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(t)) errors.push(t.slice(0, 900)); });
      await page.goto(`${origin}/?tour=${level}${way === "live" ? "&light=old" : ""}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready, undefined, { timeout: 90000 });
      const row = report[name] = { ready: Date.now() - began };
      const rest = async () => { for (let calm = 0, t = 0; calm < 3 && t < 60; t++) { await page.waitForTimeout(400); calm = await page.evaluate(() => { const f = window.__forge.theForge(), b = f.blockout, s = b.coatings.shade; return f.ready && !f.switching && !b.settling && s.programs.settled && !(s.rooms.running && !s.rooms.ready); }) ? calm + 1 : 0; } };
      await rest();
      Object.assign(row, await page.evaluate(() => { const b = window.__forge.theForge().blockout, p = b.coatings.shade.rooms.place; return { finished: p.ready, why: p.why, rooms: p.shown?.book.rooms.length, chipMB: +(p.bytes / 1048576).toFixed(1), lamps: b.lampTotal, live: b.lights.filter((l) => l.intensity > 0).length }; }));
      if (way === "now" && !row.finished || errors.length) bad++;
      row.views = {};
      for (const [view, { from, floor, yaw, pitch }] of Object.entries(views)) {
        await page.evaluate(async ([from, floor, yaw, pitch]) => {
          const f = window.__forge.theForge(), kit = window.__nswpTest;
          f.groundOffset = floor; kit.teleport(...from); kit.face(yaw, pitch);
          await new Promise((r) => setTimeout(r, 500));
        }, [from, floor, yaw, pitch]);
        await rest();
        const { png, tones } = await page.evaluate(shot), file = join(out, `${name}-${view}.png`);
        writeFileSync(file, Buffer.from(png, "base64"));
        row.views[view] = { tones: tones.join("/"), eye: await page.evaluate(() => window.__forge.theForge().localEye.toArray().map((v) => +v.toFixed(2)).join()) };
      }
      // One room's picture is taken away: that room has the live lamps again, and the others stay as they are.
      if (way === "now" && level === "cabin" && await page.evaluate(() => "leave" in window.__forge.theForge().blockout.coatings.shade.rooms.place)) for (const view of ["study", "lounge", "doorway"]) {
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
