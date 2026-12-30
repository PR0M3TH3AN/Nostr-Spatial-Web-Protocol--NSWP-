// A row says itself how it stands (packages/sdk/src/ui/row-now.ts; docs/controls-kit.md, "A row that waits says so
// itself"), in the Grove as built, at a desk, on a narrow phone and in a made-up headset:
//   - a tip's row says "BitLogin is asking" while its window is up, with "Show it" faded for 0.9 s; with the menu put
//     away the strip says it, with the same button; closed, that it is checking, then "We don't know yet" with "Look
//     again"; "Not paid." by BitLogin's word alone; paid, a tick for four seconds; "Don't pay" on the row asks BitLogin to
//     put its question away, and says "Still being checked." where money may be on its way;
//   - a follow's row says it is being done, done, that it didn't work (their yes came to nothing) with "Try again", or
//     that nobody knows (signed, and no relay took it or answered);
//   - a window the browser held back is offered on the row, "Open BitLogin";
//   - in the headset BitLogin's question has the same states in the menu, and goes back by itself to the tab that was
//     open; with the menu away it waits at the wrist, and says so.
// Pictures of every state in SHOTS/row-says/ (never committed): they are the point of it.
//
// What is real: this checkout's build of the Grove, a real Chrome, its windows, and the mouse's presses on the flat page.
// Made up: BitLogin (a stand-in signer page and window, a throwaway key), every relay, the headset, and the browser
// holding a window back. Nothing is paid, and nothing is fetched from anywhere else.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/row-says.mjs        (ONLY=desk,phone,vr)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { buildRoomPass, finalizeEvent, followForWorld, getPublicKey } = await import(`${NSWP}/packages/core/dist/index.js`);
setTimeout(() => {
  console.error("row-says: gave up after eight minutes");
  process.exit(2);
}, 8 * 60_000).unref();

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const only = (process.env.ONLY ?? "desk,phone,vr").split(",");
const shots = join(SHOTS, "row-says");
mkdirSync(shots, { recursive: true });

