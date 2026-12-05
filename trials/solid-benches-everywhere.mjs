// Every bench in our worlds is solid (docs/plans/seats.md, part 2; the owner: collision "throughout each world"): in
// each of this checkout's worlds as built, the page says what is solid, a visitor at a desk who walks into one bench
// with the keys stops at its edge, and every place a visitor arrives at is still somewhere they may stand. In the
// Cathedral, one pew's back. Modelled on trials/solid-benches.mjs (the Gallery, in every way of moving).
// What is real: each world as built, its rules, the kit in it, a real Chrome and real keys. Stand-ins: every relay
// (closed). No name resolves, and nothing but the world's own build is answered.
//
//   node scripts/build-sites.mjs gallery grove arcade observatory workshop library cathedral && npm run trial -- trials/solid-benches-everywhere.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
/** Each world, how many solid things it says it has, and how far in front of the bench walked into a visitor starts. */
const WORLDS = [
  ["gallery", 2, 1.6],
  ["grove", 5, 1.6],
  ["arcade", 2, 1.6],
  ["observatory", 2, 1.6],
  ["workshop", 1, 1.6],
  ["library", 4, 1.6],
  // Twenty-two pews, each a back and two ends.
  ["cathedral", 66, 1.2],
];
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("solid-benches-everywhere: over ten minutes, stopped: something waited with no end");
  process.exit(2);
}, 10 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const [name, solids, start] of WORLDS) {
    const DIST = join(NSWP, "sites", name, "dist");
    if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build ${name} first: node scripts/build-sites.mjs ${name}`);
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== SITE) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(`${SITE}/`, { timeout: 120000 });
    for (let i = 0; i < 400; i++) {
      if (await page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const said = await ev(() => window.__nswpTest.solids?.() ?? null);
    check(`${name}: says ${solids} solid things`, said?.length === solids, said?.length ?? said);
    const places = await ev(() => window.__nswpTest.entryPlaces?.() ?? null);
    const blocked = (places ?? []).filter((p) => !p.ok).map((p) => p.at);
    check(`${name}: every place a visitor arrives at is still somewhere they may stand`, !!places?.length && blocked.length === 0, { places: places?.length ?? null, blocked });
    // The bench walked into: the widest thing it says is solid (a bench's 1.4 m, or a pew's back).
    const f = [...(said ?? [])].sort((a, b) => b.w - a.w)[0];
    if (f) {
      const rad = (f.facing * Math.PI) / 180;
      const front = [Math.sin(rad), Math.cos(rad)];
      const from = [f.at[0] + front[0] * start, f.at[1] + front[1] * start];
      // Facing it: a yaw of its own facing looks back along its front, toward its middle.
      await ev(([x, z, yaw]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(yaw)), [from[0], from[1], f.facing]);
      await page.waitForTimeout(800);
      const was = await ev(() => window.__nswpTest.where());
      await page.keyboard.down("w");
      await page.waitForTimeout(3000);
      await page.keyboard.up("w");
      let now = was;
      for (let i = 0, last = null; i < 16; i++) {
        await page.waitForTimeout(250);
        now = await ev(() => window.__nswpTest.where());
        if (last && Math.hypot(now[0] - last[0], now[1] - last[1]) < 0.001 && i > 4) break;
        last = now;
      }
      // How far in front of its middle they stopped, along its front; and how far they walked.
      const ahead = (now[0] - f.at[0]) * front[0] + (now[1] - f.at[1]) * front[1];
      const walked = Math.hypot(now[0] - was[0], now[1] - was[1]);
      results[`${name}: walked into`] = { footprint: f, from: was, to: now, stoppedAhead: Math.round(ahead * 100) / 100, walked: Math.round(walked * 100) / 100 };
      check(`${name}: walking into a bench with the keys stops at its edge`, walked > 0.3 && ahead >= f.d / 2 + 0.1, results[`${name}: walked into`]);
    } else check(`${name}: a bench to walk into`, false, said);
    check(`${name}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
const n = Object.values(results).filter((v) => v === "ok").length;
if (fail.length) {
  console.error(`solid-benches-everywhere: ${fail.length} failed (${n} ok): ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`solid-benches-everywhere: as expected, ${n} checks`);
