// Fire and Reload above a client (asked by BitPortal's trials through the orchestrator, 2026-11-30): over a world,
// the world's own keys for a held thing (`item-use`, `item-second`) were on the world's own bar and on no client's.
// They go up now as the world's `hand`, and lead the client's bar (core `MenuWorld.hand`, ui/port-below.ts). And
// what does a visitor on a phone press to fire and reload?
//
// The stand-in client (trials/stand-in-client) frames this checkout's Grove. The dart blaster, by its own signed
// description (sites/items/dart-blaster.event.json), is taken in hand by the world's test hook (`hold`, twice: the
// second is the yes to its logic), as trials/item-presses.mjs does. Every relay is this script, which answers for
// the blaster; its files are served from the Grove's build at the kit's file host's address, never reached.
//
// - At a desk: the client's merged bar, with the stand-in's one key of its own (Home), then with five more of its
//   own, as a shell with a full bar has; a press on Fire on the client's bar; a click on the view, and R.
// - On a phone (390 by 844, touch): what the world draws under the thumb, whether the client's layer covers it, and
//   a real tap on Fire and on Reload.
//
//   npm run build && npm run trial -- trials/fire-above.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://grove.localhost";
const ITEMS = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const BLASTER = JSON.parse(readFileSync(join(NSWP, "sites", "items", "dart-blaster.event.json"), "utf8"));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webp": "image/webp", ".txt": "text/plain" };
const shots = join(SHOTS, "fire-above");
mkdirSync(shots, { recursive: true });

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const serve = (route, pathname) => {
  const on = normalize(join(DIST, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
};

// The world's frame is kept in its client's process. Playwright's touches are sent to the page's own process, and a
// cross-origin frame in a process of its own heard none of them (2026-11-30: the same tap on Fire fired in the world
// alone and was never heard in the frame). A phone's own touches reach a frame as they reach any page: so the frame
// is kept with its page for this trial, and a tap is a tap.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-site-isolation-trials", "--disable-features=IsolateOrigins,site-per-process,WebRtcHideLocalIpsWithMdns"] });
const visit = async (name, contextOptions, alone = false) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...contextOptions });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
    if (url.origin === WORLD || (url.origin === ITEMS && url.pathname.startsWith("/items/"))) return serve(route, url.pathname);
    return route.abort();
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      const [, sub, ...filters] = msg;
      if (filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
      ws.send(JSON.stringify(["EOSE", sub]));
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const until = async (fn, ms = 60000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(fn).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(250);
    }
  };
  await page.goto(alone ? `${WORLD}/` : `${CLIENT}/`, { timeout: 120000 });
  const world = () => (alone ? page.mainFrame() : page.frames().find((f) => f.url().startsWith(WORLD)));
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 120000);
  if (!alone) await until(() => page.evaluate(() => window.__client.below.world?.sections.length > 0));
  // Taken in hand: the first time it says it runs its maker's code; the second is their yes.
  const first = await world().evaluate((c) => window.__nswpTest.hold(c), COORD);
  const held = first.ok ? first : await world().evaluate((c) => window.__nswpTest.hold(c), COORD);
  check(`${name}: the dart blaster is in hand, its logic running`, held.ok && !!(await until(() => world().evaluate(() => window.__nswpTest.play()?.script === "running"), 20000)), { first, held });
  const sent = () => world().evaluate(() => window.__nswpTest.play()?.sent ?? 0);
  const words = () => world().evaluate(() => window.__nswpTest.play()?.words ?? "");
  return { page, world, until, errors, sent, words, ctx };
};

