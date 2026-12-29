// In a headset the menu stays with the arm (the owner, 2026-12-28: "i like when the large panel is open connected to the
// arm and not floating in space"). In the Gallery, in a made-up Quest 3 (iwer):
//   A. Both hands down, something opens the menu on Travel while the note from arriving is up: nothing stands in the air,
//      and a line says "It's on your wrist.", before that note.
//   B. The left forearm turned palm up: the menu is there on Travel, with no press on the arch, and the line is gone. The
//      note is back beside it, for the time it had left.
//   C. The right hand's trigger held on the You tab while the left arm moves 4 cm: the tab stays where it was, within a
//      millimetre; let go, the tab is pressed, and the menu goes on to the arm.
//   D. Put away with the arm still up and opened again: on that arm at once, and no line is said.
//   E. The controller that wears it gone, the other still there: it is put away, and doesn't go up into the air.
//   F. Neither hand nor controller there for a while: it opens in front of the eyes, as before.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset and its controllers (iwer). Sealed: nothing but this machine's own address resolves.
// Pictures go to SHOTS (stays-on-the-arm-*.png). LABEL=before names those of an older build, whose checks A, C and E fail.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/stays-on-the-arm.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { releaseRead, ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const LABEL = process.env.LABEL ? `${process.env.LABEL}-` : "";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("stays-on-the-arm: out of time");
  process.exit(2);
}, 300000);
timer.unref();
const errors = [];
const elsewhere = new Set();

/** A visit to the Gallery in the made-up headset, both controllers there, held down. */
async function visit() {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(
    `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); try { localStorage.setItem("nswp.console.found-arm", "1"); } catch {}`,
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  // Into the headset by a real press.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  const presenting = !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: join(SHOTS, `stays-on-the-arm-${LABEL}${name}.png`) });
  /** What the console says of itself, and what is said in the headset. */
  const menu = () =>
    ev(() => {
      const c = window.__nswpTest.console;
      const d = c.describe();
      return { open: d.open, mount: d.mount, section: c.section, says: c.saying };
    });
  /** A controller placed from the eyes (right, up, ahead, in metres), turned by a quaternion, or toward a place in the room. */
  const place = (side, from, turn, toward = null) =>
    ev(
      ({ side, from, turn, toward }) => {
        const c = window.__nswpTest.console;
        let top = c.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const p = rig.worldToLocal(eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]));
        const ctl = window.__xr.controllers[side];
        ctl.position.set(p.x, p.y, p.z);
        if (!toward) return void ctl.quaternion.set(...turn);
        const d = rig.worldToLocal(eyes.clone().set(...toward)).sub(p).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, w) || 1;
        ctl.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      },
      { side, from, turn, toward },
    );
  /** How strongly what is said is drawn, 0 to 1: it fades in, and the first frame with the words has hardly any of it. */
  const strength = () =>
    ev(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let most = 0;
      top.traverse((o) => {
        if (o.name === "nswp-said" && o.visible) most = Math.max(most, o.material.opacity);
      });
      return most;
    });
  const where = (label) => ev((l) => window.__nswpTest.console.sheet.whereIs(l), label);
  const trigger = (value) => ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), value);
  return { ctx, page, until, presenting, ev, shot, menu, strength, place, where, trigger };
}
const DOWN = [0, 0, 0, 1];
const PALM_UP = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const apart = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : null);

