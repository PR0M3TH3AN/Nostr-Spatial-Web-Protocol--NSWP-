// The build that lets somebody try the rifle before its item is signed for good (sites/forge/rifle-to-try.mjs): as a visitor has it, with
// nothing of a trial in the page.
//
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --rifle-to-try=https://<a preview>/<folder>/
//   node trials/forge-rifle-to-try.mjs <folder built> <out> <a build without the switch> [desk|headset|elsewhere|without …]      about two minutes
//
// The page is served at the address it was built for, by its own rules, with the other build at the top of that site as the preview it stands
// beside. Every other address is shut, and what goes to a relay is written down. `desk`: pressed on the desk it is in hand, fires all it has,
// reloads, F and T turn its lamp and laser on and off, it is put away and taken again. `headset`: taken by hand, the same with the
// controllers. `elsewhere`: the same files at another address offer no rifle. `without`: nor does the other build, at this one.
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg, outArg, plainArg, ...asked] = process.argv.slice(2);
if (!plainArg) throw Error("Say the folder built, where pictures go, and a build without the switch.");
const dist = resolve(distArg), out = resolve(outArg), plain = resolve(plainArg), cases = asked.length ? asked : ["desk", "headset", "elsewhere", "without"], headers = siteRules(dist), plainHeaders = siteRules(plain);
const folder = readdirSync(dist).find((n) => existsSync(join(dist, n, "beside.js"))), at = /(https:\/\/[a-z0-9.-]+)\/[a-z0-9-]+\/(?=items\/[0-9a-f]{64}\.glb)/;
const code = ["app.js", ...readdirSync(join(dist, folder, "chunks")).map((n) => "chunks/" + n)].map((n) => readFileSync(join(dist, folder, n), "utf8")).find((c) => at.test(c)) ?? "";
const model = at.exec(code)?.[1], maker = /pubkey:\s*"([0-9a-f]{64})"/.exec(code)?.[1];
const reloadSound = JSON.parse(readFileSync(join(ROOT, "sites/items/drafts.json"), "utf8")).find((i) => i.d === "rifle").sounds.reload.sha256;
if (!model || !maker) throw Error("This build carries no rifle to try.");
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let bad = 0;
const check = (good, text, got) => { console.log((good ? "ok   " : "FAIL ") + text + (good || got === undefined ? "" : ": " + JSON.stringify(got))); if (!good) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

async function run(name) {
  const headset = name === "headset", origin = name === "elsewhere" ? "https://forge.bitblocks.network" : model;
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1100, height: 700 } }), told = [], faults = [], top = new Set(), got = new Set();
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => { if (!matchMedia("(pointer: coarse)").matches) { const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => { told.push(String(raw)); try { const m = JSON.parse(String(raw)); if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]])); } catch { /* not a relay's */ } }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    const beside = url.pathname.startsWith(`/${folder}/`), from = beside ? dist : plain;
    if (!beside && name !== "without") top.add(url.pathname);
    const file = resolve(from, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(from + sep) || !existsSync(file)) { faults.push("not there: " + url.pathname); return route.fulfill({ status: 404, body: "" }); }
    got.add(url.pathname);
    return fulfill(route, { headers: (beside ? headers : plainHeaders)(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (fn, arg) => page.evaluate(fn, arg), wait = (ms) => page.waitForTimeout(ms);
  page.on("pageerror", (e) => faults.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (/Content Security|Shader Error|world frame:|item|refused/i.test(m.text()) && ["error", "warning"].includes(m.type()) && !/ERR_FAILED/.test(m.text())) faults.push(m.text().slice(0, 300)); });
  const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await wait(100); } };
  const lies = () => ev(() => window.__nswpTest.thing("nswp-laid-rifle")), play = () => ev(() => window.__nswpTest.play()), words = async () => (await play())?.words, lit = () => ev(() => window.__nswpTest.lit());
  const shot = (n) => page.screenshot({ path: join(out, `${name}-${n}.png`) });
  const button = async (side, id, ms = 150) => { await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]); await wait(ms); await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]); await wait(150); };
  try {
    await page.goto(origin + (name === "without" ? "/?tour=guard" : `/${folder}/`), { waitUntil: "load" });
    await page.waitForFunction((n) => (n === "elsewhere" ? window.__nswpTest?.state.ready : window.__nswpTest?.state["forge-ready"]), name, { timeout: 90_000 });
    if (name === "elsewhere" || name === "without") {
      await wait(5000);
      check(!(await lies()) && !(await ev(() => window.__nswpTest.controls.all?.().some((a) => /^bag-offer/.test(a.id)))), `${name}: no rifle is offered`);
      check(![...got].some((p) => p.includes("/items/")), `${name}: and none of its files is asked for`);
      await shot("1");
      // That what goes to a relay is really seen here: one question, asked from the page.
      if (name === "without") check(await ev(() => new Promise((done) => { const w = new WebSocket("wss://relay.example"); w.onopen = () => w.send('["REQ","seen",{}]'); w.onmessage = () => done(true); setTimeout(() => done(false), 4000); })) && told.some((m) => m.includes('"seen"')), "without: a question to a relay would have been seen");
      return;
    }
    const at = (await until(lies, 30000))?.world;
    check(!!at, `${name}: the rifle lies on the desk`);
    if (!at) return;
    let presses = 0;
    /** Taken off the desk as a person does it: with the dot of the view on it and a click, or by hand. The first press may only ask. */
    const take = async () => {
      presses = 0;
      if (headset) {
        await ev(([x, , z]) => { window.__nswpTest.teleport(x, z + .55); window.__nswpTest.face(0, 0); }, at);
        await wait(1200);
        for (; presses < 4 && (await lies()); presses++) {
          await ev((p) => { const c = window.__xr.controllers; c.right.position.set(p[0], p[1] + .03, p[2]); c.right.quaternion.set(-.38, 0, 0, .925); c.left.position.set(-.3, .9, .05); }, (await lies()).local);
          await wait(500); await button("right", "squeeze", 250); await wait(1200);
        }
      } else {
        await ev(([x, , z]) => { window.__nswpTest.teleport(x + .15, z + .95); window.__nswpTest.face(2, 0); }, at);
        await page.mouse.move(550, 350 + 38 * Math.PI / 180 / .0022, { steps: 4 }); await wait(900);
        for (; presses < 4 && (await lies()); presses++) { await page.mouse.down(); await page.mouse.up(); await wait(1200); }
      }
      return until(async () => (await play())?.script === "running" && !(await lies()), 8000);
    };
    const ready = async () => {
      if (headset) await ev(() => { const c = window.__xr.controllers; c.right.position.set(.1, 1.36, -.3); c.right.quaternion.set(-.087, 0, 0, .996); c.left.position.set(.02, 1.35, -.62); c.left.quaternion.set(-.087, 0, 0, .996); });
      else await page.mouse.move(550, 350, { steps: 4 });
    };
    const fire = async () => { if (headset) await button("right", "trigger", 60); else { await page.mouse.down(); await page.mouse.up(); } };
    if (headset) {
      await ev(() => window.__nswpTest.controls.run("vr"));
      check(await until(() => ev(() => window.__nswpTest.state.xr === "presenting")), "headset: in the made-up headset");
      await ev(() => window.__xr.position.set(0, 1.6, 0));
    } else {
      await ev(() => window.__nswpTest.face(120, 0)); await page.mouse.move(550, 350); await page.mouse.down(); await page.mouse.up(); await wait(800);
    }
    check(await take(), `${name}: taken off the desk it is in hand, its script runs and the desk is empty (${presses} presses)`, await play());
    // By the bunk, looking at it.
    await ready(); await ev(() => { window.__nswpTest.teleport(4.9, 7.2); window.__nswpTest.face(16, -12); }); await wait(4000); await shot("2-in-hand");
    const full = await words(), first = await play();
    for (let i = 0; i < 40 && /^[1-9]/.test((await words()) ?? ""); i++) { await fire(); if (i === 3 || i === 7) await shot(`3-firing-${i + 1}`); await wait(headset ? 40 : 190); }
    const after = await play();
    check(after.sent - first.sent === 30, `${name}: thirty presses that count, thirty rounds (${full} to ${after.words})`, after.sent - first.sent);
    check(after.strikes?.marks > 0 && after.heard.some((h) => h.startsWith("shot")) && after.heard.some((h) => h.startsWith("case")), `${name}: marks where they struck, the shot and its case heard`, { strikes: after.strikes, heard: after.heard });
    await shot("4-marks");
    // The last round spent, it may reload by itself; else as a person does.
    if (!/Reload/.test((await words()) ?? "")) { if (headset) await button("right", "b-button"); else await page.keyboard.press("r"); }
    await wait(700); await shot("5-reloading");
    check(await until(async () => (await words()) === full, 9000), `${name}: reloaded (${await words()})`);
    check([...got].some((p) => p.includes(reloadSound)), `${name}: with the reload sound the owner chose`);
    const press = async (what) => {
      if (headset) { await button("left", "trigger"); return; }
      await page.keyboard.press(what);
    };
    if (headset) { await ev(() => { const g = window.__nswpTest.thing("laser")?.local; if (g) window.__xr.controllers.left.position.set(g[0] - .03, g[1] - .05, g[2] + .19); }); await wait(500); }
    const round = [], look = async (n) => { await wait(n ? 2200 : 300); const l = await lit(); round.push([l.lamp, l.laser].map(Number).join("")); if (n) await shot(n); };
    if (headset) { await press(); await look("6-flashlight"); await press(); await look("7-laser"); await press(); await look("8-both"); await press(); await look(); }
    else { await press("f"); await look("6-flashlight"); await press("t"); await look("8-both"); await press("f"); await look("7-laser"); await press("t"); await look(); }
    check(round.join() === (headset ? "10,01,11,00" : "10,11,01,00"), `${name}: flashlight and laser on and off, by ${headset ? "the front hand's trigger" : "F and T"}`, round);
    // Put away as from the Bag: a press on its tile there.
    const away = await ev((m) => [`bag-offer-${m}-rifle`, `bag-${m}-rifle`].some((id) => window.__nswpTest.controls.run(id)), maker.slice(0, 8));
    check(away && (await until(lies, 6000)) && !(await play())?.item, `${name}: put away, it lies on the desk again`, await play());
    check(await take(), `${name}: and is taken up again (${presses} presses)`, await play());
    await ready(); await wait(600);
    const again = (await play()).sent; await fire();
    check(await until(async () => (await play()).sent > again, 3000), `${name}: and fires again`);
  } catch (e) { check(false, `${name}: ${String(e.message).split("\n")[0]}`); }
  finally {
    check(!faults.length, `${name}: no fault in the page`, faults.slice(0, 2));
    if (top.size) console.log(`     ${name}: asked for from the preview it stands beside: ${[...top].join(" ")}`);
    check(!told.some((m) => m.includes(maker)), `${name}: no relay heard of the key it is signed with (${told.length} messages went out)`);
    check(!told.some((m) => m.startsWith('["EVENT"')), `${name}: nothing was sent to a relay to keep`, told.filter((m) => m.startsWith('["EVENT"')).slice(0, 1).map((m) => m.slice(0, 200)));
    await ctx.close();
  }
}
try { for (const name of cases) await run(name); } finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "The rifle can be tried from this build's own files.");
process.exit(bad ? 1 : 0);