try {
  // ------------------------------------------------------------------ at a desk
  {
    const v = await visit("desk", { viewport: { width: 1280, height: 800 } });
    const bar = () => v.page.evaluate(() => window.__client.below.port.view().hotbar.map((i) => `${i.id}:${i.label}`));
    // Both, once the blaster's logic has said what each press does (Reload can come a moment after Fire).
    // And in the room, as a visitor is on arriving (its Leave and Mic on the bar).
    const one = await v.until(async () => ((await bar()).some((x) => x.startsWith("world:item-use:")) && (await bar()).some((x) => x.startsWith("world:item-second:")) && (await bar()).some((x) => x.startsWith("world:room-mic:")) ? bar() : null), 20000);
    results["desk: the client's bar, with one key of its own"] = one ?? (await bar());
    // The bar's one order (39aa7a34), the client's own keys first and the world's after them (1196): its Home, then the
    // world's Join and Mic (Leave, and the microphone off, as the visitor arrives in the room), then Fire and Reload.
    const lead = ["home:", "world:room-join:", "world:room-mic:", "world:item-use:Fire", "world:item-second:Reload"];
    check("desk: the client's bar: its Home, then the world's Join and Mic, then Fire and Reload", !!one && lead.every((want, i) => (one[i] ?? "").startsWith(want)), one ?? (await bar()));
    await v.page.screenshot({ path: join(shots, "desk-client-bar.png") });
    // A press on Fire on the client's bar is the world's first press.
    const before = await v.sent();
    // A world's key says whose it is with its words (1196): "Fire, from …".
    const fireKey = v.page.locator("nswp-hud").getByRole("button", { name: /^Fire, from / }).first();
    const pressed = await fireKey.click({ timeout: 5000 }).then(() => true, () => false);
    results["desk: the buttons the client's HUD draws"] = await v.page.locator("nswp-hud").getByRole("button").allInnerTexts().catch(() => null);
    const after = pressed ? await v.until(async () => ((await v.sent()) > before ? v.sent() : null), 8000) : null;
    check("desk: a press on Fire on the client's bar fires in the world", !!after, { before, after: await v.sent() });
    // Without the keys: a click on the view fires where it is clicked, and R reloads, as in the world alone.
    const beforeClick = await v.sent();
    await v.page.mouse.click(640, 380);
    const afterClick = await v.until(async () => ((await v.sent()) > beforeClick ? v.sent() : null), 8000);
    check("desk: a click on the view fires, above a client", !!afterClick, { before: beforeClick, after: await v.sent(), words: await v.words() });
    const wordsBefore = await v.words();
    await v.page.keyboard.press("r");
    await v.page.waitForTimeout(2500);
    results["desk: what the blaster says before and after R, the view clicked last"] = [wordsBefore, await v.words()];
    check("desk: R reloads, the view clicked last", (await v.words()) !== wordsBefore, [wordsBefore, await v.words()]);
    // A shell with a fuller bar: five more keys of its own.
    await v.page.evaluate(() => {
      for (let i = 0; i < 5; i++) window.__client.controls.add({ id: `own-${i}`, section: "travel", label: `Own ${i}`, hotbar: true, act: () => {} });
    });
    await v.page.waitForTimeout(800);
    const full = await bar();
    results["desk: the client's bar, with six keys of its own"] = full;
    // All six of the client's own first, then the world's Join and Mic, Fire and Reload; the world's other keys are what
    // is left off.
    const own = ["home:", "own-0:", "own-1:", "own-2:", "own-3:", "own-4:"];
    check("desk: with six keys of the client's own, they lead it, then the world's Join and Mic, Fire and Reload, and nothing else of the world's", own.every((want, i) => (full[i] ?? "").startsWith(want)) && (full[6] ?? "").startsWith("world:room-join:") && (full[7] ?? "").startsWith("world:room-mic:") && full[8] === "world:item-use:Fire" && full[9] === "world:item-second:Reload" && full.length === 10, full);
    await v.page.screenshot({ path: join(shots, "desk-client-bar-full.png") });
    check("desk: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // ------------------------------------------------------------------ on a phone, the world alone: how a tap on Fire is had at all
  {
    const v = await visit("phone, the world alone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, true);
    await v.page.touchscreen.tap(195, 300);
    const thumbs = await v.until(async () => {
      const t = await v.world().evaluate(() => window.__nswpTest.thumbs?.());
      return t?.buttons?.length ? t : null;
    }, 10000);
    const fire = thumbs?.buttons.find((x) => x.label === "Fire");
    const before = await v.sent();
    if (fire) await v.page.touchscreen.tap(fire.x + fire.w / 2, fire.y + fire.h / 2);
    const after = fire ? await v.until(async () => ((await v.sent()) > before ? v.sent() : null), 8000) : null;
    check("phone, the world alone: a real tap on Fire fires", !!after, { thumbs, before, after: await v.sent(), words: await v.words() });
    await v.ctx.close();
  }
  // ------------------------------------------------------------------ on a phone
  {
    const v = await visit("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    // A touch first, so the world knows it is pressed with a finger: on the view, in the middle, which is a walk.
    await v.page.touchscreen.tap(195, 300);
    const thumbs = await v.until(async () => {
      const t = await v.world().evaluate(() => window.__nswpTest.thumbs?.());
      return t?.buttons?.length ? t : null;
    }, 10000);
    results["phone: what the world draws under the thumb"] = thumbs ?? (await v.world().evaluate(() => window.__nswpTest.thumbs?.()));
    check("phone: Fire and Reload are drawn under the thumb, in the world's frame", !!thumbs && thumbs.buttons.some((b) => b.label === "Fire") && thumbs.buttons.some((b) => b.label === "Reload"), thumbs);
    const bar = await v.page.evaluate(() => window.__client.below.port.view().hotbar.map((i) => `${i.id}:${i.label}`));
    results["phone: the client's bar"] = bar;
    await v.page.screenshot({ path: join(shots, "phone-thumbs-above-a-client.png") });
    if (thumbs) {
      // The frame fills the client's page, so a point in it is the same point in the page. What is on top there:
      // the frame (and so the world's button), or something of the client's.
      for (const label of ["Fire", "Reload"]) {
        const b = thumbs.buttons.find((x) => x.label === label);
        const at = [b.x + b.w / 2, b.y + b.h / 2];
        const top = await v.page.evaluate(([x, y]) => {
          const el = document.elementFromPoint(x, y);
          return el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}` : null;
        }, at);
        check(`phone: nothing of the client's covers ${label}`, top === "iframe#view", { at, top });
      }
      const fire = thumbs.buttons.find((x) => x.label === "Fire");
      // What reaches the world's page of the tap: each pointer and touch event, where it landed.
      await v.world().evaluate(() => {
        window.__heard = [];
        for (const type of ["pointerdown", "pointerup", "touchstart", "touchend", "click"]) addEventListener(type, (e) => window.__heard.push(`${type}:${e.composedPath()[0]?.className || e.composedPath()[0]?.tagName || "?"}`), { capture: true });
      });
      const before = await v.sent();
      await v.page.touchscreen.tap(fire.x + fire.w / 2, fire.y + fire.h / 2);
      const after = await v.until(async () => ((await v.sent()) > before ? v.sent() : null), 8000);
      results["phone: what the world's page heard of the tap on Fire"] = await v.world().evaluate(() => window.__heard);
      check("phone: a real tap on Fire fires", !!after, { before, after: await v.sent(), words: await v.words() });
      // The world's own first press, called straight: does the framed world fire at all?
      const before2 = await v.sent();
      await v.world().evaluate(() => window.__nswpTest.itemUse?.());
      const after2 = await v.until(async () => ((await v.sent()) > before2 ? v.sent() : null), 8000);
      results["phone: the world's first press called straight, sent before and after"] = [before2, await v.sent(), await v.words()];
      void after2;
      const reload = thumbs.buttons.find((x) => x.label === "Reload");
      const wordsBefore = await v.words();
      await v.page.touchscreen.tap(reload.x + reload.w / 2, reload.y + reload.h / 2);
      await v.page.waitForTimeout(1500);
      results["phone: what the blaster says before and after a tap on Reload"] = [wordsBefore, await v.words()];
    }
    check("phone: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`fire-above: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`fire-above: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
