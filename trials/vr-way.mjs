// BitLogin inside VR, "the VR way" (packages/sdk/src/ui/vr-way.ts; BitLogin's docs/vr-way.md), in the Grove, with a
// stand-in for BitLogin's signer that says the visitor chose it at the pairing (`state.vr`):
//   - You says "Use BitLogin inside VR: on";
//   - a careful ask (saving a file) comes back as BitLogin's question, and the flat menu comes up on its own tab,
//     "BitLogin asks", in BitLogin's words and amounts, with no window opened;
//   - a yes pressed in the first 0.9 s isn't taken, and neither answer moves; a real mouse press afterwards answers, and the
//     signer hears `confirmed` no sooner than 0.9 s after it put the question; what it then says is what was asked for;
//   - BitLogin's words where it says no are said, and "Open BitLogin's own page" is offered;
//   - in a made-up Quest 3 (iwer), the same ask doesn't end the session: the question is in the headset's menu, and
//     buying from there would stay in VR too;
//   - the wallet's tab shows what it holds; Receive makes an invoice drawn as a code to scan, which reads back as that
//     invoice, and the claim brings the sats in; the Files tab lists the files, and one opened is on the card;
//   - "Use BitLogin inside VR: on" pressed turns it off, and the signer is told (`vrOff`);
//   - BitLogin's Allow (`what: "allow"`): drawn in the same tab with BitLogin's headings, the sensitive line marked
//     and last, the account's picture as sent; another account chosen by a real press, and Allow pressed after the
//     guard answers `allow` as that account, by number; in the headset its Allow and Not now are in the menu, and
//     Not now answers `no`.
// Pictures in SHOTS/vr-way/ (never committed).
//
// What is real: this checkout's build of the Grove, its kit, a real Chrome, real mouse presses on the flat page. Made
// up: BitLogin (a stand-in signer page, answering as docs/vr-way.md says), and the headset. The ask itself is made by
// the trial through the world's own signer (`__nswpTest.signer()`), as a world would make it. Nothing is fetched from
// anywhere else.
//
//   npm run build && npm run trial -- trials/vr-way.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { mkdirSync } from "node:fs";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { ROOM_ICE_ORIGIN } from "../scripts/site-connect.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const ME = "ab".repeat(32);
/**
 * BitLogin's hidden signer, stood in: signed in, with BitLogin inside VR chosen. A careful ask is put back as a
 * `confirm`; the press on it is timed; what each is asked and when is told to the trial.
 */
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
let vr = ["wallet", "files", "buy", "post", "lists"];
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => ({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: ${JSON.stringify(ME)}, name: "Ada", ...(vr.length ? { vr } : {}) });
let n = 0;
const put = new Map();
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__asked?.(d.t, d.t === "confirmed" ? { yes: d.yes, answer: d.answer, account: d.account, after: put.has(d.confirm) ? performance.now() - put.get(d.confirm).at : null } : null);
  if (d.t === "state") return say(state(d.id));
  if (d.t === "vrOff") { vr = []; return say(state(d.id)); }
  if (d.t === "file-save" && d.name === "allow.txt") {
    const confirm = (++n).toString(16).padStart(24, "0");
    put.set(confirm, { at: performance.now(), name: d.name, size: 1, private: true });
    return say({ t: "confirm", id: d.id, confirm, what: "allow", site: "https://museum.example", siteName: "The Museum", lasts: 2592000, more: "Paying is allowed only on BitLogin's own page.",
      lines: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Private", words: "Read your private messages", sensitive: true }, { group: "Read", words: "Read who you follow", sensitive: false }],
      accounts: [{ n: 1, name: "Ada", short: "npub1ada…", picture: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", color: "#3a7bd5" }, { n: 2, name: "Ada at work", short: "npub1wrk…", color: "#d5643a" }], chosen: 1 });
  }
  if (d.t === "file-save") {
    const confirm = (++n).toString(16).padStart(24, "0");
    put.set(confirm, { at: performance.now(), name: d.name, size: d.bytes?.length ?? 0, private: d.private !== false });
    return say({ t: "confirm", id: d.id, confirm, what: "save", name: d.name, size: d.bytes?.length ?? 0, private: d.private !== false });
  }
  if (d.t === "confirmed") {
    const p = put.get(d.confirm);
    put.delete(d.confirm);
    if (!p || !d.yes) return say({ t: "refused", id: d.id, words: "Nothing was done." });
    return say({ t: "file-saved", id: d.id, name: p.name, size: p.size, private: p.private });
  }
  if (d.t === "buy") return say({ t: "refused", id: d.id, words: "Do this on BitLogin's own page." });
  if (d.t === "walletState") return say({ t: "wallet-state", id: d.id, balance: 1200, mints: [{ mint: "https://mint.example", sats: 1200 }] });
  if (d.t === "walletReceive") return say({ t: "invoice", id: d.id, invoice: "lnbc1u1pjexampleinvoicefortrial", quote: "q1", sats: d.sats });
  if (d.t === "walletClaim") { window.__claims = (window.__claims ?? 0) + 1; return say({ t: "wallet-state", id: d.id, balance: window.__claims >= 2 ? 1300 : 1200, mints: [], claimed: window.__claims >= 2 }); }
  if (d.t === "filesList") return say({ t: "files", id: d.id, files: [{ id: "f1", name: "notes.txt", size: 11, type: "text/plain", private: true, folder: "Notes" }] });
  if (d.t === "fileOpen") return say({ t: "file", id: d.id, name: "notes.txt", type: "text/plain", bytes: new TextEncoder().encode("hello world") });
  say({ t: "refused", id: d.id });
});
say({ t: "ready" });
say(state());
</script>`;

const shots = join(SHOTS, "vr-way");
mkdirSync(shots, { recursive: true });
setTimeout(() => {
  console.error("vr-way: gave up after 5 minutes");
  process.exit(2);
}, 300_000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  const asked = [];
  await ctx.exposeFunction("__asked", (t, more) => void asked.push({ t, ...(more ?? {}) }));
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN) {
      if (url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in BitLogin page</title>" });
    }
    // The room asks the kit's own place for TURN servers (room.ts, ICE_FROM), as the live rules let it: a stand-in
    // answers here with none, and nothing leaves this machine.
    if (url.origin === ROOM_ICE_ORIGIN) return fulfill(route, { status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ iceServers: [], ttl: 600 }) });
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
  const popups = [];
  page.on("popup", (p) => popups.push(p));
  const said = [];
  await page.exposeFunction("__said", (t) => void said.push(t));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  await until(() => page.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked"), 20000);

  const youRows = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.map((i) => i.label) ?? []);
  const asksTab = () => page.evaluate(() => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks"); return s ? { card: s.card ? { title: s.card.title, sub: s.card.sub, tag: s.card.tag } : null, items: s.items.map((i) => i.label) } : null; });
  const hud = page.locator("nswp-hud");

  check("the signer's choice is known", JSON.stringify(await page.evaluate(() => window.__nswpTest.signer().vr)) === JSON.stringify(["wallet", "files", "buy", "post", "lists"]), await page.evaluate(() => window.__nswpTest.signer().vr));
  check("You says Use BitLogin inside VR: on", (await youRows()).includes("Use BitLogin inside VR: on"), await youRows());

  // ---- 1. On a flat screen: a careful ask, drawn as BitLogin's question, answered by a real press after the guard.
  // What the tab offers is watched on the page itself, each change with how long after the question was shown: the
  // trial's own round trips take longer than the guard on a busy machine (load 8 to 11, 2026-12-09).
  await page.evaluate(() => {
    window.__seen = [];
    const signer = window.__nswpTest.signer();
    const look = () => {
      const c = signer.confirming;
      const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks");
      if (!c || !s) return;
      window.__seen.push({ after: Date.now() - c.shown, rows: s.items.map((i) => i.id).join() });
      if (Date.now() - c.shown < 600) window.__nswpTest.controls.run("bitlogin-asks-yes");
    };
    window.__seenTimer = setInterval(look, 25);
    window.__saved = signer.saveFile({ name: "notes.txt", type: "text/plain", bytes: new Uint8Array([1, 2, 3]), private: true });
  });
  const shown = await until(asksTab, 5000);
  check("the question comes up on its own tab, BitLogin asks", shown?.card?.tag === "BitLogin asks" && shown.card.title === "Save notes.txt to your files", shown);
  check("with BitLogin's amounts as it read them", shown?.card?.sub === "3 bytes · kept private", shown?.card);
  await until(() => page.evaluate(() => window.__seen.some((x) => x.after >= 1000)), 5000);
  const seen = await page.evaluate(() => (clearInterval(window.__seenTimer), window.__seen));
  check("a yes pressed sooner than 0.9 s isn't taken, and neither answer comes in later or moves", seen.some((x) => x.after < 600) && seen.some((x) => x.after >= 1000) && new Set(seen.map((x) => x.rows)).size === 1, { rows: [...new Set(seen.map((x) => x.rows))], soonest: seen[0]?.after });
  const yes = hud.getByRole("button", { name: "Save it" }).first();
  check("the flat menu is open on it", await until(() => page.evaluate(() => !!window.__nswpTest.hud && document.querySelector("nswp-hud") !== null), 3000), null);
  const visible = await until(() => yes.isVisible(), 5000);
  check("it is there, in the flat menu", !!visible, await asksTab());
  const box = await yes.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const press = await until(() => asked.find((a) => a.t === "confirmed"), 5000);
  check("a real press answers it: the signer hears yes", press?.yes === true, asked);
  check("no sooner than 0.9 s after it put the question", typeof press?.after === "number" && press.after >= 900, press);
  const saved = await until(() => page.evaluate(() => window.__saved), 5000);
  check("and what it then says is what was asked for", saved?.name === "notes.txt" && saved.size === 3, saved);
  check("it says that it is done, and the tab goes by itself", !!(await until(async () => (await asksTab()) === null, 5000)), await asksTab());
  check("no window was opened for any of it", popups.length === 0, popups.map((p) => p.url()));

  // ---- 1b. BitLogin's Allow, on a flat screen: its headings and lines, the account's picture, another account chosen.
  asked.length = 0;
  await page.evaluate(() => { window.__allowed = window.__nswpTest.signer().saveFile({ name: "allow.txt", type: "text/plain", bytes: new Uint8Array([1]), private: true }); });
  const allowing = await until(async () => { const t = await asksTab(); return t?.card?.title === "Allow The Museum?" ? t : null; }, 5000);
  check("an Allow comes up in the same tab, BitLogin's heading and site", allowing?.card?.sub === "https://museum.example · for 30 days", allowing ?? (await asksTab()));
  const want = ["Private", "Sensitive: Read your private messages", "Read", "Read your profile", "Read who you follow", "Paying is allowed only on BitLogin's own page."];
  check("with BitLogin's headings where they change, and the sensitive line marked and first", want.every((w, i) => allowing?.items.indexOf(w) >= 0 && (i === 0 || allowing.items.indexOf(w) > allowing.items.indexOf(want[i - 1]))), allowing?.items);
  check("Allow and Not now, with a row for each account", ["Not now", "As Ada · npub1ada…", "As Ada at work · npub1wrk…"].every((w) => allowing?.items.includes(w)), allowing?.items);
  const face = await until(() => hud.evaluate((h) => { const c = h.shadowRoot?.querySelector(".person .face canvas"); return c ? { w: c.width, h: c.height } : null; }), 5000);
  check("the account's picture as BitLogin sent it is on the card", !!face, face);
  const other = hud.getByRole("button", { name: "As Ada at work · npub1wrk…" }).first();
  const ob = (await until(() => other.isVisible(), 5000)) ? await other.boundingBox() : null;
  if (ob) await page.mouse.click(ob.x + ob.width / 2, ob.y + ob.height / 2);
  const asWork = await until(async () => { const c = await page.evaluate(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks")?.card?.text); return c === "As Ada at work · npub1wrk…" ? c : null; }, 3000);
  check("a real press chooses the other account: the card is it", !!asWork, await page.evaluate(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks")?.card?.text));
  const allowButton = hud.getByRole("button", { name: "Allow", exact: true }).first();
  await until(() => allowButton.isVisible(), 5000);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(shots, "allow-flat.png") });
  const ab = await allowButton.boundingBox();
  if (ab) await page.mouse.click(ab.x + ab.width / 2, ab.y + ab.height / 2);
  const allowed = await until(() => asked.find((a) => a.t === "confirmed"), 5000);
  check("Allow, pressed after the guard, answers as that account by number", allowed?.yes === true && allowed.answer === "allow" && allowed.account === 2 && allowed.after >= 900, allowed ?? asked);
  check("the tab goes by itself once it is answered", !!(await until(async () => (await asksTab()) === null, 5000)), await asksTab());

  // ---- 2. BitLogin says no, and why: said, and its own page offered.
  said.length = 0;
  await page.evaluate(() => window.__nswpTest.signer().buy(`30078:${"cd".repeat(32)}:a-hat`));
  await until(() => said.includes("Do this on BitLogin's own page."), 5000);
  check("BitLogin's words are said where it says no", said.includes("Do this on BitLogin's own page."), said);
  check("and its own page is offered under You", (await youRows()).includes("Open bitlogin.network's own page"), await youRows());

  // ---- 3. In a made-up headset: the same ask stays in VR, and is in the headset's menu.
  const presenting = () => page.evaluate(() => window.__nswpTest.state.xr === "presenting");
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = hud.getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const eb = await enter.boundingBox();
  if (eb) await page.mouse.click(eb.x + eb.width / 2, eb.y + eb.height / 2);
  check("a real press starts a session in the made-up headset", await until(presenting, 30000), await page.evaluate(() => window.__nswpTest.state.xr));
  // Its hands are there a moment after the session: until they are, there is no wrist to wait at, and the menu stands in front.
  await page.waitForTimeout(2000);
  asked.length = 0;
  await page.evaluate(() => { window.__saved2 = window.__nswpTest.signer().saveFile({ name: "photo.png", type: "image/png", bytes: new Uint8Array(2048), private: false }); });
  const inVr = await until(asksTab, 5000);
  check("in the headset, the question is in the menu", inVr?.card?.title === "Save photo.png to your files" && inVr.card.sub === "2 KB · public: anyone with its address can fetch it", inVr);
  await page.waitForTimeout(1200);
  check("and the session goes on: nothing left VR", await presenting(), await page.evaluate(() => window.__nswpTest.state.xr));
  // The menu was away: the question waits at the wrist until it is opened (ui/vr-way.ts), and doesn't come up by itself.
  check("the menu isn't put before their face for it", (await page.evaluate(() => window.__nswpTest.console.open)) === false);
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(1200);
  const placed = await page.evaluate(() => window.__nswpTest.console?.sheet?.whereIs("Save it") ?? null);
  check("the press that says yes is drawn in the headset's menu", Array.isArray(placed), placed);
  await page.evaluate(() => window.__nswpTest.controls.run("bitlogin-asks-no"));
  const no = await until(() => asked.find((a) => a.t === "confirmed"), 5000);
  check("No answers it, at once", no?.yes === false, asked);
  check("and still nothing left VR", await presenting(), await page.evaluate(() => window.__nswpTest.state.xr));
  // An Allow in the headset: Allow and Not now are in its menu, and Not now answers with no account.
  asked.length = 0;
  await page.evaluate(() => { window.__allowed2 = window.__nswpTest.signer().saveFile({ name: "allow.txt", type: "text/plain", bytes: new Uint8Array([1]), private: true }); });
  await until(async () => (await asksTab())?.card?.title === "Allow The Museum?", 5000);
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(1200);
  const both = await page.evaluate(() => [window.__nswpTest.console?.sheet?.whereIs("Allow") ?? null, window.__nswpTest.console?.sheet?.whereIs("Not now") ?? null]);
  check("in the headset, an Allow's Allow and Not now are in the menu", both.every(Array.isArray), both);
  await page.screenshot({ path: join(shots, "allow-headset.png") });
  await page.evaluate(() => window.__nswpTest.controls.run("bitlogin-asks-no"));
  const notNow = await until(() => asked.find((a) => a.t === "confirmed"), 5000);
  check("Not now answers no, as the account it was asked for", notNow?.yes === false && notNow.answer === "no" && notNow.account === 1, notNow ?? asked);

  // ---- 4. The wallet and Files, drawn in the menu.
  const card = (id) => page.evaluate((id) => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === id); return s?.card ? { title: s.card.title, sub: s.card.sub, text: s.card.text, drawn: (() => { const c = s.card.draw?.(); return c ? { w: c.width, h: c.height } : null; })() } : null; }, id);
  const held = await until(async () => { const c = await card("bl-wallet"); return c?.title === "1,200 sats" ? c : null; }, 5000);
  check("the wallet's tab shows what it holds, as BitLogin read it", held?.sub === "1,200 sats at mint.example", held ?? (await card("bl-wallet")));
  await page.evaluate(() => window.__nswpTest.controls.run("wallet-receive", "100"));
  const receiving = await until(async () => { const c = await card("bl-wallet"); return c?.title === "Receive 100 sats" ? c : null; }, 5000);
  check("Receive makes an invoice, waiting for the payment", !!receiving && receiving.sub.startsWith("Waiting for the payment."), receiving ?? (await card("bl-wallet")));
  check("drawn as a code to scan", !!receiving?.drawn && receiving.drawn.w === receiving.drawn.h && receiving.drawn.w > 200, receiving?.drawn);
  // The code itself, read back from the canvas at six pixels a square: its finder in the corner, and a size for that invoice.
  const same = await page.evaluate(async () => {
    const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-wallet");
    const c = s.card.draw();
    const g = c.getContext("2d");
    const px = 6;
    const n = c.width / px - 8;
    const dark = [];
    for (let y = 0; y < n; y++) { const row = []; for (let x = 0; x < n; x++) row.push(g.getImageData((x + 4) * px + 3, (y + 4) * px + 3, 1, 1).data[0] < 128); dark.push(row); }
    return { n, darkCount: dark.flat().filter(Boolean).length, finder: [0, 1, 2, 3, 4, 5, 6].map((x) => (dark[0][x] ? 1 : 0)).join("") };
  });
  check("the code has its finder, and is of a size for that invoice", same.finder === "1111111" && same.n >= 21 && same.darkCount > same.n * 4, same);
  await until(() => said.includes("100 sats arrived in your wallet."), 12000);
  check("the claim brings the sats in, and says so", said.includes("100 sats arrived in your wallet."), said);
  const after = await card("bl-wallet");
  check("and the wallet shows them", after?.title === "1,300 sats", after);
  const filesRows = await page.evaluate(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-files")?.items.map((i) => i.label) ?? []);
  check("the Files tab lists the files", filesRows.includes("notes.txt · 11 bytes · Notes"), filesRows);
  await page.evaluate(() => window.__nswpTest.controls.run("files-0"));
  const opened = await until(async () => { const c = await card("bl-files"); return c?.title === "notes.txt" ? c : null; }, 5000);
  check("one opened is on the card, words as words", opened?.text === "hello world", opened ?? (await card("bl-files")));

  // ---- 5. Turned off from a press: at once, and the signer is told.
  asked.length = 0;
  await page.evaluate(() => window.__nswpTest.controls.run("vr-way"));
  await until(() => asked.find((a) => a.t === "vrOff"), 5000);
  check("Use BitLogin inside VR: on, pressed, tells the signer vrOff", asked.some((a) => a.t === "vrOff"), asked);
  check("and it is off", !(await youRows()).includes("Use BitLogin inside VR: on") && (await page.evaluate(() => window.__nswpTest.signer().vr.length)) === 0, await youRows());
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
