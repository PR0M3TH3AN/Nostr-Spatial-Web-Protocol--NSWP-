// The kit counts the dart blaster's darts by its note (docs/plans/games-with-items.md, step 2), walked in a scripted
// Chrome. The blaster as it would be signed again (sites/items/items.json, as make-items.mjs writes it for the owner):
// its note says five darts, a 1.4 s reload, how a dart flies, and which pose and sound go with each moment, and its
// script says only that a press fires. Does the kit fire five, show "4 / 5" down to "Reloading", reload by itself after
// the last, and pose the clip with the darts really in it, seen from the holder's own view?
//
// What is real here: this checkout's own build of the Grove (sites/grove/dist, so run `npm run build` first), the
// kit's items, play and item controls inside it, the blaster's model, sounds and its new script from sites/items,
// run in the kit's locked box.
//
// What is a stand-in: the blaster's note is signed here by a key made for the run, never the publisher's, and
// answered by this script as every relay; it is taken in hand by the world's test hook (`hold`), twice, as a visitor
// presses Hold and then lets its new script run. Nothing leaves this machine; nothing on disk is changed but the
// pictures.
import { SEALED, ROOT as NSWP, HOST, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { existsSync, mkdirSync, readFileSync } = await import("node:fs");
const { extname, join, normalize } = await import("node:path");

const WORLD = `https://${HOST}:4399`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const standIn = new Uint8Array(createHash("sha256").update("blaster-rounds stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const r = {};
const bad = [];
const want = (name, got, expected) => { r[name] = got; if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`); };

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
const rules = (JSON.parse(readFileSync(join(DIST, "vercel.json"), "utf8")).headers ?? []).map((rule) => ({ fits: new RegExp(`^${rule.source}$`), headers: Object.fromEntries(rule.headers.filter((h) => !/strict-transport|cache-control/i.test(h.key)).map((h) => [h.key, h.value])) }));
const headersFor = (path) => Object.assign({}, ...rules.filter((rule) => rule.fits.test(path)).map((rule) => rule.headers));
const serve = (route, url) => {
  const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  const on = normalize(join(DIST, path));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...headersFor(url.pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const refused = new Set();
const errors = [];
const asked = [];
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
await ctx.addInitScript(() => {
  window.__nswpTrial = { gate: true };
});
await ctx.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin === WORLD || (url.origin === REAL && url.pathname.startsWith("/items/"))) return serve(route, url);
  refused.add(url.origin);
  return route.abort();
});
// Every relay: a request for the blaster's description is answered with it; every request is ended at once.
await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
  ws.onMessage((m) => {
    let msg;
    try { msg = JSON.parse(String(m)); } catch { return; }
    if (msg[0] !== "REQ") return;
    const [, sub, ...filters] = msg;
    const wantsBlaster = filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey));
    asked.push(wantsBlaster ? "blaster" : "other");
    if (wantsBlaster) ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
    ws.send(JSON.stringify(["EOSE", sub]));
  });
});
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const until = async (fn, ms = 60000, every = 200) => { const end = Date.now() + ms; while (Date.now() < end) { try { const g = await fn(); if (g) return g; } catch { /* not yet */ } await page.waitForTimeout(every); } return null; };
await page.goto(`${WORLD}/`, { timeout: 180000 });
await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 180000);
const bar = (name) => page.locator("nswp-hud").getByRole("button", { name, exact: true });

// ---- Nothing in hand: neither press is offered.
want("nothing offered with nothing in hand", [await page.evaluate(() => window.__nswpTest.controls.has("item-use")), await page.evaluate(() => window.__nswpTest.controls.has("item-second"))], [false, false]);

// ---- Hold: told it runs its maker's code. Hold again: it is let run.
const first = await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
r.firstHold = first;
const second = first.ok ? first : await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
r.secondHold = second;
want("taken in hand", second.ok, true);
const running = await until(() => page.evaluate(() => window.__nswpTest.play()?.script === "running" || window.__nswpTest.play()?.scriptState === "running" || JSON.stringify(window.__nswpTest.play() ?? {}).includes('"running"')), 20000);
r.play = await page.evaluate(() => window.__nswpTest.play());
want("its logic running", !!running, true);

// ---- Fire and Reload on the bar; the kit's count, from five down, and the clip as the holder sees it.
await until(() => bar("Fire").isVisible(), 5000);
want("Fire and Reload on the bar", [await bar("Fire").isVisible(), await bar("Reload").isVisible()], [true, true]);
const out = join(SHOTS, "blaster-rounds");
mkdirSync(out, { recursive: true });
const words = () => page.evaluate(() => window.__nswpTest.play()?.words ?? null);
const shoot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: join(out, `${name}.png`) }); await page.screenshot({ path: join(out, `${name}-close.png`), clip: { x: 640, y: 360, width: 460, height: 340 } }); };
await page.waitForTimeout(1500);
want("full when taken up", await words(), "5 / 5");
await shoot("5-darts");
const seen = [];
let sentAtLast = 0;
let sentAfter = 0;
for (let i = 1; i <= 5; i++) {
  await bar("Fire").click();
  await page.waitForTimeout(250);
  seen.push(await words());
  if (i === 5) {
    // At once, while it reloads (1.4 s): pressed again, nothing is sent.
    const before = await page.evaluate(() => window.__nswpTest.play());
    sentAtLast = before?.sent ?? 0;
    await bar("Fire").click();
    await page.waitForTimeout(150);
    const after = await page.evaluate(() => window.__nswpTest.play());
    sentAfter = after?.sent ?? 0;
    r.loadsAround = { before: before?.loads, after: after?.loads, wordsAfter: after?.words };
    await page.screenshot({ path: join(out, "reloading.png") });
  }
  if (i === 2) await shoot("3-darts");
  if (i === 4) await shoot("1-dart");
}
r.countSeen = seen;
want("the kit's count after each of five, the last starting a reload", seen, ["4 / 5", "3 / 5", "2 / 5", "1 / 5", "Reloading"]);
r.whileReloading = { sentAtLast, sentAfter };
// Judged by the kit's own clock: a press while it was still reloading sends nothing. (On a busy machine a press can
// take long enough that the reload is over; then a dart is rightly sent, and this says so.)
const stillReloading = (r.loadsAround?.after?.dart?.reloading ?? 0) > 0;
want("none sent while it reloads (by the kit's clock)", stillReloading ? sentAfter === sentAtLast : "reload ended before the press", stillReloading ? true : "reload ended before the press");
// Full again once the reload is done: five, or four where that press came after it and was rightly sent.
const fullAs = sentAfter > sentAtLast ? "4 / 5" : "5 / 5";
const full = await until(async () => ((await words()) === fullAs ? true : null), 6000);
want("full again after its 1.4 s reload", !!full, true);
await shoot("reloaded");
// The second press reloads one not full.
await bar("Fire").click();
await page.waitForTimeout(400);
await bar("Reload").click();
await page.waitForTimeout(300);
want("the second press reloads one not full", await words(), "Reloading");
// ---- A world's say over what is carried (step 4): seven darts carried, ten at most. A reload draws on them; a dry
// clip with none carried can't reload; a pack picked up refills it.
await until(async () => ((await words()) === "5 / 5" ? true : null), 6000);
await page.evaluate(() => window.__nswpTest.supply("dart", { carried: 7, most: 10 }));
want("the count with what is carried", await words(), "5 / 5 · 7");
await shoot("supply-5-and-7");
const fireAll = async (n) => {
  for (let i = 0; i < n; i++) {
    await bar("Fire").click();
    await page.waitForTimeout(250);
  }
};
await fireAll(5);
want("a reload drew five of the seven carried", await until(async () => { const w = await words(); return w === "5 / 5 · 2" ? w : null; }, 8000), "5 / 5 · 2");
await fireAll(5);
want("the next drew the two left", await until(async () => { const w = await words(); return w === "2 / 5 · 0" ? w : null; }, 8000), "2 / 5 · 0");
await fireAll(2);
await page.waitForTimeout(2000);
want("dry, with none carried: no reload", await words(), "0 / 5 · 0");
const dry = (await page.evaluate(() => window.__nswpTest.play()))?.sent ?? 0;
await bar("Fire").click();
await page.waitForTimeout(400);
want("dry, a press sends nothing", (await page.evaluate(() => window.__nswpTest.play()))?.sent ?? 0, dry);
await shoot("supply-dry");
await page.evaluate(() => window.__nswpTest.refill("dart", 10));
want("a pack picked up: ten carried", await words(), "0 / 5 · 10");
await bar("Reload").click();
want("reloaded from the pack", await until(async () => { const w = await words(); return w === "5 / 5 · 5" ? w : null; }, 8000), "5 / 5 · 5");
await shoot("supply-refilled");
r.play = await page.evaluate(() => window.__nswpTest.play());
r.relayAsks = asked;
r.refused = [...refused];
r.errors = errors;
if (errors.length) bad.push(`page errors: ${errors.join(" | ")}`);
console.log(JSON.stringify(r, null, 1));
await browser.close();
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: the kit counts the blaster's darts by its note, reloads by itself and on the second press, sends none while it reloads, and draws reloads from what a world gives.");
