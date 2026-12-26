// The built Forge as it is served, with an agent's seat opened in it: for the trials in which somebody builds with the person.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT, siteRules, fulfill } from "./lib.mjs";

export const origin = "https://forge.bitblocks.network";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
/** In the page before anything else. `url`: the relay of the seat. */
export const inPage = (url) => {
  // Open from the first moment on: a page that was closed asks whether somebody was building here as soon as it looks for its last world.
  // The Forge itself comes a moment after its page: until then there is nothing to open.
  const opening = setInterval(() => { const guest = window.__forge?.theForge?.()?.guest; if (guest) { guest.allowed.open = true; guest.road.url = url; clearInterval(opening); } }, 4);
  window.__says = "";
  // The clock can be put forward, and stays so when the page is opened again.
  let ahead = 0;
  try { ahead = Number(sessionStorage.getItem("trial-ahead") ?? 0); } catch { /* A frame without a store keeps the real one. */ }
  const real = Date.now;
  Date.now = () => real() + ahead * 1000;
  window.__later = (s) => { ahead = s; sessionStorage.setItem("trial-ahead", String(s)); };
  window.SpeechRecognition = class {
    static async available() { return "available"; }
    start() { setTimeout(() => this.onstart?.(), 0); }
    stop() { const r = [{ transcript: window.__says }]; r.isFinal = true; this.onresult?.({ resultIndex: 0, results: [r] }); this.onend?.(); }
    abort() { setTimeout(() => this.onend?.(), 0); }
  };
};
/** A made-up Quest 3, which can be taken off. */
export async function headset(ctx) {
  const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  // A headset that is taken off gives no pictures; the made-up one goes on with them. They wait until it is on again.
  await ctx.addInitScript(() => {
    const kind = window.XRSession.prototype, ask = kind.requestAnimationFrame, held = [];
    kind.requestAnimationFrame = function (f) { if (!window.__off) return ask.call(this, f); held.push([this, f]); return 0; };
    window.__on = () => { window.__off = false; for (const [of, f] of held.splice(0)) ask.call(of, f); };
  });
}
/** `dist` under the Forge's own address, with its own rules. Nothing else can be reached. */
export async function serveForge(ctx, dist) {
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    let body = readFileSync(file);
    if (file.endsWith("/app.js")) {
      const js = body.toString("utf8"), out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
      if (out === js) throw Error("the engine wasn't found in app.js");
      body = out;
    }
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
}
