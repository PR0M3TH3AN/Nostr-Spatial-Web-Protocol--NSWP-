// The first-time hint for the menu on the wrist (sdk/arm-hint.ts), in the Gallery, in a made-up Quest 3 (iwer), with a
// panel close in front of somebody new, its top edge 1.15 m up as Cyberspace's search panel's:
//
//   - standing at it: no hint while they read, and the hint within a second or so of looking away, marked as said only then;
//   - seated at it, reading all along: nothing for half a minute, then the hint over the panel's top edge, clear of it;
//   - either way, what else is said (the room's notice) comes at once, over the panel's top edge and never on it;
//   - and the same at one of the Gallery's own low signs, which its page names (`kit.sign`), with no panel there.
//
// What is real: this checkout's build of the Gallery, its kit, a real Chrome, the world's own frame loop, and the panel,
// which is the kit's (it names itself: the page says nothing). Made up: the headset, and the panel's words.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-hint.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const HINT = "Look at your wrist, as at a watch, or turn a hand palm up, to find your menu.";
const FOUND = "nswp.console.found-arm";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build it first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", ...SEALED()] });
setTimeout(() => {
  console.error("arm-hint: out of time");
  process.exit(2);
}, 190000).unref();

/**
 * Somebody new in the made-up headset, their eyes `eye` metres up, with the panel hung before a real press takes them in;
 * or, `atSign`, standing 1.3 m before one of the Gallery's own signs.
 */
