// Arriving in a headset at once (docs/backlog/arrive-immersive-at-once.md). A browser that carries a headset session
// from the site before (BitBrowser) says so with `sessiongranted` and holds the visitor only a moment for the new page
// to ask. This measures, in a made-up Quest 3, how long after the page's start the world asks (`requestSession`), with
// the grant dispatched as soon as the page's scripts have run (DOMContentLoaded): a world that calls `arriveImmersive()`
// first thing asks at once; one that leaves it to `addViewControls` asks only once its scene is built. Then: the
// session asked for once only, held in the kit's quiet room, and the same session taken over by the world's view.
//
// Sealed: no host resolves, every request answered here from the world's build, no relay answered. Real: the world as
// built, the kit. Made up: the headset (iwer), the browser's grant, and a slower machine (CPU throttled, THROTTLE,
// 4 times by default) to stand nearer a headset's.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/arrive-immersive.mjs
//   WORLD_DIST=<a world's dist> WORLD_ORIGIN=https://<its address> [EXPECT=slow] npm run trial -- trials/arrive-immersive.mjs
//
// The longest the held room stands still while the world is built behind it (docs/backlog/hyperspace-never-stops.md) is
// measured too, frame to frame, with what the browser says kept the page busy. It is reported, not judged, and so is when
// the world stands (`stands`, from the session's beginning). For figures: AS_HEADSET=1 makes the page's programs as a
// headset's browser does, not in the background, and gives the flat page no frames during the session; GPU=1 draws with the machine's own
// graphics; WATCH=<ms> looks on for longer; HAMMER=1 sends keys, presses, resizes and a client's messages into the page
// every few ms until the world stands: the start pauses for the stars' frames, and nothing half built may answer. Compare two builds in turn (old, new, old, new), alone on the machine.
//
// EXPECT=fast (the default) fails an ask at or past 1 s; EXPECT=slow only measures (a world from before the kit had it).
// Then the kit's quiet room alone, as a visitor sees it while a world is still being built: a page with nothing but
// `arriveImmersive` (bundled here from this checkout's kit), granted, and never taken over. A world being built keeps
// its page too busy for a picture to be taken in that moment.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { GRAPHICS, ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";

