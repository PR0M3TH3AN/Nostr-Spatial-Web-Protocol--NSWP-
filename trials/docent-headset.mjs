// The Docent driven by a headset (docs/plans/docent-figure.md, phase 2), slice by slice.
//
// Piece B, step 2: Fay then holds the six as they would be signed again, saying where each is held from, signed here by
// a stand-in maker's key made for the run; Ben sees each held by the grip it says.
//
// The kit's turn at things held (docs/backlog/how-things-are-held.md, piece A): Fay, at a desk, holds the brass
// lantern, the tin mug and the dart blaster in turn, and Ada, in her made-up headset, the dart blaster. What should
// happen: Ben sees each in their Docent's right palm by the grip worked out from what the item says, upright and
// facing the way she faces at the desk, the blaster carried before her with her left hand cupped under it, her hand
// closed round it; and Ada's in her Docent's palm where her right hand grips. The six items are the starter items
// as signed (sites/items/*.event.json), answered by the stand-in relay, their models served from sites/items/models.
//
// Slice 2, the size read and said: in this checkout's build of the Grove, three visitors in made-up Quest 3s (iwer)
// and one at a desk, all in its room, with this script as the stand-in relay. Ada stands with her eyes at 1.80 m and
// her arms held out, 0.66 m from shoulder to wrist (longer than the 0.635 a reader takes until it sees one); Cal sits, his eyes at 1.15 m and his reach 0.60 m; Dee stands at
// 1.70 m with "Drawn at my own size" off. What should happen: Ada's and Cal's headsets read their sizes and the room
// is told (Cal as seated, standing as tall as his reach says); Ben, at the desk, sees their Docents grow to them,
// eased, never at a jump, Ada's eye at hers and its wrists where her hands are; Dee's size is never read or said,
// and Ben sees the standard Docent; and each keeps what was read under `nswp:size`, Dee nothing.
//
// Slice 1, the fit:
// trials/docent-entry.ts's page: five Docents side by side, facing the camera, each drawn to a size, with a red line
// at the eye height each is drawn to. A 1.40 m player (eye 1.31 m), the shortest legs alone can make (1.42), as
// built (no size), the tallest legs alone can make (1.73) and a 2.00 m player (eye 1.87 m). Each eye height is
// 0.936 of the player's height and each reach 0.33 of it (a person's proportions). What should happen: each stands
// upright on the floor, knees near straight, its eye at its line; its arms held out reach as far as its size; and
// the factors are the file's own (the legs, then the body by at most eight percent, then the arms).
//
// What is real: the kit's code and the artist's file, in a real Chrome (SwiftShader). Nothing is fetched from
// anywhere else.
//
//   npm run trial -- trials/docent-headset.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const GROVE = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "docent", "kit", "docent.glb"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const THREE = await import(`${NSWP}/node_modules/three/build/three.module.js`);
// The made-up Quest 3's controllers: where each grip is from its target ray (iwer's own numbers, column-major).
const { metaQuestTouchPlus } = await import(`${NSWP}/node_modules/iwer/lib/device/configs/controller/meta.js`);
/**
 * Where a made-up controller's target ray goes so that its grip (WebXR's grip space) is where a person's is, arms
 * held out to each side at shoulder height, palms down, thumbs forward: a hand's length past the wrist (the Docent's
 * palm node: 6.35 cm on along the hand, 3 cm out of the palm). The grip's -Y runs out along the arm, its -Z is the
 * thumb's way, and the back of a left hand faces its -X (of a right hand, its +X).
 */
const rayFor = (side, wrist) => {
  const s = side === "left" ? -1 : 1;
  const x = new THREE.Vector3(0, s, 0);
  const y = new THREE.Vector3(-s, 0, 0);
  const grip = new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y));
  grip.setPosition(wrist[0] + s * 0.0635, wrist[1] - 0.03, wrist[2]);
  const ray = grip.multiply(new THREE.Matrix4().fromArray(metaQuestTouchPlus.layout[side].gripOffsetMatrix).invert());
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  ray.decompose(at, turn, new THREE.Vector3());
  return { at: at.toArray(), turn: turn.toArray() };
};

