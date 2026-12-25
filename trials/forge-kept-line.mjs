// The line beside a world's name: whether it is kept, and where. A guest, signed in and not saved, saved, drawn on since, and
// not kept, each on a desk, a phone and the wrist; the guest's sentence once by itself; two fingers on a phone. No account and
// no outside network. After building Forge: node --import tsx trials/forge-kept-line.mjs [desk] [phone] [headset] [--second] [--shared] [--before] [--vulkan]     (SHOTS=<folder>)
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

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("-")), devices = asked.length ? asked : ["desk", "phone", "headset"];
setTimeout(() => { console.error("forge-kept-line: over 9 minutes"); process.exit(2); }, 540000).unref();
console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (!app.includes("fg-kept-more") || opened === app) { console.error("forge-kept-line: this build isn't made from this code"); process.exit(2); }
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got).slice(0, 700)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 20000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };

const files = "https://files.example.org", blobs = new Map();
const serve = (ctx) => ctx.route("**/*", (route) => {
  const u = new URL(route.request().url());
  if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
  if (u.origin === files && blobs.has(u.pathname)) return fulfill(route, { contentType: "application/gzip", headers: { "Access-Control-Allow-Origin": origin }, body: blobs.get(u.pathname) });
  if (u.origin !== origin) return route.abort();
  const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
  if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
  return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened : readFileSync(file) });
});
const light = (page, n) => page.evaluate((n) => { const f = window.__forge.theForge(), s = f.blockout.state; return f.change({ ...s, lights: [...s.lights, { x: n * 2000, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] }); }, n);
const arrive = async (page) => { await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); };

