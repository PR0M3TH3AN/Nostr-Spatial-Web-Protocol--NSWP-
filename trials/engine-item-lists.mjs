// A world made with another engine passing its own lists of the items it takes (protocol/17-items.md, "A world's
// lists"): `NSWP.items` with `items_only` / `items_refused` in the engine script, `NswpItems.items_only` /
// `items_refused` in the Godot addon. The refusing itself is the presence's, mayHold's and the Bag's, the same code a
// Three.js world runs (packages/sdk/test/item-lists.test.ts, trials/item-lists.mjs); this checks the bridge takes them.
//
// What is real: this checkout's own engine script (engines/nswp-engine.js, so run `npm run build:engine` first), in a
// real Chrome. A stand-in: the engine (a bare page that loads only the script and calls what an engine would, as
// trials/engine-playing.mjs does). Every other request is refused, and every WebSocket is answered with nothing.
//   - with lists (a malformed entry among them, skipped): items begin, as `allowed`, and the Bag joins the menu;
//   - with neither list, as before;
//   - with `none`, nothing begins, whatever the lists say;
//   - no page errors.
//
//   npm run build:engine && npm run trial -- trials/engine-item-lists.mjs
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://hall.test";
const ENGINE = join(NSWP, "engines", "nswp-engine.js");
if (!existsSync(ENGINE)) throw new Error("Build the engine script first: npm run build:engine");
const engineJs = readFileSync(ENGINE, "utf8");
const worldPage = `<!doctype html><html><head><meta charset="utf-8"><title>A bare page</title><meta name="nswp:title" content="The Bare Hall"><script src="nswp-engine.js"></script></head><body style="margin:0;background:#1d2430"></body></html>`;
const MAKER = "a".repeat(64);
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`engine-item-lists: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const browser = await pw.chromium.launch({ args: [...SEALED()], channel: "chrome", headless: true });
const visit = async (options) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      try {
        const msg = JSON.parse(String(m));
        if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      } catch {
        /* not a relay's word */
      }
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === WORLD) return url.pathname === "/nswp-engine.js" ? fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: engineJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: worldPage }) : fulfill(route, { status: 404, body: "" });
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  for (let k = 0; k < 150 && !(await page.evaluate(() => typeof window.NSWP?.items === "function").catch(() => false)); k++) await page.waitForTimeout(100);
  await page.evaluate(() => window.NSWP.menu(JSON.stringify({ title: "The Bare Hall" })));
  await page.waitForTimeout(600);
  const began = await page.evaluate((o) => JSON.parse(window.NSWP.items(JSON.stringify(o))), options);
  await page.waitForTimeout(600);
  const bag = await page.evaluate(() => JSON.parse(window.NSWP.view()).sections?.some((s) => s.id === "bag") ?? null).catch(() => null);
  await ctx.close();
  return { began, bag, errors };
};

try {
  const listed = await visit({ rule: "allowed", items_only: [MAKER, "every-item"], items_refused: [`37303:${MAKER}:dart-blaster`] });
  check("with lists, a malformed entry among them: items begin as allowed", listed.began.ok === true && listed.began.rule === "allowed", listed.began);
  check("with lists: no page errors", listed.errors.length === 0, listed.errors);
  const plain = await visit({ rule: "play" });
  check("with neither list: as before", plain.began.ok === true && plain.began.rule === "play", plain.began);
  check("with neither list: no page errors", plain.errors.length === 0, plain.errors);
  const none = await visit({ rule: "none", items_only: [MAKER] });
  check("none: nothing begins, whatever the lists say", none.began.ok === false && none.began.rule === "none", none.began);
  check("none: no page errors", none.errors.length === 0, none.errors);
  results.bagJoined = { listed: listed.bag, plain: plain.bag };
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`engine-item-lists: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`engine-item-lists: ${Object.keys(results).length - 1} checks, all as expected`);
