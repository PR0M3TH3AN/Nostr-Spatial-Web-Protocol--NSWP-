// Walking into a door in a headset goes through it, even across a dropped frame (the owner's Quest in the Starter Home,
// 2026-12-09: he walked into the Grove's door, nothing happened, and he stood past the doorway inside the arch; the
// Quest's loading ring showed there for a moment). In a made-up Quest 3, walking smoothly with the stick:
//   A. a plain walk into the door: it goes through (BitBrowser's `nswp.navigate`, stood in for here, is called);
//   B. the same walk with the page stalled 400 ms just before the doorway, as a dropped frame does: it still goes;
//   C. from 6 m off: every frame longer than 50 ms on the way, and how far from the door it fell.
// The page is a template world's build (TPL_DIST, by default the template's own dist) or one of ours (a site name).
//
// Sealed: no host resolves, every request answered here, no relay answered.
//
//   TPL_DIST=/path/to/nswp-world-template/dist npm run trial -- trials/walk-into-door.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("walk-into-door: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = process.env.TPL_DIST ?? "";
if (!existsSync(join(DIST, "app.js"))) throw new Error("Say where the world's build is: TPL_DIST=<its dist>");
const WORLD = "https://starter.localhost";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".wasm": "application/wasm" };
// The build's own content rules (`_headers`), as its host serves them.
const headers = (() => {
  const out = {};
  const file = join(DIST, "_headers");
  if (!existsSync(file)) return out;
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
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const DOOR = (process.env.DOOR ?? "Grove").toLowerCase();
const HOME = JSON.parse(readFileSync(join(DIST, "..", "home.json"), "utf8"));

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** One visit: a fresh page, in the made-up headset, standing `back` metres in front of the door, facing it. */
const visit = async (name, { back, stallAt = null }) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };
    try { if (location.origin === "${WORLD}") localStorage.setItem("nswp:comfort", JSON.stringify({ move: "smooth", turn: "steps", turnStep: 45, narrow: false, fade: false, moveHand: "left" })); } catch {}
    // BitBrowser, stood in for: it takes the door itself (nswp.navigate), and here only says it was asked.
    window.nswp = { navigate(dest, carried) { (window.__navigated ??= []).push({ dest: JSON.parse(JSON.stringify(dest)), immersive: !!carried?.immersive, at: performance.now() }); } };`);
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
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers, body: readFileSync(on) });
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
  const doors = await ev(() => window.__nswpTest.portals());
  // The Grove's door: home.json's second, reference-world-b.
  const door = doors.find((d) => `${d.label} ${d.destination?.url ?? ""} ${d.destination?.naddr ?? ""}`.toLowerCase().includes(DOOR)) ?? doors[1];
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
  // The door's own frame: its middle and the way out of its front (the visitor's side), from its place and turn.
  // Its turn, as home.json stood it (the doors' list gives only where they are).
  const item = HOME.items.find((i) => i.type === "portal" && Math.hypot(i.position[0] - door.position[0], i.position[2] - door.position[2]) < 1e-3);
  const turn = ((item?.rotation ?? 0) * Math.PI) / 180;
  const placed = await ev(
    ([back, where, turn]) => {
      const n = [Math.sin(turn), Math.cos(turn)];
      window.__door = { x: where[0], z: where[2], nx: n[0], nz: n[1] };
      window.__nswpTest.face((turn * 180) / Math.PI);
      window.__nswpTest.teleport(where[0] + n[0] * back, where[2] + n[1] * back);
      return { at: [where[0], where[2]], turn: Math.round((turn * 180) / Math.PI) };
    },
    [back, door.position, turn],
  );
  // The hands low, at their sides: no ray on the door, so nothing is pressed.
  await ev(() => {
    const down = [Math.sin((-70 * Math.PI) / 360), 0, 0, Math.cos((-70 * Math.PI) / 360)];
    for (const s of ["left", "right"]) window.__xr.controllers[s].quaternion.set(...down);
  });
  await page.waitForTimeout(800);
  // Each frame on the way: how long it took and how far the head was in front of the door (its plane).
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
      if (window.__frames.length < 2000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, stallAt);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -0.95));
  const went = await until(() => ev(() => (window.__navigated?.length ? window.__navigated[0] : null)), back * 2500 + 4000);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
  await page.waitForTimeout(500);
  const end = await ev(() => {
    const d = window.__door;
    const [x, z] = window.__nswpTest.where();
    return { ahead: Math.round(((x - d.x) * d.nx + (z - d.z) * d.nz) * 100) / 100, crossing: window.__nswpTest.crossing(), stalled: window.__stalled, navigated: window.__navigated ?? [], long: window.__frames.filter((f) => f.dt > 50) };
  });
  await ctx.close();
  return { name, inVr, door: placed, went: !!went, ...end, errors, asked: [...new Set(asked)].slice(0, 6) };
};

try {
  const a = await visit("A: a plain walk", { back: 2 });
  results.A = a;
  check("A: in the made-up headset, walking into the door goes through it (nswp.navigate called)", a.inVr && a.went, a);
  const b = await visit("B: a 400 ms stall just before the doorway", { back: 2, stallAt: 0.45 });
  results.B = b;
  check("B: a dropped frame just before the doorway: it still goes through", b.inVr && b.went, b);
  const c = await visit("C: from 6 m off, frames on the way", { back: 6 });
  results.C = c;
  check("nothing went wrong on the pages", [...a.errors, ...b.errors, ...c.errors].length === 0, [...a.errors, ...b.errors, ...c.errors]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`walk-into-door: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("walk-into-door: all passed");
