// Sign-in in a headset, in a browser that shows a page's windows in VR (browser/spec.md, `nswp.can("windows")`;
// BitBrowser's headset log, 2026-12-09: the kit ended its own session 2 ms after opening BitLogin's /headset/ page in
// a window, so BitBrowser let the visitor out and its panel with them). In the Grove, signed out, in a made-up Quest 3
// (iwer), in a session started by a real mouse press, with a stand-in browser that says it shows windows
// (docs/backlog/bitlogin-window-in-vr-where-windows-work.md, the owner, 2026-12-10: "Yes, build it now"):
//   - You's row reads "Sign In"; pressed, BitLogin's own sign-in window (/connect/, as a desk gets it) opens, at once,
//     and never the phone's /headset/ page;
//   - the session goes on, looked at every tenth of a second: never ended, the world drawn, nothing said about leaving
//     VR, and no "Back into VR" over the page;
//   - signed in there, the window closes itself, and the visitor is signed in, still in VR, where they were.
// And the same press without the stand-in (the Quest's own browser): "Sign In using Phone", the /headset/ page, and the
// session ended for it, as today.
//
// What is real: this checkout's build of the Grove, its kit, a real Chrome, a real mouse press into VR. Made up: the
// headset (iwer), the browser's `nswp.can` (an init script), and BitLogin (a stand-in signer that says nobody is
// signed in until this script has it say the visitor signed in, in the window; and stand-in /connect/ and /headset/
// pages). The press on the row is a scripted call, which Chrome counts as a press
// for a window: whether BitBrowser shows that window is BitBrowser's, and is what the owner's headset shows.
//
//   npm run build && npm run trial -- trials/vr-sign-in-window.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in: nobody is signed in, and every question it is asked is noted. */
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
// Signed in, in BitLogin's window: this script calls it, as the real window would have the signer say so.
window.__signIn = () => say({ t: "state", unlocked: true, pubkey: "${"a".repeat(64)}", name: "Ada" });
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__asked?.(d.t);
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false });
});
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
const run = async (STAND_IN) => {
  const LABEL = STAND_IN ? "windows" : "Quest browser";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  // The stand-in browser: it says it shows a page's windows where the visitor is, a headset included, as BitBrowser
  // does (browser/spec.md, section 4), and nothing else. A window opened is counted here, as BitBrowser would show it.
  if (STAND_IN) await ctx.addInitScript(() => { window.nswp = { can: (name) => name === "windows" }; });
  const asked = [];
  await ctx.exposeFunction("__asked", (t) => void asked.push(t));
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN) {
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      if (url.pathname === "/headset/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in phone page</title><p>A stand-in for BitLogin's page for signing in from a phone." });
      if (url.pathname === "/connect/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title>" });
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
  const said = [];
  await page.exposeFunction("__said", (t) => void said.push(t));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "locked"), 20000);

  const presenting = () => page.evaluate(() => window.__nswpTest.state.xr === "presenting");
  const enterByPress = async () => {
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return until(presenting, 30000);
  };
  const rigAt = () => page.evaluate(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.parent.position.toArray().map((x) => Math.round(x * 1000) / 1000); });
  /** The offer over the page: its press's words, whether it can be pressed, and what it says under. */
  const offer = () => page.evaluate(() => { const go = document.getElementById("nswp-enter-vr"); return go ? { go: go.textContent, disabled: go.disabled, hint: document.getElementById("nswp-enter-hint")?.textContent ?? "" } : null; });
  const pressOffer = async () => { const box = await page.locator("#nswp-enter-vr").boundingBox(); if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };

  const timer = setTimeout(() => { console.error("vr-sign-in-window: out of time"); process.exit(2); }, 200000);
  timer.unref();
  check(`${LABEL}: a real press starts a session in the made-up headset`, await enterByPress(), await page.evaluate(() => window.__nswpTest.state.xr));
  await page.evaluate(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); cam.parent.position.x += 1.5; cam.parent.position.z -= 2; });
  const before = await rigAt();
  const youLabel = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "signer")?.label ?? null);
  const youRow = await youLabel();
  const wantRow = STAND_IN ? "Sign In" : "Sign In using Phone";
  check(`${LABEL}: in a headset, You's sign-in reads ${wantRow}`, youRow === wantRow, youRow);
  asked.length = 0;
  said.length = 0;
  const pressedAt = Date.now();
  await page.evaluate(() => window.__nswpTest.controls.run("signer"));
  await until(() => popups.length > 0, 8000);
  const openedIn = Date.now() - pressedAt;
  const win = popups.at(-1);
  const wantPage = STAND_IN ? `${SIGN_IN}/connect/` : `${SIGN_IN}/headset/`;
  check(`${LABEL}: the press opens ${STAND_IN ? "BitLogin's own sign-in window (/connect/)" : "BitLogin's /headset/ page"} as a window`, popups.length === 1 && win?.url() === wantPage, popups.map((p) => p.url()));
  if (STAND_IN) {
    check("windows: it opens at the press, with no hold to read a line about leaving VR", openedIn < 1000, openedIn);
    // Looked at every tenth of a second for four seconds: a session the kit ended, even for a moment, is caught.
    const looks = [];
    for (let i = 0; i < 40; i++) {
      looks.push(await presenting());
      await page.waitForTimeout(100);
    }
    check("windows: the session is never ended, looked at every tenth of a second for four seconds", looks.every(Boolean), { ended: looks.filter((x) => !x).length, xr: await page.evaluate(() => window.__nswpTest.state.xr) });
    const drawn = () => page.evaluate(() => window.__nswpTest.framesDrawn?.() ?? -1);
    const was = await drawn();
    await page.waitForTimeout(1500);
    const frames = (await drawn()) - was;
    check("windows: the world is still drawn behind the window (the headset's frames go on)", frames > 0, frames);
    check("windows: nothing is said about leaving VR", !said.some((t) => t.startsWith("Taking you out of VR")), said);
    // The window's own line (ui/vr-aside.ts, VR_WINDOW_SAYS["sign-in"]): open here in VR, and they stay where they are.
    check("windows: the window's own line is said: sign in there, and stay where you are", said.includes("BitLogin's window is open, here in VR. Sign in there, and you stay where you are."), said);
    check("windows: no Back into VR over the page", (await offer()) === null || (await page.locator("#nswp-enter-vr").isVisible().catch(() => false)) === false, await offer());
    // Signed in there: the signer says so, and the window closes itself, as BitLogin's does.
    const signerFrame = page.frames().find((f) => f.url().startsWith(`${SIGN_IN}/signer/`));
    await signerFrame?.evaluate(() => window.__signIn());
    await win.evaluate(() => window.close()).catch(() => {});
    const signedIn = await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked"), 8000);
    check("windows: signed in there, the window gone, the visitor is signed in here", !!signedIn && win.isClosed(), { state: await page.evaluate(() => window.__nswpTest.signer?.()?.state), closed: win.isClosed() });
    const rowAfter = await until(async () => { const l = await youLabel(); return l?.startsWith("Signed in as Ada") ? l : null; }, 8000);
    check("windows: You's row says who they are signed in as", !!rowAfter, await youLabel());
    check("windows: and the visitor is still in VR, where they were", (await presenting()) && JSON.stringify(await rigAt()) === JSON.stringify(before), { xr: await page.evaluate(() => window.__nswpTest.state.xr), before, after: await rigAt() });
  } else {
    await until(async () => !(await presenting()), 8000);
    check("Quest browser: the session is ended for the window, as before", !(await presenting()), await page.evaluate(() => window.__nswpTest.state.xr));
    check("Quest browser: the line why was said first", said.includes("Taking you out of VR to finish on your phone. You'll come back signed in: press Back into VR."), said);
  }
  check(`${LABEL}: nothing went wrong on the page`, errors.length === 0, errors);
  check(`${LABEL}: nothing was asked of anywhere else`, [...elsewhere].every((o) => o === "https://bitblocks-ice.bitunlock.workers.dev"), [...elsewhere]);
  await ctx.close();
};
try {
  await run(true);
  await run(false);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
