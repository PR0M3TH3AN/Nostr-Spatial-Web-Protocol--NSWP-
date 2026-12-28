// After building Forge, run node trials/forge-quest-tour.mjs [desk|headset].
// No server. One fresh browser profile, the build's own headers, stereo IWER
// on request. DIST selects the joined build. No WebSocket routing or login.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const origin = "https://forge.bitblocks.network", dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
const headset = process.argv[2] === "headset";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary",
  ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const headers = siteRules(dist);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") +
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => { window.__tourHash = location.hash; });
  const errors = [], reads = [];
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    const file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    if (path.endsWith(".json")) reads.push(path);
    // A stop that cannot be read must still give the visitor a way out.
    if (path === "/ravine.json") return fulfill(route, { status: 404, body: "missing" });
    return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("dialog", d => { errors.push(d.type()); void d.dismiss().catch(() => {}); });
  page.on("pageerror", e => errors.push(e.message));
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 90000 });
  const ready = () => wait(() => window.__nswpTest?.state["forge-ready"]);
  const run = async id => assert.ok(await page.evaluate(id => window.__nswpTest.controls.run(id), id), id);
  const panel = page.getByLabel("Forge worlds", { exact: true });
  const strip = page.getByRole("navigation", { name: "Quest tour" });
  const button = (parent, id) => parent.locator('[data-id="' + id + '"]');
  const wrist = async () => {
    await wait(() => window.__nswpTest.state.xr === "presenting");
    await page.evaluate(() => {
      const left = window.__xr.controllers.left;
      left.position.set(.17, 1.24, -.43);
      left.quaternion.set(-.270598, -.653281, .270598, .653281);
      window.__nswpTest.controls.signal("show:my-worlds");
    });
  };
  async function press(id, parent = panel) {
    if (!headset) return button(parent, id).click();
    await wait(id => {
      const t = window.__nswpTest;
      const row = t.controls.view().sections.find(s => s.id === "my-worlds")?.items.find(i => i.id === id);
      return row && t.console.sheet.whereIs(row.label);
    }, id);
    assert.ok(await page.evaluate(id => {
      const t = window.__nswpTest;
      return t.console.pressLabelled(t.controls.view().sections.find(s => s.id === "my-worlds").items.find(i => i.id === id).label);
    }, id), id);
  }
  async function arrive(id) {
    await page.waitForURL(url => url.search === "?tour=" + id);
    await ready();
    const state = await page.evaluate(() => {
      const t = window.__nswpTest;
      return { id: t.state["forge-tour"], saved: t.state.forge.saved, arrival: window.__tourHash,
        editor: t.controls.view().sections.some(s => s.items.some(i => i.id === "fg-save")) };
    });
    assert.equal(state.id, id);
    assert.ok(!state.saved && !state.editor);
    if (headset) {
      assert.match(state.arrival, /^#nswp=/);
      await wrist();
    } else await strip.waitFor();
  }

  await page.goto(origin + "/?tour=worlds");
  await ready();
  const first = await page.evaluate(() => window.__nswpTest.state.forge.root);
  await run("fg-tab-lighting");
  await wait(() => window.__nswpTest.controls.run("fg-sky", "#102030"));
  await wait(root => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.root !== root, first);
  const drawing = await page.evaluate(() => window.__nswpTest.state.forge.root);
  if (headset) {
    await run("vr");
    await wrist();
  }
  // Its own list, open by its address; My Worlds' one row is the dev world's (trials/forge-dev-world.mjs).
  assert.ok(!reads.some(p => ["/pump-house.json", "/pump-dusk.json", "/woodland.json"].includes(p)));
  await press("fg-filter-rooms");
  await wait(() => {
    const items = window.__nswpTest.controls.view().sections.find(s => s.id === "my-worlds")?.items ?? [];
    return items.some(i => i.id === "fg-filter-rooms" && i.on) &&
      !items.some(i => i.id === "fg-visit-ravine") && items.some(i => i.id === "fg-visit-pump-house");
  });
  // A joined catalogue may put rooms below the wrist fold. The directory
  // and travel controls themselves must always be reachable without scrolling.
  if (headset) {
    await wait(() => window.__nswpTest.controls.view().sections.some(s => s.items.some(i => i.id === "fg-visit-pump-house")));
    await run("fg-visit-pump-house");
  } else await press("fg-visit-pump-house");
  await arrive("pump-house");
  assert.ok(reads.includes("/pump-house.json") && !reads.includes("/pump-dusk.json"));
  if (!headset) {
    assert.match(await button(strip, "fg-tour-worlds").innerText(), /\d+ of \d+/);
    assert.match(await button(strip, "fg-tour-next").getAttribute("aria-label"), /Pump House at dusk/);
  }
  await press("fg-tour-next", strip);
  await arrive("pump-dusk");
  await press("fg-tour-previous", strip);
  await arrive("pump-house");
  if (headset) await press("fg-tour-all");
  else {
    await button(strip, "fg-tour-worlds").click();
    await page.getByRole("button", { name: /All tour stops/ }).click();
  }
  await wait(() => window.__nswpTest.controls.view().sections.some(s => s.items.some(i => i.id === "fg-visit-ravine")));
  await run("fg-visit-ravine");
  await page.waitForURL(url => url.search === "?tour=ravine");
  await wait(() => window.__nswpTest?.state["forge-error"]);
  await run("back-to-forge");
  await page.waitForURL(url => url.search === "?tour=return");
  await ready();
  await wait(root => window.__nswpTest.state.forge.root === root, drawing);
  assert.deepEqual(errors, []);
  console.log("PASS · Quest tour", headset ? "stereo IWER" : "desk", "· both directions, failed stop, drawing restored");
} finally {
  await browser.close();
}
