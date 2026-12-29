// One world changed on two devices, on a desk, a phone and the wrist: both side by side, a look at the other one at the same
// spot, the choice, and where the other one stands afterwards. Then a save that waited while its world was deleted, a drawing
// that is there again after signing out and in, and a browser whose worlds lie in both of its stores.
// A made-up account, no outside network. After building Forge: node --import tsx trials/forge-two-versions.mjs [desk] [phone] [headset] [stores] [--vulkan]     (SHOTS=<folder>, OLD=<the build that writes the worlds of both stores>)
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("-")), devices = asked.length ? asked : ["desk", "phone", "headset"];
setTimeout(() => { console.error("forge-two-versions: over 12 minutes"); process.exit(2); }, 720000).unref();
console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
const app = readFileSync(join(dist, "app.js"), "utf8"), reach = (js) => js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&"), opened = reach(app);
if (!app.includes("fg-two-instead") || opened === app) { console.error("forge-two-versions: this build isn't made from this code"); process.exit(2); }
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
let bad = 0;
// Which build the site has at this moment. An earlier Forge can write first what this one opens.
let live = { dist, opened };
const older = process.env.OLD ? { dist: process.env.OLD, opened: reach(readFileSync(join(process.env.OLD, "app.js"), "utf8")) } : undefined;
if (older) console.log("the worlds of both stores are written by", readFileSync(join(older.dist, "nswp-build.json"), "utf8").slice(0, 120));
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)?.slice(0, 700)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 20000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 150)); } };
const serve = (ctx) => ctx.route("**/*", (route) => {
  const u = new URL(route.request().url());
  if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
  if (u.origin !== origin) return route.abort();
  const file = normalize(join(live.dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
  if (!file.startsWith(live.dist + "/") || !existsSync(file)) return route.abort();
  return fulfill(route, { status: 200, headers: siteRules(live.dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? live.opened : readFileSync(file) });
});
// The notes stand in a shadow root, which nothing sees from the page itself.
const hears = (ctx) => ctx.addInitScript(() => {
  window.__told = [];
  const see = (root) => new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.textContent) window.__told.push(n.textContent); }).observe(root, { childList: true, subtree: true, characterData: true });
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) { const root = attach.call(this, o); see(root); return root; };
  see(document);
});

/** One device of the account, and what a trial does with it. */
async function person(browser, device, account = true, more = () => {}) {
  const xr = device === "headset", phone = device === "phone", errors = [];
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await hears(ctx); await more(ctx); await serve(ctx);
  if (account) await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), dock = page.getByLabel("Forge workspace"), bar = dock.locator("button.kept"), card = dock.locator("section.said");
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const touch = (b) => (phone ? b.tap() : b.click()), run = (id, typed) => ev(([id, typed]) => window.__nswpTest.controls.run(id, typed), [id, typed]);
  const rows = (section = "my-worlds") => ev((section) => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === section).items.filter((i) => !is(i.hidden)).map((i) => [i.id, String(is(i.label))]); }, section);
  const me = {
    page, ctx, ev, errors, bar, card, touch, run, rows, xr, phone,
    said: () => ev(() => window.__forge.theForge().keeping.said()), lights: () => ev(() => window.__forge.theForge().blockout.state.lights.length),
    note: () => ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return String(typeof s.note === "function" ? s.note() : s.note); }),
    told: async (words, ms = 15000) => !!await until(() => ev((words) => window.__told.some((t) => t.includes(words)), words), Boolean, ms),
    async come() {
      await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
      const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      if (await begin.isVisible().catch(() => false)) await touch(begin);
      if (account) await until(me.note, (s) => /(?:versions?|Nothing) in your account/.test(s), 40000);
      if (!xr) return;
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await page.waitForTimeout(1200);
      await me.wrist();
    },
    wrist: (section = "forge") => ev((section) => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:" + section); }, section),
    async light(...all) {
      for (const n of all) {
        await until(() => ev(() => window.__forge.theForge().ready));
        await ev((n) => { const f = window.__forge.theForge(), s = f.blockout.state; return f.change({ ...s, lights: [...s.lights, { x: n * 2000, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] }); }, n);
      }
    },
    line: (line, ms = 40000) => until(me.said, (s) => (line instanceof RegExp ? line.test(s?.line) : s?.line === line), ms),
    /** Opens the world of this name from My Worlds. */
    async opens(name, n) {
      return until(async () => {
        if ((await me.lights()) === n && (await me.said())?.name === name) return true;
        const row = (await me.rows()).find(([id, label]) => id.startsWith("fg-tile-") && label.startsWith(name + " ·"));
        if (row) { await run(row[0]); await run("fg-open"); await page.waitForTimeout(1500); }
      }, Boolean, 40000);
    },
    async picture(of, flat = true) {
      if (!xr && flat) {
        if (!(await card.isVisible())) await touch(bar);
        await until(() => card.isVisible());
        const [b, c] = [await bar.boundingBox(), await card.boundingBox()], view = page.viewportSize();
        check(device + ": whole on the screen, " + of, [b, c].every((r) => r && r.x >= 0 && r.x + r.width <= view.width && r.y >= 0 && r.y + r.height <= view.height), [b, c]);
      }
      if (!shots) return;
      await page.waitForTimeout(1500);
      const path = join(shots, "two-" + device + "-" + of + ".png");
      if (!xr) return void await page.screenshot({ path });
      const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
      if (url) writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
    },
  };
  return me;
}

