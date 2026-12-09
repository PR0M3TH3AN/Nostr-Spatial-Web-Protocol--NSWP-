// Your look goes with you (protocol/05-looks.md; index.ts, the look; client-frame.ts, the client's first word): this
// checkout's Gallery as built, at the top of a tab and in the stand-in client's frame (trials/stand-in-client).
//   A. top of a tab: an Airlock arrival with look L1 wears L1; a reload keeps it; a link inside the world (a fragment
//      that isn't an Airlock's) keeps it.
//   B. under a client that says L2 in its first word, arrived through an Airlock with L1: L2, the client's, rules;
//      after a reload of the frame, L2 again; after a link inside the world, L2.
//   C. under a client that says plain (`look: null`): plain, the Airlock's L1 notwithstanding.
//   D. under a client the world doesn't name, saying L2: the Airlock's L1, not L2.
//   E. a stranger's world: a world made from the template, as built with this checkout's kit vendored in it, naming
//      nothing for the trial. Its default Airlock is the portal's, so the stand-in client is served as the portal
//      (answered here, nothing reaching the real one), arrived through its Airlock with L1, saying L2: L2, and L2 after
//      a reload. What it wears is read from the tab's record in the frame (`nswp:look`), as the template has no hooks.
// What is real: the Gallery as built, its rules, the kit in it, a real Chrome. Stand-ins: the client (client.localhost),
// every relay (closed). No name resolves but these, which are served here.
//
//   npm run build && npm run trial -- trials/look-word.mjs
//   TEMPLATE_DIST=<a template's dist, built with this checkout vendored> (left out, ../nswp-world-template/dist)
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const PORTAL = "https://portal.bitblocks.network";
const STRANGER = "https://stranger.localhost";
const TDIST = process.env.TEMPLATE_DIST || join(NSWP, "..", "nswp-world-template", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
if (!existsSync(join(TDIST, "app.js"))) throw new Error(`Build a template world first, with this checkout vendored in it: ${TDIST}`);
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const L1 = core.encodeLook({ ...core.generatedLook("guest-first-look"), light: "#47f561" }, "guest-first-look");
const L2 = core.encodeLook({ ...core.generatedLook("guest-second-look"), light: "#ff3b3b" }, "guest-second-look");
const viaAirlock = (look, client = CLIENT) => `#nswp=${core.encodeArrival({ airlock: `${client}/go/`, ...(look ? { look } : {}) })}`;
const notAirlock = `#nswp=${core.encodeArrival({ joined: false })}`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = async (named, stranger = false) => {
  const client = stranger ? PORTAL : CLIENT;
  const world = stranger ? STRANGER : WORLD;
  const dist = stranger ? TDIST : DIST;
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.addInitScript((client) => {
    window.__nswpTrial = client ? { trustedClients: [client] } : {};
  }, named ? CLIENT : null);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === client) {
      if (url.pathname === "/app.js") return fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs });
      // Only its own page: its signer's (a world names the signer beside its Airlock) isn't here.
      if (url.pathname !== "/") return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      // The page frames the world at the address the visit gives (`?frame=`), the client's script told the look by `?look=`.
      const frame = url.searchParams.get("frame") ?? `${world}/`;
      const look = url.searchParams.get("look");
      return fulfill(route, { status: 200, contentType: TYPES[".html"], body: `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style><iframe id="view" src="${frame}" allow="xr-spatial-tracking *; fullscreen 'none'"></iframe><script type="module" src="/app.js${look ? `?look=${encodeURIComponent(look)}` : ""}"></script>` });
    }
    if (url.origin !== world) return route.abort();
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // A stranger's world is served with its own rules as they are: the portal it names is the client here.
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist, stranger ? {} : { [PORTAL]: CLIENT })(url.pathname), body: readFileSync(on) });
  });
  return ctx;
};
const ready = async (target) => {
  for (let i = 0; i < 300; i++) {
    if (await target.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
};
const worldFrame = (page) => page.frames().find((f) => f.url().startsWith(WORLD)) ?? null;
// How the visitor is seen, once the client's word has had its time (the kit waits 1.5 s at most).
const seen = async (target) => {
  await new Promise((r) => setTimeout(r, 2200));
  return target.evaluate(() => window.__nswpTest.seenAs()).catch((e) => ({ error: String(e).slice(0, 120) }));
};

// A. The top of a tab.
{
  const ctx = await context(true);
  const page = await ctx.newPage();
  await page.goto(`${WORLD}/${viaAirlock(L1)}`, { timeout: 120000 });
  await ready(page);
  check("A: an Airlock arrival's look is worn", (await seen(page)).look === L1, await seen(page));
  await page.reload();
  await ready(page);
  check("A: a reload keeps it", (await seen(page)).look === L1, await seen(page));
  await page.goto(`${WORLD}/${notAirlock}`);
  await ready(page);
  check("A: a link inside the world keeps it", (await seen(page)).look === L1, await seen(page));
  await ctx.close();
}
// B, C, D. Under a client.
const underClient = async (name, { named, look }) => {
  const ctx = await context(named);
  const page = await ctx.newPage();
  await page.goto(`${CLIENT}/?frame=${encodeURIComponent(`${WORLD}/${viaAirlock(L1)}`)}&look=${encodeURIComponent(look)}`, { timeout: 120000 });
  let frame = null;
  for (let i = 0; i < 300 && !frame; i++) {
    frame = worldFrame(page);
    if (frame && !(await ready(frame))) frame = null;
  }
  const first = frame ? await seen(frame) : null;
  // The frame reloaded: no fragment now, the client's word again.
  if (frame) await frame.evaluate(() => location.reload()).catch(() => {});
  await page.waitForTimeout(500);
  frame = worldFrame(page);
  if (frame) await ready(frame);
  const reloaded = frame ? await seen(frame) : null;
  // A link inside the world: a fragment that isn't an Airlock's.
  if (frame) await frame.evaluate((h) => (location.href = `${location.origin}/${h}`), notAirlock).catch(() => {});
  await page.waitForTimeout(500);
  frame = worldFrame(page);
  if (frame) await ready(frame);
  const linked = frame ? await seen(frame) : null;
  await ctx.close();
  return { name, first, reloaded, linked };
};
const B = await underClient("B", { named: true, look: L2 });
check("B: the client's look rules over the Airlock arrival's", B.first?.look === L2, B);
check("B: after a reload of the frame, the client's look again", B.reloaded?.look === L2, B);
check("B: after a link inside the world, the client's look", B.linked?.look === L2, B);
const C = await underClient("C", { named: true, look: "plain" });
check("C: the client's plain is plain, whatever the Airlock arrival said", C.first?.look === null && C.first?.avatar === null, C);
check("C: plain after a reload too", C.reloaded?.look === null, C);
const D = await underClient("D", { named: false, look: L2 });
check("D: a client the world doesn't name isn't believed: the Airlock arrival's look", D.first?.look === L1, D);
// E. A stranger's world, under the portal it names by default.
{
  const ctx = await context(false, true);
  const page = await ctx.newPage();
  await page.goto(`${PORTAL}/?frame=${encodeURIComponent(`${STRANGER}/${viaAirlock(L1, PORTAL)}`)}&look=${encodeURIComponent(L2)}`, { timeout: 120000 });
  // Up once the world has described itself to its client's menu; then the client's word has its time.
  const described = async () => {
    for (let i = 0; i < 400; i++) {
      if (await page.evaluate(() => !!window.__client?.below?.world).catch(() => false)) return true;
      await page.waitForTimeout(300);
    }
    return false;
  };
  const worn = async () => {
    await page.waitForTimeout(2200);
    const f = page.frames().find((x) => x.url().startsWith(STRANGER));
    return f ? f.evaluate(() => ({ look: sessionStorage.getItem("nswp:look") })).catch((e) => ({ error: String(e).slice(0, 120) })) : { error: "no frame" };
  };
  const up = await described();
  const first = await worn();
  await page.frames().find((x) => x.url().startsWith(STRANGER))?.evaluate(() => location.reload()).catch(() => {});
  await page.waitForTimeout(800);
  await described();
  const reloaded = await worn();
  await ctx.close();
  const E = { up, first, reloaded };
  check("E: a stranger's world, under the portal it names by default: the client's look", up && first.look === L2, E);
  check("E: and after a reload of the frame", reloaded.look === L2, E);
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`look-word: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("look-word: as expected");