try {
  const v = await visit();
  const down = async () => {
    await v.place("left", [-0.25, -0.7, 0.1], DOWN);
    await v.place("right", [0.25, -0.7, 0.1], DOWN);
  };
  check("a real press starts a session in the made-up headset", v.presenting, null);
  // Looking down a little, as one does to read a wrist.
  await v.ev(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
  await down();
  await v.page.waitForTimeout(1200);
  // The first-time note about moving is up: put away.
  await v.ev(() => window.__nswpTest.console.setOpen(false));
  await v.page.waitForTimeout(300);

  // ---- A
  // Said now, so that it is up however long the start took: as somebody hears it who opens the menu just after arriving.
  const NOTE = "You are in the room";
  await v.ev((note) => {
    window.__nswpTest.controls.say(note, "Others here can see you. Your microphone is off: Mic, beside Leave, turns it on. Leave is where Join was.");
    window.__nswpTest.controls.signal("show:travel");
  }, NOTE);
  await v.until(async () => (await v.menu()).says.includes("on your wrist"), 3000);
  const a = await v.menu();
  await v.until(async () => (await v.strength()) === 1, 3000);
  a.strength = await v.strength();
  await v.shot("a-waits");
  check("A. opened with both hands down: nothing in the air, and a line says it is on the wrist", !a.open && a.says === "It's on your wrist." && a.strength === 1, a);

  // ---- B
  await v.place("left", [-0.06, -0.3, 0.32], PALM_UP);
  await v.until(async () => (await v.menu()).mount === "wrist" && (await v.menu()).open, 6000);
  const back = await v.until(async () => (await v.menu()).says === NOTE, 2000);
  await v.page.waitForTimeout(1200);
  const b = await v.menu();
  await v.shot("b-on-the-arm");
  check("B. the wrist turned up: the menu is on it, on Travel, and the line is gone", b.open && b.mount === "wrist" && b.section === "travel" && !b.says.includes("on your wrist"), b);
  check("B. the note that was up before is back, for the time it had left", !!back, b);

  // ---- C
  const you = await v.where("You");
  await v.place("right", [0.2, -0.2, 0.1], DOWN, you);
  await v.page.waitForTimeout(400);
  const pulledAt = await v.where("You");
  await v.trigger(1);
  await v.page.waitForTimeout(100);
  await v.place("left", [-0.02, -0.3, 0.32], PALM_UP);
  await v.page.waitForTimeout(300);
  const heldAt = await v.where("You");
  await v.shot("c-held");
  await releaseRead(v.page);
  await v.page.waitForTimeout(900);
  const after = await v.where("You");
  const c = { held: apart(pulledAt, heldAt), after: apart(pulledAt, after), section: (await v.menu()).section };
  await v.shot("c-let-go");
  check("C. the trigger held while the arm moves 4 cm: the tab stays within a millimetre", c.held !== null && c.held < 0.001, c);
  check("C. let go: the tab was pressed, and the menu has gone on to the arm", c.section === "you" && c.after > 0.02, c);

  // ---- D
  await v.place("right", [0.25, -0.7, 0.1], DOWN);
  await v.ev(() => window.__nswpTest.console.setOpen(false));
  await v.page.waitForTimeout(500);
  const d = await v.ev(() => {
    window.__nswpTest.controls.signal("show:travel");
    const c = window.__nswpTest.console;
    const now = c.describe();
    return { open: now.open, mount: now.mount, section: c.section };
  });
  const said = new Set();
  for (let i = 0; i < 12; i++) {
    said.add((await v.menu()).says);
    await v.page.waitForTimeout(100);
  }
  await v.shot("d-opened-with-the-arm-up");
  check("D. opened with the arm up: on that arm at once, and no line", d.open && d.mount === "wrist" && d.section === "travel" && ![...said].some((s) => s.includes("on your wrist")), { d, said: [...said] });

  // ---- E
  await v.ev(() => {
    window.__xr.controllers.left.connected = false;
  });
  await v.until(async () => !(await v.menu()).open, 4000);
  const lost = await v.menu();
  await v.shot("e-arm-lost");
  check("E. the arm that wears it no longer there: put away, nothing in the air", !lost.open, lost);

  // ---- F
  await v.ev(() => window.__nswpTest.console.setOpen(false));
  await v.ev(() => {
    window.__xr.controllers.left.connected = false;
    window.__xr.controllers.right.connected = false;
  });
  await v.page.waitForTimeout(5000);
  await v.ev(() => window.__nswpTest.controls.signal("show:travel"));
  await v.page.waitForTimeout(800);
  const f = await v.menu();
  await v.shot("f-no-hands");
  check("F. no hand and no controller: in front of the eyes, as before", f.open && f.mount === "floating" && f.section === "travel", f);
  check("no page errors", errors.length === 0, errors);
  await v.ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nstays-on-the-arm: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
process.exit(fail.length ? 1 : 0);
