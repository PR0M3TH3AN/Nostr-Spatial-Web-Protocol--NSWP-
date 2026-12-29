// The plant panel as a person uses it: a variation begun, shaped with a held slider, found again on the shelf and planted.
//   node --import tsx trials/forge-plant-variation.mjs [pictures folder]
// Needs the Forge built with the live site's options: node --import tsx sites/forge/build.mjs --tree-gen --build-mode
// Sealed: every other host is refused, and the relays are stand-ins inside this file.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createHash } from "node:crypto";
import { pressTool } from "./forge-tools.mjs";
import { ROOT, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
setTimeout(() => { console.error("too long"); process.exit(2); }, 280000).unref();
const W = "https://forge.localhost", D = resolve(process.env.FORGE_DIST ?? join(ROOT, "sites/forge/dist")), SHOTS = process.argv[2];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const b = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", ...GRAPHICS] });
const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
await c.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => { try { const m = JSON.parse(String(raw)); if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]])); if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""])); } catch {} }));
await c.route("**/*", (route) => {
  const at = new URL(route.request().url());
  if (["data:", "blob:"].includes(at.protocol)) return route.continue();
  if (at.origin !== W) return route.abort();
  const on = normalize(join(D, at.pathname.endsWith("/") ? at.pathname + "index.html" : at.pathname));
  if (!on.startsWith(D) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "no" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(D)(at.pathname), body: readFileSync(on) });
});
const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
await p.goto(W + "/?new=1", { timeout: 90000 });
const forge = () => p.evaluate(() => window.__nswpTest?.state?.forge);
for (let i = 0; i < 300 && !(await forge().catch(() => null))?.ready; i++) await p.waitForTimeout(300);
const dock = p.getByLabel("Forge workspace"), ins = p.getByLabel("Forge inspector", { exact: true });
const at = (id) => ins.locator(`[data-id="fg-plant-${id}"]`);
let n = 0; const shot = async (name) => SHOTS && p.screenshot({ path: join(SHOTS, `${String(++n).padStart(2, "0")}-${name}.png`) });
const studio = () => p.evaluate(() => { const s = window.__forge.recipe().studio; return { garden: s?.paint?.garden, plants: (s?.plants ?? []).map((q) => [q.kind, !!q.form]), marks: s?.marks?.length }; });
const pic = async () => createHash("sha1").update(await at("preview").locator("canvas").evaluate((x) => [x.dataset.loaded, x.toDataURL()].join())).digest("hex").slice(0, 8) + "/" + await at("preview").locator("canvas").getAttribute("data-loaded");
const settle = async (ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await at("preview").locator("canvas").getAttribute("data-loaded").catch(() => 0) === "true") break; await p.waitForTimeout(50); } return Date.now() - t; };
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 700)); if (!ok) bad++; };
const log = (...a) => console.log(...a.map((x) => typeof x === "string" ? x : JSON.stringify(x)));
const step = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).split("\n")[0]); await shot("failed-" + name); } };
const tiles = () => ins.locator('[data-id^="fg-plant-result-"]:visible').evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
/** How tall the plant is in the picture: from its highest to its lowest dark or green dot in the middle. */
const tall = () => at("preview").locator("canvas").evaluate((c) => { const g = c.getContext("2d"), d = g.getImageData(60, 0, 120, 212).data, sky = g.getImageData(1, 0, 1, 212).data; let top = 212;
  for (let y = 0; y < 212 && top === 212; y++) for (let x = 0; x < 120; x++) { const i = 4 * (x + 120 * y); if (Math.abs(d[i] - sky[4 * y]) + Math.abs(d[i + 1] - sky[4 * y + 1]) + Math.abs(d[i + 2] - sky[4 * y + 2]) > 60) { top = y; break; } } return 221 - top; });
