// The level each performer's part reaches the choir's music bus with, as the Cathedral plays it (sites/cathedral), on two
// builds of the hall: BEFORE (another build, a part played as it was) and DIST (this one). A visitor at a desk, a real
// press on the floor (a browser starts no sound before one); once the work sings with every part its own, and a few
// seconds more for each level to settle, every performer's own gain is read: the page's audio is watched from its
// start (each panner connected into a gain: a performer's place into its own level, `Choir`'s `gainOf`), each read
// by the panner's place, which is the performer's own in the hall. Checks:
//   A. The same work sings on both, with every part its own, and the same performers in the same places.
//   B. Every performer's level on this build within 0.1 dB of the other's.
//   C. Every singer at the kit's level for a choir of their number (`singerLevel`): -6 dB for twelve, on both.
//   D. No page errors.
//
// Sealed: no name resolves; the hall's build is answered, and a stand-in relay that keeps nothing; nothing else is reached.
//
//   BEFORE=<a build of main's sites/cathedral/dist> npm run trial -- trials/cathedral-choir-levels.mjs
//
// The hall begins its first work (O Come, O Come, Emmanuel: twelve singers, no player) as it loads; an ask waits behind
// it. A player's level is its own part's measure (`playerLevel`), and trials/choir-window-joins.mjs checks that each
// part measured a window at a time is within 0.05 LU of the part measured whole.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = process.env.DIST || join(NSWP, "sites", "cathedral", "dist");
const BEFORE = process.env.BEFORE;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!BEFORE) throw new Error("BEFORE=<a build of the hall to compare with> is wanted");
for (const d of [DIST, BEFORE]) if (!existsSync(join(d, "app.js"))) throw new Error(`No build at ${d}: node scripts/build-sites.mjs cathedral`);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-choir-levels: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** One build played: the work, and each performer's level in dB by its place. */
async function levels(dist) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const asked = new Set();
  // A relay that keeps nothing and answers every asking with its end.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
      else if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) {
      asked.add(url.origin);
      return route.abort();
    }
    asked.add(url.pathname.replace(/\/parts\/[^/]+$/, "/parts/*"));
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(url.pathname), body: readFileSync(on) });
  });
  // Every panner connected into a gain, from the page's start: a performer's place into its own level.
  await ctx.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.__chains = [];
    AudioNode.prototype.connect = function (to, ...rest) {
      try {
        if (this instanceof PannerNode && to instanceof GainNode && !window.__chains.some((c) => c.panner === this)) window.__chains.push({ panner: this, gain: to });
      } catch {
        /* watched or not, it connects */
      }
      return connect.call(this, to, ...rest);
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(250);
    }
  };
  try {
    await page.goto(`${SITE}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    // A real press on the floor ahead: the browser lets sound start, and the hall's music with it.
    await page.mouse.click(300, 470);
    const choir = await until(() => ev(() => {
      const c = window.__nswpTest.state.choir;
      return c?.singing && c.total > 0 && c.ready === c.total ? c : null;
    }), 180000);
    // Each level follows a part's measure over about a second: read it twice, 3 s apart, after 4 s.
    await page.waitForTimeout(4000);
    const read = () =>
      ev(() =>
        window.__chains
          .filter((c) => c.panner.context.state === "running")
          .map((c) => ({
            at: [c.panner.positionX.value, c.panner.positionY.value, c.panner.positionZ.value].map((v) => Math.round(v * 100) / 100).join(","),
            db: c.gain.gain.value > 0 ? Math.round(2000 * Math.log10(c.gain.gain.value)) / 100 : null,
          })),
      );
    const first = await read();
    await page.waitForTimeout(3000);
    const then = await read();
    const work = await ev(() => window.__nswpTest.state.choir.work);
    const now = await ev(() => window.__nswpTest.state.choir);
    return { work, choir: { ready: now.ready, total: now.total, singers: now.singers, players: now.players, at: now.at }, whenAllOwn: choir.at, first, then, errors, asked: [...asked] };
  } finally {
    await ctx.close();
  }
}

const seen = {};
try {
  seen.before = await levels(BEFORE);
  seen.after = await levels(DIST);
} finally {
  await browser.close();
}

// Each place's level, as last read; a place read twice (the same performer's chain made again) keeps its last.
const byPlace = (r) => Object.fromEntries(r.then.map((c) => [c.at, c.db]));
const b = byPlace(seen.before);
const a = byPlace(seen.after);
const places = [...new Set([...Object.keys(b), ...Object.keys(a)])].sort();
const rows = places.map((at) => ({ at, before: b[at] ?? null, after: a[at] ?? null, apart: b[at] != null && a[at] != null ? Math.round(100 * (a[at] - b[at])) / 100 : null }));
const settled = (r) => r.first.every((c) => r.then.find((t) => t.at === c.at)?.db === c.db);
check(
  "A: the same work sings on both, every part its own, the same performers in the same places",
  seen.before.work && seen.before.work === seen.after.work && seen.before.choir.ready === seen.before.choir.total && seen.after.choir.ready === seen.after.choir.total && rows.length > 0 && rows.every((r) => r.before !== null && r.after !== null),
  { works: [seen.before.work, seen.after.work], parts: [seen.before.choir, seen.after.choir], places: rows.filter((r) => r.before === null || r.after === null) },
);
check("B: every performer's level on this build within 0.1 dB of the other's", rows.length > 0 && rows.every((r) => r.apart !== null && Math.abs(r.apart) <= 0.1), rows.filter((r) => !(r.apart !== null && Math.abs(r.apart) <= 0.1)));
// The singers: the levels shared by as many places as the work has singers (players' levels are each their own measure's).
const singers = seen.after.choir.singers.total;
const counts = {};
for (const r of rows) counts[r.after] = (counts[r.after] ?? 0) + 1;
const singerDb = Object.entries(counts).find(([, n]) => n === singers)?.[0];
const want = Math.round(100 * Math.min(0, -6 - 10 * Math.log10(singers / 12))) / 100;
check(`C: every singer at the kit's level for a choir of ${singers} (${want} dB), on both`, singerDb !== undefined && Math.abs(Number(singerDb) - want) <= 0.01 && rows.filter((r) => r.before === Number(singerDb)).length === singers, { counts, want });
check("D: no page errors", !seen.before.errors.length && !seen.after.errors.length, { before: seen.before.errors, after: seen.after.errors });
results["levels settled (read twice, 3 s apart)"] = { before: settled(seen.before), after: settled(seen.after) };
results.work = seen.after.work;
results.parts = { before: seen.before.choir, after: seen.after.choir };
results["each performer's level (dB), by place"] = rows;
results["asked for"] = { before: seen.before.asked.filter((p) => !p.startsWith("/")), after: seen.after.asked.filter((p) => !p.startsWith("/")) };
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-choir-levels: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-choir-levels: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
