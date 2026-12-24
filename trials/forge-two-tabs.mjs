// Two tabs of the Forge in one browser: a save in either one leaves the other's on the list, also when the list moved to the large
// store after a tab was opened. And a drawing one tab asks about isn't deleted once the other one has saved it. A guest; no outside network.
// node --import tsx trials/forge-two-tabs.mjs      (after building Forge; DIST=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { newRecipe, recipeText, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { checked, id, readList, thumbnail, writeList } from "../sites/forge/src/library.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network";
setTimeout(() => { console.error("forge-two-tabs: over 2 minutes"); process.exit(2); }, 120000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const recipe = newRecipe(11), root = await stateRoot(recipe), errors = [];
const start = [["forge:" + root, recipeText(recipe)], ["forge:library", writeList([{ world: id(), name: "Island", root, parent: null, seed: 11, count: 0, date: Date.now() - 86400_000, thumb: thumbnail([]) }])], ["forge:last", root]];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function visitor() {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/seed") return fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html>" });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const side = await ctx.newPage();
  await side.goto(origin + "/seed");
  await side.evaluate(() => localStorage.setItem("kit:seen", "1"));
  return { ctx, side };
}
const open = `new Promise((r, j) => { const q = indexedDB.open("forge-device", 1); q.onupgradeneeded = () => q.result.createObjectStore("revisions"); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); })`;
const toLarge = (side, entries) => side.evaluate(`${open}.then((db) => new Promise((r) => { const tx = db.transaction("revisions", "readwrite"); tx.oncomplete = () => { db.close(); r(); }; for (const [k, v] of ${JSON.stringify(entries)}) tx.objectStore("revisions").put(v, k); }))`);
const names = async (side) => readList(await side.evaluate(`${open}.then((db) => new Promise((r) => { const q = db.transaction("revisions").objectStore("revisions").get("forge:library"); q.onsuccess = () => { db.close(); r(q.result ?? null); }; }))`)).map((r) => r.name).sort();
async function tab(ctx) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
  const label = (id) => page.evaluate((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return !i || (typeof i.hidden === "function" ? i.hidden() : i.hidden) ? "" : String(typeof i.label === "function" ? i.label() : i.label); }, id);
  const root = () => page.evaluate(() => window.__nswpTest.state.forge.root);
  const note = () => page.evaluate(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note; return String(typeof n === "function" ? n() : n ?? ""); });
  return { page, label, root, note, press: (id, value) => page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]) };
}
const until = async (what, ok, ms = 12000) => { const end = Date.now() + ms; let got; do { got = await what(); if (ok(got)) return got; await new Promise((r) => setTimeout(r, 150)); } while (Date.now() < end); return got; };
const save = async (t, side, name) => { await t.press("fg-as", name); return until(() => names(side), (all) => all.includes(name)); };

try {
  const { ctx, side } = await visitor();
  await toLarge(side, start);
  const a = await tab(ctx), b = await tab(ctx);
  await save(a, side, "From A");
  await save(b, side, "From B");
  const got = await save(a, side, "Again A");
  check("a save in either tab leaves the other's on the list", got.join() === "Again A,From A,From B,Island", got);
  await ctx.close();

  // The list moves to the large store while a tab is open that knows the small one alone.
  const late = await visitor();
  await late.side.evaluate((e) => { for (const [k, v] of e) localStorage.setItem(k, v); }, start);
  const c = await tab(late.ctx);
  await toLarge(late.side, start);
  const moved = await save(c, late.side, "From C");
  check("a tab opened before the list moved saves where it is now", moved.join() === "From C,Island", moved);
  await late.ctx.close();

  // One tab asks before it deletes an unsaved drawing. Meanwhile the other tab opens that drawing and saves it.
  const two = await visitor(), stroke = (x) => ({ id: 1, op: "add", radiusMm: 1500, pointsMm: [[x, 1000, 0], [x + 2000, 1000, 0]] });
  const loose = await Promise.all([[21, -3000], [22, 3000]].map(async ([seed, x]) => { const r = checked({ ...newRecipe(seed), edits: [stroke(x)] }); return { root: await stateRoot(r), text: recipeText(r) }; }));
  await toLarge(two.side, [...start, ...loose.map((l) => ["forge:" + l.root, l.text])]);
  const here = (l) => two.side.evaluate(`${open}.then((db) => new Promise((r) => { const q = db.transaction("revisions").objectStore("revisions").get(${JSON.stringify("forge:" + l.root)}); q.onsuccess = () => { db.close(); r(q.result === ${JSON.stringify(l.text)}); }; }))`);
  const d = await tab(two.ctx), e = await tab(two.ctx);
  const offered = (t) => until(() => t.label("fg-loose"), Boolean, 15000);
  check("both unsaved drawings are offered", (await offered(d)) === "Not saved yet · 2" && (await offered(e)) === "Not saved yet · 2", [await d.label("fg-loose"), await e.label("fg-loose")]);
  await d.press("fg-loose");
  await d.press("fg-loose-delete-0");
  check("it asks first", (await d.label("fg-drop-ask")).startsWith("Delete this drawing"), await d.label("fg-drop-ask"));
  // Both tabs list them in the same order: this is the one being asked about.
  await e.press("fg-loose");
  await e.press("fg-loose-0");
  const root0 = await until(e.root, (r) => loose.some((l) => l.root === r)), asked = loose.find((l) => l.root === root0), other = loose.find((l) => l !== asked);
  await save(e, two.side, "House");
  await d.press("fg-drop-yes");
  const said = await until(d.note, (s) => /saved meanwhile|Deleted the drawing/.test(s));
  check("a drawing saved meanwhile is not deleted", !!asked && (await here(asked)), { said, root0 });
  check("and it says so", said.includes("This drawing was saved meanwhile. Nothing was deleted."), said);
  check("the saved world is still on the list", (await names(two.side)).join() === "House,Island", await names(two.side));
  // One that is really unsaved still goes, and only that one.
  await until(() => d.label("fg-loose-delete-0"), Boolean);
  await d.press("fg-loose-delete-0");
  await d.press("fg-drop-yes");
  await until(d.note, (s) => s.includes("Deleted the drawing"));
  check("one that is on no list is deleted as asked", !!other && !(await here(other)) && (await here(asked)));
  await two.ctx.close();
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("FAIL", e?.stack ?? e); }
await browser.close();
console.log(bad ? bad + " failed" : "all good");
process.exit(bad ? 1 : 0);
