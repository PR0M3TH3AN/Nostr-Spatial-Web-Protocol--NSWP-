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
// Then the page takes them to another room, the join held for 2.5 s by the stand-in for the room's connection service,
// and once more: the same keys in the same places and with the same numbers, a real press on Mic on the way says that
// the room is still being joined, and the room is joined.
// Last, the menu taken out of the page's layout and put back, as it is for a moment while it is being mounted: a bar with
// no size covers nothing of the view, never all of it, and the page is told what it covers once it has one again.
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
  let hold = 0;
  let held = 0;
  // The room's connection service: never reached. While "hold" is set it takes that long to say no.
  await ctx.route("https://bitblocks-ice.bitunlock.workers.dev/**", async (route) => {
    if (hold) {
      held++;
      await new Promise((done) => setTimeout(done, hold));
    }
    await route.abort().catch(() => {});
  });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // The bar's keys as drawn: each key's id from the menu's own description, its words, and where it stands.
  const bar = () => page.evaluate(() => {
    const hud = document.querySelector("nswp-hud");
    const root = hud?.shadowRoot ?? hud;
    const keys = [...(root?.querySelectorAll(".hotbar button") ?? [])].filter((b) => b.checkVisibility());
    const ids = (window.__nswpTest?.controls?.view?.().hotbar ?? []).map((h) => h.id);
    // The keys rise into place as the bar first appears (hud.ts, `rise`, with motion on): seen once that is done.
    const still = keys.every((b) => b.getAnimations({ subtree: true }).every((a) => a.playState !== "running"));
    return { ids, still, keys: keys.map((b) => { const r = b.getBoundingClientRect(); return { label: b.getAttribute("aria-label") ?? b.textContent?.trim() ?? "", n: b.querySelector(".num")?.textContent ?? "", x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), opacity: Number(getComputedStyle(b).opacity) }; }) };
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
  // From one room to another, begun by the page.
  hold = 2500;
  const before = await bar();
  const between = [];
  await page.evaluate(() => { window.__went = "going"; void window.__nswpTest.joinRoom("another-room", true).then(() => (window.__went = "there"), (e) => (window.__went = String(e))); });
  let pressed = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 20000) {
    const went = await page.evaluate(() => window.__went);
    const b = await bar();
    if (b) between.push({ ms: Date.now() - t1, ...b });
    const mic = b?.keys[b.ids.indexOf("room-mic")];
    if (!pressed && went === "going" && mic) {
      await page.mouse.click(mic.x + mic.w / 2, mic.y + 20);
      pressed = await page.waitForFunction(() => { const hud = document.querySelector("nswp-hud"); const words = (hud?.shadowRoot ?? hud)?.querySelector(".says")?.textContent ?? ""; return /Still joining the room/.test(words) ? words : null; }, null, { timeout: 1500 }).then((h) => h.jsonValue()).catch(() => "nothing said");
    }
    if (went !== "going" && between.at(-1)?.keys.every((k) => k.opacity === 1)) break;
    await page.waitForTimeout(50);
  }
  const went = await page.evaluate(() => window.__went);
  check("the page took them to another room, and it took a while", went === "there" && held > 0 && between.some((s) => s.keys.some((k) => /^Joining the room/.test(k.label))), { went, held, seen: between.length });
  const slid = between.filter((s) => s.keys.length !== before.keys.length || s.keys.some((k, i) => place(k) !== place(before.keys[i]) || k.n !== before.keys[i].n) || s.ids.join() !== before.ids.join());
  check("the same keys, places and numbers all along, from one room to another", !!before && between.length > 5 && slid.length === 0, { before, changed: slid.slice(0, 3) });
  check("a press on Mic on the way says the room is still being joined", /Still joining the room/.test(pressed ?? ""), pressed);
  const laid = await page.evaluate(async () => {
    const { controls, hud } = window.__nswpTest;
    const until = async (is) => { for (let i = 0; i < 100 && !is(); i++) await new Promise((done) => setTimeout(done, 50)); };
    const host = document.querySelector("nswp-hud");
    const heard = [];
    const before = hud.cover().bottom;
    // Out and back between two drawn frames, and measured in between: the browser then has no change of size to report.
    // From the right number, with nothing else waiting to measure, and for a second: any other change would mend it too.
    dispatchEvent(new Event("resize"));
    await new Promise((done) => setTimeout(done, 700));
    const quick = { start: controls.cover().bottom };
    host.style.display = "none";
    controls.setCover(hud.cover());
    quick.between = controls.cover().bottom;
    host.style.display = "";
    const back = performance.now();
    while (controls.cover().bottom !== before && performance.now() - back < 1000) await new Promise((done) => setTimeout(done, 20));
    quick.after = controls.cover().bottom;
    quick.ms = Math.round(performance.now() - back);
    // Out until the page has been told so by itself, and back.
    dispatchEvent(new Event("resize"));
    await until(() => controls.cover().bottom === before);
    const stop = controls.onCover((c) => heard.push(c.bottom));
    host.style.display = "none";
    const without = hud.cover().bottom;
    await until(() => controls.cover().bottom === 0);
    host.style.display = "";
    await until(() => controls.cover().bottom === before);
    stop();
    return { before, without, heard, after: controls.cover().bottom, quick, high: innerHeight };
  });
  check("a bar with no size covers nothing, and the page is told what it covers once it has one", laid.before > 20 && laid.before < laid.high / 2 && laid.without === 0 && laid.after === laid.before && !laid.heard.some((n) => n > laid.high / 2), laid);
  check("and it is told within a second where the bar was gone for less than a drawn frame", laid.quick.start === laid.before && laid.quick.between === 0 && laid.quick.after === laid.before, laid);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
