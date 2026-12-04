// The dart blaster in hand, in one place everywhere (docs/backlog/one-dart-gun-everywhere.md). The owner, choosing
// between his two pictures on 2026-12-03: "like cyberspace for the gun position": low at the right, turned up towards
// the middle, the grip running off the foot of the view behind the bar; and nothing that matters on it (the sight, the
// muzzle, the counter) behind a bar.
//
// In this checkout's Gallery under its built rules, with the blaster's own signed description and model, at a desk, on
// an upright phone and in the made-up headset (iwer's Quest 3):
//   - the model drawn is the one its note names (its hash);
//   - its sight, muzzle and counter are clear of every bar over the view (`viewCovers`), by 8 px;
//   - the bar leads with the place's own keys, then Fire and Reload;
//   - on the phone, the item's buttons stand above every bar;
//   - a picture of each, for the owner.
// What is real: the Gallery as built, its rules, the kit in it, the blaster's note and model. Stand-ins: every relay
// (closed, but for the blaster's note), and the headset.
//
//   npm run build && npm run trial -- trials/held-place.mjs [desk|phone|headset]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4394`;
const REAL = "https://gallery.bitblocks.network";
const ITEMS = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const GROVE = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const BLASTER = JSON.parse(readFileSync(join(NSWP, "sites", "items", "dart-blaster.event.json"), "utf8"));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const MODEL = BLASTER.tags.find((t) => t[0] === "model")[3];
const CLEAR = 8;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`held-place: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const inBox = (p, c) => p.x > c.x - CLEAR && p.x < c.x + c.w + CLEAR && p.y > c.y - CLEAR && p.y < c.y + c.h + CLEAR;
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const devices = process.argv.slice(2).filter((a) => ["desk", "phone", "sideways", "headset"].includes(a));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
mkdirSync(SHOTS, { recursive: true });
try {
  for (const device of devices.length ? devices : ["desk", "phone", "sideways", "headset"]) {
    const n = (s) => `${device}: ${s}`;
    const phone = device === "phone" || device === "sideways";
    const viewport = device === "phone" ? { width: 390, height: 844 } : device === "sideways" ? { width: 844, height: 390 } : { width: 1100, height: 700 };
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    try {
      await ctx.addInitScript(() => {
        window.__nswpTrial = { gate: true };
      });
      if (!phone) await ctx.addInitScript(() => {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
      });
      if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        // The blaster's files, where its note says they are: served from this checkout's own build.
        const items = (url.origin === ITEMS || url.origin === REAL) && url.pathname.startsWith("/items/");
        if (url.origin !== WORLD && !items) return route.abort();
        const root = items ? GROVE : DIST;
        const on = normalize(join(root, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(root) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
        return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(root)(url.pathname), ...(items ? { "access-control-allow-origin": "*" } : {}) }, body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
      const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
      const ev = (fn, a) => page.evaluate(fn, a);
      await page.goto(`${WORLD}/`, { timeout: 120000 });
      await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
      if (phone) await page.touchscreen.tap(200, 300); // a touch, so the page knows the form it is held in
      if (device === "headset") {
        await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
        const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
        await until(() => enter.isVisible(), 10000);
        const box = await enter.boundingBox();
        if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        check(n("a session starts in the made-up headset"), !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)));
      }
      const first = await ev((c) => window.__nswpTest.hold(c), COORD);
      if (!first?.ok) await ev((c) => window.__nswpTest.hold(c), COORD);
      check(n("the dart blaster is in hand, its logic running"), !!(await until(() => ev(() => window.__nswpTest.play()?.script === "running"), 30000)));
      await page.waitForTimeout(1500);
      if (device !== "headset") {
        const drawn = await until(() => ev(() => window.__nswpTest.heldDrawn()), 10000);
        check(n("the model drawn is the one its note names"), drawn?.model === MODEL, { drawn: drawn?.model, note: MODEL });
        const covers = await ev(() => window.__nswpTest.viewCovers());
        const all = [...covers.bars, ...covers.buttons];
        const under = (drawn?.parts ?? []).filter((p) => all.some((c) => inBox(p, c)));
        check(n("its sight, muzzle and counter are clear of every bar and button, by 8 px"), (drawn?.parts?.length ?? 0) === 3 && under.length === 0, { parts: drawn?.parts, covers, under });
        const bar = await ev(() => window.__nswpTest.controls.view().hotbar.map((i) => i.id));
        const lead = ["main", "home", "room-join"].filter((id) => bar.includes(id));
        const fire = bar.indexOf("item-use");
        if (phone) check(n("Fire and Reload are the thumb's, not the bar's"), fire === -1, bar);
        else check(n("the bar leads with the place's own keys, then Fire and Reload"), fire >= 0 && lead.every((id) => bar.indexOf(id) < fire) && bar.indexOf("item-second") === fire + 1, bar);
        if (phone) check(n("the item's buttons stand above every bar"), covers.buttons.length > 0 && covers.buttons.every((b) => covers.bars.every((c) => !overlap(b, c))), covers);
        results[n("where its parts are")] = drawn?.parts;
        if (phone) {
          // Three lines said, as a game says them: none over Fire, Reload, the count or the sight (BitPortal, 2026-12-04).
          for (const words of ["Fire is by your right thumb, and goes where the ring in the middle is.", "Tap to walk; drag to look round.", "5 darts, then a reload."]) await ev((w) => window.__nswpTest.controls.say(w), words);
          await page.waitForTimeout(900);
          const lines = await ev(() => [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".says .say") ?? [])].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((r) => r.w > 0 && r.h > 0));
          const now = await ev(() => ({ buttons: window.__nswpTest.viewCovers().buttons, parts: window.__nswpTest.heldDrawn()?.parts ?? [] }));
          const point = (p, c) => p.x > c.x - 2 && p.x < c.x + c.w + 2 && p.y > c.y - 2 && p.y < c.y + c.h + 2;
          const over = [...now.buttons.filter((b) => lines.some((l) => overlap(b, l))).map((b) => `button at ${b.x},${b.y}`), ...now.parts.filter((p) => lines.some((l) => point(p, l))).map((p) => p.part)];
          check(n("three lines said cover none of Fire, Reload, the count or the sight"), lines.length === 3 && now.buttons.length > 0 && over.length === 0, { lines, ...now, over });
          await page.screenshot({ path: join(SHOTS, `held-place-gallery-${device}-three-lines.png`) });
        }
      }
      await page.screenshot({ path: join(SHOTS, `held-place-gallery-${device}.png`) });
      check(n("no page errors"), errors.length === 0, errors);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\nheld-place: ${fail.length} failed`);
  process.exit(1);
}
console.log("\nheld-place: all passed");
