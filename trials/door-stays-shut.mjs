// A door that stays shut, walked into for real (docs/backlog/a-failed-door-says-what-to-do.md): the visitor is put a
// step back out of it, told what to do in the words for that reason, and the door works again. At a desk, with W, and
// on a phone, with a finger on the door. The world is this checkout's Grove, or a template world's build (TPL_DIST).
//
//   - the browser says the world couldn't be reached (it rejects, named NetworkError);
//   - the browser fails some other way (it rejects);
//   - an older browser's plain no (it settles false, and can't say why);
//   - a browser that has said it all on its own screen (it settles false, and can say why): nothing is said here;
//   - an ordinary browser, where the page asks for the visitor's Airlock and the answer is no page at all (a 204, as a
//     press on Stop leaves it): whether they are let go of, and how. This one is said, not judged: see `ordinary`.
//
// What is real: the world as built, its own content rules, the kit in it, the keys and the finger. Stand-ins: the
// browser that takes doors itself (`window.nswp`), and the Airlock's answer. Nothing leaves this machine.
//
//   npm run build && npm run trial -- trials/door-stays-shut.mjs
//   TPL_DIST=/path/to/nswp-world-template/dist npm run trial -- trials/door-stays-shut.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, SHOTS, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

setTimeout(() => (console.error("door-stays-shut: gave up after 8 minutes"), process.exit(2)), 8 * 60_000).unref();
const WORLD = "https://grove.test";
const DIST = process.env.TPL_DIST || join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "door-stays-shut");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`door-stays-shut: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const REACHED = "That world couldn't be reached. Try again in a moment.";
const DOOR = "That door didn't open. Walk in or press it to try again.";

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** A fresh page, a step and a half in front of the world's first door, facing it; `answer`: what the browser says. */
const visit = async (answer, { phone = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript(
    ({ answer, phone }) => {
      window.__nswpTrial = { gate: true };
      if (!phone) {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
      }
      try {
        localStorage.setItem("nswp:fps", "0");
      } catch {
        /* a frame with no storage */
      }
      if (answer === "ordinary") return;
      window.__asked = 0;
      window.nswp = {
        can: (what) => answer === "dealt" && what === "navigateReason",
        navigate: () => {
          window.__asked++;
          return new Promise((done, failed) =>
            setTimeout(() => {
              if (answer === "unreachable") failed(Object.assign(new Error("no answer"), { name: "NetworkError" }));
              else if (answer === "failed") failed(new Error("went wrong"));
              else done(false);
            }, 400),
          );
        },
      };
    },
    { answer, phone },
  );
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const went = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      if (!route.request().isNavigationRequest() || route.request().frame().parentFrame()) return route.abort();
      went.push(url.origin);
      return fulfill(route, { status: 204, body: "" });
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none" && window.__nswpTest.framesDrawn() > 5), 120000);
  // The first door: which way it faces is read from the thing itself, under the scene.
  await ev(() => {
    const t = window.__nswpTest;
    window.__said = [];
    t.controls.onSay((w) => window.__said.push(w));
    const d = t.doors?.()[0] ?? t.portals()[0];
    const at = d.at ?? d.position;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let near = null;
    top.updateMatrixWorld(true);
    top.traverse((o) => {
      // The outermost thing standing where the door is said to be: its group.
      if (near || !o.isGroup) return;
      const e = o.matrixWorld.elements;
      if (Math.hypot(e[12] - at[0], e[14] - at[2]) < 0.01) near = { n: [e[8], e[10]] };
    });
    const n = near.n;
    window.__door = { label: d.label, x: at[0], z: at[2], n };
    t.face((Math.atan2(n[0], n[1]) * 180) / Math.PI);
    t.teleport(at[0] + n[0] * 1.9, at[2] + n[1] * 1.9);
  });
  await page.waitForTimeout(600);
  /** How far in front of the doorway they stand, in metres. */
  const ahead = () => ev(() => { const d = window.__door; const [x, z] = window.__nswpTest.where(); return Math.round(((x - d.x) * d.n[0] + (z - d.z) * d.n[1]) * 100) / 100; });
  const leaving = () => ev(() => !!window.__nswpTest.state.leaving);
  /** Into the door: W held until the page is on its way, or a finger on the doorway. */
  const into = async () => {
    if (!phone) {
      await page.keyboard.down("w");
      const on = await until(leaving, 8000);
      await page.keyboard.up("w");
      return !!on;
    }
    const at = await ev(() => {
      const d = window.__door;
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      const p = cam.position.clone().set(d.x, 1.2, d.z).project(cam);
      return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
    });
    await page.touchscreen.tap(...at);
    return !!(await until(leaving, 12000));
  };
  return { ctx, page, ev, until, errors, ahead, leaving, into, went };
};

const seen = {};
try {
  for (const phone of [false, true]) {
    const on = phone ? "phone" : "desk";
    for (const [answer, words] of [["unreachable", REACHED], ["failed", DOOR], ["refused", DOOR], ["dealt", null]]) {
      if (phone && (answer === "refused" || answer === "failed")) continue; // the same words, told at the desk
      const v = await visit(answer, { phone });
      const n = (s) => `${on}, ${answer}: ${s}`;
      const first = await v.into();
      check(n("they go into the door and the browser is asked"), first && (await v.until(() => v.ev(() => window.__asked === 1), 8000)), { first, asked: await v.ev(() => window.__asked), ahead: await v.ahead() });
      const free = await v.until(async () => !(await v.leaving()), 8000);
      await v.page.waitForTimeout(500);
      const said = await v.ev(() => window.__said);
      check(n("let go of, the page no longer dimmed, nothing covering it"), !!free && !!(await v.until(() => v.ev(() => !document.body.classList.contains("leaving") && window.__nswpTest.crossing() === "none"), 6000)), { free, crossing: await v.ev(() => window.__nswpTest.crossing()) });
      const out = await v.ahead();
      check(n("standing a step in front of it"), out >= 0.95, out);
      if (words) check(n(`told "${words}"`), said.filter((w) => w === words).length === 1 && !said.some((w) => w !== words && /didn't open|couldn't be reached/.test(w)), said);
      else check(n("told nothing more: the browser has said it"), !said.some((w) => /didn't open|couldn't be reached/.test(w)), said);
      await v.page.screenshot({ path: join(shots, `${on}-${answer}.png`) });
      const again = await v.into();
      check(n("the door works again"), again && !!(await v.until(() => v.ev(() => window.__asked === 2), 8000)), { again, asked: await v.ev(() => window.__asked) });
      check(n("no page errors"), v.errors.length === 0, v.errors);
      await v.ctx.close();
    }
  }
  {
    // An ordinary browser, its Airlock's answer no page at all. Said, not judged.
    const v = await visit("ordinary");
    const first = await v.into();
    const asked = await v.until(() => v.went.length > 0, 15000);
    const free = await v.until(async () => !(await v.leaving()), 13000);
    const before = await v.ahead();
    await v.page.keyboard.down("s");
    await v.page.waitForTimeout(2500);
    await v.page.keyboard.up("s");
    seen.ordinary = { first, asked: !!asked, freeIn13s: !!free, ahead: [before, await v.ahead()], leavingAfterWalkingOff: await v.leaving(), crossing: await v.ev(() => window.__nswpTest.crossing()), dimmed: await v.ev(() => document.body.classList.contains("leaving")), said: await v.ev(() => window.__said) };
    await v.page.screenshot({ path: join(shots, "desk-ordinary.png") });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ ...results, seen }, null, 2));
if (fail.length) {
  console.error(`door-stays-shut: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`door-stays-shut: all ${Object.keys(results).length} passed`);
