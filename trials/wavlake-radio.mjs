// Music from Wavlake in a world (docs/backlog/wavlake-radio.md; packages/sdk/src/wavlake.ts), in the Gallery: at a
// desk, by a real mouse and keys, and in a made-up Quest 3 (iwer), pointed at with a controller and pressed with its
// trigger through the world's own select.
//
//   - At a desk: the Wavlake tab's box, typed in and pressed, reads the catalog from Wavlake's relay and shows an
//     artist's album and songs; the album, pressed, opens; "Play … in order" plays its first song from Wavlake's stream
//     host, heard (the kit's meter moves: the stream is read into the visitor's own volume, not silence); a paywalled
//     song plays its preview (`?preview=true`), says so, and offers the whole song's page on Wavlake to copy.
//   - The content rules the build serves let the stream host: nothing in the page is refused.
//   - In the headset: the same tab, its box typed in with the kit's keyboard; a song from someone else, pressed while
//     the album plays, waits its turn; pressed again, it plays now.
//
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome, the world's
// own rays and select. Made up: the headset (iwer), Wavlake's relay (a catalog of four songs signed here by keys made
// for this run and thrown away) and its stream host (a tone), and BitLogin (a stand-in signer). The relay is answered
// over a routed socket, which Playwright counts as the page being used: whether a real Quest's trigger lets a song
// begin is the visitor's own music's press, as it is today, and not proved here. Nothing is fetched from anywhere else.
//
//   npm run build && npm run trial -- trials/wavlake-radio.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, JOIN_ROOM, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const STREAM = "https://stream.wavlake.com";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const core = await import(`${NSWP}/packages/core/dist/index.js`);
// Keys made for this run, signing the made-up catalog, and thrown away with it.
const KEY = crypto.getRandomValues(new Uint8Array(32));
const ARTIST = core.getPublicKey(KEY);
const OTHER_KEY = crypto.getRandomValues(new Uint8Array(32));
const OTHER = core.getPublicKey(OTHER_KEY);
const at = Math.floor(Date.now() / 1000) - 3600;
const signed = (kind, tags, key = KEY) => core.finalizeEvent({ kind, created_at: at, tags, content: "" }, key);
const song = (d, title, artist, free, seconds, key = KEY) => signed(36787, [["d", d], ["title", title], ["artist", artist], ["album", "Night Shift"], ["duration", String(seconds)], ["access_mode", free ? "free" : "paywall"]], key);
const CATALOG = [
  signed(34139, [["d", "night-shift"], ["title", "Night Shift"], ["artist", "Sam Means"], ["released", "2022-10-05"], ...["clock-in", "overtime", "clock-out"].map((d) => ["a", `36787:${ARTIST}:${d}`, ""])]),
  song("clock-in", "Clock In", "Sam Means", true, 100),
  song("overtime", "Overtime", "Sam Means", false, 200),
  song("clock-out", "Clock Out", "Sam Means", true, 90),
  signed(34139, [["d", "owl-hours"], ["title", "Owl Hours"], ["artist", "Zoe Ray"], ["a", `36787:${OTHER}:night-owl`, ""]], OTHER_KEY),
  song("night-owl", "Night Owl", "Zoe Ray", true, 60, OTHER_KEY),
];
let relayAsked = 0;
/** A minute of a quiet tone: each song, as Wavlake's stream host gives it here. */
const TONE = (() => {
  const rate = 8000, n = rate * 60, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 330 * i) / rate) * 8000), 44 + i * 2);
  return b;
})();
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const timer = setTimeout(() => { console.error("wavlake-radio: out of time"); process.exit(2); }, 240000);
  timer.unref();
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  // Wavlake's relay answers with the catalog made here, a page at a time, newest first, as strfry does; every other
  // relay with nothing.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    const isWavlake = ws.url().startsWith("wss://relay.wavlake.com");
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (isWavlake) {
        relayAsked++;
        for (const f of msg.slice(2)) for (const e of CATALOG.filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (f.until === undefined || e.created_at <= f.until)).sort((a, b) => b.created_at - a.created_at).slice(0, f.limit ?? 500)) ws.send(JSON.stringify(["EVENT", msg[1], e]));
      }
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    });
  });
  const elsewhere = new Set();
  const streamed = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // Wavlake's stream host: a tone for each song, as Wavlake answers (CORS open), its address kept to be read back.
    if (url.origin === STREAM) {
      streamed.push(route.request().url());
      return fulfill(route, { status: 200, contentType: "audio/wav", headers: { "access-control-allow-origin": "*" }, body: TONE });
    }
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    // The kit's TURN service (room.ts, ICE_FROM) is answered here, as it answers a page not of bitblocks.network: no
    // TURN, and the room goes on with STUN. Nothing goes to it.
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const csp = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const went = [];
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) went.push(f.url()); });
  page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 200)); });
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) {
    await page.screenshot({ path: join(SHOTS, "wavlake-not-ready.png") }).catch(() => {});
    console.log(JSON.stringify({ notReady: await page.evaluate(() => ({ state: window.__nswpTest?.state, hooks: Object.keys(window.__nswpTest ?? {}) })).catch((e) => String(e)), errors }, null, 1).slice(0, 4000));
    process.exit(1);
  }
  await page.evaluate(() => { window.__said = []; window.__nswpTest.controls.onSay((t) => window.__said.push(t)); });
  const said = () => page.evaluate(() => window.__said);
  const juke = () => page.evaluate(() => { const j = window.__nswpTest?.sounds?.jukebox; if (!j) return { gone: location.href, hooks: Object.keys(window.__nswpTest ?? {}).length }; return { playing: j.playing, current: j.current && { title: j.current.title, by: j.current.by ?? null, preview: !!j.current.preview }, queued: j.queued().map((s) => s.title), position: j.position }; });
  const tab = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "wavlake")?.items.map((i) => i.label) ?? null);
  const hud = page.locator("nswp-hud");
  /** A real click on what the flat menu shows with these words. */
  const click = async (name) => {
    // A row's name ends with its On or Off, where it has one: matched from its start.
    const b = await hud.getByRole("button", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).first().boundingBox({ timeout: 3000 }).catch(() => null);
    if (!b) return false;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(300);
    return true;
  };

  // ---- At a desk.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "wavlake"));
  await page.waitForTimeout(500);
  check("a tab of its own, Wavlake, with a box to search in", JSON.stringify(await tab()) === JSON.stringify(["Search Wavlake: an artist, an album or a song"]), await tab());
  const box = await hud.locator("form.field input").first().boundingBox({ timeout: 3000 }).catch(() => null);
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.type("sam means");
  await click("Search Wavlake: an artist, an album or a song");
  const found = await until(async () => ((await tab())?.includes("Night Shift, by Sam Means: 3 songs") ? await tab() : null), 15000);
  check("typed and pressed, it reads Wavlake's relay and shows the artist's album and songs", !!found && relayAsked > 0 && (await said()).includes("Wavlake has 1 album and 3 songs for “sam means”, below."), { found: found ?? (await tab()), relayAsked, said: await said() });
  await click("Night Shift, by Sam Means: 3 songs");
  check("the album, pressed, opens: play it in order, and its songs", JSON.stringify((await tab())?.slice(1)) === JSON.stringify(["Back to what Wavlake has for “sam means”", "Play Night Shift, by Sam Means, in order", "1. Clock In (1:40)", "2. Overtime (0:40, a preview)", "3. Clock Out (1:30)"]), await tab());
  await click("Play Night Shift, by Sam Means, in order");
  const first = await until(async () => { const j = await juke(); return j.playing && j.position > 0.5 ? j : null; }, 10000);
  check("played in order: its first song, whole, from Wavlake's stream host, running", !!first && first.current?.title === "Clock In" && JSON.stringify(first.queued) === JSON.stringify(["Clock In", "Overtime", "Clock Out"]) && streamed.some((u) => u.endsWith("/v1/audio/clock-in")), { juke: first ?? (await juke()), streamed });
  const loud = await until(() => page.evaluate(() => (window.__nswpTest.sounds.loudness() > 0.005 ? window.__nswpTest.sounds.loudness() : null)), 5000);
  check("and heard: the stream is read into the visitor's own volume, not silence", !!loud, loud);
  await page.screenshot({ path: join(SHOTS, "wavlake-desk.png") });
  await click("2. Overtime (0:40, a preview)");
  const second = await until(async () => { const j = await juke(); return j.current?.title === "Overtime" && j.playing ? j : null; }, 8000);
  check("a song Wavlake asks payment for plays its preview, and says so once", !!second && second.current.preview && streamed.some((u) => u.endsWith("/v1/audio/overtime?preview=true")) && (await said()).filter((s) => s.startsWith("Wavlake asks a cent a play")).length === 1, { juke: second ?? (await juke()), streamed, said: await said() });
  check("and while the preview plays, the whole song's page on Wavlake is there to copy", (await tab())?.includes("The whole of Overtime is on Wavlake: copy its link") && (await page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "wavlake").items.find((i) => i.id === "wavlake-whole")?.copy)) === "https://wavlake.com/track/overtime", await tab());
  check("the content rules the build serves let it: nothing refused", csp.length === 0, csp);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(false));

  // ---- In the headset.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = hud.getByRole("button", { name: /Enter VR/ }).first();
  if (!(await until(() => enter.isVisible(), 10000))) {
    await page.screenshot({ path: `${SHOTS}/wavlake-no-vr.png` }).catch(() => {});
    console.log(JSON.stringify({ noVrButton: await hud.getByRole("button").allInnerTexts().catch((e) => String(e)), went, at: page.url() }, null, 1).slice(0, 3000));
  }
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
  await page.waitForTimeout(800);

  /** Point a controller at a place in the room, from just below and beside the eyes, as a hand held out does. */
  const aimAt = (side, target) => page.evaluate(([side, target]) => {
    const c = window.__nswpTest.console;
    let top = c.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone());
    const from = eyes.clone().set(eyes.x + (side === "right" ? 0.15 : -0.15), eyes.y - 0.25, eyes.z);
    const to = eyes.clone().set(...target);
    const a = rig.worldToLocal(from.clone());
    const b = rig.worldToLocal(to.clone());
    const d = b.clone().sub(a).normalize();
    // The turn that takes "ahead", (0, 0, -1), to d: about their cross product, (d.y, -d.x, 0), by 1 + their dot, 1 - d.z.
    const v = { x: d.y, y: -d.x, z: 0 };
    const w = 1 - d.z;
    const n = Math.hypot(v.x, v.y, v.z, w) || 1;
    const ctl = window.__xr.controllers[side];
    ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
    ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
  }, [side, target]);
  const pointed = () => page.evaluate(() => [0, 1].map((s) => window.__nswpTest.pointedAt?.(s) ?? null));
  const trigger = async (side) => {
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(150);
    await releaseRead(page, side);
    await page.waitForTimeout(350);
  };
  const where = (label) => page.evaluate((label) => window.__nswpTest.console.sheet?.whereIs(label) ?? null, label);
  const press = async (at) => {
    if (at) await aimAt("right", at);
    await page.waitForTimeout(250);
    await trigger("right");
  };
  const tabAt = async (label) => {
    for (let i = 0; i < 12; i++) {
      const at = await where(label);
      if (at) return at;
      const arrow = await where("tabs-right");
      if (!arrow) return null;
      await press(arrow);
    }
    return null;
  };
  await page.evaluate(() => { for (const side of ["left", "right"]) window.__xr.controllers[side].position.y = 0.6; });
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(800);
  await press(await tabAt("Wavlake"));
  check("the same tab is in the headset's menu", (await page.evaluate(() => window.__nswpTest.console.describe().section)) === "wavlake", await page.evaluate(() => window.__nswpTest.console.describe()));
  await press(await where("Search Wavlake: an artist, an album or a song"));
  await page.waitForTimeout(700); // the menu comes forward to be written in
  const kb = await page.evaluate(() => window.__nswpTest.panels.keyboard.info());
  // The page with the keys open and words in its box, as somebody writes it: a picture to judge the look by.
  const key = (k) => page.evaluate((k) => window.__nswpTest.panels.keyboard.pointOf(`kb:${k}`)?.toArray() ?? null, k);
  await page.evaluate(() => { for (const c of "night market") window.__nswpTest.panels.keyboard.press(`kb:${c === " " ? "space" : c}`); });
  await aimAt("right", (await key("k")) ?? [0, 0, -1]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(SHOTS, "typing-wavlake.png") });
  check("the words written stand in its box", (await page.evaluate(() => window.__nswpTest.panels.keyboard.info().value)).toLowerCase() === "night market", await page.evaluate(() => window.__nswpTest.panels.keyboard.info()));
  await page.evaluate(() => { const k = window.__nswpTest.panels.keyboard; for (let n = k.info().value.length; n > 0; n--) k.press("kb:back"); });
  for (const k of ["kb:o", "kb:w", "kb:l", "kb:enter"]) await press(await page.evaluate((k) => window.__nswpTest.panels.keyboard.pointOf(k)?.toArray() ?? null, k));
  const owl = await until(async () => ((await tab())?.includes("Night Owl, by Zoe Ray (1:00)") ? true : null), 8000);
  check("its box asks the kit's keyboard, and what is typed there is searched", kb.open && !!owl, { keyboard: { open: kb.open, title: kb.title }, tab: await tab(), said: (await said()).slice(-2) });
  await page.waitForTimeout(700);
  const read = await page.evaluate(() => { const c = window.__nswpTest.console; return { scale: c.group.scale.x, arm: c.describe().mount }; });
  check("what was found stands as large as it was asked for, with no arm up to go home to", read.scale === 1 && read.arm === "floating", read);
  await page.screenshot({ path: join(SHOTS, "typing-wavlake-found.png") });
  await press(await where("Night Owl, by Zoe Ray (1:00)"));
  const waits = await juke();
  check("a song pressed while the album plays waits its turn, and says so", waits.playing && waits.current?.title !== "Night Owl" && waits.queued.at(-1) === "Night Owl" && (await said()).at(-1) === "Night Owl plays after what is queued. Press it again to play it now.", { juke: waits, said: (await said()).slice(-1) });
  await press(await where("Night Owl, by Zoe Ray (1:00)"));
  const now = await until(async () => { const j = await juke(); return j.current?.title === "Night Owl" && j.playing ? j : null; }, 8000);
  check("pressed again, it plays now", !!now && streamed.some((u) => u.endsWith("/v1/audio/night-owl")), now ?? (await juke()));
  await page.screenshot({ path: join(SHOTS, "wavlake-headset.png") });
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("nothing went wrong on the page", errors.length === 0 && csp.length === 0, { errors, csp });
  check("the page stayed where it was", went.length === 1, went);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
