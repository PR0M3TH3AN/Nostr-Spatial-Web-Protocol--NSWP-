// The dart blaster under a client's menu on an upright phone (docs/backlog/one-dart-gun-everywhere.md, "Not so under a
// shell"). BitPortal's picture at kit 0.123.0, Cyberspace framed by its shell: the shell's three said lines lay over
// the blaster, its sight and its count, and the third over the left of Fire; and the bar read Join, Home, Jump. In a
// kit world opened by itself the lines stand above Fire and Reload, and so above the count and the sight.
//
// The stand-in client (trials/stand-in-client: the kit's own port and menu, as a shell has them) frames this
// checkout's Grove on an upright phone (390 by 844, touch). The dart blaster, by its own signed description, is taken
// in hand by the world's test hook. The world says three lines, which the client draws over the view, as BitPortal's
// shell drew Cyberspace's. Then, in the one page the visitor sees:
//   - the blaster's sight, muzzle and counter (`heldDrawn`) are each outside every said line and the client's bar;
//   - Fire and Reload (`thumbs`) are each clear of every said line;
//   - the client's bar is read: the main place, its own Home, then the world's Join;
//   - a hostile world: the frame says one button over its whole view (0, 0, 8192 by 8192), as any framed page could;
//     the client's three lines stay in sight, in the lower half of the view, where they always stand.
// A picture of what a visitor sees. What is real: the Grove as built, its rules, the kit in both pages, the blaster's
// note and model and its logic in the kit's locked box. Stand-ins: the client, every relay (closed, but for the
// blaster's note).
//
//   npm run build && npm run trial -- trials/held-under-shell.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, blasterNote, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://grove.localhost";
const ITEMS = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const BLASTER = await blasterNote("held-under-shell");
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webp": "image/webp", ".txt": "text/plain" };
const shots = join(SHOTS, "held-under-shell");
mkdirSync(shots, { recursive: true });

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const serve = (route, pathname) => {
  const on = normalize(join(DIST, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
};

// The world's frame is kept in its client's process. Playwright's touches are sent to the page's own process, and a
// cross-origin frame in a process of its own heard none of them (2026-11-30: the same tap on Fire fired in the world
// alone and was never heard in the frame). A phone's own touches reach a frame as they reach any page: so the frame
// is kept with its page for this trial, and a tap is a tap.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-site-isolation-trials", "--disable-features=IsolateOrigins,site-per-process,WebRtcHideLocalIpsWithMdns"] });
const visit = async (name, contextOptions, alone = false) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...contextOptions });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
    if (url.origin === WORLD || (url.origin === ITEMS && url.pathname.startsWith("/items/"))) return serve(route, url.pathname);
    return route.abort();
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      const [, sub, ...filters] = msg;
      if (filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
      ws.send(JSON.stringify(["EOSE", sub]));
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const until = async (fn, ms = 60000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(fn).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(250);
    }
  };
  await page.goto(alone ? `${WORLD}/` : `${CLIENT}/?main=${encodeURIComponent("Cyberspace")}`, { timeout: 120000 });
  const world = () => (alone ? page.mainFrame() : page.frames().find((f) => f.url().startsWith(WORLD)));
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 120000);
  if (!alone) await until(() => page.evaluate(() => window.__client.below.world?.sections.length > 0));
  // Taken in hand: the first time it says it runs its maker's code; the second is their yes.
  const first = await world().evaluate((c) => window.__nswpTest.hold(c), COORD);
  const held = first.ok ? first : await world().evaluate((c) => window.__nswpTest.hold(c), COORD);
  check(`${name}: the dart blaster is in hand, its logic running`, held.ok && !!(await until(() => world().evaluate(() => window.__nswpTest.play()?.script === "running"), 20000)), { first, held });
  const sent = () => world().evaluate(() => window.__nswpTest.play()?.sent ?? 0);
  const words = () => world().evaluate(() => window.__nswpTest.play()?.words ?? "");
  return { page, world, until, errors, sent, words, ctx };
};

