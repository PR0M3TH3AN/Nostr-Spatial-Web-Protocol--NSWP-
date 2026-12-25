// A message the visitor needs to read is never over what they hold (docs/backlog/hands-everywhere-and-hand-swap.md,
// follow-up 6; the orchestrator, 2026-12-09: "the thing stays put and the lines stand on the right while something is
// held in the left, mirrored, still above Fire and Reload"). This checkout's build of the Grove, sealed, with a made-up
// bag of the starter items (`__nswpTrial.has`):
//
// - At a desk and on a phone: the dart blaster held, swapped into the left hand. A line is said: it stands on the
//   right, and nowhere over the blaster as drawn (`heldOnView`). The blaster didn't move for it. A chat line comes as
//   well: it stands above the said line, never under it. On the phone, the said line is above Fire and Reload.
// - On the phone, with three lines: they stand above the ring in the middle, where a dart goes, and never on it.
// - Swapped back to the right: the lines are on the left again, as before.
// - In the stand-in client (trials/stand-in-client/main.ts, the kit's portBelow and mountMenu, as BitPortal's shell
//   has them) over the Grove: the world held in the left, the client's own lines stand on the right.
// Pictures go to SHOTS.
//
//   npm run build && npm run trial -- trials/says-clear-of-a-left-hold.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

setTimeout(() => {
  console.error("says-clear: out of time (5 minutes)");
  process.exit(2);
}, 300_000).unref();

const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const WORLD = `https://${HOST}:4396`;
const CLIENT = `https://${HOST}:4397`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary", ".css": "text/css", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const shots = join(SHOTS, "says-clear");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`says-clear: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const ITEMS_DIR = join(NSWP, "sites", "items");
const itemEvents = readdirSync(ITEMS_DIR).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(ITEMS_DIR, f), "utf8")));
const coordOf = (e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`;
const BLASTER = coordOf(itemEvents.find((e) => e.tags.some((t) => t[0] === "d" && t[1] === "dart-blaster")));
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;
const rules = siteRules(DIST, { "https://portal.bitblocks.network": CLIENT });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (where, o = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(o.phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript(([world, has]) => { if (location.origin === world) window.__nswpTrial = { has }; }, [WORLD, itemEvents.map(coordOf)]);
  // A relay that has the six starter items and nothing else.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "REQ") {
        for (const e of itemEvents) if (m.slice(2).some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
      } else if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
    }),
  );
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return fulfill(route, { status: 200, contentType: url.pathname === "/app.js" ? TYPES[".js"] : TYPES[".html"], body: url.pathname === "/app.js" ? clientJs : clientPage });
    // The starter items' own files (their models, sounds and scripts), from sites/items/models.
    if (url.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.(glb|ogg|js)$/.test(url.pathname)) {
      const file = join(ITEMS_DIR, "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)], headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    // The Grove's own asks of its signer's frame and its room's ICE servers are refused: it comes up alone.
    if (url.origin === "https://bitlogin.network" || url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return route.abort();
    if (url.origin !== WORLD) return elsewhere.add(`${url.origin}${url.pathname}`), route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(`${where}: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused to (load|execute|frame)/i.test(m.text())) errs.push(`${where}: ${m.text().slice(0, 300)}`); });
  await page.goto(o.client ? `${CLIENT}/` : `${WORLD}/`, { timeout: 60000 });
  const world = () => (o.client ? page.frames().find((f) => f.url().startsWith(WORLD)) : page.mainFrame());
  for (let i = 0; i < 200; i++) {
    if (await world()?.evaluate(() => window.__nswpTest?.crossing?.() === "none" && window.__nswpTest?.state?.ready === true).catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  return { page, ctx, errs, elsewhere, world };
};
const until = async (page, ask, ms = 30000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await page.waitForTimeout(250);
  }
};
const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** The lines said, and the chat's, where they stand in the page whose HUD `hud` names. */
const linesIn = (frame, hud) => frame.evaluate((sel) => {
  const host = sel === "world" ? document.querySelector("nswp-hud") : window.__client.menu.element;
  const root = host?.shadowRoot ?? host;
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null; };
  const says = root?.querySelector(".says");
  const peek = root?.querySelector('.chat[data-state="peek"] ol');
  return { right: !!says?.classList.contains("right"), says: says && says.children.length ? box(says) : null, chat: box(peek), chatBottom: root?.querySelector(".chat")?.style.bottom ?? "", width: innerWidth };
}, hud);

