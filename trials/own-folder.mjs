// A site's own folder among its visitor's files (protocol/10-identity.md, "A site's own folder"), both halves together:
// the kit's calls (packages/sdk/src/own-files.ts) against BitLogin's own built pages, frame, worker and window. Each
// site answers with its own headers: BitLogin's from its vercel.json, the Forge's from its build. So the content rules
// are the real ones, which neither half's own tests have for the other.
//
// Sealed: every address there is leads to one server on 127.0.0.1, by the launch's own rule (lib.mjs, `allLeadHere`).
// Made up: the relays, the file server, a page at the Forge's address with the kit's signer and some buttons, and
// throwaway accounts made at the local copy's pages.
//
//   desk   signed in first and asked at Save: a no, a window closed, then a yes; versions, an older one, a full server; taken back
//   phone  asked with the sign-in, and allowed by the phone's one Allow; then two devices from one version
//   vr     in VR no window opens: the way is said, and once it is allowed on the phone, Save saves
//   early  only when named: Save pressed while the sign-in's window is still up, and BitLogin's page 3 s in coming. It
//          needs a BitLogin whose window stops its countdown to closing when the next question loads into it
//
// It needs BitLogin's checkout with `npm run build:demo` done (the packages and the demo), and the Forge's build:
//   npm run -s build -w @nswp/core && node sites/forge/build.mjs
//   BITLOGIN=<checkout> [ONLY=desk,phone,vr,early] node --import tsx trials/own-folder.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { build } from "esbuild";
import { verifyEvent } from "nostr-tools/pure";
import { chromium } from "playwright-core";
import { WebSocketServer } from "ws";
import { ROOT, SHOTS as ALL_SHOTS, siteRules } from "./lib.mjs";

const BL = process.env.BITLOGIN ?? "";
const PAGES = join(BL, "packages", "demo", "dist");
const FORGE_DIST = join(ROOT, "sites", "forge", "dist");
const FILES = "https://files.example";
const FORGE = "https://forge.bitblocks.network";
const ONLY = (process.env.ONLY ?? "desk,phone,vr").split(",");
const missing = [
  !BL || !existsSync(join(PAGES, "connect", "index.html")) ? "BITLOGIN: a BitLogin checkout with `npm run build:demo` done" : "",
  !existsSync(join(FORGE_DIST, "vercel.json")) ? "the Forge's build: node sites/forge/build.mjs" : "",
].filter(Boolean);
if (missing.length) {
  console.error(`own-folder: not run, it needs\n  ${missing.join("\n  ")}`);
  process.exit(2);
}
const SHOTS = join(ALL_SHOTS, "own-folder");
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => {
  console.error("own-folder: gave up after 9 minutes");
  process.exit(2);
}, 9 * 60_000).unref();

