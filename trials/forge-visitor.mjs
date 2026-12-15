// Real Forge builds and controls, isolated local HTTP and relay stand-ins.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT, SEALED, siteRules, fulfill } from "./lib.mjs";
import { buildArrivalUrl, parseAirlockFragment } from "@nswp/core";
import { chromium } from "playwright-core";

const dist = join(ROOT, "sites/forge/dist");
const catalog = JSON.parse(readFileSync(join(ROOT, "sites/forge/door/catalog.json")));
const headset = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const origin = "https://forge.test";
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
async function profile(mode) {
  const ctx = await browser.newContext(mode === "mobile"
    ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    : { viewport: { width: 1180, height: 740 } });
  if (mode === "xr") await ctx.addInitScript(headset +
    "; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });");
  await ctx.routeWebSocket(/^wss?:/, ws => ws.onMessage(m => {
    const msg = JSON.parse(String(m));
    if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE",msg[1]]));
  }));
  await ctx.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin === "https://portal.bitblocks.network" && u.pathname.startsWith("/go/"))
      return fulfill(route, { status: 200, contentType: "text/html", body: "Airlock" });
    if (u.origin !== origin) return route.abort();
    const path = u.pathname === "/" || catalog.some(r => "/" + r.slug === u.pathname) ? "/index.html" : u.pathname;
    const file = normalize(join(dist, path));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const types = { ".html":"text/html", ".js":"text/javascript", ".json":"application/json", ".png":"image/png",
      ".webp":"image/webp", ".glb":"model/gltf-binary", ".ogg":"audio/ogg", ".svg":"image/svg+xml" };
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(18000);
  const load = async path => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"]);
  };
  const hud = page.locator("nswp-hud");
  const tools = page.getByLabel("Forge workspace");
  const panel = page.getByLabel("Forge worlds", { exact: true });
  try {
    for (const row of mode === "desk" ? catalog : catalog.slice(0, 1)) {
      await load("/" + row.slug);
      await page.keyboard.press("F2");
      const view = await page.evaluate(() => {
        const t = window.__nswpTest, v = t.controls.view();
        return [v.presence, v.playing, v.world, t.state.forge.exploring, t.state.forge.root,
          v.sections.some(s => s.id === "travel" && s.items.some(i => i.id === "open-in-forge")),
          v.sections.some(s => s.id.startsWith("forge") || s.id === "my-worlds")];
      });
      assert.deepEqual(view, ["full", false, null, false, row.root, true, false]);
      assert.equal(await tools.count() + await panel.count(), 0);
      await hud.locator(".bar").first().waitFor({ state: "visible" });
      if (mode === "xr") {
        await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
        await hud.getByRole("button", { name: /Enter VR/ }).first().click();
        await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
        await page.evaluate(() => {
          window.__xr.position.set(0, 1.6, 0);
          for (const c of Object.values(window.__xr.controllers)) c.position.y = .6;
          window.__nswpTest.console.setOpen(true);
        });
        await page.waitForFunction(() => ["sheet", "bar"].every(n => window.__nswpTest.console.group.getObjectByName(n)?.visible));
        await page.evaluate(() => window.__nswpTest.console.setOpen(false));
      }
      if (mode !== "mobile") {
        const before = await page.evaluate(() => window.__nswpTest.where());
        if (mode === "xr") await page.evaluate(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -.95));
        else await page.keyboard.down("w");
        await page.waitForFunction(([x,z]) => {
          const [px,pz] = window.__nswpTest.where();
          return Math.hypot(px-x,pz-z) > .28;
        }, before, { timeout: 5000 });
        if (mode === "xr") await page.evaluate(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
        else await page.keyboard.up("w");
      }
      assert.equal(await page.evaluate(() => localStorage.getItem("forge:last")), null);
      console.log(mode, row.slug, "kit HUD, no workspace", mode === "mobile" ? "" : "and movement");
    }
    if (mode === "xr") return;
    await load("/woodland");
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "travel"));
    await hud.getByRole("button", { name: /Open in the Forge/ }).first().click();
    const travel = async url => {
      await page.waitForURL("https://portal.bitblocks.network/go/**");
      const query = new URLSearchParams(new URL(page.url()).hash.slice(1));
      assert.equal(query.get("ask"), "1");
      assert.equal(query.get("url"), "https://forge.bitblocks.network" + url);
      return parseAirlockFragment(new URL(page.url()).hash);
    };
    const request = await travel("/");
    assert.equal(request.naddr.identifier, "forge");
    assert.equal(request.entryPoint, "edit-woodland");
    await load(buildArrivalUrl(origin + "/", { entry: request.entryPoint }).slice(origin.length));
    assert.equal(await page.evaluate(() => window.__nswpTest.state.forge.root), catalog[0].root);
    assert.equal(await hud.locator(".bar").first().isVisible(), false);
    await tools.getByRole("button", { name: "Worlds", exact: true }).click();
    await panel.getByText("Share current landscape publicly…").click();
    await panel.getByText("Sign in to review your post.").waitFor();
    assert.equal(await panel.getByText("Publish public Nostr post").count(), 0);
    await panel.getByText("Back to My Worlds").click();
    await panel.getByText("Visitor settings", { exact: true }).click();
    await panel.getByText("Portable items · On").click();
    await panel.getByText("Portable items · Off").waitFor();
    await page.waitForFunction(() => window.__forge.recipe().studio.visitors.items === "none");
    assert.equal(await page.evaluate(() => window.__nswpTest.hud.open), false);
    await panel.getByText("Official worlds", { exact: true }).click();
    await panel.getByRole("button", { name: /^Woodland/ }).first().click();
    await panel.getByText("Travel here", { exact: true }).click();
    assert.equal((await travel("/woodland")).naddr.identifier, "forge-woodland");
    console.log(mode, "editor handoff, settings and confirmed return to Woodland");
  } catch (e) {
    console.error(mode, page.url(), errors, await page.evaluate(() => [window.__nswpTest?.state.xr, window.__nswpTest?.where?.(), window.__nswpTest?.controls.view().presence]));
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  for (const mode of ["xr", "desk", "mobile"]) await profile(mode);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
