// My Worlds with a disposable account: delete, bring back, and look for missing worlds, on two browsers. No outside network.
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { packIndex, unpackShelf } from "../sites/forge/src/library.ts";

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
async function open(viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname === "/" ? "/index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(origin + "/");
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
      await panel.getByText("Account save confirmed · " + name).first().waitFor();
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
  await a.says("Deleted Old mill · Deleted worlds can bring it back");
  assert.equal(await a.button(/^Old mill ·/).count(), 0);
  await a.shot("deleted");
  console.log("a world is deleted after one question, and can be kept at that question");

  // A phone that has never seen this account.
  const b = await open({ width: 390, height: 844 });
  await b.button(/^Harbour ·/).waitFor();
  assert.equal(await b.button(/^Old mill ·/).count(), 0);
  await b.button("Deleted worlds · 1").click();
  await b.shot("bin-phone");
  await b.button(/^Old mill · deleted/).click();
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
  await a.panel.getByText("Saved on this device · Still sending it to your account").first().waitFor({ timeout: 60000 });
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
  assert.deepEqual(errors, []);
  console.log("forge worlds: all checks passed");
} finally {
  await browser.close();
}
