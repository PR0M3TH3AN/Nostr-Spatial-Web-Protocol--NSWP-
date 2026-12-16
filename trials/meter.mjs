// The headset meter in a kit world (packages/core/src/meter.ts; docs/headset-checklist.md, "Measuring the frame rate").
// The Grove opened with ?meter=10&meterTo=192.168.68.82:8898 in a made-up Quest 3: VR starts with no press (the
// browser's grant stood in for), the run counts from 5 s for 10 s, and one `NSWP-METER {...}` line comes to the console
// with frames counted, calls and triangles from the kit's renderer, the run ended by time, and the "Send meter report"
// button on the page, whose address is the laptop's /meter page with that same line after the "#". The button is not
// pressed: nothing is asked of the laptop, and no host the Grove doesn't ask without the meter. Then the Grove without ?meter: no meter, no line.
//
// Sealed: no host resolves, every request answered here, no relay answered. Real: the Grove as built, the kit.
// Made up: the headset (iwer), so frame times are SwiftShader's and mean nothing; only that they were counted.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/meter.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("meter: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

const open = async (query, prepare) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await prepare?.(ctx);
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
  const asked = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      asked.push(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const lines = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => {
    if (m.text().startsWith("NSWP")) lines.push(m.text());
    if (m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()))) errors.push(m.text().slice(0, 300));
  });
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(200); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/${query}`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.state?.vrSupported !== undefined), 60000);
  // The browser says a session may carry on: VR with no press.
  await ev(() => navigator.xr.dispatchEvent(new Event("sessiongranted")));
  const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 20000);
  return { ctx, page, errors, lines, asked, until, ev, presenting };
};

let meterAsked = new Set();
try {
  {
    const { ctx, page, errors, lines, asked, until, presenting } = await open("?meter=10&meterTo=192.168.68.82:8898&meterNote=B%20optimised");
    check("meter: VR starts", !!presenting);
    check("meter: says it is on", lines.some((l) => l.startsWith("NSWP meter on: 10 s")), lines);
    const line = await until(() => lines.find((l) => l.startsWith("NSWP-METER ")), 90000);
    const report = line ? JSON.parse(line.slice("NSWP-METER ".length)) : null;
    check("meter: one report line, as JSON", !!report && lines.filter((l) => l.startsWith("NSWP-METER ")).length === 1, lines);
    if (report) {
      check("meter: the run ended by time, 10 s counted", report.endReason === "time" && !report.endedEarly && Math.abs(report.seconds - 10) < 1, { endReason: report.endReason, seconds: report.seconds });
      check("meter: frames counted, in one part", report.whole.frames > 5 && report.parts.length === 1 && report.parts[0].frames === report.whole.frames, report.whole);
      check("meter: frame times read", report.whole.medianMs > 0 && report.whole.p95Ms >= report.whole.medianMs && report.whole.worstMs >= report.whole.p95Ms, report.whole);
      check("meter: script time read", report.whole.scriptMedianMs !== null, report.whole);
      check("meter: calls and triangles from the kit's renderer", report.whole.calls > 0 && report.whole.triangles > 0, report.whole);
      check("meter: names the world, the kit and the page without its query", !!report.label && !!report.kit && report.page === `${WORLD}/`, { label: report.label, kit: report.kit, page: report.page });
      check("meter: the format", report.format === "nswp-meter/1", report.format);
      check("meter: the run's name from the link, as its note", report.note === "B optimised", report.note);
      // The start-up track: the kit's own marks in order, each from the page's start; the page's cadence said; a run id.
      const kit = (report.startup ?? []).filter((m) => m.by === "kit").map((m) => m.name);
      check("meter: a start-up track from the page's start, with the kit's VR start and first frame, in order", kit[0] === "page start" && report.startup[0].atMs === 0 && kit[1] === "vr start" && kit[2] === "first frame" && report.startup.every((m, i, a) => !i || m.atMs >= a[i - 1].atMs), report.startup);
      check("meter: its run id, and the frame times said to be the page's own", /^[0-9a-f]{16}$/.test(report.run ?? "") && report.cadence === "page", { run: report.run, cadence: report.cadence });
    }
    const href = await until(() => page.evaluate(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Send meter report")), 5000);
    check("meter: the Send meter report button is up", !!href);
    check("meter: nothing asked of the laptop (the button wasn't pressed)", !asked.some((o) => o.includes("192.168.68.82")), [...new Set(asked)]);
    meterAsked = new Set(asked);
    check("meter: VR still on, nothing thrown", (await page.evaluate(() => window.__nswpTest.state.xr)) === "presenting" && errors.length === 0, errors);
    console.log(JSON.stringify({ report }, null, 1));
    // Kept until sent: a reload (the next test's link back into the same world) brings the button back at once, and a
    // real press opens the laptop's drop page with the report after its "#", then keeps it no more.
    await page.reload({ timeout: 60000 });
    await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    const send = page.locator("#nswp-meter-send button").first();
    const back = await until(() => send.textContent().then((t) => t === "Send meter report"), 10000);
    check("meter: after a reload, the unsent report's button is back", !!back, await send.textContent().catch(() => null));
    await page.evaluate(() => {
      const open = window.open;
      window.__opened = [];
      window.open = (...a) => (window.__opened.push(String(a[0])), open.apply(window, a));
    });
    const box = await send.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const opened = (await until(() => page.evaluate(() => window.__opened?.[0]), 5000)) ?? "";
    const carried = opened.includes("#") ? decodeURIComponent(opened.split("#")[1]) : "";
    check("meter: the press opens the laptop's drop page with the report", opened.startsWith("http://192.168.68.82:8898/meter#") && carried === line, { opened: opened.slice(0, 80), same: carried === line });
    check("meter: once sent, nothing is kept, and the button can send it again", (await page.evaluate(() => sessionStorage.getItem("nswp-meter-unsent"))) === null && (await send.textContent()) === "Sent? Send again", await send.textContent());
    await ctx.close();
  }
  {
    // BitBrowser's bridge, made up: it offers the meter and passes back what the page hands it. No ?meter in the address.
    const handed = [];
    const { ctx, page, errors, lines, asked, until, presenting } = await open("", async (c) => {
      await c.exposeFunction("__handBack", (line) => void handed.push(line));
      await c.addInitScript(`window.nswp = { can: (name) => name === "meter", meter: (line) => window.__handBack(line) };`);
    });
    check("visit: VR starts", !!presenting);
    check("visit: the meter is on for the browser's log, unasked", lines.some((l) => l.startsWith("NSWP meter on for this browser's test log")), lines);
    await page.waitForTimeout(9000);
    // Left with VR still on, as a crossing leaves a world: the page's pagehide, sent here, since nothing a trial
    // passes back reaches it from a page that is really unloading (getting the line out then is the browser's part).
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
    const line = await until(() => handed[0], 5000);
    const visit = line ? JSON.parse(line) : null;
    check("visit: one summary handed to the browser on leaving, under 60,000 bytes", handed.length === 1 && Buffer.byteLength(line) <= 60000, { handed: handed.length, bytes: line && Buffer.byteLength(line) });
    if (visit) {
      const run = visit.runs?.[0];
      const kit = (visit.startup ?? []).filter((m) => m.by === "kit").map((m) => m.name);
      check("visit: its format, the world, the kit, the page without its query", visit.format === "nswp-meter-visit/1" && !!visit.label && !!visit.kit && visit.page === `${WORLD}/`, { format: visit.format, label: visit.label, kit: visit.kit, page: visit.page });
      check("visit: the start-up track from the page's start to the first frame", kit[0] === "page start" && kit.includes("vr start") && kit.includes("first frame"), visit.startup);
      check("visit: the VR run, ended by leaving, with frames, calls and triangles", visit.runs.length === 1 && run.endReason === "left" && run.whole.frames > 5 && run.whole.calls > 0 && run.whole.triangles > 0, run && { endReason: run.endReason, whole: run.whole });
    }
    // Hidden after that (the headset off) with no new run: nothing new is handed.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(500);
    check("visit: hidden afterwards with no new run, nothing more is handed", handed.length === 1, handed.length);
    check("visit: no report line in the console", !lines.some((l) => l.startsWith("NSWP-METER ")), lines);
    check("visit: the page sent nothing anywhere itself", !asked.some((o) => o.includes("192.168.")) && [...new Set(asked)].every((o) => meterAsked.has(o) || o === "null"), [...new Set(asked)]);
    check("visit: nothing thrown", errors.length === 0, errors);
    await ctx.close();
  }
  {
    const { ctx, page, errors, lines, asked, presenting } = await open("");
    await page.waitForTimeout(8000);
    check("no meter: VR starts", !!presenting);
    check("no meter: no meter line", !lines.some((l) => l.startsWith("NSWP meter on") || l.startsWith("NSWP-METER")), lines);
    check("no meter: nothing thrown", errors.length === 0, errors);
    // The world asks its own hosts either way (the sign-in address, the ICE worker), and the seal refuses them: the
    // meter adds none.
    const plain = new Set(asked);
    check("the meter asks no host the world doesn't ask without it", [...meterAsked].every((o) => plain.has(o)), { meter: [...meterAsked], plain: [...plain] });
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results }, null, 2));
if (fail.length) {
  console.error(`meter: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("meter: all passed");
