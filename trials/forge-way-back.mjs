// The way back from a release: a world sculpted in this build opens in the one before it, word for word, with the same ground, and one can go on.
// A guest; no outside network. OLD=<the live build's folder> node --import tsx trials/forge-way-back.mjs     (after building Forge; DIST=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { newRecipe, normalize as checked } from "../sites/forge/src/voxel/recipe.ts";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const made = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
if (!process.env.OLD) throw Error("OLD=<the live build's folder> is missing.");
let dist = made, origin = "https://forge.bitblocks.network";
setTimeout(() => { console.error("way-back: over 4 minutes"); process.exit(2); }, 240000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".css": "text/css" };
let bad = 0, saved = "";
// A hill 14 m high over a tunnel 4 m high with 4 m of ground on it, a lump on the tunnel's floor, and another on the hill 6 m along.
const HILL = 14000, FLOOR = 6000, world = checked({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [
  { id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, FLOOR + 2000, 0], [9000, FLOOR + 2000, 0]] }, { id: 2, op: "add", radiusMm: 700, pointsMm: [[0, FLOOR + 100, 0]] }, { id: 3, op: "add", radiusMm: 900, pointsMm: [[6, HILL / 1000, 0].map((v) => v * 1000)] }] });
const check = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, ok || got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
// The page's own engine, for this trial only.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine wasn't found in app.js"); return out; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/cave.json") return fulfill(route, { status: 200, contentType: "application/json", body: JSON.stringify(world) });
    if (u.pathname === "/saved.json") return fulfill(route, { status: 200, contentType: "application/json", body: saved });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const body = readFileSync(file);
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened(body.toString("utf8")) : body });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await what()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const arrive = async (name = "/cave.json") => { await page.goto(origin + "/?recipe=" + name); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 }); await settled(); };
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.pending; }));
  await arrive();
  if (await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(false)); await settled(); }
  // What a ray finds on the finished meshes, straight up or down from a height, in mm.
  const look = (x, y, z, up) => ev(([x, y, z, up]) => { const f = window.__forge.it(), V = f.brush.position.constructor, p = f.hit(f.group.localToWorld(new V(x, y, z)), new V(0, up ? 1 : -1, 0)); return p && Math.round(p.y * 1000); }, [x, y, z, up]);
  const places = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].flatMap((x) => [-1, 0, 1].map((z) => [x, z]));
  const measure = async () => { const out = { floor: [], roof: [], hill: [] }; for (const [x, z] of places) { out.floor.push(await look(x, 8.5, z)); out.roof.push(await look(x, 8.5, z, true)); out.hill.push(await look(x, 20, z)); } return out; };
  const smooth = (x, y, z, up) => ev(async ([x, y, z, up]) => { const f = window.__forge.it(), V = f.brush.position.constructor; f.useShape(); f.mode = "smooth"; f.volume = false; f.strength = 3; f.radiusM = 2.5; const p = f.hit(f.group.localToWorld(new V(x, y, z)), new V(0, up ? 1 : -1, 0)); const n = f.recipe().edits.length, began = f.begin(p, "mouse"); if (began) { f.extend(new V(p.x + 0.8, p.y, p.z)); await f.end(); } return { began, more: f.recipe().edits.length - n, last: f.recipe().edits.at(-1) }; }, [x, y, z, up]);
  const eye = async (name) => { if (!process.env.SHOTS) return; await ev(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let c; top.traverse((o) => { if (o.isPerspectiveCamera && !c) c = o; }); const f = window.__forge.it(), V = f.brush.position.constructor, p = f.group.localToWorld(new V(-5, 6, 0)); (c.parent.isScene ? c : c.parent).position.set(p.x, p.y, p.z); }); await page.waitForTimeout(1200); await page.screenshot({ path: join(process.env.SHOTS, name + ".png") }); };
  const was = await measure();
  check("the tunnel, its lump and the hill are there", was.floor[10] > FLOOR + 500 && was.roof.every((y) => y > FLOOR + 3000 && y < HILL - 3000) && was.hill.every((y) => Math.abs(y - HILL) < 5), was);
  await eye("before");
  const first = await smooth(0, 8.5, 0); await settled();
  const now = await measure();
  check("the floor took a stroke, a ball without a profile", first.began && first.more === 1 && !first.last.profile, first);
  check("the lump is lower", now.floor[10] < was.floor[10] - 150, [was.floor[10], now.floor[10]]);
  check("the roof hasn't moved", now.roof.join() === was.roof.join(), [was.roof, now.roof]);
  check("the hill above hasn't moved", now.hill.join() === was.hill.join(), [was.hill, now.hill]);
  await eye("after");
  const ceiling = await smooth(0, 8.5, 0, true); await settled();
  check("the ceiling: nothing changes", !ceiling.began && ceiling.more === 0 && JSON.stringify(await measure()) === JSON.stringify(now), ceiling);
  check("and it says why", await ev(() => /not on walls and ceilings/.test(window.__forge.it().refused.why)));
  // From above, over the tunnel: the lump comes down, and the tunnel stays as it is.
  const over = async () => { const out = { lump: await look(6, 20, 0), roof: [], floor: [] }; for (const x of [3, 4, 5, 6, 7, 8]) for (const z of [-1, 0, 1]) { out.roof.push(await look(x, 8, z, true)); out.floor.push(await look(x, 8, z)); } return out; };
  const above = await over(), top = await smooth(6, 20, 0); await settled(); const then = await over();
  check("over the tunnel the stroke is a ball that ends above it", top.began && top.more === 1 && !top.last.profile, top);
  check("the lump on the hill is lower", then.lump < above.lump - 150, [above.lump, then.lump]);
  check("the tunnel below it hasn't moved", then.roof.join() === above.roof.join() && then.floor.join() === above.floor.join(), [above, then]);
  const open = await smooth(0, 20, 6);
  check("beside the tunnel Smooth is as before", open.began && open.last.profile?.curve === "round" && open.last.radiusMm === 2500, open);
  // The way back: the same world, as release 30 writes it, in the Forge from before.
  await settled();
  const big = await ev(async () => { const f = window.__forge.it(), V = f.brush.position.constructor; f.useShape(); f.mode = "add"; f.volume = false; f.radiusM = 8; const p = f.hit(f.group.localToWorld(new V(0, 20, -20)), new V(0, -1, 0)), n = f.recipe().edits.length, b = f.begin(p, "mouse"); if (b) { f.extend(new V(p.x + 3, p.y, p.z)); await f.end(); } return { b, more: f.recipe().edits.length - n }; });
  await settled(); check("a hill is raised beside it", big.b && big.more === 1, big);
  const state = () => ev(() => { const f = window.__forge.it(), r = f.recipe(); return { text: JSON.stringify(r), root: f.root, format: r.format ?? 0, edits: r.edits.length }; });
  const spots = [[-8, 0], [-3, 1], [0, 0], [3, -1], [6, 0], [6, 1], [0, 6], [0, -20], [4, -20], [0, -14]];
  const tops = async () => { const out = []; for (const [x, z] of spots) out.push(await look(x, 23, z), await look(x, 8, z), await look(x, 8, z, true)); return out; };
  const end = await state(), ground = await tops(), text = await ev(() => JSON.stringify(window.__forge.it().recipe()));
  saved = text; dist = resolve(process.env.OLD); await arrive("/saved.json");
  if (await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(false)); await settled(); }
  check("it is the older build that has it open", readFileSync(join(dist, "nswp-build.json"), "utf8") !== readFileSync(join(made, "nswp-build.json"), "utf8"));
  const before = await state(), older = await tops();
  check("the older Forge has the same world, word for word", before.text === end.text && end.edits > world.edits.length, [before.format, end.format, before.edits, end.edits]);
  check("and draws the same ground, on the hill, on the cave's floor and on its ceiling", older.join() === ground.join(), [ground, older]);
  const again = await smooth(0, 8.5, 0); await settled();
  check("one can go on sculpting there", again.began && again.more === 1, again);
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
