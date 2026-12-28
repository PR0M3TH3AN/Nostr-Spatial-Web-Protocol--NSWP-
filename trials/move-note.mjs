// Intense by default in a headset, with a note the first time (docs/backlog/headset-casual-and-intense.md, "Intense
// by default, with a floating note the first time"; the owner, 2026-12-11). In the made-up headset (`?xr=emulate`, a
// Meta Quest 3 as iwer makes one), with `?ask=moving`, since the kit shows the note to no browser a script drives
// otherwise. What should hold:
//   1. A visitor who never chose: in a headset they walk and turn smoothly, with no fade.
//   2. The first time, the menu comes up at the note: what it says, "Move in steps instead" and "Keep moving smoothly".
//   3. Left alone, it goes by itself after MOVE_NOTE.stays seconds, and the smooth way is kept as theirs.
//   4. The next visit, the next session: no note, still smooth.
//   5. Another new visitor presses "Move in steps instead": steps and turns in notches, with the fade, kept, and the
//      note goes.
//   6. A visitor who chose casual before: casual still, and no note.
//   7. A new visitor who leafs through the menu's tabs meanwhile: the menu stays up past those seconds, and goes when
//      they put it away, with the note.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset (iwer). The rows are pressed through the controls' test hook (`run`): what a press is isn't what is tried.
// Sealed: nothing but this machine's own address resolves, and every socket is closed.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/move-note.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4393`;
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".css": "text/css", ".wasm": "application/wasm", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const STAYS = 15;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("move-note: out of time");
  process.exit(2);
}, 300000);
timer.unref();
const refused = new Set();
const errors = [];

/** A visitor's own browser: a context, kept between visits, with what this site kept for them (`kept`, or nothing). */
const visitor = async (kept) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 700 } });
  if (kept) await ctx.addInitScript((k) => { try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("nswp:comfort", k); sessionStorage.setItem("seeded", "1"); } } catch {} }, JSON.stringify(kept));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      refused.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  return ctx;
};
/** Into the world and into the headset; then how they move, and what the headset's menu shows. */
const visit = async (ctx) => {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (fn, ms = 60000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const g = await Promise.resolve().then(fn).catch(() => null);
      if (g) return g;
      await page.waitForTimeout(200);
    }
    return null;
  };
  await page.goto(`${WORLD}/?xr=emulate&ask=moving`, { timeout: 180000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 180000);
  await page.evaluate(() => window.__nswpTest.controls.run("vr"));
  const inVr = await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000);
  const how = () => page.evaluate(() => {
    const c = window.__nswpTest.input().comfort;
    return { move: c.move, turn: c.turn, fade: c.fade, kept: JSON.parse(localStorage.getItem("nswp:comfort") ?? "null") };
  });
  const menu = () => page.evaluate(() => window.__nswpTest.console.describe());
  return { page, until, inVr: !!inVr, how, menu };
};

try {
  // ---- 1 to 3. A visitor who never chose.
  const first = await visitor(null);
  const a = await visit(first);
  check("1. a real session starts in the made-up headset", a.inVr, null);
  const h1 = await a.how();
  check("1. a visitor who never chose walks and turns smoothly, with no fade", h1.move === "smooth" && h1.turn === "smooth" && h1.fade === false, h1);
  let seenAt = 0;
  const shown = await a.until(async () => {
    const d = await a.menu();
    if (d.open && d.section === "how-you-move") {
      seenAt = Date.now();
      return d;
    }
    return null;
  }, 8000);
  check("2. the first time, the menu comes up at the note", !!shown, await a.menu());
  check("2. the note says they move smoothly, how steps go, and where to change it", !!shown && /walk and turn smoothly/.test(shown.note) && /move in steps/.test(shown.note) && /Moving/.test(shown.note), shown?.note);
  check("2. with two presses: steps instead, or keep smooth", !!shown && shown.buttons.includes("Move in steps instead") && shown.buttons.includes("Keep moving smoothly"), shown?.buttons);
  // Painted a few frames later than it comes up, in this slow made-up headset.
  await a.page.waitForTimeout(2500);
  await a.page.screenshot({ path: join(SHOTS, "move-note.png") });
  const gone = await a.until(async () => ((await a.menu()).open ? null : true), (STAYS + 10) * 1000);
  // From when it was first seen here, which is a little after it came up.
  const after = (Date.now() - seenAt) / 1000;
  check(`3. left alone, it goes by itself, after about ${STAYS} seconds`, !!gone && after > STAYS - 5 && after < STAYS + 5, { gone, after });
  const h3 = await a.how();
  check("3. and the smooth way is kept as theirs", h3.kept?.move === "smooth" && h3.kept?.turn === "smooth", h3);

  // ---- 4. The next visit.
  const b = await visit(first);
  await b.page.waitForTimeout(2500);
  const m4 = await b.menu();
  const h4 = await b.how();
  check("4. the next visit: no note, still smooth", !m4.open && h4.move === "smooth", { menu: m4, how: h4 });
  await first.close();

  // ---- 5. Another new visitor presses for steps.
  const second = await visitor(null);
  const c = await visit(second);
  await c.until(async () => ((await c.menu()).section === "how-you-move" ? true : null), 8000);
  await c.page.evaluate(() => window.__nswpTest.controls.run("how-casual"));
  await c.page.waitForTimeout(600);
  const h5 = await c.how();
  const m5 = await c.menu();
  check("5. 'Move in steps instead': steps, turns in notches, the fade, kept as theirs", h5.move === "steps" && h5.turn === "steps" && h5.fade === true && h5.kept?.move === "steps", h5);
  check("5. and the note goes", !m5.open, m5);
  await second.close();

  // ---- 6. Someone who chose casual before.
  const third = await visitor({ move: "steps", turn: "steps", turnStep: 30, narrow: true, fade: true, moveHand: "left" });
  const d = await visit(third);
  await d.page.waitForTimeout(2500);
  const h6 = await d.how();
  const m6 = await d.menu();
  check("6. a visitor who chose casual before: casual still, and no note", h6.move === "steps" && h6.turn === "steps" && !m6.open, { how: h6, menu: m6 });
  await third.close();

  // ---- 7. Someone looking for another tab as the note's time ends.
  const fourth = await visitor(null);
  const e = await visit(fourth);
  await e.until(async () => ((await e.menu()).section === "how-you-move" ? true : null), 8000);
  await e.page.waitForTimeout(4000);
  const leafed = await e.page.evaluate(() => window.__nswpTest.console.press("tabs-right"));
  await e.page.waitForTimeout((STAYS + 3) * 1000);
  const m7 = await e.menu();
  const h7 = await e.how();
  check("7. they leafed through the tabs: the menu is still up after the note's time, and the smooth way is kept", leafed !== false && m7.open && h7.kept?.move === "smooth", { leafed, menu: m7, how: h7 });
  await e.page.evaluate(() => window.__nswpTest.console.press("close"));
  await e.page.waitForTimeout(800);
  const m8 = await e.menu();
  check("7. and put away, it is gone", !m8.open, m8);
  await fourth.close();
  check("no page errors", errors.length === 0, errors);
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nmove-note: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${refused.size ? `; asked of elsewhere and refused: ${[...refused].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`picture: ${join(SHOTS, "move-note.png")}`);
process.exit(fail.length ? 1 : 0);
