// Explore, on arrival: after building something on the map, "Explore" puts one a few steps back from it, facing it, on free ground. At a
// desk, on a phone and in a made-up headset, by real presses. And who signs in after building isn't greeted in the middle of it: the
// welcome card waits for the next visit. No outside network. After building Forge:
// node --import tsx trials/forge-explore-arrival.mjs [desk] [phone] [headset] [signin]     (DIST=<folder>, SHOTS=<folder>)
// node --import tsx trials/forge-explore-arrival.mjs <dist> <out> desk|phone|headset
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill, releaseRead } from "./lib.mjs";
import { reveal } from "./forge-tools.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const args = process.argv.slice(2);
const single = args.length === 3 && !["desk","phone","headset","signin"].includes(args[0]);
if (single && !["desk","phone","headset"].includes(args[2])) throw Error("Choose desk, phone or headset");
const dist = resolve(single ? args[0] : process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = single ? args[1] : process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const modes = single ? [args[2]] : args.length ? args : ["desk", "phone", "headset", "signin"];
setTimeout(() => { console.error("forge-explore-arrival timed out"); process.exit(2); }, single ? 190000 : 360000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 120)); } };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), turned = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

async function visit(mode, browser) {
  const xr = mode === "headset", phone = mode === "phone", late = mode === "signin", name = (words) => mode + ": " + words, errors = [];
  kept.db.clear(); kept.out = true;
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  if (single) page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const picture = (what) => shots && page.screenshot({ path: join(shots, "arrive-" + mode + "-" + what + ".png") });
  const forge = () => ev(() => window.__nswpTest.state.forge);
  /** Where the head is, and which way it looks. */
  const head = () => ev(() => {
    const c = window.__nswpTest.console; let top = c.group; while (top.parent) top = top.parent;
    let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const p = cam.getWorldPosition(cam.position.clone());
    return { at: [p.x, p.z], yaw: window.__nswpTest.headLook().yaw };
  });
  /** The rooms of the open drawing, as the browser keeps it: middle and half diagonal, in metres. */
  const rooms = () => ev(async () => {
    const root = window.__nswpTest.state.forge.root;
    const read = (text) => JSON.parse(text)?.recipe?.studio?.blocks ?? JSON.parse(text)?.studio?.blocks;
    const own = Object.keys(localStorage).filter((k) => k.endsWith(root)).map((k) => localStorage.getItem(k))[0];
    const blocks = own ? read(own) : window.__forge?.recipe()?.studio?.blocks;
    return blocks?.map((b) => ({ at: [(b.x + b.w / 2) / 1000, (b.z + b.d / 2) / 1000], reach: Math.hypot(b.w, b.d) / 2000 }));
  });
  const bar = page.getByLabel("Forge workspace"), press = async (what) => {
    // Walking by keys takes the mouse, and the bar steps aside. The browser's Escape gives it back, and that is the way back to the map too.
    if (what === "Edit" && await ev(() => !!document.pointerLockElement)) return ev(() => document.exitPointerLock());
    if (what === "Room" && await reveal(bar, what)) return;
    const b = bar.getByRole("button", { name: what, exact: true }); return phone ? b.tap() : b.click(); };
  const words = () => ev(() => { const h = document.querySelector('[aria-label="Forge workspace"]'); return [...(h.shadowRoot ?? h).querySelectorAll("output")].map((o) => o.textContent).join(" "); });
  const welcome = page.locator("#forge-welcome[open]");
  const go = async () => {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  };
  const drag = async (a, b) => {
    if (phone) {
      const cdp = await ctx.newCDPSession(page), send = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
      await send("touchStart", a);
      for (let i = 1; i <= 6; i++) { await send("touchMove", a.map((v, k) => v + ((b[k] - v) * i) / 6)); await page.waitForTimeout(40); }
      return send("touchEnd");
    }
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
  };
  const build = async (a, b) => {
    const had = (await forge()).blocks;
    await press("Room"); await page.waitForTimeout(300);
    await drag(a, b);
    check(name("a room stands on the map"), (await until(forge, (f) => f.ready && f.blocks === had + 1))?.blocks === had + 1, await forge());
    return (await until(rooms, (r) => r?.length === had + 1))?.at(-1);
  };
  const looks = async (room, what) => {
    await until(forge, (f) => f.exploring && !f.overview && f.ready); await page.waitForTimeout(900);
    const h = await head(), far = apart(h.at, room.at), to = (Math.atan2(h.at[0] - room.at[0], h.at[1] - room.at[1]) * 180) / Math.PI;
    check(name(what + ", a few steps back from it"), far > room.reach + 1 && far < room.reach + 14, { h, room, far });
    check(name(what + ", looking at it"), turned(h.yaw, to) < 8, { h, to, room });
    return h;
  };

  if (late) {
    await go();
    check(name("a guest isn't greeted"), !await welcome.isVisible());
    await build([600, 420], [700, 500]);
    kept.out = false;
    await page.frames().find((x) => x.url().startsWith("https://bitlogin.network/")).evaluate(async (o) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...await window.reviewSigner({ t: "state" }) }, o), origin);
    await until(() => ev(() => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "fg-login"); return !i || (typeof i.hidden === "function" ? i.hidden() : i.hidden); }));
    let came = false;
    for (let i = 0; i < 14 && !came; i++) { came = await welcome.isVisible(); await page.waitForTimeout(400); }
    check(name("who signs in after building isn't interrupted"), !came);
    check(name("and the tools stay there"), await bar.isVisible());
    await picture("not-interrupted");
    await go();
    check(name("the next visit greets them"), await until(() => welcome.isVisible(), Boolean, 8000));
  } else {
    await go();
    if (phone) await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).tap();
    await page.waitForTimeout(600);
    const spots = phone ? [[[150, 330], [215, 395]], [[150, 330], [215, 395]]] : [[[560, 380], [660, 460]]];
    const room = await build(...spots[0]);
    if (!room) throw Error(name("the new room was not found"));
    const snapshot = () => ev(() => JSON.stringify(window.__forge.recipe()));
    const before = single && await snapshot();
    const returned = async () => {
      const state = await until(forge, f => !f.exploring && f.overview && f.ready);
      check(name("Edit returns to the map"), state?.overview && !state.exploring && state.ready);
      check(name("the entire drawing is unchanged"), before === await snapshot());
      await picture("back-in-edit");
    };
    await picture("map");
    if (xr) {
      const aim = (target) => ev((target) => {
        const c = window.__nswpTest.console; let top = c.group; while (top.parent) top = top.parent;
        let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
        const rig = cam.parent; rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z);
        const a = rig.worldToLocal(from), d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
        r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      }, target);
      const spot = (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words);
      await ev(() => window.__xr.position.set(0, 1.6, 0)); await ev(() => window.__nswpTest.controls.run("vr"));
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
      await page.waitForTimeout(2000);
      if (!(await forge()).overview) { await ev(() => window.__nswpTest.controls.run("forge-view")); await until(forge, (f) => f.overview); await page.waitForTimeout(800); }
      await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
      await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
      const wrist = async label => {
        if (!await until(() => spot(label))) throw Error("Missing wrist action " + label);
        await page.waitForTimeout(900);
        let was = null, still = 0;
        for (let i = 0; i < 30 && still < 3; i++) {
          const at = await spot(label); if (!at) throw Error("Lost wrist action " + label);
          await aim(at); await page.waitForTimeout(150);
          still = was && Math.hypot(...at.map((v, k) => v - was[k])) < .002 ? still + 1 : 0; was = at;
        }
        await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(130); await releaseRead(page, "right");
      };
      await wrist("Explore");
      const h = await looks(room, "they stand");
      // Nobody's view is turned once they are there.
      await page.waitForTimeout(3000);
      const later = await head();
      check(name("and nothing turns or moves them afterwards"), turned(later.yaw, h.yaw) < 1 && apart(later.at, h.at) < .05, { h, later });
      await picture("arrived");
      if (single) {
        await ev(() => window.__nswpTest.controls.signal("show:forge"));
        await wrist("Edit world");
        await returned();
      }
    } else {
      await press("Explore");
      const h = await looks(room, "one stands");
      const first = phone ? "Drag to look, tap the ground to walk" : "W A S D to walk, drag to look", then = phone ? "Edit takes you back to building" : "Escape or F2 to return";
      check(name("a line says how to walk here"), (await words()).includes(first), await words());
      await picture("arrived");
      check(name("after ten seconds it says the way back"), (await until(words, (w) => w.includes(then) && !w.includes(first), 14000))?.includes(then), await words());
      if (phone) check(name("without a key a phone hasn't got"), !/Escape|F2/.test(await words()), await words());
      if (phone) { await page.touchscreen.tap(250, 660); }
      else { await page.keyboard.down("KeyA"); await page.waitForTimeout(700); await page.keyboard.up("KeyA"); }
      const went = await until(head, (x) => apart(x.at, h.at) > .5, 5000);
      check(name("and that does walk"), apart(went.at, h.at) > .5, { h, went });
      // A tap is a walk of its own: it ends first.
      let left = await head();
      for (let i = 0; i < 20; i++) { await page.waitForTimeout(300); const now = await head(); const still = apart(now.at, left.at) < .005; left = now; if (still) break; }
      await press("Edit"); await until(forge, (f) => f.overview && f.ready); await page.waitForTimeout(600);
      if (single) await returned();
      await press("Explore"); await until(forge, (f) => f.exploring && !f.overview); await page.waitForTimeout(900);
      const again = await head();
      check(name("nothing new built: one stands where one stood"), apart(again.at, left.at) < .3, { left, again });
      // The place where they stood gets built over: that used to refuse.
      await press("Edit"); await until(forge, (f) => f.overview && f.ready); await page.waitForTimeout(600);
      if (!phone) {
        // The map's middle is the screen's; the first room tells how many pixels a metre is.
        const metre = 100 / (2 * room.reach / Math.hypot(1, .8)), mid = [610 - room.at[0] * metre, 420 - room.at[1] * metre];
        const p = [mid[0] + again.at[0] * metre, mid[1] + again.at[1] * metre];
        const over = await build([p[0] - 22, p[1] - 22], [p[0] + 26, p[1] + 26]);
        check(name("the second room stands where one stood"), over && apart(over.at, again.at) < over.reach, { over, again, p });
        await press("Explore");
        if (over) await looks(over, "built over: one stands beside it");
        await picture("built-over");
      }
    }
  }
  check(name("no page errors"), !errors.length, errors);
  await ctx.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try { for (const mode of modes) await visit(mode, browser); }
catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