setTimeout(() => {
  console.error("arrive-immersive: gave up after 4 minutes");
  process.exit(2);
}, 4 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = process.env.WORLD_ORIGIN ?? "https://grove.test";
const DIST = process.env.WORLD_DIST ?? join(NSWP, "sites", "grove", "dist");
const EXPECT = process.env.EXPECT ?? "fast";
const THROTTLE = Number(process.env.THROTTLE ?? 4);

/** Under a second from the page's start to the ask (the orchestrator's mark, 2026-12-15). */
const AT_ONCE_MS = 1000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error(`no build at ${DIST}`);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const shots = join(SHOTS, "arrive-immersive");
mkdirSync(shots, { recursive: true });
const label = (process.env.LABEL ?? new URL(WORLD).hostname.split(".")[0]).replace(/[^\w-]/g, "");

// The headset, each ask timed and kept, and the browser's grant as soon as the page's scripts have run.
const INIT = `${IWER};
window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
window.__xr.installRuntime({ forceInstall: true });
window.__asks = [];
window.__flat = () => {};
if (${!!process.env.AS_HEADSET}) {
  // In a headset's session the flat page gets no animation frames: only the made-up headset's own go on, and this trial's.
  const native = window.requestAnimationFrame.bind(window), kept = [];
  let inXR = false;
  window.requestAnimationFrame = (fn) => (!inXR || /^(onDeviceFrame|beat|see)$/.test(fn.name) ? native(fn) : 1e9 + kept.push(fn));
  window.__flat = (on) => { inXR = on; if (!on) for (const fn of kept.splice(0)) native(fn); };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    const { getExtension, getSupportedExtensions } = C.prototype, gone = "KHR_parallel_shader_compile";
    C.prototype.getExtension = function (n) { return n === gone ? null : getExtension.call(this, n); };
    C.prototype.getSupportedExtensions = function () { return getSupportedExtensions.call(this)?.filter((n) => n !== gone) ?? null; };
  }
}
if (${!!process.env.HAMMER}) {
  window.__hits = 0;
  const hit = () => {
    if (window.__nswpTest?.state?.ready) return;
    window.__hits++;
    for (const [key, code] of [["w", "KeyW"], ["f", "KeyF"], ["m", "KeyM"], ["b", "KeyB"], ["Enter", "Enter"], ["Tab", "Tab"], [" ", "Space"], ["1", "Digit1"]])
      for (const type of ["keydown", "keyup"]) document.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true }));
    for (const on of [document.querySelector("canvas"), document.body])
      for (const type of on ? ["pointermove", "pointerdown", "pointerup", "click"] : []) on.dispatchEvent(new PointerEvent(type, { clientX: 400, clientY: 300, bubbles: true, pointerId: 1 }));
    for (const type of ["resize", "focus", "blur", "online", "offline"]) window.dispatchEvent(new Event(type));
    document.dispatchEvent(new Event("visibilitychange"));
    window.postMessage({ nswp: "home" }, "*");
    setTimeout(hit, 5);
  };
  setTimeout(hit, 0);
}
// When the world stands, seen from the page itself.
window.__stands = null;
const see = () => { if (window.__nswpTest?.state?.ready) window.__stands ??= performance.now(); else requestAnimationFrame(see); };
requestAnimationFrame(see);
// Every frame the page is given, and what held it up between two of them.
window.__framesAt = [];
const beat = (t) => { window.__framesAt.push(performance.now()); requestAnimationFrame(beat); };
requestAnimationFrame(beat);
window.__busy = [];
try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__busy.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), scripts: e.scripts.map((s) => ({ ms: Math.round(s.duration), by: s.invokerType + " " + s.invoker, fn: s.sourceFunctionName, char: s.sourceCharPosition, file: s.sourceURL.split("/").pop() })) });
  }).observe({ type: "long-animation-frame", buffered: true });
} catch {}
window.__violations = [];
// three's controller spaces (the world's \`xrSpaces\` hook), heard from the moment the world sets the hook, before its view
// takes the session over: each "connected". Set, not looked for: the world's start runs on without a pause for a timer.
window.__connected = [];
let testHooks;
Object.defineProperty(window, "__nswpTest", {
  configurable: true,
  get: () => testHooks,
  set(hooks) {
    testHooks = hooks;
    if (!hooks || typeof hooks !== "object") return;
    let spaces;
    Object.defineProperty(hooks, "xrSpaces", {
      configurable: true,
      enumerable: true,
      get: () => spaces,
      set(fn) {
        spaces = fn;
        window.__spacesHeardAt = Math.round(performance.now());
        if (typeof fn === "function") for (const o of fn()) o.addEventListener("connected", (e) => window.__connected.push(e.data?.handedness ?? ""));
      },
    });
  },
});
// Each inputsourceschange the session is told of, the headset's own and the kit's: when, and the hands it adds.
window.__sourcesSaid = [];
const dispatch = EventTarget.prototype.dispatchEvent;
EventTarget.prototype.dispatchEvent = function (e) {
  if (e?.type === "inputsourceschange") window.__sourcesSaid.push([Math.round(performance.now()), [...(e.added ?? [])].map((s) => s.handedness)]);
  return dispatch.call(this, e);
};
document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + (e.blockedURI || "inline")));
const ask = navigator.xr.requestSession.bind(navigator.xr);
navigator.xr.requestSession = (...a) => {
  const at = performance.now();
  const p = ask(...a);
  window.__asks.push({ at, mode: a[0] });
  p.then((s) => { window.__asks.find((x) => x.at === at).session = s; window.__given ??= performance.now(); window.__flat(true); s.addEventListener('end', () => window.__flat(false)); }, (e) => { window.__asks.find((x) => x.at === at).refused = String(e && e.name); });
  return p;
};
document.addEventListener("DOMContentLoaded", () => {
  window.__grantedAt = performance.now();
  navigator.xr.dispatchEvent(new Event("sessiongranted"));
});`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU ? GRAPHICS : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])] });
const elsewhere = new Set();
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(INIT);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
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
  page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError|Error):|\[nswp\]/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  if (THROTTLE > 1) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  }
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(25);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 90_000, waitUntil: "commit" });
  // The ask, as soon as it comes: a picture of what the headset shows while the world is still being built.
  const asked = await until(() => ev(() => (window.__asks?.length ? window.__asks[0].at : null)), 90_000);
  if (asked !== null) {
    await until(() => ev(() => window.__given ?? null), 5000);
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(shots, `${label}-held.png`) });
  }
  // The world's view takes it over: the kit says "presenting".
  const presentingAt = await until(() => ev(() => (window.__nswpTest?.state?.xr === "presenting" ? performance.now() : null)), 120_000);
  await page.waitForTimeout(Math.max(1500, Number(process.env.WATCH ?? 0)));
  await page.screenshot({ path: join(shots, `${label}-in.png`) });
  const asks = await ev(() => window.__asks.map((a) => ({ at: Math.round(a.at), mode: a.mode, refused: a.refused ?? null, given: !!a.session })));
  const granted = await ev(() => window.__grantedAt ?? null);
  const readyAt = await ev(() => (window.__nswpTest?.state?.ready ? performance.now() : null));
  const same = await ev(() => {
    const s = window.__asks[0]?.session;
    return !!s && !s.ended && window.__asks.filter((a) => a.session).length === 1;
  });
  const times = { granted: granted && Math.round(granted), asked: asked && Math.round(asked), presenting: presentingAt && Math.round(presentingAt), throttle: THROTTLE };
  console.log(`arrive-immersive (${label}, ${WORLD}): ${JSON.stringify(times)} asks ${JSON.stringify(asks)}`);
  const stood = await ev((until) => {
    const from = window.__given, t = window.__framesAt.filter((x) => x >= from - 100 && x <= until + 1500);
    const gaps = t.slice(1).map((x, i) => ({ at: Math.round(t[i]), ms: Math.round(x - t[i]) })).sort((a, b) => b.ms - a.ms);
    return { gaps: gaps.slice(0, 6), over100: gaps.filter((g) => g.ms > 100).length, still: gaps.filter((g) => g.ms > 100).reduce((n, g) => n + g.ms, 0), busy: window.__busy.filter((b) => b.ms > 100 && b.at + b.ms >= from).sort((a, b) => b.ms - a.ms).slice(0, 6) };
  }, presentingAt ?? 0);
  console.log(`arrive-immersive (${label}): the longest standstill from the session to 1.5 s after the world took it: ${stood.gaps[0]?.ms ?? "none"} ms; ${stood.over100} over 100 ms, ${stood.still} ms together. Longest first: ${JSON.stringify(stood.gaps)}`);
  const stars = await ev((on) => {
    const from = window.__given, stands = window.__stands, t = window.__framesAt;
    const gaps = t.slice(1).map((x, i) => ({ from: t[i], end: x, ms: Math.round(x - t[i]) })).filter((g) => g.end > from && g.end < (stands ?? Infinity) + on);
    const tell = (l) => ({ longest: l.map((g) => g.ms).sort((a, b) => b - a).slice(0, 4), over100: l.filter((g) => g.ms > 100).length, together: l.filter((g) => g.ms > 100).reduce((n, g) => n + g.ms, 0) });
    return { warmed: window.__nswpTest?.state?.warmed ?? null, stands: stands && Math.round(stands - from), behindTheStars: tell(gaps.filter((g) => stands === null || g.end <= stands + 1)), after: tell(gaps.filter((g) => stands !== null && g.end > stands + 1)) };
  }, Math.max(1500, Number(process.env.WATCH ?? 0)));
  console.log(`arrive-immersive (${label}): the stars, ms: ${JSON.stringify(stars)}`);
  // Measured: the rest of the trial waits on the page's own frames.
  await ev(() => window.__flat(false));
  for (const b of stood.busy) console.log(`  busy at ${b.at} ms for ${b.ms} ms: ${JSON.stringify(b.scripts)}`);
  check("the browser's grant was given as the page's scripts had run", granted !== null, granted);
  // The kit's early listener (early.js, a file of the site's own: its policy runs no script written in the page), where
  // the world's page loads it: it ran under the site's own policy, before the kit, and counted the grant.
  if (existsSync(join(DIST, "early.js"))) {
    // Before any module (a world that moved has its carry script first of all: core carry.ts).
    const early = await ev(() => {
      const scripts = [...document.querySelectorAll("script")];
      const at = scripts.findIndex((s) => s.getAttribute("src") === "./early.js");
      return { counted: window.nswpGranted ?? null, at, beforeModules: at >= 0 && scripts.slice(0, at).every((s) => s.type !== "module") };
    });
    check("the early listener came before any module and ran under the site's own policy, counting the grant", early.beforeModules && early.counted === 1, early);
  }
  const violations = await ev(() => window.__violations);
  check("nothing refused by the site's policy", violations.length === 0, violations);
  check("the world asked for the carried session", asked !== null, asks);
  if (process.env.HAMMER) {
    const hits = await ev(() => window.__hits ?? null);
    check("pressed on while it was built: the page stayed, stood and threw nothing", hits > 5 && errors.length === 0 && page.url().startsWith(WORLD) && presentingAt !== null, { hits, errors, url: page.url() });
  }
  if (EXPECT === "fast") check(`asked under ${AT_ONCE_MS} ms from the page's start (${times.asked} ms)`, asked !== null && asked < AT_ONCE_MS, times);
  else results[`asked at ${times.asked} ms from the page's start (measured only: a world from before arriveImmersive)`] = "measured";
  check("asked once only, and given", asks.length === 1 && asks[0].given, asks);
  check("the world's view took that session over: presenting, in the one session asked for", presentingAt !== null && same, { presentingAt, same, readyAt });
  // How long the arrival took, as the kit itself says it (arrival-time.ts; a world with an older kit has no such mark):
  // the headset's first picture of the world comes after the view took the session over, and soon after. This page was
  // never pressed, so the headset's figure is given.
  const took = await until(() => ev(() => { const m = Object.fromEntries(performance.getEntriesByType("mark").filter((x) => x.name.startsWith("nswp-arrival:")).map((x) => [x.name.slice(13), x.detail])); return "headset" in m ? m : null; }), 5000);
  console.log(`arrival as the kit says it, ms from the page's start: ${JSON.stringify(took)}`);
  if (EXPECT === "fast") check("the kit gives the time to the first picture, and to the first in the headset, once the world has the session", !!took && took.drawn <= took.headset && took.headset > times.asked && took.headset < times.presenting + 3000, { took, times });
  // The controllers, in the session taken over: three connects a controller only when the session says a source was
  // added, and a session held before the world's view took it had said so already (Worlds, COMBATRIG, 2026-12-15: a
  // carried arrival couldn't press anything). Where the world has the kit's hooks: both hands known, and a trigger
  // pressed reaches the world.
  if (presentingAt !== null && (await ev(() => typeof window.__nswpTest?.input === "function"))) {
    const hands = await until(() => ev(() => { const s = window.__nswpTest.input().slots; return s.filter((x) => x.hand).length === 2 ? s.map((x) => x.hand) : null; }), 3000);
    await ev(() => void (window.__nswpTest.state.lastSelect = null));
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(350);
    await releaseRead(page);
    const selected = await until(() => ev(() => window.__nswpTest.state.lastSelect ?? null), 2000);
    check("in the session taken over, both controllers are seen by the kit's input (this alone held before the fix too)", !!hands, await ev(() => window.__nswpTest.input().slots.map((x) => x.hand)));
    check("in the session taken over, a trigger pressed reaches the world (select: three connected the controller)", selected !== null, selected);

    // Each hand's trigger and squeeze, heard by three's own controller spaces; each hand connected once only (the kit
    // says again only the sources three hadn't heard: a second "connected" runs every world's own listener twice).
    if (await ev(() => typeof window.__nswpTest.xrSpaces === "function")) {
      const connected = await ev(() => window.__connected);
      console.log(`connected heard: ${JSON.stringify(connected)}, listening from ${await ev(() => window.__spacesHeardAt ?? null)} ms; sources said to the session [ms, hands]: ${JSON.stringify(await ev(() => window.__sourcesSaid))}`);
      await ev(() => {
        window.__heard = [];
        for (const o of window.__nswpTest.xrSpaces()) for (const t of ["selectstart", "squeezestart", "connected"]) o.addEventListener(t, (e) => window.__heard.push(`${t} ${e.data?.handedness ?? ""}`));
      });
      for (const side of ["right", "left"])
        for (const button of ["trigger", "squeeze"]) {
          await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, button]);
          await page.waitForTimeout(250);
          await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, button]);
          await page.waitForTimeout(250);
        }
      const heard = await ev(() => window.__heard);
      for (const side of ["right", "left"]) {
        check(`in the session taken over, the ${side} trigger reaches three's controller (selectstart)`, heard.includes(`selectstart ${side}`), heard);
        check(`in the session taken over, the ${side} squeeze reaches three's controller (squeezestart)`, heard.includes(`squeezestart ${side}`), heard);
      }
      // Each hand: its ray and its grip, connected once each, from the page's start (the spaces heard from as soon as the
      // world made them, before its view took the session over).
      const once = ["left", "right"].every((side) => connected.filter((h) => h === side).length === 2);
      check("each hand connected once only (its ray and grip, once each), and not again since", once && !heard.some((h) => h.startsWith("connected")), { connected, heard });
    }

    // The menu on the left wrist, its arch pressed with the right trigger, and Leave VR on its bar, pressed: the way
    // out of VR is in reach (BitPortal's arrive-in-vr found it wasn't, on 0.159.1).
    if (await ev(() => typeof window.__nswpTest.console?.describe === "function")) {
      const room = (fn, arg) =>
        ev(
          ([body, a]) => {
            let top = window.__nswpTest.console.group;
            while (top.parent) top = top.parent;
            let cam = null;
            top.traverse((o) => {
              if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
            });
            const rig = cam.parent;
            rig.updateMatrixWorld(true);
            const eyes = cam.getWorldPosition(cam.position.clone());
            return new Function("rig", "eyes", "a", body)(rig, eyes, a);
          },
          [fn, arg],
        );
      // Looking down at the forearm: the head tipped 30 degrees, the left palm up ahead (as trials/arm-menu-still.mjs).
      await ev(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
      await room(`const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32)); const c = window.__xr.controllers.left; c.position.set(at.x, at.y, at.z); c.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);`);
      const archAt = () => ev(() => { let o = null; window.__nswpTest.console.group.traverse((n) => { if (n.name === "nswp-arch" && n.visible) o = n; }); return o ? o.getWorldPosition(o.position.clone()).toArray() : null; });
      /**
       * The right controller pointed at `target` in the room, and its trigger pulled and let go. On the arm (the arch, the
       * menu and its bar lie flat on the forearm, small) from 30 cm out in front of the face it is drawn on, straight at
       * it, as BitPortal's arrive-in-vr does: a ray from the height of the hands grazes them. Each step waits for frames,
       * not time: the kit reads a controller once a frame, and a slow machine's frame can outlast a quick press.
       */
      const frames = (k) => ev((k) => new Promise((done) => { const next = (j) => (j ? requestAnimationFrame(() => next(j - 1)) : done(true)); next(k); }), k);
      const pressAt = async (target) => {
        await room(`const top = rig.parent ? (() => { let t = rig; while (t.parent) t = t.parent; return t; })() : rig;
          const at = eyes.clone().set(...a);
          let face = null;
          for (const name of ["nswp-menu-sheet", "nswp-arch"]) {
            let o = null;
            window.__nswpTest.console.group.traverse((n) => { if (n.name === name && n.visible) o = n; });
            if (!o || o.getWorldPosition(eyes.clone()).distanceTo(at) > 0.4) continue;
            face = eyes.clone().set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(top.quaternion.clone())).normalize();
            if (face.dot(eyes.clone().sub(at)) < 0) face.negate();
            break;
          }
          const p = rig.worldToLocal(face ? at.clone().addScaledVector(face, 0.3) : eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1));
          const d = rig.worldToLocal(at.clone()).sub(p).normalize();
          const w = 1 - d.z;
          const n = Math.hypot(d.y, -d.x, 0, w) || 1;
          const c = window.__xr.controllers.right;
          c.position.set(p.x, p.y, p.z);
          c.quaternion.set(d.y / n, -d.x / n, 0, w / n);`, target);
        await page.waitForTimeout(400);
        await frames(2);
        await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
        await page.waitForTimeout(150);
        await frames(2);
        await releaseRead(page);
        await frames(2);
        await page.waitForTimeout(400);
      };
      const arch = await until(() => archAt(), 5000);
      if (arch) await pressAt(arch);
      const open = await until(() => ev(() => { const d = window.__nswpTest.console.describe(); return d.open && d.mount === "wrist" ? d : null; }), 4000);
      check("in the session taken over, the menu comes up on the left wrist, its arch pressed with the right trigger", !!open, { arch, menu: await ev(() => window.__nswpTest.console.describe()) });
      // The kit's VR key on the menu's bar (`hotbar`), as BitPortal's trial finds it.
      const leave = open ? await until(() => ev(() => { for (const k of ["bar:Leave VR", "bar:VR", "Leave VR"]) { const at = window.__nswpTest.console.sheet?.whereIs(k); if (at) return at; } return null; }), 3000) : null;
      if (leave) await pressAt(leave);
      const left = leave ? await until(() => ev(() => (window.__nswpTest.state.xr !== "presenting" ? window.__nswpTest.state.xr : null)), 4000) : null;
      check("in the session taken over, Leave VR on the menu, pressed with the trigger, ends the session", !!left, { leave, xr: await ev(() => window.__nswpTest.state.xr) });
    }
  }
  check("nothing thrown", errors.length === 0, errors);
  await ctx.close();

  // The quiet room alone.
  const bundled = execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "packages", "sdk", "src", "arrive.ts"), "--bundle", "--format=esm", "--target=es2022", "--log-level=error"], { encoding: "utf8", maxBuffer: 8 << 20 });
  const quiet = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await quiet.addInitScript(INIT);
  await quiet.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://quiet.test") return route.abort();
    if (url.pathname === "/arrive.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: bundled });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><title>${label}</title><body style="margin:0;background:#fff"><script type="module">import { arriveImmersive, arrivalTimes } from "/arrive.js"; arriveImmersive({ title: "The Grove", accent: "#ffb65c"${url.searchParams.has("stars") ? ', style: "wormhole"' : ""}${url.searchParams.has("motion") ? `, motion: () => ${url.searchParams.get("motion") === "yes"}` : ""} }); window.__times = arrivalTimes;</script>` });
  });
  const qp = await quiet.newPage();
  const qerrors = [];
  qp.on("pageerror", (e) => qerrors.push(String(e).slice(0, 200)));
  await qp.goto("https://quiet.test/", { timeout: 30_000 });
  const given = await (async () => {
    for (let i = 0; i < 100; i++) {
      const g = await qp.evaluate(() => window.__times?.().given ?? null);
      if (g !== null) return g;
      await qp.waitForTimeout(50);
    }
    return null;
  })();
  await qp.waitForTimeout(1200);
  const room = join(shots, "quiet-room.png");
  await qp.screenshot({ path: room });
  const qt = await qp.evaluate(() => window.__times());
  check("the quiet room: a page with only arriveImmersive, granted, asks at once and holds the session", given !== null && qt.asked !== null && qt.taken === null, qt);
  check("the quiet room: nothing thrown", qerrors.length === 0, qerrors);
  console.log(`quiet room: ${room}`);

  // The same room among the crossing's stars: there from the first moment, moving on by themselves with the head at
  // rest, and still for someone who chose that, on this page or on the one before.
  const looks = async (name, { hash = "", less = false, kept = false, says = "" } = {}) => {
    const p = await quiet.newPage();
    p.on("pageerror", (e) => qerrors.push(String(e).slice(0, 200)));
    if (less) await p.emulateMedia({ reducedMotion: "reduce" });
    if (kept) await p.addInitScript(() => localStorage.setItem("nswp:ui", JSON.stringify({ motion: false })));
    await p.goto(`https://quiet.test/?stars${says && `&motion=${says}`}${hash}`, { timeout: 30_000 });
    for (let i = 0; i < 100 && (await p.evaluate(() => window.__times?.().given ?? null)) === null; i++) await p.waitForTimeout(50);
    await p.waitForTimeout(500);
    const one = await p.screenshot({ path: join(shots, `stars-${name}-1.png`) });
    await p.waitForTimeout(400);
    const two = await p.screenshot({ path: join(shots, `stars-${name}-2.png`) });
    // The room round the card, read back: how much of it is lit streaks, and how much of it changed.
    const read = await p.evaluate(async (urls) => {
      const px = [];
      for (const u of urls) {
        const img = new Image();
        img.src = u;
        await img.decode();
        const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
        c.drawImage(img, 0, 0);
        px.push(c.getImageData(0, 0, img.width, img.height).data);
      }
      let lit = 0, changed = 0;
      for (let i = 0; i < px[0].length; i += 4) {
        if (px[0][i + 2] > 170 && px[0][i + 1] > 110) lit++;
        if (Math.abs(px[0][i + 1] - px[1][i + 1]) > 24) changed++;
      }
      // The card, by its own ground: where its upper edge is, and how wide it is.
      const wide = innerWidth, across = new Map();
      for (let i = 0; i < px[0].length; i += 4) {
        const [r, g, b] = px[0].subarray(i, i + 3);
        if (Math.abs(r - 16) < 4 && Math.abs(g - 30) < 4 && Math.abs(b - 52) < 4) {
          const y = Math.floor(i / 4 / wide), x = (i / 4) % wide, row = across.get(y) ?? [x, x, 0];
          across.set(y, [Math.min(row[0], x), Math.max(row[1], x), row[2] + 1]);
        }
      }
      const rows = [...across].filter(([, r]) => r[2] > 40);
      const card = rows.length ? { top: Math.min(...rows.map(([y]) => y)) - innerHeight / 2, wide: Math.max(...rows.map(([, r]) => r[1])) - Math.min(...rows.map(([, r]) => r[0])) + 1 } : null;
      return { lit, changed, all: px[0].length / 4, card };
    }, [one, two].map((b) => `data:image/png;base64,${b.toString("base64")}`));
    await p.close();
    return read;
  };
  const chose = (motion) => `#nswp=${Buffer.from(JSON.stringify({ v: "nswp/arrival/1", immersive: true, settings: { motion } })).toString("base64url")}`;
  for (const [name, how] of [["moving", {}], ["page-says-yes", { kept: true, says: "yes" }]]) {
    const got = await looks(name, how);
    check(`among the stars: they are there, and moving (${name})`, got.lit > 3000 && got.changed > 3000, got);
    // 0.45 m below the eyes and 0.82 m wide (crossing-sign.ts): the same on every page, whatever the picture's scale.
    check(`among the stars: the card is under their far end, in its one place (${name})`, !!got.card && Math.abs(got.card.top / got.card.wide - 0.549) < 0.05, got.card);
  }
  for (const [name, how] of [["less", { less: true }], ["kept", { kept: true }], ["brought", { hash: chose(false) }], ["both", { hash: chose(true), less: true }], ["page-says-no", { says: "no" }], ["device-over-page", { says: "yes", less: true }]]) {
    const got = await looks(name, how);
    check(`among the stars: they are there and stand still (${name})`, got.lit > 3000 && got.changed === 0, got);
  }
  check("among the stars: nothing thrown", qerrors.length === 0, qerrors);
  await quiet.close();
} finally {
  await browser.close();
}
const passed = Object.values(results).filter((r) => r === "ok").length;
const judged = Object.values(results).filter((r) => r !== "measured").length;
console.log(`arrive-immersive (${label}): ${passed} of ${judged} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].sort().join(", ")}` : ""}`);
console.log(`pictures: ${join(shots, `${label}-held.png`)}, ${join(shots, `${label}-in.png`)}`);
process.exit(fail.length ? 1 : 0);
