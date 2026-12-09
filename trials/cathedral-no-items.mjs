// Nothing carried works in the Cathedral (the owner, 2026-12-04: "lets disable items in the cathedral. So we dont get
// distracting shootings with the dart gun lol"): this checkout's Cathedral as built, under its built rules, at a desk.
// Its items rule is "none": the dart blaster can't be taken in hand there (the kit refuses it, in its own words), nothing
// of items in play is there to fire it (no item press on the bar, no play), a real click fires nothing, and the hall
// offers nothing to take. Sealed: no name resolves; nothing but the hall's own build is answered; relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-no-items.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const BLASTER = "37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-no-items: over four minutes, stopped");
  process.exit(2);
}, 4 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${SITE}/`, { timeout: 120000 });
  for (let i = 0; i < 400; i++) {
    if (await page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  const ev = (fn, a) => page.evaluate(fn, a);
  const held = await ev((c) => window.__nswpTest.hold?.(c) ?? null, BLASTER);
  results["taking the dart blaster in hand"] = held;
  check("the dart blaster can't be taken in hand here, and the kit says why", !!held && held.ok === false && typeof held.said === "string" && held.said.length > 0, held);
  const play = await ev(() => window.__nswpTest.worldPlay?.() ?? null);
  check("nothing of items in play is here for the world's code (kit.play is null)", play === null, play);
  const bar = await ev(() => ({ use: window.__nswpTest.controls.has("item-use"), second: window.__nswpTest.controls.has("item-second") }));
  check("no item press on the bar", !bar.use && !bar.second, bar);
  const offered = await ev(() => (window.__nswpTest.offerThing?.("37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster") ?? null));
  check("the hall offers nothing to take: the blaster offered is refused", offered === false || offered === null, offered);
  // A real click, aimed down the nave: nothing is sent.
  await page.mouse.click(550, 300);
  await page.waitForTimeout(1500);
  const after = await ev(() => ({ holding: window.__nswpTest.state.holding ?? null, play: window.__nswpTest.play?.() ?? null }));
  results["after a click"] = after;
  check("a real click fires nothing: nothing in hand, nothing in play", !after.holding && (!after.play || !after.play.sent), after);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-no-items: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-no-items: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
