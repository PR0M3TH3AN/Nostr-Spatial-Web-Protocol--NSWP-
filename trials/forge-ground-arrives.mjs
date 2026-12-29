// Ground that somebody else changed lands while a person walks in a made-up headset: how long the longest picture is, how much
// of it can't be split, and what the feet do. Strokes come the way another device's do, at a press, so also where they stand. Nothing here is a
// limit yet: it measures, and fails only where a stroke didn't land, nobody walked, or somebody ended up under the ground.
// node --import tsx trials/forge-ground-arrives.mjs      (after building Forge; DIST=<folder> for another build)
// ONLY=Small,Bellwater,"Palm Bay","High lake" picks worlds, MODE=building,trying what they do meanwhile, CASES="<name>;<name>", N=3 turns of each.
// SLOW=4 slows the page's processor four times. Sealed: every host but Forge is refused.
// PROFILE=1 says for the longest picture of each case which functions filled it (build with NSWP_MINIFY=0, or the names are short).
// The profile itself makes pictures a little longer: read its shares, and the times from a run without it.
// Its times come from this computer: they rank ways of doing it and say nothing about a Quest.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, siteRules, SEALED } from "./lib.mjs";
import { normalize as recipe, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";
import { stressWorld640 } from "../sites/forge/src/stress640.ts";
import { palmBay } from "../sites/forge/src/palm-bay.ts";
const root = process.cwd(), DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
const MINUTES = Number(process.env.MINUTES ?? 25), N = Number(process.env.N ?? 3), SLOW = Number(process.env.SLOW ?? 1);
setTimeout(() => { console.error("forge-ground-arrives: over " + MINUTES + " minutes"); process.exit(2); }, MINUTES * 60_000).unref();
const T = 160000;
const files = {
  // Format 49: a lake 60 m up on a tall map.
  "/high-lake.json": () => recipe({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 60000, heightMm: 0 },
    edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[48000, 60000, 0]], profile: { curve: "linear", core: 0, height: 9600, noise: 0, scale: 8000, pitchMm: 1000 } }],
    studio: { ...studio(), surface: "natural", marks: [{ kind: "pond", natural: true, joins: 2, after: 1, radius: 9000, depth: 2600, points: [[-20000, 0, 59935]] }] } }),
  "/flat.json": () => recipe({ seed: 4, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural" } }),
  "/bellwater.json": () => recipe(stressWorld640()), "/palm.json": () => recipe(palmBay()),
};
const opened = (js) => { const out = js.replace(/groundHere: ?\(\) ?=> ?([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("groundHere not found in app.js"); return out; };
let bad = 0;
const check = (n, ok, got) => { if (!ok || got === undefined) console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
const middle = (a) => [...a].sort((p, q) => p - q)[a.length >> 1], r1 = (v) => (v === undefined ? undefined : +v.toFixed(1)), r3 = (v) => +v.toFixed(3);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

/** What arrives: strokes as [metres to the side, metres ahead, height in mm, radius in mm], from where they are at that moment. */
const spread = (n, radius, height) => Array.from({ length: n }, (_, i) => { const a = i * 2.4, far = 4 + 16 * Math.sqrt(i / n); return [far * Math.cos(a), far * Math.sin(a), height, radius]; });
const CASES = {
  "nothing": [],
  "one, 20 m away": [[20, 0, 1200, 4000]],
  "one, 5 m ahead": [[0, 5, 800, 3000]],
  "raised under them": [[0, 1, 1200, 5000]],
  "dug under them": [[0, 1, -1200, 5000]],
  "raised over their head": [[0, 0.5, 2000, 5000], [0, 0.5, 2000, 5000]],
  "ten around them": spread(10, 3000, 500),
  "64 around them": spread(64, 2000, 300),
};
const wanted = process.env.CASES?.split(";"), PROFILE = process.env.PROFILE === "1";
/** Which functions filled the time between two moments of the page's clock: with all they call, and by themselves. */
function filled({ nodes, samples, timeDeltas, startTime }, from, to, clock) {
  const by = new Map(nodes.map((n) => [n.id, n])), up = new Map(nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const at = (id) => { const f = by.get(id).callFrame; return (f.functionName || "nameless") + (f.url ? " " + f.url.split("/").pop().slice(0, 24) + ":" + (f.lineNumber + 1) : ""); };
  // The page spun in `__tick` at a moment it wrote down: that ties the two clocks together.
  let t = startTime, tick;
  const times = samples.map((id, i) => { t += timeDeltas[i]; if (tick === undefined && by.get(id).callFrame.functionName === "__tick") tick = t; return t; });
  return (began) => {
    // Both clocks run on together for as long as the page is open: a turn in which the sampler missed that moment takes the one before.
    if (tick !== undefined) clock.off = tick - began * 1000;
    if (clock.off === undefined) return { all: "no moment to tie it to", own: "" };
    const off = clock.off, all = new Map(), own = new Map();
    samples.forEach((id, i) => {
      const now = (times[i] - off) / 1000, ms = (times[i + 1] ?? times[i]) - times[i];
      if (now < from || now >= to) return;
      own.set(at(id), (own.get(at(id)) ?? 0) + ms / 1000);
      const seen = new Set();
      for (let n = id; n !== undefined; n = up.get(n)) { const name = at(n); if (!seen.has(name)) { seen.add(name); all.set(name, (all.get(name) ?? 0) + ms / 1000); } }
    });
    const top = (m, n) => [...m].filter(([k, v]) => v > 0.7 && !k.startsWith("(root)")).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => k + " " + v.toFixed(1)).join(", ");
    return { all: top(all, 26), own: top(own, 10) };
  };
}

async function measure(where, file, at) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (Object.hasOwn(files, url.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: recipeText(files[url.pathname]()) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    let body = readFileSync(on);
    if (extname(on) === ".js" && /groundHere: ?\(\) ?=>/.test(body)) body = opened(body.toString("utf8"));
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage(), errors = [], rows = [], clock = {};
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 30000);
  try {
    await page.goto(WORLD + "/?recipe=" + file);
    if (!await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 120000)) throw Error("the world never got ready");
    const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await start.isVisible().catch(() => false)) await start.click();
    await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)) throw Error("it never got into VR");
    await ev(() => {
      const f = window.__forge.it(), m = (window.__m = { on: false, frames: [], parts: {}, stack: [] });
      // Everything between two pictures that is done in one piece, by part, each without the parts inside it.
      const wrap = (o, n, label) => {
        const was = o?.[n];
        if (typeof was !== "function") return;
        o[n] = function (...a) {
          if (!m.on) return was.apply(this, a);
          const t = performance.now();
          m.stack.push(0);
          try { return was.apply(this, a); } finally {
            const all = performance.now() - t, own = all - m.stack.pop();
            m.parts[label] = Math.max(m.parts[label] ?? 0, own);
            if (m.stack.length) m.stack[m.stack.length - 1] += all;
          }
        };
      };
      const b = f.blockout;
      const parts = { "": [f, ["draw", "settleOnto", "updateSign", "showEntrance", "makeMesh", "note"]], "workers ": [f.jobs, ["prepare", "run", "shore", "heights"]], "batches ": [f.terrainBatches, ["rebuild", "update"]], "picture ": [f.renderer, ["render"]],
        "things ": [f.objects, ["apply"]], "effects ": [f.fx, ["apply", "rebuildStrokes", "bake"]], "stickers ": [f.stickers, ["apply"]], "zones ": [f.volumes, ["apply"]], "signs ": [f.displays, ["apply", "equipment"]],
        "plants ": [b.planting, ["swap", "lift", "apply", "restore"]], "water ": [b.water, ["rebuild", "settle"]], "rocks in water ": [b.water.crags, ["rebuild", "unchanged"]], "streams ": [b.water.ribbons, ["rebuild"]], "shore ": [b.water.coast, ["stage", "prepare", "update", "goOn"]],
        "land ": [b, ["resolvedLand", "refreshStroke", "refreshPlants", "touchedBy", "plantPlaces", "followSoil", "turned", "swapPlants", "bindLandscape"]] };
      for (const [of, [o, names]] of Object.entries(parts)) for (const n of names) wrap(o, n, of + n);
      const was = f.updateEffects.bind(f);
      f.updateEffects = (dt) => {
        if (m.on) { const h = f.lastHead; m.frames.push([performance.now(), f.groundOffset, h?.x ?? 0, h?.z ?? 0, f.respawns, f.dark.alpha]); }
        if (m.on && m.near?.length) {
          const drawn = new Map();
          for (const mesh of b.planting.batches.values()) for (let i = 0, d = mesh.instanceMatrix.array; i < mesh.count; i++) drawn.set(Math.round(d[16 * i + 12] * 1000) + " " + Math.round(d[16 * i + 14] * 1000), d[16 * i + 13]);
          let late = 0, moved = 0;
          for (const p of m.near) {
            const x = Math.round(p[0] * 1000), z = Math.round(p[1] * 1000), y = f.atRest(x, z) / 1000, now = drawn.get(x + " " + z);
            p[3] ??= y;
            if (Math.abs(y - p[3]) < 0.2) continue;
            moved++;
            if (now !== undefined && now > -900 && Math.abs(now - p[2] - (y - p[3])) > 0.15) late++;
          }
          if (moved) m.seen++;
          if (late) m.late++;
        }
        was(dt);
      };
    });
    if (SLOW > 1) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: SLOW });
    for (const mode of (process.env.MODE ?? "building,trying").split(",")) {
      await ev(([on, [x, z]]) => { const f = window.__forge.it(); if (f.view.active && !on) f.toggleView(true); f.explore(on); window.__nswpTest.teleport(x, z); }, [mode === "trying", at]);
      await until(() => ev(() => { const f = window.__forge.it(); return !f.view.active && !f.transitioning && f.ready; }), 20000);
      await settled();
      for (const [name, strokes] of Object.entries(CASES)) {
        if (wanted && !wanted.includes(name)) continue;
        const turns = [];
        for (let n = 0; n < N; n++) {
          await ev(([x, z]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(0, 0); }, at);
          await page.waitForTimeout(1200);
          await settled();
          let cdp;
          if (PROFILE) {
            cdp = await ctx.newCDPSession(page);
            await cdp.send("Profiler.enable");
            await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
            await cdp.send("Profiler.start");
          }
          const turn = await ev(async (strokes) => {
            const ticked = performance.now();
            (function __tick() { while (performance.now() < ticked + 4); })();
            const f = window.__forge.it(), m = window.__m, stick = window.__xr.controllers.left, wait = (ms) => new Promise((go) => setTimeout(go, ms));
            const base = f.recipe().edits, began = f.settles, game = f.mechanics.room;
            Object.assign(m, { frames: [], parts: {}, on: true });
            stick.updateAxes("thumbstick", 0, -0.6);
            await wait(1200);
            const h = f.lastHead, r = f.recipe(), asked = performance.now();
            let id = r.edits.at(-1)?.id ?? 0;
            // Seen from above they walk towards smaller z.
            const made = strokes.map(([side, ahead, height, radiusMm]) => {
              const x = h.x + side, z = h.z - ahead, y = f.footing(r, x, z, r.boundsMm[4] / 1000) ?? 0;
              return { id: ++id, op: height < 0 ? "dig" : "add", profile: { curve: "round", core: 10, height: Math.abs(height), noise: 0, scale: 2000 }, radiusMm, pointsMm: [[x, y, z].map((v) => Math.round(v * 1000))] };
            });
            // The plants on what comes, as they are drawn: where each stands over the ground that is drawn.
            const half = r.boundsMm[3], near = [];
            for (const mesh of f.blockout.planting.batches.values()) for (let i = 0; i < mesh.count && near.length < 40; i++) {
              const at = 16 * i, d = mesh.instanceMatrix.array, x = d[at + 12], z = d[at + 14];
              if (d[at + 13] > -900 && made.some((s) => Math.hypot(s.pointsMm[0][0] / 1000 - x, s.pointsMm[0][2] / 1000 - z) < s.radiusMm / 2000)) near.push([x, z, d[at + 13]]);
            }
            m.near = near; m.late = 0; m.seen = 0; m.halfMm = half;
            const arrives = (edits) => f.takeIn({ ...f.world(), edits }, () => ({ steps: [], name() {}, carry: (s) => s, weave: (_, r) => r.studio, again() {}, strokes: (list) => list.map((s) => (edits.includes(s) ? s : undefined)), whose: () => "Somebody" }), true);
            let landed = asked;
            if (made.length) {
              await arrives([...base, ...made]);
              landed = performance.now();
            }
            const took = f.recipe().edits.length === base.length + made.length;
            await wait(Math.max(0, asked + 1500 - performance.now()));
            stick.updateAxes("thumbstick", 0, 0);
            await wait(700);
            m.on = false;
            const now = f.recipe(), top = now.boundsMm[4] / 1000, all = m.frames;
            // How far the feet are from the ground that is there in the end.
            const off = all.filter(([t]) => t >= landed).map(([t, y, x, z]) => [t - landed, y - (f.footing(now, x, z, Math.min(top, y + 6)) ?? y)]);
            const step = (a, b) => ({ ms: b[0] - a[0], up: b[1] - a[1], speed: Math.abs(b[1] - a[1]) / Math.max(1e-3, (b[0] - a[0]) / 1000) });
            const steps = all.slice(1).map((b, i) => ({ at: b[0], y: b[1], dark: Math.max(all[i][5], b[5]), ...step(all[i], b) })), after = steps.filter((s) => s.at >= asked), before = steps.filter((s) => s.at < asked);
            const late = off.findLast(([, d]) => Math.abs(d) > 0.05);
            const worst = after.reduce((a, b) => (b.ms > a.ms ? b : a));
            const out = {
              ticked, worst: [worst.at - worst.ms, worst.at],
              game: f.mechanics.room === game, took, landedMs: landed - asked, climbed: Math.max(...before.map((s) => s.y)) - Math.min(...before.map((s) => s.y)), walked: Math.hypot(all.at(-1)[2] - all[0][2], all.at(-1)[3] - all[0][3]),
              longest: Math.max(...after.map((s) => s.ms)), middle: after.map((s) => s.ms).sort((p, q) => p - q)[after.length >> 1], before: Math.max(...before.map((s) => s.ms)),
              up: Math.max(...after.map((s) => s.up)), down: Math.min(...after.map((s) => s.up)), fastest: Math.max(...after.map((s) => s.speed)),
              under: Math.min(0, ...off.map(([, d]) => d)), over: Math.max(0, ...off.map(([, d]) => d)), untilLevel: late ? late[0] : 0, end: off.at(-1)?.[1] ?? 0,
              plants: m.near.length, late: m.late, seen: m.seen,
              jumps: after.filter((s) => Math.abs(s.up) > 0.1).map((s) => [s.up, s.dark]),
              respawns: all.at(-1)[4] - all[0][4], settles: f.settles - began, parts: { ...m.parts },
            };
            m.near = undefined;
            // Taken out again, standing: also what "take back" of so much would cost.
            if (made.length) {
              Object.assign(m, { frames: [], parts: {}, on: true });
              const t = performance.now();
              await arrives(base);
              out.backMs = performance.now() - t;
              await wait(400);
              m.on = false;
              out.backLongest = Math.max(...m.frames.slice(1).map((b, i) => b[0] - m.frames[i][0]));
              out.back = f.recipe().edits.length === base.length;
            }
            return out;
          }, strokes);
          if (cdp) {
            const { profile } = await cdp.send("Profiler.stop"), of = filled(profile, ...turn.worst, clock)(turn.ticked);
            console.log("     " + where + ", " + mode + ", " + name + ", its longest picture " + r1(turn.longest) + " ms\n       with what they call: " + of.all + "\n       by themselves: " + of.own);
            await cdp.detach();
          }
          turns.push(turn);
        }
        const say = where + ", " + mode + ", " + name, of = (k) => middle(turns.map((t) => t[k])), most = (k) => Math.max(...turns.map((t) => Math.abs(t[k])));
        check(say + ": everything landed", turns.every((t) => t.took && t.back !== false), turns.map((t) => [t.took, t.back]));
        check(say + ": the game they play goes on", turns.every((t) => t.game), turns.map((t) => t.game));
        check(say + ": they walked", turns.every((t) => t.walked > 0.5), turns.map((t) => r1(t.walked)));
        check(say + ": nobody ends up in the ground", turns.every((t) => t.end > -0.1), turns.map((t) => r3(t.end)));
        const jumps = turns.flatMap((t) => t.jumps);
        check(say + ": the feet jump only in the dark", jumps.every(([, dark]) => dark > 0.99) && (jumps.length > 0 || !name.includes("under them") && !name.includes("over their")), jumps.map((j) => j.map(r3)));
        check(say + ": plants come up with their ground", turns.every((t) => !t.late), turns.map((t) => t.late + " of " + t.seen + " pictures, " + t.plants + " plants"));
        const parts = Object.entries(turns.reduce((sum, t) => { for (const [k, v] of Object.entries(t.parts)) sum[k] = Math.max(sum[k] ?? 0, v); return sum; }, {})).filter(([, v]) => v > 1).sort((p, q) => q[1] - p[1]).slice(0, 9);
        rows.push({ mode, name });
        console.log(say + "\n     longest picture " + turns.map((t) => r1(t.longest)).join(", ") + " ms (before: " + turns.map((t) => r1(t.before)).join(", ") + ", middle " + r1(of("middle")) + ") · landed after " + r1(of("landedMs")) + " ms"
          + "\n     walked " + turns.map((t) => r1(t.walked)).join(", ") + " m, " + r3(Math.max(...turns.map((t) => t.climbed))) + " m up or down · feet: most in one picture " + r3(most("up")) + " m up, " + r3(most("down")) + " m down, how dark then " + (jumps.map(([, d]) => r3(d)).join(", ") || "-") + ", fastest " + r1(most("fastest")) + " m/s, " + r3(Math.min(...turns.map((t) => t.under))) + " m under, " + r3(Math.max(...turns.map((t) => t.over))) + " m over, level after "
          + turns.map((t) => Math.round(t.untilLevel)).join(", ") + " ms, thrown up out of rock " + turns.map((t) => t.respawns).join(", ")
          + (parts.length ? "\n     longest parts (ms): " + parts.map(([k, v]) => k + " " + r1(v)).join(", ") : "")
          + (strokes.length ? "\n     taken out again: longest picture " + turns.map((t) => r1(t.backLongest)).join(", ") + " ms, done after " + r1(of("backMs")) + " ms" : ""));
      }
    }
    if (file === "/high-lake.json") check(where + ": it is still a world of format 49", await ev(() => window.__forge.it().recipe().format) === 49);
    check(where + ": every turn was made", rows.length > 0);
    check(where + ": no page errors", !errors.length, errors.length ? errors : undefined);
  } catch (e) { bad++; console.log("STOPPED", where, String(e).slice(0, 600)); } finally { await ctx.close(); }
}
const only = process.env.ONLY?.split(",");
console.log("each " + N + " times" + (SLOW > 1 ? ", the processor " + SLOW + " times slower" : ""));
// Palm Bay's middle is a flat top without a plant: there the feet say nothing. This is a slope among its palms, by the entrance.
for (const [name, file, at] of [["Small", "/flat.json", [0, 14]], ["Bellwater", "/bellwater.json", [0, -58]], ["Palm Bay", "/palm.json", [120, -80]], ["High lake", "/high-lake.json", [-8, 8]]]) if (!only || only.includes(name)) await measure(name, file, at);
await browser.close();
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
