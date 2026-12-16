// The door to the visitor's main place, placed by the kit (docs/backlog/the-cyberspace-door.md, State 2026-12-15; the
// owner: "when will we see it in game? Like in the home area or other places that want to link to Cyberspace?"). In
// each of our worlds as built, under its own rules, arrived at through a stand-in client's Airlock whose arrival names
// its main place ("Cyberspace"):
//   - the door stands by itself (`state.mainDoor`), the kit's main door (taller, the neon, hyperspace), in view from
//     where the visitor arrives, and pictures of each, at a desk and in a made-up headset (iwer, a Quest 3, entered
//     with a real press), and from where they arrive turned straight to it, in SHOTS/main-door-placed/ (for the report,
//     never committed);
//   - it hides none of the world's own doors from where the visitor arrives: no more than a quarter of any door's width
//     behind it (the orchestrator, 2026-12-15: in a headset it mustn't block the arrival's view);
//   - in the Grove, a real mouse click on it goes to Cyberspace's address (the navigation is refused and counted), as
//     the Travel tab's first row does; pointed at, it names where it leads;
//   - the same world arrived at with no main place has no such door; nor does one whose arrival names a main place on
//     another site than its Airlock (dropped whole by the kit);
//   - what it costs: the door itself at most 2 draws and 2,500 triangles, as drawn (the orchestrator, 2026-12-15); and
//     each world's draw calls at arrival with and without it, reported against the kit's 50, not failed, until the kit's
//     draw-budget tools bring worlds under (docs/backlog/quest-performance-kit.md, item 3).
// What is real: the worlds as built, their rules, the kit in them, the click. Made up: the headset. Stand-ins: the client (its Airlock and main
// place, on portal.example), and every host (refused; no socket is answered, so nothing presses the page but the mouse).
//
//   npm run build && npm run trial -- trials/main-door-placed.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, NO_ICE, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4399`;
const CLIENT = "https://portal.example";
const MAIN = { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` };
const WORLDS = JSON.parse(readFileSync(join(NSWP, "sites", "sites.json"), "utf8")).worlds;
const NAMES = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(WORLDS);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".wasm": "application/wasm" };
/** The kit's most draw calls at a desk (docs/backlog/headset-calls-per-eye.md): reported against, not failed. */
const CALLS_MOST = 50;
/** The most the main door itself may cost to draw. */
const DOOR_DRAWS = 2;
const DOOR_TRIANGLES = 2500;
const OUT = join(SHOTS, "main-door-placed");
mkdirSync(OUT, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`main-door-placed: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
setTimeout(() => {
  console.error("main-door-placed: over twenty minutes, stopped: something waited with no end");
  process.exit(2);
}, 20 * 60_000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A world arrived at: with a main place (`main`), or none (null). */
const open = async (name, main, headset = false) => {
  const DIST = join(NSWP, "sites", name, "dist");
  if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build the sites first: npm run build (${name})`);
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  // The stand-in client is named by the page (its trial word, on this machine only): a page believes an arrival's main
  // place only from a client it names.
  await ctx.addInitScript((client) => {
    window.__nswpTrial = { gate: true, trustedClients: [client] };
  }, CLIENT);
  await ctx.addInitScript(NO_ICE);
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
  });
  const went = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) {
      if (route.request().isNavigationRequest() && !route.request().frame().parentFrame()) went.push(url.origin + url.pathname);
      return route.abort();
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) || /shader|WebGL/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const fragment = core.encodeArrival({ airlock: `${CLIENT}/go/`, ...(main ? { main } : {}) });
  await page.goto(`${WORLD}/#nswp=${fragment}`, { timeout: 120000 });
  for (let i = 0; i < 400; i++) {
    if (await ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  // Settled: a few frames drawn after arriving.
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  for (let i = 0; i < 200 && (await ev((d) => window.__nswpTest.framesDrawn() < d + 20, d0)); i++) await page.waitForTimeout(150);
  await page.waitForTimeout(800);
  /** The door, as the page has it, and where it is on the screen from where the visitor stands. */
  /** The door, as the page has it, and where it is on the screen from where the visitor stands (the page's camera). */
  const door = () =>
    ev(() => {
      const v = window.__nswpTest.mainDoorView?.() ?? null;
      if (!v) return null;
      return { at: v.at.map((n) => Math.round(n * 100) / 100), screen: v.mid, front: v.front, draws: v.draws, triangles: v.triangles };
    });
  const calls = async () => {
    const seen = [];
    for (let i = 0; i < 5; i++) {
      seen.push((await ev(() => window.__nswpTest.drawn())).calls);
      await page.waitForTimeout(120);
    }
    return Math.max(...seen);
  };
  /** Into the made-up headset with a real press on the menu's VR button. */
  const enterHeadset = async () => {
    const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
    const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
    for (let tries = 0; tries < 3 && !(await presenting()); tries++) {
      for (let i = 0; i < 100 && !(await enter.isVisible().catch(() => false)); i++) await page.waitForTimeout(300);
      const box = await enter.boundingBox().catch(() => null);
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = 0; i < 60 && !(await presenting()); i++) await page.waitForTimeout(300);
    }
    await page.waitForTimeout(1500);
    return presenting();
  };
  return { ctx, page, ev, went, errors, door, calls, enterHeadset };
};

/** As the kit's rule (main-door-spot.ts `hides`): nearer than the door, and covering more than a quarter of its width. */
const hides = (at, door, spot) => {
  const lx = door[0] - at[0];
  const lz = door[1] - at[1];
  const len = Math.hypot(lx, lz);
  if (len < 1e-6) return false;
  const along = ((spot[0] - at[0]) * lx + (spot[1] - at[1]) * lz) / len;
  if (along <= 0 || along >= len) return false;
  const off = Math.abs((spot[0] - at[0]) * lz - (spot[1] - at[1]) * lx) / len;
  // The main door's frame with its wings is 1.28 m either side of its middle; a door's 1.01 m, seen at the spot's distance.
  return off < 1.28 + ((1.01 * along) / len) * 0.5;
};
try {
  for (const name of NAMES) {
    const n = (s) => `${name}: ${s}`;
    // With a main place.
    const w = await open(name, MAIN);
    let withDoor = 0;
    try {
      const placed = await w.ev(() => window.__nswpTest.state.mainDoor);
      const d = await w.door();
      results[n("spots passed over")] = await w.ev(() => (window.__nswpTest.state.mainDoorTried ?? []).filter((s) => s.why).map((s) => `${s.spot.join(",")}: ${s.why}`));
      check(n("the door to Cyberspace stands by itself"), !!placed && !!d && placed.to === MAIN.url, { placed, d });
      if (d) {
        const inView = d.screen.ahead && d.screen.x > 0 && d.screen.x < 1100 && d.screen.y > 0 && d.screen.y < 700;
        check(n("in view from where the visitor arrives"), inView, d);
        results[n("where")] = d.at;
        results[n("the door's own cost")] = { draws: d.draws, triangles: d.triangles };
        check(n(`the door itself is at most ${DOOR_DRAWS} draws and ${DOOR_TRIANGLES} triangles`), d.draws <= DOOR_DRAWS && d.triangles <= DOOR_TRIANGLES, { draws: d.draws, triangles: d.triangles });
      }
      withDoor = await w.calls();
      await w.page.screenshot({ path: join(OUT, `${name}-desk.png`) });
      // None of the world's own doors hidden by it from where they arrive.
      if (placed) {
        const doors = await w.ev(() => window.__nswpTest.doors().map((g) => [g.at[0], g.at[2]]));
        const from = placed.from;
        const hidden = doors.filter((d) => hides(from, d, [placed.x, placed.z]));
        check(n("it hides none of the world's own doors from where they arrive"), hidden.length === 0, { from, hidden, placed });
        // From where they arrive, turned straight to it (a camera at yaw θ faces (-sin θ, -cos θ)): the picture for the
        // owner, then back as they were.
        const toward = (Math.atan2(-(placed.x - from[0]), -(placed.z - from[1])) * 180) / Math.PI;
        await w.ev((y) => window.__nswpTest.face(y, 0), toward);
        await w.page.waitForTimeout(1200);
        await w.page.screenshot({ path: join(OUT, `${name}-facing.png`) });
        results[n("facing it, turned to")] = Math.round(toward);
      }
      // In the Grove: walked up to by a press on the floor before it (a door further off than ten feet isn't gone
      // through by a press), then pointed at, it names where it leads; a click on it goes to Cyberspace.
      if (name === "grove" && d) {
        const now = await w.door();
        await w.page.mouse.click(now.front.x, now.front.y);
        await w.page.waitForTimeout(3500);
        const near = await w.door();
        results[n("walked up to it")] = near;
        await w.page.mouse.move(near.screen.x, near.screen.y);
        await w.page.waitForTimeout(500);
        const said = await w.ev(() => window.__nswpTest.controls.view().target ?? null).catch(() => null);
        results[n("pointed at, it says")] = said;
        check(n("pointed at, it names where it leads"), typeof said === "string" && said.includes("Cyberspace") && said.includes("portal.example"), said);
        await w.page.mouse.click(near.screen.x, near.screen.y);
        for (let i = 0; i < 80 && !w.went.length; i++) await w.page.waitForTimeout(250);
        check(n("a click on it goes to Cyberspace's address"), w.went[0] === MAIN.url, w.went);
      }
      check(n("no page errors"), w.errors.length === 0, w.errors);
    } finally {
      await w.ctx.close();
    }
    // In a made-up headset: entered with a real press, a picture of the view as they arrive.
    {
      const h = await open(name, MAIN, true);
      try {
        check(n("headset: the session starts with a real press"), await h.enterHeadset(), null);
        check(n("headset: the door stands"), !!(await h.ev(() => window.__nswpTest.state.mainDoor)), null);
        await h.page.screenshot({ path: join(OUT, `${name}-headset.png`) });
        check(n("headset: no page errors"), h.errors.length === 0, h.errors);
      } finally {
        await h.ctx.close();
      }
    }
    // With none: no door, and what that view costs.
    const bare = await open(name, null);
    try {
      const placed = await bare.ev(() => window.__nswpTest.state.mainDoor);
      check(n("with no main place, no such door"), placed === null && (await bare.door()) === null, placed);
      const without = await bare.calls();
      results[n("draw calls at arrival, without and with")] = [without, withDoor];
      results[n(`the world's calls at arrival against the kit's ${CALLS_MOST}`)] = withDoor > CALLS_MOST ? `over: ${withDoor} (${without} without the door)` : `within: ${withDoor}`;
    } finally {
      await bare.ctx.close();
    }
  }
  // A main place on another site than its Airlock: dropped whole by the kit, so no door.
  {
    const other = await open(NAMES[0], { title: "Cyberspace", url: "https://elsewhere.example/walk/" });
    try {
      check("a main place on another site than its Airlock gets no door", (await other.ev(() => window.__nswpTest.state.mainDoor)) === null, null);
    } finally {
      await other.ctx.close();
    }
  }
} finally {
  await browser.close();
}
results.pictures = NAMES.flatMap((name) => [join(OUT, `${name}-facing.png`), join(OUT, `${name}-desk.png`), join(OUT, `${name}-headset.png`)]);
console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`main-door-placed: ${fail.length} failed`);
  process.exit(1);
}
console.log("main-door-placed: all passed");
