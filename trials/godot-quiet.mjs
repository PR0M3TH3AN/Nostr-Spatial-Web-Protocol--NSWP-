// The Foundry, the Godot example as exported here, opens without a word of error, and its hooks for tests still work.
// It wrote "Parse JSON failed" four times at every opening (seen live, 2026-12-22): four hooks for tests, each read as
// JSON with nothing in it. An error nobody needs hides the next one that matters.
//
//   A. Opened as a visitor opens it, for five seconds: no error from the engine, and none from the page.
//   B. The four hooks, each given a value: where to stand, what to say to the room and the pictures to measure are done
//      (what made-up hands do is `godot-hands`'s to try); then all four taken away again, still with no error.
//
// What is real: the export, its add-on and the kit's engine script, in a real Chrome. Made up: nothing answers a relay.
// Godot's two audio worklets come from the local sites service at the Foundry's own port, so that has to be up.
// `GODOT_DIST` names another export to open instead: an older one, to see the errors.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-quiet.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, SEALED, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = process.env.GODOT_DIST ?? join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const FOUNDRY = `https://${HOST}:${process.env.FOUNDRY_PORT ?? 4309}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".css": "text/css", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
setTimeout(() => {
  console.error("godot-quiet: out of time");
  process.exit(2);
}, 120_000).unref();

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", ...SEALED("127.0.0.1", HOST)] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 600 } });
  await ctx.routeWebSocket(/^wss?:\/\//, () => {});
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== FOUNDRY) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // What the seal itself refuses is the trial's doing, and said by the browser, not by the engine.
  page.on("console", (m) => {
    if ((m.type() === "error" || /ERROR/.test(m.text())) && !/^Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  await page.goto(`${FOUNDRY}/`, { timeout: 60000, waitUntil: "domcontentloaded" });
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(200);
    }
  };
  const report = () => page.evaluate(() => JSON.parse(window.nswpExample ?? "{}"));
  check("it opens", await until(async () => (await report()).ready === true, 60000));
  await page.waitForTimeout(5000);
  check("five seconds of a visitor's opening: no error", errors.length === 0, errors);

  errors.length = 0;
  await page.evaluate(() => {
    window.nswpStandAt = JSON.stringify({ x: 1.5, z: 2, yaw: 0 });
    window.nswpRoomSay = JSON.stringify(["foundry:note", "hello", 1]);
    window.nswpPretendHands = JSON.stringify([{ index: 0, hand: "left", axes: [0, 0, 0, 0], buttons: [], from: [0, 1, 0], towards: [0, 0, -1] }]);
    window.nswpTrialPng = () => "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    window.nswpMeasurePixels = JSON.stringify({ w: 1, h: 1, how: "png", times: 1, n: 1 });
  });
  await page.waitForTimeout(800);
  const after = await report();
  check("what is said to the room is taken", after.room_said !== null && after.room_said !== undefined, after.room_said);
  check("the visitor stands where they are put", after.at?.[0] === 1.5 && after.at?.[1] === 2, after.at);
  const cost = await page.evaluate(() => window.nswpPixelsCost ?? null);
  check("the pictures are measured", !!cost && JSON.parse(cost).rows.length === 1, cost);
  await page.evaluate(() => {
    for (const k of ["nswpStandAt", "nswpRoomSay", "nswpPretendHands", "nswpMeasurePixels"]) delete window[k];
  });
  await page.waitForTimeout(500);
  check("and all of them emptied again: still no error", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `godot-quiet: ${fail.length} not as expected` : "godot-quiet: as expected");
process.exit(fail.length ? 1 : 0);
