// Coming back: the empty map offers the world last built in, by its picture and name, at a desk, on a phone and on the wrist.
// No outside network. After building Forge: node --import tsx trials/forge-go-on.mjs     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium, devices } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { reveal } from "./forge-tools.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.test", SHOTS = process.env.SHOTS;
setTimeout(() => { console.error("forge-go-on: over 4 minutes"); process.exit(2); }, 240000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 15000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] }), errors = [];

/** Somebody's browser. `has`: what it kept from before. */
async function visit(how, has = []) {
  const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(how === "phone" ? phone : { viewport: { width: 1280, height: 900 } }) });
  if (how === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript((all) => { try { if (!localStorage.length) for (const [k, v] of all) localStorage.setItem(k, v); } catch { /* A frame without an address. */ } }, has);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(how + ": " + e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); await page.waitForTimeout(700);
  const forge = () => ev(() => window.__nswpTest.state.forge), dock = page.getByLabel("Forge workspace");
  const offer = dock.getByRole("button", { name: /^Go on with / });
  const run = (id, value) => ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const row = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "fg-continue")?.label);
  /** How many different colours its picture has: a blank one has a single one. */
  const colours = () => offer.locator("canvas").evaluate((c) => new Set(new Uint32Array(c.getContext("2d").getImageData(0, 0, c.width, c.height).data.buffer)).size);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + ".png") }); };
  const room = async (x) => {
    const had = (await forge()).blocks;
    await reveal(dock, "Room"); await dock.getByRole("button", { name: "Room", exact: true }).click(); await page.waitForTimeout(250);
    await page.mouse.move(x, 380); await page.mouse.down(); await page.mouse.move(x + 100, 460, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
    await until(forge, (f) => f.ready && f.saved && f.blocks > had); await dock.getByRole("button", { name: "Select", exact: true }).click();
  };
  const store = () => ev(() => Object.entries(localStorage));
  return { ctx, page, ev, forge, offer, run, row, colours, shot, room, store };
}

try {
  let v = await visit("desk");
  check("somebody new is offered nothing", !(await v.offer.isVisible()) && !(await v.row()), await v.row());
  await v.room(480); await v.room(620);
  await v.run("fg-as", "Island"); await until(() => v.ev(() => localStorage.getItem("forge:library")?.includes("Island"))); await v.page.waitForTimeout(500);
  const island = await v.store(), root = (await v.forge()).root; await v.ctx.close();

  v = await visit("desk", island);
  check("back again, it offers the world by name", (await until(() => v.offer.textContent())) === "Go on with Island", await v.offer.textContent().catch(String));
  check("with its picture", (await until(v.colours, (n) => n > 4)) > 4, await v.colours());
  await v.page.waitForTimeout(800); await v.shot("go-on-desk"); await v.offer.click();
  check("one press and they are in it", (await until(v.forge, (f) => f.root === root && f.blocks === 2))?.blocks === 2, await v.forge());
  check("and the offer is gone", !(await v.offer.isVisible())); await v.ctx.close();

  v = await visit("desk", island); await until(() => v.offer.isVisible());
  await v.page.getByLabel("Forge workspace").getByRole("button", { name: "Start new", exact: true }).click();
  check("Start new takes the offer away and leaves the map empty", (await until(async () => !(await v.offer.isVisible()))) && (await v.forge()).blocks === 0, await v.forge()); await v.ctx.close();

  v = await visit("phone", island);
  // The phone's welcome goes first, whatever its button is called.
  const hello = v.page.locator("#forge-welcome button").last(); if (await hello.isVisible().catch(() => false)) await hello.tap();
  check("on a phone too", await until(() => v.offer.isVisible()), await v.row());
  const box = await v.offer.boundingBox(), wide = v.page.viewportSize().width;
  check("whole on the screen, and large enough for a thumb", box && box.x >= 0 && box.x + box.width <= wide && box.height >= 44, [box, wide]);
  await v.page.waitForTimeout(800); await v.shot("go-on-phone"); await v.offer.tap();
  check("one tap and they are in it", (await until(v.forge, (f) => f.root === root))?.blocks === 2, await v.forge()); await v.ctx.close();

  // The longest name there is.
  const long = island.map(([k, t]) => [k, k === "forge:library" ? t.replaceAll("Island", "Wednesday afternoon, 30 September 12") : t]);
  for (const how of ["desk", "phone"]) {
    v = await visit(how, long); const hi = v.page.locator("#forge-welcome button").last(); if (await hi.isVisible().catch(() => false)) await hi.tap();
    await until(() => v.offer.isVisible()); const b = await v.offer.boundingBox(), w = v.page.viewportSize().width;
    check("a long name fits, " + how, b && b.x >= 0 && b.x + b.width <= w && (await v.offer.textContent()).endsWith("30 September 12"), [b, w]);
    await v.page.waitForTimeout(500); await v.shot("go-on-long-" + how); await v.ctx.close();
  }

  v = await visit("headset", island);
  await v.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  await v.page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await v.page.waitForTimeout(1500);
  check("in a headset the row says the same", (await until(v.row)) === "Go on with Island", await v.row());
  // The menu on the wrist as it is drawn: its largest canvas.
  const menu = await v.ev(async () => {
    const t = window.__nswpTest; t.console.setOpen(true, "here"); t.controls.signal("show:forge"); await new Promise((r) => setTimeout(r, 1500));
    let best; t.console.group.traverse((o) => { for (const m of [o.material].flat()) { const c = m?.map?.image; if (o.visible && c?.toDataURL && (!best || c.width * c.height > best.width * best.height)) best = c; } });
    return best?.toDataURL("image/png");
  });
  if (SHOTS && menu) writeFileSync(join(SHOTS, "go-on-wrist.png"), Buffer.from(menu.split(",")[1], "base64"));
  await v.run("fg-continue");
  check("and opens it", (await until(v.forge, (f) => f.root === root))?.blocks === 2, await v.forge()); await v.ctx.close();
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
