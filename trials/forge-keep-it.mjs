// The Forge asks the browser to keep its data: at a press, once something built is kept, never in VR, and a person only once.
// The browser's answer is made up, except in the last part. No outside network. After building Forge:
// node --import tsx trials/forge-keep-it.mjs     (DIST=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { reveal } from "./forge-tools.mjs";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.test";
setTimeout(() => { console.error("forge-keep-it: over 4 minutes"); process.exit(2); }, 240000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

/** One browser of somebody's. `answer`: [yes or no, after how many ms], or nothing for the browser's own. */
async function somebody(answer, xr = false) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } }), errors = [];
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript((answer) => {
    window.__asked = [];
    if (typeof StorageManager === "undefined") return; // A frame without an address of its own.
    const own = StorageManager.prototype.persist;
    StorageManager.prototype.persist = async function () {
      const at = { active: navigator.userActivation.isActive }; window.__asked.push(at);
      if (answer) { await new Promise((r) => setTimeout(r, answer[1])); return at.got = answer[0]; }
      return at.got = await own.call(this);
    };
  }, answer);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const forge = () => ev(() => window.__nswpTest.state.forge), asked = () => ev(() => window.__asked);
  const visit = async (q = "") => { await page.goto(origin + "/" + q); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); await page.waitForTimeout(500); };
  const press = async (name) => { await reveal(page.getByLabel("Forge workspace"), name); await page.getByLabel("Forge workspace").getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(250); };
  const room = async () => {
    await press("Room"); await page.mouse.move(560, 380); await page.mouse.down(); await page.mouse.move(660, 460, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
    await until(forge, (f) => f.ready && f.saved && f.blocks > 0); await page.waitForTimeout(300);
  };
  return { ctx, page, ev, errors, forge, asked, visit, press, room };
}

try {
  {
    const s = await somebody([false, 1500]);
    await s.visit(); await s.press("Select"); await s.press("Wall");
    check("nothing built: nothing asked", !(await s.asked()).length, await s.asked());
    await s.room(); await s.press("Select");
    check("after a room is kept, the next press asks", (await until(s.asked, (a) => a.length === 1))?.length === 1, await s.asked());
    check("within the press, as a browser wants it", (await s.asked())[0]?.active, await s.asked());
    await s.page.waitForTimeout(1700); await s.press("Room"); await s.press("Select");
    check("once a visit", (await s.asked()).length === 1, await s.asked());
    await s.visit("?resume=1"); await s.press("Select"); await s.press("Room");
    check("who said no themselves isn't asked again", !(await s.asked()).length, await s.asked());
    check("and their room is still there", (await s.forge()).blocks === 1, (await s.forge()).blocks);
    check("no page errors", !s.errors.length, s.errors); await s.ctx.close();
  }
  {
    const s = await somebody([false, 0]);
    await s.visit(); await s.room(); await s.press("Select"); await s.press("Room");
    check("a browser that says no by itself is asked once", (await s.asked()).length === 1, await s.asked());
    await s.visit("?resume=1"); await s.press("Select");
    check("and once more at the next visit", (await s.asked()).length === 1, await s.asked());
    await s.ctx.close();
  }
  {
    const s = await somebody([true, 0], true);
    await s.visit(); await s.room();
    // Into VR without a press on the page, then a press on it while they are in.
    await s.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await s.page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await s.page.waitForTimeout(1500);
    const was = (await s.asked()).length; await s.page.mouse.click(640, 700); await s.page.waitForTimeout(300);
    check("in VR it asks nothing, though a room is kept", was === 0 && !(await s.asked()).length && (await s.forge()).blocks === 1, [await s.asked(), (await s.forge()).blocks]);
    await s.ev(() => window.__nswpTest.controls.run("vr")); await until(() => s.ev(() => window.__nswpTest.state.xr !== "presenting")); await s.page.waitForTimeout(800); await s.page.mouse.click(640, 700);
    check("out of VR the next press asks", (await until(s.asked, (a) => a.length === 1))?.length === 1, await s.asked());
    await s.ctx.close();
  }
  {
    const s = await somebody();
    await s.visit(); await s.room(); await s.press("Select");
    const got = await until(s.asked, (a) => a[0]?.got !== undefined);
    check("the real Chrome answers and nothing breaks", typeof got?.[0]?.got === "boolean" && !s.errors.length, [got, s.errors]); console.log("     Chrome said", got?.[0]?.got);
    await s.ctx.close();
  }
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
