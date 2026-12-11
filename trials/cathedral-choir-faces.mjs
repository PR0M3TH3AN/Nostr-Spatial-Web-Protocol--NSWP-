// The Cathedral's singers' faces follow their singing (the owner, 2026-12-09: "the cathedrals Choir is not using its
// face emoji correctly when they sing"; docs/backlog/choir-faces-while-singing.md). A singer's face is the vowel it
// holds while its part sounds and the music face in its rests (`singerPose`, nswp-sdk/music), read from its notes and
// syllables in the work's performance.json. Three carols were added with none (an older `nswp music add` left a
// part's shared notes out), so all through them every singer waited with its own face while its part was heard.
//
//   A. Every work the hall serves gives every singer its notes and its syllables (the built hall's performance.json).
//   B. This checkout's hall as built, at a desk in a fresh profile, after a real press: while the first work sings,
//      every singer's face changes with its singing, through the faces singing shows (read from each Docent's eye: the
//      tile of the artist's face set it shows, `docent-faces.json`), over 20 s of the work.
//   C. The same in a made-up headset (iwer, a Quest 3): the session started by a real press on the menu's Enter VR,
//      as a visitor starts it, and every singer's face following its singing over 20 s, as at a desk (the
//      orchestrator's look of 2026-12-09 for the faces fault, owed since NSWP 1449).
//   D. At a desk, the Messiah's No. 4 from just before its altos come in alone (12.9 s; the other parts at 16.7 s, then
//      each resting at its own times): the parts' faces differ, so each singer's face is its own part's and not one
//      clock shared by all, and a rest shows the music face (the orchestrator's test runner on NSWP 1512: in the first
//      carol all twelve move as one and never rest in 20 s). The hall begins at No. 4 as it does when the works before
//      it are not there (answered "not here", as trials/cathedral-choir-slow-link.mjs does).
//
// Each Docent's eye is read in the page through three.js's own devtools hook (the scenes it announces), so the hall
// needs nothing added for it.
//
// Sealed: no name resolves; nothing but the hall's build is answered; relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-choir-faces.mjs
//   WAYS=desk, WAYS=headset or WAYS=parts runs one of B, C and D (all three if not said).
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const ORDER = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8")).music;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
/** How long the faces are watched, in seconds of the first work. */
const WATCH = 20;
/** The faces singing shows (`VOWEL_FACES`): each vowel's stand-in, and the music face between phrases. */
const SINGING = ["shouting", "surprised", "happy", "smile", "music"];
/** D's work, and where in it the faces are watched from (seconds of the work): just before the altos come in alone. */
const PARTS_WORK = "handel-messiah-hwv56-04-and-the-glory-of-the-lord";
const PARTS_FROM = 11;
/** Which part a singer sings, by where it stands (CATHEDRAL_STAGE: the front row S then A, the second T then B). */
const partAt = (key) => {
  const [x, z] = key.split(",").map(Number);
  if (Math.abs(z + 26.0) < 0.2) return x < 0 ? "S" : "A";
  if (Math.abs(z + 27.1) < 0.2) return x < 0 ? "T" : "B";
  return null;
};

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-choir-faces: over twelve minutes, stopped");
  process.exit(2);
}, 12 * 60 * 1000).unref();

// A. Every singer of every work served: its notes and its syllables.
const empty = [];
for (const work of ORDER) {
  const perf = JSON.parse(readFileSync(join(DIST, "music", work, "performance.json"), "utf8"));
  for (const p of perf.parts.filter((x) => (x.kind ?? "singer") === "singer")) for (const f of p.performers) if (!f.notes.length || !f.syllables.length) empty.push(`${work} ${f.id}: ${f.notes.length} notes, ${f.syllables.length} syllables`);
}
check(`A. every singer of the ${ORDER.length} works served has its notes and syllables`, empty.length === 0, empty);

