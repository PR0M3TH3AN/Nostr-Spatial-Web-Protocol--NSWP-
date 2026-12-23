// The hands page (trials/pages/quest-hands/), in a made-up Quest (iwer), before the owner tries it in his own. It
// asks: do both sides' models load with their clips; going in with a real press, does each controller get its own
// hand and controller on its grip; does the page write down each input's profile ids; and does a pull of the trigger,
// a squeeze and a thumb on A move the right hand's clips (and nothing on the left)?
// Then the thumb, on each hand in turn: does it go with the stick in the very frame the stick goes; does a button go in
// with the thumb and come out with it; is a still hand left alone? And pictures of each hand on each control.
//
// What is real: this checkout's page and its bundle, the kit's hand code (held-hands.ts) and its four models, a real
// Chrome, a real mouse press on "Enter VR". What is made up: the headset (iwer's Quest 3). Nothing is fetched from
// anywhere else: the page is answered here, as the local service answers it under the Gallery.
//
//   node scripts/quest-hands.mjs && npm run trial -- trials/quest-hands.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { mkdirSync } from "node:fs";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://gallery.test";
const PAGE = join(NSWP, "trials", "pages", "quest-hands");
const KIT_HANDS = join(NSWP, "packages", "sdk", "assets", "hands");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".glb": "application/octet-stream" };
if (!existsSync(join(PAGE, "hands.js"))) throw new Error("Make the page's script first: node scripts/quest-hands.mjs");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got };
  if (!ok) fail.push(name);
};
const CLIPS = ["fingers-open", "fingers-squeezed", "hold", "index-pulled", "index-rest", "thumb-lower", "thumb-rest", "thumb-stick", "thumb-up", "thumb-upper"];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  /** The page in a context of its own, sealed, and gone into with a real press of its button. */
  const open = async () => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 760 } });
    const elsewhere = new Set();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      // The kit's hands, as every world serves them.
      if (url.origin === SITE && /^\/hands\/kit\/[a-z-]+\.glb$/.test(url.pathname)) {
        const file = join(KIT_HANDS, url.pathname.slice("/hands/kit/".length));
        return existsSync(file) ? fulfill(route, { status: 200, contentType: "application/octet-stream", body: readFileSync(file) }) : fulfill(route, { status: 404, body: "not here" });
      }
      if (url.origin !== SITE || !url.pathname.startsWith("/trial-pages/quest-hands/")) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      const rest = url.pathname.slice("/trial-pages/quest-hands/".length) || "index.html";
      const file = normalize(join(PAGE, rest));
      if (!file.startsWith(PAGE) || !existsSync(file)) return fulfill(route, { status: 404, body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: siteRules(join(NSWP, "sites", "gallery", "dist"))(url.pathname), body: readFileSync(file) });
    });
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(`${SITE}/trial-pages/quest-hands/?emulate`, { timeout: 60000 });
    await page.waitForFunction(() => window.__questHands?.said().some((l) => l.startsWith("models:")), null, { timeout: 30000 }).catch(() => {});
    const said = () => page.evaluate(() => window.__questHands.said());
    /** In, with a real press of the button. */
    const goIn = async () => {
      await page.waitForFunction(() => !document.getElementById("enter").disabled, null, { timeout: 10000 }).catch(() => {});
      const box = await page.locator("#enter").boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForFunction(() => window.__questHands.said().some((l) => l.startsWith("session:")), null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);
    };
    return { ctx, page, errors, elsewhere, said, goIn };
  };
  const { ctx, page, errors, elsewhere, said, goIn } = await open();
  const first = await said();
  const loaded = first.find((l) => l.startsWith("models:")) ?? "";
  check("both sides' models load, with every clip the artist named", loaded.startsWith("models: both sides loaded") && CLIPS.every((c) => loaded.includes(c)), loaded);
  await goIn();
  const inside = await said();
  check("going in is written down, with the features the headset gave", inside.some((l) => l.startsWith("session:")), inside);
  const inputs = inside.filter((l) => l.startsWith("input:"));
  check("each controller's profile ids are written down, a line each", ["left", "right"].every((s) => inputs.some((l) => l.startsWith(`input: ${s} `) && /profiles=\[[a-z0-9-]+/.test(l))), inputs);
  const held = await page.evaluate(() => window.__questHands.held());
  check("each controller has its own hand and controller on its grip", held.left.attached && held.right.attached && held.left.visible && held.right.visible, held);

  // The right hand moved, as the kit would move it: a pull of the trigger, a squeeze, the thumb on A.
  await page.evaluate(() => {
    const r = window.__xr.controllers.right;
    r.updateButtonValue("trigger", 0.6);
    r.updateButtonValue("squeeze", 1);
    r.updateButtonTouch("a-button", true);
  });
  await page.waitForTimeout(500);
  // A picture of the hands as the made-up headset holds them, for a look (written to SHOTS, never committed).
  await page.evaluate(() => {
    const d = window.__xr;
    d.controllers.left.position.set(-0.16, 1.45, -0.4);
    d.controllers.right.position.set(0.16, 1.45, -0.4);
  });
  await page.waitForTimeout(300);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, "quest-hands.png") });
  const right = await page.evaluate(() => window.__questHands.weights("right"));
  const left = await page.evaluate(() => window.__questHands.weights("left"));
  check("a pull of the trigger moves the index finger that far", Math.abs(right["index-pulled"] - 0.6) < 0.02 && Math.abs(right["index-rest"] - 0.4) < 0.02, right);
  check("a squeeze closes the other fingers", right["fingers-squeezed"] === 1 && right["fingers-open"] === 0, right);
  check("the thumb on A is the thumb's lower pose, and only that", right["thumb-lower"] === 1 && ["thumb-upper", "thumb-stick", "thumb-rest", "thumb-up"].every((n) => right[n] === 0), right);
  check("the left hand stays as it was", left["index-pulled"] === 0 && left["fingers-squeezed"] === 0, left);
  // And let go: back to rest, the thumb up off everything.
  await page.evaluate(() => {
    const r = window.__xr.controllers.right;
    r.updateButtonValue("trigger", 0);
    r.updateButtonValue("squeeze", 0);
    r.updateButtonTouch("a-button", false);
  });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => window.__questHands.weights("right"));
  check("let go, the hand goes back to rest", after["index-rest"] === 1 && after["fingers-open"] === 1, after);

  // Hands with the controllers: iwer tracks one or the other, so here only "not seen" can be said; the headset says.
  const end = await said();
  check("the page says nothing of hands with controllers until it sees both at once", !end.some((l) => l.startsWith("hands and controllers tracked together")), end);
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
  results.said = end;
  await ctx.close();

  // ---------- the thumb pressing, and riding the stick; on each hand ----------
  const two = await open();
  await two.goIn();
  const hands = (ask, arg) => two.page.evaluate(ask, arg);
  const round2 = (n) => Math.round(n * 100) / 100;
  const LET_GO = [["thumbstick", false, 0], ["trigger", false, 0], ["squeeze", false, 0], ["thumbrest", false, 0]];
  for (const side of ["right", "left"]) {
    const lower = side === "right" ? "a-button" : "x-button";
    const upper = side === "right" ? "b-button" : "y-button";
    const out = side === "right" ? 1 : -1;
    /** This side's controls set, all in one go: buttons by [id, touched, value], and the stick. */
    const set = (buttons, stick) =>
      hands(([side, buttons, stick]) => {
        const c = window.__xr.controllers[side];
        for (const [id, touched, value] of buttons) {
          c.updateButtonTouch(id, touched);
          c.updateButtonValue(id, value);
        }
        if (stick) c.updateAxes("thumbstick", ...stick);
      }, [side, buttons, stick]);
    const letGo = () => set([...LET_GO, [lower, false, 0], [upper, false, 0]], [0, 0]);
    const watch = () => hands((side) => window.__questHands.watch(side), side);
    const frames = () => hands(() => window.__questHands.frames());
    const wait = (ms) => two.page.waitForTimeout(ms);
    // Near the eyes, tipped so that its controls face them, or from its side; and the other hand out of the way.
    const hold = (view) =>
      hands(([side, view, out]) => {
        const d = window.__xr;
        const turned = view === "face" ? [Math.sin(0.4), 0, 0, Math.cos(0.4)] : [0, Math.sin(0.65) * out, 0, Math.cos(0.65)];
        d.controllers[side].position.set(0, d.position.y - (view === "face" ? 0.1 : 0.04), -0.24);
        d.controllers[side].quaternion.set(...turned);
        d.controllers[side === "right" ? "left" : "right"].position.set(0, 0.2, 1);
      }, [side, view, out]);
    const picture = async (name) => {
      for (const view of ["face", "side"]) {
        await hold(view);
        await wait(120);
        await two.page.screenshot({ path: join(SHOTS, `quest-hands-${side}-${name}-${view}.png`) });
      }
    };
    await hold("face");

    // Round the stick's ends, and back through the middle, a frame or more at each.
    await set([["thumbstick", true, 0]], [0, 0]);
    await wait(400);
    await watch();
    await hands(async (side) => {
      const c = window.__xr.controllers[side];
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * 2 * Math.PI;
        c.updateAxes("thumbstick", Math.cos(a) * (1 - i / 120), Math.sin(a) * (1 - i / 120));
        await frame();
      }
    }, side);
    const ridden = await frames();
    const tilts = new Set(ridden.map((f) => f.axes.map(round2).join())).size;
    const lagMm = Math.max(...ridden.map((f) => f.lag));
    check(`${side}: the thumb goes with the stick in the very frame the stick goes`, tilts > 20 && ridden.every((f) => f.lag < 0.001), { frames: ridden.length, tilts, lagMm });
    results[`stick-${side}`] = { frames: ridden.length, tilts, lagMm: round2(lagMm) };

    // Pressed while tilted: both at once.
    await set([["thumbstick", true, 1]], [out, 0]);
    await wait(400);
    await watch();
    await wait(50);
    await set([["thumbstick", true, 1]], [out * 0.99, 0]);
    await wait(200);
    const last = (await frames()).at(-1);
    check(`${side}: pressed while tilted, it does both`, last?.weights["thumb-stick"] === 1 && last.weights["thumb-stick-pressed"] === 1 && last.depth.stick > 0.999, last);

    // To the lower button, pressed and let go: the button and the thumb together in every frame, and no step longer than
    // its time allows.
    await letGo();
    await set([[lower, true, 0]]);
    await wait(400);
    await hands((side) => window.__questHands.meet(side, "lower"), side);
    await watch();
    await set([[lower, true, 1]]);
    await wait(400);
    await set([[lower, true, 0]]);
    await wait(400);
    const pressed = await frames();
    const pressing = (f) => f.weights["thumb-lower-pressed"];
    const steps = pressed.slice(1).map((f, i) => ({ ms: f.at - pressed[i].at, by: pressing(f) - pressing(pressed[i]) }));
    const offMm = Math.max(...pressed.map((f) => f.off ?? Infinity));
    check(`${side}: a button goes in with the thumb and comes out with it`, pressed.some((f) => pressing(f) === 1) && pressing(pressed.at(-1)) === 0 && pressed.every((f) => Math.abs(f.depth.lower - pressing(f)) < 0.001) && offMm < 0.1, pressed.map((f) => [round2(pressing(f)), round2(f.depth.lower), round2(f.off)]));
    check(`${side}: in no less than 40 ms, and out in no less than 60`, steps.every((d) => d.by <= d.ms / 40 + 0.01 && -d.by <= d.ms / 60 + 0.01), steps.filter((d) => d.by));
    results[`press-${side}`] = { framesOnTheWay: pressed.filter((f) => pressing(f) > 0 && pressing(f) < 1).length, padOffMm: round2(offMm) };

    // Still: posed no more.
    const before = await hands(() => window.__questHands.mixed());
    await wait(400);
    const after2 = await hands(() => window.__questHands.mixed());
    check(`${side}: held still, no hand is posed again`, after2 === before, { before, after: after2 });

    // A picture of each thing the hand does, from its face and from its side: for a look (never committed).
    const LOOKS = {
      up: [[], [0, 0]],
      rest: [[["thumbrest", true, 0]], [0, 0]],
      stick: [[["thumbstick", true, 0]], [0, 0]],
      "stick-pressed": [[["thumbstick", true, 1]], [0, 0]],
      "stick-forward": [[["thumbstick", true, 0]], [0, -1]],
      "stick-back": [[["thumbstick", true, 0]], [0, 1]],
      "stick-left": [[["thumbstick", true, 0]], [-1, 0]],
      "stick-right": [[["thumbstick", true, 0]], [1, 0]],
      lower: [[[lower, true, 0]], [0, 0]],
      "lower-pressed": [[[lower, true, 1]], [0, 0]],
      upper: [[[upper, true, 0]], [0, 0]],
      "upper-pressed": [[[upper, true, 1]], [0, 0]],
      "fingers-half": [[["trigger", true, 0.5], ["squeeze", true, 0.5]], [0, 0]],
      "fingers-closed": [[["trigger", true, 1], ["squeeze", true, 1]], [0, 0]],
    };
    for (const [name, [buttons, stick]] of Object.entries(LOOKS)) {
      await letGo();
      await set(buttons, stick);
      await wait(250);
      await picture(name);
    }
    await letGo();
  }
  check("the thumbs' part: nothing went wrong on the page, and nothing was asked of anywhere else", !two.errors.length && !two.elsewhere.size, { errors: two.errors, elsewhere: [...two.elsewhere] });
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).filter((k) => !/^(said|stick-|press-)/.test(k)).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
