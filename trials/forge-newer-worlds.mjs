// An older Forge meets worlds a newer one saved: same account, same browser. It must leave alone what it can't read.
//   OLD=<dist> NEW=<dist> node --import tsx trials/forge-newer-worlds.mjs     About a minute. No outside network.
//   OLD_READS=<its FORMAT in voxel/recipe.ts>: the old Forge reads world formats up to that one, 31 when left out.
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, SOFTWARE, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { packIndex, unpackShelf } from "../sites/forge/src/library.ts";
import { newRecipe, normalize as checked, recipeText, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { original } from "../sites/forge/src/catalog.ts";
import { pressTool } from "./forge-tools.mjs";

const dists = { old: resolve(process.env.OLD), new: resolve(process.env.NEW) }, origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const plants = (kind) => [0, 1, 2].map((i) => ({ kind, x: i * 4000, z: 6000, scale: 100, seed: i + 1, trunk: 0 }));
const world = (studio, edits = []) => checked({ ...newRecipe(1), edits, studio: { blocks: [], lights: [], sky: 0x88aacc, fill: 100, sun: 300, azimuth: 40, elevation: 50, surface: "gray", ...studio } });
const oldReads = Number(process.env.OLD_READS ?? 31);
const worlds = {
  Oaks: world({ plants: plants("oak") }), Palms: world({ plants: plants("coconut") }),
  // A lake with a river out of it that opens at its mouth, a stroke beside it that keeps them joined, and rolling waves chosen.
  Surf: world({ surface: "natural", paint: { ...original, waterFX: { surf: 60 } }, marks: [{ kind: "pond", natural: true, after: 0, points: [[0, -8000, 3935]], radius: 6000, depth: 1200 },
    { kind: "river", natural: true, after: 0, radius: 1800, depth: 500, joins: true, points: [[0, -2000, 3900], [0, 8000, 3900], [0, 16000, 3600]] }] },
    [{ id: 1, op: "dig", radiusMm: 3000, pointsMm: [[-500, 3935, -1000], [500, 3935, -1000]], joins: true, profile: { curve: "round", core: 20, height: 700, noise: 0, scale: 8000 } }]),
  // A wood saved as a rule: which plants, how thick, from which number to grow it.
  // For an old Forge that reads those, a house of two floors stands in under the same name.
  Grove: oldReads > 20 ? world({ blocks: [{ type: "room", finish: "gray", x: 0, y: 0, z: 0, w: 8500, h: 3500, d: 6500, thickness: 200,
    doorHeight: 3000, roof: true, trim: true, profile: "timber", windows: true, floors: { above: "+Z" } }] }) : world({ surface: "natural", marks: [{ kind: "forest", radius: 9000, scale: 90, fringe: 40, points: [[-6000, -4000, 0], [6000, 4000, 0]],
    sow: { v: 1, seed: 90713, plants: [["treefern", 25], ["banana", 25], ["coconut", 15], ["swordfern", 40]] } }] }),
  Draft: world({ plants: plants("bamboo") }),
};
assert.deepEqual(Object.values(worlds).map((r) => r.format ?? 0), [0, 13, 17, oldReads > 20 ? 34 : 21, 13]);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml" };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : SOFTWARE)] });
const errors = [], bad = [];
const check = (what, ok, more = "") => { console.log(ok ? "ok  " : "FAIL", what, ok ? "" : more); if (!ok) bad.push(what); };
async function person() {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 } });
  let dist;
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const made = /^\/made-(\w+)\.json$/.exec(u.pathname);
    if (made) return fulfill(route, { status: 200, contentType: "application/json", body: JSON.stringify(worlds[made[1]]) });
    const file = normalize(join(dist, u.pathname === "/" ? "/index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message)); page.setDefaultTimeout(25000);
  const panel = page.getByLabel("Forge worlds", { exact: true });
  const button = (name) => panel.getByRole("button", { name, exact: typeof name === "string" });
  const me = {
    page, button, close: () => ctx.close(),
    async go(which, path = "/") {
      dist = dists[which]; await page.goto(origin + path, { timeout: 45000, waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 60000 });
      const start = page.getByRole("button", { name: "Start creating", exact: true }); if (await start.isVisible()) await start.click();
      await page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click(); await panel.locator("[data-id=fg-refresh]").waitFor({state:"attached"});
    },
    // The panel's line, once it has settled.
    note: () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").note),
    async after(act) { await act(); let last, same = 0; for (let i = 0; i < 80 && same < 6; i++) { await page.waitForTimeout(150); const n = await me.note(); if (n === last && !/…$|Saving to your account/.test(n)) same++; else { same = 0; last = n; } } return last; },
    async saveAs(name) { await panel.getByLabel("Save as", { exact: true }).fill(name); return me.after(() => button("Apply Save as").click()); },
    async open(name) { return me.after(async () => { await button(new RegExp("^" + name + " ·")).click(); await button("Open world").click(); }); },
    has: async (...names) => { for (const n of names) if (!(await button(new RegExp("^" + n + " ·")).count())) return false; return true; },
    root: () => page.evaluate(() => window.__nswpTest.state.forge.root),
    shot: (name) => shots && page.screenshot({ path: join(shots, name + ".png") }),
  };
  return me;
}
/** What the old Forge can read: a world it can't must be refused in words, one it can must open whole. */
// What a finished save says: the Forge before 24 December 2026, and the ones after.
const saved = /confirmed|Saved to your account/;
// Delete asks once more: "Delete world" in the older Forge, "Delete Mill" since.
const sure = /^Delete (world|Mill|Surf)$/;
const list = async () => (await unpackShelf(kept.read("forge-library-v1").data)), newer = /newer Forge: world format (1[34789]|21|34)/;
const roots = {};
try {
  const a = await person();
  for (const name of ["Oaks", "Palms", "Surf", "Grove"]) { await a.go("new", "/?recipe=/made-" + name + ".json"); check("the new Forge saves " + name, saved.test(await a.saveAs(name)), await a.note()); roots[name] = await a.root(); }
  // 1. The old Forge on another device, then on the same one.
  const b = await person();
  for (const [who, p] of [["another device", b], ["the same browser", a]]) {
    await p.go("old"); await p.button(/^Oaks ·/).waitFor(); check("1. old, " + who + ": all four are listed", await p.has("Oaks", "Palms", "Surf", "Grove"));
    for (const name of ["Palms", "Surf", "Grove"]) { const n = await p.open(name); const reads = (worlds[name].format ?? 0) <= oldReads; check("1. old, " + who + ": " + name + (reads ? " opens whole" : " is refused in words"), reads ? new RegExp("^Opened " + name).test(n) && (await p.root()) === roots[name] : newer.test(n), n); await p.go("old"); await p.button(/^Oaks ·/).waitFor(); }
    const n = await p.open("Oaks"); check("1. old, " + who + ": Oaks opens", /^Opened Oaks/.test(n), n);
  }
  await b.shot("old-list");
  // 2. It saves, deletes and brings back; the newer ones must come through whole.
  await b.go("old", "/?recipe=/made-Oaks.json"); check("2. old saves another world", saved.test(await b.saveAs("Mill")), await b.note());
  await b.after(async () => { await b.button(/^Mill ·/).click(); await b.button("Delete world…").click(); await b.button(sure).click(); });
  check("2. old deletes it", !(await b.has("Mill")), await b.note());
  await b.after(async () => { await b.button(/^Deleted worlds · /).click(); await b.button(/^Mill · deleted/).click(); }); check("2. and brings it back", await b.has("Mill"), await b.note());
  // My Worlds shows four rows a page: the fifth goes again.
  await b.after(async () => { await b.button(/^Mill ·/).click(); await b.button("Delete world…").click(); await b.button(sure).click(); });
  // Deleting a world it can't read, and bringing that back.
  await b.after(async () => { await b.button(/^Surf ·/).click(); await b.button("Delete world…").click(); await b.button(sure).click(); }); check("2. old deletes Surf unread", !(await b.has("Surf")), await b.note());
  await b.after(async () => { if (!(await b.button(/^Surf · deleted/).count())) await b.button(/^Deleted worlds · /).click(); await b.button(/^Surf · deleted/).click(); }); check("2. and brings Surf back", await b.has("Surf"), await b.note());
  const again = async (when, people) => { for (const p of people ?? [a, await person()]) for (const name of ["Palms", "Surf", "Grove"]) { await p.go("new"); await p.button(/^Palms ·/).waitFor(); const n = await p.open(name); check(when + " new: " + name + " opens whole", new RegExp("^Opened " + name).test(n) && (await p.root()) === roots[name], n); if (p !== a && name === "Grove") await p.close(); } };
  await again("2.");
  await a.close(); await b.close();
  // 3. The account's list loses one it can't read. The old Forge looks for missing worlds.
  const l = await list(); kept.write("forge-library-v1", await packIndex(l.rows.filter((r) => r.name !== "Palms"), l.marks));
  const c = await person(); await c.go("old"); await c.button(/^Oaks ·/).waitFor(); check("3. Palms is gone from the list", !(await c.has("Palms")));
  const looked = await c.after(() => c.button("Look for missing worlds").click()); console.log("     the old Forge says:", looked); await c.shot("old-look");
  const after = await list(); check("3. nothing was marked as deleted", !after.marks.some((m) => m.name !== null && /Palms|Surf/.test(m.name)), JSON.stringify(after.marks));
  const row = after.rows.find((r) => r.name === "Palms"); check("3. it is left alone, or put back right", !row || row.root === roots.Palms, JSON.stringify(row));
  await c.close(); const d = await person(); await d.go("new"); await d.button(/^Oaks ·/).waitFor(); if (!(await d.has("Palms"))) console.log("     the new Forge says:", await d.after(() => d.button("Look for missing worlds").click())); check("3. the new Forge finds Palms", await d.has("Palms"));
  await d.close(); await again("3.", [await person()]);
  // 4. A draft nobody saved, met by the old Forge in the same browser, which then draws over the same place.
  const e = await person(), store = () => e.page.evaluate(() => ({ ...localStorage }));
  const draw = async () => { // one real stroke in the middle of the map
    await e.page.getByLabel("Forge worlds", { exact: true }).getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
    await pressTool(e.page.getByLabel("Forge workspace"), "Dig"); await e.page.mouse.move(600, 520); await e.page.mouse.down(); await e.page.mouse.move(660, 540, { steps: 6 }); await e.page.mouse.up(); await e.page.waitForTimeout(3000); };
  await e.go("new", "/?recipe=/made-Draft.json"); await draw();
  // Someone signed in draws into their own drawer on the device, not the guest's.
  const was = await store(), mine = Object.keys(was).find((k) => /^forge:user:[0-9a-f]{64}:last$/.test(k))?.slice(0, -4) ?? "forge:", draft = was[mine + "last"], body = was[mine + draft];
  check("4. the new Forge keeps the draft on the device", !!body && JSON.parse(body).format === 13 && JSON.parse(body).edits.length === 1, String(draft));
  await e.go("old", "/?resume=1"); console.log("     the old Forge, asked to resume:", await e.page.evaluate(() => document.body.innerText.match(/[^\n]*(newer Forge|verify the world)[^\n]*/)?.[0] ?? "says nothing on the page"), "|", await e.note()); await e.shot("old-draft");
  let now = await store(); check("4. resuming with the old one changes nothing", now[mine + "last"] === draft && now[mine + draft] === body);
  await e.go("old"); await draw(); now = await store();
  check("4. the old Forge really drew", now[mine + "last"] !== draft, "it didn't, so the next lines say nothing"); check("4. the draft itself is still there, unchanged", now[mine + draft] === body);
  await e.go("new"); await e.page.waitForTimeout(1500); now = await store();
  const rows = JSON.parse(now[mine + "library"] ?? '{"rows":[]}').rows; console.log("     the list on this device:", rows.map((r) => r.name + " " + r.root.slice(0, 8)).join(", "), "| the draft:", draft.slice(0, 8));
  if (oldReads >= 13) check("4. the old Forge put the draft in the list before drawing over it", rows.some((r) => r.root === draft));
  else {
    // The old one's drawing took its place as the last draft, so the list lacks it: it stands under "Not saved yet".
    check("4. no list has the draft", !rows.some((r) => r.root === draft));
    // A second one for Delete, in the larger store a full browser moves to (device.ts).
    const other = checked({ ...worlds.Draft, seed: 7 }), otherRoot = await stateRoot(other);
    const big = (k, v) => e.page.evaluate(([k, v]) => new Promise((done, no) => { const o = indexedDB.open("forge-device", 1); o.onerror = () => no(o.error); o.onsuccess = () => {
      const t = o.result.transaction("revisions", "readwrite"), s = t.objectStore("revisions"), r = v ? s.put(v, k) : s.get(k); t.oncomplete = () => { o.result.close(); done(r.result ?? null); }; t.onerror = () => no(t.error); }; }), [k, v]);
    // From that one start two went on their own ways: with five things in all, and with seven.
    const on = (n, from) => checked({ ...other, studio: { ...other.studio, plants: [...plants("bamboo"), ...Array.from({ length: n }, (_, i) => ({ ...plants("oak")[0], x: from + i * 2000, z: -6000, seed: from + i }))] } });
    const short = on(2, 100), long = on(4, 20000), shortRoot = await stateRoot(short), longRoot = await stateRoot(long);
    for (const [root, w] of [[otherRoot, other], [shortRoot, short], [longRoot, long], [roots.Palms, worlds.Palms]]) await big(mine + root, recipeText(w));
    await e.go("new");
    // Palms is saved in the account, and only its body lies here: it is no unsaved drawing.
    const loose = e.button(/^Not saved yet · 3$/); await loose.waitFor({ timeout: 15000 }).catch(() => {}); check("4. My Worlds says three drawings aren't saved yet", !!(await loose.count()), await e.page.evaluate(() => document.body.innerText.match(/Not saved yet[^\n]*/)?.[0] ?? "no such row"));
    await loose.click(); await e.shot("new-not-saved");
    const at = async (words) => (await e.page.getByLabel("Forge worlds", { exact: true }).getByRole("button", { name: /^Go on · / }).allTextContents()).findIndex((t) => t.includes(words));
    const ask = async (words) => e.button("Delete this drawing…").nth(await at(words)).click(), has = async (root) => !!(await big(mine + root));
    await ask("5 things"); check("4. Delete asks first", !!(await e.button("Delete drawing").count()) && await has(shortRoot)); await e.shot("new-delete-asks");
    await e.button("Keep it").click(); check("4. Keep it keeps it", await has(shortRoot));
    await ask("5 things"); await e.after(() => e.button("Delete drawing").click());
    check("4. Delete takes that drawing alone, not the one begun the same way, nor their beginning", !(await has(shortRoot)) && await has(longRoot) && await has(otherRoot) && (await store())[mine + draft] === body, await e.note());
    if (!(await e.button(/^Go on · /).count())) await e.button(/^Not saved yet · 2$/).click();
    await ask("7 things"); await e.after(() => e.button("Delete drawing").click());
    check("4. deleting the other then takes the beginning too", !(await has(longRoot)) && !(await has(otherRoot)) && await has(roots.Palms) && (await store())[mine + draft] === body, await e.note());
    if (!(await e.button(/^Go on · /).count())) await e.button(/^Not saved yet · 1$/).click();
    await e.after(() => e.button(/^Go on · 1 stroke/).click()); check("4. Go on opens it whole", (await e.root()) === draft, await e.note());
  }
  check("no page errors", !errors.length, errors.join(" ; "));
} catch (e) { console.log("STOPPED", String(e.stack).slice(0, 900)); bad.push("stopped"); } finally { await browser.close(); }
console.log(bad.length ? "bad: " + bad.length : "all good"); process.exitCode = bad.length ? 1 : 0;
