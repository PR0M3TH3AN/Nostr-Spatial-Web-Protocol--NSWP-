// A world's own values, said to its room (`kit.say` / `kit.heard`, presence.say and presence.heard; protocol/06-rooms.md,
// "A world's own values"; the orchestrator for BitPortal, 2026-12-10: Cyberspace's cyberspace:hall and cyberspace:in).
// Three visitors, Ada, Ben and Cara, each in a browser of their own, in this checkout's Gallery as built, over a real
// Chrome's WebRTC between them, with this script as the stand-in relay. What should hold:
//   A. Ada and Ben are in the open room and see each other.
//   B. Ada says cyberspace:in; Ben hears it, from Ada's session key, as she said it.
//   C. Ada says a 4 KB cyberspace:hall (the longest a value may be); Ben hears it whole, over the room's channel.
//   D. Ada says outside the limits (the kit's own `juke:` name, a value over 4096 bytes): false, and nothing is heard.
//   E. Ada says cyberspace:in five times at once: Ben hears the latest, and no more than two of them.
//   F. Cara joins later: she hears Ada's cyberspace:in and cyberspace:hall as they are now, with nothing said again.
//   G. Ada lets cyberspace:in go (null): Ben and Cara are told null for her.
//   H. Ada leaves: Ben and Cara are told null for her cyberspace:hall.
//   I. Nothing of it went to the relay: the relay saw no event with a value in it.
// What is real: the Gallery as built, its rules, the kit's room in it, a real Chrome's WebRTC. Made up: the relay.
// Sealed: no name resolves but those served here; WebRTC finds its peers on this machine only.
//
//   npm run build && npm run trial -- trials/room-say.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

