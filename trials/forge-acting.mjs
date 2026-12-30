// Acting for a character, in a made-up headset: a wave and a hand-over, acted with moved controllers, come out on two bodies.
// After building with --quest-tour --acting: node trials/forge-acting.mjs <dist> <out>. No server, no login; every host but the page is refused.
// Of a build with --acting-try=https://<a preview>/<folder>/, give the folder it lies in, with the preview's vercel.json and the new rules in one: the
// room is opened there, on a computer and a phone too, nothing may be asked for outside its folder, and one can leave it.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg = join(ROOT, "sites/forge/dist"), outArg = join(ROOT, ".shots/acting")] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), headers = siteRules(dist), errors = [], report = { emulated: true };
const folder = readdirSync(dist).find((n) => n === "acting" && existsSync(join(dist, n, "beside.js"))), origin = folder ? "https://nswp-forge-preview.vercel.app" : "https://forge.bitblocks.network", address = origin + (folder ? "/" + folder + "/" : "/?tour=acting");
/** What was asked for outside the folder, or sent anywhere. */
const strays = [], left = [];
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-acting: over 6 minutes"); process.exit(2); }, 360000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "ok    " : "FAIL  ") + name + (ok ? "" : "  " + JSON.stringify(got)?.slice(0, 500))); };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function open(options, worn) {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...options });
  if (worn) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => { strays.push(ws.url()); ws.close(); });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (route.request().isNavigationRequest() && url.href.startsWith("https://forge.bitblocks.network/dev/")) { left.push(url.href); return route.fulfill({ contentType: "text/html", body: "Dev Worlds" }); }
    if (folder && !(url.origin === origin && url.pathname.startsWith("/" + folder + "/"))) strays.push(route.request().method() + " " + url.href);
    const file = resolve(dist, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(dist + sep) || !existsSync(file)) { if (url.origin === origin) errors.push("not there: " + url.pathname); return route.abort(); }
    return fulfill(route, { headers: headers(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(address, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__acting);
  await page.waitForTimeout(1500);
  return { ctx, page };
}
try {
  for (const [way, options] of Object.entries({ phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desk: { viewport: { width: 1280, height: 800 } } })) {
    const { ctx, page } = await open(options);
    await page.screenshot({ path: join(out, "0-" + way + ".png") });
    const said = await page.evaluate(() => { const e = document.querySelector(".forge-act-page"), r = e?.getBoundingClientRect(); return { text: e?.textContent, left: r?.left, right: innerWidth - r?.right, rows: Math.round((r?.height - 20) / parseFloat(getComputedStyle(e).lineHeight)) }; });
    check(way + ": it says in words that it needs a headset", said.text === "This room needs a headset. Open it in yours to act." && said.left >= 0 && said.right >= 0 && said.rows <= 2, said);
    await ctx.close();
  }
  const { page } = await open({ viewport: { width: 1280, height: 860 } }, true);
  await page.evaluate(() => { window.__xr.position.set(0, 1.64, 0); window.__nswpTest.controls.run("vr"); });
  await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  await page.waitForTimeout(1500);
  const board = () => page.evaluate(() => window.__acting.board().split("\n"));
  check("on arrival the board says what to do", (await board())[0] === "Grab the case and hand it over", await board());

  // The hands of whoever wears it: where the palm is, which way the fingers and the thumb go. In the headset's own space, where -z is ahead.
  await page.evaluate(() => {
    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const back = (q) => [-q[0], -q[1], -q[2], q[3]], turn = (q, v) => mul(mul(q, [...v, 0]), back(q)).slice(0, 3);
    /** The turn whose y goes from the fingers to the wrist, and whose z goes away from the thumb. */
    const grip = (f, t) => {
      const y = f.map((v) => -v), z = t.map((v) => -v), x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
      const m = [x, y, z], w = Math.sqrt(Math.max(0, 1 + x[0] + y[1] + z[2])) / 2;
      if (w > 1e-3) return [(m[1][2] - m[2][1]) / (4 * w), (m[2][0] - m[0][2]) / (4 * w), (m[0][1] - m[1][0]) / (4 * w), w];
      const i = x[0] >= y[1] && x[0] >= z[2] ? 0 : y[1] >= z[2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]), q = [0, 0, 0, 0];
      q[i] = s / 2; q[j] = (m[i][j] + m[j][i]) / (2 * s); q[k] = (m[i][k] + m[k][i]) / (2 * s); q[3] = (m[j][k] - m[k][j]) / (2 * s);
      return q;
    };
    const offsets = {};
    window.__hand = (side, at, f, t, closed = 0) => {
      const c = window.__xr.controllers[side], o = offsets[side], q = mul(grip(f, t), back(o.q)), p = turn(q, o.p);
      c.quaternion.set(...q); c.position.set(...at.map((v, i) => v - p[i])); c.updateButtonValue("squeeze", closed);
    };
    window.__measure = async () => {
      for (const side of ["left", "right"]) { const c = window.__xr.controllers[side]; c.position.set(side === "left" ? -.2 : .2, 1, -.2); c.quaternion.set(0, 0, 0, 1); }
      await new Promise((r) => setTimeout(r, 500));
      const all = window.__nswpTest.xrSpaces();
      for (const i of [0, 1]) { const [ray, held] = [all[2 * i], all[2 * i + 1]], side = ray.position.x < 0 ? "left" : "right"; offsets[side] = { q: held.quaternion.toArray(), p: held.position.toArray().map((v, k) => v - ray.position.toArray()[k]) }; }
      return offsets;
    };
    const rest = () => window.__hand("left", [-.25, .85, -.05], [0, -1, 0], [0, 0, -1]);
    const ease = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
    /** The thumb's way, square to the fingers. */
    const square = (t, f) => { const d = t[0] * f[0] + t[1] * f[1] + t[2] * f[2]; return unit(t.map((v, i) => v - d * f[i])); };
    window.__moves = {
      wave(t) {
        rest();
        const up = ease(t / .7) * (1 - ease((t - 3.2) / .7)), s = up * Math.sin(2 * Math.PI * 1.6 * (t - .7)) * .32;
        const f = unit(mix([0, -1, -.01], [Math.sin(s), Math.cos(s), -.3], up));
        window.__hand("right", mix([.25, .85, -.05], [.38 + s * .25, 1.68, -.28], up), f, square(mix([0, 0, -1], [-1, 0, 0], up), f));
      },
      give(t, box) {
        rest();
        // Taken from above, turned over on the way, and held out on an open palm.
        const reach = ease(t / .9), out = ease((t - 1.3) / .8), home = ease((t - 3.4) / .5), over = Math.PI * out * (1 - home);
        const at = mix(mix(mix([.25, .85, -.05], [box[0], box[1] + .045, box[2]], reach), [.12, 1.3, -.64], out), [.25, .85, -.05], home), flat = Math.min(reach * 2, 1) * (1 - home);
        const f = unit(mix([0, -1, 0], [0, 0, -1], flat));
        window.__hand("right", at, f, square(mix([0, .01, -1], [-Math.cos(over), Math.sin(over), 0], flat), f), t > 1 && t < 3.3 ? 1 : 0);
      },
    };
  });
  report.offsets = await page.evaluate(() => window.__measure());
  const spots = await page.evaluate(() => ({ hands: window.__nswpTest.xrHands(), things: window.__acting.things() }));
  report.spots = spots;
  const box = spots.things[0].at.map((v, i) => v - spots.hands.floor[i]);
  report.box = box;
  const below = Math.atan2(spots.hands.head[1] - spots.things[0].at[1], Math.hypot(spots.things[0].at[0] - spots.hands.head[0], spots.things[0].at[2] - spots.hands.head[2])) * 180 / Math.PI;
  check("on arrival the case is seen, looking straight ahead", spots.things[0].on && below < 37, below);
  await page.evaluate(() => window.__moves.wave(0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, "eyes-1-arrival.png"), clip: { x: 0, y: 0, width: 640, height: 860 } });
  // Not so high that it is a wave.
  await page.evaluate(() => window.__moves.wave(.33));
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(out, "1-mirror.png") });
  check("a hand that is only lifted a little starts nothing", !await page.evaluate(() => window.__acting.going() || window.__acting.take()));
  const mirror = await page.evaluate(() => window.__acting.palms());
  check("while nothing is acted they copy: the arm across from the lifted one goes up", mirror.every(([right, left]) => left.at[1] > right.at[1] + 0.1), mirror);

  for (const [n, name] of [["2", "wave"], ["3", "give"]]) {
    // The one who acts: moved for each picture the headset draws. Their own hand begins the take, and ends it.
    await page.evaluate(() => window.__moves.wave(0));
    await page.waitForTimeout(1300);
    if (name === "give") await page.evaluate(() => window.__xr.quaternion.set(-Math.sin(.11), 0, 0, Math.cos(.11)));
    const played = page.evaluate(async ([name, box]) => {
      const a = window.__acting, from = a.elapsed();
      let pictures = 0, began, words;
      for (;;) {
        const t = a.elapsed() - from;
        window.__moves[name](t, box);
        pictures++;
        await new Promise((r) => setTimeout(r, 12));
        if (a.going() && began === undefined) began = t;
        if (a.going()) words = a.board().split("\n")[0];
        if (began !== undefined && !a.going()) return { pictures, began, words, ended: t };
        if (t > 14) return { stuck: true, began };
      }
    }, [name, box]);
    if (name === "give") { await page.waitForTimeout(2800); await page.screenshot({ path: join(out, "eyes-2-take.png"), clip: { x: 0, y: 0, width: 640, height: 860 } }); }
    const seen = await played;
    await page.evaluate(() => window.__xr.quaternion.set(0, 0, 0, 1));
    check(name + ": the board says how it ends, and then how to try again", seen.words === (name === "give" ? "Hold it out to them, then let go" : "Wave, then lower your hand") && (await board())[1] === "Grab the case or wave to try again", [seen, await board()]);
    const take = await page.evaluate(() => window.__acting.take());
    report[name] = { ...seen, frames: take?.frames.length, held: take?.held, eye: take?.eye };
    writeFileSync(join(out, name + ".json"), JSON.stringify(take ?? null));
    check(name + ": about four seconds are kept, with both hands in every one", take?.name === name && take.frames.length > 105 && take.frames.length < 165 && take.frames.every((f) => f.hands[0] && f.hands[1]), report[name]);
    if (name === "give") check("give: the case is taken with the right hand, and let go", take?.held?.hand === 0 && take.held.from > 0.7 && take.held.from < 1.4 && take.held.to > 3.1 && take.held.to < 3.7, take?.held);
    else {
      const up = take.frames.slice(36, 90).map((f) => f.hands[0]);
      check("wave: the hand is up beside the head, fingers up, thumb toward the head", up.every((h) => h.at[1] > 1.5 && h.fingers[1] > 0.8 && h.thumb[0] > 0.8), up[20]);
    }
    // One whole time through as it plays: what the palms do, and a picture from each part of it.
    await page.waitForFunction(() => window.__acting.at() < 0.2);
    const rows = await page.evaluate(async () => { const rows = []; let last = -1; for (;;) { const t = window.__acting.at(); if (t < last || rows.length > 2000) return rows; if (t !== last) rows.push({ t, palms: window.__acting.palms(), things: window.__acting.things() }); last = t; await new Promise((r) => requestAnimationFrame(r)); } });
    const inside = rows.filter((r) => r.t > 0.4 && r.t < 3.9);
    report[name].shortMm = Math.round(1000 * Math.max(...inside.flatMap((r) => r.palms.map(([right]) => right.short))));
    // Out and forward by each body's own arm. How high goes by its own head, and is looked at below.
    const apart = Math.max(...inside.map((r) => { const [a, b] = r.palms.map(([right]) => right.at.map((v) => v / right.length)); return Math.hypot(a[0] - b[0], a[2] - b[2]); }));
    report[name].apart = Math.round(apart * 1000) / 1000;
    let fastest = 0;
    for (let i = 1; i < rows.length; i++) rows[i].palms.forEach(([right], b) => { const p = rows[i - 1].palms[b][0].at; fastest = Math.max(fastest, Math.hypot(...right.at.map((v, k) => v - p[k])) / Math.max(rows[i].t - rows[i - 1].t, 1 / 90)); });
    report[name].fastest = Math.round(fastest * 10) / 10;
    check(name + ": both bodies do the same, each in its own arms", apart < 0.12, apart);
    check(name + ": every hand is drawn, all the time", rows.every((r) => r.palms.every((p) => p.every((h) => h.drawn))));
    if (name === "wave") {
      const waving = rows.filter((r) => r.t > 1 && r.t < 3).map((r) => r.palms.map(([right]) => right));
      report.wave.eyesMm = [0, 1].map((b) => waving.reduce((n, r) => n + r[b].eyes * 1000, 0) / waving.length).map(Math.round);
      check("wave: each hand is beside the head of its own body, and its forearm points up", waving.length > 20 && waving.every((r) => r.every((h) => Math.abs(h.eyes) < 0.1 && h.forearm > 0.6)), waving[10]);
    }
    check(name + ": no hand jumps", fastest < 6, fastest);
    if (name === "give") {
      const held = rows.filter((r) => r.t > take.held.from + 0.1 && r.t < take.held.to - 0.1).map((r) => r.things.slice(1));
      // As far as the actor's own hand went, in each body's arms.
      const hand = (t) => take.frames[Math.round(t * take.hz)].hands[0].at[2], went = hand(take.held.to - 0.1) - hand(take.held.from + 0.1);
      const moved = held.at(-1).map((x, i) => ({ up: x.at[1] - held[0][i].at[1], ahead: x.at[2] - held[0][i].at[2], want: (went * rows[0].palms[i][0].length) / (0.405 * take.eye) }));
      report.give.moved = moved;
      // Their arms never go quite straight: what one is short of a hand held out as far as it goes, and no more than 8 cm.
      const short = inside.reduce((most, r) => most.map((m, i) => Math.max(m, r.palms[i][0].short)), moved.map(() => 0));
      check("give: each body carries a case, up and as far forward as the actor did", held.length > 5 && held.every((h) => h.every((x) => x.on)) && moved.every((m) => m.up > 0.04 && m.want > 0.03 && m.ahead > 0 && m.ahead - m.want < 0.04), [moved, short]);
      check("give: no arm is more than 8 cm short", short.every((n) => n < 0.08) && moved.every((m, i) => m.want - m.ahead < 0.04 + short[i]), [moved, short]);
    }
    for (const [k, t] of (name === "wave" ? [0.5, 1.2, 1.5, 1.8, 3.6] : [0.6, 1.15, 1.8, 2.6, 3.7]).entries()) {
      await page.waitForFunction((t) => { const at = window.__acting.at(); return at >= t && at < t + 0.25; }, t, { polling: 16 });
      await page.screenshot({ path: join(out, `${n}-${name}-${k}.png`) });
    }
    if (name === "give") {
      await page.waitForFunction(() => { const at = window.__acting.at(); return at >= 2.6 && at < 2.75; }, null, { polling: 16 });
      await page.screenshot({ path: join(out, "eyes-3-replay.png"), clip: { x: 0, y: 0, width: 640, height: 860 } });
    }
    // From close by, one body at a time, with one eye: at least half the picture high.
    for (const [who, x] of [["marlow", -0.75], ["seven", 0.85]]) {
      await page.evaluate((x) => window.__xr.position.set(x, 1.15, -1.15), x);
      for (const t of name === "wave" ? [1.35, 1.7] : [1.5, 2.6]) {
        await page.waitForFunction((t) => { const at = window.__acting.at(); return at >= t && at < t + 0.12; }, t, { polling: 16 });
        await page.screenshot({ path: join(out, `close-${name}-${who}-${String(t).replace(".", "")}.png`), clip: { x: 0, y: 0, width: 640, height: 860 } });
      }
    }
    // From the side as well: whether it lies on the palm is seen there.
    if (name === "give") {
      await page.evaluate(() => { window.__xr.position.set(-2, 1.3, -2.15); window.__xr.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2); });
      await page.waitForFunction(() => { const at = window.__acting.at(); return at >= 2.6 && at < 2.75; }, null, { polling: 16 });
      await page.screenshot({ path: join(out, "close-give-marlow-side.png"), clip: { x: 0, y: 0, width: 640, height: 860 } });
    }
    await page.evaluate(() => { window.__xr.position.set(0, 1.64, 0); window.__xr.quaternion.set(0, 0, 0, 1); });
  }
  if (folder) {
    const tile = await page.evaluate(() => { const v = window.__nswpTest.controls.view(); return { name: v.world?.name, rows: v.sections.filter((s) => s.world).flatMap((s) => s.items.map((r) => r.label)) }; });
    check("the way out is where the board says", tile.name === "Act" && tile.rows.includes("Back to Dev Worlds"), tile);
    await page.evaluate(() => window.__nswpTest.controls.run("back-to-dev"));
    await page.waitForURL((u) => u.href.startsWith("https://forge.bitblocks.network/dev/"), { timeout: 8000 }).catch(() => {});
    for (let i = 0; i < 50 && !left.length; i++) await page.waitForTimeout(100);
    check("one leaves to Dev Worlds, in the headset", page.url().startsWith("https://forge.bitblocks.network/dev/#"), [left, page.url()]);
    check("nothing was asked for outside the folder, and nothing sent", !strays.length, strays);
  }
  check("no fault on the page", !errors.length, errors);
} catch (e) { bad++; console.error(String(e).slice(0, 600)); } finally {
  writeFileSync(join(out, "report.json"), JSON.stringify({ ...report, errors }, null, 1));
  console.log(JSON.stringify(report));
  await browser.close();
}
console.log(bad ? bad + " wrong" : "all right");
process.exit(bad ? 1 : 0);
