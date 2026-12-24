// A browser whose small storage is full to the last character with drawings an older Forge kept there: a comment, a save to the
// account and an old version all have to work, and the old drawings move to the large storage without one being lost.
// A made-up account; no outside network.
// node --import tsx trials/forge-full-browser.mjs      (after building Forge; DIST=<folder>, SHOTS=<folder>)
// OLD=<the build to go back to>: that one opens the same browser afterwards.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { newRecipe, recipeText, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { id, thumbnail, unpackShelf, writeList } from "../sites/forge/src/library.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-full-browser: over 6 minutes"); process.exit(2); }, 360000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0, serving = dist;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const user = [...kept.db.values()][0].pubkey, prefix = "forge:user:" + user + ":";
kept.replaces = true;

// One world saved three times on this device alone, and 362 more drawings of the same size as real ones.
const world = id(), rows = [], old = [];
for (let i = 0, parent = null; i < 3; i++) {
  const recipe = newRecipe(i + 11), root = await stateRoot(recipe);
  rows.unshift({ world, name: "Island", root, parent, seed: i + 11, count: 0, date: Date.now() - 86400_000 + i * 1000, thumb: thumbnail([]) });
  old.push([prefix + root, recipeText(recipe)]);
  parent = root;
}
for (let i = 0; i < 362; i++) old.push([(i % 9 ? prefix : "forge:") + randomBytes(32).toString("hex"), randomBytes(7100).toString("hex")]);
const pointers = [[prefix + "library", writeList(rows)], [prefix + "last", rows[0].root], ["kit:seen", "1"]];

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
async function visitor() {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/seed") return fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html>" });
    const file = normalize(join(serving, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(serving + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(serving)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  // The browser itself, looked at from a page without the Forge.
  const side = await ctx.newPage();
  await side.goto(origin + "/seed");
  return { ctx, side };
}
/** Fills the small storage to the last character. */
const fill = (side, entries) => side.evaluate((entries) => {
  for (const [k, v] of entries) localStorage.setItem(k, v);
  let n = 4096, i = 0;
  while (n) try { localStorage.setItem("other:" + i, "x".repeat(n)); i++; } catch { n = Math.floor(n / 2); }
  try { localStorage.setItem("more", "x"); return "not full"; } catch { return "full"; }
}, entries);
/** Every drawing as either storage has it, and how many are where. */
const look = (side) => side.evaluate(async () => {
  const db = await new Promise((r, j) => { const q = indexedDB.open("forge-device", 1); q.onupgradeneeded = () => q.result.createObjectStore("revisions"); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const store = db.transaction("revisions").objectStore("revisions"), all = (q) => new Promise((r) => { q.onsuccess = () => r(q.result); });
  const [keys, values] = await Promise.all([all(store.getAllKeys()), all(store.getAll())]);
  db.close();
  const large = Object.fromEntries(keys.map((k, i) => [k, values[i]])), small = Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));
  return { large, small };
});
const isOld = (k) => /^forge:(user:[0-9a-f]{64}:)?[0-9a-f]{64}$/.test(k);
/** The old ones that neither storage has as they were. */
const lost = ({ large, small }) => old.filter(([k, v]) => small[k] !== v && large[k] !== v).length;
const inSmall = ({ small }) => old.filter(([k]) => k in small).length;
const until = async (what, ok, ms = 20000) => { const end = performance.now() + ms; let got; do { got = await what(); if (ok(got)) return got; await new Promise((r) => setTimeout(r, 150)); } while (performance.now() < end); return got; };

async function forge(ctx, path = "/") {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + path);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  const items = () => page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => [i.id, String(typeof i.label === "function" ? i.label() : i.label)]));
  const label = async (id) => (await items()).find(([i]) => i === id)?.[1] ?? "";
  const note = () => page.evaluate(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note; return String(typeof n === "function" ? n() : n ?? ""); });
  const press = (id, value) => page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const welcome = async () => { const b = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }); if (await b.isVisible().catch(() => false)) await b.click(); };
  await welcome();
  const inspector = page.getByLabel("Forge inspector"), row = (id) => inspector.locator('[data-id="fg-comment-' + id + '"]');
  /** As a person does it: Comments, a spot, words, Save. */
  async function comment(words) {
    await welcome();
    if (!(await inspector.isVisible()) || !(await label("fg-comment-status"))) await page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
    await page.mouse.click(420, 470);
    await page.waitForTimeout(300);
    const field = inspector.locator("textarea, input[type=text], input:not([type])").first();
    if (await field.isVisible().catch(() => false)) { await field.fill(words); await field.press("Enter"); }
    else await press("fg-comment-write", words);
    await page.waitForTimeout(300);
    return items();
  }
  return { page, items, label, note, press, inspector, row, comment, welcome, picture: (name) => shots && page.screenshot({ path: join(shots, name + ".png") }) };
}