async function visit(device, account, browser) {
  const xr = device === "headset", phone = device === "phone", name = (words) => device + (account ? ", signed in: " : ", a guest: ") + words, errors = [];
  kept.db.clear();
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  // A device without any room left, from the moment __full is set: the small store throws, the large one calls the whole change off.
  await ctx.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (window.__full) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); };
    for (const key of ["put", "add"]) { const own = IDBObjectStore.prototype[key]; IDBObjectStore.prototype[key] = function (...a) { const req = own.apply(this, a); if (window.__full) this.transaction.abort(); return req; }; }
  });
  await serve(ctx);
  if (account) await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const said = () => ev(() => window.__forge.theForge().keeping.said());
  const dock = page.getByLabel("Forge workspace"), bar = dock.locator("button.kept"), card = dock.locator("section.said");
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "forge").items.filter((i) => i.id.startsWith("fg-kept") && !is(i.hidden)).map((i) => [i.id, String(is(i.label))]); });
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
      await shows("the first device, drawn on since, sees it", "Changed here and on another device", 30000);
      if (!(await card.isVisible())) await bar.click();
      check(name("and has both ways"), (await card.innerText()).includes("Both stay, whichever you choose.") && (await card.getByRole("button").allInnerTexts()).join() === "Open the one from your account,Keep this as a world of its own", await card.innerText());
      await picture("8-newer");
      await card.getByRole("button", { name: "Keep this as a world of its own" }).click();
      const got = await until(said, (s) => / copy$/.test(s?.name ?? "") && s.line === "In your account", 40000);
      check(name("this one is a world of its own, with every stroke"), / copy$/.test(got?.name ?? "") && got.line === "In your account" && (await lights()) === had, [got, had, await lights()]);
      await page.waitForTimeout(600); await picture("9-own");
    } finally { await ctx2.close(); }
  };
  try {
    await arrive(page);
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
    if (account) await until(() => ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return /account revisions/.test(String(typeof s.note === "function" ? s.note() : s.note)); }));
    if (xr) {
      await ev(() => window.__xr.position.set(0, 1.6, 0)); await ev(() => window.__nswpTest.controls.run("vr"));
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1500);
      await ev(() => { window.__nswpTest.console.setOpen(true); window.__nswpTest.controls.signal("show:forge"); });
    }
    check(name("nothing built: a new world, and no state"), JSON.stringify([(await said())?.name, (await said())?.line]) === '["New world",""]', await said());
    if (!account) await picture("0-nothing-built");
    if (device === "desk" && !account) {
      await dock.getByRole("button", { name: "Room", exact: true }).click(); await page.waitForTimeout(250);
      await page.mouse.move(560, 380); await page.mouse.down(); await page.mouse.move(660, 460, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
    } else await build(1);
    if (!account) {
      const got = await shows("built: only here", "Only in this browser");
      check(name("named by its day"), /day (morning|afternoon|evening|night)$/.test(got?.name ?? ""), got);
      const all = "This browser may forget it. Make this your account to keep it.";
      if (xr) check(name("the whole sentence and its button stand on the wrist"), JSON.stringify((await rows()).slice(1)) === JSON.stringify([["fg-kept-more", all], ["fg-kept-sign-in", "Make this your account"]]), await rows());
      else {
        check(name("the sentence comes by itself at the first pause"), await until(() => card.isVisible(), Boolean, 9000) && (await card.innerText()).includes(all), await said());
        await picture("1-guest");
        const map = phone ? [195, 700] : [700, 700]; await (phone ? page.touchscreen.tap(...map) : page.mouse.click(...map));
        check(name("and goes at a press elsewhere"), await until(async () => !(await card.isVisible())));
        await page.waitForTimeout(4500); check(name("and doesn't come again"), !(await card.isVisible()));
        await (phone ? bar.tap() : bar.click()); check(name("a press on the name shows it"), await until(() => card.isVisible()));
        await page.keyboard.press("Escape");
      }
      if (xr) { await picture("1-guest"); check(name("said once in the room too"), await until(() => ev(() => { try { return Object.entries(localStorage).some(([k, v]) => k === "forge:told-here" && v === "1"); } catch { return false; } }), Boolean, 9000)); }
      if (phone) {
        check(name("the hint says what fingers do"), (await dock.locator("output").innerText()).includes("Drag to move, pinch to zoom, twist to turn"));
        const cdp = await ctx.newCDPSession(page), at = () => ev(() => { const g = window.__forge.theForge().group; return [g.rotation.y, g.scale.x, g.position.x]; }), touch = (type, a, r) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [0, Math.PI].map((o, id) => ({ id, x: 195 + r * Math.cos(a + o), y: 560 + r * Math.sin(a + o) })) });
        const was = await at(); await touch("touchStart", 0, 60); for (let i = 1; i <= 8; i++) { await touch("touchMove", i * 0.08, 60); await page.waitForTimeout(30); } await touch("touchEnd"); const now = await at();
        check(name("two fingers turn the map"), Math.abs(now[0] - was[0]) > 0.2, [was, now]);
        await touch("touchStart", 0, 40); for (let i = 1; i <= 8; i++) { await touch("touchMove", 0, 40 + i * 6); await page.waitForTimeout(30); } await touch("touchEnd");
        check(name("and zoom it"), (await at())[1] > now[1] * 1.2, [now, await at()]);
      }
    } else {
      await shows("built: not in the account yet", "Only in this browser so far");
      if (!xr) { await (phone ? bar.tap() : bar.click()); await until(() => card.isVisible()); }
      await picture("2-not-saved");
      if (xr) await ev(() => window.__nswpTest.controls.run("fg-kept-save")); else { const b = card.getByRole("button", { name: "Save to account" }); await (phone ? b.tap() : b.click()); }
      await shows("one press later it is in the account", "In your account", 40000);
      if (!xr) { await (phone ? bar.tap() : bar.click()); check(name("and since when"), await until(() => card.isVisible()) && /^Saved at .+ Your other devices can open it\.$/.test((await card.innerText()).trim()), await card.innerText()); }
      await picture("3-saved");
      if (!xr) await page.keyboard.press("Escape");
      await build(2);
      await shows("drawn on since", /^In your account as of .+, the rest in this browser$/);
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
      await shows("and kept again with the next change", /^In your account as of /);
      if (device === "desk") await another();
    }
    if (!xr) {
      const seen = await ev(() => { const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, root = document.querySelector('[aria-label="Forge workspace"]').shadowRoot; return [box(root.querySelector(".kept")), innerWidth, ...["Undo", "Raise"].map((t) => box(root.querySelector('[data-tool="' + t + '"]')))]; });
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
      await ev(() => { window.__nswpTest.console.setOpen(true); window.__nswpTest.controls.signal("show:forge"); });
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
    await opens("changed on both sides, it says so", "4,Harbor,Changed here and on another device");
    if (!xr && !(await both.isVisible())) await (phone ? bar.tap() : bar.click());
    check(name("with both ways"), JSON.stringify((await ev(() => window.__forge.theForge().keeping.said())).presses) === '["open-account","keep-own"]' && (xr || (await until(() => both.innerText(), (t) => t?.includes("Both stay")) ?? "").includes("Both stay, whichever you choose.")));
    await picture("6-changed-on-both", both);
    // Never saved, and the page opens again.
    await come();
    await expects("what was never saved is offered under its world's name", /^Go on with Harbor\|.*Start new$/);
    await picture("7-unsaved-again");
    await press(/^Go on with/, "fg-continue");
    await opens("and it is still Harbor, changed on both sides", "4,Harbor,Changed here and on another device");
    await ev(() => window.__forge.theForge().keeping.press("keep-own"));
    check(name("kept as a world of its own beside it"), await until(() => ev(() => { const s = window.__forge.theForge().keeping.said(); return s?.name === "Harbor copy" && s.line === "In your account"; }), Boolean, 40000), await ev(() => window.__forge.theForge().keeping.said()));
    // The list itself comes late.
    kept.late = undefined;
    await theirs(5, 5, "Orchard");
    kept.late = () => 4000;
    await come();
    await expects("the account is slow: this device's own stands there", /^Go on with Harbor copy\|Start new$/, 3500);
    // Not only written somewhere: it can be read on the screen, and is looked at while it stands there.
    const words = "Orchard is newer, from another device. It's first in My Worlds.";
    if (!xr) {
      check(name("the later one is said on the screen"), await until(() => inSight(page, words), Boolean, 15000), await ev(() => window.__told.slice(-6)));
      if (shots) await page.screenshot({ path: join(shots, "second-" + device + "-4-too-late.png") });
    }
    const late = (await until(told, (t) => t.some((s) => s.trim() === words), 30000)).filter((s) => s.includes(words));
    check(name("told once, and moves nothing"), late.filter((s) => s.trim() === words).length === 1, late);
    await expects("the same offer still stands", /^Go on with Harbor copy\|Start new$/, 100);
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

/** Ada's large world, published, with its files. */
async function adasWorld(ada, at) {
  const edits = [17000, 141000, 276000, -140000, -274000].map((x, i) => ({ id: i + 1, op: "add", radiusMm: 1200, pointsMm: [[x, 4000, 0], [x + 2000, 4000, 0]] })), recipe = checked({ ...newRecipe(573, 640), edits, terrain: { heightMm: 0 } });
  const doc = { recipe, info: { name: "Island", world: "5".repeat(24), root: await stateRoot(recipe), seed: recipe.seed, count: edits.length, parent: null, thumb: thumbnail([], recipe), date: at * 1000 } };
  const pins = (await prepareParts(doc, true)).map(({ body, ...p }) => { blobs.set("/" + p.hash, Buffer.from(body)); return { ...p, url: files + "/" + p.hash }; });
  for (const e of [finalizeEvent(prepareForWorld(await publicNote(doc, undefined, pins), origin, at), ada), finalizeEvent({ kind: 0, created_at: at, content: JSON.stringify({ name: "Ada" }), tags: [] }, ada)]) kept.db.set(e.id, e);
  return edits;
}

/** Ada's large world, opened in pieces: what somebody signed in builds there reaches their account with one press. */
async function shared(browser) {
  const name = (words) => "desk, in a shared world: " + words, errors = [], ada = crypto.getRandomValues(new Uint8Array(32)), at = Math.floor(Date.now() / 1000) - 5000;
  kept.db.clear();
  const edits = await adasWorld(ada, at);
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
    await until(worlds, (s) => /account revisions/.test(s?.note));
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
    await dock.locator('[data-tool="Raise"]').click();
    await page.mouse.move(640, 460); await page.mouse.down(); await page.mouse.move(700, 480, { steps: 8 }); await page.mouse.up();
    check(name("a stroke stands there"), await until(strokes, (n) => n > before) > before, before);
    const only = await until(said, (s) => s?.line === "Only in this browser so far");
    check(name("it says that it is only here so far"), only?.line === "Only in this browser so far", only);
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

/** Somebody built in Ada's world without an account. Whoever signs in there later sees whose it is, may look, put it back or take it over. */
async function before(device, browser) {
  const xr = device === "headset", phone = device === "phone", name = (words) => device + ", built before signing in: " + words, errors = [], ada = crypto.getRandomValues(new Uint8Array(32));
  kept.db.clear();
  const edits = await adasWorld(ada, Math.floor(Date.now() / 1000) - 5000);
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await serve(ctx); await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), dock = page.getByLabel("Forge workspace"), card = dock.locator("section.said"), bar = dock.locator("button.kept"), list = page.getByLabel("Forge worlds");
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const worlds = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v), s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return s && { note: String(is(s.note)), items: s.items.filter((i) => !is(i.hidden)).map((i) => ({ id: i.id, label: String(is(i.label)) })) }; });
  const press = async (id) => { await until(worlds, (s) => s?.items.some((i) => i.id === id)); await ev((id) => window.__nswpTest.controls.run(id), id); };
  const label = async (id, ms = 20000) => (await until(worlds, (s) => s?.items.some((i) => i.id === id), ms))?.items.find((i) => i.id === id)?.label;
  const said = () => ev(() => window.__forge.theForge().keeping.said()), overlay = () => ev(() => window.__forge.theForge().stream?.overlay.length ?? -1);
  /** Every stroke kept in a shared world, by whose place it stands in. */
  const stands = () => ev(() => { const all = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), m = /^forge:(user:)?.*regions:.*:last$/.exec(k); if (m) all[m[1] ? "own" : "guest"] = JSON.parse(localStorage.getItem(k)).length; } return all; });
  const come = async () => {
    await arrive(page);
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
  };
  const enter = async () => {
    if (!xr) return;
    await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1200);
  };
  const show = async (section) => { if (xr) await ev((s) => { window.__nswpTest.console.setOpen(true); window.__nswpTest.controls.signal("show:" + s); }, section); else if (section === "my-worlds") await ev(() => window.__forge.theForge().openWorlds()); };
  const picture = async (of) => {
    if (!shots) return;
    await page.waitForTimeout(800);
    const path = join(shots, "before-" + device + "-" + of + ".png");
    if (!xr) return void await page.screenshot({ path });
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
  };
  /** One more stroke, by the same road a hand takes. */
  const draw = async (x) => {
    await until(() => ev(() => window.__forge.theForge().ready));
    return ev(async (x) => {
      const f = window.__forge.theForge(), V = f.group.position.constructor, had = f.strokes;
      f.setMode("add");
      if (!f.begin(new V(x, 0, 0), "mouse")) return "refused";
      f.extend(new V(x + 2, 0, 0)); await f.end();
      for (let i = 0; i < 100 && f.strokes === had; i++) await new Promise((r) => setTimeout(r, 100));
      return f.strokes - had;
    }, x);
  };
  const looked = async (words, presses) => {
    const s = await until(said, (s) => s?.line === "Built in this browser before you signed in", 40000);
    check(name(words), s?.line === "Built in this browser before you signed in" && s.name === "Island" && s.presses.join() === presses, s);
    if (xr) return show("forge");
    if (!(await card.isVisible())) await (phone ? bar.tap() : bar.click());
    check(name(words + ": it stands on the screen"), await until(() => card.isVisible()), await bar.innerText());
  };
  try {
    kept.out = true;
    await come();
    await press("fg-browse-community");
    const found = await until(worlds, (s) => s?.items.some((i) => i.id.startsWith("fg-result-") && i.label.includes("Island")), 30000);
    await press(found.items.find((i) => i.id.startsWith("fg-result-") && i.label.includes("Island"))?.id);
    await press("fg-travel");
    await page.waitForFunction(() => window.__nswpTest.state.forge.exploring, null, { timeout: 30000 });
    await press("fg-explore");
    await page.waitForFunction(() => window.__nswpTest.state.forge.ready && !window.__nswpTest.state.forge.exploring, null, { timeout: 30000 });
    const first = await draw(4);
    check(name("a guest builds there"), first === 1 && (await until(stands, (s) => s.guest === 1)).guest === 1, [first, await stands()]);
    kept.out = false;
    await come(); await enter(); await show("my-worlds");
    const row = await label("fg-old-0", 40000);
    check(name("signed in, its row says what it is and from when"), /^Built in Island before you signed in · .+ today$/.test(row ?? ""), [row, await worlds()]);
    if (!xr) check(name("the row is in sight, with its picture"), await until(() => list.locator("[data-id=fg-old-0] canvas").isVisible()), await list.innerText().catch(String));
    await picture("1-row");
    await press("fg-old-0");
    await looked("a press opens it, and beside the name stands whose it is", "put-back");
    check(name("with the stroke, and nothing is copied"), await overlay() === 1 && !("own" in await stands()), [await overlay(), await stands()]);
    const bright = (words) => card.getByRole("button", { name: words }).evaluate((b) => getComputedStyle(b).backgroundColor === "rgb(238, 238, 238)");
    if (!xr) check(name("putting it back is not the bright button"), !(await bright("Put it back")));
    await picture("2-looked-at");
    if (xr) await ev(() => window.__nswpTest.controls.run("fg-kept-put-back")); else { const b = card.getByRole("button", { name: "Put it back" }); await (phone ? b.tap() : b.click()); }
    const back = await label("fg-older-0", 40000);
    check(name("put back it is a quiet row, and the stroke stays"), back === "From before you signed in · built in Island" && !(await worlds()).items.some((i) => i.id === "fg-old-0") && (await stands()).guest === 1 && !(await stands()).own && await overlay() === 0, [back, await stands(), await overlay()]);
    await show("my-worlds"); if (!xr) await list.locator("[data-id=fg-older-0]").scrollIntoViewIfNeeded().catch(() => {});
    await picture("3-put-back");
    await press("fg-older-0");
    await looked("it opens again from there", "put-back");
    const next = await draw(8);
    check(name("the first stroke makes it theirs"), next === 1 && (await until(stands, (s) => s.own === 2)).own === 2 && (await stands()).guest === 1 && (await said()).line === "Only in this browser so far", [next, await stands(), await said()]);
    check(name("and both rows are gone while it is on screen"), !(await worlds()).items.some((i) => /^fg-old(er)?-/.test(i.id)), (await worlds()).items);
    // The guest comes back and builds on: now both have something there.
    await ev(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^forge:regions:.*:last$/.test(k)) { const [s] = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify([s, { ...s, id: s.id + 1, pointsMm: s.pointsMm.map(([x, y, z]) => [x, y, z + 6000]) }])); } } });
    await come(); await enter(); await show("my-worlds");
    check(name("built on by a guest since, both rows stand there"), !!await label("fg-old-0", 40000) && await label("fg-built-0") === "What you built in Island", (await worlds()).items);
    await picture("4-both-rows");
    await press("fg-old-0");
    await looked("where both built, it says so", "full-copy,put-back");
    if (!xr) check(name("saving a copy is"), await bright("Save a full copy") && !(await bright("Put it back")));
    await picture("5-both");
    check(name("nothing can be drawn on it"), await draw(12) === "refused" && JSON.stringify(await stands()) === '{"guest":2,"own":2}' || Object.values(await stands()).join() === "2,2", await stands());
    if (xr) await ev(() => window.__nswpTest.controls.run("fg-kept-full-copy")); else { if (!(await card.isVisible())) await (phone ? bar.tap() : bar.click()); const b = card.getByRole("button", { name: "Save a full copy" }); await (phone ? b.tap() : b.click()); }
    const own = await until(said, (s) => s?.name === "Island copy", 40000);
    check(name("a full copy is a world of its own, on this device"), own?.name === "Island copy" && own.line === "Only in this browser so far" && await ev(() => window.__nswpTest.state.forge.strokes) === edits.length + 2, [own, await ev(() => window.__nswpTest.state.forge.strokes)]);
    check(name("and both still have what they had"), Object.values(await stands()).join() === "2,2", await stands());
    check(name("the guest's row is gone"), await until(async () => !(await worlds()).items.some((i) => i.id === "fg-old-0")), (await worlds()).items);
    check(name("no page errors"), !errors.length, errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); await picture("stopped").catch(() => {}); }
  kept.out = undefined;
  await ctx.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const some = ["--second", "--shared", "--before"].some((f) => process.argv.includes(f)), part = (name) => !some || process.argv.includes("--" + name);
for (const d of devices) {
  if (!some) for (const account of [false, true]) await visit(d, account, browser);
  if (d === "desk" && part("shared")) await shared(browser);
  if (part("second")) await second(d, browser);
  if (part("before")) await before(d, browser);
}
await browser.close();
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
