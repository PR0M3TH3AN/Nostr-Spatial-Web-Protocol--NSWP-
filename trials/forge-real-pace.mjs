// Sculpting at a real pace: ordinary brushes at a desk, on the same made-up 640 m map with 50, 500 and 5,000 strokes in it.
// node --import tsx trials/forge-real-pace.mjs     (after building Forge; DIST=<folder>, MAPS=50,500,5000, ROUNDS=1, OUT=)
// Two lines quickly one after the other, as somebody sculpts: 0.8 s each, the second pressed 150 ms after letting go of the first.
//   behind    from the hand's move to the ground on screen that shows it        finished  from letting go to the finished ground
//   next      from the second press to the first ground that shows it           still     the longest time without a new picture
// The brush is moved by the page itself: finding the place under the mouse is not in these figures. No headset either.
// Half of the older strokes lie in a heap 40 m wide, the rest over 240 m, all of them taps: more than 2,700 ordinary lines don't fit.
// Sealed: nothing leaves the page.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { newRecipe, normalize as whole } from "../sites/forge/src/voxel/recipe.ts";
import { SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", rounds = Number(process.env.ROUNDS ?? 1);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");

/** The smaller map is the beginning of the larger one: the number of strokes is all that differs. */
export function map(count) {
  let n = 77;
  const between = (a, b) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
  const kinds = [{ op: "add" }, { op: "dig" }, { op: "smooth", strength: 2 }, { op: "erode", pattern: "runoff", strength: 2 }], base = newRecipe(7, 640);
  const edits = Array.from({ length: count }, (_, i) => {
    const reach = i % 2 ? 20000 : 120000, radiusMm = between(8, 24) * 250, x = between(-reach, reach), z = between(-reach, reach), y = between(3000, 7000), kind = kinds[i % 4];
    return { id: i + 1, ...kind, radiusMm, pointsMm: [[x, y, z], [x + Math.round(radiusMm / 4), y, z]], profile: { curve: "round", core: 35, height: between(100, 500), noise: 0, scale: 4000 } };
  });
  return whole({ ...base, edits });
}

