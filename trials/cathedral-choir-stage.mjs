// The Cathedral's choir on its stage (sites/cathedral/src/choir.ts): this checkout's Cathedral as built, under its built
// rules, with a work's files the trial serves at music/hymns-doxology-old-hundredth/ (a made-up four-part hymn of four
// singers' lines in each of S, A, T, B, three singers a part: the archive's own files are not in the hall yet). At a
// desk, after a real click (a browser starts no sound before one): twelve Docents stand on the hall's marks, the choir
// sings by the wall clock, every voice is the kit's stand-in (the engine's files aren't served, and the page's rules
// refuse WebAssembly), the board says so, and the hall's own music is held back while it sings. Pictures from the
// front pew and the back of the nave at a desk, on a phone-sized screen and in a made-up headset.
// Sealed: no name resolves; nothing but the hall's build and the trial's work is answered.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-choir-stage.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const WORK = "hymns-doxology-old-hundredth";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

/** A made-up four-part hymn line: eight syllables, a chord a syllable, three singers to a part. Only for this trial. */
const words = ["Praise", "God", "from", "whom", "all", "bless", "ings", "flow"];
const vowels = ["e", "a", "o", "u", "a", "e", "i", "o"];
const lines = { S: [67, 67, 66, 64, 62, 67, 69, 71], A: [62, 62, 62, 59, 59, 62, 62, 62], T: [59, 59, 57, 55, 55, 59, 57, 55], B: [43, 43, 50, 52, 55, 52, 50, 43] };
const SOUND = { S: "soprano", A: "alto", T: "tenor", B: "bass" };
const performance = {
  format: "nswp-performance/0.1",
  work: { id: WORK, title: "A trial's hymn", composer: "", credits: [{ role: "music", title: "made up for this trial", license: "public domain" }] },
  seconds: 10,
  timeline: { beatsPerBar: 4, barStarts: [0, 4, 8], tempo: [[0, 0, 1]] },
  parts: Object.entries(lines).map(([part, midi], p) => ({
    id: part,
    label: part,
    kind: "singer",
    sound: SOUND[part],
    performers: [1, 2, 3].map((n) => ({
      id: `${part}${n}`,
      seed: 1000 * (p + 1) + n,
      notes: midi.map((m, i) => [0.5 + i, 0.9, m]),
      syllables: words.map((w, i) => ({ text: w, vowel: vowels[i], start: 0.5 + i, end: 1.4 + i, wordEnd: w !== "bless", phraseEnd: i === 7, stress: i % 2 ? 0 : 1 })),
    })),
  })),
};

const results = {};
const fail = [];
const asked = new Set();
const shots = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-choir-stage: over eight minutes, stopped");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
async function open(way) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
  if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) {
      asked.add(url.origin);
      return route.abort();
    }
    if (url.pathname === `/music/${WORK}/performance.json`) return route.fulfill({ status: 200, contentType: "application/json", headers: siteRules(DIST)(url.pathname), body: JSON.stringify(performance) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const warned = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) errors.push(m.text().slice(0, 200));
    if (/Cathedral/.test(m.text())) warned.push(m.text().slice(0, 200));
  });
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(200); } };
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(`${SITE}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  const look = async (name, at, yaw, pitch = 0) => {
    if (at) await ev(([x, z]) => window.__nswpTest.teleport(x, z), at);
    await ev(([y, p]) => window.__nswpTest.face(y, p), [yaw, pitch]);
    const d = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 8, d), 30000);
    const path = join(SHOTS, `cathedral-choir-${way}-${name}.png`);
    await page.screenshot({ path });
    shots.push(path);
  };
  return { ctx, page, errors, warned, until, ev, look };
}

try {
  // ---- A desk: the checks, and pictures.
  {
    const { ctx, page, errors, warned, until, ev, look } = await open("desk");
    // A real click on the floor ahead: the browser lets sound start, and the hall's own music with it.
    await page.mouse.click(300, 470);
    const stood = await until(() => ev(() => { const s = window.__nswpTest.state.choir; return s && s.total ? s : null; }), 60000);
    check("desk: the choir stands, twelve singers of the work", stood?.total === 12, stood);
    // It sings by the wall clock: within one programme's length (the work, and its rest).
    const sang = await until(() => ev(() => (window.__nswpTest.state.choir?.singing ? window.__nswpTest.state.choir : null)), 45000);
    check("desk: the choir sings by the clock", !!sang, await ev(() => window.__nswpTest.state.choir));
    check("desk: every voice is the stand-in here (the engine's files aren't served), and it says so", !!sang && sang.ready === 0 && (await until(() => ev(() => window.__nswpTest.state.choir?.made === "cannot"), 30000)) && warned.some((w) => /stand-in voices/.test(w)), { choir: await ev(() => window.__nswpTest.state.choir), warned });
    // Where its Docents stand: on the hall's marks, two rows of six.
    const feet = await ev(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      const choir = top.getObjectByName("cathedral-choir");
      if (!choir) return null;
      choir.updateMatrixWorld(true);
      const out = [];
      choir.traverse((o) => { if (o.name === "docent") { const p = o.getWorldPosition(o.position.clone()); out.push([Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(p.z * 100) / 100]); } });
      return out;
    });
    results["desk: where the singers stand"] = feet;
    check("desk: twelve Docents on the risers, six in each row, each on its mark", !!feet && feet.length === 12 && feet.filter((f) => Math.abs(f[2] + 24.9) < 0.1 && Math.abs(f[1] - 0.3) < 0.02).length === 6 && feet.filter((f) => Math.abs(f[2] + 26.0) < 0.1 && Math.abs(f[1] - 0.6) < 0.02).length === 6, feet);
    await look("1-front-pew", [-1.83, 15.6], 0, 2);
    await look("2-before-the-stage", [0, -10], 0, 6);
    await look("3-from-the-back", [0, 22], 0, 2);
    check("desk: no page errors, and no shader or WebGL line", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone-sized screen and a made-up headset: pictures.
  for (const way of ["phone", "headset"]) {
    const { ctx, page, errors, until, ev, look } = await open(way);
    if (way === "headset") {
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
      await until(() => enter.isVisible(), 10000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)));
    } else await page.touchscreen.tap(195, 600);
    await until(() => ev(() => window.__nswpTest.state.choir?.total), 60000);
    await page.waitForTimeout(3000);
    await look("2-before-the-stage", [0, -10], 0, 6);
    await look("1-front-pew", [-1.83, 15.6], 0, 2);
    check(`${way}: no page errors, and no shader or WebGL line`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, askedElsewhere: [...asked], shots }, null, 1));
if (fail.length) {
  console.error(`cathedral-choir-stage: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("cathedral-choir-stage: as expected");