async function two(device, browser) {
  const name = (words) => device + ": " + words;
  kept.db.clear();
  const there = await person(browser, "desk"), here = await person(browser, device), { ev, xr, card, touch } = here;
  /** By a hand: a press right after the choices have changed doesn't count. */
  const press = async (words, row) => { await here.page.waitForTimeout(700); if (xr) return here.run(row); if (!(await card.isVisible())) await touch(here.bar); await touch(card.getByRole("button", { name: words })); };
  /** Where the map lies before them. */
  const spot = () => ev(() => { const g = window.__forge.theForge().group; return [...g.position.toArray(), ...g.quaternion.toArray(), g.scale.x].map((n) => Math.round(n * 1000) / 1000).join(); });
  try {
    await there.come(); await there.light(1, 2); await there.run("fg-as", "Harbor");
    check(name("the other device saves Harbor"), !!await there.line("In your account"), await there.said());
    await here.come();
    check(name("it opens here"), await here.opens("Harbor", 2), await here.said());
    await here.light(3);
    await there.light(5, 6); await there.ev(() => window.__forge.theForge().keeping.press("save"));
    check(name("and is saved there once more"), !!await until(there.said, (s) => s?.line === "In your account" && s.presses.length === 0) && await there.lights() === 4, await there.said());
    if (!xr) await ev(() => window.__forge.theForge().view.active || window.__forge.theForge().toggleView(true));
    if (xr) await here.wrist();
    await here.run("fg-refresh");
    const both = await here.line("Changed on two devices");
    check(name("changed on both, it says so"), both?.line === "Changed on two devices" && both.more === "Harbor was changed on two devices. Both are kept." && both.presses[0] === "see-other", both);
    check(name("and once as a message"), await here.told("Harbor was also changed on another device. Both are kept."), await ev(() => window.__told.slice(-5)));
    if (xr) check(name("both stand on the wrist"), JSON.stringify((await here.rows("forge")).filter(([id]) => /^fg-kept/.test(id)).map(([id]) => id)) === JSON.stringify(["fg-kept", "fg-kept-more", "fg-kept-side-0", "fg-kept-side-1", "fg-kept-see-other", "fg-kept-go-on-this", "fg-kept-keep-both"]), (await here.rows("forge")).filter(([id]) => /^fg-kept/.test(id)));
    await here.picture("1-both");
    const before = await spot();
    // The picture itself is the press.
    if (xr) await here.run("fg-kept-side-1"); else { if (!(await card.isVisible())) await touch(here.bar); await touch(card.locator(".two button").nth(1)); }
    check(name("a press on the picture shows the other one"), await until(here.lights, (n) => n === 4) === 4, await here.lights());
    await until(here.said, (s) => s?.presses[0] === "go-on-this");
    check(name("at the same spot"), await spot() === before, [before, await spot()]);
    if (!xr) check(name("the card stays there with both"), await card.isVisible() && (await card.locator("div:not(.two) button").first().innerText()) === "Go on with the one on screen", await card.innerText().catch(() => ""));
    if (xr) await here.wrist();
    await here.picture("2-looked");
    await press("See the other one", "fg-kept-see-other");
    check(name("and back, with every stroke"), await until(here.lights, (n) => n === 3) === 3, await here.lights());
    await until(here.said, (s) => /this device/.test(s?.two?.[0].small ?? ""));
    if (xr) await here.wrist();
    await press("Go on with the one on screen", "fg-kept-go-on-this");
    const going = "Going on with this one. The other is in My Worlds, Harbor, Earlier versions.";
    check(name("Go on with this one: it says where the other is"), await here.told(going) && (await here.said())?.presses.join() === "undo-choice", await here.said());
    if (xr) await here.wrist();
    await here.picture("3-chosen");
    await until(here.note, (s) => !/…|Checking/.test(s), 40000); await here.page.waitForTimeout(1500);
    await there.run("fg-refresh");
    check(name("for the other device it is only newer"), !!await there.line("Newer on another device"), await there.said());
    // Where the other one stands afterwards.
    if (!xr) await here.page.keyboard.press("Escape");
    await ev(() => window.__forge.theForge().openWorlds?.()); if (xr) await here.wrist("my-worlds");
    const first = await until(here.rows, (r) => r?.some(([id]) => id === "fg-tile-0"));
    await here.run(first.find(([id, label]) => id.startsWith("fg-tile-") && label.startsWith("Harbor ·"))?.[0] ?? "fg-tile-0"); await here.run("fg-history");
    const versions = await until(here.rows, (r) => r?.some(([, label]) => label.startsWith("The other one")));
    check(name("first among the versions"), /^The other one · another device, \d+ \w+, /.test(versions?.find(([id]) => id === "fg-tile-0")?.[1] ?? ""), versions);
    await here.picture("4-versions", false);
    await here.run("fg-tile-0");
    const has = (await here.rows()).map(([, label]) => label);
    check(name("with both ways, and kept until they let it go"), ["Go on with this one instead", "Make it a world of its own", "Don't keep it any longer"].every((w) => has.includes(w)), has);
    await here.picture("5-the-other", false);
    await here.run("fg-back"); await here.run("fg-back"); await ev(() => window.__forge.theForge().closeWorlds?.());

    // A save that waits, and its world is deleted on the other device meanwhile.
    kept.relay = (_url, t, e) => t === "EVENT" && e.kind === 37304 && !!kept.waits;
    kept.waits = true;
    await here.light(8); await ev(() => window.__forge.theForge().keeping.press("save"));
    await until(here.note, (s) => /goes on by itself|Kept on this device/.test(s), 30000); await here.page.waitForTimeout(20000);
    await ev(() => { window.__offline = true; }); await here.ctx.setOffline(true);
    kept.waits = false;
    await there.run("fg-refresh"); await there.page.waitForTimeout(1500);
    const tile = (await there.rows()).find(([id, label]) => id.startsWith("fg-tile-") && label.startsWith("Harbor ·"));
    await there.run(tile?.[0]); await there.run("fg-delete"); await there.run("fg-delete-yes");
    check(name("deleted on the other device"), !!await until(there.note, (s) => /^Harbor was deleted\./.test(s), 40000), await there.note());
    await here.ctx.setOffline(false); await ev(() => dispatchEvent(new Event("online")));
    const question = "Harbor was deleted on another device. Bring it back?";
    check(name("the save that waited asks first"), !!await until(here.rows, (r) => r?.some(([, label]) => label === question), 60000), [await here.note(), await here.rows()]);
    if (xr) await here.wrist("my-worlds"); else await ev(() => window.__forge.theForge().openWorlds?.());
    await here.picture("6-deleted-since", false);
    await there.run("fg-refresh"); await until(there.note, (s) => /(?:versions?|Nothing) in your account/.test(s));
    check(name("and nothing came back by itself"), !(await there.rows()).some(([id, label]) => id.startsWith("fg-tile-") && label.startsWith("Harbor ·")), await there.rows());
    await here.page.waitForTimeout(700);
    await here.run("fg-since-back");
    const back = await until(here.rows, (r) => r?.some(([, label]) => /This save brought it back/.test(label)), 60000);
    check(name("Bring it back does, and says what it did"), /^You deleted Harbor on another device\. This save brought it back, with \d+ earlier versions?\.$/.test(back?.find(([id]) => id === "fg-undone-line")?.[1] ?? "") && back.some(([, label]) => label === "Delete it again"), back);
    const rows = back?.map(([id]) => id) ?? [], line = rows.indexOf("fg-undone-line");
    check(name("Keep it stands where Bring it back was"), rows.slice(line, line + 3).join() === "fg-undone-line,fg-undone-keep,fg-undone-delete", rows);
    await here.picture("7-brought-back", false);
    check(name("no page errors"), !here.errors.length && !there.errors.length, [here.errors, there.errors]);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); await here.picture("stopped", false).catch(() => {}); }
  kept.relay = undefined; kept.waits = false;
  await there.ctx.close(); await here.ctx.close();
}

