// The empty map offers the last world only where it can be opened: not when its file is gone or damaged, unless the account has it. One from
// a newer Forge says so at the press, with "Reload". What was offered once stays. No outside network, a disposable account. After building Forge: node --import tsx trials/forge-offer-opens.mjs     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { pressTool } from "./forge-tools.mjs";
import { simulateAccount } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", SHOTS = process.env.SHOTS;
setTimeout(() => { console.error("forge-offer-opens: over 4 minutes"); process.exit(2); }, 240000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 15000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] }), errors = [], seen = [];

/** A browser with one world of two rooms, "Island", kept or in the account, and then visited again. */
async function somebody(account, again) {
  const ctx = again ?? await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  if (account) await simulateAccount(ctx);
  const visit = async () => {
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    await page.addInitScript(() => { window.offered = ""; const look = () => { const bar = document.querySelector('[aria-label="Forge workspace"]')?.shadowRoot ?? document.querySelector('[aria-label="Forge workspace"]'), el = bar?.querySelector(".resume"); const now = el && !el.hidden ? "1" : "0"; if (!window.offered.endsWith(now)) window.offered += now; requestAnimationFrame(look); }; requestAnimationFrame(look); });
    page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
    await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    const hello = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }); if (await hello.isVisible().catch(() => false)) await hello.click();
    // My Worlds has read the device, and the account where there is one, and the page has looked at the file.
    await page.waitForTimeout(account ? 5000 : 3000);
    seen.push(await ev(() => window.offered));
    const dock = page.getByLabel("Forge workspace"), forge = () => ev(() => window.__nswpTest.state.forge);
    const panel = page.getByLabel("Forge worlds", { exact: true });
    const row = async () => { await dock.getByRole("button", { name: "Worlds", exact: true }).click(); await panel.getByRole("button", { name: /^Island ·/ }).first().click(); };
    return { page, ev, dock, forge, panel, row, offer: dock.getByRole("button", { name: /^(Continue your world|Go on with )/ }),
      says: (words) => page.getByText(words).first().isVisible(), shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + ".png") }); } };
  };
  if (again) return { ctx, visit };
  const v = await visit();
  // Build goes back to Select after each room.
  for (const x of [460, 640]) { const { tool, blocks: had } = await v.forge(); if (tool !== "room") { await pressTool(v.dock, "Room"); await v.page.waitForTimeout(250); } await v.page.mouse.move(x, 380); await v.page.mouse.down(); await v.page.mouse.move(x + 100, 460, { steps: 6 }); await v.page.waitForTimeout(100); await v.page.mouse.up(); await until(v.forge, (f) => f.ready && f.saved && f.blocks > had); }
  await v.ev(() => window.__nswpTest.controls.run("fg-as", "Island"));
  await until(() => v.ev((account) => Object.entries(localStorage).some(([k, t]) => k.endsWith(account ? ":library" : "forge:library") && t.includes("Island") && (!account || /"event":"|[0-9a-f]{64}/.test(t))), account));
  await v.page.waitForTimeout(account ? 6000 : 500);
  const root = (await v.forge()).root; await v.page.close();
  /** Changes what this browser has of the world. */
  const change = async (how) => {
    const page = await ctx.newPage(); await page.route("**/blank", (r) => r.fulfill({ contentType: "text/html", body: "" })); await page.goto(origin + "/blank");
    const n = await page.evaluate(async ([root, how]) => {
      const to = (t) => how === "gone" ? null : how === "damaged" ? t.slice(0, 60) : how === "altered" ? JSON.stringify({ ...JSON.parse(t), seed: 4321 }) : JSON.stringify({ ...JSON.parse(t), format: 99 }); let n = 0;
      for (const k of Object.keys(localStorage)) if (k.includes(root)) { const t = to(localStorage.getItem(k)); n++; t === null ? localStorage.removeItem(k) : localStorage.setItem(k, t); }
      const names = (await indexedDB.databases()).map((d) => d.name);
      for (const name of names) await new Promise((done) => { const open = indexedDB.open(name); open.onerror = done; open.onsuccess = () => {
        const base = open.result, stores = [...base.objectStoreNames]; if (!stores.includes("revisions")) { base.close(); return done(); }
        const tx = base.transaction("revisions", "readwrite"), s = tx.objectStore("revisions"); tx.oncomplete = () => { base.close(); done(); };
        s.openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if (String(c.key).includes(root)) { n++; const t = to(String(c.value)); t === null ? c.delete() : c.update(t); } c.continue(); };
      }; });
      return n;
    }, [root, how]);
    await page.close(); return n;
  };
  return { ctx, visit, change, root };
}

try {
  let s = await somebody(false), v = await s.visit();
  check("a world that is here is offered", await until(() => v.offer.isVisible())); await v.offer.click();
  check("and opens", (await until(v.forge, (f) => f.root === s.root))?.blocks === 2, (await v.forge()).blocks); await v.page.close();
  await s.change("altered"); v = await s.visit(); await until(() => v.offer.isVisible()); await v.offer.click();
  check("one that only opening it shows to be damaged says so at the press", await until(() => v.says("This device no longer has this world."), Boolean, 5000));
  check("and isn't offered again, on a map as empty as before", await until(async () => !(await v.offer.isVisible())) && (await v.forge()).blocks === 0 && (await v.forge()).ready);
  await v.row(); check("My Worlds says it from then on", await until(() => v.panel.getByText("This device no longer has this world.", { exact: true }).isVisible())); await v.page.close();
  check("a file from a newer Forge", (await s.change("newer")) > 0); v = await s.visit();
  check("is offered", await until(() => v.offer.isVisible())); await v.offer.click();
  const reload = v.dock.getByRole("button", { name: "Reload", exact: true });
  check("and says at the press which world, and what to do", await until(() => v.says("Island was made with a newer Forge. Reload this page to open it.")) && await reload.isVisible()); await v.page.waitForTimeout(400); await v.shot("offer-newer");
  await v.page.setViewportSize({ width: 390, height: 844 }); await v.page.waitForTimeout(500); await v.shot("offer-newer-phone"); await v.page.setViewportSize({ width: 1280, height: 900 });
  await v.ev(() => { window.before = true; }); await reload.click();
  check("Reload loads the page again", (await until(() => v.ev(() => !window.before && !!window.__nswpTest?.state["forge-ready"]), Boolean, 60000)) === true); await v.page.close();
  await s.change("damaged"); v = await s.visit();
  check("a damaged one isn't offered", !(await v.offer.isVisible())); await v.shot("offer-damaged");
  await v.ev(() => window.__nswpTest.controls.run("fg-draft"));
  check("asked for by hand, it says so in plain words", await until(() => v.says("This device no longer has this world."), Boolean, 4000)); await v.shot("offer-damaged-asked");
  await v.row(); check("My Worlds keeps its row and says it there, with nothing to press that opens nothing", await until(async () => await v.panel.getByText("This device no longer has this world.", { exact: true }).isVisible() && !(await v.panel.getByRole("button", { name: /^(Open world|Open as a copy|Playtest a copy|Use as 3D skybox)$/ }).count()))); check("and no longer that it is in this browser", !(await v.panel.getByText(/· Only in this browser/).count())); await v.shot("row-damaged"); await v.page.close();
  await s.change("gone"); v = await s.visit();
  check("one that is gone isn't offered", !(await v.offer.isVisible()) && (await v.forge()).ready); await v.page.close(); await s.ctx.close();

  for (const how of ["gone", "damaged"]) {
    s = await somebody(true); check("signed in, its file " + how, (await s.change(how)) > 0); v = await s.visit();
    check("it is offered, because the account has it", await until(() => v.offer.isVisible()));
    await v.row(); await v.page.waitForTimeout(400); check("My Worlds says nothing of it, and Open world is there", !(await v.panel.getByText(/This device no longer has this world/).count()) && await v.panel.getByRole("button", { name: "Open world", exact: true }).isVisible()); await v.shot("row-account-" + how);
    await v.panel.getByRole("button", { name: "Close", exact: true }).click(); await v.page.waitForTimeout(300);
    await v.offer.click(); check("and opens from there", (await until(v.forge, (f) => f.root === s.root, 25000))?.blocks === 2, [s.root, (await v.forge()).root, (await v.forge()).blocks]); await v.shot("offer-account-" + how);
    await v.page.close(); await s.ctx.close();
  }
  // Another device of the same account: the relays have the world, this browser never did.
  s = await somebody(true); await s.ctx.close(); s = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" }); const fresh = await somebody(true, s);
  v = await fresh.visit(); await v.row(); await v.page.waitForTimeout(600);
  check("a fresh browser, signed in: the account's world has no such line", !(await v.panel.getByText(/This device no longer has this world/).count())); await v.shot("row-fresh");
  await v.panel.getByRole("button", { name: "Open world", exact: true }).click(); check("and opens", (await until(v.forge, (f) => f.blocks === 2, 25000))?.blocks === 2); await fresh.ctx.close();
  check("the offer came once in a visit, or not at all, and never went by itself", seen.length > 6 && seen.includes("01") && seen.every((s) => s === "0" || s === "01"), seen);
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
