// "Your look" in the menu (docs/plans/docent-figure.md, phase 3, slice 4: `addLookEditor`, `createLookPreview`), at a
// desk and on a phone, in this checkout's Grove as built, under its rules, Chrome. The editor is put in this page's
// menu by the trial's word (`__nswpTrial.lookEditor`), with a store held in memory: a world's own page doesn't offer it
// otherwise. Checks:
//   - the section opens by its tab, and its card draws the visitor's own Docent, turning;
//   - a colour chosen shows at once on the preview, and nothing is kept until "Keep this look"; then it is;
//   - the preview draws only while the card is shown: closed, it stops, and its view is let go a few seconds after;
//   - no page errors. Pictures of the menu go to SHOTS.
// The Hat row (slice 6), with a stand-in bag of one hat: the party hat as sites/items/hats.json says it, signed here
// with a throwaway key (never the publisher's: signing the hats is the owner's word) and kept by this script's
// stand-in relay, its file this build's own (the Grove's /items/). At a desk and in the headset:
//   - "Hat" lists it (at a desk as offered to everyone, drawn faint; in the headset as in the bag); one press puts it
//     on, through the page's presence, and it shows on the preview (desk) or the body beside the menu (headset) at
//     once; another press takes it off; nothing is kept in the look. Putting an offered one in the bag is the Bag's
//     (packages/sdk/test/bag.test.ts): nobody is signed in here.
// In a made-up Quest 3 (iwer; slice 5), the tab pointed at and pressed with the trigger, as a visitor does:
//   - their whole body (the Docent, at their size) stands half a metre past the menu's left edge, on the floor,
//     facing them, only while "Your look" is open there; the card draws no small view as well;
//   - a colour chosen shows on it at once; another tab, or the menu put away, takes it away;
//   - no page errors. Pictures for the owner's Quest checks go to SHOTS.
//
//   npm run build && npm run trial -- trials/look-editor.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4396`;
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "look-editor");
mkdirSync(shots, { recursive: true });
const results = {};
const seen = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`look-editor: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// ---- The stand-in bag: one hat, signed with a throwaway key, kept by a relay of this script's.
const REAL = "https://grove.bitblocks.network";
const party = JSON.parse(readFileSync(join(NSWP, "sites", "items", "hats.json"), "utf8")).find((h) => h.d === "party");
if (!existsSync(join(DIST, "items", `${party.model.sha256}.glb`))) throw new Error("Build the sites after make-items first: node scripts/make-items.mjs && npm run build");
const partyEvent = core.finalizeEvent(core.buildItem({ ...party, now: Math.floor(Date.now() / 1000) }), crypto.getRandomValues(new Uint8Array(32)));
const HAT = `37303:${partyEvent.pubkey}:party`;
const HATS = [{ item: HAT, title: party.title }];
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
/** A relay that answers with the hat's description, and keeps nothing else. */
const relay = (ws) =>
  ws.onMessage((raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (m[0] === "REQ") {
      if (m.slice(2).some((f) => matches(f, partyEvent))) ws.send(JSON.stringify(["EVENT", m[1], partyEvent]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
    } else if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1]?.id, true, ""]));
  });
/** The Hat row and its first choice (theirs, or the first offered), pressed as the menu does: what the row listed. */
const pressHat = async (ev, page, offered = false) => {
  // Back to the list of parts first, where another part's choices are up.
  await ev(() => window.__nswpTest.controls.run("your-look-done"));
  await page.waitForTimeout(300);
  await ev(() => window.__nswpTest.controls.run("your-look-part-hat"));
  await page.waitForTimeout(400);
  const listed = await ev(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "your-look").items.map((i) => i.label));
  const faint = await ev(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "your-look").items.filter((i) => i.faint).map((i) => i.label));
  await ev((id) => window.__nswpTest.controls.run(id), offered ? "your-look-hat-offered-0" : "your-look-hat-0");
  return { listed, faint };
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 700 } }) });
    // At a desk and on a phone, the hat is offered to everyone; in the headset (below), it is in the stand-in bag.
    await ctx.addInitScript((hats) => (window.__nswpTrial = { gate: true, lookEditor: { offered: hats } }), HATS);
    await ctx.routeWebSocket(/^wss?:\/\//, relay);
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      // The kit's own file host for items is the Grove's /items/: answered from this build of it, under its rules.
      if (url.origin !== WORLD && !(url.origin === REAL && url.pathname.startsWith("/items/"))) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):|shader|THREE\.WebGLProgram/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(200); } };
    await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120000);
    const info = () => ev(() => window.__nswpTest.lookEditor());
    // Open the menu, and its "Your look" tab, as a visitor does.
    await ev(() => window.__nswpTest.hud.setOpen(true));
    await page.waitForTimeout(500);
    const hud = page.locator("nswp-hud");
    await hud.locator("button", { hasText: /^Your look$/ }).first().click({ timeout: 10000 });
    const drawing = await until(async () => ((await info()).preview.drawn > 10 ? await info() : null), 30000);
    check(`${where}: "Your look" opens by its tab, and its card draws the visitor's own Docent, turning`, !!drawing && drawing.preview.held, drawing ?? (await info()));
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-your-look.png`) });
    // A shell colour, chosen by its row and its swatch: shown at once, kept only at Keep this look.
    const before = (await info()).kept.color;
    await hud.locator("button", { hasText: /^Shell: / }).first().click({ timeout: 5000 });
    await page.waitForTimeout(700);
    results[`${where}: the shell's choices, as listed`] = await ev(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "your-look").items.map((i) => `${i.kind}:${i.label}`).join(", "));
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-shell-choices.png`) });
    await ev(() => window.__nswpTest.controls.run("your-look-color-1e6b6b"));
    await page.waitForTimeout(1200);
    const drawnAfter = (await info()).preview.drawn;
    check(`${where}: Teal chosen: nothing kept yet, the preview still drawing`, (await info()).kept.color === before && drawnAfter > (drawing?.preview.drawn ?? 0), { kept: (await info()).kept.color, before });
    await page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-teal-not-kept.png`) });
    await hud.locator("button", { hasText: /^Keep this look$/ }).first().click({ timeout: 5000 });
    check(`${where}: Keep this look keeps it, through the page's store`, !!(await until(async () => (await info()).kept.color === "#1e6b6b", 5000)), (await info()).kept);
    // Closed: the preview stops drawing, and its view is let go a few seconds after.
    await ev(() => window.__nswpTest.hud.setOpen(false));
    await page.waitForTimeout(600);
    results[`${where}: the menu is closed`] = await ev(() => window.__nswpTest.hud.open);
    const closedAt = (await info()).preview.drawn;
    await page.waitForTimeout(1500);
    const stillClosed = (await info()).preview.drawn;
    check(`${where}: closed, the preview draws nothing`, stillClosed === closedAt, { closedAt, stillClosed });
    check(`${where}: and its view is let go a few seconds after`, !!(await until(async () => (await info()).preview.held === false, 12000)), await info());
    // Opened again: drawn again.
    await ev(() => window.__nswpTest.hud.setOpen(true));
    await page.waitForTimeout(400);
    await hud.locator("button", { hasText: /^Your look$/ }).first().click({ timeout: 10000 }).catch(() => null);
    check(`${where}: opened again, it draws again`, !!(await until(async () => (await info()).preview.drawn > stillClosed + 5, 15000)), await info());
    if (!phone) {
      // The Hat row: the party hat from the stand-in bag, on at one press and on the preview at once; off at another.
      const { listed, faint } = await pressHat(ev, page, true);
      const on = await until(async () => ((await info()).preview.hat === HAT ? await info() : null), 30000);
      check(`${where}: Hat lists the hat offered to everyone, faint; one press puts it on, and the preview wears it`, listed.includes(party.title) && faint.includes(party.title) && listed.includes("No hat") && !!on, { listed, faint, preview: (await info()).preview });
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(shots, "desk-hat-on.png") });
      await ev(() => window.__nswpTest.controls.run("your-look-hat-offered-0"));
      check(`${where}: pressed again, it comes off`, !!(await until(async () => (await info()).preview.hat === "", 10000)), (await info()).preview);
      const keepShown = await ev(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "your-look").items.some((i) => i.label === "Keep this look"));
      check(`${where}: a hat is worn, not kept in the look: nothing to keep`, (await info()).kept.color === "#1e6b6b" && !keepShown, { kept: (await info()).kept, keepShown });
      await ev(() => window.__nswpTest.controls.run("your-look-done"));
    }
    await ev(() => window.__nswpTest.hud.setOpen(false));
    results[`${where}: what the preview drew, all told`] = (await info()).preview.drawn;
    check(`${where}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }
  // ---- In a made-up headset.
  {
    const where = "in a headset";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript((hats) => (window.__nswpTrial = { gate: true, lookEditor: { hats } }), HATS);
    await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    await ctx.routeWebSocket(/^wss?:\/\//, relay);
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      // The kit's own file host for items is the Grove's /items/: answered from this build of it, under its rules.
      if (url.origin !== WORLD && !(url.origin === REAL && url.pathname.startsWith("/items/"))) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):|shader|THREE\.WebGLProgram/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(200); } };
    await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120000);
    const info = () => ev(() => window.__nswpTest.lookEditor());
    // Into the made-up headset by a real press of Enter VR.
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check(`${where}: a real press starts a session`, !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
    await page.waitForTimeout(800);
    /** Point a controller at a place in the room, from just below and beside the eyes (as trials/menu-in-headset.mjs). */
    const aimAt = (side, target) => ev(([side, target]) => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const from = eyes.clone().set(eyes.x + (side === "right" ? 0.15 : -0.15), eyes.y - 0.25, eyes.z);
      const a = rig.worldToLocal(from.clone());
      const b = rig.worldToLocal(eyes.clone().set(...target));
      const d = b.clone().sub(a).normalize();
      const v = { x: d.y, y: -d.x, z: 0 };
      const w = 1 - d.z;
      const n = Math.hypot(v.x, v.y, v.z, w) || 1;
      const ctl = window.__xr.controllers[side];
      ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
      ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
    }, [side, target]);
    const trigger = async (side) => {
      await ev((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
      await page.waitForTimeout(150);
      await ev((side) => window.__xr.controllers[side].updateButtonValue("trigger", 0), side);
      await page.waitForTimeout(350);
    };
    const whereIs = (label) => ev((label) => window.__nswpTest.console.sheet?.whereIs(label) ?? null, label);
    /** Press a tab by pointing at it with the trigger, pressing the strip's right arrow until it is in sight. */
    const pressTab = async (label) => {
      for (let i = 0; i < 10; i++) {
        const at = await whereIs(label);
        if (at) {
          await aimAt("right", at);
          await page.waitForTimeout(300);
          await trigger("right");
          return true;
        }
        const arrow = await whereIs("tabs-right");
        if (!arrow) return false;
        await aimAt("right", arrow);
        await page.waitForTimeout(250);
        await trigger("right");
      }
      return false;
    };
    await ev(() => { for (const side of ["left", "right"]) window.__xr.controllers[side].position.y = 0.6; });
    await ev(() => window.__nswpTest.console.setOpen(true));
    await until(() => ev(() => window.__nswpTest.console.open), 8000);
    await page.waitForTimeout(700);
    check(`${where}: nothing stands beside the menu while another tab is up`, (await info()).beside.standing === false, (await info()).beside);
    const pressed = await pressTab("Your look");
    const standing = await until(async () => ((await info()).beside.standing ? await info() : null), 20000);
    const eyes = await ev(() => { const g = window.__nswpTest.console.group; let top = g; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.getWorldPosition(cam.position.clone()).toArray(); });
    const floor = await ev(() => { const g = window.__nswpTest.console.group; let top = g; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.parent.getWorldPosition(cam.position.clone()).y; });
    const b = standing?.beside;
    const m = standing?.menu;
    const across = b && m ? Math.hypot(b.at[0] - m[0], b.at[2] - m[2]) : null;
    // Its left, as the visitor sees it: looking along f = (the menu − the eyes), their left is (f.z, −f.x) on the floor.
    const leftOf = b && m ? (b.at[0] - m[0]) * (m[2] - eyes[2]) - (b.at[2] - m[2]) * (m[0] - eyes[0]) : null;
    const facing = b ? (() => { const fx = -Math.sin(b.facing), fz = -Math.cos(b.facing); const tx = eyes[0] - b.at[0], tz = eyes[2] - b.at[2]; const n = Math.hypot(tx, tz) || 1; return (fx * tx + fz * tz) / n; })() : null;
    seen[`${where}: the body beside the menu`] = { pressed, beside: b, menu: m, eyes, floor, across, leftOf, facing };
    check(`${where}: "Your look" pressed with the trigger stands their Docent beside the menu`, !!b && b.standing && b.body === "docent", b);
    check(`${where}: on the floor, half a metre past the menu's left edge (about 1 m from its middle), facing them`, !!b && Math.abs(b.at[1] - floor) < 0.001 && across !== null && across > 0.9 && across < 1.6 && leftOf !== null && leftOf > 0 && facing !== null && facing > 0.99, seen[`${where}: the body beside the menu`]);
    check(`${where}: the card draws no small view as well`, (await info()).preview.drawn === 0, (await info()).preview);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(shots, "headset-your-look.png") });
    // Turned a little to the left, toward it, as a visitor would to see themselves.
    await ev(() => window.__xr.quaternion.set(0, Math.sin(0.25), 0, Math.cos(0.25)));
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(shots, "headset-your-look-turned.png") });
    // Teal, chosen: on it at once, nothing kept.
    await ev(() => window.__nswpTest.controls.run("your-look-part-color"));
    await page.waitForTimeout(300);
    await ev(() => window.__nswpTest.controls.run("your-look-color-1e6b6b"));
    const teal = await until(async () => ((await info()).beside.shell === "#1e6b6b" ? await info() : null), 8000);
    check(`${where}: Teal chosen shows on it at once, nothing kept yet`, !!teal && teal.kept.color !== "#1e6b6b" && teal.beside.standing, teal ?? (await info()));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(shots, "headset-teal-not-kept.png") });
    await ev(() => window.__nswpTest.controls.run("your-look-done"));
    // The Hat row: on the body beside the menu at once.
    await page.waitForTimeout(300);
    const { listed } = await pressHat(ev, page);
    const hatOn = await until(async () => ((await info()).beside.hat === HAT ? await info() : null), 30000);
    check(`${where}: the hat put on from the Hat row shows on the body beside the menu`, listed.includes(party.title) && !!hatOn, { listed, beside: (await info()).beside });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(shots, "headset-hat-on.png") });
    await ev(() => window.__nswpTest.controls.run("your-look-hat-0"));
    check(`${where}: and comes off it at another press`, !!(await until(async () => (await info()).beside.hat === "" && (await info()).beside.standing, 10000)), (await info()).beside);
    await ev(() => window.__nswpTest.controls.run("your-look-done"));

    // Another tab: gone. Back to Your look: there again. The menu put away: gone.
    await ev(() => window.__xr.quaternion.set(0, 0, 0, 1));
    await page.waitForTimeout(400);
    await pressTab("Sound");
    check(`${where}: another tab takes it away`, !!(await until(async () => (await info()).beside.standing === false, 5000)), await info());
    await pressTab("Your look");
    check(`${where}: Your look again stands it again`, !!(await until(async () => (await info()).beside.standing === true, 5000)), await info());
    await ev(() => window.__nswpTest.console.pressLabelled("Close"));
    check(`${where}: the menu put away takes it away`, !!(await until(async () => (await info()).beside.standing === false, 5000)), await info());
    check(`${where}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, seen }, null, 1));
if (fail.length) {
  console.error(`look-editor: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`look-editor: ${Object.values(results).filter((v) => v === "ok").length} checks, all as expected`);
