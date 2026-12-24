// While somebody builds in the Forge, the title over a door doesn't light and a press on it opens nothing, with a tool out or with none: a press
// there chooses things. In Explore it lights and shows its world, as everywhere else (trials/door-title.mjs).
//
// The Forge as built, under its own rules, as a guest; real presses of a mouse and of a made-up headset's trigger. The doors are a trial's hall.
//   npm run trial -- trials/forge-door-title.mjs [desk|headset]      (after building the Forge; DIST=<folder>, SHOTS=<folder>)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill, releaseRead } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network";
if (!existsSync(join(dist, "app.js"))) throw new Error("Build the Forge first: node sites/forge/build.mjs");
setTimeout(() => { console.error("forge-door-title: over 4 minutes"); process.exit(2); }, 240000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".css": "text/css" };
let bad = 0;
const check = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, ok || got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
// The page's own engine, for this trial only.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine wasn't found in app.js"); return out; };
const doors = Array.from({ length: 6 }, (_, i) => ({ destination: { url: `https://world-${i}.example/` }, label: `World ${i}`, why: "Here for the trial" }));
const asked = process.argv.slice(2).filter((a) => a === "desk" || a === "headset");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const device of asked.length ? asked : ["desk", "headset"]) {
    const n = (s) => `${device}: ${s}`, errors = [];
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: "block" });
    try {
      await ctx.addInitScript(() => {
        if (window !== top) return;
        localStorage.setItem("kit:seen", "1");
        localStorage.setItem("nswp:fps", "0");
      });
      if (device === "headset") await ctx.addInitScript(`if (window === top) { ${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); }`);
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await ctx.route("**/*", (route) => {
        const u = new URL(route.request().url());
        if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
        if (u.origin !== origin) return route.abort();
        const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
        if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
        const body = readFileSync(file);
        return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened(body.toString("utf8")) : body });
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      const ev = (fn, arg) => page.evaluate(fn, arg);
      const until = async (what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await Promise.resolve(what()).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
      const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.pending; }));
      await page.goto(origin + "/");
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
      await settled();
      if (device === "headset") {
        await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
        const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
        await until(() => enter.isVisible(), 10000);
        const box = await enter.boundingBox();
        if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
        await settled();
        // The other arm hangs: its hand points at the floor, and so has no line of its own.
        await ev(() => window.__xr.controllers.left.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
      }
      if (await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(false)); await settled(); }
      await until(() => ev(() => window.__nswpTest.crossing() === "none"));
      const LABEL = "World 0", title = () => ev((l) => window.__nswpTest.titles().find((x) => x?.label === l) ?? null, LABEL);
      await ev((pages) => window.__nswpTest.standHall({ at: window.__nswpTest.where(), heading: 0, pages }), [{ doors, next: null }]);
      check(n("a door stands there, with a title"), await until(async () => !!(await title())));
      // Two metres from it, looking half-way up to its title.
      const [dx, y, dz] = (await title()).at, stand = async () => {
        const mid = await ev(() => { const s = window.__nswpTest.hall().standing; return s.reduce((a, g) => a + g.at[0], 0) / s.length; });
        const x = dx + Math.sign(mid - dx) * 2;
        await ev(([x, z]) => window.__nswpTest.teleport(x, z), [x, dz]);
        await ev(([a, b]) => window.__nswpTest.face(a, b), [(Math.atan2(x - dx, 0) * 180) / Math.PI, (Math.atan2(y - 1.6, 2) * 90) / Math.PI]);
        await page.waitForTimeout(500);
      };
      const point = async () => {
        const t = await title();
        if (device === "desk") await page.mouse.move(t.screen[0], t.screen[1]);
        else await ev(([at, w, yaw]) => {
          const a = (-yaw * Math.PI) / 180, hand = [0.05, 1.25, -0.25], [x, z] = [at[0] - w[0], at[2] - w[1]];
          const d = [x * Math.cos(a) + z * Math.sin(a) - hand[0], at[1] - hand[1], -x * Math.sin(a) + z * Math.cos(a) - hand[2]];
          const h = Math.atan2(-d[0], -d[2]) / 2, p = Math.atan2(d[1], Math.hypot(d[0], d[2])) / 2, c = window.__xr.controllers.right;
          c.position.set(...hand);
          c.quaternion.set(Math.sin(p) * Math.cos(h), Math.sin(h) * Math.cos(p), -Math.sin(p) * Math.sin(h), Math.cos(p) * Math.cos(h));
        }, [t.at, await ev(() => window.__nswpTest.where()), await ev(() => window.__nswpTest.heading())]);
        await page.waitForTimeout(700);
      };
      const press = async () => {
        if (device === "desk") { const t = await title(); await page.mouse.click(t.screen[0], t.screen[1], { delay: 50 }); }
        else { await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(250); await releaseRead(page, "right"); }
        await page.waitForTimeout(900);
      };
      const seen = async () => ({ ...(await ev(() => { const f = window.__forge.it(); return { playing: f.playing, editing: f.editing, details: !!window.__nswpTest.details(), menu: window.__nswpTest.console?.open }; })), lit: (await title()).lit });
      const shot = (name) => process.env.SHOTS && (mkdirSync(process.env.SHOTS, { recursive: true }), page.screenshot({ path: join(process.env.SHOTS, `forge-door-title-${device}-${name}.png`) }));
      await ev(() => window.__forge.it().setMode("off"));
      await stand(); await point();
      const idle = await seen();
      check(n("building with no tool out, the title doesn't light"), !idle.playing && !idle.editing && !idle.lit, idle);
      await shot("building");
      await ev(() => window.__forge.it().setMode("smooth"));
      await point();
      const tool = await seen();
      check(n("nor with a tool out"), tool.editing && !tool.lit, tool);
      await ev(() => window.__forge.it().setMode("off"));
      await point();
      await press();
      const after = await seen();
      check(n("and a press on it opens nothing"), !after.playing && !after.details, after);
      await ev(() => window.__forge.it().explore(true)); await settled();
      await stand(); await point();
      const exploring = await seen();
      check(n("in Explore it lights"), exploring.playing && exploring.lit, exploring);
      await shot("exploring");
      await press();
      check(n("and a press on it shows its world"), await until(async () => (await seen()).details, 4000), await seen());
      check(n("no page errors"), !errors.length, errors);
    } finally { await ctx.close(); }
  }
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
