// A world's own body holding and firing the dart blaster, run by the visitor's own page (docs/plans/games-with-items.md,
// step 5), walked in a scripted Chrome. A Docent stood four metres ahead of the visitor, as a game's code would stand
// one (`play.bodyHolds`), holds the blaster as it would be signed again (five darts, a 1.4 s reload, its muzzle); the
// world's code has it fire (`play.sendFor`). Does it fire from the muzzle in its hand, by the note, counting its darts
// and reloading by itself, reach the visitor, and is it reached by the visitor's own darts in turn, on its head or its
// body? Seen from where the visitor stands.
//
// What is real: this checkout's Grove (sites/grove/dist; `npm run build` first), the kit's play, items and Docent in
// it, the blaster's model, sounds and new script from sites/items.
//
// What is a stand-in: the blaster's note is signed by a key made for the run, never the publisher's; every relay is
// this script; the body is stood by the world's test hook (`body`), and fires by another (`sendFor`), as a game's own
// code would call them. Nothing leaves this machine; nothing on disk is changed but the pictures.
//
//   npm run trial -- trials/body-fires.mjs
import { SEALED, ROOT as NSWP, HOST, SHOTS, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { existsSync, mkdirSync, readFileSync } = await import("node:fs");
const { extname, join, normalize } = await import("node:path");

const WORLD = `https://${HOST}:4399`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const standIn = new Uint8Array(createHash("sha256").update("body-fires stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const r = {};
const bad = [];
const want = (name, got, expected) => {
  r[name] = got;
  if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`);
};

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
const rules = (JSON.parse(readFileSync(join(DIST, "vercel.json"), "utf8")).headers ?? []).map((rule) => ({ fits: new RegExp(`^${rule.source}$`), headers: Object.fromEntries(rule.headers.filter((h) => !/strict-transport|cache-control/i.test(h.key)).map((h) => [h.key, h.value])) }));
const headersFor = (path) => Object.assign({}, ...rules.filter((rule) => rule.fits.test(path)).map((rule) => rule.headers));
const serve = (route, url) => {
  const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  const on = normalize(join(DIST, path));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...headersFor(url.pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const refused = new Set();
const errors = [];
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
await ctx.addInitScript(() => {
  window.__nswpTrial = { gate: true };
});
await ctx.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin === WORLD || (url.origin === REAL && url.pathname.startsWith("/items/"))) return serve(route, url);
  refused.add(url.origin);
  return route.abort();
});
// Every relay: what it was given, and the blaster's description; kept as a relay keeps them, so a room can be joined.
const kept = [BLASTER];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
  ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") {
      const e = m[1];
      if (!(e.kind >= 20000 && e.kind < 30000)) kept.push(e);
      ws.send(JSON.stringify(["OK", e.id, true, ""]));
      for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
    } else if (m[0] === "REQ") {
      const filters = m.slice(2);
      for (const e of kept) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
      subs.add({ ws, id: m[1], filters });
    } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }),
);
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
// A shader that fails to compile is said only on the console: the body would then not be drawn at all.
const shaderErrors = [];
page.on("console", (m) => { if (/Shader Error|program not valid/.test(m.text())) shaderErrors.push(m.text().replace(/\s+/g, " ").slice(0, 200)); });
const until = async (fn, ms = 60000, every = 200) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const g = await fn(); if (g) return g; } catch { /* not yet */ }
    await page.waitForTimeout(every);
  }
  return null;
};
const ev = (fn, arg) => page.evaluate(fn, arg);
const play = () => ev(() => window.__nswpTest.play());
await page.goto(`${WORLD}/`, { timeout: 180000 });
await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
// In a room, so this visitor has a key of their own to be reached by.
await ev(JOIN_ROOM);
const me = await until(() => ev(() => window.__nswpTest.selfKey()), 30000);
want("in a room, with a key of their own", typeof me === "string" && me.length === 64, true);
const out = join(SHOTS, "body-fires");
mkdirSync(out, { recursive: true });
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });

// ---- The body: four metres ahead of the visitor, a little to the right, facing them, the blaster in its hand.
// Back from where a visitor arrives, so the body stands on open ground before the fountain, not in it.
const [sx, sz] = await ev(() => window.__nswpTest.where());
await ev(([x, z]) => window.__nswpTest.teleport(x, z), [sx, sz + 3.5]);
await page.waitForTimeout(300);
const [ax, az] = await ev(() => window.__nswpTest.where());
await ev(() => window.__nswpTest.face(0, -4));
const BX = ax + 0.5;
const BZ = az - 4;
const stood = await ev(([c, x, z]) => window.__nswpTest.body("guard-1", [x, z], 180, c), [COORD, BX, BZ]);
want("the body stood, holding the blaster", stood, { ok: true, said: "" });
const bodies = () => play().then((p) => p.bodies);
want("its five darts, loaded", await bodies(), [{ id: "guard-1", item: COORD, left: 5, reloading: false }]);
await page.waitForTimeout(2500);
// Close, a metre and a half before it: the body drawn whole, the blaster in its hand.
await ev(([x, z]) => window.__nswpTest.teleport(x, z), [BX, BZ + 1.6]);
await page.waitForTimeout(600);
await shot("0-close");
await ev(([x, z]) => window.__nswpTest.teleport(x, z), [ax, az]);
await page.waitForTimeout(300);
await shot("1-holding");

// ---- It fires at the visitor's middle: from its muzzle, by the note (40 m/s), reaching them; nothing said to the room.
const healthBefore = (await play()).health.value;
const fired = await ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 1.1, z]), [ax, az]);
want("it fired", fired, true);
await page.waitForTimeout(40);
await shot("2-fired");
const reached = await until(async () => { const p = await play(); return p.health.value < healthBefore ? p : null; }, 5000, 50);
want("the dart reached the visitor (health down one)", reached ? healthBefore - reached.health.value : 0, 1);
const onMe = (reached?.landings ?? []).filter((l) => l.by === "guard-1" && l.on === me).map((l) => [l.how, l.part === null ? "?" : "a part"]);
r.landingsOnMe = reached?.landings?.filter((l) => l.by === "guard-1");
want("told it landed on the visitor, by guard-1, as they decided", onMe.length > 0 && onMe.every(([how]) => how === "said"), true);
want("one loaded fewer", (await bodies())[0].left, 4);
await page.waitForTimeout(300);
await shot("3-reached");

// ---- Seen from the side, three metres off: it fires across, at the ground well to the visitor's left.
await ev(([x, z]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(90, -8)), [BX + 3, BZ + 0.4]);
await page.waitForTimeout(800);
await ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 0, z]), [BX - 0.6, BZ + 8]);
await page.waitForTimeout(30);
await shot("3b-fired-seen-from-the-side");
await page.waitForTimeout(400);
await shot("3c-the-dart-landed");
await ev(([x, z]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(0, -4)), [ax, az]);
await page.waitForTimeout(300);

// ---- Three more, at the ground beside the visitor, then its reload, by itself; none while it reloads.
for (let i = 0; i < 3; i++) {
  await ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 0, z]), [ax + 1.2 + i * 0.25, az - 0.5]);
  await page.waitForTimeout(120);
}
want("empty after five, reloading by itself", await bodies().then((b) => [b[0].left, b[0].reloading]), [0, true]);
want("none sent while it reloads", await ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 0, z]), [ax + 1, az - 0.5]), false);
await page.waitForTimeout(300);
await shot("4-darts-on-the-ground-reloading");
const reloaded = await until(async () => { const b = await bodies(); return b[0].left === 5 && !b[0].reloading ? b : null; }, 5000);
want("full again after its 1.4 s reload", !!reloaded, true);

// ---- The visitor takes a blaster too, and fires at the body's head and then its middle: this page decides, flown.
const first = await ev((c) => window.__nswpTest.hold(c), COORD);
const second = first.ok ? first : await ev((c) => window.__nswpTest.hold(c), COORD);
want("the visitor holds a blaster too", second.ok, true);
await until(async () => (await play())?.script === "running", 20000);
await page.waitForTimeout(1500);
// Aiming at a point at the body's depth. A dart leaves the muzzle, low and to the right of the view, toward a point 18 m
// out along it (the kit's aim, as before this step), so at four metres it passes a little low and right of where the
// view looks: the visitor sets their aim by where each lands, as a player would, up to four darts for its head.
const aimAt = async (x, y) => {
  const yaw = (Math.atan2(-(x - ax), -(BZ - az)) * 180) / Math.PI;
  const pitch = (Math.atan2(y - 1.6, Math.hypot(x - ax, BZ - az)) * 180) / Math.PI;
  await ev(([a, p]) => window.__nswpTest.face(a, p), [yaw, pitch]);
  await page.waitForTimeout(400);
};
const onBody = async () => (await play()).landings.filter((x) => x.on === "guard-1");
const fireAt = async (x, y) => {
  const before = (await onBody()).length;
  await aimAt(x, y);
  await ev(() => window.__nswpTest.itemUse());
  const got = await until(async () => { const l = await onBody(); return l.length > before ? l[l.length - 1] : null; }, 4000, 50);
  await page.waitForTimeout(250);
  return got;
};
// The middle of its head: a little above and behind its eyes.
const HEAD_Y = 1.64;
let off = [0, 0];
const tries = [];
let head = null;
await aimAt(BX, HEAD_Y);
await shot("5-aiming-at-its-head");
for (let i = 0; i < 4 && !head; i++) {
  const got = await fireAt(BX + off[0], HEAD_Y + off[1]);
  tries.push(got && { part: got.part, at: got.at.map((n) => Math.round(n * 100) / 100) });
  if (!got) continue;
  if (got.part === "head") head = got;
  else off = [off[0] + BX - got.at[0], off[1] + HEAD_Y - got.at[1]];
}
r.aimTries = tries;
await shot("6-its-head-reached");
const middle = await fireAt(BX + off[0], 1.0 + off[1]);
r.landingsOnTheBody = await onBody();
want("the body reached by the visitor's darts, flown, on its head and then its body", [head, middle].map((l) => l && [l.by === me, l.how, l.part]), [[true, "flown", "head"], [true, "flown", "body"]]);
await shot("7-its-body-reached");

r.play = await play();
r.refused = [...refused];
r.errors = errors;
want("every shader compiled (the body drawn, not only what it holds)", shaderErrors, []);
if (errors.length) bad.push(`page errors: ${errors.join(" | ")}`);
console.log(JSON.stringify(r, null, 1));
await browser.close();
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: a world's own body, run by the visitor's page, holds and fires the blaster by its note, counts and reloads, reaches the visitor, and is reached on its head and body.");
