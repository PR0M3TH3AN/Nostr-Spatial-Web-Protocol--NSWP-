// "Empty room" (sites/forge/src/empty-room.ts) in a made-up headset, with pictures paced by a pretend browser whose own
// costs are known: does the test find them, twice alike, and does it tell taking turns from overlapping? Sealed: every
// host but Forge is refused. No real browser's speed is judged here.
// node --import tsx trials/forge-empty-room.mjs      (after building Forge; DIST=<folder> for another build)
// The same with --guards: what it says when it can't draw or can't begin. About three minutes.
// It ends at the first fault: a page that has stopped answers nothing that comes after.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };
setTimeout(() => { console.error("forge-empty-room: over 9 minutes"); process.exit(2); }, 540000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
const GUARDS = process.argv.includes("--guards");
let bad = 0, state = null;
const refused = new Set();
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; return ok; };
/** What the rest stands on. */
const must = (n, ok, got) => { if (!check(n, ok, got)) throw new Error("stopped at: " + n); };
/**
 * Pictures come at 72 a second, as a headset asks for them, and later when the pretend browser needs longer: `own` ms
 * for itself in every frame, `layer` ms of graphics for each layer, beside the page's work or after it (`turns`).
 */
const PACE = `{
  const tick = 1000 / 72; let waiting = [], due = performance.now(), n = 0;
  window.__pace = { own: 3, layer: 1.5, turns: false };
  const { port1, port2 } = new MessageChannel();
  const wait = () => { const left = due - performance.now(); if (left > 5) setTimeout(wait, left - 4.5); else port2.postMessage(0); };
  port1.onmessage = () => {
    if (performance.now() < due) return void port2.postMessage(0);
    const began = performance.now(), now = waiting; waiting = [];
    // As in a browser: one that throws is said, and the next picture comes all the same.
    window.__inFrame = true;
    for (const [, f] of now) try { f(began); } catch (e) { reportError(e); }
    window.__inFrame = false;
    const { own, layer, turns } = window.__pace, page = performance.now() - began + own, chip = (window.__room?.now.layers ?? 0) * layer;
    due = Math.max(due + tick, began + (turns ? page + chip : Math.max(page, chip)));
    if (due < performance.now()) due = performance.now();
    if (waiting.length) wait(); else idle = true;
  };
  let idle = true;
  window.requestAnimationFrame = (f) => { waiting.push([++n, f]); if (idle) { idle = false; wait(); } return n; };
  window.cancelAnimationFrame = (id) => { waiting = waiting.filter(([i]) => i !== id); };
}`;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${PACE}; ${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => { window.__asked = a; const s = (window.__session = await ask(...a));
      if (window.__loseAtOnce) window.__lose(1000);
      // Plain to the page's clock, never to its frames: a run that can't begin, whatever the reason.
      if (window.__stuck) Object.defineProperty(s, "visibilityState", { configurable: true, get: () => (window.__inFrame ? "hidden" : "visible") });
      if (window.__front) Object.defineProperty(s, "visibilityState", { configurable: true, get: () => (window.__front ? "visible-blurred" : "visible") }); return s; }; }`);
  // Its extension can only be asked for while there is a context, and brings it back.
  await ctx.addInitScript(() => { window.__lose = (forMs) => {
    const ext = window.__room.renderer.getContext().getExtension("WEBGL_lose_context");
    ext.loseContext(); if (forMs) setTimeout(() => ext.restoreContext(), forMs);
  }; });
  // What BitBrowser adds: it takes one call at a time, and says its switch for overlapped frames once its readings end.
  await ctx.addInitScript(() => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), told = (window.__told = { calls: [], wrong: [] });
    let on = false, busy = 0;
    window.nswp = {
      can: (what) => what === "load" || what === "gpuTime",
      async load(what) {
        told.calls.push(what); if (busy++) told.wrong.push("two at once"); if ((what === "start") === on) told.wrong.push(what + " out of turn");
        on = what === "start"; await wait(400); busy--;
        return on ? true : { load: {}, vr: { overlapFrames: window.__overlap } };
      },
      async gpuTime(seconds) { await wait(seconds * 1000); return { gpuMs: 140, gpuMHz: 599, seconds }; },
    };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => { refused.add(ws.url()); ws.close(); });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); return route.abort(); }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  let meant = false;
  const heard = (what) => { const again = errors.at(-1) === what.slice(0, 200); errors.push(what.slice(0, 200)); if (!again) console.log(meant ? "       (meant) " : "ERR ", what.slice(0, 600)); };
  page.on("pageerror", (e) => heard(String(e.stack ?? e)));
  page.on("console", (m) => { if (m.type() === "error") heard(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(200)) {
    if (errors.length && !meant) throw new Error("the page had an error: " + errors[0]);
    const g = await f().catch(() => null); if (g || Date.now() > end) return g;
  } };
  const now = () => ev(() => window.__room?.now);
  /** Where it stands, for whoever reads a failed run. */
  state = () => ev(() => {
    const r = window.__room, gl = r?.renderer.getContext(), about = gl?.getExtension("WEBGL_debug_renderer_info");
    return { ...r?.now, done: r?.now.done.length, seen: window.__session?.visibilityState, frame: r?.renderer.info.render.frame, lost: gl?.isContextLost(), error: gl?.getError(),
      card: about && gl.getParameter(about.UNMASKED_RENDERER_WEBGL), status: document.querySelector("#status")?.textContent };
  });
  const words = () => ev(() => [...document.querySelectorAll("#result h2, #result p")].map((e) => e.textContent));
  const pic = (n) => page.screenshot({ path: join(SHOTS, "empty-room-" + n + ".png") });
  const rules = siteRules(DIST)("/empty-room/"), csp = Object.entries(rules).find(([k]) => k.toLowerCase() === "content-security-policy")?.[1] ?? "";
  check("its rules let it ask no address for anything", /connect-src 'none'/.test(csp) && /frame-src 'none'/.test(csp) && !/wss:/.test(csp));

  // The panel, pressed with a hand's ray. "Again" is its left button.
  const press = async (x, y) => {
    await page.waitForTimeout(600);
    await ev(([x, y]) => {
      const { scene, renderer } = window.__room; let sign = null;
      scene.traverse((o) => { if (!sign && o.visible && o.isMesh && o.geometry.type === "PlaneGeometry") sign = o; });
      const { width: w, height: h } = sign.geometry.parameters, at = sign.localToWorld(sign.position.clone().set((x - .5) * w, (.5 - y) * h, 0)), r = window.__xr.controllers.right, from = [.2, 1.3, -.2];
      const d = [at.x - from[0], at.y - from[1], at.z - from[2]], n = Math.hypot(...d), [dx, dy, dz] = d.map((v) => v / n), pitch = Math.asin(dy), turn = Math.atan2(-dx, -dz);
      const cy = Math.cos(turn / 2), sy = Math.sin(turn / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
      r.position.set(...from); r.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp); void renderer;
    }, [x, y]);
    await page.waitForTimeout(400);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(150);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(300);
  };

  /** In the picture the headset shows: with nothing taken off, eight layers are noise all over, a far larger picture. */
  const layersShow = async () => {
    const look = async (over) => {
      await ev((v) => { const r = window.__room; r.layersOn(8); r.over.value = v; }, over); await page.waitForTimeout(400);
      return (await page.screenshot()).length;
    };
    const as = await look(2), bare = await look(0); await look(2);
    return { ok: bare > 5 * as, as, bare };
  };
  const guards = async () => {
    meant = true;
    const enter = async (first) => {
      await page.goto(WORLD + "/empty-room/"); await page.evaluate(first ?? (() => {}));
      await page.locator("#enter").click(); must("in VR", await until(() => now().then((r) => r?.phase === "ready"), 10000));
      errors.length = 0; await page.waitForTimeout(1500);
    };
    const says = async (what, why) => {
      const got = await until(async () => { const w = await words(); return /no result/.test(w[0]) && w; }, 9000);
      check(what + ": it says so", got?.[1] === why, got ?? await state());
    };
    const outOfVR = (what) => until(() => now().then((r) => r?.phase === "flat"), 9000).then(async (out) => check(what + ": nothing can be drawn, so VR ends and the page says it", out && await page.locator("#enter").isVisible(), await words()));
    const why = "This browser stopped drawing. Leave VR and try again.";

    // Lost and back after a second, as an RTX 5070 Ti did it: in the empty room, and just as VR begins.
    const back = async (what) => {
      const moment = "This browser stopped drawing for a moment.";
      check(what + ": it says so", await until(async () => (await words())[1] === moment, 5000), await words());
      await page.waitForTimeout(6500);
      const at = await state();
      check(what + ": still in VR, and drawing", at.phase === "over" && !at.lost && !at.error, at);
      check(what + ": the headset's picture is made anew", await ev(() => { const l = window.__room.renderer.xr.getBaseLayer(), was = window.__layer; return !!l && l !== was; }));
      await pic("8-back-" + what.replace(/\W+/g, "-"));
      const was = (await now()).run;
      await press(.25, .9);
      must(what + ": Again starts a new run, and its steps begin", await until(() => now().then((r) => r?.phase === "steps" && r.run > was), 20000), await state());
      const seen = await layersShow(); check(what + ": and its layers are drawn where the headset shows them", seen.ok, seen);
      await ev(() => window.__session.end()); await page.waitForTimeout(500);
      await page.locator("#enter").click();
      must(what + ": and so does a new visit", await until(() => now().then((r) => r?.phase === "steps"), 20000), await state());
      const after = await layersShow(); check(what + ": with its layers drawn", after.ok, after);
      await ev(() => window.__session.end()); await page.waitForTimeout(500);
    };
    await enter();
    must("it comes as far as the empty room", await until(() => now().then((r) => r?.phase === "warm"), 15000));
    await ev(() => { window.__layer = window.__room.renderer.xr.getBaseLayer(); window.__lose(1000); });
    await until(() => ev(() => window.__room.renderer.getContext().isContextLost()), 2000);
    await says("lost for a second", why);
    await back("lost for a second");

    await page.goto(WORLD + "/empty-room/"); await ev(() => { window.__loseAtOnce = true; });
    await page.locator("#enter").click(); await until(() => now().then((r) => r?.phase === "over"), 10000); await ev(() => { window.__loseAtOnce = false; });
    await back("lost as VR begins");

    await enter();
    await ev(() => window.__lose());
    await says("graphics lost", why); await outOfVR("graphics lost"); await pic("5-stopped");

    await enter();
    await ev(() => { window.__room.scene.onBeforeRender = () => { throw new Error("meant by the trial"); }; });
    await says("a frame that throws", why); await outOfVR("a frame that throws");
    check("a frame that throws: said once, not at every picture", errors.length === 1, errors.length);

    await enter();
    await ev(() => { window.requestAnimationFrame = () => 0; });
    await says("no pictures come", why); await outOfVR("no pictures come");

    // The layers' own shader is spoiled before it is made.
    await page.addInitScript(() => {
      if (!sessionStorage.spoil) return;
      const p = WebGL2RenderingContext.prototype, give = p.shaderSource;
      p.shaderSource = function (s, text) { return give.call(this, s, text.includes("uniform int loops") ? text.replace("fract(", "nothing(") : text); };
    });
    const none = "This browser couldn't draw what the test needs. Leave VR and open this page again.";
    await ev(() => { sessionStorage.spoil = "1"; });
    await enter();
    await says("layers that can't be drawn", none);
    const was = (await now()).run;
    await press(.25, .9);
    const next = await now();
    check("layers that can't be drawn: Again gives no result either", next.run > was && next.phase === "over" && (await words())[1] === none, [was, next.run, next.phase]);
    await pic("6-no-layers");
    await ev(() => { delete sessionStorage.spoil; });

    await enter(() => { window.__stuck = true; });
    check("it can't begin: it says so, VR ends", await until(() => now().then((r) => r?.phase === "flat"), 20000) && (await words())[1] === "It couldn't begin. Leave VR and try again.", await words());

    await enter(() => { window.__front = true; });
    check("something in front: it waits, and says for what", await until(() => ev(() => /in front of the room/.test(document.querySelector("#status").textContent)), 17000), await state());
    check("something in front: it is still ready, not stopped", (await now()).phase === "ready");
    await pic("7-waiting");
    await ev(() => { window.__front = false; });
    check("something in front: once that is gone it starts by itself", await until(() => now().then((r) => r?.phase === "steps"), 20000), await state());
    check("no address but Forge's was asked for", !refused.size, [...refused].join(" "));
  };
  const whole = async () => {
  // As Quest tests opens it from VR: the arrival says so, and it asks by itself.
  const came = Buffer.from(JSON.stringify({ v: "nswp/arrival/0.2", immersive: true })).toString("base64url");
  await page.goto(WORLD + "/empty-room/#nswp=" + came);
  must("reached from VR, it is in VR with no press", await until(() => now().then((r) => r?.phase === "ready"), 20000));
  check("it asks for what Forge asks for", (await ev(() => JSON.stringify(window.__asked))) === '["immersive-vr",{"optionalFeatures":["local-floor","hand-tracking"]}]', await ev(() => JSON.stringify(window.__asked)));
  await page.waitForTimeout(1500); await pic("1-ready");

  // What the layers draw: something, and nothing that shows.
  must("it comes as far as the empty room", await until(() => now().then((r) => r?.phase === "warm"), 15000), await state());
  const drawn = await ev(() => {
    const { renderer: r, scene, camera, layersOn, over } = window.__room, gl = r.getContext(), on = r.xr.enabled, target = r.getRenderTarget(), look = (n) => {
      layersOn(n); r.xr.enabled = false; r.setRenderTarget(null); r.render(scene, camera);
      const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return { px, triangles: r.info.render.triangles };
    };
    const none = look(0), eight = look(8), was = over.value;
    // The same layers with nothing taken off: these have to show, or a shader that never drew would pass.
    over.value = 0; const bare = look(8); over.value = was; layersOn(0); r.xr.enabled = on; r.setRenderTarget(target);
    return { differ: none.px.reduce((n, v, i) => n + (v !== eight.px[i]), 0), shows: none.px.reduce((n, v, i) => n + (v !== bare.px[i]), 0), more: eight.triangles - none.triangles, seen: new Set(none.px).size };
  });
  check("eight layers are eight more triangles and change no pixel", drawn.differ === 0 && drawn.more === 8, drawn);
  must("and they are really drawn: with nothing taken off they show", drawn.shows > 1000, drawn.shows);

  // Stopped by something in front.
  must("the steps begin", await until(() => now().then((r) => r?.phase === "steps"), 15000), await state());
  await page.waitForTimeout(4000); await pic("2-steps");
  await ev(() => { Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" }); window.__session.dispatchEvent(new Event("visibilitychange")); });
  check("a menu in front stops it, with no result", (await now()).phase === "over" && /no result/.test((await words())[0]), await words());
  await ev(() => { delete window.__session.visibilityState; });

  const runs = [];
  const go = async (name, pace) => {
    await ev((p) => { Object.assign(window.__pace, p); window.__overlap = p.turns ? false : p.said; }, pace);
    const was = (await now()).run;
    await press(.25, .9);
    const begun = await now();
    must(name + ": one press starts a new run", begun.phase === "ready" && begun.run > was && !begun.done.length, [was, begun.run, begun.phase]);
    must(name + ": its steps begin", await until(() => now().then((r) => r?.phase === "steps"), 20000), await state());
    const from = Date.now(), over = await until(() => now().then((r) => r?.phase === "over"), 170000);
    await page.waitForTimeout(1200);
    const got = { seconds: Math.round((Date.now() - from) / 1000), words: await words(), done: (await now()).done };
    must(name + ": it comes to an end, with a result", over && got.done.length > 8 && !/no result/.test(got.words[0]), got.seconds + " s, " + got.done.length + " steps");
    for (const line of got.words) console.log("      ", line);
    console.log("       missed or close:", got.done.filter((d) => d.fps > 60 && d.fps < 71.5).map((d) => d.part + " " + d.way + " " + d.work + " ms " + d.layers + " layers " + d.fps.toFixed(1)).join(" · ") || "none");
    runs.push(got); await page.waitForTimeout(300); await pic("3-" + name.replace(/ /g, "-"));
    return got;
  };
  const one = await go("overlapping", { own: 3, layer: 1.5, turns: false, said: true });
  const two = await go("overlapping again", { own: 3, layer: 1.5, turns: false, said: null });
  const apart = one.done.map((d, i) => Math.abs(d.fps - (two.done[i]?.fps ?? 0))).sort((x, y) => x - y);
  const pair = (line) => /: ([\d.]+) ms, with layers ([\d.]+)/.exec(line)?.slice(1).map(Number) ?? [NaN, NaN], own = (r) => pair(r.words[0]), held = (r) => pair(r.words[1]);
  check("two runs hold the same page work, or one step apart", held(one).every((ms, i) => Math.abs(ms - held(two)[i]) <= 3), [held(one), held(two)]);
  check("and find the browser's own part within 1.5 ms", own(one).every((ms, i) => Math.abs(ms - own(two)[i]) <= 1.5), [own(one), own(two)]);
  console.log("       pictures a second, step by step, two runs apart: middle", apart[apart.length >> 1]?.toFixed(2), "most", apart.at(-1)?.toFixed(2));
  const turns = await go("taking turns", { own: 3, layer: 1.5, turns: true });
  check("page work alone is the same in both kinds, or one step apart", Math.abs(held(two)[0] - held(turns)[0]) <= 3, [held(two), held(turns)]);
  check("the words are right for each kind", [one, two].every((r) => /^Page work and graphics overlap /.test(r.words[2])) && /take turns/.test(turns.words[2]), [one, two, turns].map((r) => r.words[2]));
  check("the browser's switch is named, and not guessed", [one, two, turns].map((r) => r.words.find((w) => /^Overlap frames/.test(w))).join() === "Overlap frames: on,Overlap frames: not known,Overlap frames: off");
  check("its graphics time is in milliseconds", turns.words.includes("Graphics chip: 1.4 ms at 599 MHz, with layers 1.4 ms at 599 MHz"), turns.words.find((w) => /^Graphics chip/.test(w)));

  await ev(() => window.__session.end()); await page.waitForTimeout(600);
  check("after VR the result stands on the page, with every step", (await words())[0] === turns.words[0] && (await ev(() => document.querySelectorAll("#steps li").length)) === turns.done.length && await page.locator("#enter").isVisible());
  await pic("4-flat");
  await page.reload(); await page.waitForTimeout(1500);
  check("and is there when the page is opened again", (await words())[0] === turns.words[0] && (await words())[2] === "The last run in this browser.");
  check("without having come from VR it waits for a press", (await now()).phase === "flat" && await page.locator("#enter").isVisible());
  await page.locator("#enter").click();
  must("one press on Enter VR starts it", await until(() => now().then((r) => r?.phase === "ready"), 10000));
  must("and its steps begin", await until(() => now().then((r) => r?.phase === "steps"), 20000), await state());
  await ev(() => window.__session.end()); await page.waitForTimeout(600);
  check("leaving VR stops it, with no result", /no result/.test((await words())[0]), await words());
  await page.locator("#enter").click();
  must("and once more", await until(() => now().then((r) => r?.phase === "warm"), 20000), await state());
  await ev(() => { Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "hidden" }); window.__session.dispatchEvent(new Event("visibilitychange")); delete window.__session.visibilityState; });
  check("no address but Forge's was asked for", !refused.size, [...refused].join(" "));
  await page.waitForTimeout(1200);
  const told = await ev(() => window.__told);
  check("the browser's readings are begun and ended in turn, also by a stopped run", !told.wrong.length && told.calls.length >= 4 && told.calls.at(-1) === "end", told);
  check("no errors", !errors.length, errors.join(" ; "));
  await press(.75, .9);
  check("Back to Forge goes back", await until(async () => new URL(page.url()).pathname === "/", 10000), new URL(page.url()).pathname);
  };
  await (GUARDS ? guards() : whole());
} catch (e) {
  if (!bad) bad++;
  console.log("FAIL", String(e.message ?? e).slice(0, 700));
  if (state) console.log("     it stood at", JSON.stringify(await Promise.race([state().catch(() => null), new Promise((r) => setTimeout(r, 3000, "no answer"))])));
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
