// The fault log in a kit world (packages/sdk/src/world-log.ts), in a real Chrome, at a desk:
//   1. Help has two rows for it, and "Read" shows what was noted on the way in;
//   2. a part of the frame that stops, and the graphics being lost, are in it, in fixed words;
//   3. Copy puts it on the clipboard, and nothing in it names the world, an address or a key;
//   4. a reload still has the page before it, and "off" is off, here and after another reload;
// What is real: this checkout's own Grove (sites/grove/dist, so run `npm run build` first) under its own content rules,
// its menu, its frames. Made up: the relays (none answers), and the fault (`breakWorldUpdate`, a trial's hook).
//
//   npm run trial -- trials/fault-log.mjs
import { SEALED, ROOT, HOST, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
setTimeout(() => (console.error("fault-log: stopped after 4 minutes"), process.exit(2)), 240_000).unref();

const WORLD = `https://${HOST}:4397`;
const DIST = join(ROOT, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".wasm": "application/wasm" };
const rules = siteRules(DIST);
const checks = [];
const check = (name, ok, saw) => (checks.push(!!ok), console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` · ${JSON.stringify(saw)}`}`));
mkdirSync(SHOTS, { recursive: true });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 700 }, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript(() => { window.__nswpTrial = { gate: true }; });
await ctx.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin !== WORLD) return route.abort();
  const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, headers: { ...rules(url.pathname), "content-type": TYPES[extname(on)] ?? "application/octet-stream" }, body: readFileSync(on) });
});
const page = await ctx.newPage();
const broken = [];
page.on("pageerror", (e) => broken.push(e.message));
const ready = () => page.waitForFunction(() => window.__nswpTest?.state?.ready === true, null, { timeout: 90_000 });
const help = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "help").items.filter((i) => i.id.startsWith("log-")).map((i) => ({ id: i.id, label: i.label, on: i.on, copy: i.copy })));
const press = (id) => page.evaluate((row) => void window.__nswpTest.controls.run(row), id);
try {
  await page.goto(`${WORLD}/`);
  await ready();
  await page.waitForTimeout(3000);
  let rows = await help();
  check("1. Help has two rows for it", JSON.stringify(rows.map((r) => r.label)) === JSON.stringify(["Read the fault log", "Keep a fault log"]) && rows[1].on === true, rows);
  await page.evaluate(() => window.__nswpTest.breakWorldUpdate(true));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__nswpTest.breakWorldUpdate(false));
  await press("log-read");
  rows = await help();
  const text = rows.find((r) => r.id === "log-copy")?.copy ?? "";
  check("its first line says the browser, the device and the kit", /^world · build \S+ · Chrome [\d.]+ · engine \d+ · Desktop · kit [\d.]+ · 20\d\d-\d\d-\d\d UTC · /.test(text), text.split("\n")[0]);
  console.log(text);
  check("1. it has the menu, the shaders and the first picture", ["step menu · result ok", "step shaders", "step ready · result ok"].every((w) => text.includes(w)), text);
  check("2. and the part that stopped", text.includes("part · stopped world-code"), text);
  check("3. nothing in it names the world, an address or a key", !/grove|bitblocks|http|npub|[0-9a-f]{16}/i.test(text), text);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "help"));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, "fault-log-read.png") });
  const how = page.locator(".note:visible", { hasText: "Drag to look around" });
  const whileRead = await how.count();
  await page.getByText("Copy the fault log").click();
  await page.waitForTimeout(300);
  check("3. Copy puts all of it on the clipboard", (await page.evaluate(() => navigator.clipboard.readText())) === text, "not the same");
  await press("log-read");
  await page.waitForTimeout(300);
  const closed = await how.count();
  check("2. while it is read, Help's words on how to move stand aside; closed, they are back", whileRead === 0 && closed === 1, { whileRead, closed });

  await page.reload();
  await ready();
  await press("log-read");
  rows = await help();
  check("4. after a reload the page before is there", /The page before this one[\s\S]*stopped world-code/.test(rows.find((r) => r.id === "log-copy")?.copy ?? "") && rows.some((r) => r.label === "The page before this one:"), rows);
  await press("log-on");
  await page.reload();
  await ready();
  rows = await help();
  check("4. off is off, after a reload too", rows.length === 1 && rows[0].on === false, rows);

  check("the page made no error of its own", broken.length === 0, broken);
} finally {
  await browser.close();
}
const bad = checks.filter((ok) => !ok).length;
console.log(bad ? `fault-log: ${bad} of ${checks.length} failed` : `fault-log: all ${checks.length} checks passed`);
process.exit(bad ? 1 : 0);
