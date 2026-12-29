// BitLogin's own built pages, frame, worker and window on this machine, for trials of a site beside them: own-folder.mjs with a
// page of its own, forge-by-itself.mjs with the Forge. Each site answers with its own headers, so the content rules are the
// real ones.
//
// Sealed: every address there is leads to one server on 127.0.0.1, by the launch's own rule (lib.mjs, `allLeadHere`).
// Made up: the relays, the file server, and throwaway accounts made at the local copy's pages.
//
// It needs BitLogin's checkout with `npm run build:demo` done: BITLOGIN=<checkout>.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { verifyEvent } from "nostr-tools/pure";
import { chromium } from "playwright-core";
import { WebSocketServer } from "ws";

const BL = process.env.BITLOGIN ?? "";
const PAGES = join(BL, "packages", "demo", "dist");
export const FILES = "https://files.example";
export const FORGE = "https://forge.bitblocks.network";
/** The same site at an address that may have no folder of its own. */
export const ELSEWHERE = "https://forge.example";
/** What is missing of it, in words, or nothing. */
export const missing = !BL || !existsSync(join(PAGES, "connect", "index.html")) ? "BITLOGIN: a BitLogin checkout with `npm run build:demo` done" : "";
if (missing) {
  console.error(`not run, it needs\n  ${missing}`);
  process.exit(2);
}

const T0 = Date.now();
/** How many checks failed. */
export const failures = () => failed;
let failed = 0;
export const say = (...x) => console.log(`${String(Math.round((Date.now() - T0) / 1000)).padStart(4)}s`, ...x);
export const check = (name, ok, got) => {
  say(ok ? "ok  " : "FAIL", ok ? name : `${name}: ${(JSON.stringify(got) ?? "undefined").slice(0, 600)}`);
  if (!ok) failed++;
};
export const until = async (what, ok = Boolean, ms = 30_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(what).catch((e) => String(e));
    if (ok(got) || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};

// ---------------------------------------------------------------- the stand-ins
/** One relay behind every relay address: it keeps the newest of each record, as a real one does. */
export const held = new Map();
const subs = new Map();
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
export const files = await startMockBlossom();
const filesPort = new URL(files.url).port;
Object.assign(files, { url: FILES, answersAs: new URL(FILES).hostname });

/** BitLogin's headers for a path, its content rules among them, as its vercel.json gives them. */
const rules = JSON.parse(readFileSync(join(BL, "vercel.json"), "utf8")).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);
const bitloginRules = (path) => Object.fromEntries(rules.filter(([re]) => re.test(path)).flatMap(([, headers]) => headers.map((h) => [h.key.toLowerCase(), h.value])));

export const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const scratch = mkdtempSync(join(tmpdir(), "nswp-own-folder-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const [key, cert] = [join(scratch, "key.pem"), join(scratch, "cert.pem")];
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-keyout", key, "-out", cert, "-subj", "/CN=a trial"], { stdio: "ignore" });

/** Asked of an address that is no stand-in here. */
export const strange = new Set();
/** How long BitLogin's window page is held back before it is sent, in ms. */
let holdBack = 0;
export const holdWindow = (ms) => { holdBack = ms; };
/** Asked before each request to the file server goes on: it may take its time, or never end. */
let onFile = async () => {};
export const beforeFile = (f) => { onFile = f ?? (async () => {}); };
/** What the site's own address gives: `(pathname) => ({ status, headers, body })`. */
let site = () => ({ status: 404, headers: {} });
export const serveSite = (f) => { site = f; };
const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const host = (req.headers.host ?? "").split(":")[0], { pathname } = new URL(req.url, "https://x");
  const give = (status, headers, body) => res.writeHead(status, headers).end(req.method === "HEAD" ? undefined : body);
  if (host === new URL(FORGE).hostname || host === new URL(ELSEWHERE).hostname) {
    const { status, headers, body } = site(pathname);
    return give(status, headers, body);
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
    return void onFile(req).then(() => req.pipe(on), () => (on.destroy(), res.destroy()));
  }
  if (req.method !== "OPTIONS") strange.add(`${req.method} ${host}${pathname.slice(0, 40)}`);
  give(req.method === "OPTIONS" ? 204 : 404, cors);
});
const sockets = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => sockets.handleUpgrade(req, socket, head, relay));
await new Promise((r) => server.listen(0, "127.0.0.1", r));

