// A hall whose doors arrive (docs/plans/doors-come-to-be-seen.md §5a; door-hall.ts `arriving`, `again()`, `endWords`,
// `info()`'s `arriving`, `end` and `settled`): in this checkout's Gallery as built, a hall stood where the visitor stands
// by the page's trial hook (`standHall`), as Cyberspace's search hall would be. At a desk, on an upright phone and in a
// made-up headset (iwer), entered by a real press:
//   A. empty, as before anyone has searched: the end arch up close at the hall's mouth, under the page's own words
//      ("Search above"), and settled;
//   B. started over (`again()`) with a page of twelve doors, as a search's results: the doors arrive nearest first,
//      none pressable before it has settled, the end arch travelling back to the end of what stands, and all settled
//      within 3 s of the hall's own time (its clock, `info().time`: a busy machine's slow frames don't stretch it) under
//      the kit's own words ("That's all for now");
//   C. with Motion turned off (Display's own row): started over again, everything in place at once, nothing arriving;
//   D. no page errors.
// What is real: the Gallery as built, its rules, the kit and its hall in it. Stand-ins: the hall's doors (no pictures:
// every door is water over its colour), the headset, and every relay (closed). No name resolves but the Gallery's.
//
//   npm run build && npm run trial -- trials/hall-arriving.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("hall-arriving: over seven minutes, stopped: something waited with no end");
  process.exit(2);
}, 7 * 60 * 1000).unref();

const twelve = Array.from({ length: 12 }, (_, i) => ({ destination: { url: `https://world-${i}.test/` }, label: `Result ${i + 1}`, pictureNow: false }));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

