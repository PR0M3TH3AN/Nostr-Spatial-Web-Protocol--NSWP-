// "Compare softer edges" in the guard quarters, in a made-up headset with a stand-in for BitBrowser's nswp (its docs/gpu-time.md) that
// answers one reading at a time and stands still at each new strength, as the real one does. Every strength is shown, the visitor's own
// comes back after a whole run, a stop, a left headset and the end of VR, and the room is as it was. Nothing is sent, or from a build
// made with --softer-sent one report for each run. Without the function there is no row. Under 150 seconds. node trials/forge-softer-edges.mjs <joined build> <pictures> headset
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, pictures, part] = process.argv.slice(2), wants = (p) => !part || part === "headset" || part === p;
assert.ok(dist && pictures, "Expected <quest-tour build> <pictures>");
const x10 = existsSync(resolve(dist, "x10/index.html"));
if (x10) assert.ok(existsSync(resolve(dist, "vercel.json")), "Give the joined folder with its site rules");
assert.ok(!part || wants("whole") || wants("breaks"), "Expected whole or breaks");
mkdirSync(pictures, { recursive: true });
setTimeout(() => { console.log("Out of time"); process.exit(2); }, 150000).unref();
const OURS = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-28 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [], sent = [];
async function open(has) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 }, userAgent: OURS });
  await ctx.routeWebSocket(/^wss?:\/\//, (w) => w.close());
  await headset(ctx);
  if (has) await ctx.addInitScript(() => {
    const mine = { asked: [], readings: [], refusedReadings: 0, level: null };
    const shown = new Set(); let busy = false;
    window.__softer = mine;
    window.nswp = {
      can: (what) => what === "gpuTime" || what === "testSofterEdges",
      testSofterEdges(level) {
        mine.asked.push(level); mine.level = level;
        if (level && !shown.has(level)) { shown.add(level); for (const t = performance.now(); performance.now() - t < 200; ); }
        return true;
      },
      async gpuTime(seconds) {
        if (busy) { mine.refusedReadings++; return null; }
        busy = true; const level = mine.level;
        mine.readings.push(level);
        await new Promise((done) => setTimeout(done, seconds * 1000));
        busy = false;
        if (mine.level !== level) return null;
        return { seconds, gpuMs: 2500 - 200 * level, gpuMHz: 545, samples: 4, resolve: "inPlace", foveation: level, foveationDriver: level || null, foveationTest: level ? 90 - 20 * level : null, pointTest: level ? 150 : null, interrupted: 0, stale: 0 };
      },
    };
  });
  await serveForge(ctx, resolve(dist));
  await ctx.route((url) => url.origin !== origin, (route) => { const r = route.request(); if (r.method() !== "POST") return route.fallback(); sent.push(r.postData() ?? ""); return route.fulfill({ status: 204, headers: { "access-control-allow-origin": origin } }); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + (x10 ? "/x10/?costs=short" : "/?tour=guard&costs=short"));
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.softer);
  return { ctx, page };
}
const vr = (page) => page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); }).then(() => page.waitForFunction(() => window.__nswpTest.state.xr === "presenting"));
const rows = (page) => page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-softer/.test(i.id) && !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => (typeof i.label === "function" ? i.label() : i.label)));
try {
  if (wants("whole")) {
    const bare = await open(false);
    assert.deepEqual(await rows(bare.page), [], "No row without the function");
    await bare.ctx.close();
  }

  const { page } = await open(true), ev = (f, a) => page.evaluate(f, a);
  const press = () => ev(() => { if (!window.__nswpTest.controls.run("fg-softer")) throw Error("no row"); });
  const now = () => ev(() => { const s = window.__forge.theForge().group.userData.softer; return { ...window.__softer, running: s.running, at: s.run?.at ?? 0, phase: s.run?.phase, why: s.last?.why, turns: s.last?.turns }; });
  const until = async (so, what, ms = 60000) => { for (const from = Date.now(); ; ) { const c = await now(); if (so(c)) return c; assert.ok(Date.now() - from < ms, what + ": " + JSON.stringify({ ...c, turns: 0 })); await page.waitForTimeout(50); } };
  /** The visitor's own room, before and after. */
  const own = () => ev(() => { const f = window.__forge.theForge(), { close, evening } = f.group.userData; return JSON.stringify([evening.on, evening.setup, close.on, close.setup, close.held ?? null, evening.held ?? null, !!f.sceneFrame, f.frameBudget.holding]); });
  await press();
  assert.equal((await now()).running, false, "Only in VR");
  await vr(page); await page.waitForTimeout(1000);
  if (x10) {
    const together = await ev(() => window.__nswpTest.controls.view().sections.some((s) => {
      const ids = s.items.filter((i) => !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => i.id);
      return ids.includes("fg-x10-speed") && ids.includes("fg-softer");
    }));
    assert.ok(together, "Compare softer edges is beside the X10 speed test");
  }
  // Something switched otherwise first: the test sets the room as it opens, and gives this back.
  await ev(() => { const { close } = window.__forge.theForge().group.userData; close.setup.grain = !close.setup.grain; });
  const was = await own();
  console.log((await rows(page)).join("\n"));

  if (wants("whole")) {
    await press();
    await until((c) => c.phase === "count" && c.level === 3, "strong");
    assert.notEqual(await own(), was, "The room as it opens, while it is measured");
    await page.screenshot({ path: `${pictures}/softer-strong.png` });
    const whole = await until((c) => !c.running, "the end");
    assert.deepEqual(whole.asked, [null, 0, 2, 3, 0, 2, 3, 3, 2, 0, null]);
    assert.deepEqual([whole.readings, whole.refusedReadings, whole.why, whole.level], [[0, 2, 3, 3, 2, 0], 0, "", null]);
    assert.deepEqual(whole.turns.map((t) => [t.name, t.gpuMs, t.drawn.drawing.foveation]), [["off", 25, 0], ["medium", 21, 2], ["strong", 19, 3], ["strong", 19, 3], ["medium", 21, 2], ["off", 25, 0]]);
    assert.equal(await own(), was, "The visitor's own room again");
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); window.__nswpTest.controls.signal("show:room-costs"); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${pictures}/softer-list.png` });
    const list = await rows(page);
    console.log("after\n  " + list.join("\n  "));
    assert.ok(list.some((l) => l.startsWith("Strong · 19.0 and 19.0 ms · 6.0 ms less (24%)")));
    assert.ok(list.some((l) => l.startsWith("Strong · asked strong · driver on · detail 30%")));
    assert.ok(list.some((l) => l.startsWith("Off · asked off · driver —")));
  }
  if (wants("breaks")) {
    // Stopped in the middle, and begun again at once: the reading that is still open is waited for.
    await press(); await until((c) => c.phase === "count" && c.at === 1, "medium"); await press();
    assert.deepEqual([(await now()).running, (await now()).level, await own()], [false, null, was], "After a stop");
    await press(); await until((c) => c.phase === "count" && c.at === 1, "medium again");
    // Taken off, and on again.
    await ev(() => window.__xr.updateVisibilityState("hidden"));
    assert.equal((await until((c) => c.phase === "away", "away")).level, null, "The visitor's own while the headset is off");
    await ev(() => window.__xr.updateVisibilityState("visible"));
    await until((c) => c.phase === "count" && c.at === 2, "strong once more");
    assert.equal((await now()).refusedReadings, 0, "No reading was asked for while another was open");
    // VR ends, and nobody comes back: stopped from the page.
    await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr !== "presenting");
    assert.equal((await until((c) => c.phase === "away", "out of VR")).level, null);
    await press();
    assert.deepEqual([(await now()).running, (await now()).level], [false, null]);
  }
  // Every run told once, and only by a build that may.
  await page.waitForTimeout(300);
  const labels = await rows(page), sends = labels.some((l) => l.includes("goes to BitPulse"));
  if (!sends) assert.ok(labels.some((l) => l.includes("stays on this page")), "Local results are labelled");
  const told = sent.filter((b) => b.includes('"softer-edges"')).map((b) => JSON.parse(b));
  if (x10) for (const b of told) assert.equal(b.map, "x10-desk");
  for (const b of told) assert.ok(b.steps.every(s => s.counted[10] === null), "No real interruptions measured in emulation");
  assert.equal(sent.length, told.length, "Nothing else is sent");
  assert.deepEqual(told.map((b) => [b.v, b.synthetic, b.ended, b.steps.length]), sends ? [...(wants("whole") ? [[17, true, "finished", 6]] : []), ...(wants("breaks") ? [[17, true, "stopped", 1], [17, true, "stopped", 2]] : [])] : []);
  console.log(sends ? `${told.length} reports, the longest ${Math.max(...sent.map((b) => b.length))} bytes` : "nothing sent");
  assert.deepEqual(errors, []);
  console.log("GREEN");
} finally { await browser.close(); }
