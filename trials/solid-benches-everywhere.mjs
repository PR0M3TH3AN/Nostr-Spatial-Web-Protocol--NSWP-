// Every bench in our worlds is solid and a seat (docs/plans/seats.md, parts 2 and 3; the owner: collision "throughout
// each world", and "make the benches throughout each world we have now as a sitable location"): in
// each of this checkout's worlds as built, the page says what is solid, a visitor at a desk who walks into one bench
// with the keys stops at its edge, a click on one sits them on it, and every place a visitor arrives at is still
// somewhere they may stand. In the
// Cathedral, one pew's back. Modelled on trials/solid-benches.mjs (the Gallery, in every way of moving).
// What is real: each world as built, its rules, the kit in it, a real Chrome and real keys. Stand-ins: every relay
// (closed). No name resolves, and nothing but the world's own build is answered.
//
//   node scripts/build-sites.mjs gallery grove arcade observatory workshop library cathedral && npm run trial -- trials/solid-benches-everywhere.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
/** Each world, how many solid things it says it has, and how far in front of the bench walked into a visitor starts. */
const WORLDS = [
  ["gallery", 2, 1.6, 2],
  ["grove", 5, 1.6, 5],
  ["arcade", 2, 1.6, 2],
  ["observatory", 2, 1.6, 2],
  // The bench on show, and the table of things to pick up by the way in (solid since 1779, the Cyberspace door).
  ["workshop", 2, 1.6, 1],
  ["library", 4, 1.6, 4],
  // Twenty-two pews, each a back and two ends, and each a seat.
  ["cathedral", 66, 1.2, 22],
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
  for (const [name, solids, start, seatsSaid] of WORLDS) {
    const DIST = join(NSWP, "sites", name, "dist");
    if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build ${name} first: node scripts/build-sites.mjs ${name}`);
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
      // W held until they come no nearer: a page drawing a few frames a second walks in steps, so a fixed time says
      // nothing. Measured along the bench's front, not by standing still: walked into a bench turned a little from
      // square, the kit slides the visitor along its face (as it should), and held on, they'd slide off its end.
      const aheadOf = (p) => (p[0] - f.at[0]) * front[0] + (p[1] - f.at[1]) * front[1];
      await page.keyboard.down("w");
      let now = was;
      let nearest = aheadOf(was);
      for (let i = 0, last = null, still = 0; i < 60 && still < 8; i++) {
        await page.waitForTimeout(250);
        now = await ev(() => window.__nswpTest.where());
        const ahead = aheadOf(now);
        nearest = Math.min(nearest, ahead);
        still = last !== null && Math.abs(ahead - last) < 0.001 ? still + 1 : 0;
        last = ahead;
      }
      await page.keyboard.up("w");
      // How far in front of its middle they stopped, along its front, and the nearest they came; how far they walked.
      const ahead = aheadOf(now);
      const walked = Math.hypot(now[0] - was[0], now[1] - was[1]);
      results[`${name}: walked into`] = { footprint: f, from: was, to: now, stoppedAhead: Math.round(ahead * 100) / 100, nearest: Math.round(nearest * 100) / 100, walked: Math.round(walked * 100) / 100 };
      check(`${name}: walking into a bench with the keys stops at its edge`, walked > 0.3 && nearest >= f.d / 2 + 0.1, results[`${name}: walked into`]);
    } else check(`${name}: a bench to walk into`, false, said);
    // And every bench is a seat (docs/plans/seats.md, part 3): a real click on one, from a little way behind it,
    // walks the visitor to it and sits them.
    const seats = await ev(() => window.__nswpTest.seats?.() ?? null);
    check(`${name}: says ${seatsSaid} seats`, seats?.length === seatsSaid, seats?.length ?? seats);
    const s0 = seats?.[0];
    if (s0) {
      const rad = (s0.facing * Math.PI) / 180;
      // From behind it first, where a table or the next pew can't stand in the way (the kit walks the visitor round its
      // nearer end to its front); where behind it is a wall or the edge of the place, from in front.
      let at = null;
      let sat = null;
      for (const side of [-1, 1]) {
        if (sat?.place) break;
        const [x, z] = [s0.at[0] + side * Math.sin(rad) * 2.2, s0.at[2] + side * Math.cos(rad) * 2.2];
        await ev(([x, z, yaw]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(yaw, -12)), [x, z, side < 0 ? s0.facing + 180 : s0.facing]);
        await page.waitForTimeout(1500);
        at = await ev(() => window.__nswpTest.screenOf("seat-0"));
        const view = page.viewportSize();
        if (!at || at[0] < 0 || at[1] < 0 || at[0] > view.width || at[1] > view.height) continue;
        await page.mouse.click(at[0], at[1]);
        // Seated, and the view lowered (it eases down over a few frames).
        for (let i = 0; i < 80 && !(sat?.place && sat.drop >= 0.25); i++) {
          sat = await ev(() => (window.__nswpTest.seating?.().place ? window.__nswpTest.seating() : null));
          if (!(sat?.place && sat.drop >= 0.25)) await page.waitForTimeout(250);
        }
        if (sat) sat.from = side < 0 ? "behind" : "in front";
      }
      results[`${name}: sat`] = { at, sat };
      check(`${name}: a click on a bench sits the visitor on it, the view lower`, !!sat?.place && sat.place.seat === 0 && sat.drop >= 0.25, results[`${name}: sat`]);
    }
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