const visit = async (device) => {
  const phone = device === "phone";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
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
  page.on("pageerror", (e) => errors.push(`${device}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const frames = () => ev(() => window.__nswpTest.framesDrawn()).catch(() => 0);
  /**
   * Until `ask` says so, for at most `most` frames drawn: a wait on the page's own state, bounded by its frames and
   * never by this machine's clock, so a busy machine (fewer frames a second) waits as long as it needs. The trial's own
   * stop (above) is the only clock.
   */
  const untilFrames = async (ask, most) => {
    const from = await frames();
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || (await frames()) - from > most) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  if (device === "headset") {
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    // The button standing (its box drawn), then the press, then presenting: each a state, waited for by frames.
    const button = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    const box = await untilFrames(() => button.boundingBox({ timeout: 1000 }).catch(() => null), 300);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await untilFrames(() => ev(() => window.__nswpTest.state.xr === "presenting"), 300);
    await ev(() => window.__xr.position.set(0, 1.6, 0));
  }
  const xr = await ev(() => window.__nswpTest.state.xr ?? null);
  // A hall where the visitor stands, running the way they face (-z), empty: as before anyone has searched.
  const origin = await ev(() => {
    const t = window.__nswpTest;
    t.face(0);
    const [x, z] = t.where();
    t.standHall({ at: [x, z], heading: 0, pages: [{ doors: [], next: null }], arriving: true, endWords: "Search above" });
    return [x, z];
  });
  const hall = () => ev(() => window.__nswpTest.hall());
  const out = { device, xr, errors };

  // A. Empty: the arch up close, the page's words.
  out.empty = await untilFrames(async () => { const h = await hall(); return h?.settled ? h : null; }, 300);

  // B. A search's twelve results, arriving: 2.4 s of the hall's own time (twelve gaps and a settling). Timed by the
  // hall's own clock (`info().time`), which a busy machine's slow frames don't stretch, and waited for by frames.
  await ev((doors) => window.__nswpTest.hallAgain([{ doors, next: null }]), twelve);
  const samples = [];
  const began = (await hall()).time;
  let last = null;
  await untilFrames(async () => {
    last = await hall();
    samples.push({ s: Math.round((last.time - began) * 100) / 100, arriving: last.arriving, gates: last.gates, standing: last.standing.length, at: last.end.at, to: last.end.to, firstAlong: last.standing.map((s) => Math.round(Math.hypot(s.at[0] - origin[0], s.at[2] - origin[1]) * 10) / 10) });
    return last.settled && last.doors === 12 && last.standing.length === 12 ? true : null;
  }, 900);
  out.arrived = { last: { ...last, standing: last?.standing.length }, hallSeconds: Math.round((last.time - began) * 100) / 100, mostArriving: Math.max(...samples.map((s) => s.arriving)), samples: samples.filter((_, i) => i % 3 === 0).slice(0, 12) };
  // The first doors pressable are the nearest: the first sample with any standing, its doors' distance from the mouth.
  const firstSome = samples.find((s) => s.standing > 0 && s.standing < 12);
  out.firstPressable = firstSome ?? null;
  // The end travelled: it was seen between where it began and where it went.
  out.endTravelled = samples.some((s) => s.at > out.empty.end.at + 0.5 && s.at < s.to - 0.5);

  // C. Motion off: started over, everything in place at once.
  await ev(() => window.__nswpTest.controls.setTheme({ motion: false }));
  await ev((doors) => window.__nswpTest.hallAgain([{ doors, next: null }]), twelve);
  const still = [];
  const stillBegan = (await hall()).time;
  let stillLast = null;
  await untilFrames(async () => {
    stillLast = await hall();
    still.push(stillLast.arriving);
    return stillLast.settled && stillLast.standing.length === 12 ? true : null;
  }, 300);
  out.still = { hallSeconds: Math.round((stillLast.time - stillBegan) * 100) / 100, mostArriving: Math.max(...still), last: { ...stillLast, standing: stillLast?.standing.length } };
  await ctx.close();
  return out;
};

for (const device of ["desk", "phone", "headset"]) {
  const v = await visit(device);
  results[device] = { xr: v.xr, empty: v.empty && { says: v.empty.says, doors: v.empty.doors, end: v.empty.end }, arrived: v.arrived, firstPressable: v.firstPressable, endTravelled: v.endTravelled, still: v.still };
  if (device === "headset") check("headset: in, by a real press", v.xr === "presenting", v.xr);
  check(`${device}: A. empty, the arch up close under the page's own words, settled`, !!v.empty && v.empty.doors === 0 && v.empty.says === "Search above" && v.empty.end.at < 3 && v.empty.end.at === v.empty.end.to, v.empty);
  const a = v.arrived.last;
  // Settled within the arrival's own 2.4 s and a little, in the hall's own time.
  check(`${device}: B. twelve doors arrive, some still coming while others are pressable, all settled within 3 s of the hall's own time under the kit's words`, v.arrived.mostArriving > 0 && !!v.firstPressable && a?.settled === true && a.doors === 12 && a.standing === 12 && a.says === "That's all for now" && v.arrived.hallSeconds <= 3, { mostArriving: v.arrived.mostArriving, firstPressable: v.firstPressable, last: a, hallSeconds: v.arrived.hallSeconds });
  check(`${device}: B. the nearest doors are pressable first`, !!v.firstPressable && Math.max(...v.firstPressable.firstAlong) < 8, v.firstPressable);
  check(`${device}: B. the end arch travelled back to the end of what stands`, v.endTravelled && a?.end.at === a?.end.to && a.end.to > 10, { travelled: v.endTravelled, end: a?.end });
  // In place at once: within a frame or two of the page's answer (0.3 s of the hall's own time at most).
  check(`${device}: C. Motion off: everything in place at once, nothing arriving`, v.still.mostArriving === 0 && v.still.last?.settled === true && v.still.last.standing === 12 && v.still.hallSeconds <= 0.3, v.still);
  check(`${device}: D. no page errors`, v.errors.length === 0, v.errors);
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hall-arriving: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hall-arriving: ${Object.values(results).filter((r) => r === "ok").length} checks on three devices, every one as expected`);
