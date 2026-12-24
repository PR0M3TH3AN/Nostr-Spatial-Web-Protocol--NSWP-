// My Worlds with a disposable account: delete, bring back, and look for missing worlds, on two browsers. No outside network.
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { packIndex, unpackShelf } from "../sites/forge/src/library.ts";
import { newRecipe, normalize as recipeOf } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
/** As many tufts of grass as a world can hold, at places that don't pack. */
function largeWorld() {
  const recipe = newRecipe(7), s = (recipe.studio = studio());
  let n = 7919;
  const next = () => (n = (n * 48271) % 2147483647);
  s.plants = Array.from({ length: 16384 }, () => ({ kind: "grass", x: (next() % 60000) - 30000, z: (next() % 60000) - 30000, scale: 60 + (next() % 80) }));
  return JSON.stringify(recipeOf(recipe));
}
const large = Buffer.from(largeWorld());
async function open(viewport, at = "/") {
  const ctx = await browser.newContext({ viewport });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/large-world.json") return fulfill(route, { status: 200, headers: siteRules(dist)("/"), contentType: "application/json", body: large });
    const file = normalize(join(dist, u.pathname === "/" ? "/index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(origin + at);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 40000 });
  await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click();
  await page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  const panel = page.getByLabel("Forge worlds", { exact: true });
  const button = (name) => panel.getByRole("button", { name, exact: typeof name === "string" });
  return {
    page, panel, button,
    says: (text) => panel.getByText(text).first().waitFor(),
    async saveAs(name) {
      await panel.getByLabel("Save as", { exact: true }).fill(name);
      await panel.getByRole("button", { name: "Apply Save as", exact: true }).click();
      await panel.getByText("Saved to your account · " + name).first().waitFor();
    },
    shot: (name) => shots && page.screenshot({ path: join(shots, name + ".png") }),
  };
}
try {
  const a = await open({ width: 1180, height: 900 });
  await a.saveAs("Harbour");
  await a.saveAs("Old mill");
  await a.button(/^Old mill ·/).click();
  await a.shot("world");
  await a.button("Delete world…").click();
  await a.says(/Delete Old mill\? It leaves My Worlds on all your devices/);
  await a.shot("ask");
  await a.button("Keep it").click();
  await a.button("Delete world…").click();
  await a.button("Delete world").click();
  await a.says("Deleted Old mill · Deleted worlds can bring it back for 30 days");
  assert.equal(await a.button(/^Old mill ·/).count(), 0);
  await a.shot("deleted");
  console.log("a world is deleted after one question, and can be kept at that question");

  // A phone that has never seen this account.
  const b = await open({ width: 390, height: 844 });
  await b.button(/^Harbour ·/).waitFor();
  assert.equal(await b.button(/^Old mill ·/).count(), 0);
  await b.button("Deleted worlds · 1").click();
  await b.shot("bin-phone");
  await b.says(/^Old mill · deleted .* · 30 days left$/);
  await b.button("Bring back Old mill").click();
  await b.says("Old mill is back in My Worlds");
  await b.button(/^Old mill ·/).waitFor();
  console.log("another browser sees it deleted, and brings it back");

  await a.button("Refresh My Worlds").click();
  await a.button(/^Old mill ·/).waitFor();
  console.log("the first browser takes that up");

  // The account's list loses a world. A third browser has nothing of its own to fill it from.
  const list = await unpackShelf(kept.read("forge-library-v1").data);
  kept.write("forge-library-v1", await packIndex(list.rows.filter((r) => r.name !== "Harbour"), list.marks));
  const c = await open({ width: 1180, height: 900 });
  await c.button(/^Old mill ·/).waitFor();
  assert.equal(await c.button(/^Harbour ·/).count(), 0);
  await c.shot("short");
  await c.button("Look for missing worlds").click();
  await c.says("Put back Harbour.");
  await c.button(/^Harbour ·/).waitFor();
  await c.shot("found");
  await c.button("Look for missing worlds").click();
  await c.says(/Nothing is missing/);
  // Opening is slow here, so there is time to read how far it is, and to stop.
  kept.slow = 400;
  await c.button("Look for missing worlds").click();
  await c.says(/^Looked at \d+ saves?…$/);
  await c.shot("looking");
  await c.button("Stop looking").click();
  await c.says(/^Stopped after \d+ saves?\. Nothing missing so far\. Keep looking goes on from here\.$/);
  kept.slow = 0;
  await c.shot("stopped");
  await c.button("Keep looking").click();
  await c.says(/^Nothing is missing/);
  console.log("a look says how far it is, can be stopped, and goes on from there");
  await c.button(/^Harbour ·/).click();
  await c.button("Open world").click();
  await c.page.waitForFunction(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").note.startsWith("Opened Harbour"));
  console.log("a lost world is found, listed again, and opens");

  // The list of worlds isn't taken, and the page is closed in the middle: the next visit goes on by itself.
  let lost = 0;
  kept.lose = (slot) => slot === "forge-library-v1" && ++lost > 0;
  await a.panel.getByLabel("Save as", { exact: true }).fill("Lighthouse");
  await a.panel.getByRole("button", { name: "Apply Save as", exact: true }).click();
  await a.panel.getByText("Safe on this device. Still sending Lighthouse to your account.").first().waitFor({ timeout: 60000 });
  await a.shot("unfinished");
  assert.ok(lost > 1, "it was sent once only");
  const pieces = () => [...kept.db.values()].filter((e) => e.kind === 37304).length, before = pieces();
  await a.page.reload();
  await a.page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 40000 });
  kept.lose = undefined;
  const listed = () => unpackShelf(kept.read("forge-library-v1").data).then((l) => l.rows.some((r) => r.name === "Lighthouse"));
  for (const end = Date.now() + 60000; !await listed(); await a.page.waitForTimeout(250)) assert.ok(Date.now() < end, "the next visit didn't finish the save");
  assert.equal(pieces(), before + 1, "more was written than the list");
  console.log("a save cut off in the middle is finished on the next visit, and only what was missing is written");

  // A large world goes in more pieces than an account took before, and building goes on meanwhile.
  const d = await open({ width: 1180, height: 900 }, "/?recipe=/large-world.json");
  kept.slow = 1200;
  await d.panel.getByLabel("Save as", { exact: true }).fill("Meadow");
  await d.panel.getByRole("button", { name: "Apply Save as", exact: true }).click();
  await d.says(/^Safe on this device\. Saving to your account: 2 of \d+\./);
  await d.shot("large-going");
  const root = () => d.page.evaluate(() => window.__nswpTest.state.forge.root), first = await root();
  const note = (words) => d.page.waitForFunction((w) => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note?.includes(w), words, { polling: 50 });
  await d.page.evaluate(() => window.__nswpTest.controls.run("fg-tab-lighting"));
  await d.page.waitForFunction(() => window.__nswpTest.controls.run("fg-sky", "#102030"), null, { polling: 100 });
  await d.page.waitForFunction((was) => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.root !== was, first);
  const second = await root();
  // Still on its way, so the next one waits behind it.
  await note("Saving to your account: ");
  await d.page.evaluate(() => window.__nswpTest.controls.run("fg-save"));
  await note("Safe on this device");
  const versions = () => unpackShelf(kept.read("forge-library-v1").data).then((l) => l.rows.filter((r) => r.name === "Meadow").map((r) => r.root));
  for (const end = Date.now() + 60000; (await versions()).length < 2; await d.page.waitForTimeout(250)) assert.ok(Date.now() < end, "the save made meanwhile didn't follow: " + (await versions()).length);
  kept.slow = 0;
  assert.deepEqual((await versions()).sort(), [first, second].sort());
  await note("Saved to your account · Meadow");
  await d.shot("large-saved");
  const e = await open({ width: 390, height: 844 });
  await e.button(/^Meadow ·/).click();
  await e.button("Open world").click();
  await e.page.waitForFunction((r) => window.__nswpTest.state.forge.root === r, second, { timeout: 30000 });
  console.log("a large world is saved while building goes on, what was changed meanwhile follows, and another browser opens it");

  // Deleted for good. From here on the relays keep the newest save of each address only, as real ones do.
  kept.replaces = true;
  // Each page draws without a graphics chip here. The ones that are done make way.
  for (const done of [a, b, c, d, e]) await done.page.context().close();
  /** The pieces that aren't emptied. */
  const standing = () => [...kept.db.values()].filter((e) => e.kind === 37304 && e.content.length > 400 && kept.slotOf(e.id)?.startsWith("fg-v-")).map((e) => e.id).sort();
  const ready = (page) => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 40000 });
  /** Where a row stands, once it stands still: the list is drawn anew whenever something comes in. */
  async function still(page, row) {
    for (let last = "", end = Date.now() + 30000; ; await page.waitForTimeout(400)) {
      const box = await row.evaluate((el) => { el.scrollIntoView({ block: "center" }); const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height }; });
      if (JSON.stringify(box) === last) return box;
      assert.ok(Date.now() < end, "the list never stands still");
      last = JSON.stringify(box);
    }
  }
  /** The yes never stands where the press before it was, whichever world it is about, and that place is the way out. */
  async function places(g, name) {
    for (const n of [0, 1]) {
      const opener = g.button("Delete for good…").nth(n), yes = g.button(/^Delete (Old mill|Meadow) for good$/), signed = kept.db.size;
      const was = await still(g.page, opener);
      await opener.click();
      await yes.waitFor();
      const at = await yes.boundingBox(), out = await g.button("Keep it").last().boundingBox();
      assert.ok(at.y >= was.y + was.height || at.y + at.height <= was.y, name + ": the yes stands where the question was opened");
      assert.ok(Math.abs(out.y - was.y) < 3, name + ": the way out isn't where the question was opened: " + was.y + ", " + out.y);
      await g.shot("for-good-" + name + "-" + n);
      await g.page.mouse.click(was.x + was.width / 2, was.y + was.height / 2);
      await yes.waitFor({ state: "detached" });
      assert.equal(kept.db.size, signed);
    }
  }
  /** Which drawings this browser has. */
  const onDevice = (page) => page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open("forge-device", 1); q.onsuccess = () => r(q.result); });
    const keys = await new Promise((r) => { const q = db.transaction("revisions").objectStore("revisions").getAllKeys(); q.onsuccess = () => r(q.result); });
    db.close();
    return [...new Set([...keys, ...Object.keys(localStorage)].flatMap((k) => /^forge:user:[0-9a-f]{64}:([0-9a-f]{64})$/.exec(k)?.[1] ?? []))];
  });
  const roots = async (name) => (await unpackShelf(kept.read("forge-library-v1").data)).rows.filter((r) => r.name === name).map((r) => r.root);
  const g = await open({ width: 1180, height: 900 }), full = standing(), h = await open({ width: 390, height: 844 });
  const meadow = await roots("Meadow"), mill = await roots("Old mill");
  // Both have been opened on both devices, the mill last.
  for (const p of [g, h]) for (const world of ["Meadow", "Old mill"]) {
    if (!(await p.button(new RegExp("^" + world + " ·")).isVisible())) await p.page.evaluate(() => window.__nswpTest.controls.run("fg-back"));
    await p.button(new RegExp("^" + world + " ·")).click();
    await p.button("Open world").click();
    await p.page.waitForFunction((w) => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").note.startsWith("Opened " + w), world);
    await p.page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  }
  const has = async (page, some) => { const all = await onDevice(page); return some.filter((r) => all.includes(r)).length; };
  for (const p of [g, h]) assert.ok(await has(p.page, meadow) > 0 && await has(p.page, mill) > 0);
  for (const world of ["Old mill", "Meadow"]) {
    await g.button(new RegExp("^" + world + " ·")).click();
    await g.button("Delete world…").click();
    await g.button("Delete world").click();
    await g.says("Deleted " + world + " · Deleted worlds can bring it back for 30 days");
  }
  await g.button("Deleted worlds · 2").click();
  await places(g, "computer");
  await h.page.reload();
  await ready(h.page);
  if (!(await h.button("Deleted worlds · 2").isVisible())) await h.page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  await h.button("Deleted worlds · 2").click();
  await places(h, "phone");
  assert.deepEqual(standing(), full);
  // Closed in the middle: the next visit goes on by itself.
  kept.slow = 500;
  await g.button("Delete for good…").first().click();
  await g.says(/^Delete Meadow for good\? Its 2 versions leave your account on all your devices and free about .* That can't be undone/);
  await g.button("Delete Meadow for good").click();
  // Every answer takes half a second here, and it looks around well before it empties anything.
  await g.panel.getByText(/^Deleting Meadow for good: 1 of 2 versions\./).first().waitFor({ timeout: 60000 });
  await g.says("Meadow · being deleted for good");
  assert.equal(await g.button("Bring back Meadow").count(), 0);
  await g.shot("for-good-going");
  await g.page.reload();
  await ready(g.page);
  assert.ok(standing().length < full.length);
  kept.slow = 0;
  await g.page.waitForFunction(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note?.includes("Meadow is deleted for good"), null, { timeout: 90000 });
  const left = standing();
  assert.deepEqual([await has(g.page, meadow), await has(g.page, mill) > 0], [0, true], "this device keeps what was deleted for good, or forgot too much");
  // A phone that had the old list open: bringing it back is refused there, and the other deleted world still comes back.
  await h.button("Bring back Meadow").click();
  await h.says("This world was deleted for good.");
  await h.button("Bring back Old mill").click();
  await h.says("Old mill is back in My Worlds");
  // The other device hears of it at its next look.
  await h.page.reload();
  await ready(h.page);
  await h.page.waitForFunction(() => /account revisions/.test(window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note ?? ""), null, { timeout: 40000 });
  assert.deepEqual([await has(h.page, meadow), await has(h.page, mill) > 0], [0, true], "the other device keeps what was deleted for good, or forgot too much");
  const k = await open({ width: 1180, height: 900 });
  await k.button(/^Old mill ·/).waitFor();
  assert.equal(await k.button(/^Meadow ·/).count() + await k.button(/^Deleted worlds/).count(), 0);
  for (const world of ["Harbour", "Lighthouse", "Old mill"]) {
    await k.button(new RegExp("^" + world + " ·")).click();
    await k.button("Open world").click();
    await k.page.waitForFunction((w) => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").note.startsWith("Opened " + w), world);
    await k.page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  }
  assert.deepEqual(standing(), left);
  console.log("a world is deleted for good after its own question, goes on after a break, stays away, and the others open");
  assert.deepEqual(errors, []);
  console.log("forge worlds: all checks passed");
} finally {
  await browser.close();
}