// B. The faces, in the page.
const faceSet = JSON.parse(readFileSync(join(DIST, "docent", "kit", "docent-faces.json"), "utf8")).faces;
const nameOf = {};
for (const [name, f] of Object.entries(faceSet)) for (const t of f.tiles ?? []) (nameOf[t] ??= []).push(name);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** One way of being in the hall (B at a desk, C in a made-up headset): a real press, then the faces watched. */
async function watch(way) {
  const L = way === "headset" ? "C. in a made-up headset:" : way === "parts" ? "D. the Messiah's No. 4 at a desk:" : "B.";
  const before = way === "parts" ? ORDER.slice(0, ORDER.indexOf(PARTS_WORK)) : [];
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__facesSession = await ask(...a));`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) return route.abort();
    if (before.some((w) => url.pathname.startsWith(`/music/${w}/`))) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  // three.js announces each scene it makes to a devtools hook, where there is one: the trial's, here.
  await page.addInitScript(() => {
    const hook = new EventTarget();
    window.__facesScenes = [];
    hook.addEventListener("observe", (e) => e.detail?.isScene && window.__facesScenes.push(e.detail));
    window.__THREE_DEVTOOLS__ = hook;
  });
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${SITE}/`, { timeout: 180000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
  if (way === "headset") {
    // The menu's Enter VR, pressed with the mouse as a visitor presses it: the session starts, and with that press the
    // browser lets sound start, and the hall's own music with it.
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 15000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check(`${L} a real press on Enter VR starts a session`, !!presenting, await ev(() => window.__nswpTest.state.xr));
  } else {
    // A real press on the floor ahead: the browser lets sound start, and the hall's own music with it.
    await page.mouse.click(300, 470);
  }
  const singing = await until(() => ev((from) => { const c = window.__nswpTest.state.choir; return c?.singing && c.at > from ? c : null; }, way === "parts" ? PARTS_FROM : 1), 120000);
  check(`${L} the first work sings`, !!singing, singing);
  // Each Docent's eye (its 24-dot screen, one material shared by its three levels of detail), by where it stands.
  const seen = new Map();
  /** Every read, with the work's own time: D's parts are compared read by read. */
  const timeline = [];
  let samples = 0;
  const f0 = await ev(() => window.__nswpTest.framesDrawn());
  const at0 = singing?.at ?? null;
  const end = Date.now() + WATCH * 1000;
  // Read in the page itself and handed over once at the end: a scripted read from outside waits for the page between its
  // frames (seconds each in a made-up headset, which draws in software), so it would see a few faces where the page
  // showed many. Every 150 ms at a desk; in a headset also every frame of the session (its timers hardly run there).
  if (singing) {
    await ev(() => {
      window.__facesSeen = [];
      const read = () => {
        const out = {};
        for (const scene of window.__facesScenes) scene.traverse((o) => {
          const led = o.isMesh && !Array.isArray(o.material) ? o.material.userData?.led : null;
          if (!led || led.ledGrid.value.x !== 24) return;
          const p = o.getWorldPosition(new o.position.constructor());
          out[`${p.x.toFixed(1)},${p.z.toFixed(1)}`] = led.ledTile.value;
        });
        window.__facesSeen.push({ t: window.__nswpTest.state.choir?.at ?? null, eyes: out });
      };
      window.__facesEvery = setInterval(read, 150);
      const session = window.__facesSession;
      if (session) {
        const frame = () => {
          if (!window.__facesEvery) return;
          read();
          session.requestAnimationFrame(frame);
        };
        session.requestAnimationFrame(frame);
      }
    });
    await page.waitForTimeout(Math.max(0, end - Date.now()));
    for (const { t, eyes } of await ev(() => (clearInterval(window.__facesEvery), (window.__facesEvery = 0), window.__facesSeen))) {
      timeline.push({ t, eyes });
      for (const [at, tile] of Object.entries(eyes)) {
        const s = seen.get(at) ?? { tiles: [], changes: 0 };
        if (s.tiles.length && s.tiles.at(-1) !== tile) s.changes++;
        s.tiles.push(tile);
        seen.set(at, s);
      }
      samples++;
    }
  }
  const choir = await ev(() => window.__nswpTest.state.choir);
  // How much was seen: the eyes read, the frames the page drew and how far the work went, in the same ${WATCH} s.
  results[`${L} watched`] = { samples, frames: (await ev(() => window.__nswpTest.framesDrawn())) - f0, workFrom: at0, workTo: choir?.at ?? null };
  const faces = [...seen].map(([at, s]) => ({ at, changes: s.changes, faces: [...new Set(s.tiles)].map((t) => (nameOf[t] ?? [`tile ${t}`]).join("/")) }));
  results[`${L} each Docent's faces over ${WATCH} s of ${choir?.work}`] = faces.map((f) => `${f.at}: ${f.changes} changes, ${f.faces.join(" ")}`);
  if (way === "parts") {
    check(`${L} the hall begins at No. 4`, choir?.work === PARTS_WORK, choir?.work);
    // One singer of each part, the first of it by where it stands, read by read.
    const one = {};
    for (const key of [...seen.keys()].sort()) { const part = partAt(key); if (part && !one[part]) one[part] = key; }
    const pairs = [];
    for (const [a, b] of [["S", "A"], ["S", "T"], ["S", "B"], ["A", "T"], ["A", "B"], ["T", "B"]]) {
      if (!one[a] || !one[b]) continue;
      const apart = timeline.filter((r) => r.eyes[one[a]] !== undefined && r.eyes[one[a]] !== r.eyes[one[b]]);
      pairs.push({ parts: `${a}/${b}`, readsApart: apart.length, firstAt: apart[0]?.t ?? null });
    }
    results[`${L} the parts' faces, read by read`] = { reads: timeline.length, pairs };
    check(`${L} two parts' face timelines differ (in 5 reads or more): each singer's face is its own part's, not a shared clock`, pairs.some((p) => p.readsApart >= 5), pairs);
    const musicTiles = new Set(Object.entries(nameOf).filter(([, n]) => n.includes("music")).map(([t]) => Number(t)));
    const rested = [];
    for (const r of timeline) for (const [key, tile] of Object.entries(r.eyes)) if (partAt(key) && musicTiles.has(tile)) rested.push({ part: partAt(key), at: r.t });
    const restedBy = {};
    for (const x of rested) restedBy[x.part] ??= x.at;
    results[`${L} the music face (a rest), first seen in each part at (seconds of the work)`] = restedBy;
    check(`${L} a rest shows the music face`, rested.length > 0, restedBy);
  } else {
  // The singers: those whose faces move with the music; a choir of twelve.
  const following = faces.filter((f) => f.changes >= 3 && f.faces.filter((n) => SINGING.some((s) => n.split("/").includes(s))).length >= 2);
  check(`${L} twelve singers' faces follow their singing: three changes or more in ${WATCH} s, through two or more of the singing faces`, following.length >= 12, { following: following.length, of: faces.length });
  }
  check(`${L} no page errors, and no shader or WebGL line`, errors.length === 0, errors);
  await ctx.close();
}
try {
  for (const way of (process.env.WAYS ?? "desk,headset,parts").split(",")) await watch(way);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-choir-faces: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-choir-faces: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
