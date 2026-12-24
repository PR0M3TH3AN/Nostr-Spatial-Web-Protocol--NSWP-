// A house goes up around somebody: at a desk and in a made-up headset. The player walks, both have edited, one Undo, and the
// menu's own test "Watch a house go up". Sealed: every host but Forge is refused.
// node --import tsx trials/forge-around-you.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// Its times come from this computer: they rank two builds and say nothing about a Quest.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, siteRules, SEALED, SHOTS } from "./lib.mjs";
import { house } from "../sites/forge/src/watch-house.ts";
import { normalize as recipe, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";
const root = process.cwd(), DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-around-you: over 11 minutes"); process.exit(2); }, 660000).unref();
const world = recipe({ seed: 4, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural" } });
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("groundHere not found in app.js"); return out; };
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 700)); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

async function round(where) {
  const vr = where === "headset", ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  if (vr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/flat.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipeText(world) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    const js = extname(on) === ".js";
    let body = readFileSync(on);
    if (js && /groundHere:\(\)=>/.test(body)) body = opened(body.toString("utf8"));
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|Content Security/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a), say = (n) => where + ": " + n;
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, where + "-" + n + ".png") });
  const row = (id) => ev((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return i ? String(typeof i.label === "function" ? i.label() : i.label) : ""; }, id);
  try {
    await page.goto(WORLD + "/?recipe=/flat.json");
    check(say("the world is ready"), await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000));
    const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await start.isVisible().catch(() => false)) await start.click();
    if (vr) {
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      check(say("in VR"), await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000));
    }
    await ev(() => window.__forge.it().explore(true));
    await until(() => ev(() => { const f = window.__forge.it(); return f.playing && !f.view.active && !f.transitioning && f.ready; }), 15000);
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    await page.waitForTimeout(1500);
    // Each picture's own gap, with and without building.
    await ev(() => { const g = (window.__gaps = { all: [], last: 0 }); const f = window.__forge.it(), was = f.updateEffects.bind(f); f.updateEffects = (dt) => { const t = performance.now(); if (g.last) g.all.push(t - g.last); g.last = t; was(dt); }; });
    const gaps = async () => ev(() => { const a = window.__gaps.all.splice(0).sort((p, q) => q - p); return { frames: a.length, longest: a.slice(0, 5).map((v) => +v.toFixed(1)), middle: +(a[a.length >> 1] ?? 0).toFixed(1) }; });
    await page.waitForTimeout(6000);
    const quiet = await gaps();
    await ev(async () => { window.__b = await window.__forge.builder("Claude"); window.__n = 0; });
    const send = (steps, job = "house") => ev(([steps, job]) => { window.__last = window.__b.run("build", { id: "b" + ++window.__n, job, steps }); return window.__last; }, [steps, job]);
    const root = () => ev(() => window.__nswpTest.state.forge.root), blocks = () => ev(() => window.__forge.recipe().studio?.blocks.length ?? 0), feet = () => ev(() => window.__forge.offset()), here = () => ev(() => window.__nswpTest.where());
    const empty = await root(), from = await here(), parts = house(0, 0, 4.06);
    // The player walks to the side the whole time.
    if (vr) await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0.35, 0)); else await page.keyboard.down("KeyD");
    const first = send(parts[0]);
    check(say("light shapes show first"), await until(() => ev(() => window.__b.figure.group.children.some((o) => o.isInstancedMesh && o.visible && o.count > 3)), 8000));
    await pic("1-shapes");
    const one = await first;
    check(say("the room stands"), one.ok && await blocks() === 1, one);
    if (vr) await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0)); else await page.keyboard.up("KeyD");
    const to = await here();
    check(say("they walked meanwhile"), Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.5, [from, to]);
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    for (const [i, steps] of parts.slice(1).entries()) { const a = await send(steps); check(say("part " + (i + 2)), a.ok, a.ok ? undefined : a); }
    await page.waitForTimeout(500);
    await pic("2-house");
    const busy = await gaps(), figures = await ev(() => Object.fromEntries([...window.__b.landing.figures].sort((a, b) => b[1].most - a[1].most).map(([k, v]) => [k, { n: v.n, most: +v.most.toFixed(1) }])));
    console.log("     " + where + " pictures without building", JSON.stringify(quiet), "\n     with", JSON.stringify(busy), "\n     parts (ms)", JSON.stringify(figures));
    // On the floor of it, and into its wall.
    await ev(() => window.__nswpTest.teleport(2, 1.5));
    await page.waitForTimeout(1500);
    const stand = await feet();
    check(say("they stand on its floor"), Math.abs(stand - 4.06) < 0.1, stand);
    check(say("its wall is solid, its door is open"), await ev(() => !window.__forge.canStand(3.9, 2.4) && window.__forge.canStand(0, 2.9)));
    const near = await send([{ do: "place", kind: "wall", set: { from: [1.5, 1], to: [2.5, 1], y: 4.06, h: 2 } }]);
    check(say("nothing lands on them"), !near.ok && /too near/.test(near.error), near);
    await pic("3-inside");
    // Both have edited: the person changes the light by hand, then takes back one step.
    await ev(() => { window.__nswpTest.teleport(0, 14); window.__nswpTest.face(0, 0); });
    await page.waitForTimeout(800);
    const built = await root();
    await ev(async () => { const f = window.__forge.it(); await f.change({ ...f.blockout.state, sun: 120 }); });
    const both = await root(), more = await send([{ do: "place", kind: "wall", set: { from: [-9, 0], to: [-9, 4], y: 4 } }]);
    await ev(() => window.__forge.it().undo());
    check(say("one Undo takes back only the last command"), built !== both && more.ok && await root() === both);
    await ev(() => window.__forge.it().undo());
    check(say("the next one their own change"), await root() === built);
    const back = await ev(() => window.__b.run("take_back", { id: "back", job: "house" }));
    check(say("taking it back leaves the world as it was"), back.ok && await root() === empty, back);
    await ev(() => window.__b.gone());
    check(say("nothing of the builder is left"), await ev(() => !window.__forge.it().group.getObjectByName("forge-builder")));
    // The menu's own test, in the world made for it.
    if (!vr) {
      await ev(() => window.__forge.it().houseTest());
      check(say("the test begins"), await until(async () => /Nothing is built/.test(await row("fg-house-now")), 60000), await row("fg-house-now"));
      check(say("a house goes up"), await until(async () => /A house goes up/.test(await row("fg-house-now")), 40000));
      await page.waitForTimeout(9000);
      await pic("4-test");
      check(say("it ends by itself"), await until(async () => !!(await row("fg-house-again")), 170000));
      const lines = [await row("fg-house-result-0"), await row("fg-house-result-1"), await row("fg-house-result-2"), await row("fg-house-result-3")];
      console.log("     " + lines.filter(Boolean).join("\n     "));
      check(say("with a result and nothing gone wrong"), /pictures a second/.test(lines[1]) && !lines[3], lines[3]);
      await pic("5-result");
    }
    check(say("no shader failed"), !shaders.length, shaders);
    check(say("no page errors"), !errors.length, errors);
  } catch (e) { bad++; console.log("STOPPED", where, String(e).slice(0, 600)); await pic("stopped").catch(() => {}); } finally { await ctx.close(); }
}
await round("desk");
await round("headset");
await browser.close();
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