/** A drawing kept on the device, and its account goes and comes back. */
async function signedOut(device, browser) {
  const name = (words) => device + ", signed out and in again: " + words;
  kept.db.clear();
  const me = await person(browser, device), { page, ev } = me;
  let loads = 0; page.on("load", () => loads++);
  const told = () => page.frames().find((x) => x.url().startsWith("https://bitlogin.network/")).evaluate(async (o) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...await window.reviewSigner({ t: "state" }) }, o), origin);
  try {
    await me.come(); await me.light(1); await me.run("fg-as", "Harbor"); await me.line("In your account"); await me.light(2, 3);
    check(name("two strokes are only on this device"), /^New changes only on this device$/.test((await me.line(/^New changes only on this device$/))?.line ?? ""), await me.said());
    const was = loads; kept.out = true; await told();
    check(name("the page begins anew, and shows nothing of it"), !!await until(() => loads > was) && (await until(() => ev(() => window.__nswpTest?.state["forge-ready"] && !window.__forge.theForge().blockout.state.lights.length), Boolean, 60000)) === true && !(await page.locator("#forge-alone").count()));
    kept.out = false; await me.come();
    check(name("every stroke is there"), !!await until(async () => { if ((await me.lights()) === 3) return true; await me.run("fg-continue"); await page.waitForTimeout(500); }, Boolean, 40000) && (await me.said())?.name === "Harbor", [await me.lights(), await me.said()]);
    check(name("no page errors"), !me.errors.length, me.errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); }
  kept.out = false;
  await me.ctx.close();
}

