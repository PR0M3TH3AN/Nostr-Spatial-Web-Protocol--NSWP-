// The Cathedral's jukebox board, looked at from the pews (NSWP-18, "A jukebox"; sites/cathedral): this checkout's own
// build, a visitor at a desk and one on an upright phone, each seated by a press on a pew (the front pew, mid-nave and
// the back pew, the audience's left), looking up at the board, with nobody asking and then with their own ask. What
// should hold:
//   A. Each sits where it pressed, its view lower.
//   B. The board's next: with nobody asking, as many as it shows, each the music's own choice (a kit that has them);
//      with an ask, that work first, asked by "you".
//   C. The board's foot where the hall puts it (4.2 m up), its plane the most it can show (as the hall placed it), and
//      drawn only as high as its lines need, the rest cut out.
//   D. No page errors, and no shader or WebGL line.
// Each view is kept as a picture, to be looked at: LABEL=<before|after> names them, so one run on each kit can be put
// side by side.
//
// Sealed: no name resolves; the hall's build is answered, every socket with nothing (the visitor is alone, its own host).
//
//   node scripts/build-sites.mjs cathedral && LABEL=after npm run trial -- trials/cathedral-board.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const LABEL = process.env.LABEL ?? "now";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
const shots = join(SHOTS, "cathedral-board");
// The hall's works, as its build serves them.
const WORKS = readdirSync(join(DIST, "music"), { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(DIST, "music", d.name, "performance.json"))).map((d) => d.name);
mkdirSync(shots, { recursive: true });
// The pews on the audience's left (sites/cathedral/src/main.ts, PEWS: rows from z 16 back to -6 at the front), and
// how far up to look from each to have the board and the stage in view.
const PEWS = [
  { name: "front-pew", z: -6, pitch: 22 },
  { name: "mid-nave", z: 5, pitch: 15 },
  { name: "back-pew", z: 16, pitch: 11 },
];
const FOOT = 4.2;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-board: over twelve minutes, stopped: something waited with no end");
  process.exit(2);
}, 12 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
try {
  for (const way of ["desk", "phone"]) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }) });
    await ctx.routeWebSocket(/^wss?:\/\//, () => {});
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
    page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page.waitForTimeout(200);
      }
    };
    const drawn = async (n) => {
      const d = await ev(() => window.__nswpTest.framesDrawn());
      await until(() => ev((d) => window.__nswpTest.framesDrawn() > d, d + n), 60000);
    };
    await page.goto(`${SITE}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await drawn(10);
    // A real press on the floor ahead: the browser lets sound start, and the hall's music with it.
    if (way === "phone") await page.touchscreen.tap(195, 600);
    else await page.mouse.click(300, 470);
    const choir = () => ev(() => window.__nswpTest.state.choir ?? null);
    await until(async () => (await choir())?.work, 120000);
    const board = () =>
      ev(() => {
        let top = window.__nswpTest.console?.group ?? null;
        while (top?.parent) top = top.parent;
        const b = top?.getObjectByName("cathedral-jukebox-board") ?? top?.getObjectByName("jukebox-board");
        if (!b) return null;
        b.updateWorldMatrix(true, false);
        b.geometry.computeBoundingBox();
        const box = b.geometry.boundingBox.clone().applyMatrix4(b.matrixWorld);
        const r = (v) => Math.round(v * 100) / 100;
        const m = Array.isArray(b.material) ? b.material[0] : b.material;
        return { size: b.userData.size, foot: r(box.min.y), top: r(box.max.y), shown: b.userData.shown ?? null, blended: m.transparent, cutOut: m.alphaTest };
      });

    for (const asking of [false, true]) {
      if (asking) {
        // Ask for a work that isn't playing, from the menu's tab, as a visitor does.
        const c = await choir();
        const w = WORKS.filter((x) => x !== c?.work).at(-1) ?? c?.work;
        await ev((w) => window.__nswpTest.controls.run(`jukebox-ask-${w}`), w);
        const seen = await until(async () => ((await choir())?.next?.[0]?.askedBy?.[0] === "you" ? await choir() : null), 20000);
        results[`${way}: asked for`] = w;
        check(`B. ${way}: with an ask, it is next, asked by you`, !!seen, await choir());
      } else {
        const c = await choir();
        results.works = WORKS;
        results[`${way}: next, nobody asking`] = c?.next ?? null;
        check(`B. ${way}: nobody asking, nothing next is anyone's ask`, !!c && (c.next ?? []).every((q) => !q.askedBy?.length), c?.next);
      }
      for (const p of PEWS) {
        // Walk up to the pew from the aisle beside it, and press it, as a visitor does.
        await ev((z) => (window.__nswpTest.teleport(-0.7, z + 1.4), window.__nswpTest.face(60, -25)), p.z);
        await drawn(6);
        const seat = await ev((z) => (window.__nswpTest.seats?.() ?? []).findIndex((s) => s.at[0] < 0 && Math.abs(s.at[2] - z) < 0.3), p.z);
        const at = await ev((i) => window.__nswpTest.screenOf(`seat-${i}`), seat);
        if (at) {
          if (way === "phone") await page.touchscreen.tap(at[0], at[1]);
          else await page.mouse.click(at[0], at[1]);
        }
        const sat = await until(() => ev(() => { const g = window.__nswpTest.seating(); return g.place && !g.going && g.drop >= 0.25 ? g : null; }), 40000);
        check(`A. ${way}: seated in the ${p.name} (${asking ? "asking" : "nobody asking"})`, !!sat && sat.place.seat === seat, { seat, at, sat: await ev(() => window.__nswpTest.seating()) });
        await ev((pitch) => window.__nswpTest.face(0, pitch), p.pitch);
        await drawn(8);
        await page.screenshot({ path: join(shots, `${LABEL}-${way}-${p.name}-${asking ? "one-ask" : "no-ask"}.png`) });
        // Stand (its own action, as the menu's Stand does), for the next pew.
        await ev(() => window.__nswpTest.controls.run("seat-stand"));
        await until(() => ev(() => !window.__nswpTest.seating().place), 8000);
      }
      const b = await board();
      results[`${way}: the board, ${asking ? "one ask" : "nobody asking"}`] = b;
      check(`C. ${way}: the board's foot ${FOOT} m up (${asking ? "one ask" : "nobody asking"})`, !!b && Math.abs(b.foot - FOOT) < 0.05, b);
      // Its plane is the most it can show, as the hall placed it; a kit that draws only its lines says how tall they are,
      // and cuts out the rest rather than blending it (never sorted against the window behind: no flicker).
      check(`C. ${way}: the board's plane as the hall placed it, the most it can show (${asking ? "one ask" : "nobody asking"})`, !!b && Math.abs(b.top - b.foot - b.size.height) < 0.05, b);
      if (b?.shown != null) check(`C. ${way}: drawn only to its last line, the rest cut out, not blended (${asking ? "one ask" : "nobody asking"})`, b.shown < b.size.height - 0.5 && !b.blended && b.cutOut > 0, b);
    }
    check(`D. ${way}: no page errors, and no shader or WebGL line`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
results.pictures = shots;
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-board: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-board: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks; pictures in ${shots}`);
