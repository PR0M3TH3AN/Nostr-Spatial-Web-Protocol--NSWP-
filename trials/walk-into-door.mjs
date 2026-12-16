// Walking into a door in a headset (the owner's Quest in the Starter Home, 2026-12-09: he walked into the Grove's door
// in BitBrowser, nothing happened, and he stood past the doorway inside the arch; docs/backlog/door-didnt-open.md).
// In a made-up Quest 3, walking smoothly with the stick, with a stand-in for a browser that takes doors itself
// (`window.nswp.navigate`, recording what it is asked):
//   A. a plain walk into a door: it goes through (navigate is called once, after the frame, with the door);
//   B. the same with the page stalled 400 ms just before the doorway, as a dropped frame: it still goes;
//   C. from 6 m off: the frames on the way, and how far from the door each fell.
// And the door that didn't open:
//   D. the browser answers no (its Promise settles false): they are put a metre out of the arch, told so, the page
//      stops waiting, and walking in again asks again;
//   E. the browser gives no answer (today's builds): walking on a metre out of the doorway lets the door go, with
//      nothing said, and walking back in asks again.
//
// The world is one of ours (SITE, the Grove by default), or a template world's build (TPL_DIST, its dist). Sealed: no
// host resolves, every request answered here.
//
//   npm run trial -- trials/walk-into-door.mjs
//   TPL_DIST=/path/to/nswp-world-template/dist npm run trial -- trials/walk-into-door.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill, siteRules } from "./lib.mjs";

setTimeout(() => {
  console.error("walk-into-door: gave up after 8 minutes");
  process.exit(2);
}, 8 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const TEMPLATE = process.env.TPL_DIST ?? "";
const SITE = process.env.SITE ?? "grove";
const DIST = TEMPLATE || join(NSWP, "sites", SITE, "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error(TEMPLATE ? "TPL_DIST names no build" : "Build the sites first: npm run build");
const WORLD = TEMPLATE ? "https://starter.localhost" : `https://${SITE}.localhost`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".jpg": "image/jpeg" };
// The build's own content rules, as its host serves them: a template's `_headers`, ours from their vercel.json.
const templateHeaders = (() => {
  const out = {};
  const file = join(DIST, "_headers");
  if (!TEMPLATE || !existsSync(file)) return out;
  let on = false;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (/^\S/.test(line)) on = line.trim() === "/*";
    else if (on && line.includes(":")) {
      const [k, ...v] = line.trim().split(":");
      out[k.trim()] = v.join(":").trim();
    }
  }
  return out;
})();
const rulesFor = TEMPLATE ? () => templateHeaders : siteRules(DIST);
const HOME = TEMPLATE ? JSON.parse(readFileSync(join(DIST, "..", "home.json"), "utf8")) : null;
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const shots = join(SHOTS, "walk-into-door");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/**
 * One visit: a fresh page in the made-up headset, standing `back` metres in front of the door, facing it. `answer` is
 * what the stand-in browser says: "nothing" (no Promise, as today's builds), "no" (a Promise settling false soon), or
 * "never" (a Promise that never settles: the visitor is going).
 */
