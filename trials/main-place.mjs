// The client's main place, the first row of every Travel tab (protocol/03-arrival.md, `main`). The owner, 2026-12-03:
// "lets make the cyberspace the main world. And all travel tab UIs need to have it as the top link."
//
// In this checkout's Gallery under its built rules, arrived at through a client's Airlock whose arrival names its main
// place, at a desk and on an upright phone:
//   - Travel's first row is "Go to Cyberspace", and the bar leads with it, then Home;
//   - a press on it goes to Cyberspace's address (the navigation is refused and counted);
//   - an arrival whose main place is on another site than its Airlock has no such row;
//   - what the phone's bar leaves off for it, and a picture of each;
//   - standing there, framed as BitPortal's shell frames its walk page: a world whose own address (the frame's, not
//     the top page's) is the main place shows the same first row as a plain line, "You are in Cyberspace";
//   - under a client that has the menu (the stand-in client, trials/stand-in-client, with a main place of its own), the
//     world leaves out its own main place as it does its Home: Travel reads the client's main place, the client's Home,
//     then the world's rows, and "Go to Cyberspace" isn't there at all.
// What is real: the Gallery as built, the kit in it, the arrival read as any is. Stand-ins: the client (its Airlock and
// its main place, on portal.example), and every relay (closed).
//
//   npm run build && npm run trial -- trials/main-place.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4398`;
const CLIENT = "https://portal.example";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const MAIN = { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` };

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`main-place: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
mkdirSync(SHOTS, { recursive: true });
const open = async (device, main) => {
  const phone = device === "phone";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  // The stand-in client is named by the page (its trial word, on this machine only): a page believes an arrival's
  // main place only from a client it names.
  await ctx.addInitScript((client) => {
    window.__nswpTrial = { gate: true, trustedClients: [client] };
  }, CLIENT);
  if (!phone) await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
  });
  const went = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) {
      // The top page's own navigations only: the client's signer frame loads here too, as a frame's navigation.
      if (route.request().isNavigationRequest() && !route.request().frame().parentFrame()) went.push(url.origin + url.pathname);
      return route.abort();
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const fragment = core.encodeArrival({ airlock: `${CLIENT}/go/`, main });
  await page.goto(`${WORLD}/#nswp=${fragment}`, { timeout: 120000 });
  for (let i = 0; i < 400; i++) {
    if (await ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  return { ctx, page, ev, went, errors };
};
try {
  for (const device of ["desk", "phone"]) {
    const n = (s) => `${device}: ${s}`;
    const { ctx, page, ev, went, errors } = await open(device, MAIN);
    try {
      const view = await ev(() => { const v = window.__nswpTest.controls.view(); return { travel: v.sections.find((s) => s.id === "travel")?.items.map((i) => [i.id, i.label]) ?? [], bar: v.hotbar.map((i) => [i.id, i.key]) }; });
      check(n("Travel's first row is \"Go to Cyberspace\""), view.travel[0]?.[0] === "main" && view.travel[0]?.[1] === "Go to Cyberspace", view.travel.slice(0, 3));
      check(n("the bar leads with it, then Home"), view.bar[0]?.[0] === "main" && view.bar[1]?.[0] === "home", view.bar);
      results[n("the bar")] = view.bar;
      await ev(() => window.__nswpTest.hud.setOpen(true, "travel"));
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(SHOTS, `main-place-${device}-travel.png`) });
      await ev(() => window.__nswpTest.hud.setOpen(false));
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(SHOTS, `main-place-${device}-bar.png`) });
      await ev(() => window.__nswpTest.controls.run("main"));
      for (let i = 0; i < 60 && !went.length; i++) await page.waitForTimeout(250);
      check(n("a press on it goes to Cyberspace's address"), went[0] === MAIN.url, went);
      check(n("no page errors"), errors.length === 0, errors);
    } finally {
      await ctx.close();
    }
    // The same, with a main place on another site than its Airlock: dropped whole, no row.
    const other = await open(device, { title: "Cyberspace", url: "https://elsewhere.example/walk/" });
    try {
      const ids = await other.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.map((i) => i.id) ?? []);
      check(n("a main place on another site than its Airlock has no row"), !ids.includes("main"), ids);
      results[n("the bar without a main place")] = await other.ev(() => window.__nswpTest.controls.view().hotbar.map((i) => [i.id, i.key]));
    } finally {
      await other.ctx.close();
    }
  }
  // Standing there, framed: the client's shell at the top, the world in a frame at the main place's own address.
  {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    try {
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      // Here the world's own site stands in for its client: named by the page, as above.
      await ctx.addInitScript((client) => {
        window.__nswpTrial = { trustedClients: [client] };
      }, WORLD);
      const here = { title: "Cyberspace", url: `${WORLD}/` };
      const inner = `${WORLD}/#nswp=${core.encodeArrival({ airlock: `${WORLD}/go/`, main: here })}`;
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin === CLIENT && url.pathname === "/shell/") return fulfill(route, { status: 200, contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><iframe src="${inner}" style="width:1000px;height:640px;border:0" allow="xr-spatial-tracking; fullscreen"></iframe>` });
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        const headers = { ...siteRules(DIST)(url.pathname) };
        // Framed by the stand-in shell, as BitPortal's shell frames its walk page.
        delete headers["X-Frame-Options"];
        delete headers["x-frame-options"];
        if (headers["Content-Security-Policy"]) headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace(/frame-ancestors [^;]*/, `frame-ancestors ${CLIENT}`);
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers, body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      await page.goto(`${CLIENT}/shell/`, { timeout: 120000 });
      let frame = null;
      for (let i = 0; i < 400 && !frame; i++) {
        frame = page.frames().find((f) => f.url().startsWith(WORLD)) ?? null;
        if (frame && !(await frame.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) frame = null;
        if (!frame) await page.waitForTimeout(300);
      }
      const row = frame ? await frame.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.find((i) => i.id === "main") ?? null) : null;
      check("framed: standing in the main place, its first row is a plain line", !!row && row.kind === "line" && row.label === "You are in Cyberspace", { row, framed: !!frame });
    } finally {
      await ctx.close();
    }
  }
  // Under a client that has the menu: the world's own main place is left out, and the client's stands first, once.
  {
    const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
    const MENU_CLIENT = "https://client.localhost";
    const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
    const clientJs = bundle.outputFiles[0].text;
    const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="view" src="${WORLD}/"></iframe><script type="module" src="/app.js"></script>`;
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    try {
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin === MENU_CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": MENU_CLIENT })(url.pathname), body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      await page.goto(`${MENU_CLIENT}/?main=${encodeURIComponent("Stand-in square")}`, { timeout: 120000 });
      let travel = null;
      for (let i = 0; i < 400; i++) {
        travel = await page.evaluate(() => window.__client.below.world ? window.__client.below.port.view().sections.find((s) => s.id === "travel")?.items.map((it) => ({ id: it.id, label: typeof it.label === "string" ? it.label : "" })) ?? null : null).catch(() => null);
        if (travel && travel.some((t) => t.id.startsWith("world:"))) break;
        await page.waitForTimeout(300);
      }
      results["under a client with the menu: Travel"] = travel;
      const ids = (travel ?? []).map((t) => t.id);
      check("under a client with the menu: Travel reads the client's main place, its Home, then the world's rows", ids[0] === "main" && ids[1] === "home" && ids.slice(2).every((id) => id.startsWith("world:")) && ids.length > 2, travel);
      check("under a client with the menu: the world's own main place isn't there at all", !(travel ?? []).some((t) => t.id === "world:main" || /Cyberspace/.test(t.label)), travel);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\nmain-place: ${fail.length} failed`);
  process.exit(1);
}
console.log("\nmain-place: all passed");