const visit = async (name, eye, atSign = false) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, () => {});
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(([eye, atSign]) => {
    const t = window.__nswpTest;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    const rig = cam.parent;
    // A panel 0.75 m ahead, its bar's top edge 1.15 m up, leaning back, as a lectern. Hung again each time the rig moves.
    const text = "Search\n\n# Tags\nStrangers' worlds\nNew this week\nNear your friends";
    const panel = atSign ? null : t.panels.open({ kind: "note", title: "Search", text }, { keep: false, place: { width: 0.9 } });
    // The lowest of the world's own signs.
    const signs = [];
    if (atSign) top.traverse((o) => void (o.name === "nswp-sign" && signs.push(o)));
    const sign = signs.sort((a, b) => a.position.y - b.position.y)[0];
    window.__trial = {
      rig,
      panel: panel ? panel.group : sign,
      hang() {
        if (sign) {
          rig.rotation.set(0, 0, 0);
          rig.position.x = sign.position.x;
          rig.position.z = sign.position.z + 1.3;
          rig.updateMatrixWorld(true);
          return;
        }
        rig.updateMatrixWorld(true);
        const yaw = (Math.atan2(rig.matrixWorld.elements[8], rig.matrixWorld.elements[10]) * 180) / Math.PI;
        panel.moveTo({ yaw, pitch: -30 });
        panel.group.position.copy(rig.localToWorld(rig.position.clone().set(0, 0.8, -0.75)));
        panel.group.updateMatrixWorld(true);
        const up = this.panelTop() - rig.getWorldPosition(rig.position.clone()).y;
        panel.group.position.y += 1.15 - up;
        panel.group.updateMatrixWorld(true);
      },
      /** The highest a box round what is drawn of `o` reaches, or the lowest. */
      edge(o, which) {
        const v = rig.position.clone();
        let best = which === "top" ? -Infinity : Infinity;
        o.traverseVisible((m) => {
          if (!m.geometry) return;
          m.geometry.computeBoundingBox();
          const { min, max } = m.geometry.boundingBox;
          for (let i = 0; i < 8; i++) {
            const y = m.localToWorld(v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)).y;
            best = which === "top" ? Math.max(best, y) : Math.min(best, y);
          }
        });
        return best;
      },
      panelTop: () => window.__trial.edge(window.__trial.panel, "top"),
      look: (down, right) => {
        // Turned to the right about up, then down.
        const [a, b] = [(-down * Math.PI) / 360, (-right * Math.PI) / 360];
        window.__xr.quaternion.set(Math.sin(a) * Math.cos(b), Math.cos(a) * Math.sin(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
      },
    };
    window.__xr.position.set(0, eye, 0);
    window.__xr.controllers.left.position.set(-0.4, 0.6, 0);
    window.__xr.controllers.right.position.set(0.4, 0.6, 0);
    // Down at the panel's middle.
    window.__trial.look((Math.atan2(eye - (sign ? sign.position.y : 0.9), sign ? 1.3 : 0.75) * 180) / Math.PI, 0);
    window.__trial.hang();
  }, [eye, atSign]);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const at = await enter.boundingBox();
  if (at) await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  check(`${name}: a real press starts a session in the made-up headset`, await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting" && (window.__trial.hang(), true)), 30000));
  const started = Date.now();
  // Everything said from now on, with when, and whether the hint was marked as said by then.
  await page.evaluate(([HINT]) => {
    window.__said = [];
    let was = "";
    const from = performance.now();
    const look = () => {
      const now = window.__nswpTest.console.saying;
      if (now !== was) window.__said.push({ at: Math.round(performance.now() - from), words: now === HINT ? "HINT" : now });
      was = now;
    };
    setInterval(look, 50);
  }, [HINT]);
  const seen = () => page.evaluate((k) => ({ saying: window.__nswpTest.console.saying, marked: localStorage.getItem(k), said: window.__said }), FOUND);
  /** Where the line's painted part is in view, against the panel: both in the eyes' own picture, up is +1. */
  const place = () => page.evaluate(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const line = top.getObjectByName("nswp-said");
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    // How much of the plane is painted, from its own picture: the last row with anything on it.
    const from = line.material.map.image;
    const data = from.getContext("2d").getImageData(0, 0, from.width, from.height).data;
    let row = from.height - 1;
    const bare = (y) => {
      for (let x = 0; x < from.width; x += 4) if (data[(y * from.width + x) * 4 + 3] > 8) return false;
      return true;
    };
    while (row > 0 && bare(row)) row--;
    const { min, max } = (line.geometry.computeBoundingBox(), line.geometry.boundingBox);
    const see = (o, x, y, z) => o.localToWorld(line.position.clone().set(x, y, z)).project(cam).y;
    const lower = see(line, 0, max.y - ((row + 1) / from.height) * (max.y - min.y), 0);
    // The panel's highest point in the picture.
    let panel = -Infinity;
    window.__trial.panel.traverseVisible((m) => {
      if (!m.geometry) return;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      for (let i = 0; i < 8; i++) panel = Math.max(panel, see(m, i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
    });
    return { words: window.__nswpTest.console.saying, shown: line.visible, lower: +lower.toFixed(3), panel: +panel.toFixed(3), painted: +((row + 1) / from.height).toFixed(2) };
  });
  const shot = (what) => page.screenshot({ path: join(SHOTS, `arm-hint-${what}.png`) });
  return { ctx, page, errors, until, seen, shot, place, started };
};

try {
  {
    const v = await visit("standing", 1.65);
    const notice = await v.until(async () => { const p = await v.place(); return p.words && p.shown ? p : null; }, 8000);
    check("standing: the room's notice is over the panel, not on it", notice && notice.words !== HINT && notice.lower > notice.panel, notice ?? (await v.seen()));
    await v.shot("0-standing-notice");
    await v.page.waitForTimeout(Math.max(0, 9000 - (Date.now() - v.started)));
    const read = await v.seen();
    check("standing at the panel: nine seconds of reading, and no hint", !read.said.some((s) => s.words === "HINT"), read);
    check("and it isn't marked as said", read.marked === null, read);
    await v.shot("1-standing-reading");
    // The room's own notice is up for about ten seconds, and the hint never takes another line's place: once it has gone.
    check("the room's notice goes by itself, and still no hint", await v.until(async () => (await v.seen()).saying === "", 12000), await v.seen());
    await v.page.waitForTimeout(700);
    check("reading on in silence: no hint", (await v.seen()).saying === "", await v.seen());
    const turned = Date.now();
    await v.page.evaluate(() => window.__trial.look(5, 100));
    const came = await v.until(async () => (await v.seen()).saying === HINT, 5000);
    const after = Date.now() - turned;
    check("looking away: the hint within a second and a half", came && after < 1500, { after, ...(await v.seen()) });
    check("and now it is marked as said", (await v.seen()).marked === "1");
    await v.page.waitForTimeout(300);
    await v.shot("2-standing-looked-away");
    check("standing: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    const v = await visit("seated", 1.2);
    const notice = await v.until(async () => { const p = await v.place(); return p.words && p.shown ? p : null; }, 8000);
    check("seated: the room's notice is over the panel, not on it", notice && notice.words !== HINT && notice.lower > notice.panel, notice ?? (await v.seen()));
    await v.page.waitForTimeout(Math.max(0, 4000 - (Date.now() - v.started)));
    await v.shot("3-seated-reading");
    await v.page.waitForTimeout(Math.max(0, 26000 - (Date.now() - v.started)));
    const read = await v.seen();
    check("seated at the panel: 26 seconds of reading, and no hint", !read.said.some((s) => s.words === "HINT") && read.marked === null, read);
    const came = await v.until(async () => (await v.seen()).saying === HINT, 12000);
    const after = Date.now() - v.started;
    check("still reading after half a minute: the hint", came && after > 28000 && after < 36000, { after, ...(await v.seen()) });
    await v.page.waitForTimeout(400);
    const hung = await v.place();
    check("over the panel's top edge, clear of it", hung.lower > hung.panel, hung);
    await v.shot("4-seated-after-half-a-minute");
    check("seated: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    const v = await visit("sign", 1.65, true);
    const notice = await v.until(async () => { const p = await v.place(); return p.words && p.shown ? p : null; }, 8000);
    check("at the Gallery's own sign: the room's notice is over the sign, not on it", notice && notice.words !== HINT && notice.lower > notice.panel, notice ?? (await v.seen()));
    await v.shot("5-at-a-sign");
    await v.page.waitForTimeout(Math.max(0, 7000 - (Date.now() - v.started)));
    const read = await v.seen();
    check("at the sign: seven seconds of reading, and no hint", !read.said.some((s) => s.words === "HINT") && read.marked === null, read);
    check("at the sign: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `arm-hint: ${fail.length} not as expected` : "arm-hint: as expected");
process.exit(fail.length ? 1 : 0);
