// The line beside a world's name: whether it is kept, and where. A guest, signed in and not saved, saved, drawn on since, and
// not kept, each on a desk, a phone and the wrist; the guest's sentence once by itself; two fingers on a phone. No account and
// no outside network. After building Forge: node --import tsx trials/forge-kept-line.mjs [desk] [phone] [headset] [--second] [--shared] [--doubt] [--times [--silent]] [--vulkan]     (SHOTS=<folder>, DIST=<another build>)
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { finalizeEvent, getPublicKey, prepareForWorld } from "@nswp/core";
import { simulateAccount, kept } from "./forge-private.mjs";
import { publicNote } from "../sites/forge/src/cloud.ts";
import { checked, thumbnail } from "../sites/forge/src/library.ts";
import { stateRoot, newRecipe } from "../sites/forge/src/voxel/recipe.ts";
import { prepareParts } from "../sites/forge/src/release.ts";
import { pressTool } from "./forge-tools.mjs";

const dist = process.env.DIST ?? join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("-")), devices = asked.length ? asked : ["desk", "phone", "headset"];
setTimeout(() => { console.error("forge-kept-line: over 20 minutes"); process.exit(2); }, 1200000).unref();
console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (!app.includes("fg-kept-more") || opened === app) { console.error("forge-kept-line: this build isn't made from this code"); process.exit(2); }
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got).slice(0, 700)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 20000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };

const files = "https://files.example.org", blobs = new Map();
let made = "";
const serve = (ctx) => ctx.route("**/*", (route) => {
  const u = new URL(route.request().url());
  if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
  if (u.origin === files && blobs.has(u.pathname)) return fulfill(route, { contentType: "application/gzip", headers: { "Access-Control-Allow-Origin": origin }, body: blobs.get(u.pathname) });
  if (u.origin !== origin) return route.abort();
  if (made && u.pathname === "/made.json") return fulfill(route, { status: 200, contentType: types[".json"], body: made });
  const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
  if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
  return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened : readFileSync(file) });
});
// A device without any room left, from the moment __full is set: the small store throws, the tab's too, the large one calls the whole change off,
// as a browser does it: never in the middle of the code that writes, but right after it.
const fills = (ctx) => ctx.addInitScript(() => {
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (window.__full) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); };
  for (const key of ["put", "add"]) { const own = IDBObjectStore.prototype[key]; IDBObjectStore.prototype[key] = function (...a) { const req = own.apply(this, a); if (window.__full) queueMicrotask(() => { try { this.transaction.abort(); } catch { /* Called off already, or done. */ } }); return req; }; }
});
const light = (page, n) => page.evaluate((n) => { const f = window.__forge.theForge(), s = f.blockout.state; return f.change({ ...s, lights: [...s.lights, { x: n * 2000, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] }); }, n);
const arrive = async (page) => { await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); };

