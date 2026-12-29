// The guard room's timing in a made-up headset, pressed by hand: the arch on the arm, then "Time each part" in the room as it opens, with
// "Evening atmosphere" on beside it. The figures go to a pretend BitPulse, and the lines still stand after the room is entered again.
// node --import tsx trials/forge-room-timings.mjs <quest-tour build> <pictures>, about four minutes. Nothing leaves this computer.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, releaseRead } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, pictures] = process.argv.slice(2);
assert.ok(dist && pictures, "Expected <quest-tour build> <pictures>");
setTimeout(() => { console.log("Out of time"); process.exit(2); }, 330000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } }), sent = [], errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (w) => w.close());
  await headset(ctx);
  await serveForge(ctx, dist);
  // The pretend BitPulse: every POST to another address ends here.
  await ctx.route((url) => url.origin !== origin, (route) => {
    const r = route.request();
    if (r.method() !== "POST") return route.fallback();
    sent.push({ to: new URL(r.url()).host, body: r.postData() });
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": origin } });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  const aim = (target) => ev((target) => {
    const c = window.__nswpTest.console; let top = c.group; while (top.parent) top = top.parent;
    let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent; rig.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z);
    const a = rig.worldToLocal(from), d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
    r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
  }, target);
  const pull = async () => { await page.waitForTimeout(150); await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(130); await releaseRead(page, "right"); await page.waitForTimeout(150); };
  const spot = (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words);
  // The menu glides after the hand that wears it: it is aimed at until it has stood still.
  const press = async (words) => {
    for (let i = 0; i < 40 && !(await spot(words)); i++) {
      await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), i < 26 ? .6 : -.6); await page.waitForTimeout(250);
      await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0)); await page.waitForTimeout(200);
    }
    let was = null, still = 0;
    for (let i = 0; i < 30 && still < 3; i++) {
      const at = await spot(words); if (!at) return false;
      await aim(at); await page.waitForTimeout(150);
      still = was && Math.hypot(...at.map((v, k) => v - was[k])) < .002 ? still + 1 : 0; was = at;
    }
    // A row half under the menu's lower edge has a place but takes no ray: scroll on until the ray holds it.
    const held = () => ev(() => window.__nswpTest.console.sheet?.state.forward?.startsWith("sheet:act:") ?? false);
    for (let i = 0; i < 6 && words !== "Menu" && !(await held()); i++) {
      await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, .6)); await page.waitForTimeout(200);
      await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0)); await page.waitForTimeout(500);
      const at = await spot(words); if (!at) return false;
      await aim(at); await page.waitForTimeout(400);
    }
    await pull(); return true;
  };

  const rows = () => ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel").items
    .filter((i) => /^fg-(close|evening)/.test(i.id) && !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => (typeof i.label === "function" ? i.label() : i.label)));
  const enter = async () => {
    await page.goto(origin + "/?tour=guard");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.close);
    await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await page.waitForTimeout(3000);
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    await page.waitForTimeout(2000);
    await by("Menu");
  };
  const by = async (words) => { assert.ok(await press(words), "Nothing to press: " + words); await page.waitForTimeout(700); };
  // The lines are no buttons, so a ray finds no name there: the stick scrolls down to them, the ray on the menu.
  const down = async (row) => {
    const at = await spot(row);
    if (at) await aim(at); // Out of sight after a press further down: the ray is still on the menu then.
    for (let i = 0; i < 9; i++) for (const y of [1, 0]) { await ev((y) => window.__xr.controllers.right.updateAxes("thumbstick", 0, y), y); await page.waitForTimeout(200); }
    await page.waitForTimeout(500);
  };
  const shot = (name) => page.screenshot({ path: pictures + "/room-timings-" + name + ".png" });

  await enter();
  const on = () => ev(() => { const { evening, close } = window.__forge.theForge().group.userData; return [evening.on, close.on]; });
  assert.deepEqual(await on(), [true, true], "The room opens with both on");
  // One press each switches them off, and one more on again.
  await by("Evening atmosphere"); await by("Close-up detail");
  assert.deepEqual(await on(), [false, false]);
  await by("Evening atmosphere"); await by("Close-up detail");
  assert.deepEqual(await on(), [true, true]);
  await shot("1-before");
  await by("Time each part \u00b7 about 2 minutes");
  assert.deepEqual(await rows(), ["Stop timing the parts"], "While it runs nothing else of the two can be changed");
  const from = Date.now();
  while ((await rows()).includes("Stop timing the parts")) { assert.ok(Date.now() - from < 200000, "The timing never ended"); await page.waitForTimeout(1000); }
  await page.waitForTimeout(1500);
  const after = await rows();
  await down("Evening atmosphere");
  await shot("2-after");
  assert.equal(sent.length, 1, "One report");
  const body = JSON.parse(sent[0].body);
  console.log(sent[0].to, sent[0].body.length, "bytes", JSON.stringify(body).slice(0, 700));
  assert.deepEqual([body.v, body.test, body.map, body.beside, body.settings, body.synthetic, body.session, body.turns.length], [15, "room-parts", "guard", "whole", "set", true, "xr-emulated", 20]);
  // This room comes with its light finished ahead of time; a made-up headset has no graphics chip to read.
  assert.equal(body.lamps, "finished");
  assert.ok(body.picture.length === 6 && body.picture[0] > 0 && body.picture[1] > 0, "The picture's size: " + body.picture);
  assert.ok(body.turns.every((t) => t.length === 6 && t[3] === null && t[4] === null && t[5] === 0));
  const stood = (all) => all.slice(all.findIndex((l) => l.startsWith("Timed at ")));
  assert.equal(stood(after).length, 12, "When, ten lines, and what became of them");
  assert.match(stood(after)[0], /^Timed at .+ \u00b7 Evening atmosphere on, the cheaper kind$/);
  assert.match(stood(after)[11], /^Done and sent\. BitPulse has it/);
  await enter();
  assert.deepEqual(stood(await rows()), stood(after), "The same lines after the room is entered again");
  await down("Evening atmosphere");
  await shot("3-again");
  assert.equal(sent.length, 1, "Nothing sent twice");
  assert.deepEqual(errors, []);
  console.log("GREEN", stood(after).join("\n  "));
} finally { await browser.close(); }
