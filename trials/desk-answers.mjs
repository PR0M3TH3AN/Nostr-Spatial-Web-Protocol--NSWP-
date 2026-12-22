// Two things people do at a desk that used to be met with silence, in this checkout's Grove under its built rules, in
// Chrome with its own pointer lock and raw mouse presses:
//
//   door     moving the intense way, a click on a doorway says "Walk in with W." and goes nowhere: at most twice, and not
//            for the click that takes the mouse; W then walks in;
//   refused  a page its browser won't let hold the mouse (it is served sandboxed, so Chrome itself refuses): the first
//            click has them move the casual way, says so once, and walks or goes nowhere by itself; a drag looks round and a
//            click on the floor walks; Moving says casual; and what they chose is still intense on the next visit.
//
// A stand-in: the visitor is stood and turned by the page's test hooks. Every relay is closed, and nothing is fetched
// from anywhere but the Grove's own files.
//
//   npm run build && npm run trial -- trials/desk-answers.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED_LAUNCH, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = process.env.GROVE ?? join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const browser = await pw.chromium.launch(SEALED_LAUNCH(pw.chromium, { channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }));
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
  });
  // The built rules; and a sandbox without `allow-pointer-lock` beside them, for the browser that refuses.
  const rules = (path) => {
    const own = siteRules(DIST)(path);
    const csp = Object.keys(own).find((k) => k.toLowerCase() === "content-security-policy");
    return sandboxed ? { ...own, [csp ?? "content-security-policy"]: [csp && own[csp], "sandbox allow-scripts allow-same-origin allow-forms"].filter(Boolean).join("; ") } : own;
  };
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
  });
  let sandboxed = false;
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 5000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const locked = () => ev(() => !!document.pointerLockElement);
  // Every line the page says, as the kit's one place for them hears it.
  const watch = () => ev(() => {
    window.__said = [];
    window.__nswpTest.controls.onSay((line) => window.__said.push(line));
  });
  const said = (line) => ev((l) => window.__said.filter((s) => s === l).length, line);
  const arrive = async () => {
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await watch();
    await page.mouse.move(550, 350);
    await page.waitForTimeout(1000);
  };
  const click = async () => {
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  const where = () => ev(() => window.__nswpTest.where());
  const here = () => ev(() => ({ crossing: window.__nswpTest.crossing(), url: location.href }));
  const WALK = "Walk in with W.";
  const REFUSED = "Your browser kept the mouse, so you move the casual way here: click where you want to stand, and drag to look round.";
  /** Stand two metres before the Gallery's doorway, its middle on the dot. */
  const beforeDoor = async () => {
    await ev(() => {
      const t = window.__nswpTest;
      const d = t.doors()[0];
      t.teleport(d.at[0] + Math.sin(d.turn) * 2, d.at[2] + Math.cos(d.turn) * 2);
      t.face((d.turn * 180) / Math.PI, 0);
    });
    await page.waitForTimeout(500);
  };

  // ---- door
  await arrive();
  await beforeDoor();
  await click();
  check("the click that takes the mouse is not answered about the door", (await until(locked)) && (await said(WALK)) === 0, { said: await ev(() => window.__said), locked: await locked() });
  await click();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "desk-door-click.png") });
  check("a click on a doorway says to walk in, and goes nowhere", (await said(WALK)) === 1 && (await here()).crossing === "none", { said: await ev(() => window.__said), ...(await here()) });
  for (let i = 0; i < 3; i++) await click();
  check("twice at most", (await said(WALK)) === 2, await said(WALK));
  // Gone through, the page leaves for the Gallery's address, which is fetched from nowhere here.
  let left = "";
  page.on("request", (r) => r.isNavigationRequest() && r.frame() === page.mainFrame() && (left ||= new URL(r.url()).origin));
  await page.keyboard.down("w");
  const through = await until(async () => left || (await here()).crossing !== "none", 8000);
  await page.keyboard.up("w");
  check("and W walks in", !!through && left !== WORLD, { left, ...(await here().catch(() => null)) });

  // ---- refused
  sandboxed = true;
  await arrive();
  await beforeDoor();
  check("they start the intense way", (await ev(() => window.__nswpTest.moving())) === "intense");
  const stood = await where();
  await click();
  const casual = await until(() => ev(() => window.__nswpTest.moving() === "casual"));
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "desk-mouse-refused.png") });
  check("refused, they move the casual way, and are told once", !!casual && (await said(REFUSED)) === 1 && !(await locked()), { casual, said: await ev(() => window.__said) });
  await page.waitForTimeout(800);
  const still = await where();
  check("that first click went through no door, and walked nowhere", (await here()).crossing === "none" && JSON.stringify(still) === JSON.stringify(stood), { stood, still, ...(await here()) });
  const row = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "fps")?.label);
  check("Moving says casual", (await row()) === "Desk controls: casual", await row());
  const look = () => ev(() => window.__nswpTest.headLook());
  await ev(() => window.__nswpTest.face(180, -25));
  await page.waitForTimeout(400);
  const before = await look();
  await page.mouse.down();
  await page.mouse.move(700, 350, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  check("a drag looks round", JSON.stringify(await look()) !== JSON.stringify(before), { before, now: await look() });
  await page.mouse.move(550, 420);
  await page.waitForTimeout(200);
  await click();
  check("a click on the floor walks there", !!(await until(async () => JSON.stringify(await where()) !== JSON.stringify(still))), { still, now: await where() });
  check("it is not said again", (await said(REFUSED)) === 1, await said(REFUSED));
  sandboxed = false;
  await arrive();
  check("the next visit starts the intense way, as before", (await ev(() => window.__nswpTest.moving())) === "intense");
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`desk-answers: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`desk-answers: ${Object.keys(results).length} checks, all as expected`);