async function visit(device, account, browser) {
  const xr = device === "headset", phone = device === "phone", name = (words) => device + (account ? ", signed in: " : ", a guest: ") + words, errors = [];
  kept.db.clear();
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await fills(ctx);
  await serve(ctx);
  if (account) await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const said = () => ev(() => window.__forge.theForge().keeping.said());
  const dock = page.getByLabel("Forge workspace"), bar = dock.locator("button.kept"), card = dock.locator("section.said");
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "forge").items.filter((i) => i.id.startsWith("fg-kept") && !is(i.hidden)).map((i) => [i.id, String(is(i.label))]); });
  const lights = () => ev(() => window.__forge.theForge().blockout.state.lights.length);
  /** A row of My Worlds, by its words; nothing where it isn't shown. */
  const rowOf = (id) => ev((id) => { const is = (v) => (typeof v === "function" ? v() : v), i = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.items.find((i) => i.id === id); return i && !is(i.hidden) ? String(is(i.label)) : ""; }, id);
  const picture = async (of) => {
    if (!shots) return;
    await page.waitForTimeout(700);
    const path = join(shots, "kept-" + device + "-" + of + ".png");
    if (!xr) return void await page.screenshot({ path });
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
  };
  /** One more light: the same change on every device. */
  const build = async (n) => {
    await until(() => ev(() => window.__forge.theForge().ready));
    await light(page, n).catch((e) => check(name("a light can be placed"), false, String(e.message).slice(0, 300)));
  };
  /** What stands there now, and that it is really in sight. */
  const shows = async (words, line, ms) => {
    const got = await until(said, (s) => (line instanceof RegExp ? line.test(s?.line) : s?.line === line), ms);
    const text = xr ? (await rows())[0]?.[1] : await until(async () => (await bar.isVisible()) && (await bar.innerText()), (t) => t && t.replace(/\s+/g, " ").includes(got.line.slice(0, 20)), 4000);
    check(name(words), (line instanceof RegExp ? line.test(got?.line) : got?.line === line) && String(text).replace(/\s+/g, " ").includes(got.line), [got, text]);
    return got;
  };
  /** The same account on a second device saves this world, and this one has strokes on top that were never saved. */
  const another = async () => {
    const ctx2 = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
    await serve(ctx2); await simulateAccount(ctx2);
    const there = await ctx2.newPage(), run = (id) => there.evaluate((id) => window.__nswpTest.controls.run(id), id), its = () => there.evaluate(() => window.__forge.theForge().keeping.said());
    try {
      await arrive(there);
      await until(async () => { await run("fg-tile-0"); await there.waitForTimeout(500); await run("fg-open"); return (await until(its, (s) => s?.line === "In your account", 4000))?.line === "In your account"; });
      check(name("the other device opens this world from the account"), (await its())?.line === "In your account", await its());
      await light(there, 9); await there.evaluate(() => window.__forge.theForge().keeping.press("save"));
      check(name("and saves it with a change"), await until(async () => (await its())?.line === "In your account" && !(await there.evaluate(() => window.__forge.theForge().unfinished)), Boolean, 40000), await its());
      const lights = () => ev(() => window.__forge.theForge().blockout.state.lights.length), had = await lights();
      await page.waitForTimeout(500); await ev(() => window.__nswpTest.controls.run("fg-refresh"));
      await shows("the first device, drawn on since, sees it", "Changed on two devices", 30000);
      if (!(await card.isVisible())) await bar.click();
      check(name("and has both ways"), (await card.innerText()).includes("Harbor was changed on two devices. Both are kept.".replace("Harbor", (await said()).name)) && (await card.locator("div:not(.two) button").allInnerTexts()).join() === "See the other one,Go on with the one on screen,Keep both as two worlds", await card.innerText());
      await picture("8-newer");
      await card.getByRole("button", { name: "Keep both as two worlds" }).click();
      const got = await until(said, (s) => / from .+$/.test(s?.name ?? "") && s.line === "In your account", 40000);
      check(name("this one is a world of its own, with every stroke"), / from .+$/.test(got?.name ?? "") && got.line === "In your account" && (await lights()) === had, [got, had, await lights()]);
      await page.waitForTimeout(600); await picture("9-own");
    } finally { await ctx2.close(); }
  };
  try {
    await arrive(page);
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
    if (account) await until(() => ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return /(?:versions?|Nothing) in your account/.test(String(typeof s.note === "function" ? s.note() : s.note)); }));
    if (xr) {
      await ev(() => window.__xr.position.set(0, 1.6, 0)); await ev(() => window.__nswpTest.controls.run("vr"));
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1500);
      await ev(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:forge"); });
    }
    check(name("nothing built: a new world, and no state"), JSON.stringify([(await said())?.name, (await said())?.line]) === '["New world",""]', await said());
    if (!account) await picture("0-nothing-built");
    if (device === "desk" && !account) {
      await pressTool(dock, "Room"); await page.waitForTimeout(250);
      await page.mouse.move(560, 380); await page.mouse.down(); await page.mouse.move(660, 460, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
    } else await build(1);
    if (!account) {
      const got = await shows("built: only here", "Only on this device");
      check(name("named by its day"), /day (morning|afternoon|evening|night)$/.test(got?.name ?? ""), got);
      const all = "This browser may forget it. Make this your account to keep it.";
      if (xr) check(name("the whole sentence and its button stand on the wrist"), JSON.stringify((await rows()).slice(1)) === JSON.stringify([["fg-kept-more", all], ["fg-kept-sign-in", "Make this your account"]]), await rows());
      else {
        await page.waitForTimeout(9000); check(name("nothing opens by itself: the name says where it is, and has no button beside it"), !(await card.isVisible()) && !(await dock.locator(".where .now").isVisible()), await said());
        check(name("a line has said once that the browser may forget it"), (await dock.locator(".told").innerText()).includes(" is only in this browser, which may forget it."));
        await (phone ? bar.tap() : bar.click()); check(name("a press on the name shows the whole sentence"), await until(() => card.isVisible()) && (await card.innerText()).includes(all), await said());
        await picture("1-guest");
        const map = phone ? [195, 700] : [700, 700]; await (phone ? page.touchscreen.tap(...map) : page.mouse.click(...map));
        check(name("and goes at a press elsewhere"), await until(async () => !(await card.isVisible())));
        await (phone ? bar.tap() : bar.click()); check(name("and stands there again at the next press"), await until(() => card.isVisible()));
        await page.keyboard.press("Escape");
      }
      if (xr) { await picture("1-guest"); check(name("said once in the room too"), await until(() => ev(() => { try { return Object.entries(localStorage).some(([k, v]) => k === "forge:told-here" && /":1[,}]/.test(v)); } catch { return false; } }), Boolean, 9000)); }
      if (phone) {
        check(name("the hint says what fingers do"), (await dock.locator("output").innerText()).includes("Drag to move · Pinch to zoom · Twist to turn"));
        const cdp = await ctx.newCDPSession(page), at = () => ev(() => { const g = window.__forge.theForge().group; return [g.rotation.y, g.scale.x, g.position.x]; }), touch = (type, a, r) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [0, Math.PI].map((o, id) => ({ id, x: 195 + r * Math.cos(a + o), y: 560 + r * Math.sin(a + o) })) });
        const was = await at(); await touch("touchStart", 0, 60); for (let i = 1; i <= 8; i++) { await touch("touchMove", i * 0.08, 60); await page.waitForTimeout(30); } await touch("touchEnd"); const now = await at();
        check(name("two fingers turn the map"), Math.abs(now[0] - was[0]) > 0.2, [was, now]);
        await touch("touchStart", 0, 40); for (let i = 1; i <= 8; i++) { await touch("touchMove", 0, 40 + i * 6); await page.waitForTimeout(30); } await touch("touchEnd");
        check(name("and zoom it"), (await at())[1] > now[1] * 1.2, [now, await at()]);
      }
    } else {
      await shows("built: not in the account yet", "Only on this device");
      if (!xr) { await (phone ? bar.tap() : bar.click()); await until(() => card.isVisible()); }
      await picture("2-not-saved");
      if (xr) await ev(() => window.__nswpTest.controls.run("fg-kept-save")); else { const b = card.getByRole("button", { name: "Save to account" }); await (phone ? b.tap() : b.click()); }
      await shows("one press later it is in the account", "In your account", 40000);
      if (!xr) { await (phone ? bar.tap() : bar.click()); check(name("and since when"), await until(() => card.isVisible()) && /^Saved at .+ Your other devices can open it\.$/.test((await card.innerText()).trim()), await card.innerText()); }
      await picture("3-saved");
      if (!xr) await page.keyboard.press("Escape");
      await build(2);
      await shows("drawn on since", /^New changes only on this device$/);
      if (!xr) check(name("no button stands beside it while nothing is wrong"), !(await dock.locator(".where .now").isVisible()));
      // The save itself: by name, with a bar, and no numbers.
      kept.slow = 1500;
      if (xr) await ev(() => window.__forge.theForge().keeping.press("save")); else { await (phone ? bar.tap() : bar.click()); await until(() => card.isVisible()); const b = card.getByRole("button", { name: "Save to account" }); await (phone ? b.tap() : b.click()); }
      const goes = await until(said, (s) => s?.where === "going", 15000), fills = xr ? (await rows()).some(([id]) => id === "fg-kept-part") : await until(() => dock.locator(".where > .part").isVisible());
      check(name("while it is saved: the name, a bar, no count"), goes?.line === "Saving to your account" && goes.part > 0 && goes.part < 1 && fills, [goes, fills]);
      check(name("and the message has the world's name, and no count"), await until(() => ev(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").note; return /Saving .+ to your account/.test(n) && !/\d+ of \d+/.test(n); })));
      await picture("10-saving");
      if (!xr) {
        await ev(() => window.__forge.theForge().openWorlds()); await picture("11-my-worlds-saving");
        await until(said, (s) => s?.line.startsWith("In your account"), 60000); await picture("12-my-worlds-saved");
        await ev(() => window.__nswpTest.controls.run("fg-tile-0")); await picture("13-one-world");
        await ev(() => window.__nswpTest.controls.run("fg-delete")); await picture("14-delete");
        // Deleted, and taken back: what is on screen is that world again, and no second one.
        const was = await said(), had = await lights();
        await ev(() => window.__nswpTest.controls.run("fg-delete-yes"));
        await until(() => rowOf("fg-undelete")); await picture("15-deleted");
        // It stands whole in the panel's visible part, with nothing scrolled and nothing over it, and a finger or a mouse presses it.
        const undo = page.locator("[data-id=fg-undelete]"), seen = await undo.evaluate((b) => {
          const r = b.getBoundingClientRect(), m = b.closest("main"), p = m.getBoundingClientRect(), root = b.getRootNode();
          const over = [[.5, 0], [.5, 1], [0, .5], [1, .5], [.5, .5]].map(([u, v]) => [r.left + 3 + u * (r.width - 6), r.top + 3 + v * (r.height - 6)]).every(([x, y]) => { const at = root.elementFromPoint(x, y); return at === b || b.contains(at); });
          return { whole: r.height > 20 && r.top >= p.top && r.bottom <= Math.min(p.bottom, innerHeight) && r.left >= p.left && r.right <= Math.min(p.right, innerWidth), over, scrolled: m.scrollTop, at: [r.top, r.bottom, p.top, p.bottom].map(Math.round) };
        }).catch((e) => String(e.message).slice(0, 200));
        check(name("Undo stands whole in the panel, without scrolling"), seen.whole && seen.over && seen.scrolled === 0, seen);
        await (phone ? undo.tap({ timeout: 5000 }) : undo.click({ timeout: 5000 }));
        const back = await until(said, (s) => s?.name === was.name && s.line.startsWith("In your account"), 40000);
        check(name("Undo after deleting it: the same world on screen, with every stroke"), back?.name === was.name && back.line.startsWith("In your account") && (await lights()) === had && !(await rowOf("fg-tile-1")), [was, back, await rowOf("fg-tile-1")]);
        await picture("16-back"); await ev(() => window.__forge.theForge().closeWorlds());
      }
      kept.slow = 0;
      await shows("and there", /^In your account/, 60000);
      await build(7);
      await shows("drawn on once more", "New changes only on this device");
      await picture("4-drawn-on");
      await ev(() => { window.__full = true; }); await build(3);
      const got = await shows("not kept, and since when", /^Not kept since .+\. What you built before is safe\.$/);
      if (!xr) { await (phone ? bar.tap() : bar.click()); await until(() => card.isVisible()); check(name("what to do about it"), (await card.innerText()).includes("Leave this page open and save it to your account.") && (await card.getByRole("button").allInnerTexts()).join() === "Save to account,Download a copy", await card.innerText()); }
      else check(name("no download in a headset"), got.presses.join() === "save" && !/download/.test(got.more), got);
      await picture("5-not-kept");
      if (xr) { await ev(() => window.__nswpTest.controls.run("arm-raise")); check(name("with a tool in hand the warning stays in sight"), !!await until(async () => (await rows())[0]?.[1].includes("Not kept since")), await rows()); await picture("6-not-kept-tool"); await ev(() => window.__nswpTest.controls.run("arm-raise")); await ev(() => window.__nswpTest.controls.run("fg-wrist-back")); }
      // One press, and it is safe everywhere, though this device still takes nothing.
      if (xr) await ev(() => window.__nswpTest.controls.run("fg-kept-save")); else { if (!(await card.isVisible())) await (phone ? bar.tap() : bar.click()); const b = card.getByRole("button", { name: "Save to account" }); await (phone ? b.tap() : b.click()); }
      await shows("saved to the account while the device refuses to write", "In your account", 40000);
      await picture("7-saved-though-full");
      await ev(() => { window.__full = false; }); await build(4);
      await shows("and kept again with the next change", /^New changes only on this device$/);
      if (device === "desk") await another();
    }
    if (!xr) {
      const seen = await ev(() => { const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, root = document.querySelector('[aria-label="Forge workspace"]').shadowRoot; return [box(root.querySelector(".kept")), innerWidth, ...["Undo", "Select"].map((t) => box(root.querySelector('[data-tool="' + t + '"]')))]; });
      const [k, wide, ...others] = seen; check(name("the line stands whole on the screen, over no button"), k[0] >= 0 && k[2] <= wide && others.every((o) => o[2] <= k[0] || o[0] >= k[2] || o[3] <= k[1] || o[1] >= k[3]), seen);
    }
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); await picture("stopped").catch(() => {}); }
  await ctx.close();
}

/** Another device of the same account: it has nothing yet, then an older version, then a last world of its own that isn't the newest. */
/** Whether these words are in sight anywhere on the page, also in the menu and the messages. */
const inSight = (page, words) => page.evaluate((words) => {
  const look = (root) => [...root.querySelectorAll("*")].some((e) => (e.shadowRoot && look(e.shadowRoot)) || ([...e.childNodes].some((c) => c.nodeType === 3 && c.data.includes(words)) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 2));
  return look(document);
}, words);
async function second(device, browser) {
  const xr = device === "headset", phone = device === "phone", name = (words) => device + ", a second device: " + words, errors = [];
  kept.db.clear();
  const first = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await serve(first); await simulateAccount(first);
  const there = await first.newPage(), its = () => there.evaluate(() => window.__forge.theForge().keeping.said()?.line), saved = (l) => l === "In your account";
  await arrive(there);
  const theirs = async (from, to, as) => {
    for (let n = from; n <= to; n++) { await until(() => there.evaluate(() => window.__forge.theForge().ready)); await light(there, n); }
    await until(its, (l) => !saved(l));
    await there.evaluate((as) => as ? window.__nswpTest.controls.run("fg-as", as) : window.__forge.theForge().keeping.press("save"), as);
    check(name("the first one saves " + (as ?? "again")), saved(await until(its, saved, 40000)), await its());
  };
  await theirs(1, 3, "Harbor");
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await serve(ctx); await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), dock = page.getByLabel("Forge workspace"), card = dock.locator(".resume"), both = dock.locator("section.said"), bar = dock.locator("button.kept");
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const come = async () => {
    await arrive(page);
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
    if (xr) {
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1200);
      await ev(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:forge"); });
    }
  };
  /** What the offer says now, line by line, as somebody reads it there. */
  const reads = () => xr ? ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "forge").items.filter((i) => /^fg-(newer|continue.*|blank)$/.test(i.id) && !is(i.hidden)).map((i) => String(is(i.label))).join("|"); })
    : card.evaluate((c) => (c.hidden ? "" : [...c.querySelectorAll("p, button")].filter((e) => !e.hidden).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join("|")));
  const press = (words, row) => { const b = card.getByRole("button", { name: words }); return xr ? ev((row) => window.__nswpTest.controls.run(row), row) : phone ? b.tap() : b.click(); };
  const picture = async (of, what = card) => {
    if (!xr) { const b = await what.boundingBox(); check(name("whole on the screen, " + of), b && b.x >= 0 && b.x + b.width <= page.viewportSize().width, b); }
    if (!shots) return;
    await page.waitForTimeout(700);
    const path = join(shots, "second-" + device + "-" + of + ".png");
    if (!xr) return void await page.screenshot({ path });
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
  };
  const expects = async (words, ok, ms) => { const got = await until(reads, (r) => ok.test(r ?? ""), ms); check(name(words), ok.test(got ?? ""), got); };
  const open = () => ev(() => { const f = window.__forge.theForge(), s = f.keeping.said(); return [f.blockout.state.lights.length, s?.name, s?.line].join(); });
  const opens = async (words, want) => { const got = await until(open, (g) => g === want, 30000); check(name(words), got === want, got); };
  /** Every sentence that was told at the bottom, or in the room. */
  const told = () => ev(() => window.__told ?? []);
  // The notes stand in a shadow root, which nothing sees from the page itself.
  await ctx.addInitScript(() => {
    window.__told = [];
    const see = (root) => new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.textContent) window.__told.push(n.textContent); }).observe(root, { childList: true, subtree: true, characterData: true });
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (o) { const root = attach.call(this, o); see(root); return root; };
    see(document);
  });
  const asksOne = (filters) => filters.some((f) => f.ids);
  try {
    await come();
    await expects("the account's world is offered by name, and where it comes from", /^Go on with Harbor\|?.* today, on another device\|Start new$/);
    await picture("1-offered");
    await press(/^Go on with/, "fg-continue");
    await opens("one press, and it is all there", "3,Harbor,In your account");
    check(name("the offer is gone"), !await until(reads, (r) => !r, 3000), await reads());
    check(name("it says whose picture it is"), await until(told, (t) => t.some((s) => /Harbor as you left it on another device, today at /.test(s))), await told());
    await theirs(4, 4);
    // An older version here, and the account doesn't give the newer one.
    await come();
    await expects("a later version of the world it has is offered too", /^Go on with Harbor\|?.* today, on another device\|Start new$/);
    kept.late = (filters) => (asksOne(filters) ? Infinity : 0);
    await press(/^Go on with/, "fg-continue");
    await expects("on its way it says so, and Start new stays", /^Opening Harbor…\|Start new$/, 3000);
    await picture("2-opening");
    await expects("after ten seconds the one on this device is offered beside it", /^Opening Harbor…\|Open the one on this device\|Start new$/, 15000);
    await picture("2-opening-slow");
    await expects("not to be had: what this device has, and both ways", /^Couldn't get your latest Harbor\. This device has it as of .+ today\.\|Try again\|Open that one\|Start new$/, 40000);
    await picture("3-not-to-be-had");
    await press("Open that one", "fg-continue-here");
    await opens("the one on this device opens", "3,Harbor,Newer on another device");
    await light(page, 7);
    await opens("changed on both sides, it says so", "4,Harbor,Changed on two devices");
    if (!xr && !(await both.isVisible())) await (phone ? bar.tap() : bar.click());
    check(name("with both ways"), JSON.stringify((await ev(() => window.__forge.theForge().keeping.said())).presses) === '["see-other","go-on-this","keep-both"]' && (xr || (await until(() => both.innerText(), (t) => t?.includes("Both are kept.")) ?? "").includes("Both are kept.")));
    await picture("6-changed-on-both", both);
    // Never saved, and the page opens again.
    await come();
    await expects("what was never saved is offered under its world's name", /^Go on with Harbor[| ]Changed on two devices\|Start new$/);
    await picture("7-unsaved-again");
    await press(/^Go on with/, "fg-continue");
    await opens("and it is still Harbor, changed on both sides", "4,Harbor,Changed on two devices");
    await ev(() => window.__forge.theForge().keeping.press("keep-both"));
    // A save reads back what it sent before it says "In your account". So far no relay here shows a single record.
    check(name("kept beside it, and not called saved while nobody can read it"), await until(() => ev(() => { const s = window.__forge.theForge().keeping.said(); return /^Harbor from /.test(s?.name) && s.line === "Only on this device"; }), Boolean, 40000), await ev(() => window.__forge.theForge().keeping.said()));
    kept.late = undefined;
    check(name("kept as a world of its own beside it"), await until(() => ev(() => { const s = window.__forge.theForge().keeping.said(); return /^Harbor from /.test(s?.name) && s.line === "In your account"; }), Boolean, 70000), await ev(() => window.__forge.theForge().keeping.said()));
    // The list itself comes late.
    kept.late = undefined;
    await theirs(5, 5, "Orchard");
    kept.late = () => 4000;
    await come();
    await expects("the account is slow: this device's own stands there", /^Go on with Harbor from [^|]+\|Start new$/, 3500);
    // Not only written somewhere: it can be read on the screen, and is looked at while it stands there.
    const words = "Orchard is newer, from another device. It's first in My Worlds.";
    if (!xr) {
      check(name("the later one is said on the screen"), await until(() => inSight(page, words), Boolean, 15000), await ev(() => window.__told.slice(-6)));
      if (shots) await page.screenshot({ path: join(shots, "second-" + device + "-4-too-late.png") });
    }
    const late = (await until(told, (t) => t.some((s) => s.trim() === words), 30000)).filter((s) => s.includes(words));
    check(name("told once, and moves nothing"), late.filter((s) => s.trim() === words).length === 1, late);
    await expects("the same offer still stands", /^Go on with Harbor from [^|]+\|Start new$/, 100);
    const at = await ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"), is = (v) => (typeof v === "function" ? v() : v); return s.items.map((i) => String(is(i.label))).filter((l) => /Orchard|Harbor/.test(l)); });
    check(name("and it is first in My Worlds"), !!at[0]?.startsWith("Orchard"), at);
    kept.late = undefined;
    // Only the look: no newer Forge exists here to have made one.
    await ev((xr) => { const f = window.__forge.theForge(), now = f.startOffer.now(); f.startOffer.now = () => ({ ...now, said: "This page is still the older Forge. Try again in a few minutes. Harbor is safe in your account.", go: "Reload", named: false, small: "" }); window.__nswpTest.controls.add(); }, xr);
    await page.waitForTimeout(300); await picture("5-older-forge");
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); await picture("stopped").catch(() => {}); }
  kept.late = undefined;
  await first.close(); await ctx.close();
}

