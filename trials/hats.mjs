// Hats, worn on the Docent's head (protocol/17-items.md, "Worn things"), in two halves.
//
// The room: Ada (by name, with a pass) and Ben (a guest), in this checkout's build of the Grove, both join its room.
// The artist's party hat (bitportal-art 552b432, `assets/robot/docent/hats/party.glb`, read here and never copied)
// is signed as a throwaway item with a throwaway key made here, and kept only by the stand-in relay in this script;
// its file is served by this script at the kit's own file host's address, which is never reached. Both visitors have
// a stand-in bag with it in (`__nswpTrial.has`, taken only on this machine's names). What should happen: Ada wears
// it with one press on it in her Bag and chooses her own colours there; Ben sees it on her Docent's head, in her
// colours, in place of her look's accessory; she takes it off with another press and her accessory is back. A hat
// over the limits (a held thing's model, signed as a hat) is not worn, and a plain line says why. Pictures of Ben's
// view, and Ada's selfie, go to SHOTS.
//
// The crowd: trials/docent-entry.ts's page, fifty Docents from 2 m to 40 m each wearing one of the artist's twelve
// hats in turn: those drawn near wear theirs, the far ones (level 2) none. Pictures: fifty, and four close.
//
// What is real: the kit's code, the artist's files, this checkout's Grove, a real Chrome (SwiftShader). Nothing is
// published or sent anywhere: the relay and the file host are this script.
//
//   npm run build && npm run trial -- trials/hats.mjs     (BITPORTAL_ART: the bitportal-art checkout, if not beside this one)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const ART = process.env.BITPORTAL_ART ?? resolve(NSWP, "..", "bitportal-art");
const HATS = join(ART, "assets", "robot", "docent", "hats");
if (!existsSync(join(HATS, "party.glb"))) throw new Error(`The artist's hats aren't at ${HATS}: set BITPORTAL_ART to the bitportal-art checkout (552b432 or later)`);
const WORLD = "https://grove.localhost";
const CROWD = "https://hats.localhost";
// The kit's own file host (core FILE_HOSTS): a hat's file is asked for here by its hash. Answered by this script.
const FILES = "https://grove.bitblocks.network/items/";
const DIST = join(NSWP, "sites", "grove", "dist");
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".md": "text/plain" };
if (!existsSync(join(DIST, "docent", "kit", "docent.glb"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "hats");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// ---- The throwaway items: the party hat, and a held thing's model signed as a hat, over a hat's limits.
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const makerKey = crypto.getRandomValues(new Uint8Array(32));
const maker = core.getPublicKey(makerKey);
const served = new Map();
const hatItem = (d, title, bytes, tints) => {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  served.set(sha256, bytes);
  const measured = core.measureGlb(new Uint8Array(bytes));
  const template = core.buildItem({ d, title, model: { url: `${FILES}${sha256}.glb`, sha256 }, size: measured.size, behaviors: ["wearable"], fits: ["head"], tints, now: Math.floor(Date.now() / 1000) });
  if (!template) throw new Error(`${d}: not an item`);
  return { event: core.finalizeEvent(template, makerKey), coordinate: `37303:${maker}:${d}`, sha256 };
};
const party = hatItem("party", "Party hat", readFileSync(join(HATS, "party.glb")), [
  { slot: "cone", label: "Cone", color: "#ff5fa2" },
  { slot: "stripes", label: "Stripes", color: "#ffffff" },
  { slot: "pom", label: "Pom", color: "#ffe14d" },
]);
const bigModel = join(NSWP, "sites", "items", "models", "1ec9a7f25ee3851e7531a715e9a9a701b3ad4b1dacf927d19f33b8f07fe131be.glb");
const big = hatItem("big-hat", "Big hat", readFileSync(bigModel), []);
results["the party hat, as signed for this trial"] = { coordinate: party.coordinate, sha256: party.sha256, size: party.event.tags.find((t) => t[0] === "size") };

// The crowd's page, bundled from the kit's source.
const work = mkdtempSync(join(tmpdir(), "hats-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "docent-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "crowd.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/crowd.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  // ------------------------------------------------------------------ the room
  const relay = [party.event, big.event];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && (!f.ids || f.ids.includes(e.id)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const fetched = [];
  const elsewhere = new Set();
  const visitor = async (name, arrival = null) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
    await ctx.addInitScript(`if (location.origin === ${JSON.stringify(WORLD)}) window.__nswpTrial = { has: ${JSON.stringify([party.coordinate, big.coordinate])} };`);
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
      if (url.href.startsWith(FILES)) {
        fetched.push(`${name}:${url.pathname}`);
        const bytes = served.get(url.pathname.slice("/items/".length).replace(/\.glb$/, ""));
        return bytes ? route.fulfill({ status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: bytes }) : route.fulfill({ status: 404, body: "" });
      }
      if (url.origin !== WORLD) {
        elsewhere.add(url.origin);
        return route.abort();
      }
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
    // Everything the world says to them, kept for the checks.
    await page.evaluate(() => {
      window.__said = [];
      window.__nswpTest.controls.onSay((t) => window.__said.push(t));
    });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    return { name, page, errors, ev, info: () => ev(() => window.__nswpTest.roomInfo()), said: () => ev(() => window.__said.slice()) };
  };
  // Ada goes by name, a throwaway key and a pass for this world. Her session key is one whose look wears an
  // accessory, so that the hat is seen to take its place and to give it back.
  let sessionKey;
  do sessionKey = crypto.getRandomValues(new Uint8Array(32));
  while (core.generatedLook(core.getPublicKey(sessionKey)).accessory === "none");
  const adaKey = crypto.getRandomValues(new Uint8Array(32));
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
      await who.page.waitForTimeout(400);
    }
  };
  const seen = await until(ben, (people) => people.length === 1 && people[0].figure === "docent" && people[0].visible && people[0].screens);
  check("Ben sees Ada as the Docent", !!seen, await ben.info());
  const accessory = (await ben.info())[0]?.look?.accessory;
  check("Ben sees her look's own accessory on her head to begin with", !!(await until(ben, (people) => people[0]?.screens?.head === "accessory")), { accessory, screens: (await ben.info())[0]?.screens });

  // Face to face, a step and a half apart, so the pictures show her head.
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.face(0), window.__nswpTest.teleport(x, z + 1.6)), [ax, az]);
  await ada.ev(() => window.__nswpTest.face(180, -5));
  await ben.page.waitForTimeout(2000);
  await ben.page.screenshot({ path: join(shots, "1-ben-sees-ada-with-her-accessory.png") });

  // One press on the party hat in her Bag puts it on.
  const tile = `bag-${maker.slice(0, 8)}-party`;
  const bagged = await (async () => {
    for (let i = 0; i < 60; i++) {
      if (await ada.ev((id) => window.__nswpTest.controls.view().sections.some((s) => s.id === "bag" && s.items.some((x) => x.id === id)), tile)) return true;
      await ada.page.waitForTimeout(500);
    }
    return false;
  })();
  check("the party hat is in Ada's Bag, by its signed description", bagged);
  await ada.ev((id) => window.__nswpTest.controls.run(id), tile);
  const wornSaid = await (async () => {
    for (let i = 0; i < 60; i++) {
      const s = await ada.said();
      if (s.some((t) => /wearing Party hat/.test(t))) return s;
      await ada.page.waitForTimeout(400);
    }
    return ada.said();
  })();
  check("one press on it in her Bag: she wears it, and is told so", wornSaid.some((t) => t === "You are wearing Party hat. People here see it on your head."), wornSaid);
  const card = await ada.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items.filter((x) => /^bag-(off|wear|hold|away)/.test(x.id)).map((x) => [x.id, x.label]));
  check("its card says Take off, and nothing of holding it", card?.some(([id, label]) => id === "bag-off" && label === "Take Party hat off") && !card.some(([id]) => id === "bag-hold"), card);
  // Her own colours, chosen in the Bag: the cone twice along the palette, the pom once.
  for (const id of ["bag-tint-cone", "bag-tint-cone", "bag-tint-pom"]) {
    await ada.ev((x) => window.__nswpTest.controls.run(x), id);
    await ada.page.waitForTimeout(300);
  }
  const chosen = await ada.ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.find((s) => s.id === "bag").items.filter((x) => x.id.startsWith("bag-tint-")).map((x) => [x.id.slice(9), x.color])));
  results["the colours Ada chose"] = chosen;
  const onHer = await until(ben, (people) => people[0]?.hatDrawn && people[0]?.wearTints?.cone === chosen.cone && people[0]?.wearTints?.pom === chosen.pom && people[0]);
  results["the hat Ben sees on her"] = onHer && { wearing: onHer.wearing, wearTints: onHer.wearTints, hatColours: onHer.hatColours, screens: onHer.screens };
  check("Ben sees it on her Docent's head, in place of her accessory", onHer?.wearing === party.coordinate && onHer?.screens?.head === "hat", (await ben.info())[0]);
  check("in her colours: the cone as she chose, the stripes as its maker made them, the pom glowing in hers", onHer?.hatColours?.cone === chosen.cone && onHer?.hatColours?.stripes === "#ffffff" && onHer?.hatColours?.pom === `${chosen.pom} glowing ${chosen.pom}`, onHer?.hatColours);
  await ben.page.waitForTimeout(1500);
  await ben.page.screenshot({ path: join(shots, "2-ben-sees-ada-in-her-party-hat.png") });
  // Her selfie: her own Docent wears it too. Ben steps out of the way first: the camera is held out where he stands.
  await ben.ev(([x, z]) => window.__nswpTest.teleport(x + 3, z + 4), [ax, az]);
  await ada.page.waitForTimeout(1500);
  check("her own Docent, for her selfie, wears it", (await ada.ev(() => window.__nswpTest.selfDocent()?.wearing)) === party.coordinate, await ada.ev(() => window.__nswpTest.selfDocent()));
  await ada.ev(() => window.__nswpTest.controls.run("camera-selfie"));
  const selfie = await (async () => {
    for (let i = 0; i < 60; i++) {
      const got = await ada.ev(async () => {
        const last = window.__nswpTest.camera?.last?.();
        if (!last || last.kind !== "selfie") return null;
        const bytes = new Uint8Array(await last.blob.arrayBuffer());
        let bin = "";
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin);
      });
      if (got) return got;
      await ada.page.waitForTimeout(500);
    }
    return null;
  })();
  check("Ada takes a selfie in it", !!selfie && selfie.length > 1000, selfie?.length ?? null);
  if (selfie) writeFileSync(join(shots, "3-ada-selfie-in-her-party-hat.jpg"), Buffer.from(selfie, "base64"));

  // Back in front of her. Another press on it takes it off: her accessory is back.
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z + 1.6), window.__nswpTest.face(0)), [ax, az]);
  await ada.ev((id) => window.__nswpTest.controls.run(id), tile);
  check("another press takes it off: Ben sees her look's accessory again", !!(await until(ben, (people) => people[0]?.wearing === null && !people[0]?.hatDrawn && people[0]?.screens?.head === "accessory")), (await ben.info())[0]);
  check("and she is told", (await ada.said()).includes("Party hat is off."), (await ada.said()).slice(-3));
  await ben.page.waitForTimeout(1200);
  await ben.page.screenshot({ path: join(shots, "4-ben-sees-ada-with-it-off.png") });

  // A hat over the limits: not worn, and said why, plainly.
  await ada.ev((id) => window.__nswpTest.controls.run(id), `bag-${maker.slice(0, 8)}-big-hat`);
  const refused = await (async () => {
    for (let i = 0; i < 60; i++) {
      const line = (await ada.said()).find((t) => t.startsWith("Big hat isn't worn"));
      if (line) return line;
      await ada.page.waitForTimeout(400);
    }
    return null;
  })();
  results["what Ada is told of a hat over the limits"] = refused;
  check("a hat over a hat's limits is not worn, and a plain line says why", refused === "Big hat isn't worn: it has 420 KB of 100 KB at most, 5,680 triangles of 800 at most, 14 parts of 8 at most, 10 materials of 4 at most.", refused);
  await ben.page.waitForTimeout(2500);
  check("and Ben sees no hat on her", (await ben.info())[0]?.hatDrawn === false, (await ben.info())[0]);

  results["what was fetched of the hats, by whom"] = fetched;
  check("each fetched the party hat by its hash from the file host its item names, under the item rules", fetched.includes(`Ada:/items/${party.sha256}.glb`) && fetched.includes(`Ben:/items/${party.sha256}.glb`), fetched);
  check("nothing else was asked for elsewhere", [...elsewhere].every((o) => o === "https://bitlogin.network" || o === "https://client.example" || /^https:\/\/bitblocks-ice\./.test(o)), [...elsewhere]);
  check("no page errors and no shader errors in the room", ada.errors.length + ben.errors.length === 0, [...ada.errors, ...ben.errors]);
  await ada.page.context().close();
  await ben.page.context().close();

  // ------------------------------------------------------------------ the crowd
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== CROWD) return route.abort();
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : url.pathname.startsWith("/hats/") ? join(HATS, url.pathname.slice("/hats/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    // Under a world's own content rules (the Grove's, as built), as a Docent always is on a live site.
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: siteRules(join(NSWP, "sites", "grove", "dist"))(url.pathname), body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${CROWD}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
  const twelve = readdirSync(HATS).filter((f) => f.endsWith(".glb")).sort().map((f) => `/hats/${f}`);
  const cost = {};
  check("fifty Docents without hats", await page.evaluate(() => window.docentTrial.setup(50, "crowd")));
  cost.bare = await page.evaluate(() => window.docentTrial.measure(60));
  check("fifty Docents, each in one of the twelve hats", await page.evaluate((h) => window.docentTrial.setup(50, "crowd", h), twelve));
  cost.hats = await page.evaluate(() => window.docentTrial.measure(60));
  for (const c of Object.values(cost)) delete c.drawMs;
  results.cost = cost;
  const near = cost.hats.levels[0] + cost.hats.levels[1];
  check("of fifty, those drawn near wear their hats and the far ones (level 2) none, nor an accessory", cost.hats.hats === near && cost.hats.accessories === 0 && cost.hats.levels[2] > 0, cost.hats);
  check("a hat's draw calls are only the near ones': at most three each (a material to a colour)", cost.hats.calls - cost.bare.calls <= 3 * near, { bare: cost.bare.calls, hats: cost.hats.calls, near });
  await page.evaluate(() => window.docentTrial.look([0, 2.2, 7], [0, 1.2, -6]));
  await page.screenshot({ path: join(shots, "5-crowd-fifty-in-hats.png"), timeout: 120000 });
  for (const [i, set] of [twelve.slice(0, 4), twelve.slice(4, 8), twelve.slice(8, 12)].entries()) {
    await page.evaluate((h) => window.docentTrial.setup(4, "facing", h), set);
    await page.evaluate(() => window.docentTrial.look([0, 1.65, 5.4], [0, 1.25, 2]));
    await page.screenshot({ path: join(shots, `6-four-in-hats-${i + 1}.png`), timeout: 120000 });
  }
  check("no page errors on the crowd's page", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hats: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hats: ${Object.keys(results).filter((k) => results[k] === "ok").length} checks, all as expected`);
