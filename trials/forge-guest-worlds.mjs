// Somebody builds as a guest, then signs in while a world is open: My Worlds tells of their worlds, shows them, and brings along
// the ones they choose, by real presses: a mouse, a finger, and a made-up headset's ray and trigger. The account is made up and
// there is no outside network. After building Forge:
// node --import tsx trials/forge-guest-worlds.mjs [desk] [phone] [headset] [many]     (DIST=<folder>, SHOTS=<folder>, OLD=1 for a build without it)
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { newRecipe, normalize as recipeOf } from "../sites/forge/src/voxel/recipe.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2), modes = asked.length ? asked : ["desk", "phone", "headset", "many"];
setTimeout(() => { console.error("forge-guest-worlds: over 10 minutes"); process.exit(2); }, 600000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
// A page built from other code proves nothing: it has to hold these rows, and be younger than what it is built from. OLD=1 looks at an older one on purpose.
const built = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith(".js")).some((f) => readFileSync(join(dist, f), "utf8").includes("fg-guest-line"));
const written = Math.max(...["worlds.ts", "guest-worlds.ts"].map((f) => statSync(join(ROOT, "sites/forge/src", f)).mtimeMs));
console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
if (!process.env.OLD && (!built || (!process.env.DIST && statSync(join(dist, "app.js")).mtimeMs < written))) { console.error("forge-guest-worlds: this build isn't made from this code"); process.exit(2); }
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 15000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const hills = (n, side) => Buffer.from(JSON.stringify(recipeOf({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "add", pointsMm: [[side * (i + 1) * 2500, 0, i % 2 ? 6000 : -6000]], radiusMm: 4000 })) })));
const made = { "/island.json": hills(4, 1), "/harbor.json": hills(3, -1) };
const inAccount = () => { const data = kept.read("forge-library-v1"); return data ? [...kept.db.values()].map((e) => kept.slotOf(e.id)).filter((s) => s?.startsWith("fg-h-")).length : 0; };

