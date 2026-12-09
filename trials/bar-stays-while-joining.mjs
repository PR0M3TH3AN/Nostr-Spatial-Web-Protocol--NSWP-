// The bar doesn't move while an arrival joins the room (room-controls.ts, `room-join`): a visitor arriving is joined by
// themselves, which takes a few seconds, and Join/Leave stays on the bar the whole time (faint, "Joining…", while the
// join is on its way), so nothing on the bar moves under a press. Before, it was hidden while joining and came back as
// Leave: the centred bar grew by one key and every key moved half a key (BitPortal's cyberspace-address trial pressed
// where Home had been).
//
// One visitor, in this checkout's Gallery as built, at the top of a tab, with this script as the stand-in relay. From the
// bar's first sight (once its keys have risen into place: the bar's own arrival, with motion on), every 50 ms for 4 s: the bar's keys, and where each stands. What should hold:
//   - the first key's box at first sight is its box 3 s later;
//   - the keys are the same keys, in the same places, all along (a key's words may change: Joining… to Leave);
//   - while it joins, Joining…, Mic and Chat are clearly faint, and whole once the room is joined;
//   - the visitor did arrive in the room (it is still joining as they arrive, not left out).
//
//   npm run build && npm run trial -- trials/bar-stays-while-joining.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(got ?? null).slice(0, 600)}`}`);
};
setTimeout(() => {
  console.error("bar-stays-while-joining: over four minutes, stopped: something waited with no end");
  process.exit(2);
}, 4 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  // The stand-in relay: it keeps nothing and says yes to everything; the room is this one visitor's alone.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1]?.id, true, ""]));
    else if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // The bar's keys as drawn: each key's id from the menu's own description, its words, and where it stands.
  const bar = () => page.evaluate(() => {
    const hud = document.querySelector("nswp-hud");
    const root = hud?.shadowRoot ?? hud;
    const keys = [...(root?.querySelectorAll(".hotbar button") ?? [])].filter((b) => b.checkVisibility());
    const ids = (window.__nswpTest?.controls?.view?.().hotbar ?? []).map((h) => h.id);
    // The keys rise into place as the bar first appears (hud.ts, `rise`, with motion on): seen once that is done.
    const still = keys.every((b) => b.getAnimations({ subtree: true }).every((a) => a.playState !== "running"));
    return { ids, still, keys: keys.map((b) => { const r = b.getBoundingClientRect(); return { label: b.getAttribute("aria-label") ?? b.textContent?.trim() ?? "", x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), opacity: Number(getComputedStyle(b).opacity) }; }) };
  }).catch(() => null);

  await page.goto(`${WORLD}/`, { timeout: 120000 });
  // From the bar's first sight.
  let first = null;
  const t0 = Date.now();
  while (!first && Date.now() - t0 < 60000) {
    const b = await bar();
    if (b && b.keys.length > 0 && b.still) first = { at: Date.now(), ...b };
    else await page.waitForTimeout(50);
  }
  check("the bar is seen", !!first, null);
  const seen = [];
  let at3 = null;
  while (first && Date.now() - first.at < 4000) {
    const b = await bar();
    if (b) {
      seen.push({ ms: Date.now() - first.at, ...b });
      if (!at3 && Date.now() - first.at >= 3000) at3 = b;
    }
    await page.waitForTimeout(50);
  }
  const place = (k) => `${k.x},${k.y},${k.w}`;
  const firstKey = first?.keys[0] ?? null;
  const laterKey = at3?.keys[0] ?? null;
  check("the first key's box at first sight is its box 3 s later", !!firstKey && !!laterKey && place(firstKey) === place(laterKey), { first: firstKey, later: laterKey });
  const moved = seen.filter((s) => s.keys.length !== first.keys.length || s.keys.some((k, i) => place(k) !== place(first.keys[i])) || s.ids.join() !== first.ids.join());
  check("the same keys in the same places all along, while the arrival joins", moved.length === 0, { first: { ids: first?.ids, keys: first?.keys }, changed: moved.slice(0, 3) });
  check("Join/Leave is on the bar from its first sight", !!first?.ids.includes("room-join"), first?.ids);
  // Waiting keys look it: dimmed while the room is joined (hud.ts, `.key.faint`), whole once it is.
  const waiting = first?.keys.filter((k) => /^(Joining the room|Turn microphone|Chat)/.test(k.label)) ?? [];
  check("while it joins, Joining…, Mic and Chat are clearly faint (opacity under 0.5); the world's own key isn't", waiting.length === 3 && waiting.every((k) => k.opacity < 0.5) && (first?.keys[0]?.opacity ?? 0) === 1, first?.keys.map((k) => [k.label, k.opacity]));
  const joined = await page.evaluate(() => !!window.__nswpTest?.state?.room).catch(() => false);
  const last = seen.at(-1);
  check("the visitor arrived in the room, and Leave says so on the bar, every key whole", joined && !!last?.keys.some((k) => /^Leave the room/.test(k.label)) && !!last?.keys.every((k) => k.opacity === 1), { joined, keys: last?.keys.map((k) => [k.label, k.opacity]) });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
