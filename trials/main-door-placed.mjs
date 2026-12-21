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
//
// --routes: also choose each configured destination in the headset. A stand-in browser refuses
// each handoff. The next door must work without re-entering VR, including a retry of the first.
// --gpu: no checks; instead, what the main door's hyperspace costs the graphics card against a standard door's opening,
// each filling a made-up Quest 3's two eyes (1832 x 1920 each) from 0.7 m, in the first world named: drawn by this
// machine's own card (ANGLE on GL), the GPU's time read with a TIME_ELAPSED query over each 50 ms and divided by the
// headset frames drawn in it, the three ways (the door with 3 walls of streaks, with 2, a standard door) swapped in
// turn within one page, so all meet the machine as it is then (memory: build against build swung 3.2 to 4.4 ms here).
// A measurement: run it alone, under the heavy lock (npm run trial takes it).
//
//   npm run trial -- trials/main-door-placed.mjs --gpu gallery
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { loadavg } from "node:os";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, NO_ICE, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4399`;
const CLIENT = "https://portal.example";
const MAIN = { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` };
const WORLDS = JSON.parse(readFileSync(join(NSWP, "sites", "sites.json"), "utf8")).worlds;
const GPU = process.argv.includes("--gpu");
const ARGS = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const NAMES = ARGS.length ? ARGS : Object.keys(WORLDS);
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

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), ...(GPU ? ["--use-angle=gl", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]), "--ignore-gpu-blocklist"] });

/** A world arrived at: with a main place (`main`), or none (null). */
const open = async (name, main, headset = false) => {
  const DIST = join(NSWP, "sites", name, "dist");
  if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build the sites first: npm run build (${name})`);
  // --gpu: two Quest 3 eyes side by side, 1832 x 1920 each.
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: GPU ? { width: 3664, height: 1920 } : { width: 1100, height: 700 } });
  // The stand-in client is named by the page (its trial word, on this machine only): a page believes an arrival's main
  // place only from a client it names.
  await ctx.addInitScript((client) => {
    window.__nswpTrial = { gate: true, trustedClients: [client] };
  }, CLIENT);
  await ctx.addInitScript(NO_ICE);
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: ${GPU} }); window.__xr.installRuntime({ forceInstall: true });`);
  // The headset frames drawn, counted where the session asks for each (perf.mjs's way).
  if (headset)
    await ctx.addInitScript(() => {
      window.__xrFrames = 0;
      const S = globalThis.XRSession;
      if (!S) return;
      const o = S.prototype.requestAnimationFrame;
      S.prototype.requestAnimationFrame = function (cb) {
        return o.call(this, function (t, f) {
          window.__xrFrames++;
          return cb.call(this, t, f);
        });
      };
    });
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
      return { at: v.at.map((n) => Math.round(n * 100) / 100), screen: v.mid, front: v.front, draws: v.draws, triangles: v.triangles, between: v.between, welcomeHidden: v.welcomeHidden };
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

/**
 * --gpu: the hyperspace against a standard door's opening, on this machine's own card, in one page (see the top).
 * Each way is moved to 0.7 m in front of the visitor's eyes, facing them, the others put back where they were.
 */
