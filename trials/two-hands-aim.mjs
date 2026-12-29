// Two hands pointing, one thing lit: the hand that presses is the hand whose target is lit (docs/backlog/
// two-hands-one-aim.md; Worlds, in COMBATRIG, 2026-12-16: with both pointing, the right hand's menu row, panel or door
// stayed lit while the left pressed another, though the press itself picked by its own ray).
//
// In the Gallery, in a made-up Quest 3 (iwer), hands held apart, each at a different thing of one kind, each pressing
// in turn with its trigger. For the menu (two of its tabs), a panel (two keys of the headset's keyboard) and a door
// (the Gallery's two):
//   - the hand moved last leads before any press: its target is the one lit;
//   - the left presses: what is lit is what the left points at, and only that; then the right: the right's;
//   - one thing lit at a time, never one from each hand.
//
// What is real: this checkout's build of the Gallery, its kit, a real Chrome, the world's own rays, select and frame loop.
// Made up: the headset (iwer). Nothing is fetched from anywhere else; no room is joined.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/two-hands-aim.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// BitLogin's frame, standing in: nobody signed in.
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const timer = setTimeout(() => {
    console.error("two-hands-aim: out of time");
    process.exit(2);
  }, 240000);
  timer.unref();
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    // The kit's TURN service is answered as it answers a page not of bitblocks.network: no TURN. Nothing goes to it.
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
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(150);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
  await page.waitForTimeout(800);

  /** Point a controller at a place in the room, from below and beside the eyes, as a hand held out does: hands apart. */
  const aimAt = (side, target) =>
    page.evaluate(
      ([side, target]) => {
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
        const from = eyes.clone().set(eyes.x + (side === "right" ? 0.25 : -0.25), eyes.y - 0.25, eyes.z);
        const a = rig.worldToLocal(from.clone());
        const b = rig.worldToLocal(eyes.clone().set(...target));
        const d = b.clone().sub(a).normalize();
        const v = { x: d.y, y: -d.x, z: 0 };
        const w = 1 - d.z;
        const n = Math.hypot(v.x, v.y, v.z, w) || 1;
        const ctl = window.__xr.controllers[side];
        ctl.position.x = a.x;
        ctl.position.y = a.y;
        ctl.position.z = a.z;
        ctl.quaternion.x = v.x / n;
        ctl.quaternion.y = v.y / n;
        ctl.quaternion.z = v.z / n;
        ctl.quaternion.w = w / n;
      },
      [side, target],
    );
  const trigger = async (side) => {
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(120);
  };
  const release = async (side) => {
    await releaseRead(page, side);
    await page.waitForTimeout(300);
  };
  // What each controller's ray meets now (by slot), and what the frame loop lit and for which slot.
  const look = () =>
    page.evaluate(() => {
      const t = window.__nswpTest;
      const lit = t.state.aimLit ?? null;
      const named = lit ? (lit.menu ? `console:${lit.menu}` : lit.panel ? lit.panel : lit.door !== null ? `door:${lit.door}` : null) : null;
      return { pointed: [0, 1].map((s) => t.pointedAt?.(s) ?? null), lit, named };
    });

  /**
   * One kind of thing: the left at `a`, the right at `b`; the right moved last. Then the left presses, and the right.
   * `ok(lit)` says the lit thing is of this kind.
   */
  const pair = async (kind, a, b, ok, { heldOnly = false } = {}) => {
    // By a movement the lead goes over at most once a second (`LEAD_HAND.restS`).
    await aimAt("left", a);
    await page.waitForTimeout(1300);
    await aimAt("right", b);
    await page.waitForTimeout(1300);
    const before = await look();
    const [p0, p1] = before.pointed;
    // Which slot is which hand: the one pointing at `a` is the left.
    const leftSlot = p0 && p0 !== p1 ? 0 : 1;
    const rightSlot = 1 - leftSlot;
    const apart = !!p0 && !!p1 && p0 !== p1;
    check(`${kind}: the hands point at two different ones`, apart, before);
    check(`${kind}: before a press, the hand moved last (the right) has its target lit`, apart && before.lit?.hand === rightSlot && before.named === before.pointed[rightSlot] && ok(before.lit), before);
    // A door's press goes through it: for doors what is lit is read while the trigger is held, and the hand is turned up
    // to the sky before it lets go, so the release presses nothing. Then it points back.
    const letGo = async (side, at) => {
      if (heldOnly) {
        // A few frames for the new aim to be the controller's before the release is read.
        await aimAt(side, [0, 40, -20]);
        await page.waitForTimeout(400);
      }
      await release(side);
      if (heldOnly) {
        await aimAt(side, at);
        await page.waitForTimeout(300);
      }
    };
    const same = (seen, slot) => seen.lit?.hand === slot && seen.named === seen.pointed[slot] && ok(seen.lit);
    await trigger("left");
    const whileLeft = await look();
    await letGo("left", a);
    const afterLeft = heldOnly ? null : await look();
    check(`${kind}: the left presses: what is lit is the left's, and only that`, apart && same(whileLeft, leftSlot) && (heldOnly || same(afterLeft, leftSlot)), { whileLeft, afterLeft });
    await trigger("right");
    const whileRight = await look();
    await letGo("right", b);
    const afterRight = heldOnly ? null : await look();
    check(`${kind}: then the right presses: the right's`, apart && same(whileRight, rightSlot) && (heldOnly || same(afterRight, rightSlot)), { whileRight, afterRight });
    return { before, afterLeft, afterRight };
  };

  // ---- The menu: two of its tabs.
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(800);
  const tabs = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    return c.describe().sections.map((label) => ({ label, at: c.sheet.whereIs(label) })).filter((x) => x.at);
  });
  check("the menu shows two tabs to point at", tabs.length >= 2, tabs);
  if (tabs.length >= 2) {
    const first = tabs[0];
    const last = tabs[tabs.length - 1];
    await pair("the menu", first.at, last.at, (lit) => !!lit?.menu && !lit.panel && lit.door === null);
    await page.screenshot({ path: join(SHOTS, "two-hands-menu.png") });
  }
  await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  await page.waitForTimeout(500);

  // ---- A panel: two keys of the headset's keyboard, far apart on it.
  await page.evaluate(() => void window.__nswpTest.panels.keyboard.ask({ title: "Two hands", value: "" }));
  await page.waitForTimeout(800);
  const keys = await page.evaluate(() => ["q", "p"].map((k) => window.__nswpTest.panels.keyboard.pointOf(`kb:${k}`)?.toArray() ?? null));
  check("the keyboard shows two keys to point at", keys.every(Boolean), keys);
  if (keys.every(Boolean)) {
    await pair("a panel", keys[0], keys[1], (lit) => !!lit?.panel && !lit.menu && lit.door === null);
    await page.screenshot({ path: join(SHOTS, "two-hands-panel.png") });
  }
  await page.evaluate(() => window.__nswpTest.panels.keyboard.cancel());
  await page.waitForTimeout(500);

  // ---- A door: the Gallery's two, at the far end, from 2.94 m before each: a door is lit only within a press's reach
  // of it (`PRESS.doorReach`, 3.05 m), and a press there goes through, so each hand lets go pointing at the sky.
  await page.evaluate(() => window.__nswpTest.teleport(0, -6));
  await page.waitForTimeout(600);
  const doors = await page.evaluate(() => window.__nswpTest.doors().map((d) => [d.at[0], 1.4, d.at[2]]));
  check("the Gallery shows two doors to point at", doors.length >= 2, doors);
  if (doors.length >= 2) {
    await pair("a door", doors[0], doors[1], (lit) => lit?.door !== null && !lit?.menu && !lit?.panel, { heldOnly: true });
    await page.screenshot({ path: join(SHOTS, "two-hands-door.png") });

    // One hand at a door, and the other hanging: at the floor ahead, swaying three degrees to either side, as hands do.
    await aimAt("left", [doors[1][0] - 1, 0, -7.5]);
    await page.waitForTimeout(800);
    await aimAt("right", doors[1]);
    await page.waitForTimeout(700);
    const hung = [];
    for (let i = 0; i < 60; i++) {
      await aimAt("left", [doors[1][0] - 1 + 0.12 * Math.sin(i / 2), 0, -7.5 + 0.12 * Math.cos(i / 3)]);
      await page.waitForTimeout(60);
      const { lit } = await look();
      hung.push({ door: lit?.door ?? null, hand: lit?.hand ?? null, lead: lit?.lead ?? null });
    }
    const stays = hung.filter((s) => s.door !== null && s.hand === hung[0].hand).length;
    check("a door: it stays lit while the other hand hangs and sways", stays === hung.length, { stays, of: hung.length, leads: [...new Set(hung.map((s) => s.lead))], first: hung.find((s) => s.door === null) });
  }

  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