const maps = (process.env.MAPS ?? "50,500,5000").split(",").map(Number), places = [["in the heap", [0, 0]], ["away from it", [90, 90]]];
const brushes = [["smooth", 2], ["smooth", 5], ["smooth", 10], ["smooth", 25], ["raise", 5], ["raise", 10], ["raise", 25], ["dig", 5], ["dig", 10], ["erode", 5], ["erode", 10], ["tunnel", 2], ["tunnel", 5]];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--mute-audio"] });
let bad = 0;
const rows = [], check = (what, ok, got) => { if (ok) return; console.log("FAIL", what, got ?? ""); bad++; };
const mid = (v) => v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null, most = (v) => v.length ? Math.round(Math.max(...v)) : null;
const keep = () => { mkdirSync(SHOTS, { recursive: true }); writeFileSync(process.env.OUT ?? join(SHOTS, "forge-real-pace.json"), JSON.stringify(rows)); };
setTimeout(() => { keep(); console.error("over 18 minutes: the rows so far are kept"); process.exit(2); }, 1080000).unref();
try {
  console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").trim());
  for (const count of maps) {
    const made = JSON.stringify(map(count)), ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [];
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      if (u.origin !== site) return route.abort();
      if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: made });
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
      return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: u.pathname === "/app.js" ? opened : readFileSync(file) });
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const got = await Promise.resolve().then(f).catch(() => null); if (got || Date.now() > end) return got; } };
    const settle = () => until(() => ev(() => window.__forge.theForge().ready && window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy));
    const from = Date.now();
    await page.goto(site + "/?recipe=/made.json");
    const there = await until(() => ev((n) => window.__nswpTest?.state?.["forge-ready"] === true && window.__forge.theForge().recipe().edits.length === n, count), 120000);
    check(count + " strokes: the map opens", there);
    if (!there) { await ctx.close(); continue; }
    console.log(`\n${count} strokes, ${(made.length / 1048576).toFixed(2)} MiB, open after ${((Date.now() - from) / 1000).toFixed(1)} s`);
    await ev(() => {
      const f = window.__forge.theForge(), say = f.kit.controls.say; if (!f.view.active) f.toggleView(true);
      window.__said = []; f.kit.controls.say = function (t) { window.__said.push(String(t)); return say.apply(this, arguments); };
      window.__pics = []; const tick = () => { window.__pics.push(performance.now()); requestAnimationFrame(tick); }; tick();
    });
    await page.waitForTimeout(1500); await settle();
    for (const [place, at] of places) for (let round = 0; round < rounds; round++) for (const [tool, radius] of brushes) {
      const what = `${count} · ${place} · ${tool} ${radius} m`, before = await ev(() => window.__forge.theForge().recipe().edits.length);
      await ev(([x, z, scale]) => { const f = window.__forge.theForge(); f.view.zoom(x, f.reader(f.recipe()).top(x * 1000, z * 1000) / 1000, z, scale, [0, 5, 0]); }, [...at, radius > 5 ? 0.006 : 0.012]);
      await page.waitForTimeout(700); await settle();
      const drew = await ev(([tool, radius, x, z]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top;
        f.setMode({ raise: "add", dig: "dig", tunnel: "dig" }[tool] ?? tool); f.volume = tool === "tunnel"; f.radiusM = radius; if (tool === "erode") f.pattern = "runoff";
        const ways = [0, 1].map((k) => Array.from({ length: 33 }, (_, i) => { const a = x + (i / 16 - 1) * radius * 1.5, b = z + (k - .5) * radius; return new V(a, top(a * 1000, b * 1000) / 1000, b); }));
        window.__forge.strokes(true); window.__pics.length = window.__said.length = 0;
        const marks = [], own = [];
        const line = (k, then) => {
          const pressed = performance.now(), mark = { pressed }; marks.push(mark);
          const press = () => {
            const a = performance.now(), ok = f.begin(ways[k][0].clone(), "mouse"); own.push(performance.now() - a);
            if (!ok) { if (performance.now() - pressed > 5000) { mark.refused = true; return then(); } return setTimeout(press, 16); }
            mark.began = performance.now();
            const go = () => {
              const s = performance.now() - mark.began;
              if (s < 800 && f.stroke) { const a = performance.now(); f.extend(ways[k][Math.min(32, Math.floor(s / 25))].clone()); own.push(performance.now() - a); return setTimeout(go, 11); }
              mark.stopped = !f.stroke; mark.let = performance.now(); void f.end(); then();
            };
            setTimeout(go, 11);
          };
          press();
        };
        setTimeout(() => line(0, () => setTimeout(() => line(1, () => done({ marks, own: Math.max(...own) })), 150)), 300);
      }), [tool, radius, ...at]);
      const wanted = drew.marks.filter((m) => m.began).length;
      const got = wanted ? await until(() => ev((n) => { const s = window.__forge.strokes(); return s.ends.length >= n && s.ends.every((e) => e.shown !== undefined) ? { ...s, pics: window.__pics } : null; }, wanted), 45000) : { batches: [], ends: [], pics: [] };
      const said = await ev(() => [...new Set(window.__said)]);
      if (!got) { check(what + ": both lines are finished", false, said.join(" ; ")); break; }
      const shown = got.batches.filter((b) => b.shown !== undefined), second = drew.marks[1], first = second?.began && shown.find((b) => b.asked >= second.pressed);
      const gaps = got.pics.slice(1).map((p, i) => p - got.pics[i]), part = (a, b) => mid(got.ends.map((e) => e[b] - e[a]));
      const row = { count, place, tool, radius, behind: shown.map((b) => b.shown - b.asked), finished: got.ends.map((e) => e.shown - e.released), next: first ? first.shown - second.pressed : null, still: most(gaps), own: Math.round(drew.own), refused: drew.marks.filter((m) => m.refused).length, stopped: drew.marks.filter((m) => m.stopped).length, said };
      rows.push(row);
      console.log(`${what}: behind ${mid(row.behind)}, longest ${most(row.behind)} (to send ${mid(shown.map((b) => b.sent - b.asked))}, helpers ${mid(shown.map((b) => b.answered - b.sent))}, page ${mid(shown.map((b) => b.drawn - b.answered))}) | finished ${row.finished.map(Math.round).join(" and ")} (queue ${part("released", "started")}, prepare ${part("started", "prepared")}, helpers ${part("prepared", "meshed")}, page ${part("meshed", "drawn")}) | next ${row.next === null ? "never shown before it was finished" : Math.round(row.next)} | still ${row.still} | one step of the hand at most ${row.own}`
        + (row.refused || row.stopped || said.length ? ` | refused ${row.refused}, stopped early ${row.stopped}: ${said.join(" ; ").slice(0, 160)}` : ""));
      for (let back = 0; back < 4; back++) {
        const left = await ev((b) => window.__forge.theForge().recipe().edits.length - b, before); if (!left) break;
        await ev(() => window.__nswpTest.controls.run("forge-undo"));
        await until(() => ev((n) => window.__forge.theForge().ready && window.__forge.theForge().recipe().edits.length === n, before + left - 1), 30000); await settle();
      }
      if (await ev((b) => window.__forge.theForge().recipe().edits.length !== b, before)) { check(what + ": Undo", false); break; }
    }
    check(count + " strokes: no page errors", !errors.length, errors.join(" ; ")); await ctx.close(); keep();
  }
  console.log("\nGoal: behind 50, finished 300, the next line never waits. All lines together, middle and longest:");
  for (const count of maps) for (const [place] of places) {
    const mine = rows.filter((r) => r.count === count && r.place === place), next = mine.flatMap((r) => r.next ?? []);
    console.log(`  ${count} · ${place}: behind ${mid(mine.flatMap((r) => r.behind))} / ${most(mine.flatMap((r) => r.behind))} | finished ${mid(mine.flatMap((r) => r.finished))} / ${most(mine.flatMap((r) => r.finished))} | next ${mid(next)} / ${most(next)}`);
  }
} finally { await browser.close(); }
console.log(bad ? bad + " failed" : "all lines drawn");
process.exitCode = bad ? 1 : 0;