const T0 = Date.now();
let failed = 0;
const say = (...x) => console.log(`${String(Math.round((Date.now() - T0) / 1000)).padStart(4)}s`, ...x);
const check = (name, ok, got) => {
  say(ok ? "ok  " : "FAIL", ok ? name : `${name}: ${(JSON.stringify(got) ?? "undefined").slice(0, 600)}`);
  if (!ok) failed++;
};
const until = async (what, ok = Boolean, ms = 30_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await what().catch((e) => String(e));
    if (ok(got) || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};

// ---------------------------------------------------------------- the stand-ins
/** One relay behind every relay address: it keeps the newest of each record, as a real one does. */
const held = new Map(), subs = new Map();
const tagOf = (e, name) => e.tags.find((t) => t[0] === name)?.[1] ?? "";
const slot = (e) => (e.kind === 0 || e.kind === 3 || (e.kind >= 10000 && e.kind < 20000) ? `${e.kind}:${e.pubkey}` : e.kind >= 30000 && e.kind < 40000 ? `${e.kind}:${e.pubkey}:${tagOf(e, "d")}` : e.id);
const fits = (f, e) =>
  (!f.ids || f.ids.includes(e.id)) && (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) &&
  (f.since === undefined || e.created_at >= f.since) && (f.until === undefined || e.created_at <= f.until) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const relay = (ws) => {
  const send = (...m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  subs.set(ws, new Map());
  ws.on("close", () => subs.delete(ws));
  ws.on("message", (raw) => {
    const [t, a, ...rest] = JSON.parse(String(raw));
    if (t === "CLOSE") subs.get(ws)?.delete(a);
    else if (t === "REQ") {
      subs.get(ws)?.set(a, rest);
      const found = new Map();
      for (const f of rest) for (const e of [...held.values()].filter((e) => fits(f, e)).sort((x, y) => y.created_at - x.created_at).slice(0, f.limit ?? Infinity)) found.set(e.id, e);
      for (const e of found.values()) send("EVENT", a, e);
      send("EOSE", a);
    } else if (t === "EVENT") {
      if (!verifyEvent(a)) return send("OK", a.id, false, "invalid: bad signature");
      const old = held.get(slot(a));
      if (!(a.kind >= 20000 && a.kind < 30000) && (!old || a.created_at > old.created_at || (a.created_at === old.created_at && a.id < old.id))) held.set(slot(a), a);
      send("OK", a.id, true, "");
      for (const [other, all] of subs) for (const [id, fs] of all) if (other.readyState === 1 && fs.some((f) => fits(f, a))) other.send(JSON.stringify(["EVENT", id, a]));
    } else if (t === "AUTH") send("OK", a.id, true, "");
  });
};
/** BitLogin's own stand-in of a file server: it checks each permission as a real one does. */
const { startMockBlossom } = await import(join(BL, "packages", "widget", "src", "drive", "mockBlossom.ts"));
const files = await startMockBlossom();
const filesPort = new URL(files.url).port;
Object.assign(files, { url: FILES, answersAs: new URL(FILES).hostname });

/** BitLogin's headers for a path, its content rules among them, as its vercel.json gives them. */
const rules = JSON.parse(readFileSync(join(BL, "vercel.json"), "utf8")).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);
const bitloginRules = (path) => Object.fromEntries(rules.filter(([re]) => re.test(path)).flatMap(([, headers]) => headers.map((h) => [h.key.toLowerCase(), h.value])));
const forgeRules = siteRules(FORGE_DIST);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const script = (await build({ entryPoints: [join(ROOT, "trials", "own-folder-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: ROOT })).outputFiles[0].text;
const page = '<!doctype html><meta charset="utf-8"><title>The Forge, a stand-in</title><body><script type="module" src="/trial.js"></script>';

const scratch = mkdtempSync(join(tmpdir(), "nswp-own-folder-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const [key, cert] = [join(scratch, "key.pem"), join(scratch, "cert.pem")];
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-keyout", key, "-out", cert, "-subj", "/CN=a trial"], { stdio: "ignore" });

/** Asked of an address that is no stand-in here. */
const strange = new Set();
/** How long BitLogin's window page is held back before it is sent, in ms. */
let holdBack = 0;
const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const host = (req.headers.host ?? "").split(":")[0], { pathname } = new URL(req.url, "https://x");
  const give = (status, headers, body) => res.writeHead(status, headers).end(req.method === "HEAD" ? undefined : body);
  if (host === "forge.bitblocks.network") {
    if (pathname === "/") return give(200, { ...forgeRules("/"), "content-type": TYPES[".html"] }, page);
    if (pathname === "/trial.js") return give(200, { ...forgeRules(pathname), "content-type": TYPES[".js"] }, script);
    return give(404, {});
  }
  if (host === "bitlogin.network") {
    const file = normalize(join(PAGES, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    if (!file.startsWith(PAGES) || !extname(file) || !existsSync(file)) return give(404, {});
    const send = () => give(200, { ...bitloginRules(pathname), "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }, readFileSync(file));
    return void (holdBack && pathname === "/connect/" ? setTimeout(send, holdBack) : send());
  }
  const cors = { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-methods": "GET,HEAD,PUT,DELETE,OPTIONS", "access-control-allow-headers": "authorization, content-type, x-sha-256, x-content-length, x-content-type, x-lightning, x-cashu, range" };
  if (host === new URL(FILES).hostname) {
    const on = request({ host: "127.0.0.1", port: filesPort, path: req.url, method: req.method, headers: req.headers }, (r) => (res.writeHead(r.statusCode, { ...r.headers, ...cors }), r.pipe(res)));
    on.on("error", () => res.destroy());
    return void req.pipe(on);
  }
  if (req.method !== "OPTIONS") strange.add(`${req.method} ${host}${pathname.slice(0, 40)}`);
  give(req.method === "OPTIONS" ? 204 : 404, cors);
});
const sockets = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => sockets.handleUpgrade(req, socket, head, relay));
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [`--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, "--no-proxy-server", "--disable-background-networking", "--disable-component-update", "--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks", "--mute-audio"],
});

// ---------------------------------------------------------------- what a person does
const errors = [];
const watched = new WeakSet();
const watch = (p, who) => {
  if (watched.has(p)) return p;
  watched.add(p);
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`${who} console: ${m.text().slice(0, 300)}`));
  return p;
};
const context = () => browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: "block", ignoreHTTPSErrors: true });
const BITLOGIN = "https://bitlogin.network";
/** A browser with a new throwaway account signed in at BitLogin, and its own file server chosen there. */
const person = async () => {
  const ctx = await context(), p = watch(await ctx.newPage(), "bitlogin");
  await p.goto(`${BITLOGIN}/demo.html`);
  const w = p.locator("#bitlogin-widget");
  await w.locator('[data-action="goto-create"]').click({ timeout: 60_000 });
  await w.locator('form[data-form="create-name"] input[name="loginName"]').fill(`trial-${Date.now().toString(36)}`);
  await w.locator('form[data-form="create-name"] button[type="submit"]').click();
  await w.locator("#saved-check").check({ timeout: 60_000 });
  await w.locator('form[data-form="create-credential"] button[type="submit"]').click();
  await w.locator(".phrase-word").first().waitFor({ timeout: 120_000 });
  const words = (await w.locator(".phrase-word").allTextContents()).map((c) => c.replace(/^\s*\d+\.\s*/u, "").trim());
  await w.locator('[data-action="goto-verify-phrase"]').click();
  const inputs = w.locator('form[data-form="verify-phrase"] input');
  for (let i = 0; i < (await inputs.count()); i++) await inputs.nth(i).fill(words[Number((await inputs.nth(i).getAttribute("name")).replace("confirm-", ""))]);
  await w.locator('form[data-form="verify-phrase"] button[type="submit"]').click();
  await w.locator(".pubkey").first().waitFor({ timeout: 120_000 });
  await p.goto(`${BITLOGIN}/connect/#files`, { waitUntil: "domcontentloaded" });
  await p.locator('#files [data-files="servers"]').waitFor({ state: "visible", timeout: 60_000 });
  await p.locator("#files:not(.files-checking)").waitFor({ timeout: 60_000 });
  await p.locator("#files-server").fill(FILES);
  await p.locator('#files-server-form button[type="submit"]').click();
  await p.locator(`#files-mine li[data-server="${FILES}"]`).waitFor({ timeout: 30_000 });
  await p.close();
  return ctx;
};
const site = async (ctx, query, who) => {
  const p = watch(await ctx.newPage(), who);
  await p.goto(`${FORGE}/${query}`);
  await p.waitForFunction(() => window.trial && window.trial.signer.state !== "none", null, { timeout: 60_000 });
  return p;
};
const how = (p) => p.evaluate(() => window.trial.how());
const put = (p, seed, size, more = {}) => p.evaluate((a) => window.trial.put(...a), [seed, size, more]);
const list = (p) => p.evaluate(() => window.trial.list());
const same = (p, file, seed, size) => p.evaluate((a) => window.trial.same(...a), [file, seed, size]);
const signedIn = (h) => h.state === "unlocked" && h.guest !== true;
/** The windows `p` has open. */
const windowsOf = async (ctx, p) => {
  const all = await Promise.all(ctx.pages().map(async (w) => (w !== p && (await w.opener().catch(() => null)) === p ? w : null)));
  return all.filter((w) => w && !w.isClosed());
};
/**
 * BitLogin's window, after a press on `id`: a new one, or the one that is still up. A sign-in's window goes a moment
 * after the page knows who is there, and a press in that moment brings the next question into the same window.
 */
const windowOf = async (ctx, p, id) => {
  const before = await windowsOf(ctx, p);
  await p.click(id);
  const [win] = await until(() => windowsOf(ctx, p), (all) => Array.isArray(all) && all.length > 0);
  if (!win) throw new Error(`no window of BitLogin's after a press on ${id}`);
  if (before.includes(win)) say(`     the press on ${id} came while BitLogin's window was still up: the same window is used`);
  return watch(win, "window");
};
/** That it goes by itself once it has its answer. */
const goes = async (win, after) => check(`${after}: BitLogin's window goes by itself`, (await until(async () => win.isClosed(), Boolean, 15_000)) === true);
const signIn = async (ctx, p, atCard = async () => {}, stays = false) => {
  const win = await windowOf(ctx, p, "#in"), allow = win.locator("#allow-family:visible, #allow:visible").first();
  await allow.waitFor({ timeout: 60_000 });
  await atCard(win);
  await win.waitForTimeout(1200);
  await allow.click();
  const now = await until(() => how(p), signedIn, 60_000);
  // Its window counts down to going from here on: a press in that moment is the part `early`, on purpose.
  if (!stays) await goes(win, "signed in");
  return now;
};
/** Its question about the folder: `yes`, `no`, or its window closed. */
const answer = async (win, press, shot) => {
  await win.locator("#confirm").waitFor({ state: "visible", timeout: 60_000 });
  if (shot) await win.screenshot({ path: join(SHOTS, shot) });
  await win.waitForTimeout(1200);
  if (press === "close") return void (await win.close());
  await win.locator(`#confirm-${press}`).click();
  await goes(win, `the folder's question, ${press}`);
};
/** The person's own page of sites, with the button beside this one. */
const sitesOf = async (ctx) => {
  const p = watch(await ctx.newPage(), "sites");
  await p.goto(`${BITLOGIN}/sites/`);
  const row = p.locator(`#folder-list li[data-site="${FORGE}"]`), back = row.getByRole("button", { name: "Take it back" }), allow = row.getByRole("button", { name: "Allow", exact: true });
  await row.waitFor({ state: "visible", timeout: 60_000 });
  return { takeBack: async () => (await back.click(), await allow.waitFor({ timeout: 60_000 })), allow: async () => (await allow.click(), await back.waitFor({ timeout: 60_000 })) };
};
/** Signed in on `p` with the phone of `phone`, by the code on the headset's page. */
const byPhone = async (phone, headset, p, atAsk) => {
  const hs = await windowOf(headset, p, "#phone"), code = hs.locator("#code").filter({ hasText: /^[0-9A-Z]{4}-[0-9A-Z]{4}$/u });
  await code.waitFor({ timeout: 60_000 });
  const pair = watch(await phone.newPage(), "phone");
  await pair.goto(`${BITLOGIN}/pair/#${((await code.textContent()) ?? "").trim()}`);
  await pair.locator("#step-holding").waitFor({ state: "visible", timeout: 60_000 });
  await pair.waitForTimeout(1000);
  await pair.locator("#holding-yes").click();
  await pair.locator("#step-number").waitFor({ state: "visible", timeout: 60_000 });
  await hs.locator("#number-line").waitFor({ state: "visible", timeout: 30_000 });
  const number = ((await hs.locator("#number").textContent()) ?? "").trim();
  await pair.waitForTimeout(1000);
  await pair.locator("#numbers button", { hasText: number }).click();
  await pair.locator("#step-ask").waitFor({ state: "visible", timeout: 60_000 });
  await atAsk(pair);
  await pair.waitForTimeout(1000);
  if (await pair.locator("#vr-out").isVisible()) await pair.locator("#vr-out").click();
  await pair.locator("#ask-family").click();
  const now = await until(() => how(p), signedIn, 60_000);
  await goes(hs, "signed in by the phone");
  return now;
};

const parts = {
  async desk() {
    const ctx = await person(), p = await site(ctx, "", "desk");
    const h = await signIn(ctx, p, async (win) => check("desk: not asked for yet, so the sign-in says nothing of a folder", !(await win.locator("#own-folder").isVisible())));
    check("desk: signed in, the folder can be had and isn't allowed", signedIn(h) && h.own && h.allowed === false, h);
    const early = await put(p, 1, 900);
    check("desk: a save before the yes is refused, and nothing is sent", early.why === "not-allowed" && files.uploads === 0, early);
    const saidOfSave = () => p.evaluate(() => window.trial.saved);
    await answer(await windowOf(ctx, p, "#save"), "no", "question.png");
    const no = await saidOfSave();
    check('desk: Save, and "Not now": told as their no', no.is === "refused" && no.why === "not-allowed", no);
    await p.click("#save");
    const after = await saidOfSave();
    check("desk: Save again after it: no window in this visit", after.why === "not-allowed" && (await windowsOf(ctx, p)).length === 0, after);
    // The next visit.
    await p.reload();
    await until(() => how(p), (h) => signedIn(h) && h.own, 60_000);
    await answer(await windowOf(ctx, p, "#save"), "close");
    const nobody = await saidOfSave();
    check("desk: Save, and the window closed: nobody answered, and nothing is sent", nobody.why === "unanswered" && files.uploads === 0, nobody);
    await answer(await windowOf(ctx, p, "#save"), "yes");
    const first = await p.evaluate(() => window.trial.saved);
    check("desk: Save again: the question once more, yes, and the same press's save goes on and is kept", first.is === "saved" && first.listed, first);
    check("desk: and it is allowed", (await how(p)).allowed === true, await how(p));
    const second = await put(p, 2, 2000, { base: first.file }), third = await put(p, 3, 3000, { base: second.file, uses: [first.file, second.file] });
    check("desk: two more, each from the one before, with no question", second.is === "saved" && third.is === "saved" && ctx.pages().length === 1, [second, third]);
    const l = await list(p);
    check("desk: the list has the three, and says which is the newest", l.is === "done" && l.versions.length === 3 && l.newest === third.file, l);
    check("desk: with where each came from and what it uses", l.versions?.find((v) => v.file === third.file)?.base === second.file && l.versions.find((v) => v.file === third.file).uses?.length === 2, l);
    check("desk: all three come back whole", (await Promise.all([same(p, first.file, 1, 900), same(p, second.file, 2, 2000), same(p, third.file, 3, 3000)])).every(Boolean));
    const older = await put(p, 4, 700, { base: first.file });
    check("desk: from an older version: newer, with the newest one's id", older.why === "newer" && older.files?.[0] === third.file, older);
    const gone = await put(p, 5, 700, { base: third.file, uses: ["0123456789abcdef"] });
    check("desk: naming a file that isn't there: missing, with its id", gone.why === "missing" && gone.files?.length === 1, gone);
    files.room = [...files.blobs.values()].reduce((n, b) => n + b.bytes.length, 0) + 3000;
    const full = await put(p, 6, 40_000, { base: third.file });
    check("desk: a full server: full, with the room there is", full.why === "full" && full.room?.of === files.room, full);
    files.room = null;
    check("desk: and nothing listed has gone", (await list(p)).versions?.length === 3, await list(p));
    const later = await put(p, 6, 40_000, { base: third.file });
    check("desk: room again: the same bytes are kept", later.is === "saved" && later.listed, later);
    await (await sitesOf(ctx)).takeBack();
    const t = Date.now(), ended = await until(() => put(p, 7, 300, { base: later.file }), (r) => r.why === "not-allowed", 60_000);
    check(`desk: taken back on the person's page of sites: not-allowed (${Math.round((Date.now() - t) / 1000)} s after)`, ended.why === "not-allowed", ended);
    check("desk: and the page knows", (await how(p)).allowed === false, await how(p));
    await ctx.close();
  },
  async phone() {
    const phone = await person(), headset = await context(), p = await site(headset, "?own", "headset");
    const h = await byPhone(phone, headset, p, async (pair) => {
      check("phone: its one Allow names the folder", await pair.locator("#ask-folder").isVisible());
      await pair.screenshot({ path: join(SHOTS, "phone.png"), fullPage: true });
    });
    check("phone: signed in by it", signedIn(h), h);
    const yes = await until(() => how(p), (h) => h.allowed === true, 95_000);
    check("phone: and allowed, with nothing more pressed", yes.allowed === true, yes);
    const desk = await site(phone, "?own", "desk");
    if (!signedIn(await until(() => how(desk), signedIn, 15_000))) await signIn(phone, desk);
    const d = await until(() => how(desk), (h) => h.allowed === true, 30_000);
    check("phone: the same person elsewhere is allowed too", d.allowed === true, d);
    const one = await put(p, 1, 3000);
    check("phone: the headset saves", one.is === "saved" && one.listed, one);
    const l = await until(() => list(desk), (l) => l.newest === one.file);
    check("phone: the other device finds it as the newest, and opens it", l.newest === one.file && (await same(desk, one.file, 1, 3000)), l);
    const two = await put(desk, 2, 3100, { base: one.file }), three = await put(p, 3, 3200, { base: one.file });
    check("phone: it saves from that one", two.is === "saved", two);
    check("phone: the headset, still at the first: newer, with the other's id", three.why === "newer" && three.files?.[0] === two.file, three);
    await Promise.all([phone.close(), headset.close()]);
  },
  async vr() {
    const phone = await person(), headset = await context(), p = await site(headset, "", "headset");
    const h = await byPhone(phone, headset, p, async (pair) => check("vr: not asked for yet: the phone's Allow says nothing of it", !(await pair.locator("#ask-folder").isVisible())));
    check("vr: signed in by the phone", signedIn(h), h);
    await p.evaluate(() => window.trial.vr(true));
    let opened = 0;
    headset.on("page", () => opened++);
    const no = await put(p, 1, 3000, { ask: true });
    check("vr: Save opens no window, and says the way", no.why === "in-headset" && /phone/.test(no.words ?? "") && !opened && headset.pages().length === 1, no);
    await (await sitesOf(phone)).allow();
    const saved = await until(() => put(p, 1, 3000, { ask: true }), (r) => r.is === "saved", 60_000);
    check("vr: allowed on the phone, Save saves, and still no window", saved.is === "saved" && !opened && headset.pages().length === 1, saved);
    check("vr: and it reads back whole", !!saved.file && (await same(p, saved.file, 1, 3000)));
    await Promise.all([phone.close(), headset.close()]);
  },
  async early() {
    const ctx = await person(), p = await site(ctx, "", "early");
    const h = await signIn(ctx, p, undefined, true), up = await windowsOf(ctx, p);
    holdBack = 3000;
    const win = await windowOf(ctx, p, "#save");
    // Not the question's fault, and nothing said about it: the window had gone, and this is the usual case.
    check("early: signed in, and Save pressed while the sign-in's window was still up", signedIn(h) && up.includes(win), { h, up: up.length });
    const asked = await win.locator("#confirm").waitFor({ state: "visible", timeout: 20_000 }).then(() => true, (e) => String(e).split("\n")[0]);
    check("early: the question comes in it, and isn't taken away with the sign-in's end", asked === true, asked);
    holdBack = 0;
    if (asked === true) {
      // Past the longest the sign-in's own window would have stayed.
      await win.waitForTimeout(5000);
      await answer(win, "yes", "early.png");
    }
    const saved = await p.evaluate(() => window.trial.saved);
    check("early: and the press goes on to the save", saved.is === "saved" && saved.listed, saved);
    await ctx.close();
  },
};
try {
  for (const name of ONLY) {
    if (!parts[name]) throw new Error(`no part "${name}"`);
    files.uploads = 0;
    await parts[name]();
  }
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e));
  let n = 0;
  for (const c of browser.contexts()) for (const q of c.pages()) {
    say("     open:", q.url());
    await q.screenshot({ path: join(SHOTS, `end-${++n}.png`) }).catch(() => {});
  }
}
check("no page errors, and no content rule in the way", !errors.length, errors);
check("no file went to another server", ![...strange].some((s) => s.startsWith("PUT ")), [...strange]);
if (failed) say("the file server was asked:", files.requests.slice(-8).join(" | "));
if (strange.size) say("asked of no stand-in:", [...strange].join(", "));
console.log(failed ? `own-folder: ${failed} FAILED` : "own-folder: all passed");
await browser.close();
sockets.clients.forEach((c) => c.terminate());
server.closeAllConnections();
server.close();
await files.close();
process.exit(failed ? 1 : 0);