/** Made-up keys, used nowhere else. */
const KEY = new Uint8Array(32).fill(47);
const FRIEND = new Uint8Array(32).fill(53);
const ADA = getPublicKey(FRIEND);
const sec = () => Math.floor(Date.now() / 1000);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  // As it goes: a run that is given up still says how far it came.
  console.log(ok ? `ok   ${name}` : `RED  ${name}: ${JSON.stringify(got ?? null)}`);
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in: signed in, may follow, and answers an ask when the trial says how. */
const signerPage = (vr) => `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: ${JSON.stringify(getPublicKey(KEY))}, name: "Test Person", remembered: true, more: ["follows"], ${vr ? 'vr: ["wallet", "files", "buy", "post", "lists"]' : ""} });
let n = 0;
window.asks = [];
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") return state(d.id);
  if (d.t === "pass") return say({ t: "signed", id: d.id, event: await window.__pass(d.session) });
  if (d.t === "have") return say({ t: "none", id: d.id });
  if (d.t === "notNow") { window.away = d.id; if (window.how === "closed") say({ t: "refused", id: window.tip, why: "declined" }); return window.how ? say({ t: "putAway", id: d.id, how: window.how }) : undefined; }
  if (d.t === "follow" && window.nothing) { say({ t: "asking", id: d.id }); return void setTimeout(() => say({ t: "refused", id: d.id, why: "failed" }), 4000); }
  if (d.t === "follow") { const event = await window.__follow(d); return say(event ? { t: "signed", id: d.id, event } : { t: "refused", id: d.id }); }
  if (d.t === "tip") { window.tip = d.id; return say({ t: "asking", id: d.id }); }
  if (d.t === "walletState") return say({ t: "wallet-state", id: d.id, balance: 1200, mints: [] });
  if (d.t === "filesList") return say({ t: "files", id: d.id, files: [] });
  if (d.t === "file-save") {
    const confirm = (++n).toString(16).padStart(24, "0");
    const allow = { what: "allow", site: "https://gallery.example", siteName: "The Gallery", lines: [
      ...["Read your profile", "Read who you follow", "Read your bag", "Read your scores", "Put scores up", "Put things in your bag"].map((words) => ({ group: "In this world", words, sensitive: false })),
      { group: "Private", words: "Read your private messages", sensitive: true } ],
      accounts: [{ n: 1, name: "Ben", short: "npub1ben…", color: "#3a7bd5" }], chosen: 1 };
    return say({ t: "confirm", id: d.id, confirm, ...(d.name === "pay" ? { what: "pay", title: "Tip Ada 21 sats?", sats: 21, fee: 2 } : allow) });
  }
  if (d.t === "confirmed") { window.pressed = { id: d.id, yes: d.yes }; if (!d.yes) say({ t: "refused", id: d.id, words: "Nothing was done." }); return; }
  say({ t: "refused", id: d.id });
});
window.end = (m) => say({ ...m, id: m.t === "file-saved" || m.pressed ? window.pressed.id : window.tip });
say({ t: "ready" });
state();
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
/** A visitor in the Grove, signed in. `relays.mode`: "ok", "refuse" (takes no note) or "silent" (answers nothing). */
const visit = async (kind) => {
  const vr = kind === "vr";
  const phone = kind === "phone";
  const relays = { mode: "ok" };
  const kept = [
    finalizeEvent({ kind: 3, content: "", tags: [["p", ADA]], created_at: sec() - 1000 }, KEY),
    finalizeEvent({ kind: 0, content: JSON.stringify({ name: "Ada" }), tags: [], created_at: sec() - 1000 }, FRIEND),
  ];
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  if (vr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.exposeFunction("__pass", (session) => finalizeEvent(buildRoomPass({ session, origin: WORLD, name: "Test Person", createdAt: sec() }), KEY));
  await ctx.exposeFunction("__follow", ({ list, add, remove }) => {
    const t = followForWorld({ list, ...(add ? { add } : { remove }), pubkey: getPublicKey(KEY), now: sec() });
    return t ? finalizeEvent(t, KEY) : null;
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (relays.mode === "silent") return;
    if (m[0] === "REQ") {
      for (const e of kept) if (m.slice(2).some((f) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && !Object.keys(f).some((k) => k.startsWith("#")))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
    }
    if (m[0] === "EVENT") {
      const taken = relays.mode === "ok" || m[1].kind !== 3;
      if (taken && m[1].kind === 3) kept.push(m[1]);
      ws.send(JSON.stringify(["OK", m[1].id, taken, taken ? "" : "blocked: not here"]));
    }
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(vr) });
    if (url.origin === SIGN_IN && route.request().isNavigationRequest()) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in BitLogin window</title><p>21 sats?" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // The Grove's own file, with an address for tips where it names none: the row is there only for a world that has one.
    const body = url.pathname === "/.well-known/nswp.json" ? JSON.stringify({ tip: "tips@example.com", ...JSON.parse(readFileSync(on, "utf8")) }) : readFileSync(on);
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${kind}: ${String(e).slice(0, 200)}`));
  const said = [];
  await page.exposeFunction("__said", (t) => void said.push(t));
  await page.goto(`${WORLD}/`, { timeout: 90000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && document.querySelector("nswp-hud"), null, { timeout: 90000 });
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  const until = async (ask, ms = 10000) => {
    for (const end = Date.now() + ms; ; await page.waitForTimeout(60)) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
    }
  };
  await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked"), 30000);
  const name = (what) => `${kind}: ${what}`;
  const picture = (what) => page.screenshot({ path: join(shots, `${kind}-${what}.png`) });
  /** The headset's menu, near enough to read: looked down at, through a narrow view, and then as before. */
  const near = async (what) => {
    const look = (fovy, down) => page.evaluate(([f, d]) => { window.__xr.fovy = f; window.__xr.quaternion.set(-Math.sin(d / 2), 0, 0, Math.cos(d / 2)); }, [fovy, down]);
    const was = await page.evaluate(() => window.__xr.fovy);
    await look(0.7, 0.42);
    await page.waitForTimeout(250);
    await picture(what);
    await look(was, 0);
  };
  const row = (id) => page.evaluate((x) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((v) => v.id === x); return i ? { label: i.label, now: i.now ?? null } : null; }, id);
  const signer = (fn, arg) => page.frames().find((f) => f.url().startsWith(`${SIGN_IN}/signer/`)).evaluate(fn, arg);
  const windows = () => ctx.pages().filter((p) => p !== page);
  return { kind, ctx, page, relays, said, until, name, picture, near, row, signer, windows };
};

