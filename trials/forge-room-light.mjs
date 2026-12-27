// node trials/forge-room-light.mjs <built Forge> <picture folder> [desk|headset]
// Without a part, run desk then simulated stereo. No real service or relay.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, serveForge, headset } from "./forge-seat-page.mjs";
import { roomScene } from "./forge-room-scene.mjs";

const [dist, out, part] = process.argv.slice(2);
if (!dist || !out || (part && !["desk", "headset"].includes(part)))
  throw Error("Give the built Forge folder, output folder and optionally desk or headset.");

async function pictures(browser, mode) {
  const vr = mode === "headset", folder = join(out, mode), start = Date.now(), errors = [];
  mkdirSync(folder, { recursive: true });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  try {
    if (vr) await headset(ctx);
    await ctx.routeWebSocket(/^wss?:\/\//, socket => socket.close());
    await serveForge(ctx, resolve(dist));
    await ctx.route(origin + "/room-light.json", route => route.fulfill({ json: roomScene() }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("console", m => {
      if (/THREE\.WebGLProgram|shader error|shader failed|GL_INVALID|too many .*samplers|context lost/i.test(m.text()))
        errors.push(m.text().slice(0, 1200));
    });
    page.on("pageerror", e => errors.push(e.message));
    const clean = () => { if (errors.length) throw Error(errors.join("\n")); };
    const frames = async (count = 3) => {
      const before = await page.evaluate(() => window.__nswpTest.framesDrawn());
      await page.waitForFunction(n => window.__nswpTest.framesDrawn() >= n, before + count, { polling: 30 });
      clean();
    };
    async function open(path) {
      await page.goto(origin + "/?" + path, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] && window.__forge.theForge().ready);
      clean();
      await page.evaluate(vr => {
        const t = window.__nswpTest, f = window.__forge.theForge();
        if (t.state["forge-open"]?.from !== "recipe") throw Error("Trial world didn't open");
        const rooms = f.blockout.coatings.shade.rooms;
        if (rooms.enabled) throw Error("Room contrast must start off");
        const render = rooms.render;
        rooms.render = function (...args) {
          const then = performance.now();
          render.apply(this, args);
          window.__roomMax = Math.max(window.__roomMax || 0, performance.now() - then);
        };
        f.blockout.atmosphere.shadowsHere = !vr;
        if (vr) {
          window.__xr.position.set(0, 1.6, 0);
          t.controls.run("vr");
        }
      }, vr);
      if (vr) await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await page.evaluate(() => {
        const f = window.__forge.theForge();
        if (!f.playing) f.explore(true);
        window.__nswpTest.console.setOpen(false);
      });
      await page.waitForFunction(() => {
        const f = window.__forge.theForge();
        return f.playing && !f.view.active && f.ready && !f.settling;
      });
    }
    async function pair(name, x, z, yaw, pitch, floor = .1, minutes) {
      await page.evaluate(({ x, z, yaw, pitch, floor, minutes, vr }) => {
        const t = window.__nswpTest, f = window.__forge.theForge(), b = f.blockout;
        if (minutes !== undefined) {
          // Only the disposable test layout. Keep the sun shot free of lamp fill.
          const lights = b.state.lights.map((l, i) => i === 2 ? { ...l, power: minutes === 0 ? 33 : 0 } : l);
          b.apply({ ...b.state, lights, atmosphere: { ...b.state.atmosphere, minutes } });
        }
        f.groundOffset = floor;
        t.teleport(x, z);
        t.face(yaw, vr ? 0 : pitch);
        if (vr) window.__xr.quaternion.set(Math.sin(pitch*Math.PI/360), 0, 0, Math.cos(pitch*Math.PI/360));
      }, { x, z, yaw, pitch, floor, minutes, vr });
      // Give the four nearest bulbs time to fade between owners in the bunker.
      await frames(name === "09-guard" || name === "10-corridor" ? 24 : 3);
      for (const on of [false, true]) {
        await page.evaluate(on => {
          const r = window.__forge.theForge().blockout.coatings.shade.rooms;
          window.__roomMax = 0;
          window.__roomStart = performance.now();
          if (r.enabled !== on && !window.__nswpTest.controls.run("fg-access-room-contrast"))
            throw Error("Missing room switch");
        }, on);
        await page.waitForFunction(on => {
          const r = window.__forge.theForge().blockout.coatings.shade.rooms;
          if (r.failed) throw Error("Room light worker failed");
          if (on && r.ready) window.__roomWait = performance.now() - window.__roomStart;
          return r.enabled === on && r.ready === on;
        }, on, { polling: 25 });
        await frames();
        const state = await page.evaluate(() => {
          const f = window.__forge.theForge(), b = f.blockout;
          const r = b.coatings.shade.rooms;
          return { eye: f.localEye.toArray(), sun: r.enabled && r.uniforms.fgRoomDay.value,
            controllerMaxMs: window.__roomMax, readyMs: r.enabled ? window.__roomWait : 0,
            shadows: b.atmosphere.shadowsDrawn(), programs: f.renderer.info.programs.length };
        });
        if (Math.hypot(state.eye[0]-x, state.eye[2]-z) > .2 || Math.abs(state.eye[1]-floor-1.6) > .45)
          throw Error(name + " missed its viewpoint " + state.eye);
        if (on && (minutes === 720 || minutes === 960) && !state.sun) throw Error("Missing solar map");
        if (on && minutes === 0 && state.sun) throw Error("Unexpected night sun");
        if (on && minutes === 720 && state.shadows === vr) throw Error("Check outdoor shadow setting");
        const file = name + (on ? "-on" : "-off");
        await page.screenshot({ path: join(folder, file + ".png"), ...(vr ? {} : { clip: { x: 150, y: 110, width: 1130, height: 740 } }) });
        clean();
        console.log(mode, file, state);
      }
    }
    await open("recipe=/room-light.json");
    await pair("01-noon", 1.85, 1.85, 24, -14, .1, 720);
    await pair("02-afternoon", 1.85, 1.85, 24, -14, .1, 960);
    await pair("03-outside", 1, 9, 6, 0, 0);
    await pair("04-night", 1.85, 1.85, 24, -14, .1, 0);
    await pair("05-lamp", 7.4, 1.9, -48, -15);
    await pair("06-other-side", 16.6, 1.9, 48, -15);
    await pair("07-upstairs", -8.2, 1.9, 30, -20, 3.5);
    await pair("08-cellar", -8.2, 1.9, 30, -20);
    await open("example=bunker");
    await pair("09-guard", 4, 6.7, -24, -3, 0);
    await pair("10-corridor", 0, 2.7, 0, -4, 0);
    await open("recipe=/pump-dusk.json");
    await pair("11-pump", 0, -4.5, 24, -6, 4.1);
    clean();
    const seconds = (Date.now()-start)/1000;
    console.log(mode, "complete in", seconds, "seconds");
    if (seconds >= 60) throw Error(mode + " exceeded one minute");
  } finally { await ctx.close(); }
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const mode of part ? [part] : ["desk", "headset"]) await pictures(browser, mode);
} finally { await browser.close(); }
