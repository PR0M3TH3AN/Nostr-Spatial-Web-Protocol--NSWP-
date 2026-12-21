// The exported page's real engine script in sealed Chrome. The game is a stand-in.
// The bright canvas may be shown only after the game says ready. No device or native XR claim.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, SEALED, fulfill } from "./lib.mjs";
import { chromium } from "playwright-core";

const engine = readFileSync(join(ROOT, "engines/godot/addons/nswp/web/nswp-engine.js"));
const origin = "https://game.test";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
try {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/nswp-engine.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: engine });
    if (u.pathname !== "/") return route.abort();
    return fulfill(route, { status: 200, contentType: "text/html", body:
      '<!doctype html><title>Test game</title><script src="/nswp-engine.js"></script><body style="background:magenta"><canvas></canvas>' });
  });
  await page.goto(origin);
  const state = () => page.evaluate(() => NSWP.crossing());
  const cover = page.locator("nswp-crossing");
  await page.evaluate(() => { NSWP.loading(1); });
  assert.equal(await state(), "arriving");
  assert.equal(await cover.isVisible(), true);
  assert.equal(await cover.evaluate(h => getComputedStyle(h).backgroundColor), "rgb(5, 13, 32)");
  const particles = cover.locator("svg[aria-hidden=true] path");
  assert.deepEqual(await particles.evaluateAll(paths => paths.map(p => p.getAttribute("fill"))),
    ["#3668ad", "#73baff", "#d7edff"]);
  assert.ok(await particles.evaluateAll(paths => paths.every(p => p.getTotalLength() > 0)));
  assert.equal(await cover.locator("canvas").count(), 0);
  await page.evaluate(() => NSWP.ready());
  await cover.waitFor({ state: "hidden" });
  assert.equal(await state(), "none");
  // Simultaneous presses open only one fallback, whose refusal lets the user try again.
  await page.evaluate(() => {
    const dest = JSON.stringify({url:"https://example.com/"});
    NSWP.go(dest);
    NSWP.go(dest);
  });
  const stay = page.getByRole("button", { name: "Stay here" });
  await stay.waitFor({timeout: 3000});
  assert.equal(await stay.count(), 1);
  assert.equal(await state(), "shut");
  await stay.click();
  assert.equal(await state(), "none");
  assert.equal(await cover.isVisible(), false);
  await page.evaluate(() => {
    window.nswp = { navigate: () => Promise.resolve(false) };
    NSWP.go(JSON.stringify({url:"https://example.com/"}));
  });
  await page.waitForFunction(() => NSWP.crossing() === "none", null, { timeout: 3000 });
  // An old refusal after a back-forward cache restore must not reopen a new departure.
  await page.evaluate(() => {
    window.answers = [];
    window.nswp = { navigate: () => new Promise(resolve => window.answers.push(resolve)) };
    NSWP.go(JSON.stringify({ url: "https://example.com/" }));
  });
  await page.waitForFunction(() => window.answers.length === 1);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}));
    NSWP.go(JSON.stringify({ url: "https://elsewhere.example/" }));
  });
  await page.waitForFunction(() => window.answers.length === 2);
  await page.evaluate(() => window.answers[0](false));
  assert.equal(await state(), "shut");
  await page.evaluate(() => window.answers[1](false));
  assert.equal(await state(), "none");
  await page.reload();
  // A world can signal readiness while its user is deciding whether to go.
  await page.evaluate(() => {
    NSWP.go(JSON.stringify({url:"https://example.com/"}));
    NSWP.ready();
  });
  await stay.waitFor({ timeout: 3000 });
  assert.equal(await state(), "shut");
  await stay.click();
  assert.equal(await state(), "none");
  await page.reload();
  await page.evaluate(() => { NSWP.failed("Missing geometry"); NSWP.ready(); });
  assert.equal(await state(), "failed");
  assert.equal(await cover.isVisible(), true);
  assert.ok((await cover.evaluate(h => h.shadowRoot.querySelector("em").textContent)).includes("Missing geometry"));
  assert.deepEqual(errors, []);
  console.log("Engine cover OK: held through download, ready, single fallback, two refusals, failed startup");
} finally {
  await browser.close();
}