const flat = async (kind) => {
  const v = await visit(kind);
  const { page, relays, said, until, name, picture, row, signer, windows } = v;
  /** Press a row with the mouse where the menu draws it, or a button in it by its words. */
  const press = async (id, words = null) => {
    await page.evaluate((x) => { const s = window.__nswpTest.controls.view().sections.find((q) => q.items.some((i) => i.id === x)); if (s) window.__nswpTest.hud.setOpen(true, s.id); }, id);
    await page.waitForTimeout(350);
    const drawn = page.locator("nswp-hud").locator(`[data-row="${id}"]`).first();
    const on = words ? drawn.getByRole("button", { name: words, exact: true }) : drawn;
    if (!(await until(() => on.isVisible(), 4000))) return false;
    await on.scrollIntoViewIfNeeded({ timeout: 4000 });
    const box = await on.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return true;
  };
  const is = (id, want, ms) => until(async () => { const r = await row(id); return r?.now?.is === want ? r : null; }, ms);
  /** Where the row stands and how high it is, and the one under it: at a desk nothing moves as its words change. */
  const box = (id) => page.evaluate((x) => { const r = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll("[data-row]")].find((q) => q.dataset.row === x)?.getBoundingClientRect(); return r ? { top: Math.round(r.top), height: Math.round(r.height), over: Math.round(r.right) > innerWidth } : null; }, id);

  // ---- A tip.
  await until(() => row("world-tip"));
  await press("world-tip");
  await picture("1-the-row");
  const plain = await box("world-tip");
  await press("world-tip-21");
  const asking = await is("world-tip", "asking");
  await picture("2-asking-faded");
  check(name("the tip's row says BitLogin is asking"), asking?.now.words === "BitLogin is asking" && asking.now.buttons.map((b) => b.label).join() === "Don't pay,Show it", asking ?? { row: await row("world-tip"), windows: windows().length });
  await until(async () => (await row("world-tip"))?.now?.ready, 3000);
  await page.waitForTimeout(300);
  await picture("3-asking");
  const stands = await box("world-tip");
  if (kind === "desk") check(name("and stands where it stood, as high"), stands?.top === plain?.top && Math.abs(stands.height - plain.height) <= 1, { plain, stands });
  check(name("no wider than the screen"), stands?.over === false, stands);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
  await page.waitForTimeout(500);
  await picture("4-asking-menu-away");
  const strip = page.locator("nswp-hud").getByRole("button", { name: "Show it" }).first();
  check(name("with the menu away the strip says it, with Show it"), await until(() => strip.isVisible(), 3000));
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, window.__nswpTest.controls.view().sections.find((s) => s.items.some((i) => i.id === "world-tip")).id));
  await page.waitForTimeout(600);
  await windows()[0]?.close();
  const checking = await is("world-tip", "working", 4000);
  await picture("5-checking");
  check(name("closed: it is being checked"), checking?.now.words === "Checking whether anything was paid…", checking ?? (await row("world-tip")));
  const unknown = await is("world-tip", "unknown", 6000);
  await page.waitForTimeout(1100);
  await picture("6-we-dont-know");
  check(name("then not known, with OK and Look again, and never that it failed"), JSON.stringify(unknown?.now.buttons.map((b) => b.label)) === '["OK","Look again"]' && unknown.now.small === "Your 21 sats may have gone.", unknown ?? (await row("world-tip")));
  check(name("Look again is pressed"), await press("world-tip", "Look again"));
  check(name("and only then it can be tipped again"), await until(async () => /^Tip /.test((await row("world-tip"))?.label ?? ""), 3000), await row("world-tip"));
  const looking = page.locator("nswp-hud").getByText(/^Look in your wallet at /).first();
  check(name("the line says to look in their wallet"), await until(() => looking.isVisible(), 2000));

  await press("world-tip");
  await press("world-tip-21");
  await is("world-tip", "asking");
  check(name("and is gone as they tip again: it says nothing of this one"), !(await looking.isVisible()));
  await page.waitForTimeout(1200);
  await windows()[0]?.close();
  await is("world-tip", "working", 4000);
  await signer(() => window.end({ t: "refused", why: "declined" }));
  const no = await is("world-tip", "no", 3000);
  await picture("7-not-paid");
  check(name("Not paid. by BitLogin's word"), no?.now.words === "Not paid.", no ?? (await row("world-tip")));
  await until(async () => !(await row("world-tip"))?.now, 6000);

  await press("world-tip");
  await press("world-tip-21");
  await is("world-tip", "asking");
  await signer(() => window.end({ t: "paid" }));
  const paid = await is("world-tip", "done", 4000);
  await picture("8-paid");
  check(name("paid: the row says so"), /^21 sats went to /.test(paid?.now.words ?? ""), paid ?? (await row("world-tip")));
  await windows()[0]?.close();
  await until(async () => !(await row("world-tip"))?.now, 6000);

  // ---- "Don't pay" on the row: BitLogin puts its question away, or says that it is paying.
  for (const [how, want] of [["paying", "Still being checked."], ["closed", "Not paid."]]) {
    await press("world-tip");
    await press("world-tip-21");
    await is("world-tip", "asking");
    await until(async () => (await row("world-tip"))?.now?.ready, 3000);
    await page.waitForTimeout(300);
    await signer((h) => { window.how = h; }, how);
    await press("world-tip", "Don't pay");
    const came = await until(async () => { const r = await row("world-tip"); return r?.now?.words === want ? r : null; }, 4000);
    await page.waitForTimeout(1100);
    await picture(`9a-not-now-${how}`);
    check(name(`Don't pay, and BitLogin says "${how}"`), !!came && windows().length === 1, { came, row: await row("world-tip"), windows: windows().length });
    if (how === "paying") await signer(() => window.end({ t: "paid" }));
    await until(async () => (await row("world-tip"))?.now?.is !== "asking", 4000);
    await windows()[0]?.close();
    await until(async () => !(await row("world-tip"))?.now, 9000);
  }

  // ---- A window held back.
  await page.evaluate(() => { window.__open = window.open; window.open = () => null; });
  await press("world-tip");
  await press("world-tip-21");
  const held = await is("world-tip", "held", 4000);
  await page.waitForTimeout(1100);
  await picture("9-held-back");
  check(name("held back: Open BitLogin is offered on the row"), held?.now.buttons[0]?.label === "Open BitLogin", held ?? { row: await row("world-tip"), said });
  await page.evaluate(() => { window.open = window.__open; });

  // ---- A follow.
  const friend = `following-${ADA.slice(0, 16)}`;
  await until(async () => (await row(friend))?.label === "Ada", 20000);
  // Her tile is no row of its own: found by her name.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "following"));
  const tile = page.locator("nswp-hud").getByRole("button", { name: "Ada", exact: true }).first();
  if (await until(() => tile.isVisible(), 4000)) {
    const at = await tile.boundingBox();
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  }
  check(name("Ada is chosen"), await until(async () => /Ada$/.test((await row("following-toggle"))?.label ?? ""), 4000), { friend: await row(friend), toggle: await row("following-toggle") });
  for (const [mode, want, words] of [["ok", "done", "You no longer follow Ada."], ["silent", "unknown", "We don't know yet."], ["refuse", "unknown", "We don't know yet."]]) {
    relays.mode = mode;
    said.length = 0;
    await press("following-toggle");
    const works = await is("following-toggle", "working", 2000);
    if (mode === "silent") await picture("10-following");
    if (mode === "silent") check(name("a follow says that it is being done"), /^Following Ada…$/.test(works?.now.words ?? ""), works ?? (await row("following-toggle")));
    const came = await is("following-toggle", want, 40000);
    await page.waitForTimeout(want === "done" ? 200 : 1100);
    await picture(`11-follow-${mode}`);
    check(name(`relays "${mode}": ${want}`), came?.now.words === words, came ?? { row: await row("following-toggle"), said });
    check(name(`relays "${mode}": said on the row, and not once more in the menu's line`), said.length === 0, said);
    relays.mode = "ok";
    if (want === "done") await until(async () => !(await row("following-toggle"))?.now, 6000);
    else await press("following-toggle", "OK");
    await page.waitForTimeout(300);
  }
  // ---- A yes that came to nothing.
  await signer(() => { window.nothing = true; });
  await until(async () => !(await row("following-toggle"))?.now, 6000);
  await press("following-toggle");
  await is("following-toggle", "asking", 4000);
  await page.waitForTimeout(1100);
  const askedOf = await row("following-toggle");
  await picture("12-follow-asking");
  check(name("a follow that is asked about offers Not now"), askedOf?.now?.buttons.map((b) => b.label).join() === "Not now,Show it", askedOf);
  const nothing = await is("following-toggle", "failed", 9000);
  await page.waitForTimeout(1100);
  await picture("13-follow-came-to-nothing");
  check(name("a yes that came to nothing: it didn't work, with Try again"), nothing?.now.small === "Nothing was changed." && nothing.now.buttons.map((b) => b.label).join() === "OK,Try again", nothing ?? (await row("following-toggle")));
  await v.ctx.close();
};

