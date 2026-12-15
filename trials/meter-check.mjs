// The Workshop's meter check (sites/workshop/pages/meter-check/; the owner's Quest check 86) in a made-up Quest 3,
// before the owner opens it. It asks: on the Workshop's own content rules, does each way reach the laptop's https
// meter drop (scripts/meter-drop.mjs, the real one, on this machine) with one line naming its way, and is the drop
// page opened on the trigger pull, as each line on the page says? And is a plain-http fetch refused, as the content
// rules say (the reason the drop moved to https)?
//
// What is real: this checkout's build of the Workshop (sites/workshop/dist) under its own content rules, a real
// Chrome, a real mouse press on Start, and the meter drop's own code saving into a scratch folder. What is made up:
// the headset (iwer's Quest 3) and its trigger pull (a scripted one, so it counts as a press here: only the Quest can
// say whether a real pull does), and the laptop's addresses, answered here. Whether a Quest's browser lets a public
// page reach a home address at all is exactly what this can't say: that is the owner's check.
//
//   node scripts/build-sites.mjs workshop && npm run trial -- trials/meter-check.mjs
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { meterDrop, METER_DROP_PATH } from "../scripts/meter-drop.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://workshop.bitblocks.network";
const LAPTOP = "192.168.68.82";
const DIST = join(NSWP, "sites", "workshop", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css" };
if (!existsSync(join(DIST, "meter-check", "index.html"))) throw new Error("Build the Workshop first: node scripts/build-sites.mjs workshop");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The laptop's https meter drop: its own code, on this machine, saving into a scratch folder.
const inbox = mkdtempSync(join(tmpdir(), "meter-check-inbox-"));
const drop = createServer((req, res) => meterDrop(req, res, { inbox }));
await new Promise((done) => drop.listen(0, "127.0.0.1", done));
const dropAt = `http://127.0.0.1:${drop.address().port}`;
const saved = () => readdirSync(inbox).flatMap((f) => readFileSync(join(inbox, f), "utf8").trim().split("\n")).map((l) => JSON.parse(l.replace(/^NSWP-METER-CHECK /, "")));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 800 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  const elsewhere = new Set();
  const dropPages = [];
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === `https://${LAPTOP}:4300` && url.pathname === METER_DROP_PATH) {
      const response = await route.fetch({ url: `${dropAt}${url.pathname}` });
      return route.fulfill({ response });
    }
    if (url.origin === `http://${LAPTOP}:8898`) {
      dropPages.push(url.href);
      return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Meter report</title>The laptop's drop page." });
    }
    if (url.origin !== SITE) {
      elsewhere.add(url.href);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const popups = [];
  ctx.on("page", (p) => popups.push(p));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  const lines = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("nswp-meter-check") ?? "{}"));

  await page.goto(`${SITE}/meter-check/?meterTo=${LAPTOP}:4300`, { timeout: 60000 });
  await until(async () => (await lines()).results?.flat?.startsWith("sent"));
  const first = await lines();
  check("on the page, by itself: the laptop saved one line saying so", first.results.flat === "sent: the laptop saved it" && saved().some((l) => l.way === "flat" && l.run === first.run), { said: first.results.flat, saved: saved() });
  check("a plain-http fetch from the page to the drop page is refused (its content rules, and mixed content: why the drop is https now)", await page.evaluate(async (at) => fetch(`http://${at}:8898/drop/meter`, { method: "POST", body: "x" }).then(() => false, () => true), LAPTOP), null);

  // In, with a real press of Start.
  const start = page.locator("#start");
  await until(() => start.isEnabled(), 10000);
  const box = await start.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await until(async () => (await lines()).results?.vr?.startsWith("sent"), 25000);
  check("in VR, by itself, 10 s in: saved", (await lines()).results.vr === "sent: the laptop saved it" && saved().some((l) => l.way === "vr"), (await lines()).results);

  // The pull.
  await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
  await until(async () => (await lines()).results?.ended, 15000);
  const after = await lines();
  check("on the pull, to the https address: saved", after.results.trigger === "sent: the laptop saved it" && saved().some((l) => l.way === "trigger"), after.results);
  const opened = dropPages.find((u) => u.startsWith(`http://${LAPTOP}:8898/meter`));
  const popupLine = popups.map((p) => p.url()).find((u) => u.includes("/meter#"));
  const carried = popupLine ? JSON.parse(decodeURIComponent(popupLine.split("#")[1]).replace(/^NSWP-METER-CHECK /, "")) : null;
  check("on the pull, the drop page opened with the line in its address, and the page says so", !!opened && carried?.way === "opened" && carried.run === first.run && /^a page opened/.test(after.results.opened ?? ""), { opened, popupLine, said: after.results.opened });
  check("what VR did after the pull is said", /after the pull/.test(after.results.ended ?? ""), after.results.ended);
  const shown = await page.locator("#ways li span").allTextContents();
  check("every way has its line on the page", shown.length === 5 && shown.every((t) => t && t !== "not tried yet" && t !== "sending..."), shown);
  check("each saved line is one way, this run, this browser", saved().every((l) => l.run === first.run && typeof l.browser === "string" && l.at), saved());
  results.lines = Object.fromEntries((await page.locator("#ways li").allTextContents()).map((t, i) => [i + 1, t]));
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, "meter-check.png"), fullPage: true });
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing is asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
  drop.close();
  rmSync(inbox, { recursive: true, force: true });
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