const SITE = "https://docent-sizes.localhost";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
const shots = join(SHOTS, "docent-headset");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const work = mkdtempSync(join(tmpdir(), "docent-headset-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "docent-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "crowd.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/crowd.js"></script>');

// Players by height: eye 0.936 of it, reach (shoulder to wrist) 0.33 of it. Null: no size, the Docent as built.
const players = [
  { name: "a 1.40 m player", height: 1.4 },
  { name: "the shortest legs alone make", eye: 1.42, reach: 0.47 },
  { name: "as built", size: null },
  { name: "the tallest legs alone make", eye: 1.73, reach: 0.61 },
  { name: "a 2.00 m player", height: 2.0 },
].map((p) => ({ ...p, size: p.size === null ? null : p.height ? { eye: Math.round(p.height * 0.936 * 1000) / 1000, reach: Math.round(p.height * 0.33 * 1000) / 1000 } : { eye: p.eye, reach: p.reach } }));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== SITE) return route.abort();
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    // Under a world's own content rules (the Grove's, as built), as a Docent always is on a live site.
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: siteRules(join(NSWP, "sites", "grove", "dist"))(url.pathname), body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${SITE}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });

  const sizes = players.map((p) => p.size);
  check("five Docents drawn, four to a size", await page.evaluate((s) => window.docentTrial.setup(5, "sizes", [], s), sizes));
  await page.evaluate(() => window.docentTrial.measure(60));
  const stood = await page.evaluate(() => window.docentTrial.stances());
  results.stood = stood.map((s, i) => ({ player: players[i].name, asked: players[i].size, eye: s.eye, knees: s.knees, feetUp: s.feetUp, fit: s.fit && { thigh: +s.fit.legs.thigh.toFixed(3), shin: +s.fit.legs.shin.toFixed(3), upperArm: +s.fit.upperArm.toFixed(3), forearm: +s.fit.forearm.toFixed(3), body: +s.fit.body.toFixed(3), eye: +s.fit.eye.toFixed(3), reach: +s.fit.reach.toFixed(3) } }));
  check("each stands upright on the floor: knees near straight, feet on it", stood.every((s) => Math.max(...s.knees) < 15 && Math.abs(s.feetUp) < 0.03), results.stood);
  check("each one sized has its eye at its player's, within 3 cm", stood.every((s, i) => !players[i].size || Math.abs(s.eye - players[i].size.eye) < 0.03), results.stood);
  const [p140, short, , tall, p200] = stood.map((s) => s.fit);
  check("a 1.40 m player: the shortest legs, the body made smaller (no less than 0.92)", p140.legs.thigh === 0.78 && p140.legs.shin === 0.78 && p140.body >= 0.92 && p140.body < 1, p140);
  check("the shortest and tallest legs alone: no body scale", Math.abs(short.body - 1) < 0.01 && Math.abs(tall.body - 1) < 0.005, { short: short.body, tall: tall.body });
  check("a 2.00 m player: the longest legs, the body made larger (no more than 1.075)", p200.legs.thigh === 1.294 && p200.legs.shin === 1.22 && p200.body > 1 && p200.body <= 1.075, p200);
  check("the arms reach as far as each size asks", [p140, short, tall, p200].every((f, i) => Math.abs(f.reach - [players[0], players[1], players[3], players[4]][i].size.reach) < 0.005), [p140, short, tall, p200].map((f) => f.reach));
  await page.evaluate(() => window.docentTrial.look([0, 1.15, 8.4], [0, 1.0, 1.4]));
  await page.screenshot({ path: join(shots, "1-five-sizes-standing.png"), timeout: 120000 });
  await page.evaluate(() => window.docentTrial.armsOut(true));
  await page.evaluate(() => window.docentTrial.look([0, 1.15, 8.4], [0, 1.0, 1.4]));
  await page.screenshot({ path: join(shots, "2-five-sizes-arms-out.png"), timeout: 120000 });
  check("no page errors", errors.length === 0, errors);
  await ctx.close();

  // ------------------------------------------------------------------ slice 2: the size read and said, in a room
  // The six starter items as signed, for anyone who asks: what a visitor holds is described from its note.
  const ITEMS_DIR = join(NSWP, "sites", "items");
  const itemEvents = readdirSync(ITEMS_DIR).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(ITEMS_DIR, f), "utf8")));
  const itemCoord = (name) => { const e = itemEvents.find((x) => x.tags.some((t) => t[0] === "d" && t[1] === name)); return `${e.kind}:${e.pubkey}:${name}`; };
  // And the six as they would be signed again, saying where each is held from (sites/items/items.json, as
  // make-items.mjs writes it for the owner), signed here by a stand-in maker's key made for this run: never the
  // publisher's. The same models, by the same hashes.
  const core = await import(`${NSWP}/packages/core/dist/index.js`);
  const standIn = new Uint8Array(createHash("sha256").update("docent-headset stand-in maker").digest());
  const againEvents = JSON.parse(readFileSync(join(ITEMS_DIR, "items.json"), "utf8")).map((i) => core.finalizeEvent(core.buildItem({ ...i, now: Math.floor(Date.now() / 1000) }), standIn));
  const coordOf = (e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`;
  const relay = [...itemEvents, ...againEvents];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const GTYPES = { ...TYPES, ".css": "text/css", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
  const visitor = async (name, o = {}) => {
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
    if (o.headset) await c.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    // A made-up bag of the six, for a trial on this machine (`__nswpTrial.has`).
    if (o.has) await c.addInitScript(`if (location.origin === ${JSON.stringify(GROVE)}) window.__nswpTrial = { has: ${JSON.stringify([...itemEvents, ...againEvents].map(coordOf))} };`);
    if (o.off) await c.addInitScript(() => {
      try {
        if (location.origin === "https://grove.localhost") localStorage.setItem("nswp:own-size", "off");
      } catch {
        /* a page that may not keep anything */
      }
    });
    await c.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((raw) => {
        let m;
        try { m = JSON.parse(String(raw)); } catch { return; }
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
    await c.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      // The items' model files, from the kit's own file host as their notes name it.
      if (url.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.glb$/.test(url.pathname)) {
        const model = join(ITEMS_DIR, "models", url.pathname.slice("/items/".length));
        return existsSync(model) ? fulfill(route, { status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: readFileSync(model) }) : fulfill(route, { status: 404, body: "" });
      }
      if (url.origin !== GROVE) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: GTYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(`${name}: ${String(e).slice(0, 200)}`));
    await p.goto(`${GROVE}/`, { timeout: 60000 });
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(() => window.__nswpTest?.crossing?.() === "none" && window.__nswpTest?.state?.ready === true).catch(() => false)) break;
      await p.waitForTimeout(300);
    }
    await p.evaluate(JOIN_ROOM);
    return { name, page: p, errs, ctx: c, ev: (fn, arg) => p.evaluate(fn, arg) };
  };
  const until = async (page, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(300);
    }
  };
  /** Into the made-up headset with a real press of Enter VR, the head and hands where `pose` says, in the floor's space. */
  const intoHeadset = async (v, pose) => {
    await v.ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = v.page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(v.page, () => enter.isVisible(), 15000);
    const box = await enter.boundingBox();
    if (box) await v.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const inside = await until(v.page, () => v.ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    // Arms held out to each side, `reach` from shoulder to wrist (the head faces -Z, its left is -X), from where the
    // Docent's shoulders are: out, down and back of its eye, as its body is scaled (size-reader.ts, `SIZE_READING`
    // and `sizeBody`; packages/sdk/test/docent.test.ts holds those to the file).
    const k = Math.min(1.075, Math.max(0.92, pose.eye / Math.min(1.738, Math.max(1.418, pose.eye))));
    const out = 0.276 * k + pose.reach;
    const y = pose.eye - 0.355 * k;
    const back = 0.243 * k;
    const place = (middle) => v.ev((r) => {
      const d = window.__xr;
      for (const side of ["left", "right"]) {
        d.controllers[side].position.set(...r[side].at);
        d.controllers[side].quaternion.set(...r[side].turn);
      }
    }, { left: rayFor("left", [middle - out, y, back]), right: rayFor("right", [middle + out, y, back]) });
    // The made-up headset draws one eye's view, its camera half the eyes' spacing (3.15 cm) to the left of where the
    // head is set: the kit reads the head where the camera is, as it would a real headset's middle. So the hands are
    // placed from the camera, as a body's are from its head: at once where it will be, then as it is.
    await v.ev((o) => window.__xr.position.set(o.x ?? 0, o.eye, 0), pose);
    await place((pose.x ?? 0) - 0.0315);
    // Read once the camera is where the head was set (a loaded machine draws slowly): its height at the eye, twice.
    let seen = null;
    for (let i = 0; i < 100; i++) {
      await v.page.waitForTimeout(200);
      const now = await v.ev(() => window.__nswpTest.xrHands());
      const settled = Math.abs(now.head[1] - now.floor[1] - pose.eye) < 0.002 && seen && Math.abs(now.head[0] - seen.head[0]) < 0.0005;
      seen = now;
      if (settled) break;
    }
    await place(seen.head[0] - seen.floor[0]);
    return inside;
  };
  const ben = await visitor("Ben");
  const ada = await visitor("Ada", { headset: true });
  const cal = await visitor("Cal", { headset: true });
  const dee = await visitor("Dee", { headset: true, off: true });
  const keys = { ada: await until(ada.page, () => ada.ev(() => window.__nswpTest.selfKey())), cal: await until(cal.page, () => cal.ev(() => window.__nswpTest.selfKey())), dee: await until(dee.page, () => dee.ev(() => window.__nswpTest.selfKey())) };
  check("all four in the room", !!(await until(ben.page, async () => (await ben.ev(() => window.__nswpTest.roomInfo())).length === 3)), await ben.ev(() => window.__nswpTest.roomInfo().length));
  const inA = await intoHeadset(ada, { eye: 1.8, reach: 0.66 });
  // Where her page has her rays and grips, against where this script means her grips to be.
  await ada.page.waitForTimeout(2000);
  const handsA = await ada.ev(() => window.__nswpTest.xrHands());
  results["Ada's head, rays and grips, in her page"] = handsA;
  const kA = 1.8 / 1.738;
  const gripOut = handsA.hands.map((h) => Math.abs(h.grip[0] - handsA.head[0]));
  check("her grips are a hand's length past her wrists, from her head (6.35 cm on)", gripOut.every((d) => Math.abs(d - (0.276 * kA + 0.66 + 0.0635)) < 0.002), gripOut);
  // Side by side in their own rooms' space, a little apart: Dee to Ada's left, Cal to her right.
  const inC = await intoHeadset(cal, { eye: 1.15, reach: 0.6, x: 2.2 });
  const inD = await intoHeadset(dee, { eye: 1.7, reach: 0.6, x: -2.2 });
  check("Ada, Cal and Dee are in their made-up headsets", !!(inA && inC && inD), { inA, inC, inD });
  const seen = (key) => ben.ev((k) => window.__nswpTest.roomInfo().find((p) => p.pubkey === k) ?? null, key);
  // Ada's Docent's drawn eye height, as Ben's page draws it, every tenth of a second: kept in his page, so that a slow
  // round trip from this script on a loaded machine can't miss it growing.
  await ben.ev((k) => {
    window.__grew = [];
    setInterval(() => {
      const eye = window.__nswpTest.roomInfo().find((p) => p.pubkey === k)?.drawnSize?.eye;
      if (typeof eye === "number" && window.__grew.at(-1) !== eye) window.__grew.push(eye);
    }, 100);
  }, keys.ada);
  // Read after five seconds of samples; said; and Ben's Docents grow to them at 2 cm a second.
  // Four pages drawing in software share this machine: a page's frames come slowly, so its five seconds of samples
  // take longer than five seconds here. The reach is read from each hand's grip, back to its wrist.
  const started = Date.now();
  const readA = await until(ada.page, () => ada.ev(() => window.__nswpTest.sizeRead()), 180000);
  results["what Ada's headset read, and after how long here"] = { read: readA, seconds: Math.round((Date.now() - started) / 1000) };
  check("Ada's headset reads her: eye 1.80 m, reach 0.66 m within 1 cm, standing, from her grips", readA?.eye === 1.8 && Math.abs(readA?.reach - 0.66) <= 0.01 && readA?.sitting === false, readA);
  const readC = await until(cal.page, () => cal.ev(() => window.__nswpTest.sizeRead()), 180000);
  results["what Cal's headset read"] = readC;
  check("Cal's reads him as seated, standing as tall as his reach says (reach ÷ 0.353)", readC?.sitting === true && Math.abs(readC?.reach - 0.6) <= 0.01 && Math.abs(readC?.eye - readC?.reach / 0.353) <= 0.01, readC);
  const sawC = await until(ben.page, async () => { const p = await seen(keys.cal); return p?.size?.sitting === true ? p : null; }, 20000);
  check("Ben is told Cal is seated", !!sawC, (await seen(keys.cal))?.size);
  // Slice 4: Ben sees Cal's Docent sitting, at his height, on the small seat in his look's glow, never on nothing:
  // its feet on the floor, the seat from the floor to just under its hips.
  const satC = await until(ben.page, async () => { const p = await seen(keys.cal); return p?.stance?.seat?.shown ? p : null; }, 20000);
  results["Cal as Ben sees him, seated"] = satC?.stance && { seat: satC.stance.seat, knees: satC.stance.knees };
  check("Ben sees Cal's Docent sitting on its small seat: its feet and the seat's foot on the floor, the seat just under its hips", !!satC && Math.abs(satC.stance.seat.feet) < 0.03 && Math.abs(satC.stance.seat.bottom) < 0.03 && satC.stance.seat.top < satC.stance.seat.hips && satC.stance.seat.hips - satC.stance.seat.top < 0.1, results["Cal as Ben sees him, seated"]);
  const [cx, cz] = await cal.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z - 4.5), window.__nswpTest.face(180)), [cx, cz]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "7-cal-seated-on-his-seat.png") });
  // And from his side, looking a little down: the seat under him, his legs folded to the floor.
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x + 2.6, z), window.__nswpTest.face(90, -14)), [cx, cz]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "7-cal-seated-from-his-side.png") });
  await ben.page.waitForTimeout(3000);
  const sawD = await until(ben.page, () => seen(keys.dee), 30000);
  check("Dee, with it off: her headset reads nothing, and Ben is told nothing and sees the standard Docent", (await dee.ev(() => window.__nswpTest.sizeRead())) === null && sawD?.size === null && sawD?.drawnSize === null, { read: await dee.ev(() => window.__nswpTest.sizeRead()), seen: sawD && { size: sawD.size, drawnSize: sawD.drawnSize } });
  // Cal and Dee are done with: their pages close, so the machine draws fewer pages for the rest.
  const keptD = await dee.ev(() => localStorage.getItem("nswp:size"));
  results["Dee's device keeps"] = keptD;
  check("Dee's device keeps no size", keptD === null, keptD);
  for (const v of [cal, dee]) await v.ctx.close();
  const sawA = await until(ben.page, async () => { const p = await seen(keys.ada); return p?.size?.eye === 1.8 ? p : null; }, 30000);
  check("Ben is told Ada's size, exactly as her headset read it", !!sawA && JSON.stringify(sawA.size) === JSON.stringify(readA), { told: sawA?.size, read: readA });
  // Eased, never at a jump: the heights Ben's page drew her at on the way.
  const grown = await until(ben.page, async () => { const p = await seen(keys.ada); return p?.drawnSize?.eye === 1.8 ? p : null; }, 180000);
  const grew = await ben.ev(() => window.__grew);
  const partWay = grew.filter((e) => e > 1.61 && e < 1.79);
  results["Ada as Ben sees her"] = grown && { size: grown.size, drawnSize: grown.drawnSize, heightsOnTheWay: grew.length, someOnTheWay: grew.filter((_, i) => i % Math.max(1, Math.floor(grew.length / 6)) === 0), eye: grown.stance?.eye, handsOff: grown.stance?.handsOff, reaching: grown.stance?.reaching, handAngle: grown.stance?.handAngle, bodyOffHead: grown.stance?.bodyOffHead, knees: grown.stance?.knees };
  check("her Docent grows to her eased, not at a jump: drawn at many heights on the way from 1.60 to 1.80", partWay.length >= 10, { onTheWay: partWay.length, first: grew[0], last: grew.at(-1) });
  check("Ben sees her Docent's eye at hers, within 3 cm", !!grown && Math.abs(grown.stance.eye - 1.8) < 0.03, grown?.stance);
  check("and Ada, standing, has no seat under her", !!grown && grown.stance.seat?.shown === false, grown?.stance?.seat);
  // Its arms as long as the reach her headset read, on both sides; and its palms on her grips (slice 3: the room is
  // told where each hand grips, and a Docent's palm goes there, its hand turned as the grip is). Both are judged.
  check("its arms are drawn as long as the reach she said, within 1 cm", !!grown && grown.stance.reaching.length === 2 && grown.stance.reaching.every((r) => Math.abs(r.arm - grown.size.reach) <= 0.01), grown?.stance?.reaching);
  check("and each palm on her grip, within 3 cm", !!grown && grown.stance.handsOff.every((d) => d !== null && d < 0.03), grown?.stance?.handsOff);
  check("her Docent's hands lie along its forearms, reaching (within 5 degrees)", !!grown && Math.max(...grown.stance.handAngle) < 5, grown?.stance?.handAngle);
  // Someone who comes in now meets Ada at her size from the first moment: no slow growing for a size already said.
  const eve = await visitor("Eve");
  const metA = await until(eve.page, () => eve.ev((k) => window.__nswpTest.roomInfo().find((p) => p.pubkey === k && p.size) ?? null, keys.ada), 90000);
  results["Ada as Eve first sees her"] = metA && { size: metA.size, drawnSize: metA.drawnSize };
  if (!metA) results["what Eve sees instead"] = await eve.ev((k) => ({ people: window.__nswpTest.roomInfo().map((p) => ({ ada: p.pubkey === k, size: p.size, drawnSize: p.drawnSize, figure: p.figure })), self: window.__nswpTest.selfKey() }), keys.ada);
  check("Eve, coming in later, sees Ada at her size from the first moment, not grown to it", !!metA && metA.drawnSize?.eye === metA.size.eye, results["Ada as Eve first sees her"]);
  await eve.ctx.close();
  const keptA = await ada.ev(() => localStorage.getItem("nswp:size"));
  check("Ada's reading is kept on her device under nswp:size", JSON.parse(keptA ?? "null")?.eye === 1.8, keptA);
  // Ben stands in front of the three for a picture, facing them: Dee (the standard Docent), Ada, and Cal.
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z - 4.2), window.__nswpTest.face(180)), [ax, az]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "3-ben-sees-ada-at-her-size.png") });
  // Close, in front of Ada alone: her arms out, each palm on its grip, her hands as her grips turn them.
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z - 1.6), window.__nswpTest.face(180)), [ax, az]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "4-ada-hands-on-her-grips.png") });
  results["Ada's hands, close"] = (await seen(keys.ada))?.stance && { handsOff: (await seen(keys.ada)).stance.handsOff, handAngle: (await seen(keys.ada)).stance.handAngle };
  // Slice 3, part two: her hands close as she presses, and Ben sees her Docent's close the same way (the room word
  // `hands`, the artist's clips sampled at how far). Each pose, close, in a picture of its own.
  const press = (buttons) => ada.ev((b) => { for (const [id, v] of Object.entries(b)) window.__xr.controllers.right.updateButtonValue(id, v); }, buttons);
  const closesTo = async (pose, amount) => {
    const got = await until(ben.page, async () => { const p = await seen(keys.ada); const c = p?.closing?.right; return c && c.pose === pose && Math.abs(c.amount - amount) < 0.06 ? p : null; }, 15000);
    return got ?? (await seen(keys.ada));
  };
  for (const [name, buttons, pose, amount] of [
    ["a squeeze alone: her index out, pointing", { squeeze: 1, trigger: 0 }, "point", 1],
    ["the squeeze and the trigger: a fist", { squeeze: 1, trigger: 1 }, "wrap", 1],
    ["the trigger half way alone: a pinch, half closed", { squeeze: 0, trigger: 0.5 }, "pinch", 0.56],
  ]) {
    await press(buttons);
    const p = await closesTo(pose, amount);
    results[`Ada's right hand, ${name}`] = { said: p?.handsClosed ?? null, closing: p?.closing?.right ?? null };
    check(`Ben sees her Docent's right hand close as hers: ${name}`, p?.closing?.right?.pose === pose && Math.abs(p.closing.right.amount - amount) < 0.06, results[`Ada's right hand, ${name}`]);
    await ben.page.waitForTimeout(800);
    await ben.page.screenshot({ path: join(shots, `6-ada-right-hand-${pose}.png`) });
  }
  await press({ squeeze: 0, trigger: 0 });
  const opened = await closesTo("relaxed", 0.5);
  check("and opens again at rest when she lets go", opened?.closing?.right?.pose === "relaxed", opened?.closing ?? null);
  // Controllers down, bare hands up: a tracked hand's grip is what the room is told too (three.js leaves its own
  // grip hidden for a tracked hand; own-grips.ts reads it from the frame). Raised 0.25 m and drawn 0.15 m in from
  // where the controllers were, within her reach, so that Ben's view can only follow them from the hands.
  const before = (await seen(keys.ada))?.stance?.reaching?.map((r) => r.to) ?? [];
  await ada.ev(() => {
    const d = window.__xr;
    d.primaryInputMode = "hand";
    for (const side of ["left", "right"]) {
      d.hands[side].position.copy(d.controllers[side].position);
      d.hands[side].position.y += 0.25;
      d.hands[side].position.x += side === "left" ? 0.15 : -0.15;
      d.hands[side].quaternion.copy(d.controllers[side].quaternion);
    }
  });
  await ada.page.waitForTimeout(1500);
  const adaBare = await ada.ev(() => window.__nswpTest.xrHands());
  results["Ada's page with bare hands"] = adaBare;
  check("with bare hands, three.js's own grips are hidden in her page (the tracked hand's path)", adaBare.hands.every((h) => !h.gripShown), adaBare.hands.map((h) => h.gripShown));
  const bare = await until(ben.page, async () => {
    const p = await seen(keys.ada);
    const to = p?.stance?.reaching?.map((r) => r.to) ?? [];
    return to.length === 2 && to.every((t, i) => Math.abs(t - (before[i] ?? 0)) > 0.05) ? p : null;
  }, 30000);
  results["Ada with bare hands, as Ben sees her"] = (bare ?? (await seen(keys.ada)))?.stance && { before, handsOff: (bare ?? (await seen(keys.ada))).stance.handsOff, reaching: (bare ?? (await seen(keys.ada))).stance.reaching };
  check("and Ben sees her Docent's hands follow her bare hands up and in, each palm on her hand's grip within 3 cm", !!bare && bare.stance.handsOff.every((h) => h !== null && h < 0.03), results["Ada with bare hands, as Ben sees her"]);
  await ben.page.screenshot({ path: join(shots, "5-ada-bare-hands.png") });
  // ---------------------------------------------------------------- things held, in the Docent's palm (piece A)
  /** Hold an item, by its name among the starter items; a thing that runs logic of its own is asked about first. */
  const holdIt = async (v, name, coord = itemCoord(name)) => {
    let said = await v.ev((item) => window.__nswpTest.hold(item), coord);
    if (!said.ok) said = await v.ev((item) => window.__nswpTest.hold(item), coord);
    return said;
  };
  // Read once its hand has closed round it as its grip says (`pose`), and a moment more for the arm to settle: on a
  // loaded machine a page's frames come slowly, and the hand may still be closed round what was held before.
  const heldAs = async (key, name, coord = itemCoord(name), pose = null) => {
    const got = await until(ben.page, async () => { const p = await seen(key); const c = p?.closing?.right?.pose; return p?.holding === coord && p?.stance?.held && c !== "relaxed" && (!pose || c === pose) ? p : null; }, 60000);
    if (!got) return null;
    await ben.page.waitForTimeout(800);
    return seen(key);
  };
  const fay = await visitor("Fay", { has: true });
  const keyF = await until(fay.page, () => fay.ev(() => window.__nswpTest.selfKey()));
  await until(ben.page, () => seen(keyF), 30000);
  // Fay faces -Z; Ben stands before her and to her right, looking a little down at her right hand.
  await fay.ev(() => window.__nswpTest.face(0));
  const [fx, fz] = await fay.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x + 0.7, z - 1.35), window.__nswpTest.face(152, -27)), [fx, fz]);
  // How her hand closes round each, as its grip says: the starter items as signed say where they are held from since
  // they were signed again (2026-12-02), and the mug is pinched by its handle; the blaster, aimed, in the trigger hold.
  // (Piece A was written when they said nothing, and every hold was worked out as a wrap.)
  const closes = { "tin-mug": "pinch", "dart-blaster": "trigger" };
  for (const [name, aimed] of [["brass-lantern", false], ["tin-mug", false], ["dart-blaster", true]]) {
    const said = await holdIt(fay, name);
    const pose = closes[name] ?? "wrap";
    const p = await heldAs(keyF, name, itemCoord(name), pose);
    const h = p?.stance?.held;
    results[`Fay at her desk holding the ${name}, as Ben sees her`] = { said: said.said, held: h ?? null, closing: p?.closing ?? null };
    check(`Fay, at a desk, holds the ${name}: Ben sees it on her Docent's right palm (within 1 cm), upright and facing her way (within 12°), off the floor`, !!h && h.palmOff < 0.01 && h.tilt < 12 && h.facing < 12 && h.lowest > 0.05, h ?? said);
    if (aimed) {
      check("the blaster carried before her, her left hand cupped under it (within 3 cm), the right in the trigger hold", !!h && h.support !== null && h.support < 0.03 && p.closing?.right?.pose === "trigger" && p.closing?.left?.pose === "flat", { support: h?.support, closing: p?.closing });
    } else check(`her right hand closed round the ${name} as its grip says (${pose})`, p?.closing?.right?.pose === pose, p?.closing ?? null);
    await ben.page.waitForTimeout(1200);
    await ben.page.screenshot({ path: join(shots, `8-desk-holds-${name}.png`) });
  }
  // Piece B: the six as they would be signed again, each held by the grip it says. Ben sees each on her right palm,
  // upright and facing her way, her hand closed as its grip says (the mug pinched by its handle, `closes` above), the
  // blaster's second grip under her left palm.
  for (const e of againEvents) {
    const name = e.tags.find((t) => t[0] === "d")[1];
    const pose = closes[name] ?? "wrap";
    const said = await holdIt(fay, name, coordOf(e));
    const p = await heldAs(keyF, name, coordOf(e), pose);
    const h = p?.stance?.held;
    results[`Fay at her desk holding the ${name} as it would be signed again, as Ben sees her`] = { said: said.said, held: h ?? null, closing: p?.closing ?? null };
    check(`signed again, the ${name} is held by its grip: on her right palm (within 1 cm), upright and facing her way (within 12°), off the floor, her hand in ${pose}${name === "dart-blaster" ? ", her left palm on its second grip (within 3 cm)" : ""}`, !!h && h.palmOff < 0.01 && h.tilt < 12 && h.facing < 12 && h.lowest > 0.05 && p.closing?.right?.pose === pose && (name !== "dart-blaster" || (h.support !== null && h.support < 0.03)), { held: h ?? said, closing: p?.closing });
    await ben.page.waitForTimeout(1200);
    await ben.page.screenshot({ path: join(shots, `10-held-by-its-grip-${name}.png`) });
  }
  // Ada, in her headset with her controllers again, her right hand before her aiming ahead, holds the blaster: Ben
  // sees it in her Docent's palm where her right hand grips, aimed along her ray as her own copy is.
  const hA0 = await ada.ev(() => window.__nswpTest.xrHands());
  await ada.ev((o) => {
    const d = window.__xr;
    d.primaryInputMode = "controller";
    d.controllers.right.position.set(o.x + 0.22, o.y - 0.4, o.z - 0.35);
    d.controllers.right.quaternion.set(0, 0, 0, 1);
  }, { x: hA0.head[0] - hA0.floor[0], y: hA0.head[1] - hA0.floor[1], z: hA0.head[2] - hA0.floor[2] });
  await ada.page.waitForTimeout(1500);
  const saidA = await holdIt(ada, "dart-blaster");
  const pA = await heldAs(keys.ada, "dart-blaster", itemCoord("dart-blaster"), "trigger");
  const hA = pA?.stance?.held;
  const aim = (await ada.ev(() => window.__nswpTest.xrHands())).hands[1]?.aim ?? null;
  const angle = hA && aim ? Math.round((Math.acos(Math.max(-1, Math.min(1, hA.front[0] * aim[0] + hA.front[1] * aim[1] + hA.front[2] * aim[2]))) * 1800) / Math.PI) / 10 : null;
  results["Ada in her headset holding the blaster, as Ben sees her"] = { said: saidA.said, held: hA ?? null, handsOff: pA?.stance?.handsOff ?? null, closing: pA?.closing ?? null, herRightRayPoints: aim, blasterFrontOffHerRay: angle };
  check("Ada, in her headset, holds the blaster: Ben sees it on her Docent's right palm (within 1 cm), that palm on her right grip (within 3 cm), the left hand her own", !!hA && hA.palmOff < 0.01 && (pA.stance.handsOff[1] ?? 1) < 0.03 && pA.closing?.left?.pose !== "flat", results["Ada in her headset holding the blaster, as Ben sees her"]);
  check("and aimed where her ray points (within 5°), upright (within 10°)", angle !== null && angle < 5 && hA.tilt < 10, { blasterFrontOffHerRay: angle, tilt: hA?.tilt });
  // Step 3a: in her own headset, the blaster is in her own hand by its grip, pointing along her ray as before, and her
  // held hand (the artist's, from 195af75) closes round it by its grip's clip, its controller not drawn. Then the
  // lantern, as it would be signed again: hanging upright from her palm. Read once the held hand is drawn (its files
  // fetched): until then the thing is on a palm put on her grip.
  const ownOf = async (coord) => (await until(ada.page, async () => { const o = await ada.ev(() => window.__nswpTest.ownHeld?.() ?? null); return o?.item === coord && o.hand ? o : null; }, 30000)) ?? (await ada.ev(() => window.__nswpTest.ownHeld?.() ?? null));
  const ownBlaster = await ownOf(itemCoord("dart-blaster"));
  results["Ada's own blaster, in her own headset"] = ownBlaster;
  check("in her own headset the blaster is in her hand's palm by its grip (within 5 mm) and points along her ray (within 1°), her held hand closed round it by the artist's trigger clip, its controller not drawn", !!ownBlaster && ownBlaster.palm === "palm" && ownBlaster.gripOff < 0.005 && ownBlaster.offRay < 1 && ownBlaster.hand?.pose === "trigger" && ownBlaster.hand?.clip === true && ownBlaster.controllerShown === false, ownBlaster);
  await ada.page.screenshot({ path: join(shots, "11-ada-own-blaster.png") });
  const lanternAgain = againEvents.find((e) => e.tags.some((t) => t[0] === "d" && t[1] === "brass-lantern"));
  await holdIt(ada, "brass-lantern", coordOf(lanternAgain));
  const ownLantern = await ownOf(coordOf(lanternAgain));
  results["Ada's own lantern, in her own headset"] = ownLantern;
  check("and the lantern hangs upright from her palm by its grip (within 5 mm, 2°), her held hand round its handle by the wrap clip", !!ownLantern && ownLantern.gripOff < 0.005 && ownLantern.tilt < 2 && ownLantern.hand?.pose === "wrap" && ownLantern.hand?.clip === true, ownLantern);
  await ada.page.screenshot({ path: join(shots, "11-ada-own-lantern.png") });
  await holdIt(ada, "dart-blaster");
  const [ax2, az2] = await ada.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x + 1.0, z - 1.6), window.__nswpTest.face(148, -14)), [ax2, az2]);
  await ben.page.waitForTimeout(2000);
  await ben.page.screenshot({ path: join(shots, "9-headset-holds-dart-blaster.png") });
  const all = [ben, ada, cal, dee, fay].flatMap((v) => v.errs);
  check("no page errors in the room", all.length === 0, all);
  for (const v of [ben, ada, fay]) await v.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`docent-headset: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`docent-headset: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
