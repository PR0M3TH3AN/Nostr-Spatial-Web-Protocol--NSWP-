// An open room by name (protocol/06-rooms.md, "Open rooms by name"; presence `join(name, { open: true })`;
// room-controls.ts): BitPortal's Cyberspace is the kit's room named `cyberspace`, and it was counted as a private room.
// In this checkout's Gallery as built, one visitor joins rooms the way a page does, and what they are told and what a
// door would carry is read from the menu, as the visitor has it:
//   - the world's open room: "Open room", the row "Make a private room", a door carries them in;
//   - `cyberspace`, joined open: the same, its menu's state not private;
//   - a private room by name (as `#room=` makes): "Private room", "Private room chat", "Copy invite link", and a door
//     carries nothing.
// What is real: the Gallery as built, its rules, the kit's room in it. Made up: every relay (closed here, so nobody is
// met and nothing is sent anywhere). No name resolves but the Gallery's.
//
//   npm run build && npm run trial -- trials/open-named-room.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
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
  console.error("open-named-room: over four minutes, stopped: something waited with no end");
  process.exit(2);
}, 4 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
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
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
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

  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`open-named-room: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`open-named-room: ${Object.keys(results).length} results, all as expected`);
