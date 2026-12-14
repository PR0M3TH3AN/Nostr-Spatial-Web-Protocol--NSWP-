// A place offers more than walking about (`controls.offer`, packages/sdk/src/offer.ts): in this checkout's Grove
// under its built rules, the offer made by a few lines of a world's code run in the page.
//
//   - A casual desk, offered the intense way: its line is said, "Play the intense way" leads the bar, and a real
//     press on it moves the visitor the intense way; the world is told taken.
//   - A phone, offered the stick and buttons: "Show game controls" leads the bar ("Controls"); "Not now", tapped in
//     Moving, tells the world no, takes it off the bar, and leaves "Show game controls" in Moving; a second offer of
//     the same kind, in other words, comes up turned down: no bar, nothing said, told no at once.
//   - A made-up Quest 3 (iwer), entered with a real press: nothing shown or said, and the world told no at once.
//
// What is real: the Grove as built, its rules, the kit in it, the presses. Made up: the world's lines that make the
// offer (a trial's), the headset, and every relay (this script: nothing is sent anywhere).
//
//   npm run trial -- trials/place-offer.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const SHOTS = join(NSWP, ".shots");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(way) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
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
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  await ev(() => {
    window.__said = [];
    window.__nswpTest.controls.onSay((t) => window.__said.push(t));
  });
  return { ctx, page, errors, until, ev };
}
/** The world's lines: the offer made, its answers kept for this script. */
const offer = (ev, o) => ev((o) => {
  window.__answers = [];
  window.__offered = window.__nswpTest.controls.offer(o);
  window.__offered.onAnswer((t) => window.__answers.push(t));
}, o);
const hudButton = (page, name) => page.locator("nswp-hud").getByRole("button", { name }).first();

try {
  // ---- A casual desk.
  {
    const { ctx, page, errors, until, ev } = await open("desk");
    const before = await ev(() => window.__nswpTest.controls.moving());
    await offer(ev, { intense: true, pad: true, says: "The Grove is played the intense way today." });
    const bar = await until(() => hudButton(page, /Play the intense way/).isVisible(), 8000);
    check("desk: the intense way leads the bar, and the line is said once", before === "casual" && !!bar && (await ev(() => window.__said.filter((s) => /intense way today/.test(s)).length)) === 1, { before, bar, said: await ev(() => window.__said) });
    await page.screenshot({ path: join(SHOTS, "place-offer-desk.png") });
    const box = await hudButton(page, /Play the intense way/).boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const now = await until(async () => ((await ev(() => window.__nswpTest.controls.moving())) === "intense" ? "intense" : null), 5000);
    check("desk: a real press on it moves them the intense way, and the world is told taken", now === "intense" && JSON.stringify(await ev(() => window.__answers)) === "[true]", { now: await ev(() => window.__nswpTest.controls.moving()), answers: await ev(() => window.__answers) });
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone.
  {
    const { ctx, page, errors, until, ev } = await open("phone");
    await offer(ev, { intense: true, pad: true, says: "The Grove is played with a stick and buttons today." });
    const bar = await until(() => hudButton(page, /Show game controls|Controls/).isVisible(), 8000);
    check("phone: Show game controls leads the bar, and the line is said once", !!bar && (await ev(() => window.__said.filter((s) => /stick and buttons today/.test(s)).length)) === 1, { bar, said: await ev(() => window.__said) });
    await page.screenshot({ path: join(SHOTS, "place-offer-phone.png") });
    await ev(() => window.__nswpTest.hud.setOpen(true, "moving"));
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(SHOTS, "place-offer-phone-moving.png") });
    const notNow = hudButton(page, /Not now/);
    await until(() => notNow.isVisible(), 5000);
    const box = await notNow.boundingBox();
    if (box) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await until(async () => (await ev(() => window.__answers.length)) > 0, 5000);
    const rows = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "moving")?.items.filter((i) => i.id.startsWith("offer-")).map((i) => i.label));
    const onBar = await ev(() => window.__nswpTest.controls.view().hotbar.filter((i) => i.id.startsWith("offer-")).length);
    check("phone: Not now, tapped in Moving, tells the world no; off the bar, Show game controls left in Moving", JSON.stringify(await ev(() => window.__answers)) === "[false]" && JSON.stringify(rows) === JSON.stringify(["Show game controls"]) && onBar === 0, { answers: await ev(() => window.__answers), rows, onBar });
    // The place left, another offers the same kind in other words: turned down already, for the visit.
    const saidBefore = await ev(() => window.__said.length);
    await ev(() => window.__offered.done());
    await offer(ev, { pad: true, says: "Another place, played with a stick and buttons as well." });
    await page.waitForTimeout(2500);
    const again = { answers: await ev(() => window.__answers), onBar: await ev(() => window.__nswpTest.controls.view().hotbar.filter((i) => i.id.startsWith("offer-")).length), said: (await ev(() => window.__said.length)) - saidBefore };
    check("phone: a second offer of the kind, in other words, comes up turned down: no bar, nothing said, told no", JSON.stringify(again.answers) === "[false]" && again.onBar === 0 && again.said === 0, again);
    check("phone: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev } = await open("headset");
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = hudButton(page, /Enter VR/);
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
    await until(() => ev(() => window.__nswpTest.controls.moving() === "headset"), 5000);
    const saidBefore = await ev(() => window.__said.length);
    await offer(ev, { intense: true, pad: true, says: "Played with a stick and buttons." });
    await page.waitForTimeout(3000);
    const rows = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "moving")?.items.filter((i) => i.id.startsWith("offer-")).length ?? 0);
    check("headset: nothing shown or said, and the world told no", JSON.stringify(await ev(() => window.__answers)) === "[false]" && rows === 0 && (await ev(() => window.__said.length)) === saidBefore, { answers: await ev(() => window.__answers), rows, said: await ev(() => window.__said) });
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`place-offer: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`place-offer: ${Object.keys(results).length} checks, all as expected`);
