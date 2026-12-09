// The Docent as the kit's figure (docs/plans/docent-figure.md, slice 1), in two halves.
//
// The room: two guests, Ada and Ben, in this checkout's build of the Grove, both join its room. A stand-in relay in
// this script carries the handshake. What should happen: each sees the other as the Docent, in their own look's
// colours, fetched once from the world's own /docent/kit/ and from nowhere else; Ada walks across in front of Ben,
// and the Docent Ben sees takes steps. A picture of Ben's view goes to SHOTS.
//
// The crowd: a page of its own (trials/docent-entry.ts) with 1, 10 and 50 Docents walking at distances from 2 m to
// 40 m, made and moved by the kit's own code and chosen as a room chooses them. It says what posing them costs in
// JavaScript each frame, and what is drawn (draw calls, triangles). Pictures: four close standing and walking, and
// fifty.
//
// What is real: the kit's code and the artist's file, this checkout's Grove, a real Chrome. It draws with
// SwiftShader, on this machine's processor, so a frame's drawing time here says nothing about a headset's: the
// draw calls and triangles do. Nothing is fetched from anywhere else.
//
//   npm run build && npm run trial -- trials/docent.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
// The pictures a named visitor's pass says are theirs (slice 2: the Docent's face and chest), kept on the world's own
// address in this trial: the kit's mark as a face, and a world's preview as a banner.
const FACE_FILE = join(NSWP, "packages", "sdk", "assets", "mark", "mark-tile-512.png");
const BANNER_FILE = join(NSWP, "sites", "previews", "022d009727fa780364a4d880c921969be2d41c9e4f7808d47ccb31b6686e4736.webp");