/** Ada's large world, opened in pieces: what somebody signed in builds there reaches their account with one press. */
async function shared(browser) {
  const name = (words) => "desk, in a shared world: " + words, errors = [], ada = crypto.getRandomValues(new Uint8Array(32)), at = Math.floor(Date.now() / 1000) - 5000;
  kept.db.clear();
  const edits = [17000, 141000, 276000, -140000, -274000].map((x, i) => ({ id: i + 1, op: "add", radiusMm: 1200, pointsMm: [[x, 4000, 0], [x + 2000, 4000, 0]] })), recipe = checked({ ...newRecipe(573, 640), edits, terrain: { heightMm: 0 } });
  const doc = { recipe, info: { name: "Island", world: "5".repeat(24), root: await stateRoot(recipe), seed: recipe.seed, count: edits.length, parent: null, thumb: thumbnail([], recipe), date: at * 1000 } };
  const pins = (await prepareParts(doc, true)).map(({ body, ...p }) => { blobs.set("/" + p.hash, Buffer.from(body)); return { ...p, url: files + "/" + p.hash }; });
  for (const e of [finalizeEvent(prepareForWorld(await publicNote(doc, undefined, pins), origin, at), ada), finalizeEvent({ kind: 0, created_at: at, content: JSON.stringify({ name: "Ada" }), tags: [] }, ada)]) kept.db.set(e.id, e);
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await serve(ctx); await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), dock = page.getByLabel("Forge workspace"), card = dock.locator("section.said");
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const worlds = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v), s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return s && { note: String(is(s.note)), items: s.items.map((i) => ({ id: i.id, label: String(is(i.label)) })) }; });
  const press = async (id) => { await until(worlds, (s) => s?.items.some((i) => i.id === id)); await ev((id) => window.__nswpTest.controls.run(id), id); };
  const said = () => ev(() => window.__forge.theForge().keeping.said()), strokes = () => ev(() => window.__nswpTest.state.forge.strokes);
  try {
    await arrive(page);
    const begin = page.getByRole("button", { name: "Start creating" });
    if (await begin.isVisible().catch(() => false)) await begin.click();
    await until(worlds, (s) => /(?:versions?|Nothing) in your account/.test(s?.note));
    await press("fg-browse-community");
    const list = await until(worlds, (s) => s?.items.some((i) => i.id.startsWith("fg-result-") && i.label.includes("Island")));
    await press(list.items.find((i) => i.id.startsWith("fg-result-") && i.label.includes("Island"))?.id);
    await press("fg-travel");
    await page.waitForFunction(() => window.__nswpTest.state.forge.exploring, null, { timeout: 30000 });
    await press("fg-explore");
    await page.waitForFunction(() => window.__nswpTest.state.forge.ready && !window.__nswpTest.state.forge.exploring, null, { timeout: 30000 });
    const before = await strokes(), tools = await until(said, (s) => s?.presses.join() === "full-copy");
    check(name("with the tools out it says what a copy is for"), tools?.more === "You're building on a shared world. Some tools need a copy of your own." && tools.line === "Made by Ada", tools);
    await dock.locator("button.kept").click(); await until(() => card.isVisible());
    if (shots) { await page.waitForTimeout(700); await page.screenshot({ path: join(shots, "kept-desk-shared-2-tools-out.png") }); }
    await page.keyboard.press("Escape");
    await pressTool(dock, "Raise");
    await page.mouse.move(640, 460); await page.mouse.down(); await page.mouse.move(700, 480, { steps: 8 }); await page.mouse.up();
    check(name("a stroke stands there"), await until(strokes, (n) => n > before) > before, before);
    const only = await until(said, (s) => s?.line === "Only on this device");
    check(name("it says that it is only here so far"), only?.line === "Only on this device", only);
    await dock.locator("button.kept").click(); await until(() => card.isVisible());
    if (shots) { await page.waitForTimeout(700); await page.screenshot({ path: join(shots, "kept-desk-shared-0.png") }); }
    await card.getByRole("button", { name: "Save to account" }).click();
    const got = await until(said, (s) => s?.line === "In your account", 40000);
    check(name("one press, and a copy of their own is in the account"), got?.line === "In your account" && got.name === "Island copy", [got, (await worlds())?.note]);
    check(name("and nobody is told to save what is being saved"), !(await page.getByText("Opened a copy").count()));
    check(name("and nothing speaks of the shared world any more"), !(await inSight(page, "shared world")) && !(await inSight(page, "Regional")));
    check(name("with everything in it"), await until(strokes, (n) => n > edits.length) > edits.length, await strokes());
    if (shots) { await page.waitForTimeout(700); await page.screenshot({ path: join(shots, "kept-desk-shared-1.png") }); }
    check(name("the account has it, sealed"), [...kept.db.values()].some((e) => e.pubkey !== getPublicKey(ada)), kept.db.size);
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); if (shots) await page.screenshot({ path: join(shots, "kept-desk-shared-stopped.png") }).catch(() => {}); }
  await ctx.close();
}

