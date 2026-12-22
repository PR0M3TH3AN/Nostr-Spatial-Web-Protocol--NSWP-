// "Empty room" (sites/forge/src/empty-room.ts) in a made-up headset, with pictures paced by a pretend browser whose own
// costs are known: does the test find them, twice alike, and does it tell taking turns from overlapping? Sealed: every
// host but Forge is refused. No real browser's speed is judged here.
// node --import tsx trials/forge-empty-room.mjs      (after building Forge; DIST=<folder> for another build)
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };
setTimeout(() => { console.error("forge-empty-room: over 9 minutes"); process.exit(2); }, 540000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
let bad = 0;
const refused = new Set();
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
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
    for (const [, f] of now) f(began);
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
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => { window.__asked = a; return (window.__session = await ask(...a)); }; }`);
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
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(200)) { const g = await f().catch(() => null); if (g || Date.now() > end) return g; } };
  const now = () => ev(() => window.__room?.now);
  const words = () => ev(() => [...document.querySelectorAll("#result h2, #result p")].map((e) => e.textContent));
  const pic = (n) => page.screenshot({ path: join(SHOTS, "empty-room-" + n + ".png") });
  const rules = siteRules(DIST)("/empty-room/"), csp = Object.entries(rules).find(([k]) => k.toLowerCase() === "content-security-policy")?.[1] ?? "";
  check("its rules let it ask no address for anything", /connect-src 'none'/.test(csp) && /frame-src 'none'/.test(csp) && !/wss:/.test(csp));

  // As Quest tests opens it from VR: the arrival says so, and it asks by itself.
  const came = Buffer.from(JSON.stringify({ v: "nswp/arrival/0.2", immersive: true })).toString("base64url");
  await page.goto(WORLD + "/empty-room/#nswp=" + came);
  check("reached from VR, it is in VR with no press", await until(() => now().then((r) => r?.phase === "ready"), 20000));
  check("it asks for what Forge asks for", (await ev(() => JSON.stringify(window.__asked))) === '["immersive-vr",{"optionalFeatures":["local-floor","hand-tracking"]}]', await ev(() => JSON.stringify(window.__asked)));
  await page.waitForTimeout(1500); await pic("1-ready");

  // What the layers draw: something, and nothing that shows.
  await until(() => now().then((r) => r?.phase === "warm"), 10000);
  const drawn = await ev(() => {
    const { renderer: r, scene, camera, layersOn } = window.__room, gl = r.getContext(), on = r.xr.enabled, target = r.getRenderTarget(), look = (n) => {
      layersOn(n); r.xr.enabled = false; r.setRenderTarget(null); r.render(scene, camera);
      const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return { px, triangles: r.info.render.triangles };
    };
    const none = look(0), eight = look(8); layersOn(0); r.xr.enabled = on; r.setRenderTarget(target);
    return { differ: none.px.reduce((n, v, i) => n + (v !== eight.px[i]), 0), more: eight.triangles - none.triangles, seen: new Set(none.px).size };
  });
  check("eight layers are eight more triangles and change no pixel", drawn.differ === 0 && drawn.more === 8, drawn);

  // Stopped by something in front.
  check("the steps begin", await until(() => now().then((r) => r?.phase === "steps"), 15000));
  await page.waitForTimeout(4000); await pic("2-steps");
  await ev(() => { Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" }); window.__session.dispatchEvent(new Event("visibilitychange")); });
  check("a menu in front stops it, with no result", (await now()).phase === "over" && /no result/.test((await words())[0]), await words());
  await ev(() => { delete window.__session.visibilityState; });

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
  const runs = [];
  const go = async (name, pace) => {
    await ev((p) => { Object.assign(window.__pace, p); window.__overlap = p.turns ? false : p.said; }, pace);
    await press(.25, .9);
    check(name + ": one press starts it", (await now()).phase === "ready");
    const from = Date.now(), over = await until(() => now().then((r) => r?.phase === "over"), 170000);
    await page.waitForTimeout(1200);
    const got = { seconds: Math.round((Date.now() - from) / 1000), words: await words(), done: (await now()).done };
    check(name + ": it comes to an end", over, got.seconds + " s, " + got.done.length + " steps");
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
  check("one press on Enter VR starts it", await until(() => now().then((r) => r?.phase === "ready"), 10000));
  await until(() => now().then((r) => r?.phase === "steps"), 20000);
  await ev(() => window.__session.end()); await page.waitForTimeout(600);
  check("leaving VR stops it, with no result", /no result/.test((await words())[0]), await words());
  await page.locator("#enter").click();
  await until(() => now().then((r) => r?.phase === "warm"), 20000);
  await ev(() => { Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "hidden" }); window.__session.dispatchEvent(new Event("visibilitychange")); delete window.__session.visibilityState; });
  check("no address but Forge's was asked for", !refused.size, [...refused].join(" "));
  await page.waitForTimeout(1200);
  const told = await ev(() => window.__told);
  check("the browser's readings are begun and ended in turn, also by a stopped run", !told.wrong.length && told.calls.length >= 4 && told.calls.at(-1) === "end", told);
  check("no errors", !errors.length, errors.join(" ; "));
  await press(.75, .9);
  check("Back to Forge goes back", await until(async () => new URL(page.url()).pathname === "/", 10000), new URL(page.url()).pathname);
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
