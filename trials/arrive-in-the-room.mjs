// Arriving in the room (protocol/06-rooms.md, "Arriving in the room"; room-controls.ts; visitor-switches.ts, "Arrive
// unseen"): two visitors, Ada and Ben, each in a browser of their own, in this checkout's Gallery as built, with this
// script as the stand-in relay. What should hold:
//   A. Ada arrives, nothing carrying her in: she is in the open room at once, her microphone off.
//   B. Ben arrives: in the room too, and each sees the other.
//   C. Ben turns "Arrive unseen" on (the Room tab's switch) and comes again: out of the room, Join where it was, and
//      Ada sees him gone.
//   D. Ben comes again in the stand-in client's frame, the client saying "Arrive unseen" is off (its own switch,
//      `unseen: false` in its first word): he arrives seen, his own client's word over the world's kept switch.
//   E. Ben, with "Arrive unseen" on at the top of a tab, comes again by a link whose arrival says `unseen: false`: a
//      link can make him more private, never less, so he stays out.
//   F. A world made from the template, as built with this checkout vendored in it (`TEMPLATE_DIST`), in the stand-in
//      client served as the portal it names: a visitor arrives in its room, read from the client's side.
// What is real: the worlds as built, their rules, the kit's room in them, a real Chrome's WebRTC between the two. The
// relay is a stand-in, answered here. No name resolves but these, which are served here.
//
//   npm run build && npm run trial -- trials/arrive-in-the-room.mjs
//   TEMPLATE_DIST=<a template's dist, built with this checkout vendored> (left out, ../nswp-world-template/dist)
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const PORTAL = "https://portal.bitblocks.network";
const STRANGER = "https://stranger.localhost";
const TDIST = process.env.TEMPLATE_DIST || join(NSWP, "..", "nswp-world-template", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
if (!existsSync(join(TDIST, "app.js"))) throw new Error(`Build a template world first, with this checkout vendored in it: ${TDIST}`);
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = (world) => `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${world}/" allow="xr-spatial-tracking *; autoplay *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("arrive-in-the-room: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

// No name resolves, so the two can't find each other by the `.local` names Chrome puts in place of a page's own
// addresses for WebRTC: those are left plain here (WebRtcHideLocalIpsWithMdns off), on this machine only.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const visitor = async (name, { stranger = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = {};
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  const client = stranger ? PORTAL : CLIENT;
  const world = stranger ? STRANGER : WORLD;
  const dist = stranger ? TDIST : DIST;
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === client) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(world) }) : fulfill(route, { status: 404, body: "" });
    if (url.origin !== world) return route.abort();
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist, stranger ? {} : { [PORTAL]: CLIENT })(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const worldFrame = () => page.frames().find((f) => f.url().startsWith(world)) ?? null;
  // The room as the world says it: its own hook at the top of a tab, the world's frame in a client.
  const room = async () => {
    const f = page.url().startsWith(world) ? page.mainFrame() : worldFrame();
    return f ? f.evaluate(() => window.__nswpTest?.state?.room ?? null).catch(() => null) : null;
  };
  const ready = async () => {
    for (let i = 0; i < 200; i++) {
      const f = page.url().startsWith(world) ? page.mainFrame() : worldFrame();
      if (f && (await f.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) return true;
      await page.waitForTimeout(300);
    }
    return false;
  };
  // Joined, or not, once the world has had its moment to decide (the client's word waited for up to 1.5 s).
  const settled = async (want) => {
    let r = null;
    for (let i = 0; i < 60; i++) {
      r = await room();
      if (want === "joined" ? !!r : i > 20) break;
      await page.waitForTimeout(250);
    }
    return r;
  };
  return { name, ctx, page, errors, room, ready, settled, worldFrame, go: (url) => page.goto(url, { timeout: 120000 }) };
};
const others = (r) => (r?.members ?? []).filter((k) => k !== r?.self);
const until = async (v, ask) => {
  for (let i = 0; i < 80; i++) {
    const got = await ask();
    if (got) return got;
    await v.page.waitForTimeout(250);
  }
  return null;
};

const ada = await visitor("Ada");
await ada.go(`${WORLD}/`);
await ada.ready();
const aRoom = await ada.settled("joined");
check("A: Ada arrives in the open room at once, her microphone off", !!aRoom && aRoom.private === false && aRoom.mic === false, aRoom);

const ben = await visitor("Ben");
await ben.go(`${WORLD}/`);
await ben.ready();
const bRoom = await ben.settled("joined");
const adaSeesBen = await until(ada, async () => (bRoom && others(await ada.room()).includes(bRoom.self) ? await ada.room() : null));
check("B: Ben arrives in the room too, and each sees the other", !!bRoom && !!adaSeesBen && others(await ben.room()).includes(aRoom?.self), { ben: bRoom, ada: adaSeesBen });

// C. "Arrive unseen", from the Room tab's own switch, then coming again.
await ben.page.evaluate(() => window.__nswpTest.controls.run("room-arrive-unseen")).catch(() => null);
await ben.go(`${WORLD}/`);
await ben.ready();
const cRoom = await ben.settled("unseen");
const adaSeesNoBen = await until(ada, async () => (bRoom && !others(await ada.room()).includes(bRoom.self) ? (await ada.room()) ?? { members: [] } : null));
check("C: with Arrive unseen on, Ben comes again out of the room, and Ada sees him gone", cRoom === null && !!adaSeesNoBen, { ben: cRoom, ada: adaSeesNoBen });

// D. In his own client's frame, the client saying it is off.
await ben.go(`${CLIENT}/?unseen=0`);
let dRoom = null;
for (let i = 0; i < 60 && !dRoom; i++) {
  dRoom = await ben.room();
  if (!dRoom) await ben.page.waitForTimeout(300);
}
const adaSeesBenAgain = await until(ada, async () => (dRoom && others(await ada.room()).includes(dRoom.self) ? await ada.room() : null));
check("D: under his own client saying Arrive unseen is off, Ben arrives seen, over the world's kept switch", !!dRoom && !!adaSeesBenAgain, { ben: dRoom, ada: adaSeesBenAgain });

// E. On again, then a link that says it is off: not believed.
await ben.go(`${WORLD}/`);
await ben.ready();
// A world in a client's frame keeps what it keeps apart from the same world at the top of a tab (the browser
// partitions it by the page above), so D's word reached only the framed one: here it may still be on. Turned on if not.
if ((await ben.page.evaluate(() => localStorage.getItem("nswp:unseen")).catch(() => null)) !== "1") await ben.page.evaluate(() => window.__nswpTest.controls.run("room-arrive-unseen")).catch(() => null);
const switchedOn = await ben.page.evaluate(() => localStorage.getItem("nswp:unseen")).catch(() => null);
const linkOff = Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", settings: { unseen: false } })).toString("base64url");
await ben.go(`${WORLD}/#nswp=${linkOff}`);
await ben.ready();
const eRoom = await ben.settled("unseen");
check("E: a link's arrival saying Arrive unseen is off changes nothing: Ben stays out", switchedOn === "1" && eRoom === null, { switchedOn, eRoom });
await ben.ctx.close();
await ada.ctx.close();

// F. A stranger's world, made from the template.
const fay = await visitor("Fay", { stranger: true });
await fay.go(`${PORTAL}/`);
let fRoom = null;
for (let i = 0; i < 120 && !fRoom?.joined; i++) {
  fRoom = await fay.page.evaluate(() => window.__client?.below?.world?.state?.room ?? null).catch(() => null);
  if (!fRoom?.joined) await fay.page.waitForTimeout(300);
}
check("F: a world made from the template: a visitor arrives in its room, read from the client's side", !!fRoom?.joined && fRoom.mic === false, fRoom);
await fay.ctx.close();

check("no page errors", [ada, ben, fay].every((v) => v.errors.length === 0), [ada, ben, fay].flatMap((v) => v.errors));
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`arrive-in-the-room: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("arrive-in-the-room: as expected");
