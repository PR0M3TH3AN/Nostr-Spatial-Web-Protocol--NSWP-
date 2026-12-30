// A room whose light comes late, is lost on the way, or can't come at all: it is never black, and takes the light as soon as it is there.
// The worker that works the light out is held back, robbed of its answers or missing, on purpose, at the tour's "Window light".
// After building with --quest-tour: node trials/forge-room-light-late.mjs [on time] [late] [lost] [missing] [missing at first] [interrupted]. DIST=<folder> another build,
// SHOTS=<folder> pictures. About a minute, three pages at once. Sealed.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), only = process.argv.slice(2);
/** `hold`: ms before an answer is heard. `lose`: how many answers never are. `missing`: how many workers can't be started. `interrupt`: the graphics are gone for a second. `lit`: whether the light is to be there at the end. */
const cases = { "on time": { lit: true }, late: { hold: 4000, lit: true }, lost: { lose: 1, lit: true }, "missing at first": { missing: 1, lit: true }, missing: { missing: 1e9, lit: false }, interrupted: { interrupt: true, lit: true } };
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-room-light-late: over 3 minutes"); process.exit(2); }, 180000).unref();
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
/** Runs in the page before anything of its own. Only the light's worker is touched. */
function tamper({ hold = 0, lose = 0, missing = 0 }) {
  const Real = window.Worker; window.__light = { started: 0, asked: 0, heard: 0 };
  window.Worker = class extends Real {
    constructor(url, how) {
      const light = String(url).includes("light-worker"), gone = light && window.__light.started++ < missing;
      super(gone ? String(url).replace("light-worker", "no-light-worker") : url, how);
      this.light = light;
    }
    postMessage(...a) { if (this.light) window.__light.asked++; super.postMessage(...a); }
    set onmessage(f) { super.onmessage = this.light ? (e) => { if (window.__light.heard++ >= lose) setTimeout(() => f(e), hold); } : f; }
  };
}
async function run(name) {
  const how = cases[name], ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: "block" });
  try {
    await ctx.addInitScript(tamper, how); await serveForge(ctx, DIST);
    const page = await ctx.newPage(), file = join(SHOTS, "room-light-" + name.replace(/ /g, "-") + ".png");
    /** The wall beside the window and the floor under it, 0 to 255 as seen. */
    const seen = async (keep) => {
      const shot = await page.screenshot(keep && { path: file });
      return page.evaluate(async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0);
        return [[.1, .4], [.5, .8]].map(([x, y]) => { const { data: d } = g.getImageData(x * c.width, y * c.height, 60, 40); let n = 0; for (let k = 0; k < d.length; k += 4) n += .213 * d[k] + .715 * d[k + 1] + .072 * d[k + 2]; return Math.round(n / (d.length / 4)); }); }, shot.toString("base64"));
    };
    const says = () => page.evaluate(() => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "fg-window-hour"); return typeof i?.label === "function" ? i.label() : i?.label; });
    // This exercises the live worker even when both finished hours are available.
    await page.goto(origin + "/?tour=daylight&light=old", { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 60000 });
    await page.waitForTimeout(2600); const soon = await seen(), word = await says();
    if (how.interrupt) await page.evaluate(async () => { const gl = window.__forge.theForge().kit.drawnWith.renderer.getContext(), x = gl.getExtension("WEBGL_lose_context"); x.loseContext(); await new Promise((ok) => setTimeout(ok, 1000)); x.restoreContext(); });
    await page.waitForTimeout(name === "lost" ? 15000 : 8000); const later = await seen(true);
    const lit = await page.evaluate(() => { const { rooms, probes } = window.__forge.theForge().blockout.coatings.shade; return rooms.spread() ? probes.resting() && probes.uniforms.fgProbeEye.value.w === 1 : rooms.uniforms.fgRoomIndirect.value && rooms.uniforms.fgRoomFade.value === 1; }), light = await page.evaluate(() => window.__light);
    console.log("     " + name + ":", JSON.stringify({ soon, word, later, says: await says(), lit, light })); console.log("     " + file);
    check(name + ": the room isn't black while it waits", Math.min(...soon) >= 40, soon);
    check(name + ": nor afterwards", Math.min(...later) >= 40, later);
    check(name + (how.lit ? ": the light is there by then" : ": plain light stays"), lit === how.lit, lit);
    // Without it the wall has about 58 and the floor 44. Light that is there and gives next to nothing isn't there.
    if (how.lit) check(name + ": and one sees it", Math.min(...later) >= 85, later);
  } catch (e) { check(name + ": ran to its end", false, String(e).split("\n")[0]); } finally { await ctx.close(); }
}
const todo = Object.keys(cases).filter((n) => !only.length || only.includes(n));
await Promise.all(Array.from({ length: 3 }, async () => { while (todo.length) await run(todo.shift()); }));
await browser.close(); console.log(bad ? bad + " red" : "all green"); process.exit(bad ? 1 : 0);
