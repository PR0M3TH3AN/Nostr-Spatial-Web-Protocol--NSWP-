// The question before a refresh (packages/sdk/src/ui/fresh.ts), whole and true where it is asked: in the Gallery, told by
// its site that a newer build is out, so that Refresh is on the bar.
//   Desk (1100 x 700), small phone (320 x 568, touch) and phone (390 x 844, touch): Refresh pressed on the bar, by a real
//      click or tap. The question is on the screen whole, with nothing cut and nothing of VR in it. At the desk a second
//      press loads the page again, once.
//   Headset (a made-up Quest 3, iwer): the bar's Refresh pressed with the menu open on the arm. The question says that it
//      leaves VR, and every word of it is drawn: the headset's line has three rows, and cuts what is longer. The same for
//      its longest words, a terminal open, which are only said here (no terminal is opened).
// Pictures go to SHOTS (refresh-question-*.png).
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// newer build, the headset, and in it the press (the console's own `press`, no trigger). Sealed: nothing but this
// machine's own address resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/refresh-question.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, openArmMenu } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const END = "Press again to go on, or do nothing to stay.";
const FLAT = `Refresh now? The world loads again. ${END}`;
const IN_VR = `Refresh now? This leaves VR and loads the world again. ${END}`;
const LONGEST = `Refresh now? This leaves VR. Your terminal closes, and its program may stop. ${END}`;
const KEPT = `Refresh now? This leaves VR. Your terminal runs on for up to 30 minutes. ${END}`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("refresh-question: out of time");
  process.exit(2);
}, 240000);
timer.unref();

const until = async (page, ask, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await page.waitForTimeout(100);
  }
};

/** The Gallery open in a page of its own, its site already on a newer build than the page it gives. */
const open = async (how, vr = false) => {
  const errors = [];
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...how });
  // What the canvases are told to write, so that a word the headset's line cuts is missed (its rows are a picture).
  if (vr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });
    window.__drawn = []; const write = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) { window.__drawn.push(String(t)); return write.call(this, t, ...rest); };`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/nswp-build.json") return fulfill(route, { status: 200, contentType: "application/json", headers: siteRules(DIST)(url.pathname), body: JSON.stringify({ build: "f".repeat(32) }) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(page, () => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  await until(page, () => page.evaluate(() => window.__nswpTest.controls.view().hotbar.some((k) => k.id === "fresh")), 15000);
  return { ctx, page, errors };
};
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `refresh-question-${name}.png`) });

try {
  for (const [name, how] of [
    ["desk", { viewport: { width: 1100, height: 700 } }],
    ["small phone", { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
    ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ]) {
    const { ctx, page, errors } = await open(how);
    const key = page.locator("nswp-hud .hotbar").getByRole("button", { name: /refresh/i }).first();
    // On a phone the bar comes up with the menu.
    if (!(await until(page, () => key.isVisible(), 3000))) await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "travel"));
    await until(page, () => key.isVisible(), 5000);
    const press = () => (how.hasTouch ? key.tap({ timeout: 5000 }) : key.click({ timeout: 5000 }));
    await press();
    const line = page.locator("nswp-hud .say").filter({ hasText: "Refresh now?" }).last();
    await until(page, () => line.isVisible(), 5000);
    await page.waitForTimeout(500);
    const seen = await line.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const words = [...range.getClientRects()];
      const box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      // Whatever round it cuts what runs over: the words must be inside every one of them.
      for (let up = el; up; up = up.parentElement ?? up.getRootNode().host ?? null) {
        const s = getComputedStyle(up);
        if (up !== el && s.overflowX === "visible" && s.overflowY === "visible") continue;
        if (up === document.documentElement || up === document.body) continue;
        const r = up.getBoundingClientRect();
        [box.left, box.top, box.right, box.bottom] = [Math.max(box.left, r.left), Math.max(box.top, r.top), Math.min(box.right, r.right), Math.min(box.bottom, r.bottom)];
      }
      return { text: el.textContent, rows: new Set(words.map((r) => Math.round(r.top))).size, whole: words.length > 0 && words.every((r) => r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1) };
    }).catch((e) => String(e).slice(0, 200));
    await shot(page, name.replace(" ", "-"));
    check(`${name}: Refresh pressed on the bar asks, in the words for a screen`, seen?.text === FLAT, seen);
    check(`${name}: every word of it is on the screen, none cut`, seen?.whole === true, seen);
    if (name === "desk") {
      let loads = 0;
      page.on("load", () => loads++);
      await page.waitForTimeout(500);
      const before = loads;
      await press();
      await until(page, () => loads > 0, 20000);
      await page.waitForTimeout(3000);
      check("desk: nothing is loaded again until the second press, and then once", before === 0 && loads === 1, { before, loads });
    }
    check(`${name}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }

  const { ctx, page, errors } = await open({ viewport: { width: 1100, height: 700 } }, true);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(page, () => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("headset: a real press starts a session", !!(await until(page, () => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  const menu = await openArmMenu(page);
  check("headset: the menu is open on the arm", menu?.open === true && menu.mount === "wrist", menu);
  const drawnAs = async (words, name) => {
    const all = await until(page, () => page.evaluate((words) => {
      const rows = window.__drawn;
      // The headset's line, and the menu's own strip where that draws it too: one of them cut is enough to fail.
      const all = rows.flatMap((t, from) => {
        if (!t.startsWith("Refresh now?")) return [];
        let said = t;
        for (let i = from + 1; i < rows.length && said.length < words.length; i++) said += ` ${rows[i]}`;
        return [said];
      });
      return all.find((said) => !said.startsWith(words)) ?? all[0] ?? null;
    }, words), 5000);
    await page.waitForTimeout(500);
    await shot(page, name);
    return all;
  };
  await page.evaluate(() => { window.__drawn.length = 0; window.__nswpTest.console.press("bar:act:fresh"); });
  await page.waitForTimeout(200);
  const said = await page.evaluate(() => window.__nswpTest.console.saying);
  check("headset: Refresh pressed on the bar asks, and says that it leaves VR", said === IN_VR, said);
  const drawn = await drawnAs(IN_VR, "headset");
  check("headset: every word of it is drawn, none cut", !!drawn?.startsWith(IN_VR), drawn);
  await page.evaluate((words) => { window.__drawn.length = 0; window.__nswpTest.controls.say(words); }, LONGEST);
  const longest = await drawnAs(LONGEST, "headset-terminal");
  check("headset: nor of its longest words, with a terminal open", !!longest?.startsWith(LONGEST), longest);
  await page.evaluate((words) => { window.__drawn.length = 0; window.__nswpTest.controls.say(words); }, KEPT);
  const kept = await drawnAs(KEPT, "headset-terminal-kept");
  check("headset: nor of those for a terminal that runs on", !!kept?.startsWith(KEPT), kept);
  check("headset: no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nrefresh-question: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${SHOTS}/refresh-question-*.png`);
process.exit(fail.length ? 1 : 0);