const range = (name) => ins.getByRole("slider", { name, exact: true }).first();
const paint = async (x, y) => { const was = (await studio()).plants.length; await p.mouse.move(x, y); await p.waitForTimeout(150); await p.mouse.down(); await p.mouse.move(x + 60, y + 10, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(1500); return (await studio()).plants.slice(was).map(([k]) => k); };
/** Drags a slider and looks at the picture while it is still held. */
async function drag(name, from, to) {
  const r = await range(name).boundingBox(), seen = [], blank = []; const x = (v) => r.x + 8 + (r.width - 16) * v;
  await p.mouse.move(x(from), r.y + r.height / 2); await p.mouse.down();
  for (let i = 1; i <= 24; i++) { await p.mouse.move(x(from + (to - from) * i / 24), r.y + r.height / 2); await p.waitForTimeout(120); seen.push((await pic()).slice(0, 8)); blank.push(await tall() < 12); }
  const world = JSON.stringify((await studio()).garden); await p.mouse.up(); await p.waitForTimeout(300); await settle(); await p.waitForTimeout(200);
  return { pictures: new Set(seen).size, blank: blank.filter(Boolean).length, untouched: world };
}
check("the Forge is ready", (await forge())?.ready);
await step("a birch in hand", async () => {
  await pressTool(dock, "Plant"); await p.waitForTimeout(800);
  if (!await at("nav-library").count()) throw Error("this build has no plant panel: build it with --tree-gen --build-mode");
  await ins.locator('[data-id^="fg-plant-result-"]').filter({ hasText: "Silver Birch" }).first().click({ timeout: 8000 }); await p.waitForTimeout(800);
  check("a birch is planted", (await paint(650, 620)).every((k) => k === "treeA"));
});
await step("a variation", async () => {
  await at("new-group").click({ timeout: 5000 }); await p.waitForTimeout(1200); await settle(); await shot("variation");
  check("it has a name of its own", /Silver Birch 2/.test(await at("preview").innerText()) && await ins.getByText(/All Silver Birch 2 plants/).count() === 1, await at("preview").innerText());
});
await step("held sliders", async () => {
  for (const [name, from, to] of [["Width", .46, .2], ["Leaf colour", .5, .8], ["Fullness", .99, .5], ["Rotation", .02, .6]]) {
    const before = await pic(), had = JSON.stringify((await studio()).garden), d = await drag(name, from, to);
    check(name + ": the picture follows while it is held", d.pictures >= 2, d.pictures); check(name + ": never blank in between", !d.blank, d.blank);
    const now = JSON.stringify((await studio()).garden); check(name + ": the world waits for the release, and has it then", d.untouched === had && now !== had, [had, d.untouched, now]); check(name + ": the picture stays changed", await pic() !== before);
  }
  const was = await tall(); await drag("Height", .73, .2); const low = await tall(); await shot("low"); await drag("Height", .2, .98); const high = await tall(); await shot("high");
  check("a lower plant is lower in the picture and a taller one taller", low < was * .7 && high > was * 1.1, [low, was, high]);
});
await step("off to the shelf without planting", async () => {
  await at("back").click({ timeout: 4000 }); await p.waitForTimeout(600); const all = await tiles(); await shot("shelf");
  check("the variation stands on the shelf beside the birch", all.slice(0, 2).join() === "Silver Birch In This World,Silver Birch 2 Your Variation" || /Silver Birch 2.*variation/i.test(all.slice(0, 2).join()), all.slice(0, 3));
  await ins.locator('[data-id^="fg-plant-result-"]').filter({ hasText: "Silver Birch 2" }).first().click({ timeout: 4000 }); await p.waitForTimeout(700); await shot("in-hand");
  const kinds = await paint(900, 700); check("pressed there, it is what gets planted", kinds.length && kinds.every((k) => k === "treeB"), kinds); await shot("planted");
});
await step("Done goes on to planting", async () => {
  await at("new-group").click({ timeout: 4000 }); await p.waitForTimeout(1000);
  check("the third one is the third", /Silver Birch 3/.test(await at("preview").innerText()));
  await ins.getByRole("button", { name: "Close", exact: true }).click({ timeout: 4000 }); await p.waitForTimeout(800); await shot("done");
  check("the brush is there with it", await ins.isVisible() && /Silver Birch 3/.test(await at("preview").innerText()));
  const kinds = await paint(1000, 500); check("and plants it", kinds.length && kinds.every((k) => k === "treeC"), kinds);
});
await step("off the shelf again", async () => {
  await at("new-group").click({ timeout: 4000 }); await p.waitForTimeout(1000); await at("done").click({ timeout: 4000 }); await p.waitForTimeout(600);
  await at("forget").click({ timeout: 4000 }); await p.waitForTimeout(900); const g = Object.keys((await studio()).garden); check("a variation nobody planted can be removed", g.join() === "treeA,treeB,treeC", g);
});
check("no page errors", !errs.length, errs); await b.close(); console.log(bad ? bad + " failed" : "all ok"); process.exit(bad ? 1 : 0);
