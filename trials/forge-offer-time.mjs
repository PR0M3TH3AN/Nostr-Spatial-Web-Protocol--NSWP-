// How often another device's later world is offered within the 2.5 s the empty map waits on a phone (1.5 s until release 34): a slowed-down phone, relays as far away
// as real ones. Figures, no pass or fail. After building Forge: node --import tsx trials/forge-offer-time.mjs [--short]
import { readFileSync, existsSync } from "node:fs"; import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml" };
setTimeout(() => process.exit(2), 900000).unref();
const opened = readFileSync(dist + "/app.js", "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
const serve = (ctx) => ctx.route("**/*", (route) => { const u = new URL(route.request().url()); if (/^(blob|data):/.test(u.protocol)) return route.continue(); if (u.origin !== origin) return route.abort();
  const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname)); if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
  return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened : readFileSync(file) }); });
const until = async (what, ok = Boolean, ms = 40000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || Date.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const arrive = async (p) => { await p.goto(origin + "/"); await p.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); };
const save = async (p, n, as) => { await until(() => p.evaluate(() => window.__forge.theForge().ready)); await p.evaluate((n) => { const f = window.__forge.theForge(), s = f.blockout.state; return f.change({ ...s, lights: [...s.lights, { x: n * 1500, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] }); }, n); await p.evaluate((as) => window.__nswpTest.controls.run("fg-as", as), as); await until(() => p.evaluate(() => { const s = window.__forge.theForge().keeping.said(); return s?.line + s?.name; }), (l) => l === "In your account" + as); };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const phone = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await serve(phone); await simulateAccount(phone);
const desk = await browser.newContext({ serviceWorkers: "block" }); await serve(desk); await simulateAccount(desk);
await phone.addInitScript(() => { const at = (window.__at = {}); const look = () => { try { const f = window.__forge?.theForge(), s = window.__nswpTest?.controls.view().sections.find((s) => s.id === "my-worlds"), note = String(typeof s?.note === "function" ? s.note() : s?.note), now = Math.round(performance.now()); if (/Checking/.test(note)) at.from ??= now; if (/account revisions/.test(note)) at.list ??= now; if (f?.startOffer?.visible()) { at.card ??= now; at.name ??= f.startOffer.name(); } if (f?.prefix?.length > 6) at.signed ??= now; } catch {} setTimeout(look, 25); }; look(); });
const mine = await phone.newPage(); await arrive(mine); await save(mine, 1, "Island");
const theirs = await desk.newPage(); await arrive(theirs); for (let i = 1; i <= 6; i++) await save(theirs, i, "World " + i); await save(theirs, 7, "Harbor");
await desk.close();
const cdp = await phone.newCDPSession(mine);
const short = process.argv.includes("--short"), nets = [["near", 450, 130], ["mobile", 730, 200], ["slow mobile", 1200, 400]];
const middle = (all) => all.sort((a, b) => a - b)[all.length >> 1];
for (const [net, connect, answer] of short ? nets.slice(2) : nets) for (const rate of short ? [4] : [1, 4, 6]) {
  const out = [];
  for (let i = 0; i < (short ? 2 : 10); i++) {
    kept.connect = connect; kept.late = () => answer;
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await arrive(mine);
    out.push(await until(() => mine.evaluate(() => window.__at), (a) => a?.card && a.list, 60000));
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
  const list = out.map((a) => a.list - a.signed), card = out.map((a) => a.card - a.signed);
  console.log(`${net} (${connect} ms to reach a relay, ${answer} ms an answer), processor slowed ${rate}x: in time ${out.filter((a) => a.name === "Harbor").length} of ${out.length} · the list after ${middle([...list])} ms (${Math.min(...list)} to ${Math.max(...list)}) · the card after ${middle([...card])} ms (${Math.min(...card)} to ${Math.max(...card)})`);
}
await browser.close(); process.exit(0);
