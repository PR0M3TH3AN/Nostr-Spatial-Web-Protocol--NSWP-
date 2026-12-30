// Paste and links in a room's chat in a headset (docs/backlog/vr-chat-paste-and-links.md), in the Gallery, in a made-up
// Quest 3 (iwer). Everything is pointed at with a controller and pressed with its trigger, through the world's own
// select.
//
//   - With the clipboard given to the page: the chat's box to write in asks the keyboard; Paste, pressed, types what
//     is on the clipboard; Enter says it in the room, whole.
//   - With the clipboard kept from the page: Paste says so in the headset, and types nothing.
//   - A line from someone else with an address in it: the address is drawn as a link; pressed, the crossing's room
//     shuts round the visitor naming its host, and they go to their Airlock with the address and ask=1.
//
// What is real: this checkout's build of the Gallery, its kit, a real Chrome, the world's own rays and select. Made up:
// the headset (iwer), the other person's line (said into the room's chat as the room says one), BitLogin (a stand-in
// signer), and the Airlock (a blank page, its address kept). Nothing is fetched from anywhere else.
//
//   npm run build && npm run trial -- trials/chat-paste-links.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, JOIN_ROOM, fulfill, headsetFrames, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const AIRLOCK = "https://portal.bitblocks.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  // As it goes, so that a run that stops says how far it came.
  console.log(ok ? `ok: ${name}` : `failed: ${name} ${JSON.stringify(got ?? null)}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const timer = setTimeout(() => { console.error("chat-paste-links: out of time"); process.exit(2); }, 240000);
  timer.unref();
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  const elsewhere = new Set();
  const toAirlock = [];
  let looked;
  const look = new Promise((done) => void (looked = done));
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // The visitor's Airlock: where a link pressed in chat goes, kept to be read back, and never reached.
    if (url.origin === AIRLOCK) {
      toAirlock.push(route.request().url());
      // A page stays as it is until the next one answers: held here until the crossing's room has been looked at, and
      // never longer than eight seconds.
      await Promise.race([look, new Promise((done) => setTimeout(done, 8000))]);
      return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>Airlock</title>" });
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
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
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
  const key = (k) => page.evaluate((k) => window.__nswpTest.panels.keyboard.pointOf(k)?.toArray() ?? null, k);
  const kb = () => page.evaluate(() => window.__nswpTest.panels.keyboard.info());
  const lines = () => page.evaluate(() => window.__nswpTest.controls.view().chat.lines.map((l) => ({ text: l.text, mine: l.mine })));

  // Into the room, and the chat panel up from the bar's Chat key.
  await page.evaluate(JOIN_ROOM);
  await until(() => page.evaluate(() => window.__nswpTest.controls.view().chat.ready), 15000);
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(700);
  await press(await where("bar:Chat"));
  check("the room's chat panel is up in the headset", (await page.evaluate(() => window.__nswpTest.console.sheet?.state?.chat ?? null)) === "room", await page.evaluate(() => window.__nswpTest.console.sheet?.state ?? null));

  // ---- Paste, with the clipboard given to the page.
  const copied = "see https://grove.bitblocks.network/ and bring a lamp";
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: WORLD });
  await page.evaluate((t) => navigator.clipboard.writeText(t), copied);
  await press(await where("chat:write"));
  await page.waitForTimeout(700); // it comes forward to be written in
  const asked = await kb();
  check("the box to write in asks the kit's keyboard, which has a Paste key", asked.open && asked.keys.includes("paste"), { open: asked.open, keys: asked.keys });
  await press(await key("kb:paste"));
  const pasted = await until(async () => ((await kb()).value === copied ? true : null), 5000);
  check("Paste, pressed with the trigger, types what is on the clipboard", !!pasted, await kb());
  await press(await key("kb:enter"));
  await page.waitForTimeout(700);
  check("Enter says it in the room, whole", (await lines()).some((l) => l.mine && l.text === copied), await lines());
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);

  // ---- Paste, with the clipboard kept from the page.
  await ctx.clearPermissions();
  await press(await where("chat:write"));
  await page.waitForTimeout(700);
  await press(await key("kb:paste"));
  const refused = await until(async () => ((await kb()).notice ? await kb() : null), 6000);
  check("kept from the page, Paste says so in the headset and types nothing", !!refused && /^What you copied couldn't be read here\. Copy the words, /.test(refused.notice) && refused.value === "", refused ?? (await kb()));
  await page.screenshot({ path: join(SHOTS, "chat-paste-refused.png") });
  await press(await key("kb:cancel"));
  await page.waitForTimeout(700);

  // ---- A link from someone else, pressed.
  await page.evaluate(() => window.__nswpTest.controls.chat.add({ who: "Ana", text: "come to https://grove.bitblocks.network/ now", id: "ana" }));
  await page.waitForTimeout(600);
  const linkAt = await until(() => where("chat:link:0"), 4000);
  check("an address in someone's line is drawn as a link that can be pressed", !!linkAt, { linkAt, follows: await page.evaluate(() => window.__nswpTest.controls.view().chat.follows) });
  await page.screenshot({ path: join(SHOTS, "chat-link.png") });
  if (linkAt) await aimAt("right", linkAt);
  await page.waitForTimeout(300);
  // The press leaves the page, and a page that is leaving may answer no question put to it from outside. So from the
  // trigger's release on, nothing is asked: the page itself says each state its crossing comes to.
  const states = [];
  let shut = () => {};
  const isShut = new Promise((done) => (shut = done));
  page.on("console", (m) => {
    const said = /^\[trial\] crossing (\w+)$/.exec(m.text())?.[1];
    if (said) states.push(said);
    if (said === "shut") shut();
  });
  await page.evaluate(() => {
    let last = "";
    setInterval(() => {
      const now = window.__nswpTest.crossing?.() ?? "";
      if (now !== last) console.log(`[trial] crossing ${(last = now)}`);
    }, 4);
    window.__xr.controllers.right.updateButtonValue("trigger", 1);
  });
  await headsetFrames(page);
  // Not waited for: its answer may come only once the page has gone.
  void page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)).catch(() => null);
  await Promise.race([isShut, new Promise((done) => setTimeout(done, 6000))]);
  check("pressed, the crossing's room shuts round the visitor", states.includes("shut"), { states, asked: toAirlock.length });
  looked();
  // The page's own address once it has gone: a request never carries what is after the "#", where the Airlock is told.
  const went = await until(() => (toAirlock.length && page.url().startsWith(AIRLOCK) ? page.url() : null), 15000);
  const hash = went ? new URL(went).hash : "";
  check("they go to their Airlock, for the address, with ask=1", !!went && hash.includes(`to=${encodeURIComponent("https://grove.bitblocks.network/")}`) && /(#|&)ask=1(&|$)/.test(hash), went);
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