// "many" is a phone with twenty worlds.
async function visit(what, browser) {
  const many = what === "many", mode = many ? "phone" : what;
  kept.db.clear();
  kept.out = true;
  const errors = [], name = (words) => what + ": " + words, xr = mode === "headset";
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(mode === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (made[u.pathname]) return fulfill(route, { status: 200, headers: siteRules(dist)("/"), contentType: "application/json", body: made[u.pathname] });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  let n = 0;
  const picture = (of) => shots && page.screenshot({ path: join(shots, "guest-" + what + "-" + ++n + "-" + of + ".png") });
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.filter((i) => !is(i.hidden)).map((i) => [i.id, String(is(i.label)).slice(0, 90)]); });
  const label = async (id) => (await rows()).find(([i]) => i === id)?.[1] ?? "";
  const run = (id, value) => ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const root = () => ev(() => window.__nswpTest.state.forge?.root);
  const panel = page.getByLabel("Forge worlds");
  const hand = {
    spot: (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words),
    aim: (words) => ev((words) => {
      const con = window.__nswpTest.console, at = con.sheet?.whereIs(words);
      if (!at) return false;
      let top = con.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      const rig = c.parent; rig.updateMatrixWorld(true);
      const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
      const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize(), w = 1 - d.z, l = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / l, -d.x / l, 0, w / l);
      return true;
    }, words),
    button: (id, v) => ev(([id, v]) => window.__xr.controllers.right.updateButtonValue(id, v), [id, v]),
    async press(words) {
      for (let i = 0; i < 14 && !(await this.spot(words)); i++) {
        await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), i < 7 ? .6 : -.6);
        await page.waitForTimeout(300);
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(700);
      if (!(await this.aim(words))) return false;
      await page.waitForTimeout(450);
      await this.button("trigger", 1); await page.waitForTimeout(180);
      await this.button("trigger", 0); await page.waitForTimeout(600);
      return true;
    },
  };
  /** The row itself is pressed, as a person does it. */
  async function press(id) {
    const words = await until(() => label(id));
    let ok = false, why = "";
    if (xr) ok = !!words && await hand.press(words);
    else {
      const b = panel.locator('[data-id="' + id + '"]');
      ok = await b.scrollIntoViewIfNeeded({ timeout: 5000 }).then(() => (mode === "phone" ? b.tap() : b.click())).then(() => true, (e) => ((why = String(e.message).slice(0, 900)), false));
      await page.waitForTimeout(300);
    }
    if (!ok) { check(name(id + " is there and pressed"), false, why || await rows()); throw Error("no further"); }
  }
  const welcomed = async () => {
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (!await begin.isVisible().catch(() => false)) return false;
    await (mode === "phone" ? begin.tap() : begin.click());
    return true;
  };
  const go = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await welcomed();
  };
  const worlds = async () => {
    if (xr) {
      await ev(() => window.__xr.position.set(0, 1.6, 0));
      await run("vr");
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
      return ev(() => window.__nswpTest.controls.signal("show:my-worlds"));
    }
    const b = page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true });
    return mode === "phone" ? b.tap() : b.click();
  };
  /** The page's own rows, and whether each is seen whole on the screen, not behind the edge of the panel. */
  const seen = (id) => panel.locator('[data-id="' + id + '"]').evaluate((el) => {
    const r = el.getBoundingClientRect(), y = (r.top + r.bottom) / 2, x = (r.left + r.right) / 2;
    return r.height > 30 && [r.top + 3, y, r.bottom - 3].every((y) => y > 0 && y < innerHeight && el.contains(el.getRootNode().elementFromPoint(x, y)));
  }, null, { timeout: 5000 }).catch(() => false);
  async function twenty() {
    await press("fg-guest-look");
    await until(() => label("fg-before-3"));
    await page.waitForTimeout(2000);
    await picture("shown");
    check(name("the button is in view at once"), await seen("fg-bring-yes") && await label("fg-bring-yes") === "Save 20 worlds to your account", await rows());
    const names = new Set();
    let there = true;
    for (let p = 0; p < 5; p++) {
      for (let i = 0; i < 4; i++) names.add((await label("fg-before-" + i)).split(" ·")[0]);
      if (p === 2) { await press("fg-before-1"); check(name("one of the third page is left out"), await until(() => label("fg-bring-yes"), (l) => l === "Save 19 worlds to your account") === "Save 19 worlds to your account", await rows()); }
      if (p < 4) { const at = await label("fg-before-0"); await press("fg-next"); await until(() => label("fg-before-0"), (l) => l && l !== at); await page.waitForTimeout(300); }
      there &&= await seen("fg-bring-yes");
    }
    check(name("all twenty can be looked through"), names.size === 20 && !names.has(""), [...names]);
    check(name("the button stays in view on every page"), there);
    await page.waitForTimeout(1500);
    await picture("last-page");
    await press("fg-bring-yes");
    check(name("the one left out is told of"), await until(() => label("fg-guest-line"), (l) => l.startsWith("1 world "), 60000) === "1 world from before you signed in is on this device.", await rows());
    check(name("the others are in the list on this device"), /^Worlds · 1 \/ 5$/.test(await until(() => label("fg-count"))), await rows());
    await page.waitForTimeout(1500);
    await picture("brought-along");
    check(name("no page errors"), !errors.length, errors);
  }
  try {
    for (const [path, called] of [["/?recipe=/harbor.json", "Harbor"], ["/?recipe=/island.json", "Island"]]) {
      await go(path);
      await until(() => label("fg-as"));
      await run("fg-as", called);
      check(name("the guest keeps " + called), (await until(() => label("fg-save"), (l) => l === "Save locally · " + called)) === "Save locally · " + called, await rows());
    }
    for (let i = 3; many && i <= 20; i++) {
      await run("fg-as", "World " + i);
      await until(() => label("fg-save"), (l) => l === "Save locally · World " + i);
    }
    const guests = await root();
    await worlds();
    await until(() => label("fg-tile-1"));
    await picture("as-a-guest");

    // BitLogin says that they have signed in. The page stays open.
    kept.out = false;
    await page.frames().find((x) => x.url().startsWith("https://bitlogin.network/")).evaluate(async (o) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...await window.reviewSigner({ t: "state" }) }, o), origin);
    const line = await until(() => label("fg-guest-line"));
    check(name("My Worlds tells of them"), line === (many ? 20 : 2) + " worlds from before you signed in are on this device.", await rows());
    if (!line) return;
    if (many) return void await twenty();
    check(name("the open world is still theirs, by its name"), await label("fg-save") === "Save to account · Island", await rows());
    await page.waitForTimeout(2500);
    check(name("nothing went up by itself"), kept.db.size === 0, kept.db.size);
    await picture("told");
    // Once for each account, the Forge says what BitBrowser is. My Worlds has to be there again afterwards.
    if (await welcomed()) {
      await page.waitForTimeout(600);
      check(name("My Worlds is there again after the welcome"), await seen("fg-guest-look"));
      await picture("after-the-welcome");
    }

    await press("fg-guest-look");
    check(name("they are shown"), (await until(() => label("fg-before-1"))).startsWith("Harbor ·") && (await label("fg-before-0")).startsWith("Island ·"), await rows());
    await page.waitForTimeout(2500);
    await picture("shown");
    await press("fg-before-1");
    check(name("one is left out"), await until(() => label("fg-before-1"), (l) => l === "Harbor · left out") === "Harbor · left out" && await label("fg-bring-yes") === "Save 1 world to your account", await rows());
    await picture("one-left-out");
    if (!xr) {
      check(name("only the one left out can be deleted"), await label("fg-bring-drop") === "Delete Harbor from this device…", await rows());
      await press("fg-bring-drop");
      check(name("the question names it"), (await until(() => label("fg-bring-ask"))).startsWith("Delete Harbor from this device?") && await label("fg-keep-it") === "Keep it", await rows());
      await picture("asked");
      await press("fg-keep-it");
    }
    await press("fg-bring-yes");
    check(name("the other is in the account"), await until(inAccount, (n) => n === 1, 30000) === 1, inAccount());
    check(name("the one left out is still told of"), await until(() => label("fg-guest-line"), Boolean, 20000) === "1 world from before you signed in is on this device.", await rows());
    check(name("the world stayed on screen"), await root() === guests);
    await page.waitForTimeout(1500);
    await picture("brought-along");
    await press("fg-guest-later");
    check(name("not now makes it a quiet row"), await until(() => label("fg-earlier")) === "From before you signed in · 1 world" && !await label("fg-guest-line"), await rows());

    // Signed out again, the guest's own are all there.
    kept.out = true;
    await go("/");
    await until(() => label("fg-tile-1"));
    const all = [await label("fg-tile-0"), await label("fg-tile-1")].map((l) => l.split(" ·")[0]);
    check(name("signed out, both are there as before"), all.join() === "Island,Harbor", await rows());
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("got to the end"), false, String(e.message ?? e).slice(0, 600));
    await picture("stopped");
  } finally {
    await ctx.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const mode of modes) await visit(mode, browser);
} finally {
  await browser.close();
}
console.log(bad ? bad + " FAILED" : "all passed");
process.exit(bad ? 1 : 0);
