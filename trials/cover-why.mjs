// A diagnosis, not a check to keep: why does "covers nothing" stand after the bar is back? (PR 2662, 28 December 2026.)
// Each round starts with the cover at its right number and the page quiet, takes the menu out of the layout, puts it back,
// and writes down for 1.5 s what the page did: drawn frames, sizes reported, changes of the controls, what the cover said.
//   "one-task": out, measured, told, and back in one task: no frame can be drawn while it is out.
//   "until-told": out until the page has been told 0 by itself, then back: as the check that was red.
//   "after-frames": out for three drawn frames, then back.
//   npm run build && npm run trial -- trials/cover-why.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

setTimeout(() => {
  console.error("cover-why: over four minutes, stopped: something waited with no end");
  process.exit(2);
}, 4 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  // The stand-in relay: it keeps nothing and says yes to everything; the room is this one visitor's alone.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1]?.id, true, ""]));
    else if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  await ctx.addInitScript(() => {
    const log = (window.__log = []);
    const put = (what, more) => void log.push({ at: Math.round(performance.now() * 10) / 10, what, ...more });
    window.__put = put;
    const Real = window.ResizeObserver;
    let made = 0;
    window.ResizeObserver = class extends Real {
      constructor(fn) {
        const n = ++made;
        super((entries, self) => {
          for (const e of entries) if (/^(bar|id)\b/.test(e.target.className || "")) put("size", { watcher: n, part: e.target.className.split(" ")[0], high: Math.round(e.contentRect.height) });
          fn(entries, self);
        });
      }
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => raf((t) => (log.at(-1)?.what === "frame" && performance.now() - log.at(-1).at < 2 ? null : put("frame"), fn(t)));
  });
  const page = await ctx.newPage();
  const errors = [];
  let hold = 0;
  let held = 0;
  // The room's connection service: never reached. While "hold" is set it takes that long to say no.
  await ctx.route("https://bitblocks-ice.bitunlock.workers.dev/**", async (route) => {
    if (hold) {
      held++;
      await new Promise((done) => setTimeout(done, hold));
    }
    await route.abort().catch(() => {});
  });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await page.waitForFunction(() => (document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".hotbar button").length ?? 0) > 0 && !!window.__nswpTest?.controls, null, { timeout: 60000 });
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.__nswpTest.joinRoom("another-room", true)).catch((e) => console.log("join", String(e).slice(0, 200)));
  await page.waitForTimeout(1000);
  const rounds = [];
  for (let i = 0; i < 5; i++) for (const how of ["one-task", "until-told", "after-frames"]) {
    const got = await page.evaluate(async (how) => {
      const { controls, hud } = window.__nswpTest;
      const host = document.querySelector("nswp-hud");
      const log = window.__log;
      const rest = (ms) => new Promise((done) => setTimeout(done, ms));
      const until = async (is, ms) => { const end = performance.now() + ms; while (!is() && performance.now() < end) await rest(5); return is(); };
      // Right and quiet to begin with: `resize` has the keeper measure again.
      dispatchEvent(new Event("resize"));
      await rest(700);
      const before = controls.cover().bottom;
      log.length = 0;
      const stop = controls.onCover((c) => window.__put("cover", { bottom: c.bottom }));
      const stopChanges = controls.subscribe(() => window.__put("change"));
      host.style.display = "none";
      window.__put("out");
      let told = true;
      if (how === "one-task") controls.setCover(hud.cover());
      else if (how === "until-told") told = await until(() => controls.cover().bottom === 0, 3000);
      else {
        for (let n = 0; n < 3; n++) await new Promise((done) => requestAnimationFrame(done));
        told = await until(() => controls.cover().bottom === 0, 3000);
      }
      host.style.display = "";
      window.__put("back");
      const back = performance.now();
      const right = await until(() => controls.cover().bottom === before, 1500);
      const took = right ? Math.round(performance.now() - back) : null;
      await rest(100);
      stop();
      stopChanges();
      const from = log.find((l) => l.what === "out").at;
      return { how, before, told, took, log: log.map((l) => ({ ...l, at: Math.round(l.at - from) })) };
    }, how);
    rounds.push(got);
    const n = (what, a, b) => got.log.filter((l) => l.what === what && l.at >= a && l.at <= b).length;
    const back = got.log.find((l) => l.what === "back").at;
    console.log(JSON.stringify({ how: got.how, before: got.before, toldZero: got.told, backAfterMs: back, rightAgainMs: got.took, framesWhileOut: n("frame", 0, back), framesAfter: n("frame", back, 1e9), sizesWhileOut: n("size", 0, back), sizesAfter: n("size", back, 1e9), changesWhileOut: n("change", 0, back), changesAfter: n("change", back, 1e9) }));
    console.log("   " + got.log.filter((l) => l.what !== "frame").map((l) => `${l.at}:${l.what}${l.part ? `(${l.part} ${l.high}, watcher ${l.watcher})` : l.bottom !== undefined ? `(${l.bottom})` : ""}`).join(" ").slice(0, 1500));
  }
  for (const how of ["one-task", "until-told", "after-frames"]) {
    const mine = rounds.filter((r) => r.how === how);
    console.log(`${how}: right again within 1.5 s in ${mine.filter((r) => r.took !== null).length} of ${mine.length}`);
  }
  console.log("page errors:", errors.length, errors[0] ?? "");
} finally {
  await browser.close();
}
