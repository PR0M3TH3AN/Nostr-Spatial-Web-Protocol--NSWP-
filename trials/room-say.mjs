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
//   J. In a room that shows only named people (the world's manifest says `named_only`, in these browsers only), with
//      Ada and Ben signed in by throwaway keys: Ada's value reaches Ben before her pass does (her page holds her `id:`
//      back a moment), and Ben hears nothing of her until her pass checks out; then he hears her value, as said.
// What is real: the Gallery as built, its rules, the kit's room in it, a real Chrome's WebRTC. Made up: the relay.
// Sealed: no name resolves but those served here; WebRTC finds its peers on this machine only.
//
//   npm run build && npm run trial -- trials/room-say.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { generateSecretKey, getPublicKey, finalizeEvent } = await import(`${NSWP}/node_modules/nostr-tools/lib/esm/pure.js`);
const { buildRoomPass } = await import(`${NSWP}/packages/core/dist/index.js`);

setTimeout(() => {
  console.error("room-say: over seven minutes, stopped: something waited with no end");
  process.exit(2);
}, 7 * 60 * 1000).unref();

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

// ---- For J: the world's manifest with its rooms showing only named people, a stand-in sign-in address that says who
// is signed in and signs their room pass with a throwaway key, and those keys. All thrown away when this ends.
const SIGN_IN = "https://bitlogin.network";
const manifest = JSON.parse(readFileSync(join(DIST, ".well-known", "nswp.json"), "utf8"));
const D = Object.keys(manifest.worlds)[0];
const namedManifest = JSON.stringify({ ...manifest, worlds: { ...manifest.worlds, [D]: { ...manifest.worlds[D], keepers: [getPublicKey(generateSecretKey())], named_only: true } } });
const keys = { Ada: generateSecretKey(), Ben: generateSecretKey() };
const signerPage = `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const WORLD = ${JSON.stringify(WORLD)};
let who = null;
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: !!who, ...(who ? { pubkey: who, name: "Trial visitor", remembered: true } : {}) });
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") return state(d.id);
  if (d.t === "have") return say({ t: "none", id: d.id });
  if (d.t === "pass" && who) return say({ t: "signed", id: d.id, event: JSON.parse(await window.__trialPass(d.session)) });
});
window.__trialWho().then((w) => { who = w; say({ t: "ready" }); });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const visitor = async (name, { named = false, holdPass = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
  });
  if (named) {
    await ctx.exposeFunction("__trialWho", () => getPublicKey(keys[name]));
    await ctx.exposeFunction("__trialPass", (session) => JSON.stringify(finalizeEvent(buildRoomPass({ session, origin: WORLD, name, createdAt: Math.floor(Date.now() / 1000) }), keys[name])));
  }
  // Ada's pass held back: every `id:` her page says to the room waits until the trial lets it go (`__releasePass`),
  // and what she says is noted with when, to show her value went before her pass.
  if (holdPass) await ctx.addInitScript(() => {
    const real = RTCDataChannel.prototype.send;
    const held = [];
    window.__sentWords = [];
    window.__releasePass = () => {
      window.__passFree = true;
      for (const f of held.splice(0)) try { f(); } catch { /* closed */ }
    };
    RTCDataChannel.prototype.send = function (data) {
      if (typeof data === "string" && (data.startsWith("id:") || data.startsWith("val:"))) window.__sentWords.push([data.slice(0, 4), Date.now(), !!window.__passFree]);
      if (typeof data === "string" && data.startsWith("id:") && !window.__passFree) {
        held.push(() => real.call(this, data));
        return;
      }
      return real.call(this, data);
    };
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
    if (named && url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) return route.abort();
    if (named && url.pathname === "/.well-known/nswp.json") return fulfill(route, { status: 200, contentType: TYPES[".json"], headers: { ...siteRules(DIST)(url.pathname), "access-control-allow-origin": "*" }, body: namedManifest });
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
  for (const v of [ada, ben, cara]) await v.ctx.close();

  // ---- J. A room that shows only named people.
  const ada2 = await visitor("Ada", { named: true, holdPass: true });
  const joined = async (v) => {
    const r = await until(async () => (await v.room())?.self ?? null, 15000);
    if (!r) await v.ev(() => window.__nswpTest.controls.run("room-join")).catch(() => null);
    return until(async () => (await v.room())?.self ?? null, 90000);
  };
  const ADA2 = await joined(ada2);
  check("J: Ada, signed in, joins the room that shows only named people", !!ADA2 && (await ada2.ev(() => window.__nswpTest.gate?.()?.namedOnly)) === true, { self: ADA2, gate: await ada2.ev(() => window.__nswpTest.gate?.()) });
  await ada2.say("cyberspace:in", { at: [3, 0, 4], f: "named" });
  const ben2 = await visitor("Ben", { named: true });
  await ben2.hear("cyberspace:in");
  const BEN2 = await joined(ben2);
  // Ada's kit shows Ben once his pass checks out, and tells him her value then; her own pass is still held.
  const valSent = await until(async () => (await ada2.ev(() => window.__sentWords)).find(([w, , free]) => w === "val:" && !free), 60000);
  await ben2.page.waitForTimeout(1500);
  const early = { log: await ben2.log("cyberspace:in"), shown: (await ben2.room())?.members ?? [] };
  check("J: Ada's value reached Ben before her pass, and he hears nothing of her yet", !!BEN2 && !!valSent && early.log.length === 0 && !early.shown.includes(ADA2), { valSent, early, sent: await ada2.ev(() => window.__sentWords) });
  await ada2.ev(() => window.__releasePass());
  const after = await until(async () => last(await ben2.log("cyberspace:in"), ADA2), 15000);
  check("J: once her pass checks out, Ben hears her value, as she said it, with nothing said again", JSON.stringify(after?.[1]) === JSON.stringify({ at: [3, 0, 4], f: "named" }) && (await ada2.ev(() => window.__sentWords)).filter(([w]) => w === "val:").length === 1, { after, sent: await ada2.ev(() => window.__sentWords) });
  check("J: no page errors", [...ada2.errors, ...ben2.errors].length === 0, [...ada2.errors, ...ben2.errors]);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`room-say: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`room-say: ${Object.keys(results).length} checks, all as expected`);