setTimeout(() => {
  console.error("room-say: over five minutes, stopped: something waited with no end");
  process.exit(2);
}, 5 * 60 * 1000).unref();

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere. Everything it is sent is kept, to be
// read at the end for anything of the values.
const relay = [];
const seen = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const visitor = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = {};
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; seen.push(JSON.stringify(e)); if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  for (let i = 0; i < 200 && !(await ev(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++) await page.waitForTimeout(300);
  const room = () => ev(() => window.__nswpTest?.state?.room ?? null).catch(() => null);
  const log = (n) => ev((x) => window.__nswpTest.heardLog(x), n);
  return { name, ctx, page, errors, ev, room, log, hear: (n) => ev((x) => window.__nswpTest.hear(x), n), say: (n, v) => ev(([x, y]) => window.__nswpTest.say(x, y), [n, v]) };
};
const until = async (ask, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};
const others = (r) => (r?.members ?? []).filter((k) => k !== r?.self);
const last = (log, key) => [...log].reverse().find(([k]) => k === key);

const HALL = { doors: Array.from({ length: 40 }, (_, i) => ({ id: `door-${i}`, title: `A door of the hall, number ${i}`, at: [i * 1.5, 0, -12.25] })) };
let hallJson = JSON.stringify(HALL);
HALL.pad = "x".repeat(4096 - hallJson.length - 9);
hallJson = JSON.stringify(HALL);

try {
  const ada = await visitor("Ada");
  const ben = await visitor("Ben");
  const aRoom = await until(async () => { const r = await ada.room(); return r && others(r).length ? r : null; }, 60000);
  const bRoom = await until(async () => { const r = await ben.room(); return r && others(r).length ? r : null; }, 60000);
  check("A: Ada and Ben are in the open room and see each other", !!aRoom && !!bRoom && others(aRoom).includes(bRoom.self) && others(bRoom).includes(aRoom.self), { aRoom, bRoom });
  const ADA = aRoom?.self;
  for (const v of [ada, ben]) for (const n of ["cyberspace:in", "cyberspace:hall"]) await v.hear(n);

  check("B: Ada's say of cyberspace:in is taken", (await ada.say("cyberspace:in", { at: [1.5, 0, -2], f: "gallery" })) === true, null);
  const bIn = await until(async () => last(await ben.log("cyberspace:in"), ADA));
  check("B: Ben hears it, from Ada's session key, as she said it", JSON.stringify(bIn?.[1]) === JSON.stringify({ at: [1.5, 0, -2], f: "gallery" }), bIn);

  check("C: a 4096-byte cyberspace:hall is taken", hallJson.length === 4096 && (await ada.say("cyberspace:hall", HALL)) === true, hallJson.length);
  const bHall = await until(async () => last(await ben.log("cyberspace:hall"), ADA));
  check("C: Ben hears the 4 KB hall whole", !!bHall && JSON.stringify(bHall[1]) === hallJson, bHall ? JSON.stringify(bHall[1]).length : null);

  const refused = [await ada.say("juke:here", 1), await ada.say("room:x", 1), await ada.say("cyberspace:in", "x".repeat(4095)), await ada.say("Cyberspace:in", 1)];
  check("D: outside the limits, Ada's say is false", refused.every((r) => r === false), refused);

  await ben.page.waitForTimeout(1200);
  const before = (await ben.log("cyberspace:in")).length;
  await ada.ev(() => { for (let i = 1; i <= 5; i++) window.__nswpTest.say("cyberspace:in", { n: i }); });
  const bLatest = await until(async () => { const l = last(await ben.log("cyberspace:in"), ADA); return l?.[1]?.n === 5 ? l : null; }, 6000);
  await ben.page.waitForTimeout(1500);
  const told = (await ben.log("cyberspace:in")).slice(before).filter(([k]) => k === ADA);
  check("E: five at once, Ben hears the latest, and no more than two of them", !!bLatest && told.length <= 2, told);
  check("D: nothing outside the limits reached Ben", !(await ben.log("cyberspace:in")).some(([, v]) => v === "x".repeat(4095)), null);

  const cara = await visitor("Cara");
  for (const n of ["cyberspace:in", "cyberspace:hall"]) await cara.hear(n);
  const cIn = await until(async () => last(await cara.log("cyberspace:in"), ADA), 60000);
  const cHall = await until(async () => last(await cara.log("cyberspace:hall"), ADA), 10000);
  check("F: Cara, joining later, hears Ada's cyberspace:in and her 4 KB hall as they are now", cIn?.[1]?.n === 5 && !!cHall && JSON.stringify(cHall[1]) === hallJson, { cIn, hall: cHall ? JSON.stringify(cHall[1]).length : null });

  await ada.say("cyberspace:in", null);
  const bGone = await until(async () => { const l = last(await ben.log("cyberspace:in"), ADA); return l && l[1] === null ? l : null; }, 6000);
  const cGone = await until(async () => { const l = last(await cara.log("cyberspace:in"), ADA); return l && l[1] === null ? l : null; }, 6000);
  check("G: Ada lets cyberspace:in go: Ben and Cara are told null for her", !!bGone && !!cGone, { ben: await ben.log("cyberspace:in"), cara: await cara.log("cyberspace:in") });

  await ada.page.goto("about:blank");
  const bLeft = await until(async () => { const l = last(await ben.log("cyberspace:hall"), ADA); return l && l[1] === null ? l : null; }, 40000);
  const cLeft = await until(async () => { const l = last(await cara.log("cyberspace:hall"), ADA); return l && l[1] === null ? l : null; }, 10000);
  check("H: Ada leaves: Ben and Cara are told null for her cyberspace:hall", !!bLeft && !!cLeft, null);

  check("I: nothing of the values went to the relay", !seen.some((e) => e.includes("cyberspace:") || e.includes("door-39")), seen.filter((e) => e.includes("cyberspace:")).map((e) => e.slice(0, 120)));
  check("no page errors", [...ada.errors, ...ben.errors, ...cara.errors].length === 0, [...ada.errors, ...ben.errors, ...cara.errors]);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`room-say: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`room-say: ${Object.keys(results).length} checks, all as expected`);
