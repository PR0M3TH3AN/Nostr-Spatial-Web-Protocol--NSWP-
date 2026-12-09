// A door's light in its picture's colour, in another engine (docs/backlog/game-worlds-kit-gaps.md, item 8): the Godot
// example's Gallery door asks the kit's script for its light with the Gallery's soft 360° picture, as the Foundry serves
// it, and eases to the colour it is told.
//
//   npm run build && npm run build:godot && npm run trial -- trials/engines-glow.mjs
//
// Checks:
//   - the script fetched the Gallery's picture from the Foundry's own /previews/, once, and nothing from anywhere else;
//   - the engine was told one `glow` for the Gallery door, `#rrggbb`, with the kit's 0.6 s fade (Motion is on), and
//     never a picture;
//   - Godot's Gallery door lit in that colour (to within one step a channel), not the world's own accent;
//   - no script errors and no page errors.
// A picture of the two doors goes to SHOTS (never committed).
//
// What is real: the kit's script, the add-on, Godot's export of the example, a real Chrome. Made up: the relays (this
// script's, which answer with nothing), and the visitor's arrival. Godot's two audio worklets come from the local sites
// service at the Foundry's own port, so that service has to be up. Every other name resolves nowhere.
//
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const LIMIT_MS = 6 * 60 * 1000;
setTimeout(() => {
  console.error("engines-glow: out of time");
  process.exit(2);
}, LIMIT_MS).unref();

const GODOT_DIST = join(NSWP, "engines", "godot", "dist");
const GALLERY_PICTURE = /const GALLERY_PICTURE := "([0-9a-f]{64})"/.exec(readFileSync(join(NSWP, "engines", "godot", "example", "main.gd"), "utf8"))?.[1];
if (!GALLERY_PICTURE) throw new Error("main.gd names no GALLERY_PICTURE");
if (!existsSync(join(GODOT_DIST, "previews", `${GALLERY_PICTURE}.webp`))) throw new Error("Export the Godot example first: npm run build:godot");
const FOUNDRY = `https://${HOST}:${process.env.FOUNDRY_PORT ?? 4309}`;
const ACCENT = "3df5a0";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".css": "text/css", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const shots = join(SHOTS, "engines-glow");
mkdirSync(shots, { recursive: true });

const results = {};
const seen = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`engines-glow: failed: ${name}: ${JSON.stringify(got ?? null).slice(0, 900)}`));
};

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const key = crypto.getRandomValues(new Uint8Array(32));
const session = crypto.getRandomValues(new Uint8Array(32));
const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(session), origin: `${FOUNDRY}/`, createdAt: Math.floor(Date.now() / 1000), name: "Ben" }), key);
const arrival = { airlock: "https://client.example/airlock/", pass, sessionKey: hex(session) };

// Sealed: every name but the Foundry's resolves nowhere (its audio worklets are not routed, so come from the service).
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ${HOST}`] });
const fetched = [];
const elsewhere = new Set();
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 600 } });
  // Relays that answer with nothing: the room is not what this is about.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      try {
        const m = JSON.parse(String(raw));
        if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
        else if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1]?.id, true, ""]));
      } catch {}
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== FOUNDRY) {
      elsewhere.add(`${url.origin}${url.pathname}`);
      return route.abort();
    }
    fetched.push(url.pathname);
    const p = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(GODOT_DIST, p));
    if (!on.startsWith(GODOT_DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(GODOT_DIST)(url.pathname), body: readFileSync(on) });
  });
  // Every event the engine is handed, kept as it is handed: the script's `NSWP` is wrapped as it is made.
  await ctx.addInitScript(() => {
    window.__told = [];
    let held;
    Object.defineProperty(window, "NSWP", {
      configurable: true,
      get: () => held,
      set: (v) => {
        // The script's exports are getters, so the wrapping is a proxy round them, which the engine is handed instead.
        const events = (...a) => {
          const out = v.events(...a);
          try {
            for (const e of JSON.parse(out)) window.__told.push(e);
          } catch {}
          return out;
        };
        held = v && typeof v === "object" ? new Proxy(v, { get: (t, k) => (k === "events" ? events : t[k]) }) : v;
      },
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => {
    if (/SCRIPT ERROR|Parse Error|shader/i.test(m.text()) && (m.type() === "error" || /SCRIPT ERROR/.test(m.text()))) errors.push(m.text().slice(0, 300));
  });
  await page.goto(core.buildArrivalUrl(`${FOUNDRY}/`, { entry: "main-entrance", ...arrival }), { timeout: 180000, waitUntil: "domcontentloaded" });
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(250);
    }
  };
  const report = () => ev(() => JSON.parse(window.nswpExample ?? "{}"));
  if (!(await until(async () => (await report()).ready === true, 240000))) throw new Error("The Godot example never came up. Is the local sites service up? Godot's audio worklets come from it.");

  const glows = await until(async () => {
    const told = await ev(() => window.__told.filter((e) => e?.type === "glow"));
    return told.length ? told : null;
  }, 30000);
  seen["the glow events the engine was handed"] = glows;
  const glow = glows?.[0];
  check("the engine was told one glow for the Gallery door, #rrggbb, with the kit's 0.6 s fade, and never a picture", glows?.length === 1 && /^[0-9]+$/.test(glow.id) && /^#[0-9a-f]{6}$/.test(glow.glow) && glow.fade === 0.6 && Object.keys(glow).sort().join() === "fade,glow,id,type", glows);

  // Eased over 0.6 s: a second is past it.
  await page.waitForTimeout(1200);
  const r = await report();
  seen["the Gallery door's light in Godot"] = r.door_glow;
  const channels = (h) => [0, 2, 4].map((i) => parseInt(String(h).replace("#", "").slice(i, i + 2), 16));
  const told = glow ? channels(glow.glow) : [];
  const lit = channels(r.door_glow);
  check("Godot's Gallery door lit in the colour it was told, not the world's accent", glow && told.every((c, i) => Math.abs(c - lit[i]) <= 1) && r.door_glow !== ACCENT, { told: glow?.glow, lit: r.door_glow, accent: ACCENT });
  check("kit() says the door's light's strength and fade", r.kit?.doorGlowStrength === 1.8 && r.kit?.doorGlowFade === 0.6, { strength: r.kit?.doorGlowStrength, fade: r.kit?.doorGlowFade });

  const pictures = fetched.filter((f) => f.startsWith("/previews/"));
  seen["pictures fetched"] = pictures;
  seen["asked of anywhere else, and refused"] = [...elsewhere];
  check("the Gallery's picture came from the Foundry's own /previews/, once", pictures.length === 1 && pictures[0] === `/previews/${GALLERY_PICTURE}.webp`, pictures);
  check("nothing was asked of anywhere else for the door's light", [...elsewhere].every((u) => !/previews|\.webp/i.test(u)), [...elsewhere]);
  await page.screenshot({ path: join(shots, "doors.png") });
  seen.picture = join(shots, "doors.png");
  check("no page or script errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, seen }, null, 1));
if (fail.length) {
  console.error(`engines-glow: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`engines-glow: ${Object.keys(results).length} checks, all as expected`);
