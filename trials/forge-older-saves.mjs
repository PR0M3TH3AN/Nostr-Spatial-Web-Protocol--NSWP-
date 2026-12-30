// Older versions make room: what My Worlds asks, that nothing goes before the press, that a named version stays, and that the
// next save stands where an older one stood. A made-up account that already has 21 saves; no outside network.
// node --import tsx trials/forge-older-saves.mjs      (after building Forge; DIST=<folder>, SHOTS=<folder>)
// OLD=<the build to go back to>: that one opens and saves the same account afterwards, and then this one again.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { newRecipe, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { fileOf, id, pack, packIndex, thumbnail, unpackShelf } from "../sites/forge/src/library.ts";
import { goneFrom, unpackKept, unpackOlder } from "../sites/forge/src/older.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-older-saves: over 5 minutes"); process.exit(2); }, 300000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0, serving = dist;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : got); if (!ok) bad++; };

// Two worlds saved twelve and nine times today, as a Forge before this one left them.
kept.replaces = true;
const rows = [], bases = new Map(), today = Date.now() - 3600_000;
for (const [name, n] of [["Island", 12], ["Harbor", 9]]) {
  const world = id();
  let parent = null, last;
  for (let i = 0; i < n; i++) {
    const recipe = newRecipe(rows.length + 1), root = await stateRoot(recipe), base = "fg-v-" + id();
    const info = { world, name, root, parent, seed: rows.length + 1, count: 0, date: today + i * 1000 + (name === "Harbor" ? 100_000 : 0), thumb: thumbnail([]) };
    const event = kept.write(base, JSON.stringify({ format: "forge-chunks/1", first: await pack(fileOf({ info, recipe })), ids: [] })).id;
    rows.unshift((last = { ...info, event, address: "a".repeat(64) }));
    bases.set(event, base);
    parent = root;
  }
  kept.write("fg-h-" + world, JSON.stringify({ event: last.event, root: last.root, world }));
}
kept.write("forge-library-v1", await packIndex(rows));
const list = async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows;

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(serving, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(serving + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(serving)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  // Later, without waiting for it.
  await ctx.addInitScript(() => { const real = Date.now.bind(Date); window.later = 0; Date.now = () => real() + window.later; });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  const label = (id) => page.evaluate((id) => {
    const item = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id);
    return item && !(typeof item.hidden === "function" ? item.hidden() : item.hidden) ? String(typeof item.label === "function" ? item.label() : item.label) : "";
  }, id);
  const note = () => page.evaluate(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note; return String(typeof n === "function" ? n() : n ?? ""); });
  const press = (id, value) => page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const until = async (what, ok, ms = 20000) => { const end = performance.now() + ms; let got; do { got = await what(); if (ok(got)) return got; await page.waitForTimeout(150); } while (performance.now() < end); return got; };
  const picture = (name) => shots && page.screenshot({ path: join(shots, name + ".png") });

  let got = await until(() => label("fg-room"), Boolean);
  check("My Worlds says how many could go", got === "Make room · 11 older versions…", JSON.stringify(got));
  await page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  await page.waitForTimeout(600);
  await picture("older-1-offer");
  // In sight, not below the tests.
  const seen = await page.evaluate(() => {
    const row = [...document.querySelectorAll("*")].map((e) => e.shadowRoot?.querySelector("[data-id=fg-room]")).find(Boolean), box = row?.getBoundingClientRect();
    return box ? Math.round(box.bottom) : null;
  });
  check("its row is in sight as My Worlds opens", seen !== null && seen < 860, seen);
  check("nothing went by itself", (await list()).length === 21 && !kept.read("forge-older-v1"));
  await press("fg-room");
  got = await label("fg-room-ask");
  check("it asks, with what they agree to", /11 older versions go\? New saves then take the place of older ones, now and from here on\. That can't be undone\.$/.test(got), got);
  check("which ones stays closed", !(await label("fg-room-list")));
  await page.waitForTimeout(300);
  await picture("older-2-first-view");
  await press("fg-room-which");
  got = await label("fg-room-list");
  check("which ones, by their worlds", /^Island: 7, Harbor: 4\. Each world keeps/.test(got), got);
  await page.waitForTimeout(300);
  await picture("older-2-question");
  await press("fg-room-no");
  check("Not now: nothing went", !(await label("fg-room-ask")) && !!(await label("fg-room")) && (await list()).length === 21);
  // One of those that would go gets a name first.
  await press("fg-tile-1");
  await press("fg-history");
  await press("fg-next");
  await press("fg-tile-3");
  await page.waitForTimeout(300);
  await picture("older-3-version");
  await press("fg-keep", "Before the storm");
  got = await until(note, (s) => s.includes("Kept as"));
  check("a version is kept by name", got.includes("Kept as “Before the storm”"), got);
  const storm = (await unpackKept(kept.read("forge-kept-v1").data))[0].event;
  if (!(await label("fg-room"))) { await press("fg-back"); await press("fg-back"); }
  got = await until(() => label("fg-room"), Boolean);
  check("and is no longer among those to go", got === "Make room · 10 older versions…", got);
  await press("fg-room");
  await press("fg-room-yes");
  got = await until(note, (s) => s.includes("let go"));
  check("they go at the press", got.startsWith("10 older versions let go"), got);
  const left = await list(), older = await unpackOlder(kept.read("forge-older-v1").data);
  check("11 stay, the named one too", left.length === 11 && left.some((r) => r.event === storm), left.length);
  check("the offer is gone", !(await label("fg-room")));
  await picture("older-4-done");
  // The next save, six minutes later. Another page of this browser is saving: this one waits for it.
  await page.evaluate(() => {
    window.later = 360_000;
    const owner = Object.keys(localStorage).map((k) => /^forge:user:([0-9a-f]{64}):/.exec(k)?.[1]).find(Boolean);
    return new Promise((held) => void navigator.locks.request("forge-account:" + owner, () => (held(), new Promise((go) => (window.letGoOfIt = go)))));
  });
  const wrote = kept.db.size, stood = [...kept.db.keys()].join();
  await press("fg-as", "After the storm");
  await page.waitForTimeout(6000);
  check("while another page saves, this one writes nothing", kept.db.size === wrote && [...kept.db.keys()].join() === stood);
  await page.evaluate(() => window.letGoOfIt());
  got = await until(() => list(), (all) => all.length === 12, 40000);
  const fresh = got.find((r) => r.name === "After the storm"), free = older.free.map((f) => "fg-v-" + f.base);
  const where = [...bases.values()].find((b) => free.includes(b) && JSON.parse(kept.read(b).data).ids && fresh && !left.some((r) => bases.get(r.event) === b) && ![...bases].some(([e, x]) => x === b && kept.db.has(e)));
  check("the next save stands in the place of an older one", !!where, "saved: " + !!fresh + "; " + (await note()));
  check("every version in the list is still there", got.every((r) => kept.db.has(r.event)));
  // On another device's page: opened from the account alone.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  got = await until(() => label("fg-tile-0"), Boolean);
  check("a new page shows it first", got.startsWith("After the storm"), got);
  await press("fg-tile-0");
  await press("fg-open");
  got = await until(() => page.evaluate(() => window.__nswpTest.state.forge?.root), (r) => r === fresh?.root);
  check("and opens it", got === fresh?.root, got);
  if (process.env.OLD) {
    const visit = async (build) => {
      serving = resolve(build);
      await page.reload();
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
      return until(() => label("fg-tile-0"), Boolean);
    };
    const all = await unpackOlder(kept.read("forge-older-v1").data), letGo = goneFrom(all), before = (await list()).map((r) => r.event);
    got = await visit(process.env.OLD);
    check("versions were let go before", all.gone.length === 10, all.gone.length);
    check("the build before shows the same worlds", got.startsWith("After the storm"), got);
    await press("fg-tile-0");
    await press("fg-open");
    got = await until(() => page.evaluate(() => window.__nswpTest.state.forge?.root), (r) => r === fresh?.root);
    check("and opens the newest", got === fresh?.root, got);
    await page.evaluate(() => { window.later = 800_000; });
    // Its buttons rest until the world is open.
    await until(note, (s) => s.startsWith("Opened"));
    const pressed = await until(() => press("fg-as", "Saved by the build before"), Boolean);
    check("its Save as takes the press", !!pressed);
    got = await until(list, (all) => all.some((r) => r.name === "Saved by the build before"), 60000);
    check("it saves, and no version is lost or comes back", got.length === before.length + 1 && before.every((e) => got.some((r) => r.event === e)) && !got.some((r) => letGo(r.event)), got.length + " of " + (before.length + 1) + "; " + (await note()));
    check("every version in the list can still be read", got.every((r) => kept.db.has(r.event)));
    got = await visit(dist);
    check("this build shows that save first", got.startsWith("Saved by the build before"), got);
    const names = (await unpackKept(kept.read("forge-kept-v1").data)).map((k) => k.name);
    check("and still knows the named version", names.includes("Before the storm"), names.join());
  }
  check("no page errors", !errors.length, errors.join(" | "));
} finally {
  await browser.close();
}
console.log(bad ? `forge-older-saves: ${bad} FAILED` : "forge-older-saves: all checks passed");
process.exit(bad ? 1 : 0);