export const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [`--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, "--no-proxy-server", "--disable-background-networking", "--disable-component-update", "--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks", "--mute-audio"],
});

// ---------------------------------------------------------------- what a person does
export const errors = [];
const watched = new WeakSet();
export const watch = (p, who) => {
  if (watched.has(p)) return p;
  watched.add(p);
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`${who} console: ${m.text().slice(0, 300)}`));
  return p;
};
export const context = () => browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: "block", ignoreHTTPSErrors: true });
export const BITLOGIN = "https://bitlogin.network";
/** A browser with a new throwaway account signed in at BitLogin, and its own file server chosen there. */
export const person = async () => {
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
/** The windows `p` has open. */
export const windowsOf = async (ctx, p) => {
  const all = await Promise.all(ctx.pages().map(async (w) => (w !== p && (await w.opener().catch(() => null)) === p ? w : null)));
  return all.filter((w) => w && !w.isClosed());
};
/**
 * BitLogin's window, after a press: on this selector, or whatever `press` does: a new one, or the one that is still up. A sign-in's window goes a moment
 * after the page knows who is there, and a press in that moment brings the next question into the same window.
 */
export const windowOf = async (ctx, p, press) => {
  const before = await windowsOf(ctx, p);
  await (typeof press === "string" ? p.click(press) : press());
  const [win] = await until(() => windowsOf(ctx, p), (all) => Array.isArray(all) && all.length > 0);
  if (!win) throw new Error(`no window of BitLogin's after ${typeof press === "string" ? `a press on ${press}` : "the press"}`);
  if (before.includes(win)) say(`     the press came while BitLogin's window was still up: the same window is used`);
  return watch(win, "window");
};
/** That it goes by itself once it has its answer. */
export const goes = async (win, after) => check(`${after}: BitLogin's window goes by itself`, (await until(async () => win.isClosed(), Boolean, 15_000)) === true);/** Its question about the folder: `yes`, `no`, or its window closed. */
export const answer = async (win, press, shot) => {
  await win.locator("#confirm").waitFor({ state: "visible", timeout: 60_000 });
  if (shot) await win.screenshot({ path: shot });
  await win.waitForTimeout(1200);
  if (press === "close") return void (await win.close());
  await win.locator(`#confirm-${press}`).click();
  await goes(win, `the folder's question, ${press}`);
};/** The person's own page of sites, with the button beside this one. */
export const sitesOf = async (ctx) => {
  const p = watch(await ctx.newPage(), "sites");
  await p.goto(`${BITLOGIN}/sites/`);
  const row = p.locator(`#folder-list li[data-site="${FORGE}"]`), back = row.getByRole("button", { name: "Take it back" }), allow = row.getByRole("button", { name: "Allow", exact: true });
  await row.waitFor({ state: "visible", timeout: 60_000 });
  return { takeBack: async () => (await back.click(), await allow.waitFor({ timeout: 60_000 })), allow: async () => (await allow.click(), await back.waitFor({ timeout: 60_000 })) };
};/** Signed in on `p` with the phone of `phone`, by the code on the headset's page. */
export const byPhone = async (phone, headset, p, atAsk, press = "#phone", done = async () => {}) => {
  const hs = await windowOf(headset, p, press), code = hs.locator("#code").filter({ hasText: /^[0-9A-Z]{4}-[0-9A-Z]{4}$/u });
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
  const now = await done();
  await goes(hs, "signed in by the phone");
  return now;
};
/** Ends it all. */
export const close = async () => {
  await browser.close();
  sockets.clients.forEach((c) => c.terminate());
  server.closeAllConnections();
  server.close();
  await files.close();
};
