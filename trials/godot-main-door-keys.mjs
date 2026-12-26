// A new visitor at a desk walks into the door to their main place, in a Godot world, with the keys (docs/plans/the-cyberspace-door.md).
// trials/godot-main-door.mjs goes through the same door as someone who chose the casual way before, by clicks. Someone
// with no choice kept here starts the intense way (`VISITOR_DEFAULTS.deskIntense`, 2026-12-18): the mouse looks, W walks,
// and a doorway is gone through by walking into it and no other way. What should hold:
//   1. With nothing kept, they move the intense way, and arriving goes nowhere by itself.
//   2. The door the kit stands is there, drawn as the main door, in view as they arrive.
//   3. A real mouse, moved, turns them to it; one real click takes the mouse, and goes through nothing, though the door is
//      what the middle of the view is on.
//   4. A real W, held, walks them into it: the scene covers them once, and they go to the main place's address.
//   5. No page errors, and nothing of Godot's own.
// What is real: this checkout's export of the Godot example (`npm run build:godot`), its add-on and engine script, served
// here over https under its own content rules, and Chrome's own mouse and key events. Made up: the client, whose Airlock and
// main place are on portal.example, named by the page as a world names its clients (`trustedClients` in `NSWP.start`).
// The way out is refused and counted. Sealed: nothing but this machine's own address resolves; every socket is closed.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-main-door-keys.mjs
import { createServer } from "node:https";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, NO_ICE, SEALED, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const CLIENT = "https://portal.example";
const MAIN = { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` };
const [WIDE, HIGH] = [1100, 760];

const DIST = join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const PORT = Number(process.env.PORT ?? 4384);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".glb": "model/gltf-binary", ".webp": "image/webp" };
const OUT = join(SHOTS, "main-door");
mkdirSync(OUT, { recursive: true });
setTimeout(() => {
  console.error("godot-main-door-keys: out of time (6 minutes)");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const tls = join(homedir(), ".config/nswp/dev-https");
const server = await new Promise((ok) => {
  const s = createServer({ key: readFileSync(join(tls, "key.pem")), cert: readFileSync(join(tls, "cert.pem")) }, (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "https://x").pathname));
    let f = join(DIST, path);
    if (!f.startsWith(DIST)) return res.writeHead(404).end();
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { ...siteRules(DIST)(path), "content-type": TYPES[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
  }).listen(PORT, HOST, () => ok(s));
});
const ORIGIN = `https://${HOST}:${server.address().port}`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`godot-main-door-keys: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: WIDE, height: HIGH } });
  const went = [];
  const covered = [];
  await ctx.exposeFunction("recordDeparture", (mode) => void covered.push(mode));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === CLIENT && route.request().isNavigationRequest() && !route.request().frame().parentFrame()) went.push(url.origin + url.pathname);
    if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === ORIGIN) return route.continue();
    return route.abort();
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.addInitScript(NO_ICE);
  // The page names the stand-in client, as a world names its own (`trustedClients`), and says when it hands off.
  await ctx.addInitScript((client) => {
    let real;
    Object.defineProperty(window, "NSWP", {
      configurable: true,
      get: () => real,
      set: (v) => {
        real = new Proxy(v, {
          get: (t, k) => {
            if (k === "start") return (o) => t.start(JSON.stringify({ ...JSON.parse(o || "{}"), trustedClients: [client] }));
            if (k === "main")
              return (...args) => {
                void window.recordDeparture(JSON.parse(window.nswpExample ?? "{}").door_cover);
                return t.main(...args);
              };
            return t[k];
          },
        });
      },
    });
  }, CLIENT);
  const page = await ctx.newPage();
  const errors = [];
  const sceneError = /SCRIPT ERROR|USER ERROR|SHADER ERROR|Shader compilation failed|Parse Error|Invalid (access|call|get|set)/i;
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => sceneError.test(m.text()) && errors.push(m.text().slice(0, 300)));
  const read = () => page.evaluate(() => JSON.parse(window.nswpExample ?? "{}")).catch(() => ({}));

  await page.goto(`${ORIGIN}/#nswp=${core.encodeArrival({ airlock: `${CLIENT}/go/`, main: MAIN })}`, { timeout: 180000, waitUntil: "domcontentloaded" });
  const end = Date.now() + 180000;
  while ((await read()).ready !== true && Date.now() < end) await page.waitForTimeout(150);
  await page.waitForTimeout(2500);

  const start = await read();
  const kept = await page.evaluate(() => localStorage.getItem("nswp:fps"));
  const door = start.main_door;
  check("1. a new visitor, with no choice kept, moves the intense way", start.moving === "intense" && kept === null, { moving: start.moving, kept });
  check("1. arriving goes nowhere by itself", went.length === 0 && start.door_cover === "world", { went, cover: start.door_cover });
  check("2. the kit stands the main place's door", !!door && door.url === MAIN.url && door.main === true, { door, tried: start.main_door_tried });
  check("2. in view as they arrive", !!door && door.ahead && door.screen[0] > 0 && door.screen[0] < WIDE && door.screen[1] > 0 && door.screen[1] < HIGH, door);
  results.where = { door: door?.at ?? null, visitor: start.at ?? null, yaw: start.yaw ?? null };
  await page.screenshot({ path: join(OUT, "godot-keys-arrived.png") });

  if (door) {
    // The mouse turns them, nothing pressed: put first at the far side of the view, for room to turn the other way.
    const speed = Number(start.kit?.lookSpeed) || 0.0022;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const off = (s) => wrap(Math.atan2(-(door.at[0] - s.at[0]), -(door.at[1] - s.at[1])) - s.yaw);
    const within = (v, most) => Math.min(most - 10, Math.max(10, v));
    let x = off(start) > 0 ? WIDE - 20 : 20;
    let y = HIGH / 2;
    await page.mouse.move(x, y);
    let now = await read();
    for (let k = 0; k < 40; k++) {
      await page.waitForTimeout(200);
      now = await read();
      if (!now.at || (Math.abs(off(now)) < 0.02 && Math.abs(now.pitch) < 0.05)) break;
      x = within(x - off(now) / speed, WIDE);
      y = within(y + now.pitch / speed, HIGH);
      await page.mouse.move(x, y, { steps: 4 });
    }
    check("3. the mouse, moved, turns them to the door", !!now.at && Math.abs(off(now)) < 0.05 && went.length === 0, { off: now.at ? off(now) : null, yaw: now.yaw, at: now.at, went });
    await page.screenshot({ path: join(OUT, "godot-keys-turned.png") });

    // One click, as most people start: it takes the mouse, and a door is never gone through by one this way of moving.
    await page.mouse.down();
    await page.mouse.up();
    const locked = Date.now() + 5000;
    while ((await read()).looking !== true && Date.now() < locked) await page.waitForTimeout(100);
    await page.waitForTimeout(800);
    now = await read();
    check("3. one click takes the mouse, and goes nowhere", now.looking === true && went.length === 0 && !now.menu_open, { looking: now.looking, went, menu: now.menu_open });
    // Taking the mouse may turn them a little: noted, not corrected, as nothing should have moved.
    results.turnedByTheClick = now.at ? off(now) : null;

    // W, held until they have gone, for as long as the walk could take and some more.
    const path = [];
    const from = Date.now();
    await page.keyboard.down("w");
    while (!went.length && Date.now() - from < 20000) {
      const s = await read();
      if (s.at) path.push([...s.at, s.yaw]);
      await page.waitForTimeout(150);
    }
    const seconds = (Date.now() - from) / 1000;
    await page.keyboard.up("w");
    await page.waitForTimeout(1500);
    const last = await read();
    results.walk = { seconds, first: path[0] ?? null, last: path.at(-1) ?? null, steps: path.length };
    check("4. W, held, walks them", path.length > 1 && Math.hypot(path.at(-1)[0] - start.at[0], path.at(-1)[1] - start.at[1]) > 0.5, results.walk);
    check("4. into the doorway, and to the main place's address", went[0] === MAIN.url, { went, walk: results.walk, cover: last.door_cover, menu: last.menu_open, looking: last.looking });
    check("4. the scene covered them before handing off, once", covered.length === 1 && covered[0] === "leaving", covered);
  }
  check("5. no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`\ngodot-main-door-keys: ${fail.length} failed\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\ngodot-main-door-keys: all ${Object.values(results).filter((r) => r === "ok").length} checks passed`);
