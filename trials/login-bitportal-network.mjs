// BitLogin at login.bitportal.network for pages under bitportal.network (BitLogin's docs/one-site-login.md;
// docs/backlog/guest-accounts.md): the same build of the Grove, served once as grove.bitportal.network and once as
// grove.bitblocks.network, signed out, at a desk. For each:
//   - the hidden signer frame is BitLogin's at the page's own address: login.bitportal.network under bitportal.network,
//     bitlogin.network elsewhere; the stand-in there is asked how it stands, and the world reads "signed out" from it;
//   - You's Sign in row says that address before anything is pressed;
//   - pressed by a real mouse, the sign-in window opens at that address's /connect/;
//   - the other BitLogin address is never asked for anything.
//
// What is real: this checkout's build of the Grove, its kit, its content rules, a real Chrome and a real mouse press.
// Made up: BitLogin at both addresses (a stand-in signer that says nobody is signed in, and a stand-in window).
// Sealed: Chrome's own resolver finds no host, and every request is answered here or refused.
//
//   npm run build && npm run trial -- trials/login-bitportal-network.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("login-bitportal-network: gave up after 4 minutes");
  process.exit(2);
}, 4 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const MAIN = "https://bitlogin.network";
const SECOND = "https://login.bitportal.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in at either address: nobody is signed in, and every question it is asked is noted. */
const signerPage = (world) => `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(world)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__asked?.(location.origin, d.t);
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false });
});
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const run = async (WORLD, WANT, OTHER, LABEL) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const asked = [];
  await ctx.exposeFunction("__asked", (origin, t) => void asked.push(`${origin} ${t}`));
  // No relay is answered: a room is not this trial's.
  await ctx.routeWebSocket(/^wss?:\/\//, () => {});
  const reached = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === MAIN || url.origin === SECOND) {
      reached.add(`${url.origin}${url.pathname}`);
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(WORLD) });
      if (url.pathname.startsWith("/connect/")) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title>" });
      return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const popups = [];
  page.on("popup", (p) => popups.push(p));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);

  const frameAt = await until(() => page.evaluate(() => document.querySelector('iframe[title="Signer"]')?.src || null), 20000);
  check(`${LABEL}: the hidden signer frame is BitLogin's at ${WANT}`, typeof frameAt === "string" && frameAt.startsWith(`${WANT}/signer/`), frameAt);
  // The stand-in's note of what it was asked comes back to this script a moment after the world has its answer.
  const locked = await until(async () => asked.includes(`${WANT} state`) && (await page.evaluate(() => window.__nswpTest.signer?.()?.state === "locked")), 20000);
  check(`${LABEL}: the stand-in there is asked how it stands, and the world reads "signed out"`, !!locked, { state: await page.evaluate(() => window.__nswpTest.signer?.()?.state), asked });

  // What the world says, for a press that opens nothing.
  const said = [];
  await page.exposeFunction("__said", (t) => void said.push(t));
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "you"));
  const host = new URL(WANT).host;
  const row = page.locator("nswp-hud").getByRole("button", { name: new RegExp(host.replace(/\./g, "\\.")) }).first();
  const seen = await until(() => row.isVisible(), 10000);
  check(`${LABEL}: You's Sign in row says ${host} before anything is pressed`, !!seen, await page.locator("nswp-hud").getByRole("button").allInnerTexts().catch(() => null));
  // Pressed where the row has come to rest: measured while the menu still opens, a press lands beside it.
  const still = async () => {
    const a = await row.boundingBox();
    await page.waitForTimeout(200);
    const b = await row.boundingBox();
    return a && b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 ? b : null;
  };
  const box = seen ? await until(still, 10000) : null;
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const win = await until(() => popups[0] ?? null, 8000);
  const winAt = win ? win.url() : null;
  check(`${LABEL}: pressed, the sign-in window opens at ${WANT}/connect/`, typeof winAt === "string" && winAt.startsWith(`${WANT}/connect/`), { winAt, pressed: seen ? await row.innerText().catch(() => null) : null, rows: await page.locator("nswp-hud").getByRole("button", { name: new RegExp(host.replace(/\./g, "\\.")) }).allInnerTexts().catch(() => null), said });
  const other = [...reached].filter((r) => r.startsWith(OTHER));
  check(`${LABEL}: nothing is asked of ${OTHER}`, other.length === 0 && !asked.some((a) => a.startsWith(OTHER)), { other, asked });
  check(`${LABEL}: no page errors`, errors.length === 0, errors);
  await ctx.close();
};
try {
  await run("https://grove.bitportal.network", SECOND, MAIN, "under bitportal.network");
  await run("https://grove.bitblocks.network", MAIN, SECOND, "under bitblocks.network");
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`login-bitportal-network: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`login-bitportal-network: ${Object.keys(results).length} checks, all as expected`);
