// The client's bar in the colours of the world it shows (protocol/02-doors.md, "A client that keeps the screen";
// docs/backlog/client-bar-in-the-worlds-colours.md). The stand-in client (trials/stand-in-client/main.ts, the kit's
// own portBelow and mountMenu, as BitPortal's shell has them) frames this checkout's Gallery, whose accent is its
// blue, and draws the menu over it. Every `look` word the world says up is kept in the client's page as it arrives.
//
// - The Gallery says its four colours, and nothing else, once it is up.
// - The client's bar and menu are drawn in them: its controls' look, and the colour its menu is painted with.
// - A page that says no colours comes up in the frame: the client's own come back once it has had its time.
// - The Gallery again: its blue again.
// Pictures of the menu in the Gallery's colours and in the client's own go to SHOTS.
//
//   npm run build && npm run trial -- trials/world-colours-above.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

setTimeout(() => {
  console.error("world-colours-above: out of time (4 minutes)");
  process.exit(2);
}, 240_000).unref();

const WORLD = `https://${HOST}:4396`;
const CLIENT = `https://${HOST}:4397`;
const DIST = join(NSWP, "sites", "gallery", "dist");
const BLUE = "#4cc9f0";
const OWN = "#ffb65c";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "world-colours-above");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`world-colours-above: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;
// A place that says nothing of its colours, nor of the menu: a plain page at the world's address.
const plainPage = `<!doctype html><meta charset="utf-8"><title>plain</title><body style="background:#223;color:#fff">A plain page.</body>`;
const rules = siteRules(DIST, { "https://portal.bitblocks.network": CLIENT });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 760 } }) });
    const elsewhere = new Set();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return fulfill(route, { status: 200, contentType: url.pathname === "/app.js" ? TYPES[".js"] : TYPES[".html"], body: url.pathname === "/app.js" ? clientJs : clientPage });
      // The Gallery's own asks of its signer's frame (BitLogin's) and of its room's ICE servers are refused here, as in
      // menu-client.mjs: the world comes up alone. Anything else asked for is counted, and refused too.
      if (url.origin === "https://bitlogin.network" || url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return route.abort();
      if (url.origin !== WORLD) return elsewhere.add(url.origin), route.abort();
      if (url.pathname === "/plain.html") return fulfill(route, { status: 200, contentType: TYPES[".html"], headers: rules("/"), body: plainPage });
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
    });
    // No relay answers: the world comes up alone. Sockets are refused by the resolver rules, never routed.
    await ctx.addInitScript(([world, client]) => {
      if (location.origin === client) {
        window.__looks = [];
        addEventListener("message", (e) => {
          if (e.origin === world && e.data?.nswp === "look") window.__looks.push(e.data);
        });
      }
    }, [WORLD, CLIENT]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused to (load|execute|frame)/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(`${CLIENT}/`, { timeout: 60000 });
    const accent = () => page.evaluate(() => window.__client?.controls.theme.accent ?? null).catch(() => null);
    const painted = () => page.evaluate(() => {
      const el = window.__client?.menu?.element;
      return el ? getComputedStyle(el).getPropertyValue("--accent").trim() : null;
    }).catch(() => null);
    const waitFor = async (want, ms) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if ((await accent()) === want) return Date.now() - t0;
        await page.waitForTimeout(100);
      }
      return null;
    };
    const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ");

    const blueIn = await waitFor(BLUE, 90_000);
    const looks = await page.evaluate(() => window.__looks);
    results[`${where}: what the Gallery said`] = looks;
    check(`${where}: the Gallery says its four colours, and nothing else`, looks.length >= 1 && looks.every((w) => Object.keys(w).sort().join() === "accent,glass,ink,nswp,warn") && looks.at(-1).accent === BLUE, looks);
    check(`${where}: the client's bar takes the Gallery's blue`, blueIn !== null, await accent());
    check(`${where}: the client's menu is painted in it`, (await painted()) === rgb(BLUE), await painted());
    await page.evaluate(() => window.__client.menu.setOpen(true, "display")).catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(shots, `gallery-${phone ? "phone" : "desk"}.png`) });
    await page.evaluate(() => window.__client.menu.setOpen(false)).catch(() => {});

    // A plain page: no colours said. The client's own come back, after the page has had its time to say some.
    await page.evaluate((u) => void (document.getElementById("view").src = u), `${WORLD}/plain.html`);
    const t0 = Date.now();
    const ownIn = await waitFor(OWN, 10_000);
    results[`${where}: ms until the client's own colours were back`] = ownIn;
    check(`${where}: on a page that says no colours, the client's own come back, not before a second`, ownIn !== null && ownIn >= 900, { ownIn, since: Date.now() - t0 });
    check(`${where}: and its menu is painted in them`, (await painted()) === rgb(OWN), await painted());
    await page.evaluate(() => window.__client.menu.setOpen(true, "display")).catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(shots, `own-${phone ? "phone" : "desk"}.png`) });
    await page.evaluate(() => window.__client.menu.setOpen(false)).catch(() => {});

    // The Gallery again.
    await page.evaluate((u) => void (document.getElementById("view").src = u), `${WORLD}/`);
    check(`${where}: the Gallery again: its blue again`, (await waitFor(BLUE, 90_000)) !== null, await accent());

    check(`${where}: no page errors, no shader errors, nothing refused by the content rules`, errors.length === 0, errors);
    check(`${where}: nothing else was asked for from anywhere else`, elsewhere.size === 0, [...elsewhere]);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`world-colours-above: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("world-colours-above: all passed");
