// Leaving VR says why first (packages/sdk/src/ui/vr-aside.ts, VR_ASIDE_SAYS and VR_ASIDE_HOLD), in a made-up Quest 3
// (iwer), in the Grove, signed out. The owner pressed "Sign In using Phone", the session ended at once into a flat
// page, and he took it for a crash (2026-12-09). Now:
//   - the press says its reason's own line in VR at once, and the session stays up while it is read: 2.5 s the first
//     time on a device, about 1.5 s after;
//   - then BitLogin's page still opens from that same press, the session ends, and Back into VR is up;
//   - and, for contrast, a page that waits 6 s after a press is refused its window here: so the press in this trial is
//     a real one, with the browser's few seconds, and the hold fits inside them.
//
// Every press here is a raw mouse press on the page, and nothing is asked of the page between a press and what it
// opens (a scripted call would count as a press of its own, and hide the hold). No socket is routed. Sealed: no host
// resolves, every request is answered here.
//
// What it can't say: whether a controller press inside a real headset counts as a press for a window, and how long a
// Quest's browser gives it. That is the owner's Quest check (docs/owner-quest-checks.md).
//
// Real: this checkout's build of the Grove, its kit, a real Chrome. Made up: the headset (iwer), BitLogin (a stand-in
// signer that says nobody is signed in, and stand-in pages), and two buttons on the page that press the menu's row.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/leaving-vr-notes.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("leaving-vr-notes: gave up after 4 minutes");
  process.exit(2);
}, 4 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const SIGN_IN_LINE = "Taking you out of VR to finish on your phone. You'll come back signed in: press Back into VR.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false });
});
say({ t: "ready" });
</script>`;

// The made-up headset; when its session ends; and two buttons, pressed by a raw mouse press: one presses the menu's
// sign-in row, the other opens a window 6 s after its press, for contrast.
const PAGE_SIDE = `${IWER};
window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
window.__xr.installRuntime({ forceInstall: true });
window.__t = { said: [], ended: [], pressed: [], late: null };
{
  const ask = navigator.xr.requestSession.bind(navigator.xr);
  navigator.xr.requestSession = async (...a) => { const s = await ask(...a); s.addEventListener("end", () => window.__t.ended.push(performance.now())); return s; };
}
addEventListener("DOMContentLoaded", () => {
  const button = (id, top, act) => { const b = document.createElement("button"); b.id = id; b.textContent = id; b.style.cssText = "position:fixed;left:8px;top:" + top + "px;z-index:2147483647;width:150px;height:40px"; b.addEventListener("click", act); document.documentElement.append(b); };
  button("trial-sign-in", 8, () => { window.__t.pressed.push(performance.now()); window.__nswpTest.controls.run("signer"); });
  button("trial-late", 56, () => { setTimeout(() => { window.__t.late = !!window.open("${SIGN_IN}/connect/", "trial-late"); }, 6000); });
});`;

// Playwright turns Chrome's pop-up blocking off by default; on here, so a window needs a press, as in a real browser.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, ignoreDefaultArgs: ["--disable-popup-blocking"], args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(PAGE_SIDE);
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN) {
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      if (url.pathname === "/headset/" || url.pathname === "/connect/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in</title><p>A stand-in for BitLogin's page." });
    }
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const popups = [];
  page.on("popup", (p) => popups.push(p));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__t.said.push({ t, at: performance.now() })));
  await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "locked"), 20000);
  const presenting = () => page.evaluate(() => window.__nswpTest.state.xr === "presenting");
  const at = async (sel) => { const b = await page.locator(sel).boundingBox(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
  const signInAt = await at("#trial-sign-in");
  const lateAt = await at("#trial-late");
  const enterByPress = async () => {
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return until(presenting, 30000);
  };
  /** A raw press on the sign-in button once every earlier press's few seconds are long gone; nothing asked meanwhile. */
  const pressSignIn = async () => {
    await page.waitForTimeout(6000);
    const before = popups.length;
    await page.mouse.click(...signInAt);
    await page.waitForTimeout(4500);
    return before;
  };
  const timing = () => page.evaluate(() => { const t = window.__t; const p = t.pressed.at(-1); const line = t.said.filter((s) => s.at >= p).at(-1) ?? null; const end = t.ended.find((e) => e >= p) ?? null; return { line: line?.t ?? null, saidAfter: line ? Math.round(line.at - p) : null, heldFor: line && end ? Math.round(end - line.at) : null }; });

  check("a real press starts a session in the made-up headset", await enterByPress(), await page.evaluate(() => window.__nswpTest.state.xr));
  const row = await page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "signer")?.label ?? null);
  check("You's row reads Sign in with your phone", row === "Sign in with your phone", row);

  // ---- 1. The first time on this device: the line, held 2.5 s, then the page from the same press.
  let before = await pressSignIn();
  let t = await timing();
  check("first time: the sign-in line is said at the press", t.line === SIGN_IN_LINE && t.saidAfter !== null && t.saidAfter < 300, t);
  check("first time: the session stays up about 2.5 s while it is read", t.heldFor !== null && t.heldFor >= 2400 && t.heldFor < 3300, t);
  check("first time: BitLogin's page still opens from that press, after the hold", popups.length === before + 1 && popups.at(-1)?.url() === `${SIGN_IN}/headset/`, popups.map((p) => p.url()));
  check("first time: the session has ended, and Back into VR is up", !(await presenting()) && (await page.evaluate(() => document.getElementById("nswp-enter-vr")?.textContent)) === "Back into VR", await page.evaluate(() => document.getElementById("nswp-enter-vr")?.textContent ?? null));
  await popups.at(-1)?.close();
  await page.bringToFront();
  const ready = await until(() => page.evaluate(() => { const go = document.getElementById("nswp-enter-vr"); return go && !go.disabled ? go.getBoundingClientRect().toJSON() : null; }), 10000);
  if (ready) await page.mouse.click(ready.x + ready.width / 2, ready.y + ready.height / 2);
  check("one press goes back into VR", await until(presenting, 15000), await page.evaluate(() => window.__nswpTest.state.xr));

  // ---- 2. After the first time: said again, held about 1.5 s, and the page still opens.
  before = await pressSignIn();
  t = await timing();
  check("again: the line is said every time", t.line === SIGN_IN_LINE, t);
  check("again: held about 1.5 s", t.heldFor !== null && t.heldFor >= 1400 && t.heldFor < 2300, t);
  check("again: the page still opens from that press", popups.length === before + 1 && popups.at(-1)?.url() === `${SIGN_IN}/headset/`, popups.map((p) => p.url()));
  await popups.at(-1)?.close();
  await page.bringToFront();

  // ---- 3. Contrast: a window asked for 6 s after a raw press is refused here, so these presses are real, and timed.
  await page.waitForTimeout(6000);
  const beforeLate = popups.length;
  await page.mouse.click(...lateAt);
  await page.waitForTimeout(7000);
  const late = await page.evaluate(() => window.__t.late);
  check("contrast: 6 s after a press, the browser refuses a window", late === false && popups.length === beforeLate, { late, popups: popups.length - beforeLate });

  check("nothing went wrong on the page", errors.length === 0, errors);
  // The room asks the kit's TURN address (room.ts, ICE_FROM) as it starts: refused here, as other trials do.
  check("nothing was asked of anywhere else", [...elsewhere].every((o) => o === "https://bitblocks-ice.bitunlock.workers.dev"), [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