try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const v = await open(where, { phone });
    const w = v.world();
    let said = await w.evaluate((item) => window.__nswpTest.hold(item), BLASTER);
    if (!said.ok) said = await w.evaluate((item) => window.__nswpTest.hold(item), BLASTER);
    await until(v.page, () => w.evaluate(() => window.__nswpTest.heldOnView()), 30000);
    await w.evaluate(() => window.__nswpTest.controls.run("item-swap-hands"));
    await v.page.waitForTimeout(1200);
    const heldAt = await w.evaluate(() => window.__nswpTest.heldOnView());
    await w.evaluate(() => window.__nswpTest.controls.say("A message to read: you are in the room, and others here can see you."));
    await w.evaluate(() => window.__nswpTest.controls.chat.add({ note: true, text: "Guest 8e39 is here." }));
    const lines = await until(v.page, async () => { const l = await linesIn(w, "world"); return l.says && l.right ? l : null; }, 5000) ?? (await linesIn(w, "world"));
    const heldThen = await w.evaluate(() => window.__nswpTest.heldOnView());
    results[`${where}: held in the left, a line said`] = { heldAt, heldThen, lines };
    check(`${where}: the blaster held in the left is drawn on the left of the view`, !!heldAt && heldAt.x + heldAt.w / 2 < lines.width / 2, heldAt);
    check(`${where}: the line said stands on the right`, lines.right && !!lines.says && lines.says.x + lines.says.w / 2 > lines.width / 2, { says: lines.says, held: heldThen });
    // An upright phone draws what is held near the middle in either hand: there it is cleared by the lines standing
    // above Fire and Reload.
    check(`${where}: nowhere over the blaster`, !overlap(lines.says, heldThen), { says: lines.says, held: heldThen });
    check(`${where}: the blaster didn't move for it`, !!heldThen && Math.abs(heldThen.x - heldAt.x) <= 2 && Math.abs(heldThen.y - heldAt.y) <= 2, { heldAt, heldThen });
    check(`${where}: the chat's line stands above the line said, not under it`, !lines.chat || !overlap(lines.chat, lines.says), { chat: lines.chat, says: lines.says });
    if (phone) {
      const buttons = await w.evaluate(() => window.__nswpTest.thumbs?.()?.buttons ?? null).catch(() => null);
      results[`${where}: Fire and Reload`] = buttons;
      check(`${where}: and above Fire and Reload`, !buttons?.length || buttons.every((b) => !overlap(lines.says, b)), { says: lines.says, buttons });
    }
    await v.page.screenshot({ path: join(shots, `left-${phone ? "phone" : "desk"}.png`) });
    if (phone) {
      // The ring in the middle, where a dart goes: three lines would reach it, and stand above it.
      await w.evaluate(() => window.__nswpTest.controls.say("A message first, of two lines as well, said anew so that all three of them are fresh."));
      await w.evaluate(() => window.__nswpTest.controls.say("A second message, long enough to take two lines where the view is as narrow as this one."));
      await w.evaluate(() => window.__nswpTest.controls.say("And a third one, which is just as long as the second, so that the three of them are tall."));
      await v.page.waitForTimeout(700);
      const three = await linesIn(w, "world");
      const ring = await v.page.evaluate(() => ({ x: innerWidth / 2 - 17, y: innerHeight / 2 - 17, w: 34, h: 34 }));
      check(`${where}: the ring is there to aim by`, (await w.evaluate(() => window.__nswpTest.thumbs?.()?.sight ?? null)) === true);
      check(`${where}: three lines are clear of the ring, all in the view`, !overlap(three.says, ring) && three.says.h > 120 && three.says.y > 60, { says: three.says, ring });
      check(`${where}: and the chat's line clear of them`, !three.chat || !overlap(three.chat, three.says), { chat: three.chat, says: three.says });
      await v.page.screenshot({ path: join(shots, "three-and-the-ring.png") });
    }
    // Back into the right hand: the lines on the left again.
    await w.evaluate(() => window.__nswpTest.controls.run("item-swap-hands"));
    await w.evaluate(() => window.__nswpTest.controls.say("And now in the right hand."));
    const back = await until(v.page, async () => { const l = await linesIn(w, "world"); return l.says && !l.right ? l : null; }, 5000) ?? (await linesIn(w, "world"));
    check(`${where}: back in the right hand, the lines stand on the left again`, !back.right && !!back.says && back.says.x < back.width / 2, back);
    check(`${where}: no page errors`, v.errs.length === 0, v.errs);
    await v.ctx.close();
  }

  // The client's own lines, over a world that holds in the left.
  const c = await open("in the client", { client: true });
  const w = c.world();
  let said = await w.evaluate((item) => window.__nswpTest.hold(item), BLASTER);
  if (!said.ok) said = await w.evaluate((item) => window.__nswpTest.hold(item), BLASTER);
  await until(c.page, () => w.evaluate(() => window.__nswpTest.heldOnView()), 30000);
  await w.evaluate(() => window.__nswpTest.controls.run("item-swap-hands"));
  const told = await until(c.page, () => c.page.evaluate(() => window.__client.below.world?.state.heldSide === "left"), 10000);
  check("in the client: the world says the left up", told === true, await c.page.evaluate(() => window.__client.below.world?.state ?? null));
  await c.page.evaluate(() => window.__client.controls.say("A message from the client: you are in the room."));
  const lines = await until(c.page, async () => { const l = await linesIn(c.page.mainFrame(), "client"); return l.says && l.right ? l : null; }, 5000) ?? (await linesIn(c.page.mainFrame(), "client"));
  const heldAt = await w.evaluate(() => window.__nswpTest.heldOnView());
  results["in the client: held in the left, the client's line"] = { lines, heldAt };
  check("in the client: the client's own line stands on the right, nowhere over the blaster", lines.right && !!lines.says && lines.says.x + lines.says.w / 2 > lines.width / 2 && !overlap(lines.says, heldAt), { lines, heldAt });
  await c.page.screenshot({ path: join(shots, "left-in-the-client.png") });
  check("in the client: no page errors", c.errs.length === 0, c.errs);
  check("nothing else was asked for from anywhere else", c.elsewhere.size === 0, [...c.elsewhere]);
  await c.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`says-clear: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`says-clear: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