const GPU_AB = async () => {
  let root = window.__nswpTest.console.group;
  while (root.parent) root = root.parent;
  const main = root.getObjectByName("nswp-main-door");
  if (!main) return { error: "no main door here" };
  let standard = null;
  root.traverse((o) => {
    if (!standard && o.name === "portal" && o.parent && o.parent !== main) standard = o.parent;
  });
  if (!standard) return { error: "no standard door here" };
  let camera = null;
  root.traverse((o) => {
    if (!camera && o.isPerspectiveCamera) camera = o;
  });
  let mat = null;
  main.traverse((o) => {
    if (!mat && o.material?.uniforms?.uLayers) mat = o.material;
  });
  window.__xr.quaternion.set(0, 0, 0, 1);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(500);
  const V = camera.position.constructor;
  const eye = camera.getWorldPosition(new V());
  const look = camera.getWorldDirection(new V()).setY(0).normalize();
  const floorY = camera.parent.getWorldPosition(new V()).y;
  const home = new Map([main, standard].map((g) => [g, { parent: g.parent, p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone() }]));
  const put = (g) => {
    root.attach(g);
    g.position.set(eye.x + look.x * 0.7, floorY, eye.z + look.z * 0.7);
    g.rotation.set(0, Math.atan2(-look.x, -look.z), 0); // its front (+z) toward the eyes
    g.scale.set(1, 1, 1);
  };
  const back = (g) => {
    const h = home.get(g);
    h.parent.add(g);
    g.position.copy(h.p);
    g.quaternion.copy(h.q);
    g.scale.copy(h.s);
  };
  const canvas = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const gl = canvas.getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return { error: "no timer query", renderer };
  let q = null;
  const pending = [];
  let gpuMs = 0;
  let disjoint = 0;
  const tick = () => {
    if (q) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(q);
    }
    q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const p = pending.shift();
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) disjoint++;
      else gpuMs += gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(p);
    }
  };
  const timer = setInterval(tick, 50);
  const measure = async () => {
    await wait(600);
    const g0 = gpuMs;
    const f0 = window.__xrFrames;
    await wait(3000);
    const f = window.__xrFrames - f0;
    return f ? Math.round(((gpuMs - g0) / f) * 1000) / 1000 : null;
  };
  const set = (way) => {
    back(main);
    back(standard);
    if (way === "standard") put(standard);
    else {
      put(main);
      if (mat) mat.uniforms.uLayers.value = way === "main, 2 walls" ? 2 : 3;
    }
  };
  const ways = ["main, 3 walls", "main, 2 walls", "standard"];
  const runs = Object.fromEntries(ways.map((w) => [w, []]));
  for (const w of ways) (set(w), await measure()); // once round, unmeasured: each shader made and warm
  for (let i = 0; i < 5; i++) for (const w of i % 2 ? [...ways].reverse() : ways) (set(w), runs[w].push(await measure()));
  set("main, 3 walls");
  back(main);
  clearInterval(timer);
  if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
  const median = (a) => {
    const s = a.filter((x) => x != null).sort((x, y) => x - y);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  return { renderer, canvas: [canvas.width, canvas.height], disjoint, layers: !!mat, runs, median: Object.fromEntries(ways.map((w) => [w, median(runs[w])])) };
};
if (GPU) {
  const name = NAMES[0];
  const h = await open(name, MAIN, true);
  const entered = await h.enterHeadset();
  const said = entered ? await h.ev(GPU_AB) : { error: "the headset session didn't start" };
  console.log(JSON.stringify({ world: name, load: loadavg().map((n) => Math.round(n * 10) / 10), ...said, errors: h.errors }, null, 2));
  await h.ctx.close();
  await browser.close();
  // A shader that would not compile draws nothing: a time measured so is no time at all.
  process.exit(said.error || h.errors.length ? 1 : 0);
}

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
        // Seen from where they arrive, nothing stands in front of its face: the page's rays from the eyes to nine points
        // across its opening meet nothing first (2026-12-16: the Gallery's first spot was behind an exhibit's plinth).
        check(n("nothing stands between the arrival and the door's face"), d.between.length === 0, d.between);
        // And it stands in front of none of the world's welcome sign (2026-12-16: the Workshop's and the Arcade's were
        // behind it): of nine points across the sign, at most two behind the door as the eyes see them.
        check(n("it hides the welcome sign from the arrival no more than at an edge"), d.welcomeHidden <= 2, { welcomeHidden: d.welcomeHidden });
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
        // Clicking a door is a Casual action. Start in the new default, then
        // use the actual Moving control before testing the pointer and click.
        check(n("a fresh desk starts in Intense"), await w.ev(() => window.__nswpTest.fps.enabled === true), null);
        await w.ev(() => window.__nswpTest.controls.run("fps"));
        check(n("choosing Casual releases mouse look"), await w.ev(() => window.__nswpTest.fps.enabled === false), null);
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
        if (process.argv.includes("--routes")) {
          const doors = await h.ev(() => {
            window.__routes = [];
            window.nswp = { navigate(dest, carried) {
              const t = window.__nswpTest;
              window.__routes.push({ url: dest.url, immersive: carried.immersive, crossing: t.crossing() });
              return Promise.resolve(false);
            } };
            return window.__nswpTest.doors();
          });
          for (let j = 0; doors.length && j <= doors.length; j++) {
            const i = j % doors.length;
            await h.ev((index) => window.__nswpTest.goThrough(index), i);
            await h.page.waitForFunction(() => {
              const t = window.__nswpTest;
              return !t.state.leaving && t.crossing() === "none";
            }, null, { timeout: 15000 });
            const got = await h.ev(() => ({ routes: window.__routes, xr: window.__nswpTest.state.xr }));
            const last = got.routes.at(-1);
            check(n(`headset: door ${j + 1} to ${doors[i].to} recovers after one covered handoff`),
              got.xr === "presenting" && got.routes.length === j + 1 && last?.url === doors[i].url &&
              last.immersive && ["leaving", "shut"].includes(last.crossing), got);
          }
        }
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