const visit = async (name, { back, stallAt = null, answer = "nothing" }, then = null) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };
    // A mark while the headset session's frame callback runs (the kit's whole frame), so a browser asked in it knows.
    { const raf = XRSession.prototype.requestAnimationFrame; XRSession.prototype.requestAnimationFrame = function (cb) { return raf.call(this, (t, f) => { window.__inFrame = true; try { return cb(t, f); } finally { window.__inFrame = false; } }); }; }
    try { if (location.origin === "${WORLD}") localStorage.setItem("nswp:comfort", JSON.stringify({ move: "smooth", turn: "steps", turnStep: 45, narrow: false, fade: false, moveHand: "left" })); } catch {}
    // A browser that takes doors itself, stood in for: it says it was asked, and when, and answers as told.
    window.nswp = { navigate(dest, carried, card) {
      (window.__navigated ??= []).push({ dest: JSON.parse(JSON.stringify(dest)), immersive: !!carried?.immersive, at: performance.now(), inFrame: !!window.__inFrame, card: card === undefined ? "none" : JSON.parse(JSON.stringify(card)) });
      if ("${answer}" === "no") return new Promise((done) => setTimeout(() => done(false), 300));
      if ("${answer}" === "never") return new Promise(() => {});
    } };`);
  const asked = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      asked.push(url.origin + url.pathname);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rulesFor(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):|Shader Error/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 90000 });
  await until(() => ev(() => window.__nswpTest?.crossing?.() === "none" && (window.__nswpTest?.framesDrawn?.() ?? 0) > 5), 90000);
  // The door: the Grove's in a template's home (its second), else this world's first.
  const door = await ev((template) => {
    const t = window.__nswpTest;
    if (template) {
      const all = t.portals();
      const d = all.find((p) => `${p.label} ${p.destination?.naddr ?? ""}`.toLowerCase().includes("grove")) ?? all[1];
      return { label: d.label, at: d.position, turn: null };
    }
    const d = t.doors()[0];
    return { label: d.label, at: d.at, turn: d.turn };
  }, !!TEMPLATE);
  if (TEMPLATE) {
    // Its turn, as home.json stood it (the template's list gives only where they are).
    const item = HOME.items.find((i) => i.type === "portal" && Math.hypot(i.position[0] - door.at[0], i.position[2] - door.at[2]) < 1e-3);
    door.turn = ((item?.rotation ?? 0) * Math.PI) / 180;
  }
  // Entered by a real click on the bar's VR key.
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  for (let tries = 0; tries < 3; tries++) {
    if (await ev(() => !!window.__xr?.activeSession)) break;
    await until(() => enter.isVisible(), 30000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(() => ev(() => !!window.__xr?.activeSession), 20000);
  }
  const inVr = await ev(() => !!window.__xr?.activeSession);
  await page.waitForTimeout(1500);
  /** How far the head is in front of the doorway's plane (behind it, less than nothing). */
  const ahead = () =>
    ev(() => {
      const d = window.__door;
      const [x, z] = window.__nswpTest.where();
      return Math.round(((x - d.x) * d.nx + (z - d.z) * d.nz) * 100) / 100;
    });
  await ev(
    ([back, door]) => {
      const n = [Math.sin(door.turn), Math.cos(door.turn)];
      window.__door = { x: door.at[0], z: door.at[2], nx: n[0], nz: n[1] };
      window.__nswpTest.face((door.turn * 180) / Math.PI);
      window.__nswpTest.teleport(door.at[0] + n[0] * back, door.at[2] + n[1] * back);
      // What the kit says, as it says it (in a headset, the said line).
      window.__said = [];
      window.__nswpTest.controls?.onSay?.((w) => window.__said.push(w));
    },
    [back, door],
  );
  // The hands low, at their sides: no ray on anything, so nothing is pressed.
  await ev(() => {
    const down = [Math.sin((-70 * Math.PI) / 360), 0, 0, Math.cos((-70 * Math.PI) / 360)];
    for (const s of ["left", "right"]) window.__xr.controllers[s].quaternion.set(...down);
  });
  await page.waitForTimeout(800);
  // Each frame on the way: how long it took and how far the head was in front of the door.
  await ev((stall) => {
    const d = window.__door;
    window.__frames = [];
    window.__stalled = null;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const [x, z] = window.__nswpTest.where();
      const ahead = (x - d.x) * d.nx + (z - d.z) * d.nz;
      window.__frames.push({ dt: Math.round(now - last), ahead: Math.round(ahead * 100) / 100 });
      last = now;
      if (stall !== null && window.__stalled === null && ahead < stall) {
        const end = performance.now() + 400;
        while (performance.now() < end) {
          /* a dropped frame: the page does nothing for 400 ms */
        }
        window.__stalled = Math.round(ahead * 100) / 100;
      }
      if (window.__frames.length < 3000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, stallAt);
  const stick = (y) => ev((y) => window.__xr.controllers.left.updateAxes("thumbstick", 0, y), y);
  await stick(-0.95);
  const went = await until(() => ev(() => (window.__navigated?.length ? window.__navigated[0] : null)), back * 2500 + 4000);
  if (!then) await stick(0);
  const out = { name, inVr, door: { label: door.label, at: [door.at[0], door.at[2]], turn: Math.round((door.turn * 180) / Math.PI) }, went: !!went, first: went };
  if (then) Object.assign(out, await then({ page, ev, until, stick, ahead }));
  await stick(0);
  await page.waitForTimeout(300);
  Object.assign(
    out,
    await ev(() => ({ crossing: window.__nswpTest.crossing(), stalled: window.__stalled, asked: window.__navigated?.length ?? 0, long: window.__frames.filter((f) => f.dt > 50) })),
    { ahead: await ahead() },
  );
  await ctx.close();
  return { ...out, errors, reached: [...new Set(asked)].slice(0, 6) };
};

try {
  const a = await visit("A: a plain walk", { back: 2 });
  results.A = a;
  check("A: walking into the door in the headset goes through it: the browser is asked once, with the door", a.inVr && a.went && a.asked === 1 && a.first.immersive, a);
  check("A: the browser is asked just after the frame, never inside it", a.went && a.first.inFrame === false, a.first);
  // The door's card (docs/backlog/the-door-card.md): our worlds hand the door's sign as its title, and a picture only
  // https with its hash. A template world's build hands none until its catch-up.
  const card = a.first?.card;
  if (!TEMPLATE)
    check(
      "A: the browser is handed the door's card: its sign as the title, a picture only https with its hash",
      !!card && card !== "none" && card.title === a.door.label && (!card.image || (card.image.url.startsWith("https://") && /^[0-9a-f]{64}$/.test(card.image.sha256))),
      card,
    );
  const b = await visit("B: a 400 ms stall just before the doorway", { back: 2, stallAt: 0.45 });
  results.B = b;
  check("B: a dropped frame just before the doorway: it still goes through", b.inVr && b.went, b);
  const c = await visit("C: from 6 m off, frames on the way", { back: 6 });
  results.C = c;
  const errors = [...a.errors, ...b.errors, ...c.errors];
  {
    // D. The browser says no: let go of at once, a metre out of the arch, told so, and the door works again.
    const d = await visit("D: the browser answers no", { back: 2, answer: "no" }, async ({ page, ev, until, stick, ahead }) => {
      await stick(0);
      const free = await until(() => ev(() => (!window.__nswpTest.state.leaving ? { said: [...window.__said], dimmed: document.body.classList.contains("leaving") } : null)), 4000);
      const out = await ahead();
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(shots, "D-that-door-didnt-open.png") });
      await stick(-0.95);
      const again = await until(() => ev(() => ((window.__navigated?.length ?? 0) >= 2 ? window.__navigated.length : null)), 5000);
      return { free, out, again };
    });
    results.D = d;
    check("D: the browser's no lets them go on: the page stops waiting and its stage isn't dimmed", !!d.free && !d.free.dimmed, d);
    check("D: put a metre out of the arch, in front of it", Math.abs(d.out - 1) < 0.08, d.out);
    check("D: told so, in the headset", !!d.free?.said?.some((w) => /That door didn't open/.test(w)), d.free?.said);
    check("D: walking in again asks again: the door works", d.again >= 2, d.again);
    // E. No answer: walking on a metre out of the doorway lets it go, nothing said; walking back in asks again.
    const e = await visit("E: the browser gives no answer", { back: 2, answer: "nothing" }, async ({ ev, until, stick, ahead }) => {
      // The stick still held: on through and out the far side.
      const free = await until(() => ev(() => (!window.__nswpTest.state.leaving ? { said: [...window.__said] } : null)), 6000);
      await stick(0);
      const past = await ahead();
      await stick(0.95);
      const again = await until(() => ev(() => ((window.__navigated?.length ?? 0) >= 2 ? window.__navigated.length : null)), 6000);
      return { free, past, again };
    });
    results.E = e;
    check("E: with no answer, walking a metre on from the doorway lets it go, with nothing said", !!e.free && e.past <= -1 + 0.02 && !e.free.said.some((w) => /didn't open/.test(w)), e);
    check("E: walking back in asks again", e.again >= 2, e.again);
    errors.push(...d.errors, ...e.errors);
  }
  check("nothing went wrong on the pages", errors.length === 0, errors);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`walk-into-door: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("walk-into-door: all passed");
