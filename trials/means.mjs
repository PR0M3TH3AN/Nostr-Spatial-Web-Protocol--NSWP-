// A world's meanings heard from real key presses (`controls.means`; docs/plans/intent-in-every-mode.md, step 2), in
// this checkout's Grove under its built rules, at a desk the intense way and then the casual way: F, C held, R, and
// either Ctrl (crouch, held), the number row while `choose` is meant (the bar's keys waiting meanwhile, and back after). Real key presses into
// the page, as a visitor's.
//
// What is real: the Grove as built, its rules, the kit in it, the key presses. Every relay is closed; nothing is
// fetched from anywhere but the Grove's own files.
//
//   npm run trial -- trials/means.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // The world's own code says what can be meant here, as a game's would.
  await page.evaluate(() => {
    window.__heard = [];
    window.__means = window.__nswpTest.controls.means([{ meaning: "use", says: "Take it" }, { meaning: "crouch", says: "Crouch" }, { meaning: "reload", says: "Reload" }]);
    for (const m of ["use", "crouch", "reload"]) window.__means.on(m, (v) => window.__heard.push([m, v]));
  });
  const heard = () => page.evaluate(() => window.__heard);
  // ---- The intense way.
  await page.evaluate(() => window.__nswpTest.fps.setEnabled(true));
  await until(() => page.evaluate(() => window.__nswpTest.moving() === "intense"), 5000);
  await page.mouse.click(550, 350);
  await page.keyboard.press("f");
  await page.keyboard.down("c");
  const crouching = await page.evaluate(() => window.__means.is("crouch"));
  await page.keyboard.up("c");
  await page.keyboard.press("r");
  await page.waitForTimeout(200);
  check("intense: F, C held and let up, R, each heard as meant", JSON.stringify(await heard()) === JSON.stringify([["use", true], ["crouch", true], ["crouch", false], ["reload", true]]) && crouching, { heard: await heard(), crouching });
  // ---- Crouch on either Ctrl too (keys plan, step 1); crouched on Ctrl, F is use as crouched on C (step 2).
  const ctrlHeld = async (key) => {
    await page.evaluate(() => (window.__heard.length = 0));
    await page.keyboard.down(key);
    const down = await page.evaluate(() => window.__means.is("crouch"));
    await page.keyboard.press("f");
    await page.keyboard.up(key);
    await page.waitForTimeout(150);
    return { down, up: await page.evaluate(() => window.__means.is("crouch")), heard: await heard() };
  };
  const crouchOnly = JSON.stringify([["crouch", true], ["crouch", false]]);
  for (const key of ["ControlLeft", "ControlRight"]) {
    const got = await ctrlHeld(key);
    check(`intense: ${key} held crouches and let up stands; F with it held is use`, got.down && !got.up && JSON.stringify(got.heard) === JSON.stringify([["crouch", true], ["use", true], ["crouch", false]]), got);
  }
  // ---- The number row while `choose` is meant: chosen, and the bar's keys wait; back to the bar after.
  const barBefore = await page.evaluate(() => window.__nswpTest.controls.view().keys.hotbar);
  await page.evaluate(() => {
    window.__chose = [];
    window.__choose = window.__nswpTest.controls.means([{ meaning: "choose", says: "Choose a ball" }]);
    window.__choose.on("choose", (n) => window.__chose.push(n));
  });
  const barWhile = await page.evaluate(() => window.__nswpTest.controls.view().keys.hotbar);
  await page.keyboard.press("2");
  await page.waitForTimeout(150);
  const chose = await page.evaluate(() => window.__chose);
  await page.evaluate(() => window.__choose.done());
  const barAfter = await page.evaluate(() => window.__nswpTest.controls.view().keys.hotbar);
  check("the number row chooses while `choose` is meant, the bar's keys waiting, and is the bar's again after", barBefore === true && barWhile === false && JSON.stringify(chose) === "[2]" && barAfter === true, { barBefore, barWhile, chose, barAfter });
  // ---- The casual way: R and C are keys there too; F isn't (a click is the casual way's use).
  await page.evaluate(() => {
    window.__nswpTest.fps.setEnabled(false);
    window.__heard.length = 0;
  });
  await until(() => page.evaluate(() => window.__nswpTest.moving() === "casual"), 5000);
  await page.keyboard.press("f");
  await page.keyboard.press("r");
  await page.waitForTimeout(150);
  check("casual: R heard, F not (a click is the casual way's use)", JSON.stringify(await heard()) === JSON.stringify([["reload", true]]), await heard());
  const casualCtrl = await ctrlHeld("ControlLeft");
  await page.evaluate(() => (window.__heard.length = 0));
  await page.keyboard.down("c");
  const casualC = await page.evaluate(() => window.__means.is("crouch"));
  await page.keyboard.up("c");
  await page.waitForTimeout(150);
  check("casual: Ctrl held crouches, and C still does", casualCtrl.down && !casualCtrl.up && JSON.stringify(casualCtrl.heard) === crouchOnly && casualC && JSON.stringify(await heard()) === crouchOnly, { casualCtrl, casualC, heard: await heard() });
  await page.evaluate(() => (window.__heard.length = 0));
  await page.keyboard.press("r");
  await page.waitForTimeout(150);
  // ---- Put away: nothing more.
  await page.evaluate(() => window.__means.done());
  await page.keyboard.press("r");
  await page.waitForTimeout(150);
  check("put away: nothing more is heard", (await heard()).length === 1, await heard());
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`means: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`means: ${Object.keys(results).length} checks, all as expected`);