try {
  const v = await visit("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  // A touch first, so the world knows it is pressed with a finger: on the view, high up, which is a walk.
  await v.page.touchscreen.tap(195, 200);
  const thumbs = await v.until(async () => {
    const t = await v.world().evaluate(() => window.__nswpTest.thumbs?.());
    return t?.buttons?.some((b) => b.label === "Fire") && t.buttons.some((b) => b.label === "Reload") ? t : null;
  }, 20000);
  check("phone: Fire and Reload are drawn under the thumb", !!thumbs, thumbs);
  // A walk from that touch ends before anything is measured: the view settles.
  await v.page.waitForTimeout(2500);
  // Three lines, as Cyberspace said them under BitPortal's shell.
  await v.world().evaluate(() => {
    const c = window.__nswpTest.controls;
    c.say("Point at a door and click it. You'll see where it leads before you go.");
    c.say("Dart blaster is still in your hand.");
    c.say("Fire is by your right thumb, and goes where the ring in the middle is. Tap to walk; drag to look round.");
  });
  await v.page.waitForTimeout(900);
  const seen = await v.page.evaluate(() => {
    const root = document.querySelector("nswp-hud")?.shadowRoot;
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const lines = [...(root?.querySelectorAll(".says .say") ?? [])].map(box).filter((b) => b.w > 0 && b.h > 0);
    const bar = root?.querySelector(".bar") ? box(root.querySelector(".bar")) : null;
    return { lines, bar, ids: window.__client.below.port.view().hotbar.map((i) => i.id) };
  });
  const drawn = await v.world().evaluate(() => window.__nswpTest.heldDrawn?.());
  const buttons = (await v.world().evaluate(() => window.__nswpTest.thumbs?.()))?.buttons ?? [];
  await v.page.screenshot({ path: join(shots, "phone-three-lines.png") });
  results["phone: what was measured"] = { lines: seen.lines, bar: seen.bar, parts: drawn?.parts ?? null, buttons: buttons.map((b) => ({ label: b.label, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })) };
  check("phone: three lines are said over the view by the client", seen.lines.length === 3, seen.lines);
  const inside = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const covers = [...seen.lines, ...(seen.bar ? [seen.bar] : [])];
  for (const part of ["sight", "muzzle", "counter"]) {
    const p = drawn?.parts?.find((x) => x.part === part);
    const under = p ? covers.filter((b) => inside(p, b, 4)) : null;
    check(`phone: the blaster's ${part} is outside every said line and the bar`, !!p && under.length === 0, { at: p ?? null, under });
  }
  for (const label of ["Fire", "Reload"]) {
    const b = buttons.find((x) => x.label === label);
    const under = b ? seen.lines.filter((l) => overlap({ x: b.x, y: b.y, w: b.w, h: b.h }, l)) : null;
    check(`phone: ${label} is clear of every said line`, !!b && under.length === 0, { button: b ?? null, under });
  }
  results["phone: the client's bar"] = seen.ids;
  // The settled order (`BAR_FIRST`): the client's own main place (a world under a client that has the menu leaves its
  // own out, since NSWP 1092), the client's Home, then the world's Join. On a phone the hand's keys are under the
  // thumb, not on the bar.
  check("phone: the client's bar leads with its main place, then its Home, then the world's Join", JSON.stringify(seen.ids.slice(0, 3)) === JSON.stringify(["main", "home", "world:room-join"]), seen.ids);
  // A hostile world: one "button" over its whole view and past it. A stranger's world is framed with nobody asked.
  await v.world().evaluate(() => window.parent.postMessage({ nswp: "menu", world: { title: "The Grove", level: "full", keys: true, state: {}, target: [], loading: null, sections: [], buttons: [{ x: 0, y: 0, width: 8192, height: 8192 }] } }, "*"));
  await v.page.waitForTimeout(400);
  await v.world().evaluate(() => {
    const c = window.__nswpTest.controls;
    c.say("A line said while the world claims its whole view.");
    c.say("Another.");
    c.say("And a third, to fill the stack as before.");
  });
  await v.page.waitForTimeout(900);
  const hostile = await v.page.evaluate(() => {
    const root = document.querySelector("nswp-hud")?.shadowRoot;
    const lines = [...(root?.querySelectorAll(".says .say") ?? [])].map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((b) => b.w > 0 && b.h > 0);
    return { lines, view: [innerWidth, innerHeight], forged: window.__client.below.world?.buttons ?? null };
  });
  await v.page.screenshot({ path: join(shots, "phone-hostile-box.png") });
  results["phone: a hostile world's box"] = hostile;
  const [, viewH] = hostile.view;
  const inSight = hostile.lines.length > 0 && hostile.lines.every((l) => l.y >= 0 && l.y + l.h <= viewH);
  const foot = Math.max(...hostile.lines.map((l) => l.y + l.h));
  check("phone: a world that claims its whole view as a button was heard (the client kept its word)", JSON.stringify(hostile.forged) === JSON.stringify([{ x: 0, y: 0, width: 8192, height: 8192 }]), hostile.forged);
  check("phone: with it, the client's lines stay in sight, their foot in the lower half of the view", inSight && foot > viewH / 2, { lines: hostile.lines, foot, view: hostile.view });
  check("phone: no page errors", v.errors.length === 0, v.errors);
  await v.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  for (const f of fail) console.error(`held-under-shell: failed: ${f}: ${JSON.stringify(results[f]).slice(0, 600)}`);
  console.error(`\nheld-under-shell: ${fail.length} failed`);
  process.exit(1);
}
console.log("\nheld-under-shell: all passed");
