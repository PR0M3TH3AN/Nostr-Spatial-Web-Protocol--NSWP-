// Arriving through a door in a headset facing the room (docs/backlog/arrive-facing-the-room.md). In a made-up Quest 3,
// the browser's "a session may carry on" (`sessiongranted`) is stood in for by the event itself, with the head turned
// 90° and then 180° from the way the world faces its arrival place. Each time, the session starts with no press, the
// rig is turned once about the head by the head's yaw, and the visitor then looks the way the world meant, without
// moving. A session started by a press is not turned. Pictures in SHOTS/arrive-facing/ (never committed).
//
// Sealed: no host resolves, every request answered here, no relay answered. Real: the Grove as built, the kit.
// Made up: the headset (iwer, whose local-floor space is its own world's, not turned to the head at a session's
// start, so a head turned before the session is turned in its pose too), and the browser's grant.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/arrive-facing.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("arrive-facing: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.localhost";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const shots = join(SHOTS, "arrive-facing");
mkdirSync(shots, { recursive: true });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** The Grove in a made-up headset whose head is turned `head` degrees (to the left) before anything starts. */
const open = async (head) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__xr.quaternion.set(0, ${Math.sin((head * Math.PI) / 360)}, 0, ${Math.cos((head * Math.PI) / 360)}); window.__nswpTrial = { gate: true };`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.state?.vrSupported !== undefined), 60000);
  return { ctx, page, errors, until, ev };
};

/** Where the visitor's head is and looks, in the world: the camera's own, as drawn. */
const headNow = (ev) =>
  ev(() => {
    const t = window.__nswpTest;
    return { heading: t.heading(), faced: t.faced() };
  });

const angle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

try {
  for (const head of [90, 180]) {
    const { ctx, page, errors, until, ev } = await open(head);
    const before = await headNow(ev);
    // The browser says a session may carry on: no press at all.
    await ev(() => navigator.xr.dispatchEvent(new Event("sessiongranted")));
    const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 20000);
    check(`head ${head}°: the carried session starts with no press`, !!presenting, await ev(() => window.__nswpTest.state.xr));
    const faced = await until(() => ev(() => window.__nswpTest.faced()), 10000);
    await page.waitForTimeout(600);
    const after = await headNow(ev);
    const looks = await ev(() => window.__nswpTest.headLook?.() ?? null);
    await page.screenshot({ path: join(shots, `head-${head}.png`) });
    check(`head ${head}°: turned once by the head's yaw taken away (${-head}°)`, faced !== null && Math.abs(angle(faced + head)) < 2, { faced, before, after });
    check(`head ${head}°: the rig's heading moved by that turn, so the head looks the world's way`, Math.abs(angle(after.heading - before.heading + head)) < 2, { before: before.heading, after: after.heading });
    check(`head ${head}°: the head looks along the arrival place's facing`, !!looks && Math.abs(angle(looks.yaw - before.heading)) < 2, { looks, before: before.heading });
    // Never again in the visit: a second second of frames leaves the heading where it is.
    await page.waitForTimeout(1000);
    check(`head ${head}°: once only`, Math.abs(angle((await headNow(ev)).heading - after.heading)) < 0.5, await headNow(ev));
    check(`head ${head}°: nothing thrown`, errors.length === 0, errors);
    await ctx.close();
  }

  // A session started by a press in this page: the visitor faces the screen they pressed; it is not turned.
  {
    const { ctx, page, errors, until, ev } = await open(90);
    const before = await headNow(ev);
    const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
    const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
    for (let tries = 0; tries < 3 && !(await presenting()); tries++) {
      await until(() => enter.isVisible(), 30000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await until(presenting, 20000);
    }
    check("pressed: the session starts", await presenting(), await ev(() => window.__nswpTest.state.xr));
    await page.waitForTimeout(1200);
    const after = await headNow(ev);
    // For contrast: the head turned 90° and left so, as a carried session was before.
    await page.screenshot({ path: join(shots, "pressed-head-90-not-turned.png") });
    check("pressed: not turned", after.faced === null && Math.abs(angle(after.heading - before.heading)) < 0.5, { before, after });
    check("pressed: nothing thrown", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results, pictures: shots }, null, 2));
if (fail.length) {
  console.error(`arrive-facing: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("arrive-facing: all passed");
