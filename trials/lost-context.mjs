// The world's picture lost, and back (docs/backlog/headset-lost-context.md; ui/lost-context.ts). A phone or a headset
// can take a page's WebGL context away; the browser may give it back. Lost here with WEBGL_lose_context, in the
// Gallery, as a visitor would meet it:
//   A. At a desk: while lost, the page says so over the world's own colour (not the white page behind the canvas);
//      given back, the words go and the world draws again by itself. Lost for longer than LOST_STUCK_MS, it says it
//      couldn't come back by itself and offers a reload.
//   B. In a made-up Quest 3 (iwer), in VR: lost, the session is ended (nothing can be drawn), and the page offers the
//      way back in, waiting on the picture: a press then does nothing. Given back, one real press goes back into VR,
//      with the context made XR-compatible again first.
//   C. Enter VR pressed while lost: no session is started; the offer waits on the picture, and one press once it is
//      back starts VR.
// What iwer can't show: on a real Quest the session's layer dies with the context. That path is the owner's Quest check.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset (iwer). Sealed: nothing but this machine's own address resolves. Pictures go to SHOTS (lost-context-*.png).
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/lost-context.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { LOST_SAYS, LOST_STUCK_MS } = await import(`${NSWP}/packages/sdk/src/ui/lost-context.ts`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".webp": "image/webp", ".wasm": "application/wasm", ".ogg": "audio/ogg", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("lost-context: out of time");
  process.exit(2);
}, 280000);
timer.unref();
const errors = [];
const elsewhere = new Set();

