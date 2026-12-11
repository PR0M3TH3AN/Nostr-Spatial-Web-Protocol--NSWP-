// What a visitor holds, on a flat screen (docs/plans/games-with-items.md, step 6): placed by shares of the view, the
// same rule at a desk and on a phone either way up (held-view.ts, the playground's D178 hold), and clear of the bar
// and the thumb buttons. Seen from the holder's own view at five screen shapes, the kit's hold and a few others tried
// beside it; and what the menu covers, as any world's code reads it (`controls.cover()` and its CSS variables).
//
// What is real: this checkout's Grove (sites/grove/dist; `npm run build` first), served with its own built rules, the
// kit's items and play in it, the dart blaster's model and new note (sites/items/items.json), its clip with the darts in it.
// A stand-in: the blaster's note signed by a key made for the run, never the publisher's, answered by this script as
// every relay. Nothing leaves this machine; nothing on disk is changed but the pictures.
//
//   npm run trial -- trials/held-view.mjs
import { SEALED, ROOT as NSWP, HOST, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { existsSync, mkdirSync, readFileSync } = await import("node:fs");
const { extname, join, normalize } = await import("node:path");

const WORLD = `https://${HOST}:4399`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const standIn = new Uint8Array(createHash("sha256").update("held-view stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css" };
const out = join(SHOTS, "held-view");
mkdirSync(out, { recursive: true });
const r = {};
const bad = [];
const want = (name, got, expected) => {
  r[name] = got;
  if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`);
};

const SCREENS = [
  { name: "wide-desk", viewport: { width: 1440, height: 900 } },
  { name: "desk", viewport: { width: 1100, height: 700 } },
  { name: "narrow-window", viewport: { width: 500, height: 800 } },
  { name: "phone-upright", viewport: { width: 390, height: 844 }, touch: true },
  { name: "phone-sideways", viewport: { width: 844, height: 390 }, touch: true },
];
// Holds tried beside the kit's (D178), on two of the screens: more turned in, to show the clip by turning; nearer and
// lower; and the kit's as it was before this step (by metres, turned 0.1 rad: shown by the build of main).
const TRIED = [
  { name: "turned-in-0.18", hold: { across: 0.74, down: 0.88, depth: 0.38, widest: 0.3, tallest: 0.62, turn: [0.05, 0.18, 0.04] } },
  { name: "turned-in-0.35", hold: { across: 0.76, down: 0.86, depth: 0.38, widest: 0.3, tallest: 0.62, turn: [0.05, 0.35, 0.06] } },
  { name: "nearer-and-lower", hold: { across: 0.75, down: 0.95, depth: 0.32, widest: 0.34, tallest: 0.7, turn: [0.05, 0.07, 0.02] } },
];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
try {
  for (const screen of SCREENS) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: screen.viewport, ...(screen.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    await ctx.addInitScript(() => {
      window.__nswpTrial = { gate: true };
    });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === REAL && url.pathname.startsWith("/items/")) {
        const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
        return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
      }
      if (url.origin !== WORLD) return route.abort();
      const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
      const on = normalize(join(DIST, path));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] !== "REQ") return;
        if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
        ws.send(JSON.stringify(["EOSE", msg[1]]));
      }),
    );
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${screen.name}: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => /Shader Error/.test(m.text()) && errors.push(`${screen.name}: ${m.text().slice(0, 160)}`));
    const until = async (fn, ms = 60000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const g = await fn(); if (g) return g; } catch { /* not yet */ } await page.waitForTimeout(250); } return null; };
    await page.goto(`${WORLD}/`, { timeout: 180000 });
    await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
    const first = await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
    const second = first.ok ? first : await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
    await until(() => page.evaluate(() => window.__nswpTest.play()?.script === "running"), 20000);
    await page.evaluate(() => window.__nswpTest.face(0, -2));
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() => ({ held: window.__nswpTest.heldOnView(), thumbs: window.__nswpTest.thumbs(), cover: window.__nswpTest.cover(), words: window.__nswpTest.play()?.words }));
    const thumbs = seen.thumbs?.buttons ?? [];
    const overlaps = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    r[screen.name] = { held: second.ok, onView: seen.held, thumbs, cover: seen.cover, words: seen.words };
    want(`${screen.name}: the blaster in hand, shown`, [second.ok, !!seen.held && seen.held.w > 20 && seen.held.h > 20], [true, true]);
    want(`${screen.name}: clear of the thumb buttons`, thumbs.filter((t) => overlaps(seen.held, t)).map((t) => t.label), []);
    want(`${screen.name}: the menu's cover, the same as a world reads it and in its CSS variables`, ["top", "bottom", "left", "right"].every((e) => `${seen.cover.cover[e]}px` === seen.cover.css[e]) && seen.cover.cover.bottom > 0, true);
    await page.screenshot({ path: join(out, `${screen.name}-kit.png`) });
    if (screen.name === "desk" || screen.name === "phone-upright") {
      for (const t of TRIED) {
        await page.evaluate((h) => window.__nswpTest.heldHold(h), t.hold);
        await page.waitForTimeout(600);
        await page.screenshot({ path: join(out, `${screen.name}-tried-${t.name}.png`) });
      }
      await page.evaluate(() => window.__nswpTest.heldHold(null));
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
r.errors = errors;
if (errors.length) bad.push(`page errors: ${errors.join(" | ")}`);
console.log(JSON.stringify(r, null, 1));
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: the blaster held by shares of the view at every screen shape, clear of the thumb buttons, and the menu's cover read as any world reads it.");
