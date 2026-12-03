// "Your look" in the menu (docs/plans/docent-figure.md, phase 3, slice 4: `addLookEditor`, `createLookPreview`), at a
// desk and on a phone, in this checkout's Grove as built, under its rules, Chrome. The editor is put in this page's
// menu by the trial's word (`__nswpTrial.lookEditor`), with a store held in memory: a world's own page doesn't offer it
// otherwise. Checks:
//   - the section opens by its tab, and its card draws the visitor's own Docent, turning;
//   - a colour chosen shows at once on the preview, and nothing is kept until "Keep this look"; then it is;
//   - the preview draws only while the card is shown: closed, it stops, and its view is let go a few seconds after;
//   - no page errors. Pictures of the menu go to SHOTS.
//
//   npm run build && npm run trial -- trials/look-editor.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4396`;
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "look-editor");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`look-editor: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 700 } }) });
    await ctx.addInitScript(() => (window.__nswpTrial = { gate: true, lookEditor: true }));
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):|shader|THREE\.WebGLProgram/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(200); } };
    await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120000);
    const info = () => ev(() => window.__nswpTest.lookEditor());
    // Open the menu, and its "Your look" tab, as a visitor does.
    await ev(() => window.__nswpTest.hud.setOpen(true));
    await page.waitForTimeout(500);
    const hud = page.locator("nswp-hud");
    await hud.locator("button", { hasText: /^Your look$/ }).first().click({ timeout: 10000 });
    const drawing = await until(async () => ((await info()).preview.drawn > 10 ? await info() : null), 30000);
    check(`${where}: "Your look" opens by its tab, and its card draws the visitor's own Docent, turning`, !!drawing && drawing.preview.held, drawing ?? (await info()));
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-your-look.png`) });
    // A shell colour, chosen by its row and its swatch: shown at once, kept only at Keep this look.
    const before = (await info()).kept.color;
    await hud.locator("button", { hasText: /^Shell: / }).first().click({ timeout: 5000 });
    await page.waitForTimeout(700);
    results[`${where}: the shell's choices, as listed`] = await ev(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "your-look").items.map((i) => `${i.kind}:${i.label}`).join(", "));
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-shell-choices.png`) });
    await ev(() => window.__nswpTest.controls.run("your-look-color-1e6b6b"));
    await page.waitForTimeout(1200);
    const drawnAfter = (await info()).preview.drawn;
    check(`${where}: Teal chosen: nothing kept yet, the preview still drawing`, (await info()).kept.color === before && drawnAfter > (drawing?.preview.drawn ?? 0), { kept: (await info()).kept.color, before });
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-teal-not-kept.png`) });
    await hud.locator("button", { hasText: /^Keep this look$/ }).first().click({ timeout: 5000 });
    check(`${where}: Keep this look keeps it, through the page's store`, !!(await until(async () => (await info()).kept.color === "#1e6b6b", 5000)), (await info()).kept);
    // Closed: the preview stops drawing, and its view is let go a few seconds after.
    await ev(() => window.__nswpTest.hud.setOpen(false));
    await page.waitForTimeout(600);
    results[`${where}: the menu is closed`] = await ev(() => window.__nswpTest.hud.open);
    const closedAt = (await info()).preview.drawn;
    await page.waitForTimeout(1500);
    const stillClosed = (await info()).preview.drawn;
    check(`${where}: closed, the preview draws nothing`, stillClosed === closedAt, { closedAt, stillClosed });
    check(`${where}: and its view is let go a few seconds after`, !!(await until(async () => (await info()).preview.held === false, 12000)), await info());
    // Opened again: drawn again.
    await ev(() => window.__nswpTest.hud.setOpen(true));
    await page.waitForTimeout(400);
    await hud.locator("button", { hasText: /^Your look$/ }).first().click({ timeout: 10000 }).catch(() => null);
    check(`${where}: opened again, it draws again`, !!(await until(async () => (await info()).preview.drawn > stillClosed + 5, 15000)), await info());
    await ev(() => window.__nswpTest.hud.setOpen(false));
    results[`${where}: what the preview drew, all told`] = (await info()).preview.drawn;
    check(`${where}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`look-editor: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`look-editor: ${Object.values(results).filter((v) => v === "ok").length} checks, all as expected`);
