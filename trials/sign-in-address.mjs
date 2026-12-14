// Where a page's sign-in is (protocol/10-identity.md, "One sign-in"): only an address the page names itself (its own
// signer, its own default Airlock's site, a client it names with `configure({ trustedClients })`), or a client above it
// in a frame. An arrival's word for any other address is not believed.
//
// In this checkout's Gallery as built, under its own content rules, at a desk, opened with an arrival that names an
// Airlock and a signer on a site the page doesn't name. The visitor presses "Sign in" in the You tab with a real mouse.
//   - the signer frame the page asks for is its own signer's (`signer` in sites.json: BitLogin), never the arrival's;
//   - the window the press asks for is its own signer's `/connect/`, never the arrival's;
//   - and the same arrival's Airlock is still the one Home leads to (a link may say which Airlock brought someone).
// Then a world whose page names that site (`__nswpTrial.trustedClients`, a trial's stand-in named by the page): the
// arrival's signer is believed, and the press asks its `/connect/`. Then a page that names no signer
// (`__nswpTrial.signer: ""`), opened with an arrival naming only an Airlock on a site it doesn't name: no Sign in row, no
// "Change how you look" row, nothing framed, and Home kept.
// Every request off the world's own site is counted, and refused but for a signer's two pages, stood in at any site
// (a hidden signer that says nobody is signed in, as trials/sign-in-here.mjs has it, and a sign-in window that asks
// nothing): so what the page asks for is what is measured. Stand-ins: those two pages, every relay (closed).
//
//   npm run build && npm run trial -- trials/sign-in-address.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4397`;
const OTHER = "https://elsewhere.example";
const OWN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

// A signer that says nobody is signed in until told, as trials/sign-in-here.mjs stands one in.
const signerPage = `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: false });
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") return state(d.id);
});
say({ t: "ready" });
</script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`sign-in-address: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
mkdirSync(SHOTS, { recursive: true });
const open = async (trusted, o = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(([t, none]) => {
    window.__nswpTrial = { gate: true, ...(t ? { trustedClients: [t] } : {}), ...(none ? { signer: "" } : {}) };
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
  }, [trusted ? OTHER : null, !!o.noSigner]);
  const asked = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      asked.push(url.origin + url.pathname);
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      if (url.pathname === "/connect/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title><p>Nothing is asked here." });
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const fragment = core.encodeArrival({ airlock: `${OTHER}/go/`, ...(o.noSigner ? {} : { signer: `${OTHER}/` }) });
  await page.goto(`${WORLD}/#nswp=${fragment}`, { timeout: 120000 });
  for (let i = 0; i < 400; i++) {
    if (await ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  return { ctx, page, ev, asked, errors };
};
/** Open the You tab and press its sign-in row with a real mouse; say what the press asked for. */
const pressSignIn = async (v) => {
  await v.ev(() => window.__nswpTest.hud.setOpen(true, "you"));
  await v.page.waitForTimeout(800);
  const row = v.page.locator("nswp-hud").getByRole("button", { name: /Sign in/ }).first();
  const box = await row.boundingBox().catch(() => null);
  const before = v.asked.length;
  if (box) await v.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await v.page.waitForTimeout(2000);
  return { pressed: !!box, label: box ? (await row.innerText()).replace(/\s+/g, " ").trim() : null, after: v.asked.slice(before) };
};
try {
  {
    const v = await open(false);
    await v.page.waitForTimeout(1500);
    const frames = v.asked.filter((u) => u.endsWith("/signer/"));
    const press = await pressSignIn(v);
    const windows = press.after.filter((u) => u.endsWith("/connect/"));
    results["not named: what the page asked for"] = { frames, press };
    check("not named: the signer frame is the page's own, never the arrival's", frames.length > 0 && frames.every((u) => u.startsWith(OWN)), frames);
    check("not named: the Sign in press asks for the page's own signer's window, never the arrival's", press.pressed && windows.length > 0 && windows.every((u) => u === `${OWN}/connect/`), press);
    check("not named: nothing at all is asked of the arrival's site for signing", !v.asked.some((u) => u.startsWith(OTHER) && /\/(signer|connect)\//.test(u)), v.asked.filter((u) => u.startsWith(OTHER)));
    const home = await v.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.find((i) => i.id === "home") ?? null);
    check("not named: the arrival's Airlock is still where Home leads, and Home names no title from it", !!home && home.label === "Go home", home);
    const main = await v.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.find((i) => i.id === "main") ?? null);
    check("not named: no main place is offered from the arrival's Airlock", main === null, main);
    check("not named: no page errors", v.errors.length === 0, v.errors);
    await v.page.screenshot({ path: join(SHOTS, "sign-in-address-not-named.png") });
    await v.ctx.close();
  }
  {
    const v = await open(true);
    await v.page.waitForTimeout(1500);
    const press = await pressSignIn(v);
    const windows = press.after.filter((u) => u.endsWith("/connect/"));
    results["named by the page: what the press asked for"] = press;
    check("named by the page: the arrival's signer is believed, and the press asks its window", press.pressed && windows.length > 0 && windows.every((u) => u === `${OTHER}/connect/`), press);
    check("named by the page: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    const v = await open(false, { noSigner: true });
    await v.page.waitForTimeout(1500);
    await v.ev(() => window.__nswpTest.hud.setOpen(true, "you"));
    await v.page.waitForTimeout(800);
    const buttons = await v.page.locator("nswp-hud").getByRole("button").allInnerTexts().catch(() => []);
    const you = await v.ev(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => i.id));
    const home = await v.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.find((i) => i.id === "home") ?? null);
    results["names no signer, from an Airlock it doesn't name: the You tab"] = { you, buttons: buttons.map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 30) };
    check("names no signer: no Sign in row and no Look row in You", !you.includes("signer") && !you.includes("identity") && !you.includes("figure") && !buttons.some((b) => /Sign in|Change how you look/.test(b)), { you, buttons });
    check("names no signer: nothing framed or opened for signing, anywhere", !v.asked.some((u) => /\/(signer|connect)\//.test(u)), v.asked);
    check("names no signer: Home is kept, towards the Airlock that brought them", !!home && home.label === "Go home", home);
    check("names no signer: no page errors", v.errors.length === 0, v.errors);
    await v.page.screenshot({ path: join(SHOTS, "sign-in-address-no-signer.png") });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\nsign-in-address: ${fail.length} failed`);
  process.exit(1);
}
console.log("\nsign-in-address: all passed");
