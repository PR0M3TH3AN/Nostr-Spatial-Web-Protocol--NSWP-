// A world's own values said to its room, in a Godot world (`Nswp.room_say`, `Nswp.room_hear` and the signal
// `room_heard`; engine-room-values.ts; protocol/06-rooms.md, "A world's own values"). Three visitors, Ada, Ben and
// Cara, each in a browser of their own, in this checkout's export of the Godot example (the Foundry), which hears
// `foundry:note` and is asked by this script to say one (`window.nswpRoomSay`). What should hold:
//   A. Ada and Ben join the room and see each other.
//   B. Ada says a name that isn't hers to say (the kit's own `juke:`) and a value over 4096 bytes: false, each time.
//   C. Ada says foundry:note: true, and Ben's world hears it from her session key, as she said it, through GDScript.
//   D. Cara joins later: her world hears Ada's foundry:note as it is now, with nothing said again.
//   E. Ada lets it go (null): Ben's and Cara's worlds are told, and keep nothing of hers.
//   F. Ada says it again, then leaves: Ben's and Cara's worlds are told, and keep nothing of hers.
//   G. Nothing of it went to the relay: no event the relay saw has the name or a value in it.
// What is real: the Godot example as exported here, its add-on, the kit's engine script and the room in it, a real
// Chrome's WebRTC between the three. Made up: the relay (this script's). Godot's two audio worklets come from the
// local sites service at the Foundry's own port, so that service has to be up. Nothing else is fetched from anywhere:
// every other request is refused and listed. Not a trial of presses: the script asks the page directly.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-room-say.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const FOUNDRY = `https://${HOST}:${process.env.FOUNDRY_PORT ?? 4309}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".css": "text/css", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const NAME = "foundry:note";
// Its own time limit, whatever happens: a trial never holds the machine.
setTimeout(() => {
  console.error("godot-room-say: out of time (8 minutes)");
  process.exit(2);
}, 8 * 60_000).unref();

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`godot-room-say: failed: ${name}: ${JSON.stringify(got ?? null).slice(0, 900)}`));
};

// ---- The stand-in relay: what is published is kept and passed on; a room's own talk is passed on only.
const relay = [];
const seenByRelay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const relayed = (ws) =>
  ws.onMessage((raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (m[0] === "EVENT") {
      const e = m[1];
      seenByRelay.push(JSON.stringify(e));
      if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
      ws.send(JSON.stringify(["OK", e.id, true, ""]));
      for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
    } else if (m[0] === "REQ") {
      const filters = m.slice(2);
      for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
      subs.add({ ws, id: m[1], filters });
    } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE " + HOST, "--disable-features=WebRtcHideLocalIpsWithMdns"] });
const elsewhere = new Set();
/** A visitor's page in the Foundry, its relays this script's. */
const open = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 600 } });
  await ctx.routeWebSocket(/^wss?:\/\//, relayed);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== FOUNDRY) {
      // Refused, every one: the sign-in page and the voice servers the kit would reach for are not here.
      elsewhere.add(`${url.origin}${url.pathname}`);
      return route.abort();
    }
    const p = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(DIST, p));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => { if (/SCRIPT ERROR|Parse Error/i.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
  await page.goto(`${FOUNDRY}/`, { timeout: 180000, waitUntil: "domcontentloaded" });
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 30000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(250); } };
  if (!(await until(() => ev(() => JSON.parse(window.nswpExample ?? "{}").ready === true), 240000))) throw new Error(`${name}: the Godot example never came up. Is the local sites service up? Godot's audio worklets come from it.`);
  const report = () => ev(() => JSON.parse(window.nswpExample ?? "{}"));
  // In the room as it arrives (protocol/06-rooms.md, "Arriving in the room"): Join pressed only where it didn't join.
  const joinRoom = async () => {
    for (let i = 0; i < 40; i++) {
      const joined = await ev(() => { try { return JSON.parse(window.NSWP.view()).sections.some((s) => s.items.some((i) => i.id === "room-join" && /Leave/.test(i.label))); } catch { return false; } }).catch(() => false);
      if (joined) return;
      await page.waitForTimeout(250);
    }
    await ev(() => window.NSWP.run("room-join"));
  };
  let n = 0;
  /** This world says a value to the room, through its GDScript: what `room_say` gave, once it has been asked. */
  const say = async (name, value) => {
    await ev(([nm, val, k]) => (window.nswpRoomSay = JSON.stringify([nm, val, k])), [name, value, ++n]);
    // Asked on the world's next report, a few frames on.
    await page.waitForTimeout(600);
    return (await report()).room_said;
  };
  return { name, ctx, page, errors, ev, until, report, joinRoom, say };
};
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** The same value, whatever order its keys come in: Godot's dictionaries write theirs sorted. */
const same = (a, b) => {
  const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain(v[k])])) : v);
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b));
};