const WORLD = "https://grove.test";
const CROWD = "https://docent.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".md": "text/plain" };
if (!existsSync(join(DIST, "docent", "kit", "docent.glb"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "docent");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The crowd's page, bundled from the kit's source.
const work = mkdtempSync(join(tmpdir(), "docent-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "docent-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "crowd.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/crowd.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  // ------------------------------------------------------------------ the room
  const relay = [];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const fetched = [];
  const elsewhere = new Set();
  // The sign-in address's hidden signer, as a stand-in (as trials/front-room-lib.mjs has it): signed in as the key the
  // visitor's pass is made by, or nobody. Since kit 0.130.0 a pass counts only while a signer the page has is unlocked
  // for this world and holds the pass's own key (`hereAs`, "Who the visitor is here, by one gate"): a pass alone, with
  // no signer, is a guest's.
  const signerPage = (who) => `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
const who = ${JSON.stringify(who)};
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: !!who, ...(who ? { pubkey: who, name: "Trial visitor", remembered: true } : {}) });
addEventListener("message", (e) => {
  if (e.origin !== ${JSON.stringify(WORLD)} || e.data?.nswp !== "nswp-signer") return;
  if (e.data.t === "state") state(e.data.id);
});
say({ t: "ready" });
state();
</script>`;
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
      if (url.origin === "https://bitlogin.network" && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(arrival?.pass?.pubkey ?? null) });
      if (url.origin !== WORLD) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      if (url.pathname.startsWith("/docent/") || url.pathname.startsWith("/trial/")) fetched.push(`${name}:${url.pathname}`);
      if (url.pathname === "/trial/face.png") return fulfill(route, { status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: readFileSync(FACE_FILE) });
      if (url.pathname === "/trial/banner.webp") return fulfill(route, { status: 200, contentType: "image/webp", headers: { "access-control-allow-origin": "*" }, body: readFileSync(BANNER_FILE) });
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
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
  // Ada goes by name: a throwaway key, made here and gone with the trial, and a pass for this world saying where her
  // picture and her banner are. Ben is a guest: no pass, so neither.
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const adaKey = crypto.getRandomValues(new Uint8Array(32));
  const sessionKey = crypto.getRandomValues(new Uint8Array(32));
  const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(sessionKey), origin: `${WORLD}/`, createdAt: Math.floor(Date.now() / 1000), name: "Ada", picture: `${WORLD}/trial/face.png`, banner: `${WORLD}/trial/banner.webp` }), adaKey);
  const ada = await visitor("Ada", { airlock: "https://client.example/airlock/", pass, sessionKey: hex(sessionKey) });
  const ben = await visitor("Ben");
  await ada.ev(JOIN_ROOM);
  await ada.page.waitForTimeout(2000);
  await ben.ev(JOIN_ROOM);
  const until = async (who, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await who.info().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await who.page.waitForTimeout(400);
    }
  };
  const seen = await until(ben, (people) => people.length === 1 && people[0].figure === "docent" && people[0].visible);
  check("Ben sees Ada as the Docent", !!seen, await ben.info());
  // Her face and her chest (slice 2): Ben sees her picture on her eye and her banner on her chest, as lit dots;
  // she sees his face from the artist's set and his mark, as he is a guest.
  check("Ben sees Ada's picture on her Docent's eye and her banner on its chest", !!(await until(ben, (people) => people[0]?.screens?.face === "picture" && people[0]?.screens?.chest === "banner")), (await ben.info())[0]?.screens);
  check("Ada sees Ben, a guest, with the face his mark chooses and his mark on his chest", !!(await until(ada, (people) => people[0]?.screens?.face === "set" && people[0]?.screens?.chest === "mark")), (await ada.info())[0]?.screens);
  check("Ada sees Ben as the Docent", !!(await until(ada, (people) => people.length === 1 && people[0].figure === "docent")), await ada.info());

  // Ben stands 3.5 m from Ada's spot, facing it; Ada walks 3 m across in front of him, facing the way she goes, and back.
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.face(0), window.__nswpTest.teleport(x, z + 3.5)), [ax, az]);
  const before = (await ben.info())[0].steps;
  for (const [from, to, yaw] of [[-1.5, 1.5, -90], [1.5, -1.5, 90]]) {
    await ada.ev((y) => window.__nswpTest.face(y), yaw);
    for (let k = 0; k <= 50; k++) {
      await ada.ev(([x, z]) => window.__nswpTest.teleport(x, z), [ax + from + ((to - from) * k) / 50, az]);
      await ada.page.waitForTimeout(50);
      if (yaw === 90 && k === 25) await ben.page.screenshot({ path: join(shots, "room-ben-sees-ada-walking.png") });
    }
  }
  await ben.page.waitForTimeout(1500);
  const after = (await ben.info())[0];
  check("the Docent Ben sees takes steps as Ada walks", after.steps - before >= 4, { before, after: after.steps });
  // Standing still on a flat screen, whatever her head's pitch: upright, the hips over the feet, the knees near
  // straight, the feet on the floor, the arms hanging. Looking down a little, then level.
  const standing = [];
  for (const pitch of [-20, 0]) {
    await ada.ev((p) => window.__nswpTest.face(90, p), pitch);
    await ben.page.waitForTimeout(1500);
    standing.push({ pitch, head: (await ben.info())[0].head, stance: (await ben.info())[0].stance });
  }
  results.standing = standing;
  const upright = (s) => s && Math.max(...s.knees) < 15 && s.hipsOff < 0.06 && Math.abs(s.feetUp) < 0.03 && Math.max(...s.arms) < -60;
  check("Ada standing still is drawn upright: hips over feet, knees near straight, feet on the floor, arms down", standing.every((x) => upright(x.stance)), standing);
  // Each hand's angle off its forearm (the agents session's D158: a hand turned by the body's turn twice over sat
  // 20 to 150 degrees off it). Ada walked across and turned: her hands as Ben sees them, standing and walking.
  results["Ada's hands off her forearms, as Ben sees her"] = { standing: standing.map((x) => x.stance.handAngle), afterWalking: after.stance?.handAngle ?? null };
  check("her hands lie along her forearms, walking and standing, turned (within 5 degrees)", [...standing.map((x) => x.stance.handAngle), after.stance?.handAngle].every((a) => a && Math.max(...a) < 5), results["Ada's hands off her forearms, as Ben sees her"]);
  await ben.page.screenshot({ path: join(shots, "room-ben-sees-ada-standing.png") });
  // Face to face: Ada turned to Ben, a step in front of him, for a picture of her screens.
  await ada.ev(() => window.__nswpTest.face(180));
  await ada.ev(([x, z]) => window.__nswpTest.teleport(x, z), [ax, az + 1.2]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "room-ben-sees-ada-face-and-chest.png") });
  // An emoji written alone in the room goes on the writer's face for five seconds (slice 3), read from the line Ben
  // already gets; then her picture is back.
  const faceOf = async () => (await ben.info())[0]?.faceEmoji ?? null;
  await ada.ev(() => window.__nswpTest.controls.chat.send("🎉"));
  check("Ada writes 🎉 alone: Ben sees it on her face", !!(await until(ben, (people) => people[0]?.faceEmoji === "🎉", 8000)), await faceOf());
  await ben.page.screenshot({ path: join(shots, "room-ben-sees-ada-emoji.png") });
  check("five seconds on, her face is her picture again", !!(await until(ben, (people) => people[0]?.faceEmoji === "" && people[0]?.screens?.face === "picture", 9000)), { face: await faceOf(), screens: (await ben.info())[0]?.screens });
  // "/face 😎" holds one until she changes it; "/face" alone clears it.
  await ada.ev(() => window.__nswpTest.controls.chat.send("/face 😎"));
  check("/face 😎: Ben sees it on her face", !!(await until(ben, (people) => people[0]?.faceEmoji === "😎", 8000)), await faceOf());
  await ben.page.waitForTimeout(6500);
  check("and it stays past five seconds, until she changes it", (await faceOf()) === "😎", await faceOf());
  await ada.ev(() => window.__nswpTest.controls.chat.send("/face"));
  check("/face alone: her face is her picture again", !!(await until(ben, (people) => people[0]?.faceEmoji === "", 8000)), await faceOf());
  // Ada's selfie: her own Docent, as the others see it, her picture on its eye and her banner on its chest (slice 4).
  results["Ada's own Docent, for her selfie"] = await ada.ev(() => window.__nswpTest.selfDocent());
  check("Ada's own Docent shows her picture and her banner, as her pass says", await ada.ev(() => { const s = window.__nswpTest.selfDocent(); return !!s && /face\.png$/.test(s.picture ?? "") && /banner\.webp$/.test(s.banner ?? ""); }), results["Ada's own Docent, for her selfie"]);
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
  check("Ada takes a selfie", !!selfie && selfie.length > 1000, selfie?.length ?? null);
  if (selfie) writeFileSync(join(shots, "selfie-ada-as-her-docent.jpg"), Buffer.from(selfie, "base64"));
  // Ben turns other people's pictures off: her eye and chest go back to her face from the set and her mark.
  await ben.ev(() => window.__nswpTest.controls.run("people-pictures"));
  check("with Ben's pictures off, her eye shows the face her mark chooses and her chest her mark", !!(await until(ben, (people) => people[0]?.screens?.face === "set" && people[0]?.screens?.chest === "mark", 10000)), (await ben.info())[0]?.screens);
  const pictureFetches = fetched.filter((f) => f.includes("/trial/"));
  results["what was fetched of her pictures, by whom"] = pictureFetches;
  check("her pictures are fetched by Ben from where her pass says, under the picture rules", pictureFetches.some((f) => f === "Ben:/trial/face.png") && pictureFetches.some((f) => f === "Ben:/trial/banner.webp"), pictureFetches);
  const fileFetches = fetched.filter((f) => f.endsWith("/docent.glb"));
  check("each visitor fetches the Docent once, from the world's own /docent/kit/", JSON.stringify(fileFetches.sort()) === JSON.stringify(["Ada:/docent/kit/docent.glb", "Ben:/docent/kit/docent.glb"]), fetched);
  // The room asks its own ICE service, the world names its sign-in address, and Ada's world asks after her Airlock
  // (this trial's stand-in), as always, and the trial refuses each:
  // nothing else is asked for, and nothing of the Docent's comes from anywhere but the world.
  check("nothing of the Docent's is fetched from anywhere else", [...elsewhere].every((o) => o === "https://bitlogin.network" || o === "https://client.example" || /^https:\/\/bitblocks-ice\./.test(o)), [...elsewhere]);
  check("no page errors and no shader errors in the room", ada.errors.length + ben.errors.length === 0, [...ada.errors, ...ben.errors]);
  // A look that chooses its own eye and chest (phase 3, slice 2; protocol/05-looks.md "The eye and the chest"). Ada
  // leaves; Cy comes by name with a look whose eye is 🦊 and whose chest is her picture. Ben turns pictures on again.
  await ada.page.context().close();
  await ben.ev(() => window.__nswpTest.controls.run("people-pictures"));
  const cyKey = crypto.getRandomValues(new Uint8Array(32));
  const cySession = crypto.getRandomValues(new Uint8Array(32));
  const cyPub = core.getPublicKey(cyKey);
  const cyLook = core.encodeLook({ ...core.generatedLook(cyPub), eye: "🦊", chest: "picture" }, cyPub);
  const cyPass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(cySession), origin: `${WORLD}/`, createdAt: Math.floor(Date.now() / 1000), name: "Cy", picture: `${WORLD}/trial/face.png`, banner: `${WORLD}/trial/banner.webp` }), cyKey);
  const cy = await visitor("Cy", { airlock: "https://client.example/airlock/", pass: cyPass, sessionKey: hex(cySession), look: cyLook });
  await cy.ev(JOIN_ROOM);
  const cyAs = async () => (await ben.info()).find((p) => p.name === "Cy") ?? null;
  const onlyCy = (people) => people.find((p) => p.name === "Cy");
  check("Ben sees Cy's chosen eye, 🦊, with nothing written, and her picture on her chest", !!(await until(ben, (people) => onlyCy(people)?.faceEmoji === "🦊" && onlyCy(people)?.chestShows === "picture", 30000)), await cyAs());
  await cy.ev(() => window.__nswpTest.face(180));
  await cy.ev(([x, z]) => window.__nswpTest.teleport(x, z), [ax, az + 1.2]);
  await ben.page.waitForTimeout(2500);
  await ben.page.screenshot({ path: join(shots, "room-ben-sees-cy-fox-eye-picture-chest.png") });
  await cy.ev(() => window.__nswpTest.controls.chat.send("/face 😎"));
  check("/face 😎 beats her look's eye", !!(await until(ben, (people) => onlyCy(people)?.faceEmoji === "😎", 8000)), await cyAs());
  // A face change is taken from each member at most every two seconds (room.ts), as with Ada's above.
  await ben.page.waitForTimeout(2500);
  await cy.ev(() => window.__nswpTest.controls.chat.send("/face"));
  check("/face alone: her look's 🦊 again, not her picture", !!(await until(ben, (people) => onlyCy(people)?.faceEmoji === "🦊", 8000)), await cyAs());
  await ben.ev(() => window.__nswpTest.controls.run("people-pictures"));
  check("with Ben's pictures off: her eye still 🦊 (an emoji isn't a picture), her chest her mark", !!(await until(ben, (people) => onlyCy(people)?.faceEmoji === "🦊" && onlyCy(people)?.chestShows === "mark", 10000)), await cyAs());
  check("no page errors with Cy in the room", cy.errors.length + ben.errors.length === 0, [...cy.errors, ...ben.errors]);
  await cy.page.context().close();
  await ben.page.context().close();

  // ------------------------------------------------------------------ the crowd
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== CROWD) return route.abort();
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    // Under a world's own content rules (the Grove's, as built), as a Docent always is on a live site.
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: siteRules(join(NSWP, "sites", "grove", "dist"))(url.pathname), body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${CROWD}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
  const cost = {};
  for (const n of [0, 1, 10, 50]) {
    check(`${n} Docents made`, await page.evaluate((k) => window.docentTrial.setup(k, "crowd"), n), n);
    cost[n] = await page.evaluate(() => window.docentTrial.measure(90));
  }
  // None of the fifty, at any level, moving fully, capped or gliding, has its upper arms within 20 degrees of level:
  // nobody is left in the file's bind pose.
  const fifty = await page.evaluate(() => window.docentTrial.stances());
  const armsOut = fifty.filter((s) => Math.max(...s.arms) > -20);
  check("of fifty walking, none has its arms out in the bind pose", armsOut.length === 0, armsOut);
  // Each spread out and turned its own way as it walks round its circle: every hand along its forearm.
  const handsOff = fifty.filter((s) => Math.max(...s.handAngle) >= 5).map((s) => s.handAngle);
  results["fifty walking: the largest hand angle off a forearm, in degrees"] = Math.max(...fifty.flatMap((s) => s.handAngle));
  check("of fifty walking, every hand lies along its forearm (within 5 degrees)", handsOff.length === 0, handsOff);
  check("of fifty from 2 m to 40 m, those within 12 m move fully, the rest more simply", cost[50].full <= 16 && cost[50].full + cost[50].far + cost[50].glide === 50 && cost[50].glide > 0, cost[50]);
  // Three draw calls each (body, eye, chest), and one or two for an accessory, worn only nearer than LOD2.
  const nearer = cost[50].levels[0] + cost[50].levels[1];
  check("one level of detail drawn for each: three draw calls each, and an accessory's only near", cost[50].calls - cost[0].calls >= 150 && cost[50].calls - cost[0].calls <= 150 + 2 * nearer, { with50: cost[50].calls, without: cost[0].calls, nearer });
  check("they walk", cost[10].steps > 10, cost[10].steps);
  await page.evaluate(() => window.docentTrial.look([0, 2.2, 7], [0, 1.2, -6]));
  await page.screenshot({ path: join(shots, "crowd-fifty.png"), timeout: 120000 });
  await page.evaluate(() => window.docentTrial.setup(4, "close"));
  await page.evaluate(() => window.docentTrial.look([0, 1.5, 6], [0, 1.0, 2]));
  await page.screenshot({ path: join(shots, "close-four-walking.png"), timeout: 120000 });
  await page.evaluate(() => window.docentTrial.setup(4, "facing"));
  const still = await page.evaluate(() => window.docentTrial.stances());
  check("four standing still stand upright: knees near straight, hips over feet, arms hanging", still.every((s) => Math.max(...s.knees) < 15 && s.hipsOff < 0.06 && Math.max(...s.arms) < -60), still);
  check("and each turned its own way, its hands along its forearms (within 5 degrees)", still.every((s) => Math.max(...s.handAngle) < 5), still.map((s) => s.handAngle));
  // Reaching: each one's hands held out to its sides, as tracked hands are, its arms reaching for them.
  await page.evaluate(() => window.docentTrial.armsOut(true));
  const reaching = await page.evaluate(() => window.docentTrial.stances());
  results["four reaching: hands off forearms, and wrists off the hands they reach for"] = reaching.map((s) => ({ handAngle: s.handAngle, handsOff: s.handsOff }));
  check("four reaching, each turned its own way: hands along forearms (within 5 degrees)", reaching.every((s) => Math.max(...s.handAngle) < 5), results["four reaching: hands off forearms, and wrists off the hands they reach for"]);
  await page.evaluate(() => window.docentTrial.armsOut(false));
  await page.evaluate(() => window.docentTrial.look([0, 1.5, 6], [0, 1.0, 2]));
  await page.screenshot({ path: join(shots, "close-four-looks.png"), timeout: 120000 });
  // Thirty, all within 12 m: the cap, not the distance, decides.
  await page.evaluate(() => window.docentTrial.setup(30, "near"));
  cost.near30 = await page.evaluate(() => window.docentTrial.measure(60));
  for (const c of Object.values(cost)) delete c.drawMs;
  results.cost = cost;
  check("of thirty within 12 m, the nearest sixteen move fully", cost.near30.full === 16 && cost.near30.far === 14, cost.near30);
  check("no page errors on the crowd's page", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`docent: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`docent: ${Object.keys(results).length - 1} checks, all as expected`);
