// The microphone's carry on the client's own word (protocol/02-doors.md, "Staying joined"; client-frame.ts,
// `clientRoomWord`): this checkout's Gallery as built, in the stand-in client's frame (trials/stand-in-client), arrived
// at joined with `mic` in the arrival as a client's Airlock writes it. Three visits:
//   A. the client names itself in its first word's `room` and the world names that client: the microphone is opened
//      without a press (the made-up microphone the browser is told to give), shown on, and the visitor told so;
//   B. the same client says nothing of the room: the visitor is in the room with the microphone offered, not opened;
//   C. the client says the word, but the world doesn't name it: the same as B.
// And a stranger's world: a world made from the template, as built with this checkout's kit vendored in it, names
// nothing for a trial. Its default Airlock is the portal's, so the stand-in client is served as the portal
// (https://portal.bitblocks.network, answered here, nothing reaching the real one), and:
//   D. the portal says the word: the microphone is opened without a press, with no setting of the world's own;
//   E. the portal says nothing of the room: the microphone offered, not opened.
//   F. as A, but the arrival says no `mic`, as where they unticked it at the door: not opened.
//   G. the same in the stranger's world.
// And a client's own room, as BitPortal's is: the client's page on the Gallery's own site, which it doesn't name:
//   H. left ticked: opened without a press, and said so;
//   I. unticked at the door: not opened, and said so with the one press.
// What is said there is read from the client's side, from what the world tells its menu, as a client would.
// What is real: the Gallery as built, its rules, the kit's room and menu port in it, a real Chrome and its made-up
// microphone. Stand-ins: the client (on client.localhost), and every relay (answered here, nothing reaching anywhere).
// No name resolves but these, which are served here.
//
//   npm run build && npm run trial -- trials/mic-word.mjs
//   TEMPLATE_DIST=<a template's dist, built with this checkout vendored> (left out, ../nswp-world-template/dist)
//   ONLY=A,H,I runs those visits alone; without D, E and G no template's build is needed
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
/** Where the client's page is on the Gallery's own site, for a client's own room. */
const OWN = "/stand-in/";
const STRANGER = "https://stranger.localhost";
const TDIST = process.env.TEMPLATE_DIST || join(NSWP, "..", "nswp-world-template", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",").map((v) => v.trim()) : [..."ABCDEFGHI"];
if (["D", "E", "G"].some((v) => ONLY.includes(v)) && !existsSync(join(TDIST, "app.js"))) throw new Error(`Build a template world first, with this checkout vendored in it: ${TDIST}`);
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
// Arrived joined, with `mic`, from the stand-in client's own Airlock, as a client writes it.
const clientPage = (client, world, mic = true) => `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${world}/#nswp=${core.encodeArrival({ airlock: `${client}/go/`, joined: true, ...(mic ? { mic: true } : {}) })}" allow="xr-spatial-tracking *; microphone *; autoplay *; fullscreen 'none'"></iframe>
<script type="module" src="${client === world ? OWN : "/"}app.js"></script>`;

