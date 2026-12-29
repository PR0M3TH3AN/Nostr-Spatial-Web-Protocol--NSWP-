// A wall's program leaves out what its room has no use for (sites/forge/src/light-programs.ts). What is switched on later gets its program
// beside the page: the old one draws on until the new one is there, and no picture waits for it.
//
//   node trials/forge-wall-parts.mjs <quest-tour build> [out]      after building; no server, no login. A minute and a half.
//
// In the guard room, in a headset, by the menu's own rows. Told are the longest picture, what the page itself worked on it, how long the
// walls took to change over, and whether they were drawn all the while. Then the same room on a chip that turns the longer program down:
// the walls stay as they are, the row says that the part is off, and it isn't tried again.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, out] = process.argv.slice(2);
if (!dist) throw Error("Expected <quest-tour build> [out]");
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0;
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1680, height: 880 }, deviceScaleFactor: 1, userAgent: QUEST }), errors = [];
  await ctx.routeWebSocket(/^wss?:/, (w) => w.close());
  await headset(ctx);
  await serveForge(ctx, resolve(dist));
  // Linked again without its colour part, a program fails for good, as one does that a headset has no room for.
  await ctx.addInitScript(() => { const P = WebGL2RenderingContext.prototype, text = new WeakMap(), of = new WeakMap(), was = { s: P.shaderSource, a: P.attachShader, l: P.linkProgram }; window.__turnedDown = 0;
    P.shaderSource = function (a, t) { text.set(a, t); return was.s.call(this, a, t); };
    P.attachShader = function (p, a) { if (this.getShaderParameter(a, this.SHADER_TYPE) === this.FRAGMENT_SHADER) of.set(p, a); return was.a.call(this, p, a); };
    P.linkProgram = function (p) { const a = of.get(p), t = text.get(a) ?? ""; if (window.__small && /coatTable/.test(t) && /uniform highp sampler2DArray coatStack/.test(t) && !/#define FG_NO_MIRRORS/.test(t)) { this.detachShader(p, a); window.__turnedDown++; } return was.l.call(this, p); }; });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 600)); });
  const enter = async () => {
    await page.goto(origin + "/?tour=guard");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().ready);
    await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await page.waitForFunction(() => !window.__forge.theForge().settling && !!window.__forge.theForge().group.getObjectByName("forge-damage"));
    await page.evaluate(() => { window.__forge.theForge().frameBudget.hold(); window.__xr.position.y = 1.5; window.__nswpTest.teleport(5, 5.8); window.__nswpTest.face(200, 0); });
  };
  await enter();
  await page.evaluate(() => { const f = window.__forge.theForge(), r = f.renderer, draw = r.render, wall = f.blockout.boxes.material;
    let last = 0; const log = (window.__log = []), linked = () => { try { return r.properties.get(wall).currentProgram?.program; } catch { /* Between two. */ } };
    r.render = function (scene, camera) { const main = scene === f.kit.scene && camera === f.kit.drawnWith.camera, start = performance.now(); draw.call(this, scene, camera);
      if (main) { const s = f.blockout.coatings.shade.programs, u = f.fx.probe.uniforms; log.push({ at: start, gap: last ? start - last : 0, work: performance.now() - start, wall: !!linked(), parts: Object.entries(s.shown).filter(([, on]) => on).map(([n]) => n).join(" "), preparing: s.preparing, mirror: u.roomAuto.value ? u.roomMix.value : -1, alive: r.info.programs.length }); last = start; } };
  });
  await page.waitForTimeout(5000);
  const row = (id) => page.evaluate((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return typeof i.label === "function" ? i.label() : i.label; }, id);
  const worst = (l, k) => Math.max(0, ...l.map((x) => x[k])).toFixed(1);
  const quiet = await page.evaluate(() => window.__log.splice(0).slice(30));
  console.log(`as it opens                  longest ${worst(quiet, "gap")} ms, page's own work ${worst(quiet, "work")} ms; ${quiet.at(-1).alive} programs; ${quiet.at(-1).parts}`);
  // What a wall's change costs is judged against the same press again, when nothing has to be made any more.
  for (const [name, id, label, part] of [["mirrors on", "fg-close-mirror", "Room and lamps", "noMirrors"], ["full close-up detail", "fg-close-quality", "Full", "cheapClose"], ["mirrors off", "fg-close-mirror", "Off", "noMirrors"], ["the cheaper kind", "fg-close-quality", "Cheaper", "cheapClose"]]) {
    await page.evaluate(() => { window.__log.length = 0; });
    const want = !["Off", "Cheaper"].includes(label);
    for (let i = 0; !(await row(id)).endsWith(" · " + label); i++) { if (i > 4) throw Error(id + " never says " + label); await page.evaluate((id) => window.__nswpTest.controls.run(id), id); }
    await page.waitForFunction(([part, want]) => { const x = window.__log.at(-1); return x && x.parts.split(" ").includes(part) !== want && !x.preparing; }, [part, want]).catch(() => { throw Error(name + ": the walls never changed over."); });
    if (name === "mirrors on") await page.waitForFunction(() => window.__log.at(-1).mirror >= 1);
    await page.waitForTimeout(1500);
    const log = await page.evaluate(() => window.__log.splice(0)), over = log.findIndex((x) => x.parts.split(" ").includes(part) !== want), seen = log.filter((x) => x.mirror >= 0), gone = log.filter((x) => !x.wall).length;
    console.log(`${name.padEnd(28)} longest ${worst(log, "gap")} ms, page's own work ${worst(log, "work")} ms; changed over after ${Math.round(log[over].at - log[0].at)} ms${name === "mirrors on" ? `, reflections from ${Math.round(seen[0].at - log[0].at)} ms on at ${seen[0].mirror.toFixed(2)}` : ""}; ${log.at(-1).alive} programs${gone ? `; ${gone} pictures WITHOUT the walls` : ""}`);
    if (gone) bad++;
    // They come up gently, and not before the walls can show them.
    if (name === "mirrors on" && (log.some((x, i) => i < over && x.mirror >= 0) || seen[0].mirror > .3)) { bad++; console.log("  the reflections didn't come up gently"); }
    if (out) { mkdirSync(resolve(out), { recursive: true }); writeFileSync(`${resolve(out)}/${name.replace(/\W+/g, "-")}.png`, await page.screenshot()); }
  }
  // The same press on a chip with too little room. A program that was made already isn't made again, so the page is opened anew.
  await enter();
  await page.waitForTimeout(3000);
  const wall = () => page.evaluate(() => { const f = window.__forge.theForge(), p = f.renderer.properties.get(f.blockout.boxes.material).currentProgram?.program, gl = f.renderer.getContext(); return !!p && gl.getProgramParameter(p, gl.LINK_STATUS); });
  const keep = async (name) => { if (out) writeFileSync(`${resolve(out)}/turned-down-${name}.png`, await page.screenshot()); };
  await keep("before");
  await page.evaluate(() => { window.__small = true; });
  for (const again of [false, true]) {
    for (let i = 0; !(await row("fg-close-mirror")).endsWith(" · Room and lamps"); i++) { if (i > 4) throw Error("The mirrors can't be asked for"); await page.evaluate(() => window.__nswpTest.controls.run("fg-close-mirror")); }
    for (const from = Date.now(); !(await row("fg-close-mirror")).endsWith(" · Off"); await page.waitForTimeout(50)) if (Date.now() - from > 30000) { bad++; console.log("  the row goes on saying " + (await row("fg-close-mirror"))); break; }
    await page.waitForTimeout(1500);
    const now = await page.evaluate(() => ({ tried: window.__turnedDown, settled: window.__forge.theForge().blockout.coatings.shade.programs.settled })), stands = await wall();
    console.log(`turned down${again ? ", asked again" : ""}`.padEnd(28), `tried ${now.tried} programs; ${stands ? "the walls are drawn" : "the walls are GONE"}; ${await row("fg-close-mirror")}`);
    if (!stands || !now.settled || now.tried !== 1) { bad++; console.log("  not as it should be", JSON.stringify(now)); }
  }
  await keep("after");
  if (errors.length) { bad++; console.log(errors.slice(0, 4)); }
} finally { await browser.close(); }
if (bad) { console.log("NOT RIGHT: " + bad); process.exitCode = 1; }
