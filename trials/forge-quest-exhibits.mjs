// Build with --quest-tour, then sh scripts/heavy.sh node trials/forge-quest-exhibits.mjs [lantern van weather ...]
// DIST can point to a staged build. Keep expected stops independent of the build:
// losing a registration must fail the trial, even when the other stops open.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const expected = [
  "lantern", "cabin", "guard", "van", "cast", "tidekeeper", "movement",
  "furniture", "surfaces", "daylight", "grass", "landforms", "layers", "camp", "weather",
];
const ids = process.argv.length > 2 ? process.argv.slice(2) : expected;
for (const id of ids) assert.match(id, /^[a-z][a-z0-9-]{0,31}$/);
const origin = "https://forge.bitblocks.network";
const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
const pictures = join(ROOT, ".shots/quest/exhibits");
mkdirSync(pictures, { recursive: true });
const headers = siteRules(dist);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary",
  ".svg": "image/svg+xml", ".wasm": "application/wasm" };

async function check(ctx, id) {
  const page = await ctx.newPage(), errors = new Set();
  page.setDefaultTimeout(15000);
  page.on("dialog", d => { errors.add(d.type() + ": " + d.message()); void d.dismiss().catch(() => {}); });
  page.on("pageerror", e => errors.add(e.stack ?? e.message));
  page.on("crash", () => errors.add("Page crashed"));
  page.on("console", m => {
    const message = m.text();
    // Chromium also logs client errors for requests deliberately blocked by the seal.
    if ((m.type() === "error" && !message.startsWith("Failed to load resource:")) ||
        /THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(message))
      errors.add(message.slice(0, 600));
  });
  const shot = suffix => page.screenshot({ path: join(pictures, id + suffix + ".png") });
  const run = async action => {
    assert.ok(await page.evaluate(key => window.__nswpTest.controls.run(key), action), action);
  };
  const waitRow = (action, on) => page.waitForFunction(([key, value]) => {
    const row = window.__nswpTest.controls.view().sections.find(s => s.id === "my-worlds")?.items.find(a => a.id === key);
    return row && (value === null || row.on === value);
  }, [action, on ?? null]);
  try {
    await page.goto(origin + "/?tour=" + id, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(() => {
      const s = window.__nswpTest?.state;
      return s?.["forge-error"] || s?.["forge-ready"];
    }, null, { timeout: 60000 });
    const state = await page.evaluate(() => {
      const t = window.__nswpTest, s = t.state;
      return { ready: s["forge-ready"], id: s["forge-tour"], failed: s["forge-error"],
        fallback: s["forge-arrival-fallback"], stage: s["forge-failure-stage"], saved: s.forge?.saved,
        editing: t.controls.view().sections.some(section => section.items.some(row => row.id === "fg-save")) };
    });
    assert.ok(!state.failed && state.ready && state.id === id, "Unexpected arrival " + JSON.stringify(state));
    if (["cabin","guard","lantern"].includes(id)) assert.equal(state.fallback,undefined, "Room landing failed: " + JSON.stringify(state.fallback));
    assert.ok(!state.saved && !state.editing, "Exhibit opened as an editable world");
    await page.getByRole("navigation", { name: "Quest tour" }).waitFor();
    await waitRow("fg-tour-return");
    await page.waitForTimeout(800);
    await shot("");
    // The bunker's light was finished ahead of time and is all there is, so nothing offers to switch it off.
    if (id === "guard") assert.ok(!await page.evaluate(() => window.__nswpTest.controls.view().sections.some(s => s.items.some(row => row.id === "fg-access-room-light"))), "guard · offers to switch its only light off");
    if (["cabin", "lantern"].includes(id)) {
      // Use the same actions and getters as the visitor. A preview override
      // can accept every press while silently pinning the value.
      const keys = ["fg-access-room-light"];
      const lighting = () => page.evaluate(ids => {
        const rows = window.__nswpTest.controls.view().sections.flatMap(s => s.items);
        return ids.map(key => rows.find(row => row.id === key)?.on);
      }, keys);
      const before = await lighting();
      assert.ok(before.every(value => typeof value === "boolean"), id + " · missing room lighting controls");
      for (const [i, key] of keys.entries()) {
        await run(key);
        assert.deepEqual(await lighting(), before.map((v, j) => i === j ? !v : v), id + " · toggle " + key);
        await run(key);
        assert.deepEqual(await lighting(), before, id + " · restore " + key);
      }
    }
    if (id === "weather") {
      const preview = "fg-access-weather";
      await waitRow(preview);
      await run(preview);
      await waitRow(preview + "-rain", true);
      await page.waitForTimeout(6000);
      await shot("-rain");
      await run(preview + "-mist");
      await waitRow(preview + "-mist", true);
      await waitRow(preview + "-fog", true);
      await page.waitForTimeout(800);
      await shot("-fog");
      await run(preview + "-fog");
      await waitRow(preview + "-fog", false);
      await page.waitForTimeout(800);
      await shot("-no-fog");
      await run(preview + "-end");
      await waitRow(preview);
    }
    assert.ok(!await page.evaluate(() => window.__nswpTest.state["forge-error"]), "Late Forge error");
    assert.deepEqual([...errors], []);
  } catch (e) {
    await shot("-failed").catch(() => {});
    console.error("FAIL", id, e.message, ...errors);
    return false;
  } finally {
    await page.close().catch(() => {});
  }
  console.log("PASS", id);
  return true;
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 940 }, serviceWorkers: "block" });
  await ctx.routeWebSocket(/^wss?:\/\//, socket => socket.close());
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.protocol === "blob:" || url.protocol === "data:") return route.continue();
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    const file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file) });
  });
  const failed = [];
  for (const id of ids) if (!await check(ctx, id)) failed.push(id);
  if (failed.length) throw Error("Exhibits failed: " + failed.join(", "));
  console.log("PASS", ids.length, "Quest exhibits on desktop:", pictures);
} finally {
  await browser.close();
}
