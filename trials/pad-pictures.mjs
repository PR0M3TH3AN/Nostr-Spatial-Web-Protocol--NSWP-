// Pictures first, before code (docs/plans/intent-in-every-mode.md, step 6): a phone held upright and on its side,
// the dart blaster in hand, the stick and buttons laid out with it as section 5 sketches them, once with the bar
// stepped aside (as while a round is played, `setPlaying`) and once with the bar kept small. For the owner to choose.
//
// What is real: this checkout's Grove under its built rules, the kit's held view and bar, the blaster's model. Made
// up for the pictures: the stick and the three buttons (drawn over the page by this script, in the look of the
// kit's thumb buttons; the kit's own two thumb buttons are hidden for them), the hold upright (the plan's numbers,
// tried through the trial's hook), the bar's smaller size, and every relay (this script).
//
//   npm run trial -- trials/pad-pictures.mjs        → .shots/pad-*.png (never committed)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const SHOTS = join(NSWP, ".shots");
mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("pad-pictures stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

/**
 * The holds: on its side, as at a desk (the kit's own); upright, no more than 0.38 of the view's height, and across
 * 0.45 rather than the plan's 0.6: at 0.6 on a phone 390 wide its right side ran under Fire (the first picture), and
 * the plan's rule is that the buttons never stand over it. (Across is where its middle is; seen from behind and
 * turned in, it shows a little right of that.)
 */
const UPRIGHT_HOLD = { across: 0.45, down: 0.9, depth: 0.38, widest: 0.42, tallest: 0.38, turn: [0.05, 0.07, 0.02] };

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const made = [];
try {
  for (const upright of [true, false]) {
    for (const bar of ["aside", "small"]) {
      const viewport = upright ? { width: 390, height: 844 } : { width: 844, height: 390 };
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
        ws.onMessage((m) => {
          let msg;
          try { msg = JSON.parse(String(m)); } catch { return; }
          if (msg[0] !== "REQ") return;
          if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
          ws.send(JSON.stringify(["EOSE", msg[1]]));
        }),
      );
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin === REAL && url.pathname.startsWith("/items/")) {
          const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
          return existsSync(file) ? route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
        }
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
        return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
      const ev = (fn, arg) => page.evaluate(fn, arg);
      await page.goto(`${WORLD}/`, { timeout: 60000 });
      await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
      const d0 = await ev(() => window.__nswpTest.framesDrawn());
      await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
      let held = await ev((c) => window.__nswpTest.hold(c), COORD);
      if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
      await until(async () => (await ev(() => window.__nswpTest.play()))?.script === "running", 20000);
      if (upright) await ev((h) => window.__nswpTest.heldHold(h), UPRIGHT_HOLD);
      // Stepped aside, as while a round is played. (On a phone the kit keeps the bar while a round is played today,
      // as there is no keyboard: this picture is the proposal, so the bar is put out of the way here.)
      if (bar === "aside")
        await ev(() => {
          for (const b of document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".bar") ?? []) b.style.display = "none";
        });
      else
        await ev(() => {
          // The bar kept small: the same bar at 0.72 of its size, from the foot of the view.
          const hud = document.querySelector("nswp-hud");
          for (const b of hud?.shadowRoot?.querySelectorAll(".bar") ?? []) {
            b.style.transform = "scale(0.72)";
            b.style.transformOrigin = "50% 100%";
          }
        });
      // The pad, drawn for the picture in the kit's thumb buttons' look; the kit's own two hidden for it.
      await ev((upright) => {
        const thumbs = document.querySelector('[data-nswp="thumb-presses"]');
        const sightWas = thumbs?.shadowRoot?.querySelector(".sight");
        // Out of the layout, not only unseen: the held view keeps clear of whatever is pressed, and these are replaced.
        // (The kit shows its layer again each frame; its buttons and sight, inside it, it leaves alone.)
        for (const e of thumbs?.shadowRoot?.querySelectorAll(".pad, .sight") ?? []) e.style.display = "none";
        const accent = getComputedStyle(document.documentElement).getPropertyValue("--nswp-accent").trim() || "#ffb65c";
        const layer = document.createElement("div");
        Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: "2147483002", pointerEvents: "none" });
        const round = (o) => {
          const e = document.createElement("div");
          Object.assign(e.style, { position: "absolute", borderRadius: "50%", border: `2px solid ${accent}`, background: "rgba(10,16,24,0.5)", color: "#eef5fb", font: "650 15px system-ui, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", textShadow: "0 1px 2px rgba(0,0,0,0.7)", boxSizing: "border-box" }, o.style);
          e.textContent = o.text ?? "";
          layer.append(e);
          return e;
        };
        const W = innerWidth;
        const H = innerHeight;
        const foot = 18;
        // The sight, in the middle, as the kit draws it.
        round({ style: { left: `${W / 2 - 17}px`, top: `${H / 2 - 17}px`, width: "34px", height: "34px", border: "2px solid #eef5fb", background: "transparent" } });
        void sightWas;
        // The stick under the left thumb: its ring, and the knob at rest.
        round({ style: { left: "22px", bottom: `${foot + 8}px`, width: "120px", height: "120px", background: "rgba(10,16,24,0.35)", border: `2px solid ${accent}99` } });
        round({ style: { left: `${22 + 60 - 26}px`, bottom: `${foot + 8 + 60 - 26}px`, width: "52px", height: "52px", background: `${accent}55` } });
        // The buttons under the right thumb, in an arc round the corner: Fire large, Reload and Crouch small.
        if (upright) {
          round({ text: "Fire", style: { right: "18px", bottom: `${foot + 70}px`, width: "78px", height: "78px", background: `${accent}47` } });
          round({ text: "R", style: { right: "30px", bottom: `${foot + 70 + 78 + 14}px`, width: "54px", height: "54px", fontSize: "13px" } });
          round({ text: "C", style: { right: "30px", bottom: `${foot}px`, width: "54px", height: "54px", fontSize: "13px" } });
        } else {
          // Up the right edge, right of the blaster: Crouch in the corner, Reload over it, Fire over that.
          round({ text: "Fire", style: { right: "18px", bottom: `${foot + 54 + 12 + 54 + 12}px`, width: "78px", height: "78px", background: `${accent}47` } });
          round({ text: "R", style: { right: "30px", bottom: `${foot + 54 + 12}px`, width: "54px", height: "54px", fontSize: "13px" } });
          round({ text: "C", style: { right: "30px", bottom: `${foot}px`, width: "54px", height: "54px", fontSize: "13px" } });
        }
        document.body.append(layer);
      }, upright);
      await page.waitForTimeout(2000);
      /** How far any drawn button stands over the held thing's box, with 8 px kept between: the most of any, in px. */
      const overIt = () =>
        ev(() => {
          const b = window.__nswpTest.heldOnView?.();
          if (!b) return null;
          let most = 0;
          for (const e of document.body.lastElementChild?.children ?? []) {
            if (!e.textContent) continue;
            const r = e.getBoundingClientRect();
            const w = Math.min(r.right + 8, b.x + b.w) - Math.max(r.left - 8, b.x);
            const h = Math.min(r.bottom + 8, b.y + b.h) - Math.max(r.top - 8, b.y);
            if (w > 0 && h > 0) most = Math.max(most, Math.round(Math.min(w, h)));
          }
          return most;
        });
      // Upright: as far right as the plan's 0.6 allows with the buttons never over it, searched down to 0.45.
      let uprightAcross = null;
      if (upright) {
        for (let across = 0.6; across >= 0.449; across -= 0.01) {
          await ev((h) => window.__nswpTest.heldHold(h), { ...UPRIGHT_HOLD, across });
          await page.waitForTimeout(350);
          if ((await overIt()) === 0) {
            uprightAcross = Math.round(across * 100) / 100;
            break;
          }
        }
      }
      // Upright with the bar kept small: the kit's rule moves the held thing across first, which here is under the
      // drawn Fire, a button it doesn't know of yet. With the pad's buttons among what it keeps clear of, it would go
      // up instead, above the bar: so it is lifted that way here, its foot 8 px over the bar's top.
      if (upright && bar === "small") {
        let hold = { ...UPRIGHT_HOLD, across: uprightAcross ?? UPRIGHT_HOLD.across };
        for (let i = 0; i < 6; i++) {
          const lift = await ev(() => {
            const b = window.__nswpTest.heldOnView?.();
            const tops = [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".bar") ?? [])].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top);
            if (!b || !tops.length) return 0;
            return (b.y + b.h - (Math.min(...tops) - 8)) / innerHeight;
          });
          if (lift <= 0.002) break;
          hold = { ...hold, down: hold.down - lift };
          await ev((h) => window.__nswpTest.heldHold(h), hold);
          await page.waitForTimeout(600);
        }
      }
      // What the kit said a moment ago ("Fire is by your right thumb…") goes after a few seconds: gone for the picture.
      await ev(() => {
        for (const e of document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".say") ?? []) e.remove();
      });
      await page.waitForTimeout(500);
      const name = `pad-${upright ? "upright" : "side"}-bar-${bar}.png`;
      await page.screenshot({ path: join(SHOTS, name) });
      const over = await overIt();
      made.push({ name, buttonsOverIt: over, across: upright ? uprightAcross : "the kit's", held: held.ok, script: (await ev(() => window.__nswpTest.play()))?.script, onView: await ev(() => window.__nswpTest.heldOnView?.()) });
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(made, null, 1));
