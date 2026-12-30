// The HUD and sign-in, swept across every world we serve (the owner, 2026-12-11: "i need our UI/HUD solid and i need
// things like phone login and other systems like that tested and verified reliable before we start putting too much
// effort into new worlds"). Every world in sites/sites.json, and the Forge, each at a desk, on a phone and in a made-up
// Quest 3 (iwer), from this checkout's builds, under each build's own content rules:
//
//   loads     the world is ready and draws, with no page error and no console error or shader line;
//   tiles     desk and phone: the world's name tile (top left) and the menu's mark (top right) shown, inside the
//             screen, apart from each other and from the bar; the world's own tile beside the mark, where it gives one;
//   arm       headset: hands down, nothing of the menu floats; the left hand turned palm up shows the arch ("Menu") on
//             its forearm, and the world's own tile where it gives one;
//   you       the You tab's sign-in rows as this browser should show them (packages/sdk/src/ui/identity.ts and
//             docs/backlog/you-menu-overhaul.md): signed out at a desk and on a phone, "Sign in with your phone" and
//             "Other ways to sign in"; a guest in a headset, "Sign in with your phone" and "Keep this guest as your account"
//             (BitBrowser's "Sign In" in VR is trials/vr-sign-in-window.mjs's);
//   overlap   desk and phone, as the visitor arrives: no nearer text sign (the welcome sign among them) over more
//             than 15% of a further one, the bar or the tiles; no line said over the bar. Judged only where both
//             are in view: each sign cut to the screen, and only one at least half on it;
//   pointed   desk and phone: what is pointed at is named above the bar, and not while the menu is open: on a phone the
//             words lay over the sheet's foot ("Sit on the bench" over "Keep this tab on your bar");
//   bar       every key on the bar has its icon (a drawn path, or a kept picture), and it fits the screen.
//
// Every address a page asked for that wasn't there is named in its row ("missing"), with the console's error.
// It prints one row for each world and view, each check "ok" or what is wrong, and a picture of the arrival and of
// You for every one (under SHOTS/hud-sweep), so a fault can be looked at.
//
// Sealed: Chrome's resolver finds no host; every request is answered here (each world's build at <world>.test,
// BitLogin's signer by a stand-in at bitlogin.network) or refused; relays are answered "nothing".
//
//   node scripts/build-sites.mjs && node sites/forge/build.mjs && npm run trial -- trials/hud-sweep.mjs
//   WORLDS=grove,forge VIEWS=desk,headset narrows it.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITES = JSON.parse(readFileSync(join(NSWP, "sites", "sites.json"), "utf8"));
const ALL = [...Object.keys(SITES.worlds), "forge"];
const WORLDS = (process.env.WORLDS ?? ALL.join(",")).split(",").filter((w) => ALL.includes(w));
const VIEWS = (process.env.VIEWS ?? "desk,phone,headset").split(",").filter((v) => ["desk", "phone", "headset"].includes(v));
const SIGN_IN = "https://bitlogin.network";
const OUT = join(SHOTS, "hud-sweep");
mkdirSync(OUT, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
const missing = WORLDS.filter((w) => !existsSync(join(NSWP, "sites", w, "dist", "index.html")));
if (missing.length) throw new Error(`Build these first: ${missing.join(", ")} (node scripts/build-sites.mjs; the Forge: node sites/forge/build.mjs)`);
// Each world and view has its own limit, and the whole its own: a hang never holds the machine for long.
const EACH_MS = 150_000;
setTimeout(() => {
  console.error(`hud-sweep: over ${WORLDS.length * VIEWS.length * 3} minutes, stopped`);
  process.exit(2);
}, WORLDS.length * VIEWS.length * 3 * 60_000).unref();

/** BitLogin's hidden signer, stood in: signed out, or the family's guest (a made-up key: nothing is signed). */
const signerPage = (world, guest) => `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(world)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const now = ${JSON.stringify(guest ? { unlocked: true, pubkey: "1".repeat(64), guest: true } : { unlocked: false })};
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), ...now });
});
say({ t: "ready" });
say({ t: "state", ...now });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
const table = [];
const faults = [];

/** Rectangles: whether two overlap, and how much of the first the second covers. */
const covered = (a, b) => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / Math.max(1, a.width * a.height) : 0;
};

async function sweep(world, view) {
  const site = `https://${world}.test`;
  const dist = join(NSWP, "sites", world, "dist");
  const row = { world, view };
  const pics = [];
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(view === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }),
  });
  try {
    if (view === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
    const refused = new Set();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(site, view === "headset") });
      if (url.origin !== site) {
        refused.add(url.origin);
        return route.abort();
      }
      const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`page: ${String(e).slice(0, 200)}`));
    // Every console error, and every warning that is the kit's or a shader's; a refused address's load failing is
    // the seal, not the world (each such address is listed under "asked").
    page.on("console", (m) => {
      const t = m.text();
      if (/Failed to load resource: net::ERR_FAILED/.test(t)) return;
      if (m.type() === "error" || (m.type() === "warning" && /\[nswp\]|shader|WebGL|GLSL/i.test(t))) errors.push(`${m.type()}: ${t.slice(0, 220)}`);
    });
    // Every address the page asked for that wasn't there, by name: a console's "404" alone doesn't say which.
    const missing = [];
    page.on("response", (r) => {
      if (r.status() >= 400) missing.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, "")}`);
    });
    // three.js announces each scene it makes: the signs are read from there.
    await page.addInitScript(() => {
      const hook = new EventTarget();
      window.__sweepScenes = [];
      hook.addEventListener("observe", (e) => e.detail?.isScene && window.__sweepScenes.push(e.detail));
      window.__THREE_DEVTOOLS__ = hook;
      // A canvas with words written on it is a sign's (the kit's textSprite): marked, with its first line.
      const write = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        if (this.canvas && !this.canvas.__words && String(text).trim()) this.canvas.__words = String(text).trim().slice(0, 30);
        return write.call(this, text, ...rest);
      };
    });
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
    const shot = async (what) => {
      const p = join(OUT, `${world}-${view}-${what}.png`);
      await page.screenshot({ path: p }).catch(() => null);
      pics.push(p);
      return p;
    };
    await page.goto(`${site}/`, { timeout: 60000 });
    const ready = await until(() => ev(() => window.__nswpTest?.state?.ready === true), 90000);
    const f0 = ready ? await ev(() => window.__nswpTest.framesDrawn?.() ?? 0) : 0;
    const drew = ready && (await until(() => ev((f) => (window.__nswpTest.framesDrawn?.() ?? 0) > f + 5, f0), 60000));
    await page.waitForTimeout(1500);
    const arrival = await shot("arrival");

    /** The HUD's parts, as the browser lays them out (null where not shown). */
    const hudBoxes = () => ev(() => {
      const root = document.querySelector("nswp-hud")?.shadowRoot;
      const box = (sel) => {
        const el = root?.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
      };
      const keys = [...(root?.querySelectorAll(".bar .key") ?? [])].filter((k) => k.getBoundingClientRect().width > 0).map((k) => {
        const art = k.querySelector(".arch");
        const drawn = !!art && ([...art.querySelectorAll("svg path")].some((p) => (p.getAttribute("d") ?? "").length > 3) || !!art.querySelector("canvas, img"));
        const r = k.getBoundingClientRect();
        return { label: (k.getAttribute("aria-label") ?? k.textContent ?? "").trim().slice(0, 40), drawn, right: r.x + r.width, left: r.x };
      });
      const says = [...(root?.querySelectorAll(".says") ?? [])].map((s) => s.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
      return { id: box(".id"), menu: box(".menu"), tile: box(".world-tile"), bar: box(".bar"), keys, says, width: innerWidth, height: innerHeight };
    });
    /** Every text sign the visitor can see, as a box on the screen (its sprite's corners, projected). */
    const signBoxes = () => ev(() => {
      let cam = null;
      const sprites = [];
      for (const s of window.__sweepScenes) s.traverse((o) => {
        if (!cam && o.isPerspectiveCamera) cam = o;
        // A text sign: a sprite drawn from a canvas with words on it, and seen (one faded right out is no sign; a glow
        // or a flame drawn on a canvas has no words).
        if (o.isSprite && o.visible && o.material?.map?.image?.__words && (o.material.opacity ?? 1) > 0.05 && o.material.visible !== false) sprites.push(o);
      });
      if (!cam) return [];
      const V = cam.position.constructor;
      cam.updateMatrixWorld(true);
      const out = [];
      for (const s of sprites) {
        let shown = true;
        for (let p = s; p; p = p.parent) if (!p.visible) shown = false;
        if (!shown) continue;
        const at = s.getWorldPosition(new V());
        const ahead = at.clone().applyMatrix4(cam.matrixWorldInverse);
        if (ahead.z > -0.2 || -ahead.z > 40) continue;
        const sc = s.getWorldScale(new V());
        const right = new V(1, 0, 0).applyQuaternion(cam.getWorldQuaternion(cam.quaternion.clone()));
        const up = new V(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(cam.quaternion.clone()));
        const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at.clone().addScaledVector(right, (a * sc.x) / 2).addScaledVector(up, (b * sc.y) / 2).project(cam));
        const xs = pts.map((p) => ((p.x + 1) / 2) * innerWidth);
        const ys = pts.map((p) => ((1 - p.y) / 2) * innerHeight);
        const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
        if (box.x > innerWidth || box.y > innerHeight || box.x + box.width < 0 || box.y + box.height < 0) continue;
        out.push({ ...box, far: Math.round(-ahead.z * 10) / 10, text: `${s.material.map.image.__words} (${at.x.toFixed(1)},${at.z.toFixed(1)})` });
      }
      return out;
    });

    // ---- loads
    row.loads = ready && drew ? "ok" : `not ready (${ready ? "no frames" : "never ready"})`;

    if (view !== "headset") {
      // ---- tiles
      const h = await hudBoxes();
      const inside = (b) => b && b.x >= -1 && b.y >= -1 && b.x + b.width <= h.width + 1 && b.y + b.height <= h.height + 1;
      const tileFaults = [];
      if (!h.id) tileFaults.push("no name tile");
      else if (!inside(h.id)) tileFaults.push("name tile off screen");
      if (!h.menu) tileFaults.push("no menu mark");
      else if (!inside(h.menu)) tileFaults.push("menu mark off screen");
      if (h.id && h.menu && covered(h.id, h.menu) > 0) tileFaults.push("name tile over the mark");
      if (h.tile && h.menu && (covered(h.tile, h.menu) > 0 || h.tile.x + h.tile.width > h.menu.x + 1)) tileFaults.push("world tile not beside the mark");
      for (const [n, b] of [["name tile", h.id], ["mark", h.menu], ["world tile", h.tile]]) if (b && h.bar && covered(b, h.bar) > 0) tileFaults.push(`${n} over the bar`);
      row.tiles = tileFaults.length ? tileFaults.join("; ") : `ok${h.tile ? " (with the world's tile)" : ""}`;
      // ---- bar
      const barFaults = [];
      if (!h.bar) barFaults.push("no bar");
      const blank = h.keys.filter((k) => !k.drawn).map((k) => k.label);
      if (blank.length) barFaults.push(`no icon: ${blank.join(", ")}`);
      if (h.keys.some((k) => k.right > h.width + 1 || k.left < -1)) barFaults.push("a key off screen");
      row.bar = barFaults.length ? barFaults.join("; ") : `ok (${h.keys.length} keys)`;
      // ---- overlap
      // Judged only where both are in view: each cut to the screen, and only a sign at least half on it. One mostly
      // off to the side is turned to, and then it stands elsewhere on the screen.
      const onScreen = (b) => {
        const x = Math.max(0, b.x), y = Math.max(0, b.y);
        const cut = { ...b, x, y, width: Math.min(h.width, b.x + b.width) - x, height: Math.min(h.height, b.y + b.height) - y };
        return cut.width > 0 && cut.height > 0 && cut.width * cut.height >= 0.5 * b.width * b.height ? cut : null;
      };
      const signs = (await signBoxes()).map(onScreen).filter(Boolean);
      const over = [];
      for (let i = 0; i < signs.length; i++) {
        for (let j = 0; j < signs.length; j++) {
          if (i === j) continue;
          const c = covered(signs[i], signs[j]);
          // The nearer covering the further: what the visitor can't read.
          if (c > 0.15 && signs[j].far < signs[i].far) over.push(`"${signs[i].text}" ${Math.round(c * 100)}% under "${signs[j].text}"`);
        }
        for (const [n, b] of [["the bar", h.bar], ["the name tile", h.id], ["the mark", h.menu], ["the world tile", h.tile]]) {
          const c = b ? covered(signs[i], b) : 0;
          if (c > 0.15) over.push(`"${signs[i].text}" ${Math.round(c * 100)}% under ${n}`);
        }
      }
      for (const s of h.says) if (h.bar && covered(s, h.bar) > 0) over.push("a line said over the bar");
      row.overlap = over.length ? over.join("; ") : `ok (${signs.length} signs in view)`;
      // ---- you
      await ev(() => window.__nswpTest.hud.setOpen(true, "you"));
      await page.waitForTimeout(900);
      const rows = await until(async () => {
        const r = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.filter((i) => i.kind !== "line" && !i.hidden).map((i) => String(i.label)) ?? null);
        return r && r.some((l) => /^Sign in with your phone/.test(l)) ? r : null;
      }, 10000) ?? (await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.filter((i) => i.kind !== "line" && !i.hidden).map((i) => String(i.label)) ?? []));
      const youFaults = [];
      for (const w of ["Sign in with your phone", "Other ways to sign in"]) if (!rows.includes(w)) youFaults.push(`no "${w}" (rows: ${rows.join(" | ").slice(0, 160)})`);
      const shown = await ev(() => [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".sheet button, .sheet [role=button]") ?? [])].map((b) => b.textContent.trim()).filter((t) => /^Sign in with your phone/.test(t)));
      if (!shown.length) youFaults.push("the Sign in row isn't drawn in the sheet");
      row.you = youFaults.length ? youFaults.join("; ") : "ok";
      row.you_rows = rows;
      await shot("you");
      // ---- pointed: words held up here, so that the world's own don't take their place meanwhile.
      const named = async (open) => {
        await ev((o) => window.__nswpTest.hud.setOpen(o, "you"), open);
        await page.waitForTimeout(700);
        return ev(() => {
          const at = document.querySelector("nswp-hud")?.shadowRoot?.querySelector(".target");
          return !!at && at.textContent === "Sit on the bench" && at.getClientRects().length > 0 && getComputedStyle(at).visibility !== "hidden";
        });
      };
      await ev(() => { const c = window.__nswpTest.controls; c.setTarget("Sit on the bench"); c.setTarget = () => {}; });
      const [closed, open, again] = [await named(false), await named(true), await named(false)];
      row.pointed = closed && !open && again ? "ok" : `named with the menu away ${closed}, open ${open}, away again ${again}`;
      row.signs = signs.map((s) => `${s.text} @${s.far}m`);
    } else {
      // ---- headset: a real press on Enter VR.
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
      const box = await until(() => enter.boundingBox(), 15000);
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
      if (!presenting) {
        row.arm = "no session started";
      } else {
        await page.waitForTimeout(800);
        const described = () => ev(() => window.__nswpTest.console.describe());
        await ev(() => { for (const side of ["left", "right"]) { const c = window.__xr.controllers[side]; c.position.set(side === "left" ? -0.25 : 0.25, 0.9, -0.2); c.quaternion.set(0, 0, 0, 1); } });
        await page.waitForTimeout(600);
        const resting = await described();
        await ev(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
        await ev(() => {
          const c = window.__nswpTest.console;
          let top = c.group;
          while (top.parent) top = top.parent;
          let cam = null;
          top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
          const rig = cam.parent;
          rig.updateMatrixWorld(true);
          const eyes = cam.getWorldPosition(cam.position.clone());
          const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
          const ctl = window.__xr.controllers.left;
          ctl.position.set(at.x, at.y, at.z);
          ctl.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
        });
        const onArm = (await until(async () => { const d = await described(); return d.buttons.includes("Menu") ? d : null; }, 6000)) ?? (await described());
        const worldName = await ev(() => window.__nswpTest.controls.view().world?.name ?? null);
        await shot("arm");
        const armFaults = [];
        if (resting.buttons.length || resting.open) armFaults.push(`something floats with the hands down (${resting.buttons.join(", ")})`);
        if (onArm.arm !== "left" || !onArm.buttons.includes("Menu")) armFaults.push(`palm up shows no arch (arm ${onArm.arm ?? "none"}, ${onArm.buttons.join(", ") || "nothing"})`);
        if (worldName && !onArm.buttons.includes(worldName)) armFaults.push(`no world tile "${worldName}" on the arm`);
        row.arm = armFaults.length ? armFaults.join("; ") : `ok${worldName ? ` (with "${worldName}")` : ""}`;
        // ---- you, in the headset's own menu: the arm put down first (else it opens on that wrist), then floating
        // before the eyes, on its You tab.
        await ev(() => { const c = window.__xr.controllers.left; c.position.set(-0.25, 0.9, -0.2); c.quaternion.set(0, 0, 0, 1); window.__xr.quaternion.set(0, 0, 0, 1); });
        await until(async () => (await described()).buttons.length === 0, 5000);
        await ev(() => window.__nswpTest.console.setOpen(true, "here"));
        await page.waitForTimeout(900);
        await ev(() => window.__nswpTest.console.pressLabelled("You"));
        await page.waitForTimeout(1200);
        const rows = await until(async () => {
          const r = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.filter((i) => i.kind !== "line" && !i.hidden).map((i) => String(i.label)) ?? null);
          return r && r.some((l) => /^Keep this guest/.test(l)) ? r : null;
        }, 10000) ?? (await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.filter((i) => i.kind !== "line" && !i.hidden).map((i) => String(i.label)) ?? []));
        const youFaults = [];
        for (const w of ["Sign in with your phone", "Keep this guest as your account"]) if (!rows.includes(w)) youFaults.push(`no "${w}"`);
        const sheet = await described();
        row.you_sheet = { open: sheet.open, mount: sheet.mount, section: sheet.section, buttons: sheet.buttons };
        const drawnRows = sheet.buttons;
        if (!sheet.open || sheet.section !== "you") youFaults.push(`the headset's menu didn't open on You (open ${sheet.open}, ${sheet.mount}, on "${sheet.section}")`);
        for (const want of ["Sign in with your phone", "Keep this guest as your account"]) if (rows.includes(want) && !drawnRows.includes(want)) youFaults.push(`"${want}" not drawn on the headset's sheet`);
        row.you = youFaults.length ? youFaults.join("; ") : "ok";
        row.you_rows = rows;
        await shot("you");
      }
    }
    row.console = errors.length ? `${errors.slice(0, 4).join(" || ")}${missing.length ? ` (missing: ${[...new Set(missing)].join(", ")})` : ""}` : "ok";
    if (missing.length) row.missing = [...new Set(missing)];
    row.asked = [...refused].filter((o) => o !== SIGN_IN);
  } catch (e) {
    row.error = String(e?.message ?? e).slice(0, 300);
  } finally {
    await ctx.close().catch(() => null);
  }
  row.pictures = pics;
  return row;
}

try {
  for (const world of WORLDS) {
    for (const view of VIEWS) {
      const t0 = Date.now();
      const row = await Promise.race([sweep(world, view), new Promise((r) => setTimeout(() => r({ world, view, error: `over ${EACH_MS / 1000} s` }), EACH_MS))]);
      row.seconds = Math.round((Date.now() - t0) / 1000);
      table.push(row);
      const bad = ["loads", "tiles", "arm", "you", "pointed", "overlap", "bar", "console", "error"].filter((k) => k in row && !String(row[k]).startsWith("ok"));
      for (const k of bad) faults.push({ world, view, check: k, what: row[k], pictures: row.pictures });
      console.error(`hud-sweep: ${world} ${view}: ${bad.length ? `${bad.length} fault(s): ${bad.join(", ")}` : "all ok"} (${row.seconds} s)`);
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ table, faults }, null, 1));
console.log(`hud-sweep: ${table.length} world-views, ${faults.length} fault(s)`);
process.exit(faults.length ? 1 : 0);
