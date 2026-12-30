// Real Forge builds and controls, isolated local HTTP and relay stand-ins.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT, SEALED, GRAPHICS, SOFTWARE, siteRules, fulfill } from "./lib.mjs";
import { buildArrivalUrl, parseAirlockFragment } from "@nswp/core";
import { chromium } from "playwright-core";

const dist = join(ROOT, "sites/forge/dist");
const catalog = JSON.parse(readFileSync(join(ROOT, "sites/forge/door/catalog.json")));
const headset = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const origin = "https://forge.test";
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : SOFTWARE)] });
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
      ".wasm":"application/wasm",".webp":"image/webp", ".glb":"model/gltf-binary", ".ogg":"audio/ogg", ".svg":"image/svg+xml" };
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
    // A signed game launches straight into play, with no detour through the editor.
    const dive = catalog.find(r => r.slug === "woodland-dive");
    await load(buildArrivalUrl(origin + "/" + dive.slug, mode === "xr" ? {immersive:true} : {}).slice(origin.length));
    await page.waitForFunction(() => window.__nswpTest.controls.worldTile?.tabs.includes("game"));
    assert.equal(await page.evaluate(() => window.__nswpTest.crossing()), "none");
    assert.equal(await tools.count() + await panel.count(), 0);
    assert.equal(await page.evaluate(() => window.__nswpTest.state.forge.root), dive.root);
    assert.equal(await page.evaluate(() => window.__nswpTest.talks()[0]?.name), "Mira");
    if (mode === "xr") {
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting" && window.__nswpTest.crossing() === "none");
      await page.evaluate(() => {
        window.__xr.position.set(0, 1.6, 0);
        window.__xr.quaternion.set(-Math.sin(Math.PI/12),0,0,Math.cos(Math.PI/12));
        const l = window.__xr.controllers.left;
        l.position.set(-.06,1.3,-.32);
        l.quaternion.set(0,0,Math.SQRT1_2,Math.SQRT1_2);
        const r = window.__xr.controllers.right;
        r.position.set(.3,.95,-.2);
        r.quaternion.set(.65,0,0,.76);
      });
      await page.waitForFunction(() => window.__nswpTest.console.group.getObjectByName("game-wrist")?.visible);
      // Start audio with a controller gesture, without touching a desktop or editor control.
      await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger",1));
      await page.waitForTimeout(400);
      const drawn = await page.evaluate(() => { window.__xr.controllers.right.updateButtonValue("trigger",0); return window.__nswpTest.framesDrawn(); });
      // The page hears of the release with its next frame. A menu opened by script before that would come up under this hand.
      await page.waitForFunction(n => window.__nswpTest.framesDrawn() >= n + 2, drawn);
      for (const label of ["Game", "Field journal", "Save progress · Device", "Resume saved progress", "Talk to Mira"]) {
        await page.waitForFunction(name => window.__nswpTest.console.describe().buttons.includes(name), label);
        assert.ok(await page.evaluate(name => window.__nswpTest.console.pressLabelled(name), label),label);
        if(label.startsWith("Save progress")||label.startsWith("Resume saved")){
          await page.waitForFunction(text=>window.__nswpTest.controls.view().sections.find(s=>s.id==="game")?.items.some(i=>i.label===text),
            label.startsWith("Save")?"Guest progress saved on this device.":"Resumed from this device.");
        }
      }
    } else {
      const game = page.getByLabel("Game HUD", {exact:true});
      await game.getByText("Health").waitFor();
      await page.waitForTimeout(900);
      await page.screenshot({path: "/tmp/woodland-dive-" + mode + ".png"});
      const size = page.viewportSize();
      for (const viewport of [size, {width:320,height:568}, {width:844,height:390}]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(220);
        const navCheck = await game.evaluate(el => [...el.shadowRoot.querySelectorAll("button")].map(b => {
          const r = b.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
          return [b.dataset.id, r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
            document.elementFromPoint(x,y)===el && el.shadowRoot.elementFromPoint(x,y)===b];
        }));
        assert.ok(navCheck.length>=5 && navCheck.every(([,hit])=>hit),JSON.stringify([viewport,navCheck]));
      }
      await page.setViewportSize(size);
      await page.waitForTimeout(220);
      if (mode === "desk") {
        // A local tile exercises the same kit dispatch path as a signed
        // item. The separate forge-play trial covers the actual blaster.
        await page.evaluate(()=>{
          window.__picked=0;
          window.__nswpTest.controls.add({id:"bag-local-probe",section:"bag",mark:"bag",kind:"tile",
            label:"Trail torch",on:()=>false,hidden:()=>window.__picked>=2,act:()=>{window.__picked++}});
        });
        const item=game.getByRole("button",{name:"Trail torch"});
        await item.click();
        await page.waitForFunction(()=>window.__picked===1);
        assert.equal(await page.evaluate(()=>window.__nswpTest.hud.open),false);
        const key=await item.getAttribute("aria-keyshortcuts");
        assert.match(key,/^[1-9]$/);
        await page.keyboard.press(key);
        await page.waitForFunction(()=>window.__picked===2);
        assert.equal(await page.evaluate(()=>window.__nswpTest.hud.open),false);
        await page.keyboard.press("i");
        await page.waitForFunction(()=>window.__nswpTest.hud.open && window.__nswpTest.controls.menuOf==="world");
        await page.evaluate(()=>window.__nswpTest.hud.setOpen(false));
        await game.getByText("Health").waitFor();
        await page.keyboard.press("Backquote");
        await page.waitForFunction(() => window.__nswpTest.hud.open && window.__nswpTest.controls.menuOf === "kit");
        await hud.locator('.sheet button[data-tab="view"]').waitFor({timeout:4000});
        await game.waitFor({ state: "hidden" });
        await page.keyboard.press("Backquote");
        await game.getByText("Health").waitFor();
        // Intense resumes pointer lock on menu close. Exercise its keyboard
        // path, then restore a free pointer before the Casual hit test.
        await page.waitForFunction(()=>!!document.pointerLockElement);
        await page.keyboard.press("l");
        await hud.getByText("Talk to Mira", { exact: true }).first().waitFor();
        assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fps")));
        await page.evaluate(()=>window.__nswpTest.hud.setOpen(false));
        await page.waitForFunction(()=>!document.pointerLockElement && !window.__nswpTest.hud.open);
        await game.getByText("Health").waitFor();
      }
      await game.getByText("Field journal").click();
      await hud.getByText("Talk to Mira", { exact: true }).first().click();
    }
    await page.waitForFunction(() => window.__nswpTest.talks()[0]?.open);
    await page.waitForFunction(() => {
      const info = window.__nswpTest.state["forge-speech"];
      return info?.mode === "actor" && info.status === "played";
    });
    assert.equal(await page.evaluate(() => !!window.__nswpTest.state["forge-guide"]),false);
    assert.equal(await page.evaluate(() => window.__nswpTest.talks()[0]?.way === "headset"), mode === "xr");
    assert.ok(await page.evaluate(() => window.__nswpTest.talks()[0]?.lines.includes("How do I refill?")));
    assert.equal(await page.evaluate(() => localStorage.getItem("forge:last")),null);
    console.log(mode, "Woodland Dive HUD and Chimera conversation", await page.evaluate(() => window.__nswpTest.state["forge-speech"]));
    if(mode==="desk") {
      const samples=await page.evaluate(async()=>{
        const t=window.__nswpTest,f=window.__forge;
        const ys=[];
        let scene=t.console.group;
        while(scene.parent)scene=scene.parent;
        const figure=scene.getObjectByName("forge-station-figure");
        const body=figure.getObjectByName("docent");
        const left=body.getObjectByName("leftFoot"),right=body.getObjectByName("rightFoot");
        const point=body.position.clone();
        const altitude=o=>o.getWorldPosition(point).y+f.offset();
        for(const z of [4,3.4,2.5,1.5,0,-1,-2,0,2.5,4]) {
          t.teleport(0,z);
          for(let j=0;j<4;j++) {
            await new Promise(requestAnimationFrame);
            ys.push([f.offset(),...["nswp-main-door","forge-station-ranger","forge-station-figure"].map(n=>t.thing(n)?.world[1]+f.offset()),
              altitude(body),Math.min(altitude(left),altitude(right))]);
          }
        }
        return ys;
      });
      const delta=i=>Math.max(...samples.map(p=>p[i]))-Math.min(...samples.map(p=>p[i]));
      assert.ok(delta(0)>.25,"Walk down the bank "+delta(0));
      for(let i=1;i<=3;i++)assert.ok(delta(i)<.002,"Moving anchor "+i+" "+delta(i));
      assert.ok(delta(4)<.025 && delta(5)<.045, "Mira's mesh or feet drifted "+JSON.stringify(samples));
      console.log("Gate, Mira, feet and interaction capsule stayed level across",delta(0),"m",delta(4),delta(5));
      await page.evaluate(()=>window.__nswpTest.teleport(-0.65,-6.25));
      await page.waitForTimeout(700);
      await page.screenshot({path:"/tmp/woodland-cascade.png"});
    }
    if(process.argv.includes("--dive-only"))return;
    const landscapes = catalog.filter(row => row !== dive);
    for (const row of mode === "desk" ? landscapes : landscapes.slice(0, 1)) {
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
          window.__nswpTest.console.setOpen(true, "here");
        });
        await page.waitForFunction(() => ["sheet", "bar"].every(n => window.__nswpTest.console.group.getObjectByName(n)?.visible));
        await page.evaluate(() => window.__nswpTest.console.setOpen(false));
      }
      if (mode !== "mobile") {
        const before = await page.evaluate(() => {
          const kit = window.__nswpTest;
          return { point: kit.where(), drawn: kit.framesDrawn(), at: performance.now() };
        });
        if (mode === "xr") await page.evaluate(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -.95));
        else await page.keyboard.down("w");
        await page.waitForFunction(([x,z]) => {
          const [px,pz] = window.__nswpTest.where();
          return Math.hypot(px-x,pz-z) > .28;
        }, before.point, { timeout: 5000 }).catch(async error => {
          const after = await page.evaluate(() => {
            const kit = window.__nswpTest;
            return { point: kit.where(), drawn: kit.framesDrawn(), at: performance.now() };
          });
          console.error("Visitor movement", mode, row.slug, { before, after });
          throw error;
        });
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
    if (mode === "mobile") {
      const proceed = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      await proceed.waitFor();
      assert.equal(await tools.isVisible(), false);
      await proceed.tap();
      await tools.waitFor();
    }
    await tools.getByRole("button", { name: "Worlds", exact: true }).click();
    await panel.getByText("Share current landscape publicly…").click();
    await panel.getByText("Sign in to review your post.").waitFor();
    assert.equal(await panel.getByText("Publish public Nostr post").count(), 0);
    await panel.getByText("Back to My Worlds").click();
    await panel.locator("details summary").click();
    await panel.getByText("Visitor settings", { exact: true }).click();
    await panel.getByText("Portable items · On").click();
    await panel.getByText("Portable items · Off").waitFor();
    await page.waitForFunction(() => window.__forge.recipe().studio.visitors.items === "none");
    assert.equal(await page.evaluate(() => window.__nswpTest.hud.open), false);
    await panel.getByText("Official worlds", { exact: true }).click();
    await panel.getByRole("button", { name: /^Woodland ·/ }).first().click();
    await panel.getByText("Travel here", { exact: true }).click();
    assert.equal((await travel("/woodland")).naddr.identifier, "forge-woodland");
    console.log(mode, "editor handoff, settings and confirmed return to Woodland");
  } catch (e) {
    console.error(mode, page.url(), errors, await page.evaluate(() => [window.__nswpTest?.state.xr, window.__nswpTest?.where?.(), window.__nswpTest?.controls.view().presence,window.__nswpTest?.console.describe(),window.__nswpTest?.state["forge-speech"],window.__nswpTest?.talks?.()]));
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  for (const mode of process.argv.includes("--dive-only") ? ["desk","mobile"] : ["xr", "desk", "mobile"]) await profile(mode);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