try {
  // 1. Everything at once, as in the browser this was found in.
  const { ctx, side } = await visitor();
  check("the small storage is full to the last character", (await fill(side, [...pointers, ...old])) === "full");
  // One of them stands in the large storage already, with other content.
  const other = old[40][0];
  await side.evaluate(async (key) => {
    const db = await new Promise((r) => { const q = indexedDB.open("forge-device", 1); q.onupgradeneeded = () => q.result.createObjectStore("revisions"); q.onsuccess = () => r(q.result); });
    await new Promise((r) => { const tx = db.transaction("revisions", "readwrite"); tx.oncomplete = r; tx.objectStore("revisions").put("something else", key); });
    db.close();
  }, other);
  let f = await forge(ctx);
  let got = await f.comment("The path is too steep here");
  await f.picture("full-1-comment");
  check("a comment is saved at once", got.some(([, l]) => l.includes("The path is too steep here")), got.filter(([i]) => i.startsWith("fg-comment")));
  const agent = f.row("to-agent");
  check("its press to an agent is in sight", (await agent.isVisible()) && (await agent.innerText()).trim() === "Send to an agent", got.filter(([i]) => i.startsWith("fg-comment")));
  if (await agent.isVisible()) await agent.click();
  got = await until(() => f.label("fg-comment-sent"), (s) => s.startsWith("Waiting in BitAgents"), 25000);
  check("and it is laid ready in BitAgents", got.startsWith("Waiting in BitAgents"), got);
  await f.picture("full-1b-sent");
  got = await until(() => look(side), (l) => inSmall(l) === 1, 60000);
  check("the old drawings move", inSmall(got) === 1, inSmall(got) + " left");
  check("none is lost", lost(got) === 0, lost(got));
  check("one that stood there with other content stays in both", got.small[other] === old[40][1] && got.large[other] === "something else");
  check("the pointers stay", pointers.every(([k]) => k in got.small));
  check("what is not a drawing stays", got.small["other:0"]?.length === 4096);
  await f.page.waitForTimeout(500);
  got = await look(side);
  const key = Object.keys(got.small).find((k) => /:comments:v2:.*:[0-9a-f]{24}$/.test(k));
  check("the comment is back in its place", !!key && !Object.keys(got.large).some((k) => k.startsWith("near:")), Object.keys(got.large).filter((k) => k.startsWith("near:")));

  await f.press("fg-save");
  got = await until(f.note, (s) => s.includes("Saved to your account"), 60000);
  check("a save reaches the account", got.includes("Saved to your account"), got);
  check("and stands in its list", (await unpackShelf(kept.read("forge-library-v1").data)).rows.length > 0);

  await f.page.close();
  f = await forge(ctx);
  await f.page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
  got = await until(f.items, (all) => all.some(([, l]) => l.includes("too steep")), 6000);
  check("the comment is there after a reload", got.some(([, l]) => l.includes("too steep")) || !!key && key in (await look(side)).small, got.filter(([i]) => i.startsWith("fg-comment")));
  await f.picture("full-2-reload");
  /** Opens Island as it was two versions ago. */
  async function openOld(f) {
    await f.press("fg-release");
    const at = (await until(f.items, (all) => all.some(([i, l]) => /^fg-tile-\d$/.test(i) && l.includes("Island")))).find(([i, l]) => /^fg-tile-\d$/.test(i) && l.includes("Island"));
    if (!at) return "no Island";
    await f.press(at[0]);
    await f.press("fg-history");
    const last = (await until(f.items, (all) => all.filter(([i]) => /^fg-tile-\d$/.test(i)).length === 3)).filter(([i]) => /^fg-tile-\d$/.test(i)).at(-1);
    await f.press(last[0]);
    await f.press("fg-copy");
    return until(() => f.page.evaluate(() => window.__nswpTest.state.forge.root), (r) => r === rows[2].root, 30000);
  }
  got = await openOld(f);
  check("an old version opens", got === rows[2].root, got);
  await f.page.close();
  if (process.env.OLD) {
    serving = resolve(process.env.OLD);
    f = await forge(ctx);
    got = await openOld(f);
    check("the Forge before this one opens it too", got === rows[2].root, got);
    check("and has the comment", key in (await look(side)).small);
    await f.page.close();
    serving = dist;
  }
  await ctx.close();

  // 2. Broken off in the middle, and then two pages at once.
  const two = await visitor();
  await fill(two.side, [...pointers, ...old]);
  f = await forge(two.ctx);
  got = await until(() => two.side.evaluate((n) => Object.keys(localStorage).filter((k) => /^forge:(user:[0-9a-f]{64}:)?[0-9a-f]{64}$/.test(k)).length, 0), (n) => n < 300, 30000);
  await f.page.close();
  got = await look(two.side);
  check("broken off in the middle, every drawing is readable", inSmall(got) > 0 && inSmall(got) < old.length && lost(got) === 0, { left: inSmall(got), lost: lost(got) });
  const pair = await Promise.all([forge(two.ctx), forge(two.ctx)]);
  let worst = 0;
  got = await until(async () => { const l = await look(two.side); worst = Math.max(worst, lost(l)); return l; }, (l) => inSmall(l) === 0, 60000);
  check("two pages at once finish it", inSmall(got) === 0, inSmall(got) + " left");
  check("with every drawing readable all the while", worst === 0, worst);
  check("no stranger among them", Object.keys(got.large).filter(isOld).length >= old.length);
  for (const p of pair) await p.page.close();
  await two.ctx.close();

  // 3. Full of something else: nothing can move, and a comment must hold all the same. Signed out first.
  kept.out = true;
  const three = await visitor();
  await fill(three.side, [["kit:seen", "1"], ...Array.from({ length: 5 }, (_, i) => ["someone:" + i, "y".repeat(1_000_000)])]);
  f = await forge(three.ctx);
  got = await f.comment("A bridge over there");
  check("without anything that could move, a comment is saved", got.some(([, l]) => l.includes("A bridge over there")), got.filter(([i]) => i.startsWith("fg-comment")));
  await f.page.waitForTimeout(500);
  await f.page.close();
  f = await forge(three.ctx);
  await f.page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
  got = await until(f.items, (all) => all.some(([, l]) => l.includes("A bridge over there")), 6000);
  check("and is there after a reload", got.some(([, l]) => l.includes("A bridge over there")), got.filter(([i]) => i.startsWith("fg-comment")));
  check("Comments offers signing in", got.some(([i]) => i === "fg-comment-login"));
  kept.out = false;
  const signer = f.page.frames().find((x) => x.url().startsWith("https://bitlogin.network/"));
  await signer?.evaluate(async () => parent.postMessage({ nswp: "nswp-signer", v: 1, ...await window.reviewSigner({ t: "state" }) }, "https://forge.bitblocks.network"));
  got = await until(() => f.page.evaluate(() => window.__nswpTest.state.forge.panel), (p) => p === "comments", 3000);
  await f.page.waitForTimeout(1500);
  await f.welcome();
  await until(() => f.inspector.isVisible(), Boolean, 3000);
  got = { panel: await f.page.evaluate(() => window.__nswpTest.state.forge.panel), shown: await f.inspector.isVisible(), login: await f.label("fg-comment-login"), pen: (await f.items()).filter(([i]) => i.startsWith("fg-comment")).length };
  check("signed in from there, Comments is still open", got.panel === "comments" && got.shown && !got.login && got.pen > 0, got);
  await f.picture("full-3-signed-in");
  // A save that is broken off goes on at the next visit, though its note finds no room in the small storage either.
  kept.lose = () => true;
  const before = (await unpackShelf(kept.read("forge-library-v1").data)).rows.length;
  await f.press("fg-save");
  await until(f.note, (s) => /Still sending|try|again|sending/i.test(s), 15000);
  await f.page.waitForTimeout(1000);
  await f.page.close();
  kept.lose = undefined;
  check("broken off, it is not in the account yet", (await unpackShelf(kept.read("forge-library-v1").data)).rows.length === before);
  f = await forge(three.ctx);
  got = await until(async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows.length, (n) => n > before, 40000);
  check("the next visit saves it by itself", got === before + 1, { before, got, note: await f.note() });
  // Three worlds saved one right after the other, still without room.
  for (const name of ["North shore", "South shore", "West shore"]) {
    await f.press("fg-as", name);
    await until(f.note, (s) => !s.includes("Saving on this device"), 8000);
  }
  const names = async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows.map((r) => r.name);
  got = await until(names, (all) => ["North shore", "South shore", "West shore"].every((n) => all.includes(n)), 90000);
  check("three worlds saved quickly all arrive", ["North shore", "South shore", "West shore"].every((n) => got.includes(n)), { got, note: await f.note() });
  await three.ctx.close();

  // 3b. Three worlds that never reached the account go there with one press, and no relay has room for one of them.
  const trio = await visitor(), given = ["Alder", "Birch", "Cedar"], listed = given.map((name, i) => ({ ...rows[0], world: id(), name, date: Date.now() - (i + 1) * 60000 }));
  await trio.side.evaluate((e) => { for (const [k, v] of e) localStorage.setItem(k, v); }, [[prefix + "library", writeList(listed)], [prefix + "last", rows[0].root], old[2]]);
  // The second one to go is refused as full, piece after piece; every other place takes what it is given.
  const came = [], blocked = new Set();
  kept.lose = (slot) => {
    if (!/^fg-v-/.test(slot ?? "")) return false;
    const base = slot.split("-").slice(0, 3).join("-");
    if (!came.includes(base)) { came.push(base); if (came.length === 2) blocked.add(base); }
    return blocked.has(base) && "restricted: your 2 MB on this relay is full";
  };
  f = await forge(trio.ctx);
  got = await until(() => f.label("fg-behind-line"), Boolean, 40000);
  check("three worlds with the same drawing come to light", got.startsWith("3 worlds aren't in your account yet"), got);
  await f.press("fg-behind-save");
  const arrived = async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows.filter((r) => given.includes(r.name)).map((r) => r.name);
  got = await until(f.note, (s) => /No room for/.test(s) && /2 of 3/.test(s), 90000);
  check("two get in, and the one without room holds none of them up", (await arrived()).length === 2 && !(await arrived()).includes("Birch"), { got: await arrived(), note: await f.note(), came });
  check("it says how many got in and which one didn't", got.includes("2 of 3 worlds are in your account.") && got.includes("No room for Birch yet, the Forge tries again later."), got);
  await f.page.getByRole("button", { name: "Worlds", exact: true }).first().click();
  await f.page.waitForTimeout(600);
  await f.picture("full-3b-three");
  check("the one left out is still on the device", (await look(trio.side)).small[prefix + "sending"]?.includes(listed[1].world) === true);
  kept.lose = undefined;
  await trio.ctx.close();

  // 4. What an older Forge left there: the note of a save, and a newer version it could no longer note down.
  const four = await visitor(), sent = () => [...kept.db.values()].length, shelf = async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows.filter((r) => r.world === lone);
  const lone = id(), own = rows.map((r) => ({ ...r, world: lone, name: "Old harbour" })), { event: _, ...noted } = own[1];
  await fill(four.side, [[prefix + "library", writeList(own)], [prefix + "last", own[0].root], [prefix + "sending", JSON.stringify([{ info: noted, over: [], ids: [] }])], ...old]);
  f = await forge(four.ctx);
  got = await until(() => f.label("fg-behind-line"), Boolean, 40000);
  check("a world that never got to the account comes to light", got === "1 world isn't in your account yet. Only in this browser. Clearing its site data deletes it.", { got, note: await f.note() });
  const quietly = sent();
  await f.page.waitForTimeout(6000);
  check("nothing of it is sent without a press, and the old note is gone", sent() === quietly && !(await shelf()).length && !(await look(four.side)).small[prefix + "sending"], { before: quietly, now: sent(), shelf: (await shelf()).length });
  await f.page.getByRole("button", { name: "Worlds", exact: true }).first().click();
  await f.page.waitForTimeout(600);
  await f.picture("full-4-behind");
  await f.press("fg-behind-save");
  got = await until(shelf, (all) => all.length > 0, 60000);
  check("one press saves its newest version, and only that one", got.length === 1 && got[0].root === own[0].root, got);
  check("and the line is gone", (await until(() => f.label("fg-behind-line"), (l) => !l, 8000)) === "", await f.label("fg-behind-line"));
  await four.ctx.close();

  // 5. Saved here without a network, and meanwhile on another device: the account's newer one holds, and that is told once.
  const five = await visitor(), theirs = (await shelf())[0], mine = { ...noted, date: theirs.date - 1000 };
  await fill(five.side, [[prefix + "library", writeList([{ ...own[1], date: mine.date }])], [prefix + "sending", JSON.stringify([{ info: mine, over: [], ids: [] }])], ...old]);
  f = await forge(five.ctx);
  got = await until(() => f.label("fg-stayed-line"), Boolean, 40000);
  check("a save that a newer one from elsewhere passed is told", got === "A save of Old harbour stayed on this device. A newer one is in your account.", { got, note: await f.note() });
  check("it isn't offered as a world that never got there", !(await f.label("fg-behind-line")));
  const calm = sent();
  await f.page.waitForTimeout(3000);
  check("nothing of it is sent", sent() === calm && (await shelf()).length === 1);
  await f.page.getByRole("button", { name: "Worlds", exact: true }).first().click();
  await f.page.waitForTimeout(600);
  await f.picture("full-5-stayed");
  await f.press("fg-stayed-open");
  got = await until(() => f.label("fg-behind-line"), Boolean, 30000);
  check("opened, it is a world of its own, and the line is gone", got.startsWith("1 world isn't in your account yet.") && !(await f.label("fg-stayed-line")), { got, note: await f.note() });
  await f.press("fg-behind-save");
  got = await until(async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows.find((r) => r.name === "Old harbour copy"), Boolean, 60000);
  check("saved beside the other one", !!got && got.world !== lone && got.root === mine.root && (await shelf()).length === 1 && (await shelf())[0].root === theirs.root, got);
  await five.ctx.close();
  check("no page errors", !errors.length, errors);
} finally {
  await browser.close();
}
console.log(bad ? bad + " failed" : "all good");
process.exit(bad ? 1 : 0);
