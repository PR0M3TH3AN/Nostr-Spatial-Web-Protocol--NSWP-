// The build that lets somebody try the rifle before its item is signed for good (sites/forge/rifle-to-try.mjs): as a visitor has it, with
// nothing of a trial in the page.
//
//   node sites/forge/build.mjs --tree-gen --quest-tour --rifle-to-try=https://<preview>
//   node trials/forge-rifle-to-try.mjs [dist] [out] [desk|headset|elsewhere …]      about a minute
//
// The page is served at the preview's address by its own rules. Every other address is shut, and what goes to a relay is written down.
// `desk`: pressed on the desk it is in hand, fires, reloads, F and T turn its lamp and laser on. `headset`: taken by hand, the same with
// the controllers. `elsewhere`: the same files at another address offer no rifle. No relay may hear of the key that signed it.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg = join(ROOT, ".shots/forge-rifle-to-try"), outArg = join(ROOT, ".shots/rifle-to-try"), ...asked] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), cases = asked.length ? asked : ["desk", "headset", "elsewhere"], headers = siteRules(dist);
const model = /https:\/\/[a-z0-9.-]+(?=\/items\/[0-9a-f]{64}\.glb)/.exec(readFileSync(join(dist, "app.js"), "utf8"))?.[0], maker = /pubkey:"([0-9a-f]{64})"/.exec(readFileSync(join(dist, "app.js"), "utf8"))?.[1];
if (!model || !maker) throw Error("This build carries no rifle to try.");
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let bad = 0;
const check = (good, text, got) => { console.log((good ? "ok   " : "FAIL ") + text + (good || got === undefined ? "" : ": " + JSON.stringify(got))); if (!good) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

async function run(name) {
  const headset = name === "headset", origin = name === "elsewhere" ? "https://forge.bitblocks.network" : model;
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1100, height: 700 } }), told = [], faults = [];
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => { if (!matchMedia("(pointer: coarse)").matches) { const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => { told.push(String(raw)); try { const m = JSON.parse(String(raw)); if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]])); } catch { /* not a relay's */ } }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    const file = resolve(dist, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    return fulfill(route, { headers: headers(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (fn, arg) => page.evaluate(fn, arg), wait = (ms) => page.waitForTimeout(ms);
  page.on("pageerror", (e) => faults.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error" && /Content Security|Shader Error|world frame:/.test(m.text())) faults.push(m.text().slice(0, 300)); });
  const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await wait(100); } };
  const lies = () => ev(() => window.__nswpTest.thing("nswp-laid-rifle")), play = () => ev(() => window.__nswpTest.play()), words = async () => (await play())?.words, lit = () => ev(() => window.__nswpTest.lit());
  const shot = (n) => page.screenshot({ path: join(out, `${name}-${n}.png`) });
  const button = async (side, id, ms = 150) => { await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]); await wait(ms); await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]); await wait(150); };
  try {
    await page.goto(origin + "/?tour=guard", { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90_000 });
    if (name === "elsewhere") {
      await wait(4000);
      check(!(await lies()), "elsewhere: at another address nothing is offered");
      return;
    }
    const at = (await until(lies, 30000))?.world;
    check(!!at, `${name}: the rifle lies on the desk`);
    if (!at) return;
    if (headset) {
      await ev(() => window.__nswpTest.controls.run("vr"));
      check(await until(() => ev(() => window.__nswpTest.state.xr === "presenting")), "headset: in the made-up headset");
      await ev(() => window.__xr.position.set(0, 1.6, 0));
      await ev(([x, , z]) => { window.__nswpTest.teleport(x, z + .55); window.__nswpTest.face(0, 0); }, at);
      await wait(1200); await shot("1-before-the-desk");
      for (let i = 0; i < 3 && (await lies()); i++) {
        await ev((p) => { const c = window.__xr.controllers; c.right.position.set(p[0], p[1] + .03, p[2]); c.right.quaternion.set(-.38, 0, 0, .925); c.left.position.set(-.3, .9, .05); }, (await lies()).local);
        await wait(500); await button("right", "squeeze", 250); await wait(900);
      }
    } else {
      await ev(([x, , z]) => { window.__nswpTest.teleport(x + .15, z + .95); window.__nswpTest.face(120, 0); }, at);
      await wait(800); await page.mouse.move(550, 350); await page.mouse.down(); await page.mouse.up(); await wait(800);
      await ev(() => window.__nswpTest.face(2, 0)); await page.mouse.move(550, 350 + 38 * Math.PI / 180 / .0022, { steps: 4 }); await wait(900); await shot("1-on-the-desk");
      for (let i = 0; i < 3 && (await lies()); i++) { await page.mouse.down(); await page.mouse.up(); await wait(1200); }
    }
    check(await until(async () => (await play())?.script === "running"), `${name}: taken off the desk it is in hand, and its script runs`, await play());
    check(!(await lies()), `${name}: the desk is empty`);
    if (headset) await ev(() => { const c = window.__xr.controllers; c.right.position.set(.1, 1.36, -.3); c.right.quaternion.set(-.087, 0, 0, .996); c.left.position.set(.02, 1.35, -.62); c.left.quaternion.set(-.087, 0, 0, .996); window.__nswpTest.face(60, 0); });
    else { await page.mouse.move(550, 350, { steps: 4 }); await ev(() => window.__nswpTest.face(60, 0)); }
    await wait(1200); await shot("2-in-hand");
    const full = await words(), sent = (await play()).sent;
    if (headset) await button("right", "trigger"); else { await page.mouse.down(); await page.mouse.up(); }
    check(await until(async () => (await play()).sent === sent + 1, 3000), `${name}: a press fires one (${full}, then ${await words()})`);
    if (headset) { await ev(() => { const g = window.__nswpTest.thing("laser")?.local; if (g) window.__xr.controllers.left.position.set(g[0] - .03, g[1] - .05, g[2] + .19); }); await wait(500); await button("left", "trigger"); } else await page.keyboard.press("f");
    check(await until(async () => (await lit()).lamp, 3000), `${name}: ${headset ? "the front hand's trigger" : "F"} turns the flashlight on`);
    await wait(2500); await shot("3-flashlight");
    if (headset) { await button("left", "trigger"); await button("left", "trigger"); } else await page.keyboard.press("t");
    check(await until(async () => { const l = await lit(); return l.lamp && l.laser; }, 3000), `${name}: ${headset ? "two more presses" : "T"}, and the laser is on with it`, await lit());
    await wait(500); await shot("4-both");
    if (headset) await button("right", "b-button"); else await page.keyboard.press("r");
    await wait(900); await shot("5-reloading");
    check(await until(async () => (await words()) === full, 8000), `${name}: reloaded (${await words()})`);
  } catch (e) { check(false, `${name}: ${String(e.message).split("\n")[0]}`); }
  finally {
    check(!faults.length, `${name}: no fault in the page`, faults.slice(0, 2));
    check(!told.some((m) => m.includes(maker)), `${name}: no relay heard of the key it is signed with (${told.length} messages went out)`);
    check(!told.some((m) => m.startsWith('["EVENT"')), `${name}: nothing was sent to a relay to keep`, told.filter((m) => m.startsWith('["EVENT"')).slice(0, 1).map((m) => m.slice(0, 200)));
    await ctx.close();
  }
}
try { for (const name of cases) await run(name); } finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "The rifle can be tried from this build's own files.");
process.exit(bad ? 1 : 0);
