// Worlds with edits after their version, as a later Forge will keep them: opened from the device and from the made-up account.
// Whole ones are shown with every edit. Where one is missing, or is in a newer form, the version opens, it says so, Save keeps
// away from it and Save as makes a world of its own. Nothing that was there is ever changed. No outside network.
// node --import tsx trials/forge-lasting-open.mjs      (after building Forge; DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { PRIVATE_BYTES, unpack } from "../sites/forge/src/library.ts";
import { inAccount, lastingWorld, onDevice, slotOnly } from "./forge-lasting.mjs";
import { worldText } from "../sites/forge/src/lasting-table.ts";
import { editsSlot } from "../sites/forge/src/stream-edits.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-lasting-open: over 7 minutes"); process.exit(2); }, 420000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const errors = [], browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const until = async (what, ok, ms = 20000) => { const end = performance.now() + ms; let got; do { got = await what(); if (ok(got)) return got; await new Promise((r) => setTimeout(r, 150)); } while (performance.now() < end); return got; };
async function visitor(account, closed = false) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/seed") return fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html>" });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  if (account) await simulateAccount(ctx);
  if (closed) await ctx.addInitScript(() => { IDBFactory.prototype.open = () => { const q = { error: new DOMException("refused", "InvalidStateError") }; setTimeout(() => q.onerror?.(new Event("error")), 0); return q; }; });
  const side = await ctx.newPage();
  await side.goto(origin + "/seed");
  if (!account) await side.evaluate(() => localStorage.setItem("kit:seen", "1"));
  return { ctx, side };
}
async function forge(ctx) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 60000 });
  const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  const t = {
    page,
    label: (id) => page.evaluate((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return !i || (typeof i.hidden === "function" ? i.hidden() : i.hidden) ? "" : String(typeof i.label === "function" ? i.label() : i.label); }, id),
    root: () => page.evaluate(() => window.__nswpTest.state.forge.root),
    said: () => page.evaluate(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"), n = s?.note, i = s?.items.find((i) => i.id === "fg-status"); return String(typeof n === "function" ? n() : n ?? "") + " | " + String(typeof i?.label === "function" ? i.label() : ""); }),
    press: (id, value) => page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]),
  };
  /** Opens a world of My Worlds by its name. */
  t.open = async (name) => {
    let at = -1;
    // Its list has pages: from this one on, then from the first.
    await until(async () => {
      for (let i = 0; i < 6; i++) if ((await t.label("fg-tile-" + i)).startsWith(name + " ·")) return (at = i);
      if (await t.label("fg-next")) await t.press("fg-next"); else for (let i = 0; i < 9 && (await t.label("fg-prev")); i++) await t.press("fg-prev");
      return -1;
    }, (i) => i >= 0, 40000);
    if (at < 0) throw Error("Not on the list: " + name);
    await t.press("fg-tile-" + at);
    await t.press("fg-open");
  };
  return t;
}
/** All that the large store holds, but for the list and what was open last. */
const store = (side) => side.evaluate(() => new Promise((done, fail) => {
  const q = indexedDB.open("forge-device", 1);
  q.onerror = () => fail(q.error);
  q.onsuccess = () => { const s = q.result.transaction("revisions").objectStore("revisions"), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => { q.result.close(); done(Object.fromEntries(k.result.map((key, i) => [key, String(v.result[i])]))); }; };
}));
const held = (before, after) => Object.entries(before).filter(([k]) => !/(library|last)$/.test(k)).filter(([k, v]) => after[k] !== v).map(([k]) => k);
const words = { missing: /some of them are missing here/, newer: /newer changes that this Forge can't read yet/ };

try {
  // A guest, from the device.
  for (const kind of ["whole", "missing", "newer", "none"]) {
    const { ctx, side } = await visitor(false), home = await lastingWorld("Home"), w = await lastingWorld("Hills");
    // Something else was open last, so the world is opened from My Worlds.
    await onDevice(side, home, { edits: "none" });
    await onDevice(side, w, { edits: kind });
    const before = await store(side), t = await forge(ctx), wanted = kind === "whole" ? w.wholeRoot : w.info.root;
    await t.open("Hills");
    const root = await until(t.root, (r) => r === wanted);
    check(kind + ": it opens as it should", root === wanted, { root, version: w.info.root, whole: w.wholeRoot });
    if (shots) { await t.page.waitForTimeout(400); await t.page.screenshot({ path: join(shots, "lasting-" + kind + ".png") }); }
    if (words[kind]) {
      const said = await until(t.said, (s) => words[kind].test(s), 5000);
      check(kind + ": it says why", words[kind].test(said), said);
      await t.press("fg-save");
      const again = await until(t.said, (s) => words[kind].test(s), 5000);
      check(kind + ": Save keeps away from it, with the words", words[kind].test(again), again);
      await t.press("fg-as", "Mine");
      const list = await until(async () => JSON.parse((await store(side))["forge:library"]).rows, (r) => r.some((x) => x.name === "Mine"));
      check(kind + ": Save as makes a world of its own", list.some((r) => r.name === "Mine" && r.world !== w.info.world) && list.some((r) => r.world === w.info.world && r.root === w.info.root), list.map((r) => r.name));
      const own = list.find((r) => r.name === "Mine"), made = JSON.parse((await store(side))["forge:" + own?.root + ":" + own?.world] ?? "{}").made;
      check(kind + ": with a table of its own, from no version", made?.world === own?.world && made?.from.length === 0, made);
    } else {
      await t.press("fg-save");
      const list = await until(async () => JSON.parse((await store(side))["forge:library"]).rows, (r) => r.some((x) => x.world === w.info.world && x.root === wanted));
      check(kind + ": Save keeps it in the same world", list.some((r) => r.world === w.info.world && r.root === wanted), list.map((r) => [r.name, r.root.slice(0, 6)]));
      const text = JSON.parse((await store(side))["forge:" + wanted + ":" + w.info.world] ?? "{}");
      check(kind + ": with its names, those of the builder too", text.made?.authors.map((a) => a[3]).join() === (kind === "whole" ? "Here before,Robin,Builder" : "Here before"), text.made?.authors);
      await t.page.reload();
      await t.page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 60000 });
      await t.open("Hills");
      check(kind + ": and opens the same again", (await until(t.root, (r) => r === wanted)) === wanted);
    }
    const lost = held(before, await store(side));
    check(kind + ": nothing on the device was changed or taken away", !lost.length, lost);
    await ctx.close();
  }

  // Signed in: another device's edits stand in the account. The world is shown first, and asked about afterwards.
  kept.replaces = true;
  const whole = await lastingWorld("Whole"), gap = await lastingWorld("Gap"), late = await lastingWorld("Late");
  await inAccount(kept, whole, { edits: "whole" });
  await inAccount(kept, gap, { edits: "missing" });
  await inAccount(kept, late, { edits: "none" });
  const slot = (w) => kept.read(editsSlot(w.info.world))?.data, was = [slot(whole), slot(gap)], { ctx } = await visitor(true), t = await forge(ctx);
  await t.open("Whole");
  check("account: the other device's edits come in by themselves", (await until(t.root, (r) => r === whole.wholeRoot)) === whole.wholeRoot, await t.root());
  await t.open("Gap");
  let said = await until(t.said, (s) => words.missing.test(s));
  check("account: a missing one is told, and the version stays open", words.missing.test(said) && (await t.root()) === gap.info.root, said);
  await t.press("fg-save");
  await t.page.waitForTimeout(1500);
  check("account: nothing was written over the edits", slot(whole) === was[0] && slot(gap) === was[1]);
  // It is open here while another device draws on. A save has to find out by itself.
  await t.open("Late");
  await until(t.root, (r) => r === late.info.root);
  await t.page.waitForTimeout(2500);
  const head = () => kept.read("fg-h-" + late.info.world)?.data, stood = head();
  await slotOnly(kept, late, { edits: "whole" });
  await t.press("fg-save");
  said = await until(t.said, (s) => /newer version of Late/.test(s));
  check("account: a save finds edits that came meanwhile, and stops", /newer version of Late\. Yours stayed on this device/.test(said) && head() === stood, said);
  if (shots) await t.page.screenshot({ path: join(shots, "lasting-late.png") });
  await t.open("Late");
  check("account: opened again, it has them", (await until(t.root, (r) => r === late.wholeRoot)) === late.wholeRoot, await t.root());
  // A small save of an account stands in the browser's small store, a big one in the large one: looked for in both.
  // Newer edits come in while somebody walks in the world. Nothing moves under their feet.
  const walk = await lastingWorld("Walk"), away = await lastingWorld("Away"), torn = await lastingWorld("Torn"), plain = await lastingWorld("Plain"), beside = await lastingWorld("Beside");
  await inAccount(kept, walk, { edits: "whole" });
  const event = await inAccount(kept, away, { edits: "none" });
  await inAccount(kept, torn, { edits: "none", torn: true });
  await inAccount(kept, plain, { edits: "none", table: false, torn: true });
  await inAccount(kept, beside, { edits: "whole", table: false });
  const places = new Map([["walk", walk], ["beside", beside]].map(([k, w]) => [kept.addressOf(editsSlot(w.info.world)), k]));
  let slotAsked = 0;
  kept.late = (filters) => {
    if (filters.some((f) => f.ids?.includes(event)) && offline) return Infinity;
    const which = filters.flatMap((f) => f["#d"] ?? []).map((d) => places.get(d));
    if (which.includes("beside") && !filters.some((f) => f["#d"].length > 1)) slotAsked++;
    return which.includes("walk") && filters.every((f) => f["#d"].length === 1) ? 4000 : 0;
  };
  let offline = true;
  const reload = async () => {
    await t.page.reload();
    await t.page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 60000 });
  };
  await reload();
  const exploring = () => t.page.evaluate(() => !!window.__nswpTest.state.forge.exploring), walks = async (on) => { if (await exploring() !== on) await t.page.keyboard.press("F2"); return until(exploring, (is) => is === on, 8000); };
  await t.open("Walk");
  await until(t.root, (r) => r === walk.info.root);
  await until(t.said, (s) => /Opened Walk/.test(s));
  check("walk: somebody walks in it", (await walks(true)) === true);
  said = await until(t.said, (s) => /They open when you are back/.test(s), 15000);
  check("walk: it says that newer changes came in", /They open when you are back in the editor/.test(said), said);
  await t.page.waitForTimeout(2500);
  check("walk: and leaves the world as it is", (await exploring()) && (await t.root()) === walk.info.root);
  if (shots) await t.page.screenshot({ path: join(shots, "lasting-walk.png") });
  await walks(false);
  check("walk: back in the editor they are there", (await until(t.root, (r) => r === walk.wholeRoot)) === walk.wholeRoot, await t.root());
  // An older Forge saved over a version with edits after it, and left the table out. The edits are still there.
  await t.open("Beside");
  said = await until(t.said, (s) => /made on a version that isn't here/.test(s));
  check("beside: a world without a table, with edits beside it, says so on opening", /made on a version that isn't here/.test(said) && (await t.root()) === beside.info.root, said);
  const rowOf = async (w) => (JSON.parse((await t.page.evaluate(() => { const k = Object.keys(localStorage).find((k) => /^forge:user:.*:library$/.test(k)); return k && localStorage.getItem(k); })) ?? (Object.entries(await store(t.page)).find(([k]) => /^forge:user:.*:library$/.test(k)) ?? [])[1] ?? '{"rows":[]}').rows).find((r) => r.world === w.info.world);
  // The account doesn't answer for this one. Its content is here, of the other worlds: it opens, says so, and Save keeps it here.
  const headOf = (w) => kept.read("fg-h-" + w.info.world)?.data;
  const tipOf = async (w) => { const v = JSON.parse(headOf(w)).event; return { event: v, made: JSON.parse(new TextDecoder().decode(await unpack(JSON.parse(kept.opened(v)).first, PRIVATE_BYTES))).recipe.made }; };
  await t.open("Away");
  said = await until(t.said, (s) => /Opened Away/.test(s), 60000);
  check("away: it opens, and says that the account can't be reached", /can't be reached just now.*Save As/.test(said) && (await t.root()) === away.info.root, said);
  if (shots) await t.page.screenshot({ path: join(shots, "lasting-away.png") });
  const before = headOf(away);
  await t.press("fg-save");
  said = await until(t.said, (s) => /can't be read just now/.test(s), 60000);
  check("away: Save keeps it on this device, and says why the account hasn't got it", /Safe on this device.*can't be read just now.*Save As/.test(said) && !!(await rowOf(away)) && headOf(away) === before, said);
  offline = false;
  await t.press("fg-save");
  said = await until(t.said, (s) => /Saved to your account/.test(s), 60000);
  check("away: the account answers: it is saved, with the world's own table", /Saved to your account/.test(said) && isDeepStrictEqual((await tipOf(away)).made, away.made), { said, tip: await tipOf(away) });
  // A piece of the last version is gone for good. It had a table: that is said. It had none: everything is as ever.
  await t.open("Plain");
  said = await until(t.said, (s) => /Opened Plain/.test(s), 60000);
  check("plain: it opens as ever", /Opened Plain *(\||$)/.test(said) && (await t.root()) === plain.info.root, said);
  await t.press("fg-save");
  said = await until(t.said, (s) => /Saved to your account · Plain|isn't|missing|can't/.test(s), 60000);
  check("plain: and is saved to the account as ever", /Saved to your account · Plain/.test(said), said);
  await t.open("Torn");
  said = await until(t.said, (s) => /Opened Torn/.test(s), 60000);
  check("torn: it opens, and says that a part is missing", /part of this world's last version is missing.*Save As/.test(said) && (await t.root()) === torn.info.root, said);
  await t.press("fg-save");
  said = await until(t.said, (s) => /Torn isn't in your account yet/.test(s), 60000);
  check("torn: Save keeps it on this device, and names Save As", /Safe on this device.*Torn isn't in your account yet.*Save As sends yours/.test(said) && !!(await rowOf(torn)), said);
  const notesOf = () => t.page.evaluate(() => { const k = Object.keys(localStorage).find((k) => /^forge:user:.*:sending$/.test(k)); return (k && localStorage.getItem(k)) ?? ""; });
  check("torn: and it goes on waiting for the account", (await notesOf()).includes(torn.info.world), await notesOf());
  await t.press("fg-as", "Torn away");
  said = await until(t.said, (s) => /Saved to your account · Torn away/.test(s), 60000);
  check("torn: Save As sends it", /Saved to your account · Torn away/.test(said), said);
  await ctx.close();
  // A browser whose large store doesn't open. A world from before stands in the small one; of another only the note is here
  // that it has to be sent, and its drawing can't be read. A third was saved just before the page was loaded again.
  kept.late = undefined;
  const closed = await visitor(true, true), small = await lastingWorld("Small"), unsent = await lastingWorld("Unsent"), sent = await lastingWorld("Waited"), mine = "forge:user:" + kept.db.get(event).pubkey + ":";
  const rows = [small, unsent, sent].map((w) => ({ ...w.info, root: w === unsent ? "ab".repeat(32) : w.info.root }));
  await closed.side.evaluate(({ mine, rows, text }) => {
    localStorage.setItem(mine + "library", JSON.stringify({ format: "forge-library/1", rows }));
    localStorage.setItem(mine + rows[0].root, text);
    localStorage.setItem(mine + "sending", JSON.stringify([rows[1], rows[2]].map((info) => ({ info, over: [], ids: [] }))));
  }, { mine, rows, text: worldText(small.version) });
  const u = await forge(closed.ctx), notes = () => u.page.evaluate((k) => localStorage.getItem(k) ?? "", mine + "sending");
  said = await until(u.said, (s) => /Unsent isn't in your account yet/.test(s), 40000);
  check("closed: a save that waits isn't forgotten because it can't be read", /Unsent isn't in your account yet/.test(said) && (await notes()).includes(unsent.info.world), { said, notes: await notes() });
  const arrived = await until(() => kept.read("fg-h-" + sent.info.world)?.data, (d) => !!d, 40000);
  check("closed: one that can be read goes on to the account after a reload", !!arrived && !(await notes()).includes(sent.info.world), await notes());
  await u.open("Small");
  check("closed: a world in the small store opens", (await until(u.root, (r) => r === small.info.root)) === small.info.root, await u.said());
  // The menu's line goes on about the save that waits: this one is a message on the page.
  const seen = await until(() => u.page.getByText(/Opened Small/).first().innerText().catch(() => ""), (s) => !!s, 5000);
  check("closed: and nothing is said of names it never had", /Opened Small\s*$/.test(seen), seen);
  if (shots) await u.page.screenshot({ path: join(shots, "lasting-closed.png") });
  await u.press("fg-save");
  said = await until(u.said, (s) => /Saved to your account · Small/.test(s), 40000);
  check("closed: and it can be saved, to the account too", /Saved to your account · Small/.test(said), said);
  await closed.ctx.close();
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("FAIL", e?.stack ?? e); }
await browser.close();
console.log(bad ? bad + " failed" : "all good");
process.exit(bad ? 1 : 0);
