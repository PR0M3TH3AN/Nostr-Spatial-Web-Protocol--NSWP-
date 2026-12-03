// The twelve hats as our own items (docs/backlog/hats.md; the Docent's phase 3, slice 6): one of them worn on a Docent
// from this checkout's own files, as they go out. sites/items/hats.json says each as `make-items` wrote it; the party
// hat's input is signed here with a throwaway key (never the publisher's, which signs them at the owner's word), and
// kept by this script's stand-in relay. Its file is this build's own: the Grove's /items/<sha256>.glb, under the
// Grove's content rules as built (dist/vercel.json). Ada (by name) puts it on; Ben sees it on her Docent's head, fetched
// from there and from nowhere else. A picture of Ben's view goes to SHOTS.
//
// What is real: this checkout's Grove as built, its /items/, its rules, the kit, a real Chrome (SwiftShader). Nothing
// is published or sent anywhere.
//
//   node scripts/make-items.mjs && npm run build && npm run trial -- trials/hat-items.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".md": "text/plain" };
const hats = JSON.parse(readFileSync(join(NSWP, "sites", "items", "hats.json"), "utf8"));
const party = hats.find((h) => h.d === "party");
if (!existsSync(join(DIST, "items", `${party.model.sha256}.glb`))) throw new Error("Build the sites after make-items first: node scripts/make-items.mjs && npm run build");
const shots = join(SHOTS, "hat-items");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`hat-items: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const makerKey = crypto.getRandomValues(new Uint8Array(32));
const partyEvent = core.finalizeEvent(core.buildItem({ ...party, now: Math.floor(Date.now() / 1000) }), makerKey);
const COORD = `37303:${partyEvent.pubkey}:party`;
results["the party hat, as hats.json says it"] = { size: party.size, tints: party.tints.map((t) => t.slot), model: party.model.url };

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  // ------------------------------------------------------------------ the room
  const relay = [];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const fetched = [];
  const elsewhere = new Set();
  const visitor = async (name, arrival = null) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((raw) => {
        let m;
        try {
          m = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (m[0] === "EVENT") {
          const e = m[1];
          if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
          ws.send(JSON.stringify(["OK", e.id, true, ""]));
          for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
        } else if (m[0] === "REQ") {
          const filters = m.slice(2);
          for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
          ws.send(JSON.stringify(["EOSE", m[1]]));
          subs.add({ ws, id: m[1], filters });
        } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
      }),
    );
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      // The kit's own file host for items is the Grove's /items/: answered from this build of it, under its rules.
      const isItems = url.origin === REAL && url.pathname.startsWith("/items/");
      if (url.origin !== WORLD && !isItems) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      if (url.pathname.startsWith("/items/")) fetched.push(`${name}:${url.pathname}`);
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram/i.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
    await page.goto(arrival ? core.buildArrivalUrl(`${WORLD}/`, { entry: "main-entrance", ...arrival }) : `${WORLD}/`, { timeout: 60000 });
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(800);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    return { name, page, errors, ev, info: () => ev(() => window.__nswpTest.roomInfo()) };
  };
  relay.push(partyEvent);
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const adaKey = crypto.getRandomValues(new Uint8Array(32));
  const sessionKey = crypto.getRandomValues(new Uint8Array(32));
  const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(sessionKey), origin: `${WORLD}/`, createdAt: Math.floor(Date.now() / 1000), name: "Ada" }), adaKey);
  const ada = await visitor("Ada", { airlock: "https://client.example/airlock/", pass, sessionKey: hex(sessionKey) });
  const ben = await visitor("Ben");
  await ada.ev(() => window.__nswpTest.controls.run("room-join"));
  await ada.page.waitForTimeout(2000);
  await ben.ev(() => window.__nswpTest.controls.run("room-join"));
  const until = async (who, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await who.info().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await who.page.waitForTimeout(250);
    }
  };
  check("Ben sees Ada", !!(await until(ben, (people) => people.length === 1)), await ben.info());
  const worn = await ada.ev(([c]) => window.__nswpTest.wear(c, { cone: "#3fd2ff", pom: "#ffe14d" }), [COORD]);
  check("Ada puts the party hat on, by its item note", worn?.ok === true, worn);
  check("Ben sees it on her Docent's head", !!(await until(ben, (people) => people[0]?.hatDrawn === true, 30000)), (await ben.info())[0]);
  const hatFetches = fetched.filter((f) => f.endsWith(`${party.model.sha256}.glb`));
  check("its file is fetched from the Grove's own /items/, by its hash, as built", hatFetches.includes(`Ben:/items/${party.model.sha256}.glb`), fetched);
  // Face to face, for a picture of her hat.
  const at = await ben.ev(() => window.__nswpTest.where());
  await ben.ev(() => window.__nswpTest.face(0, -8));
  await ada.ev(([x, z]) => window.__nswpTest.teleport(x, z), [at[0], at[1] - 1.6]);
  await ada.ev(() => window.__nswpTest.face(180));
  await ben.page.waitForTimeout(3000);
  await ben.page.screenshot({ path: join(shots, "ben-sees-ada-in-the-party-hat.png") });
  const off = await ada.ev(() => window.__nswpTest.wear(""));
  check("and takes it off: Ben sees no hat", off?.ok === true && !!(await until(ben, (people) => people[0]?.hatDrawn === false, 15000)), (await ben.info())[0]);
  check("nothing fetched from anywhere but the world and its /items/", [...elsewhere].every((o) => o === "https://bitlogin.network" || o === "https://client.example" || /^https:\/\/bitblocks-ice\./.test(o)), [...elsewhere]);
  check("no page errors and no shader errors", ada.errors.length + ben.errors.length === 0, [...ada.errors, ...ben.errors]);
  await ada.page.context().close();
  await ben.page.context().close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hat-items: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hat-items: ${Object.keys(results).length - 1} checks, all as expected`);
