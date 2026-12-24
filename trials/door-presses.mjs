// A door answers a press only from close by, and a press that fires never opens one (docs/backlog/
// door-presses-and-the-dart-gun.md; `pressOf` in @nswp/core). The owner, 2026-12-03: "doors cant be clicked on unless
// closer. These things need to be really consistent across all worlds."
//
// In this checkout's Grove under its built rules, with a hall of doors stood by the page's trial hook (`standHall`), a
// hall door is pressed from beyond reach (about 7 m) and from within it (about 2 m), with nothing in hand and with the
// dart blaster in hand:
//   - desk: a quick click and a held click (past `PRESS.tapMs`), by a real mouse;
//   - phone: a tap, by a real touch screen (a touch is never the blaster's);
//   - the made-up headset (iwer's Quest 3): the trigger of each hand, pointed at the door.
// A far door is never gone through: it is walked (or, in a headset, jumped) towards, and the visitor ends nearer it. A
// near door is gone through (the visitor's Airlock is asked for), except by the blaster's own quick click or its own
// hand's trigger, which fire and go nowhere. A far hall door's press used to throw (`gates[any]`, world.ts): no page
// errors.
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's own signed description and model and its
// logic in the kit's locked box, every press. Stand-ins: the hall's doors (no announcements), the Airlock (refused and
// counted), the headset, and every relay (closed, but for the blaster's description).
//
//   npm run build && npm run trial -- trials/door-presses.mjs [desk|phone|headset]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4393`;
const REAL = "https://grove.bitblocks.network";
const AIRLOCK = "https://portal.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const BLASTER = JSON.parse(readFileSync(join(NSWP, "sites", "items", "dart-blaster.event.json"), "utf8"));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const REACH = core.PRESS.doorReach;
const door = (i) => ({ destination: { url: `https://world-${i}.example/` }, label: `World ${i}`, why: "Here for the trial" });
const PAGES = [{ doors: Array.from({ length: 10 }, (_, k) => door(k)), next: null }];

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`door-presses: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const devices = process.argv.slice(2).filter((a) => ["desk", "phone", "headset"].includes(a));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
mkdirSync(SHOTS, { recursive: true });
try {
  /** A fresh Grove with a hall stood where they arrive, and the blaster in hand where asked. */
  const open = async (device, blaster) => {
    const phone = device === "phone";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    await ctx.addInitScript(() => {
      window.__nswpTrial = { gate: true };
      // At a desk, moving the casual way, where the cursor presses: a first visit there moves the intense way.
      try {
        localStorage.setItem("nswp:fps", "0");
      } catch {
        /* a frame of the kit's own that keeps nothing */
      }
    });
    if (!phone) await ctx.addInitScript(() => {
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    });
    if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    const asked = { airlock: 0 };
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] !== "REQ") return;
        const [, sub, ...filters] = msg;
        if (blaster && filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
        ws.send(JSON.stringify(["EOSE", sub]));
      });
    });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === AIRLOCK) {
        if (route.request().isNavigationRequest()) asked.airlock++;
        return route.abort();
      }
      const fromReal = url.origin === REAL && url.pathname.startsWith("/items/");
      if (url.origin !== WORLD && !fromReal) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST)(url.pathname), ...(fromReal ? { "access-control-allow-origin": "*" } : {}) }, body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(120); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    if (device === "headset") {
      // In, with a real press of Enter VR.
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
      await until(() => enter.isVisible(), 10000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    }
    const at = await ev(() => window.__nswpTest.where());
    await ev(() => window.__nswpTest.face(0));
    await ev((o) => window.__nswpTest.standHall(o), { at, heading: 0, pages: PAGES });
    await until(() => ev(() => window.__nswpTest.hall().standing.length >= 6), 15000);
    if (blaster) {
      const first = await ev((c) => window.__nswpTest.hold(c), COORD);
      if (!first?.ok) await ev((c) => window.__nswpTest.hold(c), COORD);
      await until(() => ev(() => window.__nswpTest.play()?.script === "running"), 30000);
      await page.waitForTimeout(600);
    }
    return { ctx, page, ev, until, errors, asked };
  };

  /** Stand `away` metres from hall door `k` (along the corridor from it, or across), facing it, and say where it is. */
  const standBy = async (ev, k, away) => {
    // A walk from the last press ends first: a teleport doesn't stop one, and it would carry them off from where they stand.
    for (let t = 0; t < 40 && (await ev(() => window.__nswpTest.path().length)) > 0; t++) await new Promise((r) => setTimeout(r, 150));
    const d = (await ev(() => window.__nswpTest.hall())).standing[k];
    const [dx, , dz] = d.at;
    // Along the corridor (its axis is z), from the corridor's middle, so a far door is seen at a slant and a near one across.
    const mid = (await ev(() => window.__nswpTest.hall())).standing.reduce((s, g) => s + g.at[0], 0) / (await ev(() => window.__nswpTest.hall())).standing.length;
    const across = Math.abs(dx - mid);
    const along = Math.sqrt(Math.max(0, away * away - across * across));
    const sx = mid;
    const sz = dz + along;
    await ev(([x, z]) => window.__nswpTest.teleport(x, z), [sx, sz]);
    const yaw = (Math.atan2(-(dx - sx), -(dz - sz)) * 180) / Math.PI;
    // Faced, and faced again until the heading holds: a page that has just loaded may still be turning them its own
    // way (where they arrived facing), and a door measured mid-turn can be off the screen when it is pressed.
    let now = null;
    for (let t = 0; t < 10; t++) {
      await ev(([y]) => window.__nswpTest.face(y, 0), [yaw]);
      await new Promise((r) => setTimeout(r, 500));
      const held = Math.abs((await ev(() => window.__nswpTest.heading())) - yaw) < 0.5;
      now = (await ev(() => window.__nswpTest.hall())).standing[k];
      const size = await ev(() => [innerWidth, innerHeight]);
      if (held && now.screen && now.screen[0] > 8 && now.screen[0] < size[0] - 8 && now.screen[1] > 8 && now.screen[1] < size[1] - 8) break;
    }
    const where = await ev(() => window.__nswpTest.where());
    const size = await ev(() => [innerWidth, innerHeight]);
    const shown = !!now.screen && now.screen[0] > 8 && now.screen[0] < size[0] - 8 && now.screen[1] > 8 && now.screen[1] < size[1] - 8;
    return { screen: shown ? now.screen : null, seenAt: now.screen, foot: [dx, dz], far: Math.hypot(dx - where[0], dz - where[1]) };
  };
  const farFrom = async (ev, foot) => {
    const w = await ev(() => window.__nswpTest.where());
    return Math.hypot(foot[0] - w[0], foot[1] - w[1]);
  };
  const sent = (ev) => ev(() => window.__nswpTest.play()?.sent ?? 0);
  /** How far from the door they are every 200 ms for 1.6 s, and the path the stroll took: what a walk did. */
  const walked = async (ev, page, foot) => {
    const steps = [];
    for (let k = 0; k < 8; k++) {
      await page.waitForTimeout(200);
      steps.push(Math.round((await farFrom(ev, foot)) * 100) / 100);
    }
    return { steps, path: await ev(() => window.__nswpTest.path()) };
  };

  for (const device of devices.length ? devices : ["desk", "phone", "headset"]) {
    const n = (s) => `${device}: ${s}`;
    for (const blaster of [false, true]) {
      const w = blaster ? "with the dart blaster" : "with nothing in hand";
      const { ctx, page, ev, until, errors, asked } = await open(device, blaster);
      try {
        if (blaster) check(n("the dart blaster is in hand, its logic running"), (await ev(() => window.__nswpTest.play()?.script)) === "running", await ev(() => window.__nswpTest.play()));
        // ---- From beyond reach.
        let at = await standBy(ev, 2, 7);
        const press = async (spot, how) => {
          if (device === "desk") {
            await page.mouse.move(spot[0], spot[1]);
            await page.mouse.down();
            await page.waitForTimeout(how === "held" ? core.PRESS.tapMs + 180 : 60);
            await page.mouse.up();
          } else if (device === "phone") await page.touchscreen.tap(spot[0], spot[1]);
        };
        const trigger = async (hand) => {
          // The hand held ahead at the head's height less a little, pointing straight on at the door it faces.
          await ev((h) => {
            const c = window.__xr.controllers[h];
            c.position.set(h === "right" ? 0.05 : -0.05, 1.25, -0.25);
            c.quaternion.set(0, 0, 0, 1);
          }, hand);
          await page.waitForTimeout(400);
          await ev((h) => window.__xr.controllers[h].updateButtonValue("trigger", 1), hand);
          await page.waitForTimeout(250);
          await releaseRead(page, hand);
          await page.waitForTimeout(400);
        };
        check(n(`${w}: the far door stands beyond reach (${REACH} m), on the screen`), at.far > REACH + 1 && (device === "headset" || !!at.screen), at);
        if (device !== "headset") {
          const before = { sent: await sent(ev), far: at.far };
          // What is under the press: the view's canvas, or something of the kit's over it (a stick, a bar).
          const under = await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName.toLowerCase()}${e.getAttribute("data-nswp") ? `[${e.getAttribute("data-nswp")}]` : ""}` : null; }, at.screen);
          await press(at.screen, "quick");
          const walk = await walked(ev, page, at.foot);
          const after = { sent: await sent(ev), far: await farFrom(ev, at.foot), airlock: asked.airlock, walk, screen: at.screen, under };
          if (blaster && device === "desk") check(n(`${w}: a quick click on a far door fires, and goes nowhere`), after.sent > before.sent && after.airlock === 0, { before, after });
          else check(n(`${w}: a ${device === "phone" ? "tap" : "click"} on a far door goes nowhere, and walks towards it`), after.airlock === 0 && after.far < before.far - 0.5, { before, after });
          if (blaster && device === "desk") {
            at = await standBy(ev, 2, 7);
            const b2 = { sent: await sent(ev), far: at.far };
            await press(at.screen, "held");
            const walk = await walked(ev, page, at.foot);
            const a2 = { sent: await sent(ev), far: await farFrom(ev, at.foot), airlock: asked.airlock, walk };
            check(n(`${w}: a held click on a far door doesn't fire, goes nowhere, and walks towards it`), a2.sent === b2.sent && a2.airlock === 0 && a2.far < b2.far - 0.5, { b2, a2 });
          }
        } else {
          // The hand that holds nothing (the left, where the blaster is in the right), then the holding hand.
          const before = { sent: await sent(ev), far: at.far };
          await trigger("left");
          await page.waitForTimeout(1200);
          const after = { sent: await sent(ev), far: await farFrom(ev, at.foot), airlock: asked.airlock, holdingHand: await ev(() => window.__nswpTest.heldHold?.()?.hand ?? null) };
          check(n(`${w}: the trigger on a far door goes nowhere, and steps towards it, stopping short of it`), after.airlock === 0 && after.sent === before.sent && after.far < before.far - 0.5 && after.far > REACH * 0.5, { before, after });
          if (blaster) {
            at = await standBy(ev, 2, 7);
            const b2 = { sent: await sent(ev) };
            await trigger("right");
            await page.waitForTimeout(800);
            const a2 = { sent: await sent(ev), airlock: asked.airlock };
            check(n(`${w}: the holding hand's trigger on a far door fires, and goes nowhere`), a2.airlock === 0 && a2.sent > b2.sent, { b2, a2 });
          }
        }
        // ---- From within reach.
        at = await standBy(ev, 2, 2);
        check(n(`${w}: the near door stands within reach`), at.far < REACH && (device === "headset" || !!at.screen), at);
        if (blaster && device !== "phone") {
          const b = { sent: await sent(ev) };
          if (device === "desk") await press(at.screen, "quick");
          else await trigger("right");
          await page.waitForTimeout(900);
          const a = { sent: await sent(ev), airlock: asked.airlock };
          check(n(`${w}: ${device === "desk" ? "a quick click" : "the holding hand's trigger"} on a near door fires, and doesn't go through it`), a.sent > b.sent && a.airlock === 0, { b, a });
          at = await standBy(ev, 2, 2);
        }
        await page.screenshot({ path: join(SHOTS, `door-presses-${device}-${blaster ? "blaster" : "empty"}.png`) });
        const before = { far: await farFrom(ev, at.foot), path: await ev(() => window.__nswpTest.path()), screen: at.screen };
        if (device === "headset") await trigger("left");
        else await press(at.screen, blaster && device === "desk" ? "held" : "quick");
        const went = await until(() => asked.airlock > 0, 8000);
        // Gone through, the page is on its way to the (refused) Airlock and can't be asked anything more.
        const after = went ? null : { far: await farFrom(ev, at.foot).catch(() => null), path: await ev(() => window.__nswpTest.path()).catch(() => null) };
        check(n(`${w}: ${device === "headset" ? "the other hand's trigger" : blaster && device === "desk" ? "a held click" : device === "phone" ? "a tap" : "a click"} on a near door goes through it`), !!went, { airlock: asked.airlock, before, after });
        check(n(`${w}: no page errors`), errors.length === 0, errors);
      } finally {
        await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\ndoor-presses: ${fail.length} failed`);
  process.exit(1);
}
console.log(`\ndoor-presses: all passed`);
