// Real Forge builds and controls, isolated local HTTP and relay stand-ins.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT, SEALED, siteRules, fulfill } from "./lib.mjs";
import { chromium } from "playwright-core";

const dist = join(ROOT, "sites/forge/dist");
const catalog = JSON.parse(readFileSync(join(ROOT, "sites/forge/door/catalog.json")));
const headset = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const origin = "https://forge.test";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const errors = [];
async function profile(mode) {
  const ctx = await browser.newContext(
    mode === "mobile"
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1180, height: 740 } },
  );
  if (mode === "xr")
    await ctx.addInitScript(
      headset +
        "; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });",
    );
  await ctx.routeWebSocket(/^wss?:/, (ws) =>
    ws.onMessage((m) => {
      const msg = JSON.parse(String(m));
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin === "https://portal.bitblocks.network" && u.pathname.startsWith("/go/"))
      return fulfill(route, { status: 200, contentType: "text/html", body: "Airlock" });
    if (u.origin !== origin) return route.abort();
    const path = u.pathname === "/" || catalog.some((r) => "/" + r.slug === u.pathname) ? "/index.html" : u.pathname;
    const file = normalize(join(dist, path));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const types = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".json": "application/json",
      ".png": "image/png",
      ".webp": "image/webp",
      ".glb": "model/gltf-binary",
      ".ogg": "audio/ogg",
      ".svg": "image/svg+xml",
    };
    return fulfill(route, {
      status: 200,
      headers: siteRules(dist)(u.pathname),
      contentType: types[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
  const page = await ctx.newPage();
  const voiceFiles = [];
  page.on("request", (r) => {
    if (r.url().includes("/chimera/")) voiceFiles.push(r.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(18000);
  const load = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"]);
  };
  const hud = page.locator("nswp-hud");
  const tools = page.getByLabel("Forge workspace");
  try {
    await load("/?example=woodland-dive");
    const runtime = page.locator('aside[aria-label="Game HUD"]');
    const run = async (id, text) =>
      assert.ok(await page.evaluate(([id, text]) => window.__nswpTest.controls.run(id, text), [id, text]), id);
    const inspector = page.getByLabel("Forge inspector");
    assert.equal(await runtime.count(), 0);
    const role = (id) => inspector.locator('[data-id="' + id + '"]').first();
    const shot = (name) => page.screenshot({ path: "/tmp/forge-hud-" + mode + "-" + name + ".png" });
    if (mode !== "xr") {
      await tools.getByRole("button", { name: "HUD", exact: true }).click();
      await runtime.getByText("Oxygen").waitFor();
      await shot("preview");
      const sample = inspector.getByRole("slider");
      await sample.fill("77");
      await runtime.getByText("77%", { exact: true }).first().waitFor();
      await role("fg-hud-keep").click();
      await role("fg-hud-off").click();
      await runtime.waitFor({ state: "detached" });
      await role("fg-hud-recall").click();
      await role("fg-hud-mix").click();
      await runtime.getByText("Oxygen").waitFor();
      if (mode === "desk") {
        const box = await runtime.boundingBox();
        const meter = runtime.getByRole("meter", { name: "Oxygen" });
        await meter.hover();
        await page.mouse.down();
        await page.mouse.move(box.x + 45, box.y + 44, { steps: 5 });
        await page.mouse.up();
        await page.waitForFunction(
          () =>
            window.__forge.recipe().studio.game.pieces[2].slot === "top left" && window.__nswpTest.state.forge.ready,
        );
        await run("forge-undo");
        await page.waitForFunction(
          () =>
            window.__forge.recipe().studio.game.pieces[2].slot === "top right" && window.__nswpTest.state.forge.ready,
        );
        await role("fg-hud-back").click();
      }
      assert.equal(voiceFiles.length, 0);
      await role("fg-hud-radio").click();
      await role("fg-hud-radio-masculine").click();
      await page.waitForFunction(() => window.__forge.recipe().studio.ranger.voice.pitch === 117);
      await role("fg-hud-radio-up").click();
      await page.waitForFunction(() => window.__forge.recipe().studio.ranger.voice.pitch === 122);
      if (mode === "desk") {
        await run("fg-hud-radio-line", "Listen for the water.");
        await page.waitForFunction(() => window.__forge.recipe().studio.ranger.greeting === "Listen for the water.");
        await run("forge-undo");
        await page.waitForFunction(() => window.__forge.recipe().studio.ranger.greeting.startsWith("Welcome"));
      }
      await role("fg-hud-radio-listen").click();
      await page.waitForFunction(() => window.__nswpTest.state["forge-speech"]?.status === "played");
      console.log(mode, "cold", await page.evaluate(() => window.__nswpTest.state["forge-speech"]));
      await page.evaluate(() => {
        delete window.__nswpTest.state["forge-speech"];
      });
      await role("fg-hud-radio-listen").click();
      await page.waitForFunction(() => window.__nswpTest.state["forge-speech"]?.status === "played");
      console.log(mode, "warm", await page.evaluate(() => window.__nswpTest.state["forge-speech"]));
      assert.equal(voiceFiles.filter((url) => url.endsWith(".wasm")).length, 1);
      await page.evaluate(() => {
        window.__nswpTest.sounds.setLevels({ voices: 0 });
      });
      await role("fg-hud-radio-listen").click();
      await page.waitForFunction(() => window.__nswpTest.state["forge-speech"]?.status === "silent");
      await page.evaluate(() => window.__nswpTest.sounds.setLevels({ voices: 1 }));
      await role("fg-hud-radio-back").click();
      await role("fg-hud-other").click();
      await role("fg-hud-style").click();
      await page.waitForFunction(
        () => window.__forge.recipe().studio.game.pieces[2].style === "honey" && window.__nswpTest.state.forge.ready,
      );
      await run("forge-undo");
      await page.waitForFunction(
        () => window.__forge.recipe().studio.game.pieces[2].style === "ice" && window.__nswpTest.state.forge.ready,
      );
      await role("fg-explore").click();
    } else await run("fg-explore");
    await page.waitForFunction(() => window.__nswpTest.controls.worldTile?.tabs.includes("game"));
    await runtime.getByText("Health").waitFor();
    assert.ok(!(await runtime.getByText("Oxygen").isVisible()));
    await shot("play");
    await runtime.getByText("Field journal").click();
    await page.waitForFunction(() => window.__nswpTest.hud.open && window.__nswpTest.controls.menuOf === "world");
    await runtime.waitFor({ state: "hidden" });
    await hud.getByText("Toggle trail marker", { exact: true }).first().click();
    await hud.getByText("Find the station", { exact: true }).first().click();
    await hud
      .getByText(/Air station ·/)
      .first()
      .waitFor();
    await run("game-chart");
    await page.waitForFunction(() =>
      window.__nswpTest.controls
        .view()
        .sections.find((s) => s.id === "game")
        .items.some((i) => i.id === "game-chart" && i.label.includes("2×")),
    );
    await run("game-back");
    await run("game-menu");
    await hud.getByText("My supplies", { exact: true }).first().click();
    await hud
      .getByText(/3 filters/)
      .first()
      .waitFor();
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "view"));
    await page.waitForFunction(() => window.__nswpTest.controls.menuOf === "kit");
    assert.ok(!(await runtime.isVisible()));
    if (mode === "xr") {
      await hud
        .getByRole("button", { name: /Enter VR/ })
        .first()
        .click();
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await page.evaluate(() => {
        window.__xr.position.set(0, 1.6, 0);
        const left = window.__xr.controllers.left;
        window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
        left.position.set(-0.06, 1.3, -0.32);
        left.quaternion.set(0, 0, 0.707, 0.707);
        window.__nswpTest.console.setOpen(false);
      });
      await page.waitForFunction(() => window.__nswpTest.console.group.getObjectByName("game-wrist")?.visible);
      const idle = () =>
        page.evaluate(() => window.__nswpTest.console.group.getObjectByName("game-wrist").material.map.version);
      const version = await idle();
      await page.waitForTimeout(600);
      assert.equal(await idle(), version);
      await page.evaluate(() => window.__nswpTest.controls.signal("show:game"));
      await page.waitForFunction(
        () =>
          window.__nswpTest.console.section === "game" &&
          !window.__nswpTest.console.group.getObjectByName("game-wrist").visible,
      );
      assert.ok(!(await runtime.isVisible()));
      await run("fg-explore");
      await run("fg-tab-hud");
      await run("fg-hud-radio");
      await page.evaluate(() => {
        delete window.__nswpTest.state["forge-speech"];
      });
      await run("fg-hud-radio-listen");
      await page.waitForFunction(
        () =>
          window.__nswpTest.state["forge-speech"]?.status === "played" && window.__nswpTest.state.xr === "presenting",
      );
      console.log("XR preview", await page.evaluate(() => window.__nswpTest.state["forge-speech"]));
      await run("fg-hud-radio-back");
      await page.waitForFunction(() => !window.__nswpTest.sounds.heldBackBy.includes("character"));
    } else {
      await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
      await runtime.waitFor({ state: "visible" });
      if (mode === "desk") {
        await page.keyboard.down("w");
        try {
          await runtime.getByText("Oxygen").waitFor({ timeout: 8000 });
        } finally {
          await page.keyboard.up("w");
        }
        await page.waitForTimeout(850);
        await shot("dive");
        await page.keyboard.down("s");
        try {
          await page.waitForFunction(() => window.__nswpTest.where()[1] >= 3.4, undefined, { timeout: 8000 });
        } finally {
          await page.keyboard.up("s");
        }
        await runtime.getByText("Oxygen").waitFor({ state: "hidden" });
        await page.evaluate(() => {
          delete window.__nswpTest.state["forge-speech"];
        });
        await runtime.getByText("Refill air").click();
        await run("game-recipe");
        await page.waitForFunction(
          () =>
            window.__nswpTest.state["forge-speech"]?.mode === "radio" &&
            window.__nswpTest.state["forge-speech"].status === "played",
        );
        await hud
          .getByText(/2 filters/)
          .first()
          .waitFor();
        await run("game-recipe");
        await hud
          .getByText(/2 filters/)
          .first()
          .waitFor();
        await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
      }
      await run("fg-explore");
      await runtime.waitFor({ state: "detached" });
      if (mode === "desk") {
        await ctx.route("**/chimera/*/chimera.wasm", (route) => route.abort());
        await load("/?example=woodland-dive");
        await tools.getByRole("button", { name: "HUD", exact: true }).click();
        await role("fg-hud-radio").click();
        await role("fg-hud-radio-listen").click();
        await page.waitForFunction(() => window.__nswpTest.state["forge-speech"]?.status === "unavailable");
        await role("fg-explore").click();
        await runtime.getByText("Health").waitFor();
      }
      const count = voiceFiles.length;
      await load("/?recipe=/woodland.json");
      await run("fg-explore");
      await page.waitForFunction(() => window.__nswpTest.state.forge.exploring);
      assert.equal(await runtime.count(), 0);
      assert.equal(voiceFiles.length, count);
    }
    console.log(mode, "game HUD checks passed");
  } catch (e) {
    await page.screenshot({ path: "/tmp/forge-hud-error.png" });
    console.error(
      mode,
      page.url(),
      errors,
      await page.evaluate(() => [
        window.__nswpTest?.state.xr,
        window.__nswpTest?.where?.(),
        window.__nswpTest?.controls.view().presence,
      ]),
    );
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
