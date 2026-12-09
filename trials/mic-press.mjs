// The first press of Mic in a client's frame that wasn't lent the microphone (protocol/02-doors.md, "The client has the
// menu"; room-controls.ts, the microphone row; ui/port-below.ts, `mic`): the world asks its client (`mic: "wanted"`), the
// client lends it only on the visitor's own press and answers `again`, and the world loads again, keeping the room with
// the microphone on and where they stood. Visits, each in the stand-in client's frame (trials/stand-in-client, `?lend=1`),
// framed without `microphone` in its `allow`, arrived joined, the trial naming no client:
//   P. this checkout's Gallery as built: a real press of Mic on the client's bar (a raw mouse press, never a scripted
//      one) lends it, the world loads again once, in the room, with the microphone on and said so, where they stood,
//      and the browser never refused the world a microphone on the way;
//   U. the same, with no press: the world asks on its own (a script in the world's frame, some seconds after it is up),
//      the trial touching nothing meanwhile; nothing is lent, and the answer is `no`. A trial's own calls into a page
//      count as presses, and so does Playwright's routing of a WebSocket each time a page opens one (found here: the
//      Gallery's relays made the client page active every ten seconds with nothing pressed). So in U nothing is called
//      into either page until the answer is in, and no relay is routed: the room isn't needed to ask;
//   O. the same, with a press on something else: the visitor presses inside the world (a raw mouse press on its view,
//      a step), and the world asks for the microphone in that same moment, as a world that wanted it would; the client
//      page is active from that press, and still answers `no`, and lends nothing: it lends only for its own press on
//      the microphone row (ui/port-below.ts, `MIC_ROW`);
//   H. a world that says its microphone is on, never lent it (a page of a few lines here, speaking the menu's words: it
//      describes its microphone row on, "Turn microphone off", and asks for the microphone at its press): the client
//      draws the row "Turn microphone on", since a frame it never lent the microphone can't have it on; the visitor's
//      press on it, meaning on, lends it;
//   T. a stranger's world: a world made from the template, as built with this checkout's kit vendored in it, under the
//      stand-in client served as the portal it names: a real press lends it, and it is on after the world loads again.
// What is real: the worlds as built, their rules, the kit in them, a real Chrome and its made-up microphone. Stand-ins:
// the client, every relay (answered here, nothing reaching anywhere). No name resolves but these, served here.
//
//   npm run build && npm run trial -- trials/mic-press.mjs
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
// Framed without the microphone: the client lends it only when asked, on a press.
const clientPage = (client, world) => `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${world}/#nswp=${core.encodeArrival({ airlock: `${client}/go/`, joined: true })}" allow="xr-spatial-tracking *; autoplay *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
// H's world: the menu's words alone, by hand, as any page may say them.
const HOSTILE = "https://hostile.localhost";
const hostilePage = `<!doctype html><meta charset="utf-8"><title>a world</title><script>
const world = { title: "A world", level: "full", corner: "top-left", keys: true, state: {}, target: [], loading: null,
  sections: [{ id: "room", label: "Room", icon: "room", rows: [{ id: "room-mic", label: "Turn microphone off", short: "Mic", icon: "mic", kind: "button", on: true, bar: true }] }] };
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.nswp !== "menu") return;
  if (e.data.has === true) {
    clearInterval(again);
    parent.postMessage({ nswp: "menu", world }, "*");
  }
  if (e.data.press === "room-mic") parent.postMessage({ nswp: "menu", mic: "wanted" }, "*");
  if (typeof e.data.mic === "string") console.log("trial: the world heard " + e.data.mic);
});
// Said until the client answers: its page may not be listening yet when this one comes up.
const here = () => parent.postMessage({ nswp: "here", at: "/", menu: 1 }, "*");
const again = setInterval(here, 300);
here();
</script>`;
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// A hang ends the trial: it holds the machine's lock while it runs (the orchestrator, 2026-12-04: a visit waiting on a
// locator's own 30 s timeout, sixty times over, held it for forty minutes).
// Not holding the process open itself: a run that ends, ends; one that hangs is held open by its browser, and stopped.
setTimeout(() => {
  console.error("mic-press: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const visit = async (name, { press, other = false, stranger = false }) => {
  const client = stranger ? PORTAL : CLIENT;
  const world = stranger ? STRANGER : WORLD;
  const dist = stranger ? TDIST : DIST;
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  // In the world's frame only: what its client answers about the microphone, and, for U, the world asking on its own,
  // long after the trial last touched the page (a browser's activation lasts some 5 s). Nothing here presses anything.
  await ctx.addInitScript(({ world, watch, unpressed, onPress }) => {
    window.__nswpTrial = {};
    if (watch) {
      const where = window.parent === window ? "client" : location.host;
      let was = false;
      setInterval(() => { const now = !!navigator.userActivation?.isActive; if (now !== was) console.log(`trial: ${where} active ${now} at ${Math.round(performance.timeOrigin + performance.now()) % 100000}`); was = now; }, 100);
    }
    if (window.parent === window) addEventListener("message", (e) => e.data?.nswp === "menu" && e.data.mic === "wanted" && console.log(`trial: wanted at ${Math.round(performance.now())}, active ${navigator.userActivation?.isActive}`));
    if (location.origin !== world || window.parent === window) return;
    window.__micHeard = [];
    addEventListener("message", (e) => {
      if (e.source === window.parent && e.data?.nswp === "menu" && typeof e.data.mic === "string") window.__micHeard.push(e.data.mic);
    });
    // O: the world asks the moment the visitor presses anything in it.
    if (onPress) addEventListener("pointerdown", (e) => e.isTrusted && window.parent.postMessage({ nswp: "menu", mic: "wanted" }, "*"), true);
    // U: the world asks on its own, 6 s after it is up, found from inside the frame.
    if (unpressed) {
      const up = setInterval(() => {
        if (window.__nswpTest?.state?.ready !== true) return;
        clearInterval(up);
        setTimeout(() => window.parent.postMessage({ nswp: "menu", mic: "wanted" }, "*"), 6000);
      }, 250);
    }
  }, { world, watch: !!process.env.TRIAL_LOG, unpressed: !press && !other, onPress: !!other });
  if (press) await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  const loads = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // The stand-in client is only its own page: its signer's (a world names the signer beside its Airlock) isn't here.
    if (url.origin === client) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(client, world) }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin !== world) return route.abort();
    if (route.request().isNavigationRequest()) loads.push(url.pathname);
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist, stranger ? {} : { [PORTAL]: CLIENT })(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const refused = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => /microphone/i.test(m.text()) && m.type() === "error" && refused.push(m.text().slice(0, 200)));
  const log = [];
  // What the client page was when each ask came: active or not (the init script's line, from the client page).
  const asks = [];
  page.on("console", (m) => m.text().startsWith("trial: wanted") && asks.push(m.text().replace(/^trial: /, "")));
  if (process.env.TRIAL_LOG) {
    page.on("console", (m) => log.push(`${m.type()}: ${m.text().slice(0, 160)}`));
    page.on("framenavigated", (f) => log.push(`navigated: ${f.url().slice(0, 80)}`));
  }
  await page.goto(`${client}/?lend=1`, { timeout: 120000 });
  const worldFrame = () => page.frames().find((f) => f.url().startsWith(world)) ?? null;
  // In the room, from the client's side: what the world tells its menu.
  const room = () => page.evaluate(() => window.__client?.below?.world?.state?.room ?? null).catch(() => null);
  // U: nothing touched until the world has asked and been answered.
  if (!press && !other) await page.waitForTimeout(40000);
  // O: once the world is up, a raw press on its view (a step), and the world asks in that moment.
  if (other) {
    for (let i = 0; i < 200 && !(await worldFrame()?.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++) await page.waitForTimeout(300);
    await page.waitForTimeout(6000);
    await page.mouse.click(500, 330);
    await page.waitForTimeout(4000);
  }
  let joined = null;
  for (let i = 0; i < 400 && press && !joined?.joined; i++) {
    joined = await room();
    if (!joined?.joined) await page.waitForTimeout(300);
  }
  // Where they stand before: a walk away from where the world starts them, so a kept stand is told from its start. Read
  // from the tab's own record (stay.ts), which the world keeps every second.
  const keptStand = () => worldFrame()?.evaluate(() => JSON.parse(sessionStorage.getItem("nswp:stood:/") ?? "null")).catch(() => null) ?? null;
  let before = null;
  if (!stranger && press) {
    const start = await keptStand();
    await worldFrame()?.evaluate(() => window.__nswpTest.teleport(1.5, 2.5)).catch(() => {});
    await page.waitForTimeout(3500);
    before = { start, walked: await keptStand() };
  }
  if (press) {
    // The client's own bar, as the visitor sees it: Mic, pressed with the mouse.
    // The bar is drawn again as the world describes itself, so the button is found again until it stands still.
    const mic = page.getByRole("button", { name: /microphone on|^Mic$/i }).first();
    await page.waitForTimeout(6000);
    if (before) before.walked = await keptStand();
    let box = null;
    for (let i = 0; i < 100 && !box; i++) {
      box = await mic.boundingBox({ timeout: 1000 }).catch(() => null);
      if (!box) await page.waitForTimeout(300);
    }
    if (!box) {
      const buttons = await page.getByRole("button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label") || b.textContent?.trim()).filter(Boolean).slice(0, 40)).catch(() => []);
      await ctx.close();
      return { name, failed: "no Mic on the client's bar", buttons, errors, refused };
    }
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  // The world asks, the client answers, the world loads again (P, T), or nothing (U): then the room's state.
  if (press) await page.waitForTimeout(4000);
  let after = null;
  for (let i = 0; i < 120; i++) {
    after = await room();
    if (after?.mic === true || (!press && i > 4)) break;
    await page.waitForTimeout(300);
  }
  const f = worldFrame();
  const heard = await f?.evaluate(() => window.__micHeard ?? null).catch(() => null);
  const nav = await f?.evaluate(() => performance.getEntriesByType("navigation")[0]?.type ?? null).catch(() => null);
  const stood = !stranger && press ? { stood: await f?.evaluate(() => window.__nswpTest?.state?.stood ?? null).catch(() => null), kept: await keptStand() } : null;
  const said = await page.evaluate(() => window.__client?.below?.world?.sections?.find((s) => s.id === "room")?.note ?? null).catch(() => null);
  const allowAfter = await page.evaluate(() => document.getElementById("view").getAttribute("allow"));
  await ctx.close();
  return { name, joined: !!joined?.joined, mic: after?.mic ?? null, said, heard, nav, loads: loads.length, before, stood, allowAfter, asks, refused, errors, ...(log.length ? { log } : {}) };
};

const only = process.env.TRIAL_ONLY ?? "PUOHT";
const skipped = (name) => ({ name, skipped: true, errors: [], refused: [] });
const P = only.includes("P") ? await visit("P, a press, the Gallery", { press: true }) : skipped("P");
const U = only.includes("U") ? await visit("U, no press, the Gallery", { press: false }) : skipped("U");
const O = only.includes("O") ? await visit("O, a press on something else, the Gallery", { press: false, other: true }) : skipped("O");
const hostileVisit = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(CLIENT, HOSTILE) }) : fulfill(route, { status: 404, body: "" });
    if (url.origin === HOSTILE && url.pathname === "/") return fulfill(route, { status: 200, contentType: TYPES[".html"], body: hostilePage });
    return route.abort();
  });
  const page = await ctx.newPage();
  const heard = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.text().startsWith("trial: the world heard ") && heard.push(m.text().slice("trial: the world heard ".length)));
  await page.goto(`${CLIENT}/?lend=1`, { timeout: 60000 });
  // The client's bar, as the visitor sees it: what the Mic key says.
  let before = null;
  for (let i = 0; i < 60 && !before; i++) {
    before = await page.getByRole("button", { name: /microphone (on|off)/i }).first().evaluate((b) => b.getAttribute("aria-label") || b.textContent, null, { timeout: 1000 }).catch(() => null);
    if (!before) await page.waitForTimeout(300);
  }
  const mic = page.getByRole("button", { name: /microphone (on|off)/i }).first();
  let box = null;
  for (let i = 0; i < 60 && !box; i++) {
    box = await mic.boundingBox({ timeout: 1000 }).catch(() => null);
    if (!box) await page.waitForTimeout(300);
  }
  // Not found: what the bar does have, to say why.
  const buttons = box ? null : await page.getByRole("button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label") || b.textContent?.trim()).filter(Boolean).slice(0, 40)).catch(() => null);
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(2500);
  const allowAfter = await page.evaluate(() => document.getElementById("view").getAttribute("allow"));
  await ctx.close();
  return { name: "H, a world saying its microphone is on, never lent it", before, pressed: !!box, heard, allowAfter, ...(buttons ? { buttons } : {}), errors, refused: [] };
};
const H = only.includes("H") ? await hostileVisit() : skipped("H");
const T = !only.includes("T") ? skipped("T") : await visit("T, a press, a stranger's world", { press: true, stranger: true });
results.visits = [P, U, O, H, T];
const near = (a, b) => a !== null && b !== null && Math.abs(a - b) < 0.75;
check("P: a press lends it: the world loads again once, in the room with the microphone on, and says so", P.joined && P.mic === true && P.nav === "reload" && P.loads === 2 && /microphone; *microphone \*|microphone \*/.test(P.allowAfter ?? "") && /Your microphone is on\./.test(P.said ?? ""), P);
const moved = (a, b) => !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) > 0.75;
check("P: where they stood is kept through the load", P.stood?.stood === true && moved(P.before?.start, P.before?.walked) && near(P.stood?.kept?.x ?? null, P.before?.walked?.x ?? null) && near(P.stood?.kept?.z ?? null, P.before?.walked?.z ?? null), P);
check("P: the browser never refused the world a microphone", P.refused.length === 0, P.refused);
check("U: the world asking unpressed is answered no, and nothing is lent", JSON.stringify(U.heard) === '["no"]' && U.loads === 1 && !/microphone/.test(U.allowAfter ?? ""), U);
check("O: a press on something else, the world asking in that moment, is answered no, and nothing is lent, the client active from the press", JSON.stringify(O.heard) === '["no"]' && O.loads === 1 && !/microphone/.test(O.allowAfter ?? "") && O.asks?.length === 1 && /active true/.test(O.asks[0]), O);
check("H: a world never lent the microphone, saying it is on: the client's bar reads \"Turn microphone on\", and the press meaning on lends it", /Turn microphone on/i.test(H.before ?? "") && H.pressed && JSON.stringify(H.heard) === '["again"]' && /microphone \*/.test(H.allowAfter ?? ""), H);
check("T: a stranger's world: a press lends it, and it is on after the world loads again", T.joined && T.mic === true && T.loads === 2 && /Your microphone is on\./.test(T.said ?? ""), T);
check("no page errors", [P, U, O, H, T].every((v) => v.errors.length === 0), [P, U, O, H, T].map((v) => v.errors));
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`mic-press: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("mic-press: as expected");