/**
 * How long an ordinary save takes until the line says "In your account", and what stands there meanwhile. A world of a few
 * records, and relays that each take a time of their own to say yes. With `later`, BitRelay asks for a sign-in instead.
 */
const YES_MS = { "relay.bitblocks.network": 120, "nos.lol": 250, "relay.primal.net": 400, "relay.snort.social": 700, "nostr.mom": 900 };
async function times(browser, later) {
  const name = (words) => "desk, a save" + (later ? " while BitRelay wants a sign-in" : "") + ": " + words, errors = [];
  kept.db.clear();
  // A made-up world, the same every time: strokes all over, none like the other.
  let seed = 7;
  const any = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const edits = Array.from({ length: 1500 }, (_, i) => { const x = any(58000) - 29000, z = any(58000) - 29000, y = any(2000); return { id: i + 1, op: any(3) ? "add" : "dig", radiusMm: 500 + any(700), pointsMm: Array.from({ length: 4 }, () => [x + any(3000), y + any(600), z + any(3000)]) }; });
  made = JSON.stringify(checked({ ...newRecipe(573), edits }));
  kept.late = () => 100;
  kept.relay = (url, t, e, _filters, send) => {
    const host = new URL(url).host;
    // `--silent`: BitRelay is reached, and never says a word.
    if (host === "relay.bitblocks.network" && process.argv.includes("--silent")) return true;
    if (t !== "EVENT" || e.kind !== 37304) return false;
    setTimeout(() => {
      if (later && host === "relay.bitblocks.network") return send("OK", e.id, false, "auth-required: sign in as the author to use your BitLogin allowance");
      kept.db.set(e.id, e);
      send("OK", e.id, true, "");
    }, YES_MS[host] ?? 300);
    return true;
  };
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await serve(ctx); await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  try {
    await page.goto(origin + "/?recipe=/made.json");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    const begin = page.getByRole("button", { name: "Start creating" });
    if (await begin.isVisible().catch(() => false)) await begin.click();
    const note = () => ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return String(typeof s.note === "function" ? s.note() : s.note); });
    await until(note, (s) => /(?:versions?|Nothing) in your account|account revisions/.test(s));
    await until(() => ev(() => window.__forge.theForge().ready));
    // The page itself writes down every change of what stands there.
    await ev(() => {
      const f = window.__forge.theForge(), from = performance.now(), seen = (window.__seen = []), parts = (window.__parts = []);
      window.__watch = setInterval(() => {
        const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"), now = [f.keeping.said().line, String(typeof s.note === "function" ? s.note() : s.note)], last = seen.at(-1);
        const part = f.keeping.said().part;
        if (part !== undefined) parts.push(part);
        if (!last || last[1] !== now[0] || last[2] !== now[1]) seen.push([Math.round(performance.now() - from), ...now]);
      }, 50);
      f.keeping.press("save");
    });
    await until(() => ev(() => window.__forge.theForge().keeping.said().line), (l) => l === "In your account", 90000);
    if (shots) await page.screenshot({ path: join(shots, "kept-desk-times-" + (later ? "2-sign-in" : "1-all") + ".png") });
    // What still changes after that, and whether it goes back.
    await page.waitForTimeout(6000);
    const parts = await ev(() => window.__parts), seen = await ev(() => (clearInterval(window.__watch), window.__seen)), saves = [...kept.db.values()].filter((e) => e.kind === 37304).length;
    console.log("TIMES " + (later ? "sign-in" : "all") + " records " + saves + " " + JSON.stringify(seen));
    const done = seen.findIndex((s) => s[1] === "In your account"), since = done < 0 ? null : seen[done][0] - (seen.find((s) => s[1] === "Saving to your account")?.[0] ?? 0);
    console.log("TIMES " + (later ? "sign-in" : "all") + ' from "Saving to your account" to "In your account": ' + since + " ms");
    check(name("a world of several records"), saves >= 4, saves);
    check(name("it ends in the account, and stays there"), done >= 0 && seen.at(-1)[1] === "In your account", seen);
    if (!process.argv.includes("--silent")) check(name("nobody reads of copies that are still on their way"), !seen.some((s) => /More copies are on their way/.test(s[2])), seen);
    check(name("the bar only goes forward, and isn't full before it is in the account"), parts.length > 2 && parts.every((p, n) => p < 1 && (!n || p >= parts[n - 1])), parts);
    check(name("and nobody reads a count"), !seen.some((s) => /\d+ of \d+/.test(s[2])), seen);
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); if (shots) await page.screenshot({ path: join(shots, "kept-desk-times-stopped.png") }).catch(() => {}); }
  await ctx.close();
  kept.relay = kept.late = undefined;
  made = "";
}

