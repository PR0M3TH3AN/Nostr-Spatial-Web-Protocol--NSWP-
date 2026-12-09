// A guest signs in to their real account from their phone (packages/sdk/src/signer.ts, `signInFromPhone`; ui/vr-way.ts,
// the row "sign-in-from-phone"), in a made-up Quest 3 (iwer). In the Grove, signed in as the family's guest, in a
// headset session started by a real mouse press:
//   - You has both of BitLogin's paths for a guest: "Sign In using Phone" and "Create an account using Phone";
//   - "Sign In using Phone" pressed, BitLogin's /headset/ page (not #create) opens as a window of its own, and the
//     session ends for it;
//   - the page closed after pairing, the signer says the real account has taken the guest's place, and the world says
//     who they are signed in as.
//
// What it can't say: whether a real controller press inside a real headset counts as a press for a window (as
// trials/out-of-vr.mjs). The row is pressed with a real mouse on the flat menu where it is drawn there; where it is
// not, by the menu's own `run`, which a browser counts as a press too, and the result says which it was.
//
// What is real: this checkout's build of the Grove, its kit, a real Chrome, a real mouse press to enter VR. Made up:
// the headset (iwer), and BitLogin (a stand-in signer that says a guest is signed in, then the real account once
// its /headset/ page has been opened, and a stand-in /headset/ page). Sealed: Chrome's own resolver finds no host at
// all, every request is answered here, and relays are answered "nothing" by this script.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/guest-phone-sign-in.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("guest-phone-sign-in: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// Two made-up keys, for the stand-in's words only: nothing is signed.
const GUEST = "1".repeat(64);
const ACCOUNT = "2".repeat(64);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in: the family's guest, until its /headset/ page has been opened; then the account. */
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const now = async () => (await window.__paired())
  ? { unlocked: true, pubkey: ${JSON.stringify(ACCOUNT)}, name: "Test Person", guest: false }
  : { unlocked: true, pubkey: ${JSON.stringify(GUEST)}, guest: true };
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), ...(await now()) });
});
now().then((s) => { say({ t: "ready" }); say({ t: "state", ...s }); });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  let paired = false;
  const pages = [];
  await ctx.exposeFunction("__paired", () => paired);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN) {
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      if (url.pathname === "/headset/") {
        // The phone's page: opened, it stands for the pairing done on the phone.
        pages.push(url.href);
        paired = true;
        return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in phone page</title><p>A stand-in for BitLogin's page for signing in from a phone." });
      }
      if (url.pathname === "/connect/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title>" });
    }
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // The world's room asks its ICE host for relay servers, refused here as in trials/echo-check.mjs: that refusal's
  // console line is the only one let by.
  const ice = (o) => /^https:\/\/bitblocks-ice\./.test(o);
  page.on("console", (m) => m.type() === "error" && !(/Failed to load resource: net::ERR_FAILED/.test(m.text()) && [...elsewhere].every(ice)) && errors.push(`console: ${m.text().slice(0, 200)}`));
  const popups = [];
  page.on("popup", (p) => popups.push(p));
  const said = [];
  await page.exposeFunction("__said", (t) => void said.push(t));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  const guestNow = await until(() => page.evaluate(() => { const s = window.__nswpTest.signer?.(); return s?.state === "unlocked" && s.guest === true; }), 20000);
  check("the stand-in signer has the visitor as the family's guest", !!guestNow, await page.evaluate(() => { const s = window.__nswpTest.signer?.(); return s ? { state: s.state, guest: s.guest } : null; }));

  const presenting = () => page.evaluate(() => window.__nswpTest.state.xr === "presenting");
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a real press starts a session in the made-up headset", await until(presenting, 30000), await page.evaluate(() => window.__nswpTest.state.xr));

  const you = () => page.evaluate(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => ({ id: i.id, label: typeof i.label === "string" ? i.label : String(i.label) })));
  const rows = await you();
  const phoneRow = rows.find((r) => r.id === "sign-in-from-phone");
  check("in a headset, a guest's You has Sign In using Phone", phoneRow?.label === "Sign In using Phone", rows);
  check("and Create an account using Phone beside it", rows.some((r) => r.id === "create-from-phone" && r.label === "Create an account using Phone"), rows);

  // The press: a real mouse press on the row where the flat menu draws it while presenting, else the menu's own run.
  let how = "run";
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "you"));
  const row = page.locator("nswp-hud").getByRole("button", { name: /^Sign In using Phone/ }).first();
  const rowBox = (await row.isVisible().catch(() => false)) ? await row.boundingBox() : null;
  if (rowBox) {
    how = "a real mouse press";
    await page.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
  } else await page.evaluate(() => window.__nswpTest.controls.run("sign-in-from-phone"));
  results["pressed by"] = how;
  await until(() => popups.length > 0, 8000);
  await until(async () => !(await presenting()), 8000);
  const phone = popups.at(-1);
  check("pressed, BitLogin's /headset/ page opens as a window of its own (its sign-in, not #create)", popups.length === 1 && phone?.url() === `${SIGN_IN}/headset/`, popups.map((p) => p.url()));
  check("the session is ended for it", !(await presenting()), await page.evaluate(() => window.__nswpTest.state.xr));

  // Paired on the phone (the stand-in says so once its page was opened), and closed.
  await phone?.close();
  await page.bringToFront();
  const account = await until(() => page.evaluate((a) => { const s = window.__nswpTest.signer?.(); return s?.state === "unlocked" && s.guest === false && s.pubkey === a; }, ACCOUNT), 10000);
  check("closed, the signer is asked, and the real account has taken the guest's place", !!account, await page.evaluate(() => { const s = window.__nswpTest.signer?.(); return s ? { state: s.state, guest: s.guest, pubkey: s.pubkey } : null; }));
  check("and the world says who they are signed in as", !!(await until(() => said.includes("You are signed in as Test Person."), 6000)), said);
  const later = await you();
  check("no longer a guest, neither phone row is offered", !later.some((r) => r.id === "sign-in-from-phone" || r.id === "create-from-phone"), later);
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else (the room's ICE host is refused)", [...elsewhere].every(ice), [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length - 1;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
