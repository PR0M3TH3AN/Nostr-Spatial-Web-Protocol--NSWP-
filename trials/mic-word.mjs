// The microphone's carry on the client's own word (protocol/02-doors.md, "Staying joined"; client-frame.ts,
// `clientRoomWord`): this checkout's Gallery as built, in the stand-in client's frame (trials/stand-in-client), arrived
// at joined with `mic` in the arrival as a client's Airlock writes it. Three visits:
//   A. the client names itself in its first word's `room` and the world names that client: the microphone is opened
//      without a press (the made-up microphone the browser is told to give), shown on, and the visitor told so;
//   B. the same client says nothing of the room: the visitor is in the room with the microphone offered, not opened;
//   C. the client says the word, but the world doesn't name it: the same as B.
// What is real: the Gallery as built, its rules, the kit's room and menu port in it, a real Chrome and its made-up
// microphone. Stand-ins: the client (on client.localhost), and every relay (answered here, nothing reaching anywhere).
// No name resolves but these, which are served here.
//
//   npm run build && npm run trial -- trials/mic-word.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
// Arrived joined, with `mic`, from the stand-in client's own Airlock, as a client writes it.
const arrival = core.encodeArrival({ airlock: `${CLIENT}/go/`, joined: true, mic: true });
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/#nswp=${arrival}" allow="xr-spatial-tracking *; microphone *; autoplay *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const visit = async (name, { room, named }) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  // The world names the stand-in client only where the visit says so (its trial word, on a local name only).
  await ctx.addInitScript((client) => {
    window.__nswpTrial = client ? { trustedClients: [client] } : {};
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
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? route.fulfill({ status: 200, contentType: TYPES[".js"], body: clientJs }) : route.fulfill({ status: 200, contentType: TYPES[".html"], body: clientPage.replace('src="/app.js"', `src="/app.js${room ? "?room=1" : ""}"`) });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${CLIENT}/${room ? "?room=1" : ""}`, { timeout: 120000 });
  let frame = null;
  for (let i = 0; i < 400 && !frame; i++) {
    frame = page.frames().find((f) => f.url().startsWith(WORLD)) ?? null;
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
  // What the Room tab says of them now (room-controls.ts, its note): "Your microphone is on." where it is.
  const said = await frame.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "room")?.note ?? null).catch(() => null);
  const mic = await frame.evaluate(() => window.__nswpTest.state.room?.mic ?? null).catch(() => null);
  await ctx.close();
  return { name, joined: !!state, mic, said, errors };
};

const A = await visit("A, the client's word, named", { room: true, named: true });
const B = await visit("B, no word", { room: false, named: true });
const C = await visit("C, the word, not named", { room: true, named: false });
results.visits = [A, B, C];
check("A: in the room, the microphone opened without a press, and said so", A.joined && A.mic === true && /Your microphone is on\./.test(A.said ?? ""), A);
check("B: in the room, the microphone offered, not opened", B.joined && B.mic === false, B);
check("C: in the room, the word from a client the world doesn't name not believed", C.joined && C.mic === false, C);
check("no page errors", [A, B, C].every((v) => (v.errors ?? []).length === 0), [A, B, C].map((v) => v.errors));
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`mic-word: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("mic-word: as expected");
