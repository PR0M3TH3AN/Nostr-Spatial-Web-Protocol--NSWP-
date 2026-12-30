import {reviewTrial} from "./forge-comments.mjs";
// Real Forge builds and controls, isolated local HTTP and relay stand-ins.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT, GRAPHICS, SEALED, SOFTWARE, siteRules, fulfill } from "./lib.mjs";
import { chromium } from "playwright-core";
import { reveal } from "./forge-tools.mjs";

const dist = join(ROOT, "sites/forge/dist");
const catalog = JSON.parse(readFileSync(join(ROOT, "sites/forge/door/catalog.json")));
const headset = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const privateTrial = process.argv.includes("--inbox") || process.argv.includes("--runner") ? await import("./forge-private.mjs") : null;
const origin = privateTrial ? "https://forge.bitblocks.network" : "https://forge.test";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : SOFTWARE)],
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
  if (!privateTrial) await ctx.routeWebSocket(/^wss?:/, (ws) =>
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
  if (privateTrial) await privateTrial.simulateAccount(ctx);
  // Stub recognition only. Real Chimera playback still runs in the worker.
  await ctx.addInitScript((local) => {
    window.__dictation = { starts: 0, cancelled: 0 };
    window.SpeechRecognition = class {
      static async available() {
        return local ? "available" : "unavailable";
      }
      start() {
        window.__dictation.starts++;
        window.__dictation.local = !!this.processLocally;
      }
      stop() {
        const result = [{ transcript: "Welcome to the grove." }];
        result.isFinal = true;
        this.onresult({ resultIndex: 0, results: [result] });
        this.onend();
      }
      abort() {
        window.__dictation.cancelled++;
        setTimeout(() => this.stop(), 30);
      }
    };
  }, mode !== "mobile");
  const page = await ctx.newPage();
  const voiceFiles = [];
  page.on("request", (r) => {
    if (r.url().includes("/chimera/")) voiceFiles.push(r.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(18000);
  // On a phone every press is a finger's.
  const pressed = Object.getPrototypeOf(page.locator("body")), click = profile.click ??= pressed.click;
  pressed.click = mode === "mobile" ? pressed.tap : click;
  const load = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"]);
    if (mode === "mobile") await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).tap();
    // On a computer each browser greets an account once, and the workspace waits behind that.
    if (privateTrial && mode === "desk" && !await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("forge:welcome:"))))
      await page.getByRole("button", { name: "Start creating" }).click();
  };
  const hud = page.locator("nswp-hud");
  const tools = page.getByLabel("Forge workspace");
  try {
    if (process.argv.includes("--overview")) {
      await load("/");
      await page.waitForFunction(() => window.__nswpTest.state.forge.scaleGuide);
      const toggle = tools.getByRole("button", { name: "XYZ", exact: true });
      await toggle.click();
      await page.waitForFunction(() => !window.__nswpTest.state.forge.scaleGuide);
      await toggle.click();
      await page.waitForFunction(() => window.__nswpTest.state.forge.scaleGuide);
      await page.mouse.move(10, 20);
      await page.screenshot({path:"/tmp/forge-overview-"+mode+".png"});
      if (mode === "desk") {
        const click = async name => { if (!await reveal(tools, name)) await tools.getByRole("button", {name,exact:true}).click(); };
        const axes = tools.getByRole("img",{name:"World axes"});
        const pin = await axes.boundingBox();
        assert.ok(pin && pin.x > 1050 && pin.y > 600);
        const before = await axes.evaluate(el => el.toDataURL());
        await click("Room");
        const panel = page.getByLabel("Forge inspector");
        await panel.getByLabel("Door side").waitFor();
        assert.ok((await panel.boundingBox()).x > 850);
        await page.waitForTimeout(4300);
        assert.ok((await tools.getByRole("button",{name:"Wall",exact:true}).boundingBox()).x < 160);
        await page.screenshot({path:"/tmp/forge-properties.png"});
        for (const [width, height] of [[1440,900], [950,640], [1128,617], [1128,600], [1024,576], [900,600], [1180,740]]) {
          await page.setViewportSize({width,height});
          await page.waitForTimeout(200);
          if (width < 941) {
            await tools.waitFor({state:"hidden"});
            continue;
          }
          await tools.waitFor();
          await panel.locator("header strong").getByText("Room",{exact:true}).waitFor();
          if (width === 1128) assert.ok(await panel.locator("main").evaluate(el => el.scrollHeight <= el.clientHeight + 1));
          const dims = await tools.evaluate(el=>{
            const root = el.shadowRoot;
            const bar = root.querySelector(".top");
            // Build has a rack of its own there, which scrolls.
            const rack = root.querySelector(".bm.rack:not([hidden])"), rail = rack ?? root.querySelector(".rail");
            const dial = root.querySelector(".compass").getBoundingClientRect();
            const inspector = document.querySelector('[aria-label="Forge inspector"]').getBoundingClientRect();
            return {railBottom:rail.getBoundingClientRect().bottom, barRight:bar.getBoundingClientRect().right, inspectorBottom:inspector.bottom,dialTop:dial.top,
              overflow:bar.scrollWidth-bar.clientWidth, clipped:rack ? 0 : rail.scrollHeight-rail.clientHeight,
              clear:inspector.bottom<=dial.top && bar.getBoundingClientRect().right < innerWidth-60 &&
                rail.getBoundingClientRect().bottom <= innerHeight-11};
          });
          assert.ok(dims.clear && dims.overflow <= 1 && dims.clipped <= 1, JSON.stringify({width,...dims}));
        }
        await page.keyboard.press("b");
        await panel.getByRole("slider",{name:"Inner radius"}).waitFor();
        const state = () => page.evaluate(()=>window.__nswpTest.state.forge);
        const brush = await state();
        assert.equal(brush.mode,"add");
        await page.keyboard.press("]");
        await page.keyboard.press("Shift+BracketRight");
        await page.waitForFunction(b=>window.__nswpTest.state.forge.brushCore===b.brushCore+5,brush);
        assert.equal((await state()).radiusM,brush.radiusM+.25);
        await page.keyboard.press("e");
        // Digging starts with the round volume brush, which has a radius and no depth of its own.
        await page.waitForFunction(()=>window.__nswpTest.state.forge.mode==="dig");
        await panel.getByRole("slider",{name:"Radius"}).waitFor();
        await page.keyboard.press("v");
        await page.waitForFunction(()=>window.__nswpTest.state.forge.tool==="select");
        await page.keyboard.press("h");
        await panel.waitFor({state:"hidden"});
        await click("Tilt");
        await page.waitForFunction(before => document.querySelector('[aria-label="Forge workspace"]').shadowRoot.querySelector(".compass").toDataURL() !== before,before);
        assert.deepEqual(await axes.boundingBox(), pin);
        await click("Dig");
        await panel.getByRole("slider",{name:"Radius"}).waitFor();
        await click("Ground");
        await axes.waitFor({state:"hidden"});
      }
      console.log(mode, "blank overview guide and toggle passed");
      return;
    }
    // The review scenario loads its own edit URL. Do not abort an in-flight
    // first-login save by navigating away from an unrelated visitor page.
    if (!privateTrial && !process.argv.includes("--comments")) await load("/?example=woodland-dive");
    const runtime = page.locator('aside[aria-label="Game HUD"]');
    const run = async (id, text) =>
      assert.ok(await page.evaluate(([id, text]) => window.__nswpTest.controls.run(id, text), [id, text]), id);
    const inspector = page.getByLabel("Forge inspector");
    if (privateTrial || process.argv.includes("--comments")) return await reviewTrial(page, mode, load, run, tools, inspector, hud, privateTrial);
    assert.equal(await runtime.count(), 0);
    const role = (id) => id==="fg-explore" && mode==="desk" ? tools.getByRole("button",{name:"Explore",exact:true}) : inspector.locator('[data-id="' + id + '"]').first();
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
      await role("fg-hud-radio-dictate").click();
      const record = role("fg-hud-radio-record");
      await record.waitFor();
      if (mode === "mobile") await inspector.getByText(/may send microphone audio/).waitFor();
      assert.equal(await page.evaluate(() => window.__dictation.starts), 0);
      await record.click();
      assert.equal(await page.evaluate(() => window.__dictation.local), mode !== "mobile");
      await role("fg-hud-radio-stop").click();
      await inspector.getByText("Welcome to the grove.", { exact: true }).waitFor();
      await run("fg-hud-radio-correct", "Meet me at the spring.");
      await role("fg-hud-radio-audition").click();
      assert.ok(
        await page.evaluate(() => window.__forge.recipe().studio.ranger.greeting.startsWith("Welcome to the spring")),
      );
      await role("fg-hud-radio-accept").click();
      await page.waitForFunction(() => window.__forge.recipe().studio.ranger.greeting === "Meet me at the spring.");
      await run("forge-undo");
      await page.waitForFunction(() =>
        window.__forge.recipe().studio.ranger.greeting.startsWith("Welcome to the spring"),
      );
      await role("fg-hud-radio-dictate").click();
      await record.click();
      await role("fg-hud-radio-discard").click();
      await page.waitForTimeout(90);
      assert.equal(await page.evaluate(() => window.__dictation.cancelled), 1);
      assert.ok(
        await page.evaluate(() => window.__forge.recipe().studio.ranger.greeting.startsWith("Welcome to the spring")),
      );
      const graph = id => role("fg-hud-talk-"+id);
      const click = id => graph(id).click({timeout:5000});
      const write = async (id,words) => {
        await graph(id).fill(words,{timeout:5000});
        await graph(id).press("Enter");
      };
      await role("fg-hud-radio-messages").click();
      await role("fg-hud-message-filled").click();
      await run("fg-hud-message-text","Tank topped up. Ready for the ridge?");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.responses?.filled==="Tank topped up. Ready for the ridge?");
      await role("fg-hud-message-back").click();
      await role("fg-hud-message-back").click();
      await click("open");
      await runtime.waitFor({state:"detached",timeout:3000});
      await click("node-1");
      await click("dictate");
      await record.click();
      await role("fg-hud-radio-stop").click();
      await role("fg-hud-radio-accept").click();
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.directions==="Welcome to the grove.");
      assert.ok(await page.evaluate(()=>window.__forge.recipe().studio.ranger.greeting.startsWith("Welcome to the spring")));
      await run("forge-undo");
      await page.waitForFunction(()=>!window.__forge.recipe().studio.ranger.actor.dialogue);
      await click("back");
      await click("node-0");
      await click("edit-1");
      await graph("cue").press("End");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.dialogue?.[0].replies[1].cue===16);
      await shot("dialogue-choice");
      await click("jump-next");
      await write("text","The stone path leads to the old orchard.");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.directions.includes("old orchard"));
      await click("new");
      await write("words","What grows there?");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.dialogue[1].replies[1]?.say==="What grows there?");
      await click("target");
      await click("link-new");
      await write("text","Wild apples grow by the spring.");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.dialogue[4]?.text==="Wild apples grow by the spring.");
      await click("back");
      await click("node-1");
      await click("edit-1");
      await click("remove");
      await graph("prune").waitFor({timeout:4000});
      await click("back");
      await click("back");
      await click("back");
      assert.equal(await page.evaluate(()=>window.__forge.recipe().studio.ranger.actor.dialogue.length),5);
      await shot("dialogue");
      await click("try");
      await click("start-first");
      await click("answer-0");
      await inspector.getByText(/Reply event 16/).waitFor({timeout:4000});
      await click("answer-1");
      await inspector.getByText(/Wild apples grow/).waitFor({timeout:4000});
      assert.equal(await page.evaluate(()=>window.__forge.effects().trace.length),0);
      await click("finish");
      await click("back");
      await click("back");
      await role("fg-hud-radio-back").click();
      if (mode === "desk") {
        await role("fg-hud-rules").click();
        await role("fg-hud-rule-new").click();
        await role("fg-hud-rule-event-refill").click();
        await role("fg-hud-rule-channel").press("End");
        await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[0]?.channel === 16);
        await role("fg-hud-rule-back").click();
        await role("fg-hud-rule-new").click();
        await role("fg-hud-rule-event-trail").click();
        await role("fg-hud-rule-require").press("End");
        await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[1]?.require === 16);
        await role("fg-hud-rule-back").click();
        await role("fg-hud-rule-new").click();
        await role("fg-hud-rule-event-reply").click();
        await role("fg-hud-rule-cue").press("End");
        await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[2]?.cue === 16);
        await role("fg-hud-rule-back").click();
        await role("fg-hud-rule-new").click();
        await role("fg-hud-rule-event-objective").click();
        await role("fg-hud-rule-title").fill("Find the valve");
        await role("fg-hud-rule-title").press("Enter");
        await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[3]?.title === "Find the valve");
        await role("fg-hud-rule-input").press("End");
        await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[3]?.input === 16);
        await role("fg-hud-rule-remove").click();
        await role("fg-hud-rule-back").click();
      }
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
    const talk = () => page.evaluate(() => window.__nswpTest.talks()[0]);
    assert.equal((await talk())?.name, "Mira");
    assert.equal(await hud.getByText("Toggle trail marker", { exact: true }).count(), 0);
    await hud.getByText("Talk to Mira", { exact: true }).first().click();
    await page.waitForFunction(() => window.__nswpTest.talks()[0]?.open && window.__nswpTest.talks()[0].speaking);
    assert.ok(!(await talk()).lines.includes("Show the ridge trail."));
    await page.waitForTimeout(430);
    await shot("talk");
    // At a computer the mouse is the view (kit PR 1955): a reply is chosen with ↑ ↓ and said by F or by a click, as the
    // conversation's own hint names them, and the game's own buttons go by the key they name.
    const mouseIsView = () => page.evaluate(() => !!document.pointerLockElement);
    const answer = async (line, click = false) => {
      const now = await talk();
      if (mode === "desk" && now.way === "intense") {
        assert.equal(now.hint, "↑ ↓ or the wheel to choose, then click or F to say it");
        for (let n = now.lines.indexOf(line) - now.marked; n; n -= Math.sign(n)) await page.keyboard.press(n > 0 ? "ArrowDown" : "ArrowUp");
        await page.waitForFunction((line) => { const t = window.__nswpTest.talks()[0]; return t.lines[t.lit] === line; }, line, { timeout: 3000 });
        if (!click) return page.keyboard.press("KeyF");
        // A click counts once the replies have stood a moment, and says the lit one, wherever the dot is.
        assert.ok(await mouseIsView());
        await page.waitForTimeout(650);
        await page.mouse.down();
        return page.mouse.up();
      }
      const [x, y] = await page.evaluate((line) => {
        let top = window.__nswpTest.console.group;
        while (top.parent) top = top.parent;
        let cam;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const pt = cam.position.clone().fromArray(window.__nswpTest.talkLine(0, line)).project(cam);
        return [((pt.x + 1) * innerWidth) / 2, ((1 - pt.y) * innerHeight) / 2];
      }, line);
      const { width, height } = page.viewportSize();
      assert.ok(x > 0 && x < width && y > 0 && y < height, "Visible reply " + line + " at " + x + "," + y);
      if (mode === "mobile") await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    await answer("Which way is the ridge?");
    await page.waitForFunction(() => window.__nswpTest.talks()[0]?.says.includes("stone path"));
    if (mode !== "xr") {
      await answer("What grows there?", true);
      await page.waitForFunction(()=>window.__nswpTest.talks()[0]?.says==="Wild apples grow by the spring.");
      if(mode==="desk") assert.equal(await page.evaluate(()=>window.__forge.effects().trace.filter(e=>e.source==="Rule 3 · reply"&&e.on).length),1);
    }
    await answer("Goodbye.");
    await page.waitForFunction(() => !window.__nswpTest.talks()[0]?.open && !window.__nswpTest.talks()[0]?.speaking);
    // Closing a menu takes the mouse back a moment later, so at a computer they always go by it.
    const use = async (words, key) => {
      const button = runtime.getByRole("button", { name: words });
      await button.waitFor();
      if (mode !== "desk" && !(await mouseIsView())) return button.click();
      assert.equal(await button.getAttribute("aria-keyshortcuts"), key);
      await page.keyboard.press("Key" + key);
    };
    await use("Field journal", "L");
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
      await page.evaluate(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:game"); });
      await page.waitForFunction(
        () =>
          window.__nswpTest.console.section === "game" &&
          !window.__nswpTest.console.group.getObjectByName("game-wrist").visible,
      );
      assert.ok(!(await runtime.isVisible()));
      await run("game-menu");
      await run("game-talk");
      await page.waitForFunction(
        () => window.__nswpTest.talks()[0]?.open && window.__nswpTest.talks()[0].way === "headset",
      );
      // Aim the emulated controller at the actual line mesh, in the tracked rig's space.
      await page.evaluate(() => {
        let root = window.__nswpTest.console.group;
        while (root.parent) root = root.parent;
        let camera;
        root.traverse((o) => {
          if (!camera && o.isPerspectiveCamera && o.parent && o.parent !== root) camera = o;
        });
        const target = camera.parent.worldToLocal(
          camera.position.clone().fromArray(window.__nswpTest.talkLine(0, "How do I refill?")),
        );
        const p = camera.position.clone().set(0.08, 1.35, -0.2);
        const dir = target.sub(p).normalize();
        const turn = camera.quaternion.clone().setFromUnitVectors(p.clone().set(0, 0, -1), dir);
        const hand = window.__xr.controllers.right;
        hand.position.set(p.x, p.y, p.z);
        hand.quaternion.set(turn.x, turn.y, turn.z, turn.w);
      });
      await page.waitForTimeout(650);
      const trigger = async (value) =>
        page.evaluate((value) => {
          window.__xr.controllers.right.updateButtonValue("trigger", value);
          return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))));
        }, value);
      await trigger(1);
      await trigger(0);
      await page.waitForFunction(() => window.__nswpTest.talks()[0]?.says.includes("Each refill takes one filter."));
      await page.evaluate(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:game"); });
      await page.waitForFunction(() => !window.__nswpTest.talks()[0].open);
      await run("fg-explore");
      await page.waitForFunction(() => window.__nswpTest.talks().length === 0);
      await run("fg-tab-hud");
      await run("fg-hud-rules");
      await run("fg-hud-rule-new");
      await run("fg-hud-rule-event-enter");
      await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[0]?.area === 1);
      await run("fg-hud-rule-remove");
      await page.waitForFunction(() => !window.__forge.recipe().studio.rules);
      await run("fg-hud-rule-new");
      await run("fg-hud-rule-event-objective");
      // The rule is written down first; then its card is there to be named.
      await page.waitForFunction(() => window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === "fg-hud-rule-title")));
      await run("fg-hud-rule-title", "Restore water");
      await page.waitForFunction(() => window.__forge.recipe().studio.rules?.[0]?.title === "Restore water");
      await run("fg-hud-rule-remove");
      await page.waitForFunction(() => !window.__forge.recipe().studio.rules);
      await run("fg-hud-rule-back");
      await run("fg-hud-radio");
      await run("fg-hud-talk-open");
      await run("fg-hud-talk-node-2");
      await run("fg-hud-talk-text","Come up for air at the spring.");
      await page.waitForFunction(()=>window.__forge.recipe().studio.ranger.actor.dialogue?.[2]?.text==="Come up for air at the spring.");
      await run("fg-hud-talk-back");
      await run("fg-hud-talk-try");
      await run("fg-hud-talk-start-ready");
      await run("fg-hud-talk-answer-0");
      assert.equal(await page.evaluate(()=>window.__forge.effects().trace.filter(e=>e.source==="ranger").length),0);
      await run("fg-hud-talk-finish");
      await run("fg-hud-talk-back");
      await run("fg-hud-talk-back");
      await page.evaluate(() => {
        delete window.__nswpTest.state["forge-speech"];
      });
      await run("fg-hud-radio-listen");
      await page.waitForFunction(
        () =>
          window.__nswpTest.state["forge-speech"]?.status === "played" && window.__nswpTest.state.xr === "presenting",
      );
      console.log("XR preview", await page.evaluate(() => window.__nswpTest.state["forge-speech"]));
      await run("fg-hud-radio-dictate");
      await page.waitForFunction(() =>
        window.__nswpTest.controls
          .view()
          .sections.find((s) => s.id === "forge")
          .items.some((i) => i.id === "fg-hud-radio-record"),
      );
      await run("fg-hud-radio-record");
      await page.evaluate(() => window.__nswpTest.console.setOpen(false));
      await page.waitForFunction(() => window.__dictation.cancelled === 1);
      await page.evaluate(() => window.__nswpTest.controls.signal("show:forge"));
      await run("fg-hud-radio-back");
      await page.waitForFunction(() => !window.__nswpTest.sounds.heldBackBy.includes("character"));
    } else {
      await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
      await runtime.waitFor({ state: "visible" });
      if (mode === "desk") {
        await page.keyboard.down("w");
        try {
          // Drawn by the processor, a slow picture carries nobody further than a tenth of a second's walk.
          await runtime.getByText("Oxygen").waitFor({ timeout: 25000 });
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
        await use("Refill air", "X");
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
        await use("Field journal", "L");
        const trace = await page.evaluate(() => window.__forge.effects().trace);
        assert.equal(trace.filter(e => e.source === "Rule 1 · refill" && e.on && e.channel === 16).length, 1);
        assert.ok(trace.some(e => e.reason === "TANK FULL"));
        assert.ok(!trace.some(e => e.source === "Rule 2 · trail"));
        await hud.getByText("Talk to Mira", { exact: true }).first().click();
        await page.waitForFunction(() => window.__nswpTest.talks()[0]?.lines[0] === "Show the ridge trail.");
        await page.waitForTimeout(450);
        await page.keyboard.press("Enter");
        await page.waitForFunction(
          () =>
            window.__forge.effects().trace.some(e => e.on && e.source === "ranger") &&
            window.__forge.effects().trace.some(e => e.on && e.source === "Rule 2 · trail"),
        );
        await page.keyboard.press("Escape");
        await use("Field journal", "L");
        await hud.getByText("Toggle trail marker", { exact: true }).first().click();
        await page.waitForFunction(
          () =>
            window.__nswpTest.state["forge-signal"]?.on === false &&
            window.__nswpTest.state["forge-signal"].channel === 2,
        );
        await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
      }
      await run("fg-explore");
      await runtime.waitFor({ state: "detached" });
      await page.waitForFunction(() => window.__nswpTest.talks().length === 0);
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
      // End the radio visit first. Its failed worker can still be requesting
      // resources while we're navigating away from the Woodland Dive page.
      await page.goto("about:blank");
      const count = voiceFiles.length;
      await load("/?recipe=/woodland.json");
      await run("fg-explore");
      await page.waitForFunction(() => window.__nswpTest.state.forge.exploring);
      assert.equal(await runtime.count(), 0);
      assert.equal(voiceFiles.length, count, JSON.stringify(voiceFiles.slice(count)));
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
        window.__nswpTest?.talks?.(),
        window.__nswpTest?.state["forge-speech"],
        window.__nswpTest?.controls.view().presence,
      ]),
    );
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  // The inbox trial always starts at a desk. Its XR profile restores the pairing from that account.
  const modes = privateTrial?.firstHeadset ? ["xr"] : privateTrial ? ["desk", "xr"]
    : process.argv.includes("--xr-only") ? ["xr"]
    : process.argv.includes("--desk") ? ["desk"]
    : process.argv.includes("--phone") ? ["mobile"]
    : process.argv.includes("--flat") ? ["desk", "mobile"]
    : process.argv.includes("--overview") ? ["desk", "mobile"]
    : process.argv.includes("--comments") ? ["desk", "mobile", "xr"]
    : ["xr", "desk", "mobile"];
  for (const mode of modes) await profile(mode);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