/** Worlds of an earlier Forge in both stores of one browser: some visits had only one of them. */
async function stores(browser) {
  const name = (words) => "desk, worlds in both stores: " + words;
  const me = await person(browser, "desk", false, (ctx) => ctx.addInitScript(() => {
    const only = sessionStorageOf(), set = Storage.prototype.setItem, open = IDBFactory.prototype.open;
    function sessionStorageOf() { try { return sessionStorage.getItem("trial:only"); } catch { return null; } }
    Storage.prototype.setItem = function (k, v) { if (only === "large" && this === localStorage && k.startsWith("forge:")) throw new DOMException("full", "QuotaExceededError"); set.call(this, k, v); };
    IDBFactory.prototype.open = function (...a) { if (only === "small") throw new DOMException("closed", "InvalidStateError"); return open.apply(this, a); };
  })), { ev, page } = me;
  const only = (which) => ev((which) => which ? sessionStorage.setItem("trial:only", which) : sessionStorage.removeItem("trial:only"), which);
  const names = async () => (await me.rows()).filter(([id]) => id.startsWith("fg-tile-")).map(([, label]) => label.split(" · ")[0]).sort().join();
  try {
    if (older) live = older;
    await me.come(); await only("large"); await me.come(); await me.light(1); await me.run("fg-as", "Harbor"); await until(names, (n) => n === "Harbor");
    await only("small"); await me.come(); await me.run("fg-blank").catch(() => {}); await me.light(1, 2); await me.run("fg-as", "Orchard");
    check(name("one is only in each"), await until(names, (n) => n === "Orchard") === "Orchard", await names());
    await only("");
    // The earlier Forge too has been open with both, before this one comes.
    if (older) { await me.come(); await page.waitForTimeout(4000); live = { dist, opened }; }
    await me.come();
    check(name("this Forge is the one that opens them"), await ev(async () => (await (await fetch("/nswp-build.json", { cache: "no-store" })).text()).slice(0, 120)) === readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
    check(name("opened with both, both are in My Worlds"), await until(names, (n) => n === "Harbor,Orchard", 20000) === "Harbor,Orchard", await names());
    check(name("and both open"), await me.opens("Harbor", 1) && await me.opens("Orchard", 2), [await me.said(), await me.lights()]);
    await me.come();
    check(name("and still on the next visit"), await until(names, (n) => n === "Harbor,Orchard", 20000) === "Harbor,Orchard", await names());
    check(name("no page errors"), !me.errors.length, me.errors);
  } catch (e) { check(name("came through"), false, String(e.stack ?? e).slice(0, 600)); }
  live = { dist, opened };
  await page.close(); await me.ctx.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
for (const d of devices.filter((d) => d !== "stores")) { await two(d, browser); await signedOut(d, browser); }
if (devices.includes("desk") || devices.includes("stores")) await stores(browser);
await browser.close();
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
