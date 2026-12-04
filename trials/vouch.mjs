// A pass the client vouches for (protocol/02-doors.md, "A pass the client vouches for"). Under a client that has the
// menu, a world that holds a checked pass asks the client (`vouch`), and the visitor is who the pass says only while the
// client's answer is yes, from a site the page names, for that very pass.
//
// The stand-in client (trials/stand-in-client: the kit's own port and menu) frames this checkout's Grove, which it
// brings with an arrival carrying a pass for the Grove's origin, made with a throwaway key here, and its session key.
// The client vouches for one key (`?vouch=`). Who the visitor is in the frame is read by the page's own hook
// (`hereAs`, the kit's one gate). Cases:
//   - a client the page names (`__nswpTrial.trustedClients`), vouching for that key: known, and how soon;
//   - the same client vouching for another key: a guest;
//   - a client the page doesn't name, saying yes: ignored, a guest;
//   - the same, with no pass in the arrival: a guest, nothing asked.
// What is real: the Grove as built, its rules, the kit in both pages. Stand-ins: the client, every relay (closed).
//
//   npm run build && npm run trial -- trials/vouch.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webp": "image/webp", ".txt": "text/plain" };

const key = (n) => new Uint8Array(32).fill(n);
const hex = (b) => Buffer.from(b).toString("hex");
const VISITOR = key(7);
const SESSION = key(9);
const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(SESSION), origin: WORLD, name: "Trial visitor", createdAt: Math.floor(Date.now() / 1000) }), VISITOR);
const withPass = core.encodeArrival({ airlock: `${CLIENT}/go/`, pass, sessionKey: hex(SESSION) });
const withoutPass = core.encodeArrival({ airlock: `${CLIENT}/go/` });

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = (fragment) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/#nswp=${fragment}" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`vouch: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** The stand-in client framing the Grove; `trusted`: the page names the client; `vouch`: the key the client vouches for. */
const visit = async (o) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript((t) => {
    if (location.origin !== t.world) return;
    window.__nswpTrial = { ...(t.trusted ? { trustedClients: [t.client] } : {}) };
  }, { world: WORLD, client: CLIENT, trusted: !!o.trusted });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => {
    try {
      const msg = JSON.parse(String(m));
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    } catch {
      /* not a relay's word */
    }
  }));
  const page0 = o.withPass === false ? withoutPass : withPass;
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? route.fulfill({ status: 200, contentType: TYPES[".js"], body: clientJs }) : route.fulfill({ status: 200, contentType: TYPES[".html"], body: clientPage(page0) });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname) }, body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const started = Date.now();
  await page.goto(`${CLIENT}/${o.vouch ? `?vouch=${o.vouch}` : ""}`, { timeout: 120000 });
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  for (let i = 0; i < 400; i++) {
    if (await world()?.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)) break;
    await page.waitForTimeout(250);
  }
  const ready = Date.now() - started;
  // Who the visitor is, looked at every 50 ms for 3 s: when they are known, if they are.
  let knownAt = null;
  let who = null;
  for (let t = 0; t < 60; t++) {
    who = await world()?.evaluate(() => window.__nswpTest.hereAs?.() ?? null).catch(() => null);
    if (who && knownAt === null) knownAt = Date.now() - started - ready;
    await page.waitForTimeout(50);
  }
  return { ctx, page, world, errors, who, knownAt };
};

try {
  const theirs = core.getPublicKey(VISITOR);
  {
    const v = await visit({ trusted: true, vouch: theirs });
    results["named, vouching for their key: known after the world was ready (ms)"] = v.knownAt;
    check("a client the page names, vouching for their key: they are who the pass says", v.who === theirs, { who: v.who });
    check("a client the page names, vouching: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    const v = await visit({ trusted: true, vouch: core.getPublicKey(key(8)) });
    check("the same client vouching for another key: a guest", v.who === null, { who: v.who });
    await v.ctx.close();
  }
  {
    const v = await visit({ trusted: false, vouch: theirs });
    check("a client the page doesn't name, saying yes: ignored, a guest", v.who === null, { who: v.who });
    await v.ctx.close();
  }
  {
    const v = await visit({ trusted: true, vouch: theirs, withPass: false });
    check("no pass in the arrival: a guest, nothing asked", v.who === null, { who: v.who });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\nvouch: ${fail.length} failed`);
  process.exit(1);
}
console.log("\nvouch: all passed");
