// The first click of a visitor moving the intense way takes the mouse AND presses what the dot is on (fps.ts), in this
// checkout's Grove under its built rules, in Chrome with its own pointer lock and raw mouse presses:
//   - a first click on a panel: the panel hears it once, and the mouse is taken;
//   - the next click is an ordinary one, and is heard too;
//   - with the mouse given back, a first click on empty air takes the mouse and presses nothing;
//   - a first click with a doorway on the dot goes nowhere: a doorway is walked into;
//   - no page errors.
//
// A stand-in: the panel is hung, and the visitor stood and turned, by the page's test hooks. Every relay is closed, and
// nothing is fetched from anywhere but the Grove's own files. GROVE names another build of it, to try an older one.
//
//   npm run build && npm run trial -- trials/first-click-presses.mjs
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
    try {
      localStorage.setItem("nswp:fps", "1");
    } catch {
      /* a frame of the kit's own that keeps nothing */
    }
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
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
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 5000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const locked = () => ev(() => !!document.pointerLockElement);
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  const intense = await until(() => ev(() => window.__nswpTest.moving() === "intense"));
  check("moving the intense way, the mouse not taken yet", !!intense && !(await locked()), { intense });

  // A panel whose presses are counted, wearing a note's own picture, level with the eye and straight ahead.
  await ev(() => {
    const t = window.__nswpTest;
    t.face(0, 0);
    const note = t.panels.open({ kind: "note", title: "Stand-in", text: "Press me" }, { keep: false });
    let map = null;
    note.group.traverse((o) => (map ??= o.material?.map ?? null));
    window.__heard = 0;
    const p = t.panels.open({ kind: "custom", title: "Press me", texture: map, aspect: 1.4, onPress: () => void window.__heard++ }, { keep: false });
    note.moveTo({ position: [0, -50, 0] });
    window.__panel = p;
  });
  await page.waitForTimeout(800);
  const heard = () => ev(() => window.__heard);
  await page.mouse.move(550, 350);
  await page.waitForTimeout(300);
  // The mouse turned them as it came: face the panel again, whatever the panel's place is.
  await ev(() => {
    const t = window.__nswpTest;
    const g = window.__panel.group;
    g.updateWorldMatrix(true, false);
    const [px, py, pz] = [g.matrixWorld.elements[12], g.matrixWorld.elements[13], g.matrixWorld.elements[14]];
    const [x, z] = t.where();
    const eye = 1.6;
    const deg = 180 / Math.PI;
    t.face(Math.atan2(x - px, z - pz) * deg, Math.atan2(py - eye, Math.hypot(px - x, pz - z)) * deg);
  });
  await page.waitForTimeout(400);
  await page.mouse.down();
  await page.mouse.up();
  const taken = await until(locked);
  check("a first click on a panel: the panel hears it, once", (await heard()) === 1, { heard: await heard() });
  check("the same click takes the mouse", !!taken);
  await page.waitForTimeout(300);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(200);
  check("the next click is heard as well", (await heard()) === 2, { heard: await heard() });

  // Give the mouse back with no menu: a box to type in takes the keys, and the kit lets the mouse go for it (closing the
  // menu would ask for the mouse again, and the next click would not be a first one). Then the box goes away.
  const again = async (turn, pitch) => {
    await ev(() => {
      const box = document.createElement("input");
      document.body.append(box);
      box.focus();
      box.blur();
      box.remove();
    });
    const free = await until(async () => !(await locked()));
    await ev(([y, p]) => window.__nswpTest.face(y, p), [turn, pitch]);
    await page.waitForTimeout(1500);
    return !!free && !(await locked()) && !(await ev(() => window.__nswpTest.hud?.open));
  };
  await ev(() => window.__panel.close());
  const freeForAir = await again(0, 60);
  const before = await ev(() => ({ at: window.__nswpTest.where(), url: location.href }));
  await page.mouse.down();
  await page.mouse.up();
  const air = await until(locked);
  check("a first click on empty air takes the mouse and presses nothing", freeForAir && !!air && (await heard()) === 2, { freeForAir, air, heard: await heard() });

  const door = await ev(() => window.__nswpTest.mainDoorView?.() ?? null);
  if (door) {
    await again(0, 0);
    await ev((at) => {
      const t = window.__nswpTest;
      const [dx, dz] = at.length > 2 ? [at[0], at[2]] : at;
      const far = Math.hypot(dx, dz) || 1;
      const x = dx - (dx / far) * 2;
      const z = dz - (dz / far) * 2;
      t.teleport(x, z);
      t.face((Math.atan2(x - dx, z - dz) * 180) / Math.PI, 0);
    }, door.at);
    await page.waitForTimeout(500);
    // The dot is the middle of the view: the door's own middle has to be there, or the click proves nothing.
    const mid = await ev(() => window.__nswpTest.mainDoorView().mid);
    const near = mid.ahead && Math.abs(mid.x - 550) < 60 && Math.abs(mid.y - 350) < 160;
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "first-click-door.png") });
    check("a doorway is on the dot, and the mouse is not taken", near && !(await locked()), mid);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(1500);
    const after = await ev(() => ({ crossing: window.__nswpTest.crossing(), url: location.href }));
    check("a first click with a doorway on the dot goes nowhere", after.crossing === "none" && after.url === before.url, after);
  } else check("a doorway to try", false, "the Grove placed no main door");
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`first-click-presses: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`first-click-presses: ${Object.keys(results).length} checks, all as expected`);