/** A new visit, and the account no longer bears out what this device remembers: a piece is gone, the list is gone, or nobody answers. */
async function doubt(device, browser) {
  const xr = device === "headset", phone = device === "phone", name = (words) => device + ", what the account shows: " + words, errors = [], strokes = [1, 2, 3];
  kept.db.clear();
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await fills(ctx); await serve(ctx); await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), dock = page.getByLabel("Forge workspace"), bar = dock.locator("button.kept"), card = dock.locator("section.said");
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const said = () => ev(() => window.__forge.theForge().keeping.said()), lights = () => ev(() => window.__forge.theForge().blockout.state.lights.length);
  const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
  /** A visit of its own: nothing is remembered but what the device keeps. */
  const come = async () => {
    await arrive(page);
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
    if (!xr) return;
    await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1200);
    await ev(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:forge"); });
  };
  const again = async () => { await come(); await until(async () => { if ((await lights()) === strokes.length) return true; await ev(() => window.__nswpTest.controls.run("fg-continue")); await page.waitForTimeout(400); return false; }, Boolean, 30000); };
  const is = async (words, line, presses, ms = 40000) => { const got = await until(said, (s) => s?.line === line, ms); check(name(words), got?.line === line && got.presses.join() === presses && (await lights()) === strokes.length, [got, await lights()]); };
  const picture = async (of) => {
    if (!xr) {
      if (!(await card.isVisible())) await (phone ? bar.tap() : bar.click());
      await until(() => card.isVisible());
      const [b, c] = [await bar.boundingBox(), await card.boundingBox()], wide = page.viewportSize().width;
      check(name("whole on the screen, " + of), [b, c].every((r) => r && r.x >= 0 && r.x + r.width <= wide) && (await bar.evaluate((e) => [e, ...e.querySelectorAll("*")].every((x) => x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).display === "inline" || getComputedStyle(x).textOverflow === "ellipsis"))), [b, c]);
    }
    if (shots) {
      await page.waitForTimeout(700);
      const path = join(shots, "doubt-" + device + "-" + of + ".png");
      if (!xr) await page.screenshot({ path });
      else {
        const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
        if (url) writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
      }
    }
    if (!xr) await page.keyboard.press("Escape");
  };
  /** The line and its button, with nothing opened. */
  const beside = async (of) => { if (shots && !xr) { await page.waitForTimeout(700); await page.screenshot({ path: join(shots, "doubt-" + device + "-" + of + ".png") }); } };
  const records = (of) => [...kept.db.values()].filter((e) => e.kind === 37304 && of(kept.slotOf(e.id) ?? ""));
  try {
    await come();
    for (const n of strokes) { await until(() => ev(() => window.__forge.theForge().ready)); await light(page, n); }
    await until(said, (s) => s?.line === "Only on this device");
    await ev(() => window.__nswpTest.controls.run("fg-as", "Harbor"));
    await is("saved, and read back whole", "In your account", "");
    // One piece of it is gone from every relay.
    const piece = records((slot) => slot.startsWith("fg-v-"))[0]; check(name("the made-up relays have its pieces"), !!piece);
    if (piece) kept.db.delete(piece.id);
    await again();
    await is("a part is missing there, and it says so", "Not complete in your account", "save");
    await beside("1-torn-line"); await picture("1-torn");
    await ev(() => window.__forge.theForge().keeping.press("save"));
    await is("one press later it is whole again", "In your account", "");
    // Nothing of it is there any more, the list neither.
    kept.db.clear();
    await again();
    await is("the account doesn't show it, and it says so", "Not found in your account", "save");
    await picture("2-gone");
    await ev(() => window.__forge.theForge().keeping.press("save"));
    await is("one press later it is there", "In your account", "");
    // BitLogin gives no signature: the box says it, with a press beside it, and nothing else speaks up. After five signatures in a
    // minute the Forge takes a missing one for BitLogin's limit, rightly, and waits instead: that minute has to be over first.
    await page.waitForTimeout(62_000);
    kept.refuse = () => true;
    strokes.push(9); await light(page, 9);
    await until(said, (s) => s?.line === "New changes only on this device");
    await ev(() => window.__forge.theForge().keeping.press("save"));
    await is("a save that wasn't signed says so", "Couldn't save to your account", "save-again");
    // The bar is drawn a moment after the Forge knows it.
    if (!xr) { const b = dock.locator(".where .now"), reads = async () => (await b.isVisible()) && b.innerText(), got = await until(reads, (t) => t === "Try again", 2000); check(name("Try again stands beside it"), got === "Try again", got); }
    await beside("3-not-signed"); await picture("3-not-signed-open");
    kept.refuse = undefined;
    if (xr) await ev(() => window.__forge.theForge().keeping.press("save-again")); else { const b = dock.locator(".where .now"); await (phone ? b.tap() : b.click()); }
    await is("one press later it is there after all", "In your account", "");
    // No relay answers.
    kept.late = () => Infinity;
    await again();
    await is("nobody answers, and it says nothing against the save", "Your account can't be reached", "ask-again", 60000);
    await picture("3-silent");
    kept.late = undefined;
    await ev(() => window.__forge.theForge().keeping.press("ask-again"));
    await is("asked again, it is there", "In your account", "");
    // Neither this device nor the tab takes any more, and the account goes: the page is all there is of the last stroke.
    await ev(() => { window.__full = true; }); strokes.push(4); await until(() => ev(() => window.__forge.theForge().ready)); await light(page, 4);
    check(name("a full device doesn't keep the last change"), /^Not kept since/.test((await until(said, (s) => /^Not kept since/.test(s?.line)))?.line ?? ""), await said());
    check(name("and the tab takes nothing either"), await ev(() => { try { sessionStorage.setItem("forge:trial", "1"); return false; } catch { return true; } }));
    const told = () => page.frames().find((x) => x.url().startsWith("https://bitlogin.network/")).evaluate(async (o) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...await window.reviewSigner({ t: "state" }) }, o), origin);
    const alone = page.locator("#forge-alone"), stands = () => ev(() => { const f = window.__forge.theForge(); return [f.away, f.group.visible, f.ready, !!f.keeping.said()].join(); });
    const menu = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items.filter((i) => ["forge", "my-worlds", "world-settings", "game"].includes(s.id)).map((i) => String(is(i.label)))).join("|"); });
    const press = (id, words) => xr ? ev((id) => window.__nswpTest.controls.run(id), id) : phone ? alone.getByRole("button", { name: words }).tap() : alone.getByRole("button", { name: words }).click();
    const waits = "This drawing isn't saved anywhere yet. Sign in as you were and it's back.";
    const photo = async (of) => { if (!shots) return; await page.waitForTimeout(900); await page.screenshot({ path: join(shots, "alone-" + device + "-" + of + ".png") }); if (xr) await picture("alone-" + of); };
    let loads = 0; page.on("load", () => loads++);
    kept.out = true; await told();
    check(name("signed out, the world is hidden at once and nothing of the Forge answers"), (await until(stands, (s) => s === "true,false,false,false", 5000)) === "true,false,false,false", await stands());
    check(name("one card, and only that in the menu"), (await until(menu, (m) => m === waits + "|Sign in|Leave it", 5000)) === waits + "|Sign in|Leave it" && (xr || (await alone.innerText()).startsWith(waits)), await menu());
    await photo("1-waits");
    await press("fg-alone-leave", "Leave it");
    check(name("Leave it asks once more"), (await until(menu, (m) => !!m?.startsWith("It's gone"), 3000)) === "It's gone for good then.|Keep it|Leave it", await menu());
    await photo("2-sure");
    await press("fg-alone-keep", "Keep it"); await until(menu, (m) => !!m?.startsWith(waits), 3000);
    if (!xr) await page.keyboard.press("Control+z");
    kept.out = false; await told();
    check(name("the same account is back: the world, every stroke, and still not kept"), ((await until(stands, (s) => !!s?.startsWith("false,true,true"), 15000)) ?? "").startsWith("false,true,true") && (await lights()) === strokes.length && !!(await until(said, (s) => /^Not kept/.test(s?.line), 20000)) && !(await alone.count()) && !loads, [await stands(), await lights(), await said(), loads]);
    if (xr) check(name("its tile in My Worlds says it first"), await until(() => ev(() => { const l = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.find((i) => i.id === "fg-tile-0")?.label; return String(typeof l === "function" ? l() : l); }), (l) => / · Not kept$/.test(l), 5000));
    await photo("3-back");
    // Gone for good is a page that began anew, as anybody's.
    kept.out = true; await told(); await until(stands, (s) => !!s?.startsWith("true"), 5000);
    await press("fg-alone-leave", "Leave it"); await until(menu, (m) => !!m?.startsWith("It's gone"), 3000);
    await ev(() => { window.__full = false; }); await press("fg-alone-leave", "Leave it").catch(() => {});
    check(name("left for good, the page begins anew"), await until(() => loads, Boolean, 15000) && !!await until(() => ev(() => window.__nswpTest?.state["forge-ready"] && !window.__forge.theForge().away), Boolean, 60000));
    kept.out = false;
    // A drawing that had no room anywhere waits in this tab for its account. A guest reads only that.
    const other = await browser.newContext({ serviceWorkers: "block", viewport: page.viewportSize(), ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    await serve(other); await other.addInitScript(() => { if (window === top) sessionStorage.setItem("forge:no-room:forge:user:somebody:made-up", "made up"); });
    const guest = await other.newPage(), tab = "A drawing here isn't saved anywhere yet. Its account gets it back by signing in. Keep this tab open.";
    guest.on("pageerror", (e) => errors.push(e.message)); guest.on("dialog", (d) => void d.accept().catch(() => {}));
    if (!xr) {
      await arrive(guest);
      const start = guest.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      if (await start.isVisible().catch(() => false)) await (phone ? start.tap() : start.click());
      const worlds = guest.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).first(); await (phone ? worlds.tap() : worlds.click());
      check(name("My Worlds says that a drawing waits in this tab"), await until(() => inSight(guest, tab), Boolean, 15000));
      if (shots) { await guest.waitForTimeout(700); await guest.screenshot({ path: join(shots, "doubt-" + device + "-4-waits.png") }); }
    }
    await other.close();
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); await picture("stopped").catch(() => {}); }
  kept.late = undefined; kept.out = false;
  await ctx.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const some = process.argv.includes("--second") || process.argv.includes("--shared") || process.argv.includes("--times") || process.argv.includes("--doubt"), part = (name) => !some || process.argv.includes("--" + name);
for (const d of devices) {
  if (!some) for (const account of [false, true]) await visit(d, account, browser);
  if (d === "desk" && part("shared")) await shared(browser);
  if (part("second")) await second(d, browser);
  if (part("doubt")) await doubt(d, browser);
  if (d === "desk" && part("times")) for (const later of [false, true]) await times(browser, later);
}
await browser.close();
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
