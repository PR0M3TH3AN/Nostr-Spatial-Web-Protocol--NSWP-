// Do the tests under My Worlds → Performance tests open, and the way back, from a large world that isn't saved, signed in, and
// while a large save is on its way? A made-up account, no outside network. In a headset nobody may see the browser's own
// "Leave site?", so any question fails this, and is answered the way an unseen one is: the page stays.
// node --import tsx trials/forge-tests-open.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { newRecipe, normalize as recipeOf } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-tests-open: over 6 minutes"); process.exit(2); }, 360000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : got); if (!ok) bad++; };
// As many tufts of grass as a world can hold, at places that don't pack.
const recipe = newRecipe(7), s = (recipe.studio = studio());
let n = 7919;
const next = () => (n = (n * 48271) % 2147483647);
s.plants = Array.from({ length: 16384 }, () => ({ kind: "grass", x: (next() % 60000) - 30000, z: (next() % 60000) - 30000, scale: 60 + (next() % 80) }));
const large = Buffer.from(JSON.stringify(recipeOf(recipe)));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const asked = [], errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/large-world.json") return fulfill(route, { status: 200, headers: siteRules(dist)("/"), contentType: "application/json", body: large });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  // The trial's own way to the next world is no press in the Forge: there the question is right, and is answered with yes.
  let moving = false;
  page.on("dialog", (d) => { if (moving) return void d.accept().catch(() => {}); asked.push(d.type() + " at " + page.url().slice(origin.length)); void d.dismiss().catch(() => {}); });
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  const label = (id) => page.evaluate((id) => {
    const item = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id);
    return item && !(typeof item.hidden === "function" ? item.hidden() : item.hidden) ? String(typeof item.label === "function" ? item.label() : item.label) : "";
  }, id);
  /** A press of a real mouse first: a browser asks only where somebody has touched the page. */
  async function world() {
    moving = true;
    await page.goto(origin + "/?recipe=/large-world.json");
    moving = false;
    await ready();
    const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await start.isVisible().catch(() => false)) await start.click();
    else await page.mouse.click(590, 450);
    await page.waitForFunction(() => window.__nswpTest.state.forge.ready);
  }
  const press = (id) => page.evaluate((id) => window.__nswpTest.controls.run(id), id);
  /** Whether the page changed to this address. What stands in its way is told. */
  async function goes(name, id, to) {
    const before = asked.length;
    await press(id);
    const went = await page.waitForURL((u) => u.pathname + u.search === to, { timeout: 15000, waitUntil: "commit" }).then(() => true, () => false);
    check(name + ": opens, and nothing is asked", went && asked.length === before, (went ? "it opened" : "it stayed") + "; asked: " + (asked.slice(before).join() || "nothing") +
      (went ? "" : "; the page says: " + await page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note ?? "")));
    return went;
  }
  for (const [name, id, to] of [["speed test", "fg-test-stress640", "/?example=stress640"], ["trees, land and sea", "fg-test-palmbay640", "/?example=palmbay640"]]) {
    await world();
    if (!await goes(name + ", from a large unsaved world", id, to)) continue;
    await ready();
    await page.mouse.click(590, 450);
    if (await goes(name + ", back to Forge", "back-to-forge", "/")) {
      await ready();
      // Nobody has named it, so it is called by the day it was begun (src/day-names.ts).
      const rows = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.map((i) => String(typeof i.label === "function" ? i.label() : i.label)));
      const day = /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day (morning|afternoon|evening|night)\b/;
      let there = [];
      for (let i = 0; i < 60 && !there.some((l) => day.test(l)); i++) { there = await rows(); await page.waitForTimeout(250); }
      console.log("     rows:", there.filter((l) => day.test(l)).join(" | "));
      check(name + ": the unsaved world is in My Worlds afterwards", there.some((l) => day.test(l)), JSON.stringify(there).slice(0, 600));
    }
  }
  // While a large save is on its way.
  await world();
  kept.slow = 1200;
  await press("fg-save");
  await page.waitForTimeout(2500);
  await goes("speed test, while a large world is being saved", "fg-test-stress640", "/?example=stress640");
  kept.slow = 0;
  // Where the drawing can't be kept, the page stays, and says why beside the tests.
  await world();
  // It was saved above, so something new has to stand in it. The device keeps that too, before it is full.
  const saved = await page.evaluate(() => window.__nswpTest.state.forge.root);
  await press("fg-tab-lighting");
  await page.waitForFunction(() => window.__nswpTest.controls.run("fg-sky", "#102030"), null, { polling: 100 });
  await page.waitForFunction((was) => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.root !== was, saved);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const no = () => { throw new DOMException("This device is full.", "QuotaExceededError"); };
    Storage.prototype.setItem = no;
    IDBObjectStore.prototype.put = no;
  });
  await press("fg-test-stress640");
  await page.waitForTimeout(2500);
  const why = await label("fg-test-why");
  if (shots) await page.screenshot({ path: join(shots, "tests-open-why.png") });
  check("a world that can't be kept isn't left", !page.url().includes("example="));
  check("and the reason stands beside the tests", why === "Not opened. This device is full.", JSON.stringify(why));
  check("no page errors", !errors.length, errors.join(" | "));
} finally {
  await browser.close();
}
console.log(bad ? `forge-tests-open: ${bad} FAILED` : "forge-tests-open: all checks passed");
process.exit(bad ? 1 : 0);
