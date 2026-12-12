// The door to the visitor's main place in a Godot world (docs/plans/the-cyberspace-door.md): the add-on's `NswpGate`
// asks the kit whether its address is the main place (`Nswp.main_door`, the engine script's `mainDoor`), and the one
// that is draws itself as the kit's own worlds draw it: 1.25 times as tall, the warm neon art-deco frame
// (`gate/main-frame.obj`, made from the kit's modelling code) and hyperspace inside (`gate/hyperspace.gdshader`).
// What should hold:
//   A. The Godot example comes up, with no page errors.
//   B. Each door asked the kit whether it is the main place's: the Workshop's answered yes, the Gallery's no.
//   C. Pictures straight on and at an angle, beside the kit's own (trials/main-door.mjs), for a person to judge.
// What is real: this checkout's export of the Godot example (`npm run build:godot`), its add-on and its engine script,
// served here over https under its own content rules, and a real Chrome drawing with this machine's graphics card.
// Made up: which place is the main place. The example's doors lead to other sites, and an arrival names a main place
// only on its Airlock's own site, so here the page's `NSWP.mainDoor` answers yes for the Workshop's address too. The
// kit's own answer is tested in packages/sdk/test/main-place.test.ts. Sealed: nothing but this machine's own address
// resolves, and every socket is closed.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-main-door.mjs
import { createServer } from "node:https";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, NO_ICE, SEALED, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const PORT = Number(process.env.PORT ?? 4383);
const ORIGIN = `https://${HOST}:${PORT}`;
const WORKSHOP = "https://workshop.bitblocks.network/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".glb": "model/gltf-binary", ".webp": "image/webp" };
const OUT = join(SHOTS, "main-door");
mkdirSync(OUT, { recursive: true });
setTimeout(() => {
  console.error("godot-main-door: out of time (5 minutes)");
  process.exit(2);
}, 5 * 60 * 1000).unref();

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
