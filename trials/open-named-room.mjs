// An open room by name (protocol/06-rooms.md, "Open rooms by name"; presence `join(name, { open: true })`;
// room-controls.ts): BitPortal's Cyberspace is the kit's room named `cyberspace`, and it was counted as a private room.
// In this checkout's Gallery as built, one visitor joins rooms the way a page does, and what they are told and what a
// door would carry is read from the menu, as the visitor has it:
//   - the world's open room: "Open room", the row "Make a private room", a door carries them in;
//   - `cyberspace`, joined open: the same, its menu's state not private;
//   - a private room by name (as `#room=` makes): "Private room", "Private room chat", "Copy invite link", and a door
//     carries nothing.
// And through a door, end to end (the orchestrator's ask):
//   - in `cyberspace`, joined open, with the microphone on, the visitor goes through the Gallery's first door: the link
//     to the Airlock says `joined=1` and `mic=1`, and no "Private room" or invitation word was anywhere in the menu;
//   - the Airlock hands on what the link said, as a client does: the world arrives in the stand-in client's frame
//     (trials/stand-in-client), the client's own record saying the microphone was on, and the visitor is told they are
//     "still in the room", their microphone opened without a press (the made-up microphone the browser gives).
// What is real: the Gallery as built, its rules, the kit's room and door in it, a real Chrome and its made-up
// microphone. Made up: every relay (closed here, so nobody is met and nothing is sent anywhere), the Airlock (a blank
// page at the portal's address, answered here) and the client (on client.localhost). No name resolves but these.
//
//   npm run build && npm run trial -- trials/open-named-room.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const WORLD = "https://gallery.localhost";
const CLIENT = "https://client.localhost";
const AIRLOCK = "https://portal.bitblocks.network/go/";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("open-named-room: over six minutes, stopped: something waited with no end");
  process.exit(2);
}, 6 * 60 * 1000).unref();
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
// What the Airlock hands on: the world, in the client's frame, arrived as the link said.
const clientPage = (arrived) => `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/#nswp=${core.encodeArrival({ airlock: `${CLIENT}/go/`, ...arrived })}" allow="xr-spatial-tracking *; microphone *; autoplay *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;
let arrivedAs = {};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  // Every line the menu says, in every frame, kept as it is said (the words of arriving come some seconds in).
  await ctx.addInitScript(() => {
    window.__said = [];
    const hook = setInterval(() => {
      const c = window.__nswpTest?.controls;
      if (!c?.onSay) return;
      clearInterval(hook);
      c.onSay((t, more) => window.__said.push(more ? `${t}. ${more}` : t));
    }, 20);
  });
  // Every relay answers that it has nothing, and keeps nothing: nobody is met.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      if (msg[0] === "EVENT") ws.send(JSON.stringify(["OK", msg[1].id, true, ""]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // The Airlock: a blank page. What the door's link said is read from its address.
    if (url.href.startsWith(AIRLOCK)) return fulfill(route, { status: 200, contentType: TYPES[".html"], body: "<!doctype html><title>airlock</title>" });
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(arrivedAs) }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  /** What the menu's Room tab says and offers, what the room's state says, and what a door would carry. */
  const read = () => ev(() => {
    const t = window.__nswpTest;
    t.controls.refresh?.();
    const room = t.controls.view().sections.find((s) => s.id === "room");
    const note = typeof room?.note === "function" ? room.note() : room?.note ?? null;
    const invite = room?.items.find((i) => i.id === "room-invite")?.label ?? null;
    return { note, invite, state: t.state.room ? { name: t.state.room.name, private: t.state.room.private } : null, travelling: t.travelling() };
  });
  const joined = async (name, open) => {
    await ev(([n, o]) => window.__nswpTest.joinRoom(n, o), [name, open]);
    return until(async () => {
      const r = await read();
      return r.state && r.note && !/Joining|Couldn't/.test(r.note) ? r : null;
    }, 20000);
  };

  const world = await joined(null, false);
  results["the world's open room"] = world;
  check("the world's open room: \"Open room\", Make a private room, a door carries them in", /^Open room/.test(world?.note ?? "") && world.invite === "Make a private room" && world.state.private === false && world.travelling.joined === true, world);

  const cyber = await joined("cyberspace", true);
  results["cyberspace, open"] = cyber;
  check("cyberspace joined open: \"Open room\", never private, Make a private room, a door carries them in", /^Open room/.test(cyber?.note ?? "") && !/[Pp]rivate room:/.test(cyber.note) && cyber.invite === "Make a private room" && cyber.state.name === "cyberspace" && cyber.state.private === false && cyber.travelling.joined === true, cyber);

  const secret = await joined("q7Xk2mPz9Lw4", false);
  results["a private room"] = secret;
  check("a private room by name: \"Private room\", Copy invite link, a door carries nothing", /^Private room/.test(secret?.note ?? "") && secret.invite === "Copy invite link" && secret.state.private === true && secret.travelling.joined === false && secret.travelling.mic === false, secret);

  // ---- Through a door, from Cyberspace with the microphone on.
  const cyberAgain = await joined("cyberspace", true);
  await ev(() => window.__nswpTest.controls.run("room-mic"));
  const micOn = await until(() => ev(() => window.__nswpTest.state.room?.mic === true), 20000);
  // Nothing in the whole menu calls this room private or offers an invitation to it.
  const words = await ev(() => JSON.stringify(window.__nswpTest.controls.view()));
  const privateWords = (words.match(/Private room[^"]*|Copy invite link|invite link[^"]*/g) ?? []).slice(0, 5);
  check("in cyberspace with the microphone on, and no \"Private room\" or invitation word anywhere in the menu", !!cyberAgain && !!micOn && privateWords.length === 0, { note: cyberAgain?.note, micOn, privateWords });
  // The Gallery's first door, chosen and travelled to from the menu.
  const doorRow = await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((x) => x.items).find((i) => /^door-detail:/.test(i.id))?.id ?? null), 30000);
  if (doorRow) {
    await ev((id) => window.__nswpTest.controls.run(id), doorRow);
    await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((x) => x.items).some((i) => i.id === "door-travel")), 10000);
    await ev(() => window.__nswpTest.controls.run("door-travel"));
  }
  const gone = await until(() => (page.url().startsWith(AIRLOCK) ? page.url() : null), 40000);
  const flags = gone ? new URLSearchParams(new URL(gone).hash.slice(1)) : null;
  const link = { at: gone ? gone.split("#")[0] : null, joined: flags?.get("joined") ?? null, mic: flags?.get("mic") ?? null };
  results["through a door from cyberspace"] = link;
  check("through a door from cyberspace with the microphone on: the link says joined=1 and mic=1", link.joined === "1" && link.mic === "1", { doorRow, link });
  check("no page errors", errors.length === 0, errors);
  await ctx.close();

  // ---- The Airlock hands on what the link said: the world, in the client's frame, the client's record that the
  // microphone was on (`?room=1`), and the world naming that client (its trial word, on a local name only).
  arrivedAs = { joined: link.joined === "1", mic: link.mic === "1" };
  const there = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await there.addInitScript((client) => {
    window.__nswpTrial = { trustedClients: [client] };
    window.__said = [];
    const hook = setInterval(() => {
      const c = window.__nswpTest?.controls;
      if (!c?.onSay) return;
      clearInterval(hook);
      c.onSay((t, more) => window.__said.push(more ? `${t}. ${more}` : t));
    }, 20);
  }, CLIENT);
  await there.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      if (msg[0] === "EVENT") ws.send(JSON.stringify(["OK", msg[1].id, true, ""]));
    }),
  );
  await there.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage(arrivedAs) }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
  });
  const cp = await there.newPage();
  const thereErrors = [];
  cp.on("pageerror", (e) => thereErrors.push(String(e).slice(0, 200)));
  await cp.goto(`${CLIENT}/?room=1`, { timeout: 120000 });
  let frame = null;
  for (let i = 0; i < 400 && !frame; i++) {
    frame = cp.frames().find((f) => f.url().startsWith(WORLD)) ?? null;
    if (frame && !(await frame.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) frame = null;
    if (!frame) await cp.waitForTimeout(300);
  }
  let arrived = null;
  for (let i = 0; frame && i < 120; i++) {
    arrived = await frame.evaluate(() => ({ mic: window.__nswpTest.state.room?.mic ?? null, said: window.__said.filter((t) => /room/.test(t)), note: window.__nswpTest.controls.view().sections.find((x) => x.id === "room")?.note ?? null })).catch(() => null);
    if (arrived?.said.some((t) => /^You are still in the room/.test(t))) break;
    await cp.waitForTimeout(250);
  }
  results["arrived by that link"] = arrived;
  check("arrived by that link under the client: \"still in the room\", the microphone on without a press", !!arrived && arrived.mic === true && arrived.said.some((t) => /^You are still in the room\. As you were where you came from: .*Your microphone is on\./.test(t)) && /Your microphone is on\./.test(arrived.note ?? ""), { arrived, frame: !!frame });
  check("arrived: no page errors", thereErrors.length === 0, thereErrors);
  await there.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`open-named-room: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`open-named-room: ${Object.keys(results).length} results, all as expected`);
