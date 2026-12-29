// Whether the walls of the guard quarters show their close-up layer in a headset: grain, bubbles, tie holes, brick joints.
//
//   node trials/forge-guard-close.mjs <dist> <out> [case …]      after a build with --quest-tour; no server, no login, under a minute
//
// The layer comes in after the room is there, and if it doesn't, the walls are smooth and everything else is as always: easy to miss.
// So this stands at three walls with each eye's picture as a Quest 3S gets it, takes one with the layer and one with it switched off
// in the page, and fails when the two are too alike, or when the menu says something else than the picture.
//
// Cases: headset (default), file-gone (the pictures' file isn't there: the device makes them), nothing (they can't come in any way: the
// menu has to say so, and the walls have to be there all the same).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg = join(ROOT, "sites/forge/dist"), outArg = join(ROOT, ".shots/guard-close"), ...asked] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), cases = asked.length ? asked : ["headset", "file-gone", "nothing"], origin = "https://forge.bitblocks.network", headers = siteRules(dist);
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
/** Where a person stands and looks, and how much of the picture has to be different at least, in a thousand points. */
const walls = { concrete: [6.7, 1.5, 6.9, 270], "broken plaster": [6.6, 1.6, 5.9, 270], "tiles by the bunk": [5.8, 1.5, 4.75, 345] };
const LEAST = 60;

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0;
const check = (good, text) => { console.log((good ? "ok   " : "FAIL ") + text); if (!good) bad++; };

async function run(name) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: "block", userAgent: QUEST });
  await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript((nothing) => {
    // A headset makes programs beside the page and says when they are done; this computer's Chrome may not. And once VR has begun it gives the page itself no more pictures.
    const P = WebGL2RenderingContext.prototype, ext = P.getExtension, get = P.getProgramParameter, link = P.linkProgram, at = new WeakMap();
    P.getExtension = function (n) { return n === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: 0x91b1 } : ext.call(this, n); };
    P.linkProgram = function (p) { link.call(this, p); at.set(p, performance.now()); };
    P.getProgramParameter = function (p, n) { return n === 0x91b1 ? performance.now() - at.get(p) > 300 : get.call(this, p, n); };
    if (!nothing) return;
    const W = window.Worker;
    window.Worker = class extends W { postMessage(m, ...r) { if (m === "close-walls") setTimeout(() => this.onerror?.(new Event("error", { cancelable: true })), 20); else super.postMessage(m, ...r); } };
  }, name === "nothing");
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    const path = url.pathname, file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(dist + sep) || !existsSync(file) || (name !== "headset" && path.startsWith("/walls/"))) return route.abort();
    // The trial's own handle on the Forge, for switching the layer off.
    const body = file.endsWith("/app.js") ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(file);
    return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  const page = await ctx.newPage(), shaders = [];
  page.on("console", (m) => { if (m.type() === "error" && /shader|program/i.test(m.text())) shaders.push(m.text().slice(0, 200)); });
  const fine = () => page.evaluate(() => window.__nswpTest.state["forge-fine"]);
  const label = (id) => page.evaluate((id) => { const row = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((r) => r.id === id); return row && (typeof row.label === "function" ? row.label() : row.label); }, id);
  try {
    await page.goto(origin + "/?tour=guard", { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 60_000 });
    await page.evaluate(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", undefined, { timeout: 20_000 });
    const wanted = name === "nothing" ? "failed" : "drawn";
    await page.waitForFunction((w) => window.__nswpTest.state["forge-fine"]?.state === w, wanted, { timeout: 25_000 }).catch(() => {});
    const told = await fine(), grain = await label("fg-close-grain");
    check(told?.state === wanted, `${name}: the page says ${JSON.stringify(told)}`);
    check(grain === "Fine grain · " + (wanted === "drawn" ? "On" : "Couldn't be made here"), `${name}: the menu says "${grain}"`);
    check(!!(await label("fg-close-again")) === (wanted === "failed"), `${name}: another try is offered only where it failed`);
    // Nothing may move between two pictures but the layer: a steady bulb, no dust.
    for (const [id, still] of [["fg-evening-flicker", "Steady"], ["fg-evening-dust", "Off"]]) for (let i = 0; i < 6 && !(await label(id))?.endsWith(still); i++) { await page.evaluate((id) => window.__nswpTest.controls.run(id), id); await page.waitForTimeout(100); }
    // Only the headset case looks at all walls. The other two are about how the layer comes, or doesn't.
    for (const [wall, [x, y, z, yaw]] of Object.entries(walls).slice(0, name === "headset" ? 3 : 1)) {
      await page.evaluate(([x, y, z, yaw]) => { window.__xr.position.y = y; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, 0); }, [x, y, z, yaw]);
      await page.waitForTimeout(700);
      const shot = join(out, `${name}-${wall.replaceAll(" ", "-")}`), has = await page.screenshot({ path: shot + ".png" });
      const light = await page.evaluate(async (a) => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(a), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) n += d[k] + d[k + 1] + d[k + 2]; return n / (d.length * .75); }, has.toString("base64"));
      check(light > 8, `${name}, ${wall}: the wall is there (${light.toFixed(0)} of 255 bright)`);
      const strength = (on) => page.evaluate((on) => { const d = window.__forge.theForge().blockout.coatings.fine, u = d.uniforms.fineStrength, c = d.close.uniforms.closeSheets; window.__had ??= c.value; u.value = on ? 1 : 0; c.value = on && window.__had; }, on);
      await strength(false); await page.waitForTimeout(150);
      const without = await page.screenshot({ path: shot + "-without.png" });
      await strength(true);
      const share = await page.evaluate(async ([a, b]) => {
        const [p, q] = await Promise.all([a, b].map(async (s) => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }));
        let n = 0; for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 9) n++; return Math.round(4000 * n / p.length);
      }, [has.toString("base64"), without.toString("base64")]);
      // Without the layer the same measure has to find nothing, or it would find something always.
      if (wanted === "drawn") check(share >= LEAST, `${name}, ${wall}: ${share} of 1000 points are the layer's (at least ${LEAST})`);
      else check(share < LEAST / 2, `${name}, ${wall}: ${share} of 1000 points differ where there is no layer (less than ${LEAST / 2})`);
    }
    check(!shaders.length, `${name}: no shader was turned down${shaders.length ? ": " + shaders[0] : ""}`);
  } catch (e) { check(false, `${name}: ${String(e.message).split("\n")[0]}`); }
  await ctx.close();
}
try { await Promise.all(cases.map(run)); } finally { await browser.close(); }
writeFileSync(join(out, "result.txt"), bad ? `${bad} failed\n` : "all good\n");
console.log(bad ? `${bad} failed` : "The walls have their close-up layer.");
process.exit(bad ? 1 : 0);
