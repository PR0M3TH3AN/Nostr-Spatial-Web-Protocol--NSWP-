// A room in the Cathedral gets its TURN servers (the orchestrator's live fault, 2026-12-07): the Cathedral draws no items,
// so its rules let it fetch only itself, relays and what is named, and the room's ICE service must be named
// (scripts/site-connect.mjs). Here: this checkout's Cathedral as built, under its built rules, at a desk. The room's ask
// reaches the ICE service's address (a refused fetch never leaves the page), its made-up answer is read, and no line in
// the console, and no event on the page, says a fetch was refused by connect-src.
//
// Sealed: no name resolves; the hall's own build is answered, and the ICE service's address with a made-up answer here,
// on this machine (nothing is asked of the real one); relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-reaches-ice.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { ROOM_ICE_ORIGIN } = await import(`${NSWP}/scripts/site-connect.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
// A made-up answer, in the service's own shape: a TURN entry on an address that resolves nowhere.
const ANSWER = { iceServers: [{ urls: ["turn:192.168.77.10:3478?transport=udp"], username: "made-up", credential: "made-up" }], ttl: 3600 };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-reaches-ice: over four minutes, stopped");
  process.exit(2);
}, 4 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const asked = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === ROOM_ICE_ORIGIN) {
      asked.push(url.href);
      return fulfill(route, { status: 200, contentType: "application/json", headers: { "access-control-allow-origin": SITE }, body: JSON.stringify(ANSWER) });
    }
    if (url.origin !== SITE) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  // Every refusal by the page's rules, as the page itself hears of it.
  await ctx.addInitScript(() => {
    window.__refused = [];
    addEventListener("securitypolicyviolation", (e) => window.__refused.push({ directive: e.effectiveDirective, blocked: String(e.blockedURI).slice(0, 120) }));
  });
  const page = await ctx.newPage();
  const errors = [];
  const consoleRefused = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => /connect-src|Content Security Policy/i.test(m.text()) && consoleRefused.push(m.text().slice(0, 240)));
  await page.goto(`${SITE}/`, { timeout: 120000 });
  for (let i = 0; i < 400; i++) {
    if (await page.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  const ev = (fn, a) => page.evaluate(fn, a);
  // The rules the hall was served under: the ICE service by name, and not all of https.
  const rules = Object.entries(siteRules(DIST)("/")).find(([k]) => k.toLowerCase() === "content-security-policy")?.[1] ?? null;
  const connect = String(rules ?? "").split(";").map((s) => s.trim()).find((s) => s.startsWith("connect-src")) ?? null;
  results["connect-src served"] = connect;
  check("its connect-src names the ICE service, and not all of https", !!connect && connect.split(" ").includes(ROOM_ICE_ORIGIN) && !connect.split(" ").includes("https:"), connect);
  // The room asks as it is joined; wait for it.
  for (let i = 0; i < 80 && !asked.length; i++) await page.waitForTimeout(250);
  results["the ICE service asked"] = [...asked];
  check("the room's ask for TURN servers reached the ICE service's address (it was not refused in the page)", asked.length >= 1, asked);
  // And its answer read: the room asks again at four fifths of the ttl, so a read answer sets no second ask soon; a
  // refused or unread one leaves the room on STUN alone. What the page saw of it, by its own fetch:
  const seen = await ev(async (origin) => {
    try {
      const res = await fetch(`${origin}/`, { credentials: "omit", cache: "no-store" });
      const got = await res.json();
      return { status: res.status, turn: (got.iceServers ?? []).filter((s) => (s.urls ?? []).some((u) => /^turns?:/.test(u))).length };
    } catch (e) {
      return { error: String(e).slice(0, 160) };
    }
  }, ROOM_ICE_ORIGIN);
  results["the page's own fetch of it"] = seen;
  check("the page can read the service's answer: a TURN entry", seen?.status === 200 && seen.turn === 1, seen);
  await page.waitForTimeout(1500);
  const refused = await ev(() => window.__refused);
  results["refused by the page's rules"] = refused;
  check("no fetch refused by connect-src, in the page's own events", !refused.some((r) => r.directive === "connect-src"), refused);
  check("and no line in the console about the page's rules refusing one", consoleRefused.length === 0, consoleRefused);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-reaches-ice: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-reaches-ice: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
