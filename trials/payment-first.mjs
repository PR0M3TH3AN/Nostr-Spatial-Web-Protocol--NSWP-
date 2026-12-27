// A payment being answered is kept open (signer.ts, `paymentFirst`; docs/controls-kit.md). Someone signed in in the
// Grove tips the world: the sign-in address's window opens. With it open they press "Switch account": nothing loads
// over it, no second window opens, and the world says to finish the payment first. It is answered, and they are told.
// Then a second tip, and its window is closed: within a second or so the world says that it is checking, and with no
// word that it isn't known yet, on the row itself (ui/row-now.ts); it offers "Look again" and no amount, "Switch account" opens at once, and the tip's answer is still heard. Then a third,
// closed too: "Look again" says where to look, and only then an amount is offered again.
//
// What is real: this checkout's own build of the Grove, in a real Chrome, pressed with the mouse, and its windows.
// What is stood in: BitLogin's hidden signer and its window (a made-up key), and every relay. Nothing is paid, and
// nothing is fetched from anywhere else.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/payment-first.mjs     (SHOTS=<folder> for a picture)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { buildRoomPass, finalizeEvent, getPublicKey } = await import(`${NSWP}/packages/core/dist/index.js`);
setTimeout(() => {
  console.log("stopped: two minutes were not enough");
  process.exit(2);
}, 2 * 60_000).unref();

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
/** A made-up key for the stand-in, used nowhere else. */
const KEY = new Uint8Array(32).fill(43);
const FIRST = "Finish the payment that's open first.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in: signed in at once, puts a tip to the person, and says it was paid when told. */
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") say({ t: "state", id: d.id, unlocked: true, pubkey: ${JSON.stringify(getPublicKey(KEY))}, name: "Test Person", remembered: true });
  if (d.t === "pass") say({ id: d.id, t: "signed", event: await window.__pass(d.session) });
  if (d.t === "tip") (window.tip = d.id), say({ t: "asking", id: d.id });
});
window.paid = () => say({ t: "paid", id: window.tip });
window.declined = () => say({ t: "refused", id: window.tip, why: "declined" });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  await ctx.exposeFunction("__pass", (session) => finalizeEvent(buildRoomPass({ session, origin: WORLD, name: "Test Person", createdAt: Math.floor(Date.now() / 1000) }), KEY));
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      if (msg[0] === "EVENT") ws.send(JSON.stringify(["OK", msg[1].id, true, ""]));
    });
  });
  /** Every time the sign-in address's window was loaded: a window opened again loads once more. */
  let loaded = 0;
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin === SIGN_IN && route.request().isNavigationRequest()) return loaded++, fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>The sign-in address</title><p>21 sats?" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // The Grove's own file, with an address for tips where it names none: the row is there only for a world that has one.
    const body = url.pathname === "/.well-known/nswp.json" ? JSON.stringify({ tip: "tips@example.com", ...JSON.parse(readFileSync(on, "utf8")) }) : readFileSync(on);
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const said = [];
  await page.exposeFunction("__said", (t) => said.push(t));
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && document.querySelector("nswp-hud"), null, { timeout: 60000 });
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  const until = async (fn, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await fn()) return true;
    return false;
  };
  check("signed in", await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked"), 20000));
  /** Press a row of the menu with the mouse, by its id. */
  const press = async (id) => {
    const at = await page.evaluate((x) => {
      const s = window.__nswpTest.controls.view().sections.find((v) => v.items.some((i) => i.id === x));
      if (s) window.__nswpTest.hud.setOpen(true, s.id);
      return s ? { label: s.items.find((i) => i.id === x).label } : null;
    }, id);
    if (!at) return false;
    await page.waitForTimeout(300);
    // A row that says how it stands has its buttons in it (ui/row-now.ts): the main one is what a press on it does.
    const own = page.locator("nswp-hud").locator(`[data-row="${id}"].now button.main`);
    const row = (await own.count()) ? own.first() : page.locator("nswp-hud").getByRole("button", { name: at.label }).first();
    await row.scrollIntoViewIfNeeded({ timeout: 4000 });
    const box = await row.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return true;
  };
  const signerFrame = () => page.frames().find((f) => f.url().startsWith(`${SIGN_IN}/signer/`));
  const windows = () => ctx.pages().filter((p) => p !== page);
  const ids = () => page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items.map((i) => i.id)));
  const tip = async () => {
    await press("world-tip");
    await until(async () => (await ids()).includes("world-tip-21"), 3000);
    await press("world-tip-21");
    return until(() => windows().length === 1 && signerFrame().evaluate(() => !!window.tip), 5000);
  };

  check("a tip opens the sign-in address's window", (await tip()) && (await until(() => loaded === 1, 3000)), { loaded, windows: windows().length, ids: (await ids()).filter((i) => /tip/.test(i)) });
  await windows()[0]?.evaluate(() => (window.mark = "the payment"));
  await press("switch-account");
  check("Switch account, with it open: the world says to finish the payment first", await until(() => said.includes(FIRST), 3000), said);
  await page.waitForTimeout(700);
  check("and nothing was loaded over it, nor another window opened", loaded === 1 && windows().length === 1 && (await windows()[0].evaluate(() => window.mark)) === "the payment", { loaded, windows: windows().length });
  check("the line is said once, and nothing of a window that couldn't open", said.filter((t) => t === FIRST).length === 1 && !said.some((t) => /pop-ups|couldn't be shown/.test(t)), said);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "payment-first.png") });
  await signerFrame().evaluate(() => window.paid());
  /** What the tip's row says of itself, or "". The menu's line has it only while that row is out of sight. */
  const says = () => page.evaluate(() => { const n = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "world-tip")?.now; return n ? [n.words, n.small].filter(Boolean).join(" ") : ""; });
  const went = async () => said.some((t) => t.startsWith("21 sats went to")) || (await says()).startsWith("21 sats went to");
  check("the payment is answered, and they are told", await until(went, 3000), { said, row: await says() });
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "payment-paid.png") });
  await windows()[0]?.close();
  await page.waitForTimeout(4500);
  said.length = 0;

  await signerFrame().evaluate(() => (window.tip = null));
  check("a second tip opens its window", (await tip()) && (await until(() => loaded === 2, 3000)), { loaded, windows: windows().length });
  // The window is looked at every 0.4 s, not in its first second, and an answer on its way has half a second more.
  await page.waitForTimeout(1200);
  const unknown = async () => (await says()) === "We don't know yet. Your 21 sats may have gone.";
  const label = () => page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "world-tip")?.label);
  const closedAt = Date.now();
  await windows()[0]?.close();
  check("its window closed: said at once that it is being checked", (await until(async () => (await says()).startsWith("Checking whether anything was paid…"), 5000)) && Date.now() - closedAt < 1700, { ms: Date.now() - closedAt, said, row: await says() });
  check("and with no word, that it isn't known", await until(unknown, 5000), { said, row: await says() });
  check("the row offers Look again, and no amount", /^We don't know yet\. Your 21 sats may have gone\. Look again$/.test(await label()) && !(await ids()).some((i) => /^world-tip-/.test(i)), { label: await label(), ids: (await ids()).filter((i) => /tip/.test(i)) });
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "payment-closed.png") });
  await until(() => windows().length === 0, 3000);
  await press("switch-account");
  check("its window closed: Switch account opens at once", await until(() => loaded === 3 && windows().length === 1, 3000), { loaded, windows: windows().length, said });
  await signerFrame().evaluate(() => window.paid());
  check("and the tip's answer is still heard", await until(went, 3000), { said, row: await says() });
  check("and nothing is left to look for", await until(async () => /^Tip /.test(await label()), 6000), await label());
  await windows()[0]?.close();
  await until(() => windows().length === 0, 3000);

  await signerFrame().evaluate(() => (window.tip = null));
  check("a third tip opens its window", await tip(), { loaded, windows: windows().length });
  await page.waitForTimeout(1200);
  await windows()[0]?.close();
  check("closed too: not known", await until(unknown, 8000), { said, row: await says() });
  // Its buttons are faded for 0.9 s, and take no press until then.
  await until(() => page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === "world-tip")?.now?.ready === true), 3000);
  await page.waitForTimeout(300);
  await press("world-tip");
  check("Look again says where to look", await until(() => said.some((t) => /^Look in your wallet at .+: it shows whether the tip went\.$/.test(t)), 3000), said);
  await press("world-tip");
  await until(async () => (await ids()).includes("world-tip-21"), 3000);
  check("and then an amount is offered again", await until(async () => (await ids()).includes("world-tip-21"), 3000), (await ids()).filter((i) => /tip/.test(i)));
  await signerFrame().evaluate(() => (window.tip = null));
  await press("world-tip-21");
  check("a fourth tip opens its window", await until(() => windows().length === 1 && signerFrame().evaluate(() => !!window.tip), 5000), windows().length);
  await page.waitForTimeout(1200);
  await windows()[0]?.close();
  // Its word comes once the world has seen the window gone. A no before that is an answer like any other.
  await until(async () => (await says()).startsWith("Checking whether anything was paid…"), 3000);
  await signerFrame().evaluate(() => window.declined());
  check("closed, and its word is no: Not paid", await until(async () => (await says()).startsWith("Not paid. 21 sats to "), 3000), { said, row: await says() });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `payment-first: ${fail.length} not as expected` : `payment-first: all ${Object.keys(results).length} checks passed`);
process.exit(fail.length ? 1 : 0);