const headset = async () => {
  const { ctx, page, said, until, name, picture, near, signer } = await visit("vr");
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible());
  const at = await enter.boundingBox();
  if (at) await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  check(name("a session starts in the made-up headset"), await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000));
  await page.waitForTimeout(1500);
  const run = (id) => page.evaluate((x) => window.__nswpTest.controls.run(x), id);
  const card = () => page.evaluate(() => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks"); return s ? { title: s.card?.title, sign: s.card?.sign ?? null, rows: s.items.map((i) => i.label) } : null; });
  const menu = () => page.evaluate(() => ({ open: window.__nswpTest.console.open, section: window.__nswpTest.console.section, saying: window.__nswpTest.console.saying }));
  const ask = (what) => page.evaluate((x) => void window.__nswpTest.signer().saveFile({ name: x, type: "text/plain", bytes: new Uint8Array([1]), private: true }), what);
  const titled = (title, ms = 5000) => until(async () => { const c = await card(); return c?.title === title ? c : null; }, ms);

  // With the menu open on You: the question comes there, and the menu goes back to You by itself.
  await page.evaluate(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:you"); });
  await until(async () => (await menu()).section === "you");
  await near("1-the-menu");
  await ask("allow");
  const asked = await until(card);
  await near("2-allow-faded");
  check(name("a long Allow shows part of it, and what is private"), asked?.rows.join() === "Not now,Allow,Sensitive: Read your private messages,Read your profile,Read who you follow,More info", asked);
  await page.waitForTimeout(1100);
  await near("3-allow");
  await run("bitlogin-asks-more");
  await page.waitForTimeout(400);
  await near("4-allow-more-info");
  check(name("More info shows the rest"), (await card())?.rows.includes("Put scores up"), await card());
  await run("bitlogin-asks-yes");
  const doing = await titled("Allowing…");
  await page.waitForTimeout(300);
  await near("5-allowing");
  check(name("a yes shows at once"), doing?.sign === "working", doing ?? (await card()));
  await signer(() => window.end({ t: "file-saved", name: "allow", size: 1, private: true }));
  check(name("then that it is allowed"), await titled("Allowed"), await card());
  await page.waitForTimeout(200);
  await near("6-allowed");
  check(name("and the menu is back on You by itself"), await until(async () => { const m = await menu(); return m.open && m.section === "you"; }, 4000), await menu());
  await page.waitForTimeout(400);
  await near("7-back-on-you");

  await ask("allow");
  await titled("Allow The Gallery?");
  await page.waitForTimeout(1100);
  await run("bitlogin-asks-yes");
  await titled("Allowing…");
  await signer(() => window.end({ t: "refused", pressed: true }));
  const failed = await titled("That didn't work");
  await page.waitForTimeout(1200);
  await near("8-failed");
  check(name("no answer: it failed, and stays"), failed && (await card())?.title === "That didn't work", await card());
  await run("bitlogin-asks-close");
  await until(async () => !(await card()));

  await ask("pay");
  await titled("Tip Ada 21 sats?");
  await page.waitForTimeout(1100);
  await near("9-pay");
  await run("bitlogin-asks-yes");
  await titled("Paying…");
  await page.waitForTimeout(300);
  await near("10-paying");
  await signer(() => window.end({ t: "refused", pressed: true }));
  const unsure = await titled("We don't know yet");
  await page.waitForTimeout(1200);
  await near("11-we-dont-know");
  check(name("money with no answer: not known, never failed, and nothing to pay again"), unsure?.rows.join() === "Close,Look again", unsure ?? (await card()));
  await run("bitlogin-asks-close");
  await until(async () => !(await card()));

  await ask("pay");
  await titled("Tip Ada 21 sats?");
  await page.waitForTimeout(1100);
  await run("bitlogin-asks-yes");
  await titled("Paying…");
  await signer(() => window.end({ t: "file-saved", name: "pay", size: 1, private: true }));
  check(name("paid"), (await titled("Paid"))?.sign === "done", await card());
  await page.waitForTimeout(200);
  await near("12-paid");
  await until(async () => !(await card()), 5000);

  // With the menu away: it waits at the wrist, and nothing comes up before the face.
  await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  await page.waitForTimeout(700);
  said.length = 0;
  await ask("allow");
  await titled("Allow The Gallery?");
  await page.waitForTimeout(1200);
  await picture("13-waits-at-the-wrist");
  const waiting = await menu();
  check(name("with the menu away it waits at the wrist, and the line says so"), waiting.open === false && waiting.saying === "BitLogin is asking. Look at your wrist.", waiting);
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(400);
  await near("14-opened-for-it");
  check(name("the menu opened: it is on the question"), (await menu()).section === "bl-asks", await menu());
  await page.evaluate(() => window.__nswpTest.controls.signal("closed:bl-asks"));
  check(name("the menu closed on it is a no"), await until(() => signer(() => window.pressed?.yes === false)), await signer(() => window.pressed ?? null));
  check(name("nothing left VR"), await page.evaluate(() => window.__nswpTest.state.xr === "presenting"));
  await ctx.close();
};

try {
  for (const kind of ["desk", "phone"]) if (only.includes(kind)) await flat(kind);
  if (only.includes("vr")) await headset();
  check("no page errors", errors.length === 0, errors);
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `row-says: ${fail.length} of ${Object.keys(results).length} not as expected: ${fail.join("; ")}` : `row-says: all ${Object.keys(results).length} checks passed`);
process.exit(fail.length ? 1 : 0);
