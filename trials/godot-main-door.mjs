// The door to the visitor's main place in a Godot world (docs/plans/the-cyberspace-door.md): the add-on's `NswpGate`
// asks the kit whether its address is the main place (`Nswp.main_door`, the engine script's `mainDoor`), and the one
// that is draws itself as the kit's own worlds draw it: 1.25 times as tall, the warm neon art-deco frame
// (`gate/main-frame.obj`, made from the kit's modelling code) and hyperspace inside (`gate/hyperspace.gdshader`).
// What should hold:
//   A. The Godot example comes up, with no page errors.
//   B. Each door asked the kit whether it is the main place's: the Workshop's answered yes, the Gallery's no.
//   C. Pictures straight on and at an angle, beside the kit's own (trials/main-door.mjs), for a person to judge.
//   D. Placed by the kit (docs/backlog/the-cyberspace-door.md, State 2026-12-15): arrived at through a stand-in
//      client's Airlock that names its main place, the visitor (`NswpVisitor.main_door`) stands that door by itself,
//      drawn as the main door, in view; a real press on the floor before it walks them up, and a real press on it goes
//      to the main place's address (refused and counted). Arrived at with no main place, none. What it costs: the
//      frames drawn in three seconds, with it in view and without it.
// What is real: this checkout's export of the Godot example (`npm run build:godot`), its add-on and its engine script,
// served here over https under its own content rules, and a real Chrome drawing with this machine's graphics card.
// Made up, for A to C: which place is the main place. The example's doors lead to other sites, and an arrival names a main place
// only on its Airlock's own site, so here the page's `NSWP.mainDoor` answers yes for the Workshop's address too. The
// kit's own answer is tested in packages/sdk/test/main-place.test.ts. For D, the client is made up: its Airlock and main
// place on portal.example, named by the page as a world names its clients (`trustedClients` in `NSWP.start`). Sealed: nothing but this machine's own address
// resolves, and every socket is closed.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-main-door.mjs
import { createServer } from "node:https";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, NO_ICE, SEALED, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const CLIENT = "https://portal.example";
const MAIN = { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` };

const DIST = join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const PORT = Number(process.env.PORT ?? 4383);
const WORKSHOP = "https://workshop.bitblocks.network/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".glb": "model/gltf-binary", ".webp": "image/webp" };
const OUT = join(SHOTS, "main-door");
mkdirSync(OUT, { recursive: true });
setTimeout(() => {
  console.error("godot-main-door: out of time (10 minutes)");
  process.exit(2);
}, 10 * 60 * 1000).unref();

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
  if (!ok) fail.push(name);
};
const pictures = [];
// The one stand-in: the page's NSWP answers yes for the Workshop's address as well as the kit's own main place, and
// keeps what each door asked. Everything else NSWP is, it is.
const STAND_IN = `(() => {
  const asked = (window.__mainDoorAsked = []);
  let real;
  Object.defineProperty(window, "NSWP", {
    configurable: true,
    get: () => real,
    set: (v) => {
      real = new Proxy(v, {
        get: (t, k) =>
          k === "mainDoor"
            ? (url) => {
                const yes = url === ${JSON.stringify(WORKSHOP)} || t.mainDoor(url);
                asked.push([url, yes]);
                return yes;
              }
            : t[k],
      });
    },
  });
})();`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 760 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === ORIGIN) return route.continue();
    return route.abort();
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.addInitScript(NO_ICE);
  await ctx.addInitScript(STAND_IN);
  const page = await ctx.newPage();
  const errors = [];
  const sceneError = /SCRIPT ERROR|USER ERROR|SHADER ERROR|Shader compilation failed|Parse Error|Invalid (access|call|get|set)/i;
  page.on("console", (m) => sceneError.test(m.text()) && errors.push(m.text().slice(0, 300)));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const said = () => page.evaluate(() => JSON.parse(window.nswpExample ?? "{}"));
  await page.goto(`${ORIGIN}/`, { timeout: 180000, waitUntil: "domcontentloaded" });
  const up = await until(async () => ((await said()).ready === true ? await said() : null), 180000);
  check("A. the Godot example comes up", !!up, up);
  const asked = await page.evaluate(() => window.__mainDoorAsked);
  const answer = (url) => asked.find(([u]) => u === url)?.[1];
  check("B. the Workshop's door asked the kit and was told it is the main place's", answer(WORKSHOP) === true, asked);
  check("B. the Gallery's door asked the kit and was told it is not", answer("https://gallery.bitblocks.network/") === false, asked);
  // Let the frame settle and the hyperspace move, then the view as the visitor arrives: both doors ahead.
  await page.waitForTimeout(2500);
  const shot = async (name) => {
    const file = join(OUT, `godot-${name}.png`);
    await page.screenshot({ path: file });
    pictures.push(file);
  };
  await shot("straight");
  // At an angle: a real click on the sky to give the game the keys, then walk right a few steps and turn back left
  // with a held key, as a visitor would.
  await page.mouse.click(550, 60);
  await page.keyboard.down("d");
  await page.waitForTimeout(1400);
  await page.keyboard.up("d");
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(500);
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(1200);
  const moved = await said();
  await shot("angle");
  check("C. the visitor moved for the second picture", !!up && (moved.at?.[0] !== up.at?.[0] || moved.yaw !== up.yaw), { from: up?.at, to: moved.at, yaw: moved.yaw });
  check("A. no page errors", errors.length === 0, errors);
  await ctx.close();

  // D. The door placed by the kit: with a main place, and without.
  const frames = async (page) => page.evaluate(() => new Promise((done) => {
    let n = 0;
    const end = performance.now() + 3000;
    const tick = (t) => (t < end ? (n++, requestAnimationFrame(tick)) : done(n));
    requestAnimationFrame(tick);
  }));
  const arrive = async (main) => {
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 760 } });
    const went = [];
    const covered = [];
    await c.exposeFunction("recordDeparture", (mode) => covered.push(mode));
    await c.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === CLIENT && route.request().isNavigationRequest() && !route.request().frame().parentFrame()) went.push(url.origin + url.pathname);
      if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === ORIGIN) return route.continue();
      return route.abort();
    });
    await c.addInitScript(NO_ICE);
    // Someone who chose the casual way here before: a click walks and presses. Left alone, a desk starts the intense way
    // (`VISITOR_DEFAULTS.deskIntense`, 2026-12-18), where a click takes the mouse and a doorway is walked into.
    await c.addInitScript((key) => {
      try {
        localStorage.setItem(key, "0");
      } catch {
        /* a closed-off frame has no storage */
      }
    }, "nswp:fps");
    // The page names the stand-in client, as a world names its own (`trustedClients`): the one change to its start.
    await c.addInitScript((client) => {
      let real;
      Object.defineProperty(window, "NSWP", {
        configurable: true,
        get: () => real,
        set: (v) => {
          real = new Proxy(v, { get: (t, k) => {
            if (k === "start") return (o) => t.start(JSON.stringify({ ...JSON.parse(o || "{}"), trustedClients: [client] }));
            if (k === "main") return (...args) => {
              void window.recordDeparture(JSON.parse(window.nswpExample ?? "{}").door_cover);
              return t.main(...args);
            };
            return t[k];
          }});
        },
      });
    }, CLIENT);
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
    // Godot's own script errors reach only the console ("SCRIPT ERROR", "USER ERROR"): a page error to us.
    p.on("console", (m) => sceneError.test(m.text()) && errs.push(m.text().slice(0, 300)));
    const fragment = core.encodeArrival({ airlock: `${CLIENT}/go/`, ...(main ? { main } : {}) });
    await p.goto(`${ORIGIN}/#nswp=${fragment}`, { timeout: 180000, waitUntil: "domcontentloaded" });
    const read = () => p.evaluate(() => JSON.parse(window.nswpExample ?? "{}"));
    const ready = async () => ((await read()).ready === true ? await read() : null);
    const end = Date.now() + 180000;
    while (!(await ready().catch(() => null)) && Date.now() < end) await p.waitForTimeout(150);
    await p.waitForTimeout(2500);
    return { c, p, went, errs, read, covered };
  };
  {
    const { c, p, went, errs, read, covered } = await arrive(MAIN);
    try {
      // The door stood beside them is not gone through by itself (2026-12-16: the floor under it walked it, so the
      // visitor left for their main place on arriving, and the page under test was an error page).
      check("D. arriving goes nowhere by itself", went.length === 0, went);
      check("D. the guarded arrival revealed the scene", (await read()).door_cover === "world", (await read()).door_cover);
      const d = (await read()).main_door;
      check("D. with a main place, the visitor stands its door by itself, drawn as the main door", !!d && d.url === MAIN.url && d.main === true, d);
      check("D. in view as they arrive", !!d && d.ahead && d.screen[0] > 0 && d.screen[0] < 1100 && d.screen[1] > 0 && d.screen[1] < 760, d);
      results["D. where"] = d?.at ?? null;
      results["D. spots tried"] = (await read()).main_door_tried ?? null;
      results["D. frames in three seconds, the door in view"] = await frames(p);
      {
        const file = join(OUT, "godot-placed.png");
        await p.screenshot({ path: file });
        pictures.push(file);
      }
      if (d) {
        await p.mouse.click(d.front[0], d.front[1]);
        await p.waitForTimeout(3500);
        const near = (await read()).main_door;
        results["D. walked up to it"] = near;
        await p.mouse.click(near.screen[0], near.screen[1]);
        const end = Date.now() + 20000;
        while (!went.length && Date.now() < end) await p.waitForTimeout(250);
        check("D. the scene covered the visitor before handing off once", covered.length === 1 && covered[0] === "leaving", covered);
        check("D. a press on it goes to the main place's address", went[0] === MAIN.url, went);
      }
      check("D. no page errors", errs.length === 0, errs);
    } finally {
      await c.close();
    }
  }
  {
    const { c, p, read } = await arrive(null);
    try {
      check("D. with no main place, no such door", (await read()).main_door === null, (await read()).main_door);
      results["D. frames in three seconds, without it"] = await frames(p);
    } finally {
      await c.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

console.log(JSON.stringify({ results, pictures }, null, 2));
if (fail.length) {
  console.error(`\ngodot-main-door: ${fail.length} failed\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\ngodot-main-door: all ${Object.values(results).filter((r) => r === "ok").length} checks passed`);