try {
  const ada = await open("Ada");
  const ben = await open("Ben");
  await ada.joinRoom();
  await ben.joinRoom();
  const both = await ben.until(async () => ((await ben.report()).info?.people ?? []).length === 1 && ((await ada.report()).info?.people ?? []).length === 1, 60000);
  const adaKey = (await ada.report()).info?.me;
  check("A. Ada and Ben join the room and see each other", !!both && typeof adaKey === "string", { ada: (await ada.report()).info, ben: (await ben.report()).info });

  const juke = await ada.say("juke:x", 1);
  await pause(1200);
  const big = await ada.say(NAME, "x".repeat(4200));
  check("B. Ada's world says the kit's own juke: and a value over 4096 bytes: false, each time", juke === false && big === false, { juke, big });

  await pause(1200);
  const note = { hello: "from the Foundry", at: [1, 2] };
  const said = await ada.say(NAME, note);
  const heard = await ben.until(async () => same((await ben.report()).notes?.[adaKey], note), 20000);
  check("C. Ada's world says foundry:note: true, and Ben's world hears it from her session key, as she said it", said === true && !!heard, { said, benNotes: (await ben.report()).notes, adaKey });

  const cara = await open("Cara");
  await cara.joinRoom();
  const caraHeard = await cara.until(async () => same((await cara.report()).notes?.[adaKey], note), 30000);
  check("D. Cara joins later: her world hears Ada's foundry:note as it is now", !!caraHeard, { caraNotes: (await cara.report()).notes, info: (await cara.report()).info });

  await pause(1200);
  const letGo = await ada.say(NAME, null);
  const goneE = await ben.until(async () => !((await ben.report()).notes ?? {})[adaKey] && !((await cara.report()).notes ?? {})[adaKey], 20000);
  check("E. Ada lets it go (null): Ben's and Cara's worlds keep nothing of hers", letGo === true && !!goneE, { letGo, ben: (await ben.report()).notes, cara: (await cara.report()).notes });

  await pause(1200);
  const again = await ada.say(NAME, "once more");
  const back = await ben.until(async () => (await ben.report()).notes?.[adaKey] === "once more" && (await cara.report()).notes?.[adaKey] === "once more", 20000);
  await ada.ctx.close();
  const goneF = await ben.until(async () => !((await ben.report()).notes ?? {})[adaKey] && !((await cara.report()).notes ?? {})[adaKey], 60000);
  check("F. Ada says it again, then leaves: Ben's and Cara's worlds are told, and keep nothing of hers", again === true && !!back && !!goneF, { again, back, ben: (await ben.report()).notes, cara: (await cara.report()).notes });

  const leaked = seenByRelay.filter((e) => e.includes(NAME) || e.includes("from the Foundry") || e.includes("once more"));
  check("G. nothing of it went to the relay", seenByRelay.length > 0 && leaked.length === 0, { events: seenByRelay.length, leaked: leaked.map((e) => e.slice(0, 200)) });
  check("no page or script errors", [ada, ben, cara].every((v) => v.errors.length === 0), [...ada.errors, ...ben.errors, ...cara.errors]);
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, refused: [...elsewhere] }, null, 1));
if (fail.length) {
  console.error(`godot-room-say: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`godot-room-say: ${Object.keys(results).length} checks, all as expected`);