/** A page of the Gallery, its canvas's context in reach as `window.__lose` (WEBGL_lose_context). */
const open = async (headset) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  // How many times the world's context is made XR-compatible: counted, after iwer is in.
  const count = `window.__compatible = 0; for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) { const was = P.makeXRCompatible; if (was) P.makeXRCompatible = function (...a) { window.__compatible++; return was.apply(this, a); }; }`;
  // The session kept within reach, to end it as the headset's own button would (the flat menu is hidden in VR).
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a)); ${count}`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // The world's own canvas (the largest in the page), and its context's switch.
  await page.evaluate(() => {
    const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    window.__lose = gl.getExtension("WEBGL_lose_context");
  });
  return { ctx, page };
};
const until = async (page, ask, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await page.waitForTimeout(100);
  }
};
/** The screen's mean brightness (0 to 255), and the share of it lit, read from a picture. */
const brightness = async (page, name) => {
  const png = await page.screenshot({ path: join(SHOTS, `lost-context-${name}.png`) });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height);
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let sum = 0;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] + d[i + 1] + d[i + 2]) / 3;
      sum += v;
      if (v > 20) lit++;
    }
    return { mean: Math.round(sum / (d.length / 4)), lit: Math.round((lit / (d.length / 4)) * 100) / 100 };
  }, png.toString("base64"));
};
const veil = (page) => page.evaluate(() => { const v = document.getElementById("nswp-lost"); return v ? { words: v.querySelector("p")?.textContent ?? "", shown: getComputedStyle(v.querySelector("p")).visibility === "visible", veiled: getComputedStyle(v).visibility === "visible", background: getComputedStyle(v).backgroundColor, reload: !!document.getElementById("nswp-lost-reload") } : null; });
const offer = (page) => page.evaluate(() => { const s = document.getElementById("nswp-enter"); return s ? { go: document.getElementById("nswp-enter-vr")?.textContent ?? "", hint: document.getElementById("nswp-enter-hint")?.textContent ?? "", disabled: !!document.getElementById("nswp-enter-vr")?.disabled, wordsFirst: (() => { const h = document.getElementById("nswp-enter-hint"), g = document.getElementById("nswp-enter-vr"); return !!h && !!g && h.getBoundingClientRect().bottom <= g.getBoundingClientRect().top; })() } : null; });
const xr = (page) => page.evaluate(() => window.__nswpTest.state.xr);
/** A real press in the middle of the screen: the offer takes a press anywhere. */
const pressMiddle = (page) => page.mouse.click(550, 300);

try {
  // A. At a desk.
  {
    const { ctx, page } = await open(false);
    const before = await brightness(page, "desk-before");
    await page.evaluate(() => window.__lose.loseContext());
    const lost = await until(page, () => veil(page), 5000);
    const during = await brightness(page, "desk-lost");
    check("A. lost at a desk: the page says so", lost?.words === LOST_SAYS.lost && lost.shown, lost);
    check("A. and over a colour, not the white page behind the canvas (mean brightness under 120)", during.mean < 120, { before, during, background: lost?.background });
    await page.evaluate(() => window.__lose.restoreContext());
    const gone = await until(page, async () => (await veil(page)) === null, 8000);
    await page.waitForTimeout(2500);
    const after = await brightness(page, "desk-back");
    check("A. given back: the words go", !!gone, await veil(page));
    check("A. and the world draws again by itself, as before (mean within 8, lit share within 0.08)", Math.abs(after.mean - before.mean) <= 8 && Math.abs(after.lit - before.lit) <= 0.08, { before, after });
    await page.evaluate(() => window.__lose.loseContext());
    await page.waitForTimeout(LOST_STUCK_MS + 800);
    const stuck = await veil(page);
    await brightness(page, "desk-stuck");
    check("A. lost longer than the picture is waited for: it says it couldn't come back by itself, and offers a reload", stuck?.words === LOST_SAYS.stuck && stuck.reload, stuck);
    await page.evaluate(() => window.__lose.restoreContext());
    check("A. given back then, the reload goes too", !!(await until(page, async () => (await veil(page)) === null, 8000)), await veil(page));
    await ctx.close();
  }

  // B and C. In a made-up Quest 3.
  {
    const { ctx, page } = await open(true);
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enterKey = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    const pressEnter = async () => {
      await until(page, () => enterKey.isVisible(), 10000);
      const box = await enterKey.boundingBox({ timeout: 5000 }).catch(() => null);
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    await pressEnter();
    check("B. a real press starts a session in the made-up headset", !!(await until(page, async () => (await xr(page)) === "presenting", 30000)), await xr(page));
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__lose.loseContext());
    const ended = await until(page, async () => (await xr(page)) === "ended", 5000);
    check("B. lost in VR: the session is ended, not left drawing nothing", !!ended, await xr(page));
    const waiting = await until(page, () => offer(page), 5000);
    await brightness(page, "vr-lost");
    check("B. and the page offers the way back in, waiting on the picture, in words", waiting?.go === "Back into VR" && waiting.hint === LOST_SAYS.vr, waiting);
    check("B. the words first, then the button", !!waiting?.wordsFirst, waiting);
    const under = await veil(page);
    check("B. the lost picture's own words kept quiet under it, so the two never cross, and the world's colour kept", !!under && !under.shown && under.veiled, under);
    await pressMiddle(page);
    await page.waitForTimeout(1500);
    check("B. a press while it is lost starts nothing", (await xr(page)) !== "presenting", await xr(page));
    const compatibleBefore = await page.evaluate(() => window.__compatible);
    await page.evaluate(() => window.__lose.restoreContext());
    const ready = await until(page, async () => { const o = await offer(page); return o && o.hint !== LOST_SAYS.vr ? o : null; }, 8000);
    check("B. given back: the offer is ready to press", !!ready, await offer(page));
    await pressMiddle(page);
    check("B. one real press goes back into VR", !!(await until(page, async () => (await xr(page)) === "presenting", 20000)), await xr(page));
    const compatible = await page.evaluate(() => window.__compatible);
    check("B. with the context made XR-compatible again first", compatible > compatibleBefore, { compatibleBefore, compatible });
    await brightness(page, "vr-back");

    // C. Out of VR, the picture lost, and Enter VR pressed.
    // Ended as the headset's own button ends it (the flat menu is hidden in VR).
    await page.evaluate(() => window.__session?.end());
    await until(page, async () => (await xr(page)) !== "presenting", 5000);
    check("C. out of VR", (await xr(page)) !== "presenting", await xr(page));
    // Whatever offer is up from before is put away first: Look around on this screen.
    await page.evaluate(() => document.getElementById("nswp-enter-flat")?.click());
    await page.evaluate(() => window.__lose.loseContext());
    await until(page, () => veil(page), 5000);
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    await pressEnter();
    await page.waitForTimeout(1500);
    const held = await offer(page);
    check("C. Enter VR pressed while lost: no session is started", (await xr(page)) !== "presenting", await xr(page));
    check("C. the offer waits on the picture, in words", held?.go === "Launch" && held.hint === LOST_SAYS.vrHeld, held);
    await page.evaluate(() => window.__lose.restoreContext());
    await until(page, async () => { const o = await offer(page); return o && o.hint !== LOST_SAYS.vrHeld ? o : null; }, 8000);
    await pressMiddle(page);
    check("C. given back, one press starts VR", !!(await until(page, async () => (await xr(page)) === "presenting", 20000)), await xr(page));
    await ctx.close();
  }
  // iwer's own frame throws while the context is lost in a session (it reads the lost layer); that is iwer's, and said.
  const iwer = errors.filter((e) => e.includes("Cannot read properties of null"));
  check("no page errors (iwer's own frame errors while lost aside)", errors.length === iwer.length, errors.filter((e) => !iwer.includes(e)).slice(0, 5));
  if (iwer.length) console.log(`iwer's frame errors while the context was lost: ${iwer.length}`);
  check("nothing was asked of anywhere else (but the room's ICE servers, refused)", [...elsewhere].every((o) => o === "https://bitblocks-ice.bitunlock.workers.dev"), [...elsewhere]);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `${fail.length} of ${Object.keys(results).length} checks failed: ${fail.join("; ")}` : `all ${Object.keys(results).length} checks passed`);
process.exit(fail.length ? 1 : 0);
