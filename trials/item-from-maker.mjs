// An item kept on its maker's own site, held in another world (protocol/17-items.md, "Where a file is fetched from";
// docs/plans/item-files-from-their-makers.md). The owner, 2026-12-04: "Their worlds can host items they make and
// anyone on anyworld if they are allowed should be able to use them".
//
// In this checkout's Gallery under its built rules (items allowed), at a desk: an item made by someone else, its model
// at `https://maker.example/items/<sha256>.glb` and nowhere else, is taken in hand.
//   - its model is asked for at the maker's site, first, and answers with the file its note names;
//   - the maker's site is sent no cookie and no referrer;
//   - with the visitor's stricter choice on ("Only load files from hosts I use"), the maker's site is never asked;
//   - no page errors.
// What is real: the Gallery as built, its rules, the kit in it. Stand-ins: the maker's site, every relay (closed, but
// for the item's note), and the kit's own file host (refused: the file must come from the maker). Sealed: every other
// request is refused.
//
//   npm run build && npm run trial -- trials/item-from-maker.mjs
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4396`;
const MAKER = "https://maker.example";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };

// The tin mug's words and model, made by a stand-in maker whose site keeps its file.
const mug = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "tin-mug");
const bytes = readFileSync(join(NSWP, "sites", "items", "models", `${mug.model.sha256}.glb`));
const sha = createHash("sha256").update(bytes).digest("hex");
const at = `${MAKER}/items/${sha}.glb`;
const key = new Uint8Array(createHash("sha256").update("item-from-maker stand-in maker").digest());
const words = { ...mug, d: "makers-mug", title: "A maker's mug", model: { url: at, sha256: sha } };
delete words.thumb;
const NOTE = core.finalizeEvent(core.buildItem({ ...words, now: Math.floor(Date.now() / 1000) }), key);
const COORD = `${NOTE.kind}:${NOTE.pubkey}:makers-mug`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`item-from-maker: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const strict of [false, true]) {
    const n = (s) => `${strict ? "stricter choice on" : "as it comes"}: ${s}`;
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    const asked = [];
    try {
      await ctx.addInitScript(() => {
        window.__nswpTrial = { gate: true };
      });
      if (strict) await ctx.addInitScript(() => {
        try {
          localStorage.setItem("nswp:files-own-hosts", "on");
        } catch {
          /* not this page's storage */
        }
      });
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
        ws.onMessage((m) => {
          let msg;
          try { msg = JSON.parse(String(m)); } catch { return; }
          if (msg[0] !== "REQ") return;
          const [, sub, ...filters] = msg;
          if (filters.some((f) => f.kinds?.includes(NOTE.kind) && f.authors?.includes(NOTE.pubkey))) ws.send(JSON.stringify(["EVENT", sub, NOTE]));
          ws.send(JSON.stringify(["EOSE", sub]));
        });
      });
      await ctx.route("**/*", (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin === MAKER) {
          const h = req.headers();
          asked.push({ path: url.pathname, origin: h.origin ?? null, referer: h.referer ?? null, cookie: h.cookie ?? null });
          if (url.pathname === `/items/${sha}.glb`) return fulfill(route, { status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: bytes });
          return fulfill(route, { status: 404, contentType: "text/plain", headers: { "access-control-allow-origin": "*" }, body: "not here" });
        }
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
      const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
      const ev = (fn, a) => page.evaluate(fn, a);
      await page.goto(`${WORLD}/`, { timeout: 120000 });
      await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120000);
      const held = await ev((c) => window.__nswpTest.hold(c), COORD);
      check(n("the maker's item is taken in hand"), held?.ok === true, held);
      await page.waitForTimeout(2500);
      const model = asked.filter((a) => a.path === `/items/${sha}.glb`);
      if (!strict) {
        check(n("its model is asked for at the maker's site, and answers with the file its note names"), model.length >= 1, asked);
        check(n("the maker's site is sent no cookie and no referrer"), model.length >= 1 && model.every((a) => !a.cookie && !a.referer), model);
        results[n("the Origin the maker's site was sent")] = model[0]?.origin ?? null;
      } else {
        check(n("the maker's site is never asked"), asked.length === 0, asked);
      }
      check(n("no page errors"), errors.length === 0, errors);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `\nitem-from-maker: ${fail.length} failed` : "\nitem-from-maker: all passed");
process.exit(fail.length ? 1 : 0);
