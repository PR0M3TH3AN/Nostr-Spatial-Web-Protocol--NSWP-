// The Cathedral has one set of singers, changed from work to work, and holds the parts of the work it sings and the
// next, no more (sites/cathedral/src/choir.ts; the performance session's measure of NSWP 1298: a choir per work, 48
// Docents and every work's parts decoded on arrival; then NSWP 1323's choir per work, two at a time). One visitor at a
// desk, in a fresh profile, after a real press, the hall's whole programme served:
//
//   - before the world is ready, only the first work's performance.json and its parts list beside it (NSWP 1433) are
//     fetched of the music; its parts after ready, and the other works' performances once the first frame is drawn
//     (choir.ts, the performance session's slow link);
//   - while the first work (O Come, O Come, Emmanuel) sings, only it and the next (the jukebox's own choice) are held,
//     and only the first work's parts are fetched; one choir stands in the scene;
//   - asked for the Doxology, the hall lets the work it had readied go and readies the Doxology, its parts not yet
//     fetched: they are asked for in the first work's last minute (choir.ts, NEXT_LEAD), not the moment it began, so
//     a visitor who leaves early fetches no work they never hear;
//   - during the rest, the next changed three times (asks for two other works, then the Doxology again): never more
//     than three works held, and the works let go take no part after;
//   - at the first work's end, after the hall's rest, the Doxology begins on time, every singer with its own part at
//     once (fetched again in the rest), the first work let go, and the same choir, the same figures, singing it;
//   - every work let go can be collected: nothing keeps it, or the parts it held, alive.
//
// It waits out the first work in real time (3 min 10 s, then the 25 s rest): about four and a half minutes.
// Sealed: no name resolves; nothing but the hall's build is answered; relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-one-choir.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const ORDER = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8")).music;
const [FIRST, NEXT] = ORDER;
const ASKED = "hymns-doxology-old-hundredth";
/** The parts the hall performs of a work, as it serves them: its singers' and its organ's (the Messiah's band waits). */
const heard = (w) => JSON.parse(readFileSync(join(DIST, "music", w, "parts.json"), "utf8")).parts.filter((p) => p.kind !== "instrument" || p.singer === "organ").length;
/** The hall's rest between works, in seconds (choir.ts, REST). */
const REST = 25;
/** How long before a work's end the next work's parts are asked for, in seconds (choir.ts, NEXT_LEAD). */
const NEXT_LEAD = 60;
const FIRST_SECONDS = JSON.parse(readFileSync(join(DIST, "music", FIRST, "performance.json"), "utf8")).seconds;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
if (!ORDER.includes(ASKED) || ORDER.indexOf(ASKED) < 2) throw new Error(`Needs ${ASKED} after the first two works: world.json names ${ORDER.join(", ")}`);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-one-choir: over eight minutes, stopped");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const asked = [];
  const askedAt = new Map();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) return route.abort();
    if (url.pathname.startsWith("/music/")) {
      asked.push(url.pathname);
      if (!askedAt.has(url.pathname)) askedAt.set(url.pathname, Date.now());
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  // When the world said it was ready, and when its first frame was drawn, by the page's wall clock (each frame looked at).
  await page.addInitScript(() => {
    const w = (window.__oneChoir = { ready: null, drawn: null });
    const look = () => {
      const t = window.__nswpTest;
      if (w.ready === null && t?.state?.ready === true) w.ready = Date.now();
      if (w.drawn === null && (t?.framesDrawn?.() ?? 0) >= 1) w.drawn = Date.now();
      if (w.ready === null || w.drawn === null) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms, every = 100) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(every); } };
  // The choir's note, and how many of the hall's choirs stand in the scene (and their singers).
  const look = () => ev(() => {
    const c = window.__nswpTest.state.choir;
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const groups = [];
    top.traverse((o) => o.name === "cathedral-choir" && groups.push(o));
    let skinned = 0;
    for (const g of groups) g.traverse((o) => o.isSkinnedMesh && skinned++);
    return { ...c, inScene: groups.length, skinnedInScene: skinned, choirId: groups[0]?.uuid ?? null, wall: Date.now() };
  });
  const partsOf = (w) => new Set(asked.filter((p) => p.startsWith(`/music/${w}/parts/`)));

  await page.goto(`${SITE}/`, { timeout: 180000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
  await page.mouse.click(300, 470);

  // 0. Before ready, of the music only the first work's performance; the rest once the first frame is drawn.
  const marks = await until(() => ev(() => (window.__oneChoir.drawn !== null ? window.__oneChoir : null)), 30000);
  await until(() => ORDER.every((w) => askedAt.has(`/music/${w}/performance.json`)), 60000);
  const musicAsked = [...askedAt].sort((a, b) => a[1] - b[1]);
  const byReady = musicAsked.filter(([, t]) => marks && t <= marks.ready).map(([p]) => p);
  const otherPerfs = musicAsked.filter(([p]) => p.endsWith("/performance.json") && p !== `/music/${FIRST}/performance.json`);
  const earliest = otherPerfs.length ? otherPerfs[0] : null;
  results["0. the music asked for by ready, and the other works' performances after"] = { byReady, firstDrawnMsAfterReady: marks ? marks.drawn - marks.ready : null, others: otherPerfs.length, earliest: earliest ? { path: earliest[0], msAfterFirstDrawn: marks ? earliest[1] - marks.drawn : null } : null };
  check(`0. by ready, only ${FIRST}'s performance.json and parts list of the music`, !!marks && same(byReady, [`/music/${FIRST}/performance.json`, `/music/${FIRST}/parts.json`]), byReady);
  check(`0. the other ${ORDER.length - 1} works' performances asked for once the first frame is drawn`, !!marks && otherPerfs.length === ORDER.length - 1 && earliest[1] >= marks.drawn, otherPerfs);

  // 1. The first work sings; it and the next are held, and only the first's parts are fetched.
  const one = await until(async () => { const c = await look(); return c.singing && c.work === FIRST && c.made === "made" && c.singers?.ready === 12 ? c : null; }, 120000, 250);
  const c1 = one ?? (await look());
  results["1. the first work singing"] = { work: c1.work, held: c1.held, next: c1.next, singers: c1.singers, inScene: c1.inScene, skinnedInScene: c1.skinnedInScene };
  check(`1. ${FIRST} sings, every singer its own part`, !!one, c1);
  check(`1. held: ${FIRST} and the next, ${NEXT}; no more`, same(c1.held ?? [], [FIRST, NEXT]), c1.held);
  check("1. one choir in the scene", c1.inScene === 1, c1.inScene);
  const others = ORDER.filter((w) => w !== FIRST && w !== NEXT).flatMap((w) => [...partsOf(w)]);
  check("1. only the first work's parts fetched (the next's wait for its last minute)", partsOf(FIRST).size === heard(FIRST) && partsOf(NEXT).size === 0 && others.length === 0, { first: partsOf(FIRST).size, next: partsOf(NEXT).size, others });

  // 2. Asked for the Doxology: the work readied before is let go, the Doxology readied; its parts come in the first
  // work's last minute.
  await ev((w) => window.__nswpTest.controls.run(`jukebox-ask-${w}`), ASKED);
  const two = await until(async () => { const c = await look(); return same(c.held ?? [], [FIRST, ASKED]) ? c : null; }, 60000, 250);
  const c2 = two ?? (await look());
  results["2. asked for the Doxology"] = { held: c2.held, next: c2.next, inScene: c2.inScene, intoFirstS: Math.round((c2.wall - c1.startedWall) / 100) / 10 };
  check(`2. held: ${FIRST} and ${ASKED}; ${NEXT} let go`, !!two, c2.held);
  check(`2. the Doxology's parts not fetched yet (${Math.round((c2.wall - c1.startedWall) / 1000)} s into a ${FIRST_SECONDS} s work)`, partsOf(ASKED).size === 0 && partsOf(NEXT).size === 0, { asked: partsOf(ASKED).size, next: partsOf(NEXT).size });
  const due = await until(async () => { const c = await look(); return c.servedOf?.[ASKED] === 12 ? c : null; }, (FIRST_SECONDS + 10) * 1000, 500);
  const firstAsk = Math.min(...[...partsOf(ASKED)].map((p) => askedAt.get(p)));
  const askedS = Number.isFinite(firstAsk) ? Math.round((firstAsk - c1.startedWall) / 100) / 10 : null;
  results["2. the Doxology's parts asked for"] = { secondsIntoFirst: askedS, from: FIRST_SECONDS - NEXT_LEAD, ends: FIRST_SECONDS };
  check(`2. the Doxology's twelve parts fetched in ${FIRST}'s last ${NEXT_LEAD} s (from ${FIRST_SECONDS - NEXT_LEAD} s, within 1.5 s), before its end`, !!due && partsOf(ASKED).size === 12 && askedS !== null && askedS >= FIRST_SECONDS - NEXT_LEAD - 1.5 && askedS < FIRST_SECONDS, { askedS, parts: partsOf(ASKED).size });

  // 3. The first work ends; after the rest the Doxology begins on time, ready, and the first is let go.
  const ended = await until(async () => { const c = await look(); return c.work === null ? c : null; }, 260000, 200);
  // In the rest, the next changes three times (asks, one each: a new one takes the last's place); then the Doxology's.
  const rest = { heldMost: 0, steps: [] };
  for (const w of [...ORDER.filter((x) => x !== FIRST && x !== ASKED).slice(0, 2).reverse(), ASKED]) {
    await ev((x) => window.__nswpTest.controls.run(`jukebox-ask-${x}`), w);
    const got = await until(async () => { const c = await look(); return c.held?.includes(w) && c.next?.[0]?.work === w ? c : null; }, 4000, 100);
    const c = got ?? (await look());
    rest.heldMost = Math.max(rest.heldMost, c.held?.length ?? 99);
    rest.steps.push({ asked: w, next: c.next?.[0]?.work ?? null, held: c.held, work: c.work });
  }
  const afterRest = await look();
  results["3. the next changed three times in the rest"] = { ...rest, letGo: afterRest.letGo };
  check("3. in the rest, each ask readies its work, and the hall is still resting", rest.steps.every((x) => x.next === x.asked && x.held?.includes(x.asked) && x.work === null), rest.steps);
  check("3. never more than three works held through those asks", rest.heldMost <= 3, rest.heldMost);
  const letGoInRest = (afterRest.letGo ?? []).filter((g) => g.work !== FIRST);
  check("3. the works let go took no part after (each holds what it held when let go)", letGoInRest.length >= 2 && letGoInRest.every((g) => g.readyNow === null || g.readyNow === g.ready), afterRest.letGo);
  const begun = await until(async () => { const c = await look(); return c.singing && c.work === ASKED ? c : null; }, 60000, 50);
  const c3 = begun ?? (await look());
  const restS = ended && begun ? Math.round((begun.startedWall - ended.wall) / 100) / 10 : null;
  // Where it is against where the jukebox's start puts it, over 2 s: the note is the last frame's, so a sample is
  // behind by as long as that frame is old; the largest is the freshest (the kit begins 0.15 s ahead of the press).
  let ahead = null;
  for (let i = 0; begun && i < 20; i++) {
    const d = await ev(() => { const c = window.__nswpTest.state.choir; return c.at === null ? null : c.at - (Date.now() - c.startedWall) / 1000; });
    if (d !== null) ahead = ahead === null ? d : Math.max(ahead, d);
    await page.waitForTimeout(100);
  }
  const lateS = ahead === null ? null : Math.round(Math.abs(ahead) * 100) / 100;
  results["3. the Doxology begins"] = { restS, lateS, at: c3.at, singers: c3.singers, held: c3.held, next: c3.next, inScene: c3.inScene, skinnedInScene: c3.skinnedInScene };
  check(`3. ${FIRST} ends, then ${ASKED} begins after the rest (${REST} s, within 1.5 s)`, restS !== null && Math.abs(restS - REST) <= 1.5, restS);
  check(`3. ${ASKED} sings where the jukebox's start puts it (within 0.5 s)`, lateS !== null && lateS <= 0.5, lateS);
  check(`3. at its first frame singing, every singer has its own part (fetched again in the rest, after the asks)`, c3.singers?.ready === 12 && c3.singers?.total === 12, c3.singers);
  const three = await until(async () => { const c = await look(); return !c.held?.includes(FIRST) ? c : null; }, 10000, 200);
  check(`3. ${FIRST} let go: held is ${ASKED} and its next`, !!three && three.held.length === 2 && three.held.includes(ASKED), (three ?? c3).held);
  check("3. one choir in the scene, as many singers as before", c3.inScene === 1 && c3.skinnedInScene === c1.skinnedInScene, { inScene: c3.inScene, skinned: c3.skinnedInScene, before: c1.skinnedInScene });
  check(`3. the same choir, its same figures, sings ${ASKED}: changed in place, not built again`, !!c1.choirId && c3.choirId === c1.choirId, { before: c1.choirId, now: c3.choirId });
  // 4. The works let go can be collected: nothing keeps one (and every part it held) alive. The garbage collected
  // through the browser's own tools, again for up to 15 s (a let-go work's fetch may still be running on, unheard).
  const cdp = await ctx.newCDPSession(page);
  let gc = null;
  for (let i = 0; i < 30; i++) {
    await cdp.send("HeapProfiler.collectGarbage");
    await page.waitForTimeout(500);
    gc = await look();
    if (gc.letGoReachable === 0) break;
  }
  results["4. the works let go, after the garbage is collected"] = { reachable: gc.letGoReachable, letGo: gc.letGo };
  check("4. every work let go is collected, and the parts it held (none still reachable)", (gc.letGo?.length ?? 0) >= 3 && gc.letGoReachable === 0, { reachable: gc.letGoReachable, letGo: gc.letGo });
  check("no page errors, and no shader or WebGL line", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-one-choir: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-one-choir: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