const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const results = {};
const fail = [];
const check = (name, ok, got) => {
  // A visit that wasn't asked for (`ONLY`) has nothing to be checked.
  if (/^[A-I]:/.test(name) && !ONLY.includes(name[0])) return;
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const visit = async (name, { room, named, stranger = false, came = true, own = false }) => {
  if (!ONLY.includes(name[0])) return null;
  const client = stranger ? PORTAL : own ? WORLD : CLIENT;
  const world = stranger ? STRANGER : WORLD;
  const dist = stranger ? TDIST : DIST;
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  // The world names the stand-in client only where the visit says so (its trial word, on a local name only).
  await ctx.addInitScript((client) => {
    window.__nswpTrial = client ? { trustedClients: [client] } : {};
    // The lines the world says as they arrive, whole: they go by, and the Room tab's note doesn't keep them.
    window.__told = [];
    // The client's page hears them from any world, in the menu's words.
    if (window === top) addEventListener("message", (e) => e.data?.nswp === "menu" && typeof e.data.say === "string" && window.__told.push(e.data.more ? `${e.data.say}. ${e.data.more}` : e.data.say));
    const hook = setInterval(() => {
      const c = window.__nswpTest?.controls;
      if (!c?.onSay) return;
      clearInterval(hook);
      c.onSay((text, more) => window.__told.push(more ? `${text}. ${more}` : text));
    }, 20);
  }, named ? CLIENT : null);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // The stand-in client is only its own page: its signer's (a world names the signer beside its Airlock) isn't here,
    // and serving the client there put a client, and a world, in every sign-in frame.
    if (own && url.origin === client && url.pathname.startsWith(OWN)) return url.pathname === `${OWN}app.js` ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(client, world, came) });
    if (!own && url.origin === client) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(client, world, came) }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin !== world) return route.abort();
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // A stranger's world is served with its own rules as they are: the portal it names is the client here.
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist, stranger ? {} : { [PORTAL]: CLIENT })(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${client}${own ? OWN : "/"}${room ? "?room=1" : ""}`, { timeout: 120000 });
  if (stranger) {
    // Read from the client's side: what the world says of the room in its description, and its Room tab's note.
    let room = null;
    for (let i = 0; i < 600; i++) {
      room = await page.evaluate(() => window.__client?.below?.world?.state?.room ?? null).catch(() => null);
      if (room?.joined && i > 0) {
        await page.waitForTimeout(4000);
        room = await page.evaluate(() => window.__client.below.world.state.room).catch(() => room);
        break;
      }
      await page.waitForTimeout(300);
    }
    const said = await page.evaluate(() => window.__client?.below?.world?.sections?.find((s) => s.id === "room")?.note ?? null).catch(() => null);
    const told = await page.evaluate(() => window.__told).catch(() => []);
    await ctx.close();
    return { name, joined: !!room?.joined, mic: room?.mic ?? null, said, told, errors };
  }
  let frame = null;
  for (let i = 0; i < 400 && !frame; i++) {
    frame = page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith(WORLD)) ?? null;
    if (frame && !(await frame.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) frame = null;
    if (!frame) await page.waitForTimeout(300);
  }
  if (!frame) return { name, failed: "the world never came up in the frame", errors };
  // Joined, the microphone decided, and the words said (they wait some 2.5 s after the page began).
  let state = null;
  for (let i = 0; i < 60; i++) {
    state = await frame.evaluate(() => window.__nswpTest.state.room ?? null).catch(() => null);
    if (state && i > 15) break;
    await page.waitForTimeout(250);
  }
  // And until the line about the room has been said, which waits for the world to be seen.
  let told = [];
  for (let i = 0; i < 40; i++) {
    told = await frame.evaluate(() => window.__told).catch(() => []);
    if (told.some((t) => t.startsWith("You are still in the room"))) break;
    await page.waitForTimeout(250);
  }
  // What the Room tab says of them now (room-controls.ts, its note): "Your microphone is on." where it is.
  const said = await frame.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "room")?.note ?? null).catch(() => null);
  const mic = await frame.evaluate(() => window.__nswpTest.state.room?.mic ?? null).catch(() => null);
  await ctx.close();
  return { name, joined: !!state, mic, said, told, errors };
};

const A = await visit("A, the client's word, named", { room: true, named: true });
const B = await visit("B, no word", { room: false, named: true });
const C = await visit("C, the word, not named", { room: true, named: false });
const D = await visit("D, a stranger's world, the portal's word", { room: true, named: false, stranger: true });
const E = await visit("E, a stranger's world, no word", { room: false, named: false, stranger: true });
const F = await visit("F, the word, the arrival without it", { room: true, named: true, came: false });
const G = await visit("G, a stranger's world, the word, the arrival without it", { room: true, named: false, stranger: true, came: false });
const H = await visit("H, a client's own room, the word, left ticked", { room: true, named: false, own: true });
const I = await visit("I, a client's own room, the word, unticked at the door", { room: true, named: false, own: true, came: false });
const all = [A, B, C, D, E, F, G, H, I].filter(Boolean);
results.visits = all;
check("A: in the room, the microphone opened without a press, and said so", A?.joined && A.mic === true && /Your microphone is on\./.test(A.said ?? ""), A);
check("B: in the room, the microphone offered, not opened", B?.joined && B.mic === false, B);
check("C: in the room, the word from a client the world doesn't name not believed", C?.joined && C.mic === false, C);
check("D: a stranger's world, in the room, the microphone opened without a press, and said so", D?.joined && D.mic === true && /Your microphone is on\./.test(D.said ?? ""), D);
check("E: a stranger's world, in the room, the microphone offered, not opened", E?.joined && E.mic === false, E);
check("F: in the room, the microphone not opened, as they left it behind at the door, and said so with the one press", F?.joined && F.mic === false && /Your microphone is off here: Mic, beside Leave, turns it on\./.test((F.told ?? []).join(" ")), F);
check("G: a stranger's world, the same: not opened, and said so with the one press", G?.joined && G.mic === false && /Your microphone is off here: Mic, beside Leave, turns it on\./.test((G.told ?? []).join(" ")), G);
check("H: a client's own room, the microphone opened without a press, and said so", H?.joined && H.mic === true && /others here can see and hear you\. Your microphone is on\./i.test((H.told ?? []).join(" ")), H);
check("I: a client's own room, not opened, as they left it behind at the door, and said so with the one press", I?.joined && I.mic === false && /Your microphone is off here: Mic, beside Leave, turns it on\./.test((I.told ?? []).join(" ")), I);
check("A: and the line as they arrive says it is on, for others to hear", /others here can see and hear you\. Your microphone is on\./i.test((A?.told ?? []).join(" ")), A);
check("no page errors", all.length > 0 && all.every((v) => (v.errors ?? []).length === 0), all.map((v) => v.errors));
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`mic-word: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("mic-word: as expected");
