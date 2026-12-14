// Whether a world may fill the screen is asked only where it may matter, and once (ui/fullscreen.ts, `pageMayFill`;
// BitPortal's finding: WebKit reported 11 "Permission policy 'Fullscreen' check failed" page errors from the Grove's
// frame under its shell, which frames worlds with `fullscreen 'none'`, as the menu's Full screen row asked at every
// drawing). In this checkout's Grove under its built rules, in Chrome, Playwright's Firefox and Playwright's WebKit
// (Safari's engine, not Safari), listening to page errors as well as the console:
//   1. framed with the shell's own `allow`, under a page above that says it holds the screen (as BitPortal's shell
//      does): no page error, and the Full screen row shown (the client fills the screen);
//   2. framed the same way, under a page above that says nothing (not a client): the row hidden, and in WebKit at
//      most one page error (the one read, after the page above has stayed silent a while);
//   3. framed with full screen allowed, under a page above that says nothing: the row shown, once it has stayed silent;
//   4. on its own: the row shown.
//
// What is real: the Grove as built, its rules, the kit, a real frame of another origin with the shell's own `allow`.
// Stand-ins: the page above (served by this script at BitPortal's address, the one the Grove's rules let frame it;
// in case 1 it says only that it holds the screen), and that the page has a mouse (a headless browser reports none).
// Firefox and WebKit are this machine's Playwright builds, run by another copy of Playwright where this checkout's
// names builds that aren't here (PW_OTHER; nothing is downloaded). Every relay is closed.
//
//   npm run build && PW_OTHER=… npm run trial -- trials/fullscreen-in-frame.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED_LAUNCH, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const pwOther = process.env.PW_OTHER ? await import(`${process.env.PW_OTHER}/index.mjs`) : null;

const ABOVE = "https://portal.bitblocks.network";
const WORLD = `https://${HOST}:4394`;
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
/** BitPortal's shell's own frame, word for word (its src/shell/index.html). */
const SHELL_ALLOW = "xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`fullscreen-in-frame: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const ENGINES = [
  { name: "chrome", type: pw.chromium, opts: { channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
  { name: "firefox", type: (pwOther ?? pw).firefox, opts: { headless: true } },
  { name: "webkit", type: (pwOther ?? pw).webkit, opts: { headless: true } },
];
const CASES = [
  { key: "shell", say: "framed with the shell's allow, under a page that holds the screen", allow: SHELL_ALLOW, holds: true, row: true, errorsMost: 0 },
  { key: "silent", say: "framed with the shell's allow, under a page that says nothing", allow: SHELL_ALLOW, holds: false, row: false, errorsMost: 1 },
  { key: "allowed", say: "framed with full screen allowed, under a page that says nothing", allow: "fullscreen; autoplay", holds: false, row: true, errorsMost: 0 },
  { key: "alone", say: "on its own", allow: null, holds: false, row: true, errorsMost: 0 },
];

for (const engine of ENGINES) {
  const browser = await engine.type.launch(SEALED_LAUNCH(engine.type, engine.opts, HOST));
  try {
    for (const c of CASES) {
      const n = (s) => `${engine.name}, ${c.say}: ${s}`;
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
      await ctx.addInitScript(() => {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
      });
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin === ABOVE) {
          // The page above: a frame, and (case 1) the one thing a client says of the screen, in answer to `here`, a second
          // later: BitPortal's errors came as the world added its sections, before its shell had said it holds the screen.
          const answer = c.holds ? `addEventListener("message", (e) => { if (e.data && e.data.nswp === "here") setTimeout(() => e.source.postMessage({ nswp: "screen", holds: true, filled: false }, "*"), 1000); });` : "";
          return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><title>above</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><script>${answer}</script><iframe src="${WORLD}/" allow="${c.allow}"></iframe>` });
        }
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const pageErrors = [];
      const policy = [];
      page.on("pageerror", (e) => (/permission policy/i.test(String(e)) ? policy : pageErrors).push(String(e).slice(0, 160)));
      page.on("console", (m) => m.type() === "error" && /permission policy/i.test(m.text()) && policy.push(m.text().slice(0, 160)));
      const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
      await page.goto(c.allow === null ? `${WORLD}/` : `${ABOVE}/`, { timeout: 120000 });
      const frame = c.allow === null ? page.mainFrame() : await until(() => page.frames().find((f) => f.url().startsWith(WORLD)) ?? null, 30000);
      const ready = frame && (await until(() => frame.evaluate(() => window.__nswpTest?.state?.ready === true), 120000));
      if (!ready) {
        check(n("the Grove came up"), false, { pageErrors });
        await ctx.close();
        continue;
      }
      // Past the wait for a page above to say anything (SCREEN_WAIT_MS, 2 s), and the menu drawn many times over.
      await page.waitForTimeout(3500);
      const button = frame.locator("nswp-hud").getByRole("button", { name: "Full screen" });
      const shown = await button.isVisible().catch(() => false);
      check(n(`the Full screen row ${c.row ? "shown" : "hidden"}`), shown === c.row, { shown });
      check(n(c.errorsMost ? `at most ${c.errorsMost} permission policy error` : "no permission policy error"), policy.length <= c.errorsMost, { policy: policy.length, first: policy[0] ?? null });
      check(n("no other page error"), pageErrors.length === 0, pageErrors);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`fullscreen-in-frame: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`fullscreen-in-frame: ${Object.keys(results).length} checks, all as expected`);
