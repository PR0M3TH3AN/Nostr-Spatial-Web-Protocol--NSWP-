// The kit's voice (nswp-sdk/voice; docs/backlog/dialogue-into-the-kit.md, PR 4), heard: the Tour as built, under its
// own rules, sealed. A real mouse click on its guide (the press that lets the page's sound out, with Chrome asked to
// want one) opens the conversation; the guide's first line is made by CHIMERA in the page and goes out through the
// world's own sounds, where the trial listens to what leaves for the speakers (`sounds.loudness()`, after the one
// limiter). Then the next line, said, is heard too; closing stops it.
//
// And the build, read from the folders: the Tour serves the voice's files with their licences and allows WebAssembly;
// the Grove, which doesn't switch it on, has none of them and its rules are as they were.
//
// What is real: the Tour as built, its rules, the kit, the engine, the press. Made up: no relay is reached (sealed;
// no socket is answered, so nothing presses the page but the mouse), and the made-up guide is the Tour's own.
//
//   npm run trial -- trials/voice.mjs
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { NO_ICE, ROOT as NSWP, SEALED, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const PORT = Number(process.env.VOICE_PORT ?? 8447);
const DIST = join(NSWP, "sites", "tour", "dist");
const GROVE = join(NSWP, "sites", "grove", "dist");
const ASSETS = join(NSWP, "packages", "sdk", "assets", "voice");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm", ".gz": "application/gzip", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8" };
for (const d of [DIST, GROVE]) if (!existsSync(join(d, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

setTimeout(() => {
  console.error("voice: over ten minutes, stopped: something waited with no end");
  process.exit(2);
}, 10 * 60 * 1000).unref();

// ---- The build, read from the folders.
{
  const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
  // The kit's own voice files, and the four it takes from the kit's one copy of CHIMERA (scripts/site-webassembly.mjs).
  const { VOICE_FROM_CHIMERA } = await import(join(NSWP, "scripts", "site-webassembly.mjs"));
  const CHIMERA = join(NSWP, "packages", "sdk", "assets", "chimera", "60ae9f9");
  const from = (f) => (VOICE_FROM_CHIMERA.includes(f) ? join(CHIMERA, f) : join(ASSETS, f));
  const files = [...readdirSync(ASSETS), ...VOICE_FROM_CHIMERA].sort();
  const served = existsSync(join(DIST, "voice", "kit")) ? readdirSync(join(DIST, "voice", "kit")).sort() : [];
  check("build: the Tour serves every voice file, licences beside them, byte for byte", files.join() === served.join() && files.every((f) => sha(from(f)) === sha(join(DIST, "voice", "kit", f))), { files, served });
  check("build: the Grove, which doesn't switch it on, has none of them", !existsSync(join(GROVE, "voice")), readdirSync(GROVE));
  const csp = (dist) => {
    const h = siteRules(dist)("/");
    return h[Object.keys(h).find((k) => k.toLowerCase() === "content-security-policy")] ?? "";
  };
  const tour = csp(DIST);
  const grove = csp(GROVE);
  check("build: the Tour's rules allow WebAssembly and nothing more ('unsafe-eval' still refused)", /script-src 'self' 'wasm-unsafe-eval'(;|$)/.test(tour) && !/'unsafe-eval'/.test(tour), tour);
  check("build: the Grove's rules don't", /script-src 'self'(;|$)/.test(grove) && !/wasm/.test(grove), grove);
}

// ---- The world, served for real on this machine. Not through the browser's interception: an audio worklet's own
// fetch goes past that, straight to the network (trials/front-room-lib.mjs, 2026-11-21), and the voice is a worklet.
// The browser is sealed (SEALED): no name resolves but 127.0.0.1, so the page still reaches nothing else.
const asked = [];
const certs = mkdtempSync(join(tmpdir(), "voice-trial-"));
writeFileSync(join(certs, "names.cnf"), `[req]\ndistinguished_name=n\n[n]\n[x]\nsubjectAltName=IP:127.0.0.1\n`);
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(certs, "key.pem"), "-out", join(certs, "cert.pem"), "-days", "1", "-subj", "/CN=voice-trial", "-config", join(certs, "names.cnf"), "-extensions", "x"], { stdio: "ignore" });
const spki = execFileSync("sh", ["-c", `openssl x509 -in "${join(certs, "cert.pem")}" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`]).toString().trim();
const server = createServer({ cert: readFileSync(join(certs, "cert.pem")), key: readFileSync(join(certs, "key.pem")) }, (req, res) => {
  const url = new URL(req.url ?? "/", WORLD);
  asked.push(url.pathname);
  const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
  if (!on.startsWith(DIST) || !existsSync(on)) return void res.writeHead(404, { "content-type": "text/plain" }).end("not here");
  res.writeHead(200, { ...siteRules(DIST)(url.pathname), "content-type": TYPES[extname(on)] ?? "application/octet-stream", "cache-control": "no-cache" }).end(readFileSync(on));
});
await new Promise((ok) => server.listen(PORT, "127.0.0.1", ok));
const WORLD = `https://127.0.0.1:${server.address().port}`;
const SERVED = [`--ignore-certificate-errors-spki-list=${spki}`];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...SERVED, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=user-gesture-required"] });

try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`window.__nswpTrial = { gate: true }; ${NO_ICE}`);
  // Somebody who chose casual here: a click on the figure talks to it. A new visitor starts the intense way (2026-12-18).
  await ctx.addInitScript(() => { try { localStorage.setItem("nswp:fps", "0"); } catch { /* a page that keeps nothing */ } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) || /shader|WebGL|Content Security Policy|WebAssembly|CHIMERA/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, drawn0), 90000);

  // A world with a speaking character makes its voice with the character (its code, a few kB); the voice's files (the
  // wasm, the dictionary, the worklet) are fetched only when the first line is said.
  const unsaid = await ev(() => window.__nswpTest.voice());
  check("before anyone talks: nothing made or played, and none of the voice's files asked for", (unsaid === null || (unsaid.made === 0 && unsaid.played === 0)) && !asked.some((p) => p.startsWith("/voice/")), { status: unsaid, asked: asked.filter((p) => p.startsWith("/voice/")) });

  // Near the guide, facing it: 1.6 m east of it, turned a quarter to the left of -Z (to face west, where it stands).
  await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    window.__cam = () => {
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      return cam;
    };
    window.__who = top.getObjectByName("tour-guide");
    const g = window.__who.getWorldPosition(window.__who.position.clone());
    window.__nswpTest.face(90, -5);
    window.__nswpTest.teleport(g.x + 1.6, g.z);
  });
  await page.waitForTimeout(800);
  const onScreen = (p) => ev((p) => {
    const cam = window.__cam();
    const s = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    return { x: ((s.x + 1) / 2) * innerWidth, y: ((1 - s.y) / 2) * innerHeight, ahead: s.z < 1 };
  }, p);
  const figure = await ev(() => { const p = window.__who.getWorldPosition(window.__who.position.clone()); return [p.x, p.y + 1.1, p.z]; });
  const f = await onScreen(figure);
  check("the guide is in view", f.ahead && f.x > 0 && f.x < 1100 && f.y > 0 && f.y < 700, f);
  const talk = () => ev(() => window.__nswpTest.talks()[0] ?? null);

  // The press: a real click on the guide. It opens the conversation and lets the page's sound out.
  await page.mouse.move(f.x, f.y);
  await page.waitForTimeout(300);
  await page.mouse.click(f.x, f.y);
  const opened = await until(async () => ((await talk())?.open ? await talk() : null), 10000);
  check("a click on the guide opens the conversation", !!opened, await talk());

  // Heard: the engine fetched, a line made and played, and sound leaving the world's own output.
  let loudest = 0;
  const heard = await until(async () => {
    const s = await ev(() => window.__nswpTest.voice());
    const out = await ev(() => window.__nswpTest.sounds.loudness());
    loudest = Math.max(loudest, out);
    return s && s.played >= 1 && loudest > 0.01 ? { ...s, loudest } : null;
  }, 180000);
  const status = await ev(() => window.__nswpTest.voice());
  check("its first line is heard: made in the page, played, and out of the world's speakers", !!heard, { status, loudest, asked: asked.filter((p) => p.startsWith("/voice/")) });
  check("the voice's files came from the world itself", ["/voice/kit/chimera.wasm", "/voice/kit/cmudict.txt.gz", "/voice/kit/processor.js"].every((p) => asked.includes(p)), asked.filter((p) => p.startsWith("/voice/")));
  check("the sound let out by the click, not before", status?.sound === "running", status);

  // The next line: the first answer said by a click on it, then heard too.
  const before = status?.played ?? 0;
  const line0 = await ev(() => window.__nswpTest.talkLine(0, 0));
  if (line0) {
    const l = await onScreen(line0);
    await page.mouse.click(l.x, l.y);
  }
  const next = await until(async () => {
    const s = await ev(() => window.__nswpTest.voice());
    return s && s.played > before ? s : null;
  }, 120000);
  check("the next line, chosen by a click, is heard too", !!next, { line0, now: await ev(() => window.__nswpTest.voice()), talk: await talk() });

  // Escape closes it (a casual desk), and what was being said stops.
  await page.keyboard.press("Escape");
  await until(async () => !(await talk())?.open, 5000);
  await page.waitForTimeout(1200);
  const quiet = await ev(() => window.__nswpTest.sounds.loudness());
  results["after closing, the loudness out"] = quiet;

  check("no page errors, no refused WebAssembly, nothing of CHIMERA failing", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`voice: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("voice: all passed");
