// The Sessions tab, for real (docs/backlog/build-from-inside-a-world.md, part 3). Sealed: every host but 127.0.0.1 is
// refused, and bitlogin.network is answered from a local build of BitLogin (never the live site). Real: this
// checkout's Gallery and Grove (built first, below), served by scripts/serve-local.mjs with --https --sessions-relay;
// nswp-agents' relay.mjs, and its server.mjs as two Claude Code sessions (driven over
// stdio as Claude Code drives it), both under nswp-agents' own seal.mjs; BitLogin's own pages, frame and window. Made
// up: three stand-in relays for BitLogin's account records, and every key (a throwaway BitLogin account made at the
// local copy's own pages, session keys in a scratch folder made for the run). Nothing is published anywhere. Pictures
// in SHOTS/sessions-real, never committed.
//
// It needs two things this repository doesn't have, named by path:
//   SESSIONS_BITLOGIN  a BitLogin checkout with `npm run build:demo` done (its vercel.json and packages/demo/dist)
//   SESSIONS_AGENTS    a folder holding nswp-agents' sessions-channel/relay.mjs, server.mjs and seal.mjs
// BLOCK_3PC=1 runs it with third-party cookies blocked (--test-third-party-cookie-phaseout).
// Core is built before the sites (build-sites imports packages/core/dist):
//   npm run -s build -w @nswp/core && node scripts/build-sites.mjs gallery grove
//   SESSIONS_BITLOGIN=… SESSIONS_AGENTS=… node trials/sessions-real.mjs
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { WebSocketServer } from "ws";
import { verifyEvent } from "nostr-tools/pure";

const { SEALED, fulfill, ROOT: NSWP, SHOTS: ALL_SHOTS } = await import("./lib.mjs");
const BL = process.env.SESSIONS_BITLOGIN;
const AGENTS_FROM = process.env.SESSIONS_AGENTS;
const missing = [
  !BL || !existsSync(join(BL, "vercel.json")) || !existsSync(join(BL, "packages", "demo", "dist", "connect", "index.html")) ? "SESSIONS_BITLOGIN: a BitLogin checkout with `npm run build:demo` done" : null,
  ...["relay.mjs", "server.mjs", "seal.mjs"].map((f) => (!AGENTS_FROM || !existsSync(join(AGENTS_FROM, f)) ? `SESSIONS_AGENTS: a folder with nswp-agents' sessions-channel/${f}` : null)),
  ...["gallery", "grove"].map((s) => (!existsSync(join(NSWP, "sites", s, "dist", "index.html")) ? `sites/${s}/dist: npm run -s build -w @nswp/core && node scripts/build-sites.mjs gallery grove` : null)),
].filter(Boolean);
if (missing.length) {
  console.error(`sessions-real: not run, it needs\n  ${[...new Set(missing)].join("\n  ")}`);
  process.exit(2);
}
const BL_DIST = join(BL, "packages", "demo", "dist");
// A scratch folder for this run: the agents' files beside this checkout's node_modules, the session keys, a home for
// serve-local's certificate (never the owner's), and the folder the two sessions work in.
const SCRATCH = mkdtempSync(join(tmpdir(), "nswp-sessions-real-"));
const AGENTS = join(SCRATCH, "agents");
const KEYS = join(SCRATCH, "keys");
const FOLDER = join(SCRATCH, "folder");
const SHOTS = join(ALL_SHOTS, "sessions-real");
for (const d of [AGENTS, KEYS, FOLDER, join(SCRATCH, "home"), SHOTS]) mkdirSync(d, { recursive: true });
chmodSync(KEYS, 0o700);
chmodSync(join(SCRATCH, "home"), 0o700);
for (const f of ["relay.mjs", "server.mjs", "seal.mjs"]) copyFileSync(join(AGENTS_FROM, f), join(AGENTS, f));
symlinkSync(join(NSWP, "node_modules"), join(AGENTS, "node_modules"));
// The sessions say the branch they are on: a fresh repository of its own, on a branch named here.
const git = (...a) => execFileSync("git", a, { cwd: FOLDER, stdio: "ignore" });
git("init", "-q", "-b", "make-it-blue");
git("-c", "user.name=trial", "-c", "user.email=trial@invalid", "commit", "-q", "--allow-empty", "-m", "start");
console.log(`(scratch folder ${SCRATCH})`);
const BITLOGIN = "https://bitlogin.network";
const RP = 5429; // relay.mjs, plain ws on loopback
const FIRST = 5431; // serve-local's first port

const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const children = [];
const stopAll = () => {
  for (const c of children) if (c.exitCode === null) c.kill("SIGTERM");
};
process.on("exit", stopAll);
// The run's throwaway keys and folders go with it; KEEP=1 leaves them, to look at.
process.on("exit", () => process.env.KEEP || rmSync(SCRATCH, { recursive: true, force: true }));
setTimeout(() => {
  console.error("sessions-real: gave up after 9 minutes");
  stopAll();
  process.exit(2);
}, 9 * 60_000).unref();

const T0 = Date.now();
const mark = (n) => console.log(`(${((Date.now() - T0) / 1000).toFixed(1)} s: ${n})`);
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${JSON.stringify(got ?? null).slice(0, 400)}`}`);
};
const until = async (what, fn, ms = 30_000, every = 200) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) return null;
    await new Promise((r) => setTimeout(r, every));
  }
};

// ---------------------------------------------------------------- stand-in relays for BitLogin's account records
const keyOf = (e) =>
  e.kind === 0 || e.kind === 3 || (e.kind >= 10000 && e.kind < 20000)
    ? `${e.kind}:${e.pubkey}`
    : e.kind >= 30000 && e.kind < 40000
      ? `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")?.[1] ?? ""}`
      : e.id;
const matches = (f, e) =>
  (!f.ids || f.ids.includes(e.id)) &&
  (!f.kinds || f.kinds.includes(e.kind)) &&
  (!f.authors || f.authors.includes(e.pubkey)) &&
  (f.since === undefined || e.created_at >= f.since) &&
  (f.until === undefined || e.created_at <= f.until) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || !Array.isArray(v) || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
async function standInRelay() {
  const events = new Map();
  const subs = new Map();
  const wss = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await new Promise((r) => wss.on("listening", r));
  wss.on("connection", (s) => {
    const mine = new Map();
    subs.set(s, mine);
    s.on("close", () => subs.delete(s));
    s.on("message", (raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!Array.isArray(m)) return;
      if (m[0] === "EVENT") {
        const e = m[1];
        if (!e || !verifyEvent(e)) return s.send(JSON.stringify(["OK", e?.id ?? "", false, "invalid: bad signature"]));
        const k = keyOf(e);
        const old = events.get(k);
        if (!old || e.created_at > old.created_at || (e.created_at === old.created_at && e.id < old.id)) events.set(k, e);
        s.send(JSON.stringify(["OK", e.id, true, ""]));
        for (const [o, ss] of subs) for (const [id, fs] of ss) if (fs.some((f) => matches(f, e))) o.send(JSON.stringify(["EVENT", id, e]));
      } else if (m[0] === "REQ") {
        const fs = m.slice(2).filter((f) => f && typeof f === "object");
        mine.set(m[1], fs);
        const all = [...events.values()].sort((a, b) => b.created_at - a.created_at);
        const sent = new Set();
        for (const f of fs) {
          let r = all.filter((e) => matches(f, e));
          if (typeof f.limit === "number") r = r.slice(0, f.limit);
          for (const e of r) if (!sent.has(e.id)) sent.add(e.id), s.send(JSON.stringify(["EVENT", m[1], e]));
        }
        s.send(JSON.stringify(["EOSE", m[1]]));
      } else if (m[0] === "CLOSE") mine.delete(m[1]);
    });
  });
  return { url: `ws://127.0.0.1:${wss.address().port}`, close: () => (wss.clients.forEach((c) => c.terminate()), wss.close()) };
}
const vault = [await standInRelay(), await standInRelay(), await standInRelay()];
const RELAYS = vault.map((r) => r.url).join(",");

// ---------------------------------------------------------------- BitLogin, from the local build, with its live headers
const vercel = JSON.parse(readFileSync(join(BL, "vercel.json"), "utf8"));
function underSource(source, path) {
  if (!source.includes("(")) return path === source;
  const open = source.indexOf("(");
  const prefix = source.slice(0, open);
  const rest = source.slice(open);
  if (!path.startsWith(prefix)) return false;
  if (rest === "(.*)") return true;
  if (!rest.startsWith("((?!") || !rest.endsWith(").*)")) throw new Error(`a header rule not read here: ${source}`);
  const except = rest.slice(4, -4).split("|");
  return !except.some((name) => path.slice(prefix.length).startsWith(name));
}
/** Every header but the Content-Security-Policy, as BitLogin's own e2e serves them: its CSP allows wss: relays only. */
const blHeaders = (path) => {
  const out = {};
  for (const rule of vercel.headers) if (underSource(rule.source, path)) for (const h of rule.headers) out[h.key.toLowerCase()] = h.value;
  delete out["content-security-policy"];
  return out;
};
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const blServed = [];
function bitlogin(route, url) {
  const relative = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  const file = normalize(join(BL_DIST, relative));
  if (!file.startsWith(BL_DIST) || !existsSync(file)) return fulfill(route, { status: 404, body: "not here" });
  blServed.push(url.pathname);
  let body = readFileSync(file);
  if (["/connect/index.html", "/connect/panel/index.html", "/signer/index.html"].includes(relative)) body = body.toString("utf8").replace('<html lang="en">', `<html lang="en" data-vault-relays="${RELAYS}" data-discovery-relays="${RELAYS}">`);
  if (relative === "/demo.html") body = body.toString("utf8").replace('<bitlogin-auth id="bitlogin-widget">', `<bitlogin-auth id="bitlogin-widget" vault-relays="${RELAYS}" discovery-relays="${RELAYS}">`);
  return fulfill(route, { status: 200, headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store", ...blHeaders(url.pathname) }, body });
}

// ---------------------------------------------------------------- the dev server, carrying the Sessions relay
const run = (name, args, opts) => {
  const c = spawn(process.execPath, args, { stdio: ["pipe", "pipe", "pipe"], ...opts });
  c.said = "";
  c.stdout.setEncoding("utf8");
  c.stderr.setEncoding("utf8");
  c.stderr.on("data", (d) => (c.said += d));
  children.push(c);
  c.on("exit", (code) => console.log(`(${name} pid ${c.pid} ended, ${code})`));
  console.log(`(${name} started, pid ${c.pid})`);
  return c;
};
// --https without --lan: on loopback only, one port each, with a certificate made in a scratch home (never the owner's).
const serve = run("serve-local", [join(NSWP, "scripts", "serve-local.mjs"), "--https", "--sessions-relay", `ws://127.0.0.1:${RP}`], { cwd: NSWP, env: { ...process.env, HOME: join(SCRATCH, "home"), PORT: String(FIRST) } });
let served = "";
serve.stdout.on("data", (d) => (served += d));
await until("serve-local", () => /The Sessions relay at/.test(served), 30_000);
const portOf = (site) => Number(new RegExp(`\\n\\s+${site}\\s+http://localhost:(\\d+)/`).exec(served)?.[1] ?? 0);
const GP = portOf("The Gallery");
const GROVE = portOf("The Grove");
check("the dev server serves the Gallery and the Grove, and carries the relay", GP > 0 && GROVE > 0, served.slice(0, 600));
const WORLD = `https://127.0.0.1:${GP}`;
const RELAY = `wss://127.0.0.1:${GP}/sessions-relay`;
console.log(`(world ${WORLD}, relay carried at ${RELAY})`);

// ---------------------------------------------------------------- the browser, sealed
const browser = await pw.chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...SEALED("127.0.0.1").filter((a) => !a.startsWith("--disable-features")), "--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks", ...(process.env.BLOCK_3PC ? ["--test-third-party-cookie-phaseout"] : [])],
});
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
const refused = new Set();
await ctx.route("**/*", (route) => {
  const url = new URL(route.request().url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin === BITLOGIN) return bitlogin(route, url);
  if (url.hostname === "127.0.0.1") return route.continue();
  refused.add(url.host);
  return route.abort();
});
const errors = [];
const consoleLines = [];
const watch = (p, who) => {
  p.on("console", (m) => consoleLines.push(`${who} [${m.location()?.url ?? ""}] ${m.type()}: ${m.text().slice(0, 300)}`));
  p.on("pageerror", (e) => errors.push(`${who}: ${String(e).slice(0, 300)}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|net::ERR_/.test(m.text()) && errors.push(`${who} console: ${m.text().slice(0, 300)}`));
};

const allowIn = async (p) => {
  watch(p, "window");
  await p.locator("#allow").waitFor({ state: "visible", timeout: 30_000 }).catch(async (e) => {
    await p.screenshot({ path: join(SHOTS, "x-window.png") }).catch(() => {});
    console.log(`(window at ${p.url()}): ${(await p.evaluate(() => document.body.innerText).catch(() => "")).replace(/\s+/g, " ").slice(0, 1200)}`);
    console.log(`(a hello of our own, from the window: ${JSON.stringify(await p.evaluate(() => new Promise((r) => { const got = []; addEventListener("message", (e) => got.push({ origin: e.origin, data: e.data })); for (let i = 0; i < window.opener.frames.length; i++) window.opener.frames[i].postMessage({ nswp: "nswp-handoff", v: 1, t: "hello", nonce: "a1b2c3d4e5f60718293a4b5c" }, location.origin); setTimeout(() => r(got), 8000); }))).slice(0, 800)})`);
    console.log(`(console lines: ${JSON.stringify(consoleLines.slice(-40)).slice(0, 3000)})`);
    console.log(`(window's opener: ${JSON.stringify(await p.evaluate(() => { try { return [!!window.opener, window.opener?.frames.length]; } catch (e) { return String(e); } }))})`);
    for (const pg of ctx.pages()) for (const f of pg.frames()) if (f.url().startsWith(`${BITLOGIN}/signer/`)) {
      console.log(`(a worker in the signer frame: ${await f.evaluate(async () => { try { const w = new Worker("/vendor/bitlogin/cryptoWorker.js", { type: "module" }); return await new Promise((r) => { w.onerror = (e) => r("error " + (e.message || "(no message)")); setTimeout(() => r("no error in 2 s"), 2000); }); } catch (e) { return String(e); } })})`);
      console.log(`(the frame's storage: ${await f.evaluate(async () => { try { return JSON.stringify({ hasAccess: await document.hasStorageAccess?.(), ls: Object.keys(localStorage).length }); } catch (e) { return String(e); } })})`);
    }
    throw e;
  });
  await p.waitForTimeout(1000);
  const box = await p.locator("#allow").boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
try {
  // ---- A throwaway BitLogin account, made at BitLogin's demo (its own e2e's steps).
  const page = await ctx.newPage();
  watch(page, "bitlogin");
  await page.goto(`${BITLOGIN}/demo.html`, { waitUntil: "domcontentloaded" });
  const demo = page.locator("#bitlogin-widget");
  await demo.locator('[data-action="goto-create"]').click({ timeout: 60_000 });
  await demo.locator('form[data-form="create-name"] input[name="loginName"]').fill(`sessions-${Date.now().toString(36)}`);
  await demo.locator('form[data-form="create-name"] button[type="submit"]').click();
  await demo.locator("#credential-box").waitFor({ timeout: 60_000 });
  await demo.locator("#saved-check").check();
  await demo.locator('form[data-form="create-credential"] button[type="submit"]').click();
  await demo.locator(".phrase-word").first().waitFor({ timeout: 120_000 });
  const words = (await demo.locator(".phrase-word").allTextContents()).map((c) => c.replace(/^\s*\d+\.\s*/u, "").trim());
  await demo.locator('[data-action="goto-verify-phrase"]').click();
  const inputs = demo.locator('form[data-form="verify-phrase"] input');
  for (let i = 0; i < (await inputs.count()); i++) await inputs.nth(i).fill(words[Number((await inputs.nth(i).getAttribute("name")).replace("confirm-", ""))]);
  await demo.locator('form[data-form="verify-phrase"] button[type="submit"]').click();
  await demo.locator(".pubkey").first().waitFor({ timeout: 120_000 });
  check("a throwaway account is made at BitLogin's own (local) pages", true);

  // ---- BitLogin's account page: the sessions relay is the dev server's own address.
  await page.goto(`${BITLOGIN}/connect/`, { waitUntil: "domcontentloaded" });
  await page.locator("#account-slot bitlogin-auth .pubkey").first().waitFor({ timeout: 60_000 });
  await page.locator("#sessions-relay").waitFor({ state: "visible", timeout: 60_000 });
  await page.locator("#sessions-relay-url").fill(RELAY);
  await page.locator("#sessions-relay-set").click();
  await page.locator("#sessions-relay-said", { hasText: "Saved" }).waitFor({ timeout: 30_000 });
  const now = await page.locator("#sessions-relay-now").textContent();
  check("BitLogin's account page keeps the relay at the world's own address", now.includes(`On, for ${RELAY}.`), now);
  await page.screenshot({ path: join(SHOTS, "1-bitlogin-account-page.png") });

  // ---- The world, at the dev server's https address: signed in with the window's Allow, pressed with the mouse.
  const world = await ctx.newPage();
  watch(world, "gallery");
  await world.goto(`${WORLD}/`, { timeout: 60_000 });
  await until("world ready", () => world.evaluate(() => window.__nswpTest?.state?.ready === true && !!document.querySelector("nswp-hud")).catch(() => false), 90_000);
  const sections = () => world.evaluate(() => window.__nswpTest.controls.view().sections.map((s) => ({ id: s.id, note: s.note, items: s.items.map((i) => ({ id: i.id, label: i.label })) })));
  const sessionsTab = async () => (await sections()).find((s) => s.id === "sessions") ?? null;
  const before = await until("tab", sessionsTab, 20_000);
  check("signed out, the world has the Sessions tab, and it says to sign in", !!before && before.items[0]?.id === "sessions-sign-in", before);

  const rowAt = (re) =>
    world.evaluate((src) => {
      const re = new RegExp(src);
      const row = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".rows button")].find((b) => re.test(b.textContent));
      if (!row) return null;
      row.scrollIntoView({ block: "center" });
      const r = row.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }, re.source);
  const locked = await until("signer locked", () => world.evaluate(() => window.__nswpTest.signer?.()?.state === "locked"), 30_000, 300);
  check("BitLogin's frame in the world answers, nobody signed in", !!locked, await world.evaluate(() => window.__nswpTest.signer?.()?.state ?? null));
  await world.evaluate(() => window.__nswpTest.hud.setOpen(true, "sessions"));
  await world.waitForTimeout(600);
  const signAt = await rowAt(/Sign in/);
  const popupCame = ctx.waitForEvent("page", { timeout: 20_000 });
  if (signAt) await world.mouse.click(signAt[0], signAt[1]);
  const popup = await popupCame.catch(() => null);
  check("one press of the tab's Sign in opens BitLogin's window", !!popup, { signAt });
  if (popup) await allowIn(popup);
  const me = await until("signed in", () => world.evaluate(() => { const s = window.__nswpTest.signer?.(); return s?.state === "unlocked" ? s.pubkey ?? true : null; }), 30_000);
  check("Allow, pressed: the world is signed in", typeof me === "string" && /^[0-9a-f]{64}$/.test(me), me);
  // relay.mjs isn't running yet (its owner is this account, known only now): the tab can't reach it, and says so.
  const early = await until("not yet", async () => { const t = await sessionsTab(); return t && t.items[0]?.id !== "sessions-sign-in" ? t : null; }, 20_000, 500);
  console.log(`(before relay.mjs runs, the tab says: ${early?.note})`);

  // ---- relay.mjs from nswp-agents main, under its own seal: the owner is this throwaway account.
  const relay = run("relay.mjs", ["--import", join(AGENTS, "seal.mjs"), join(AGENTS, "relay.mjs"), "--port", String(RP)], {
    cwd: AGENTS,
    // Every served site's address, as the dev server prints them for the owner: BitLogin is what keeps the relay to one.
    env: { ...process.env, NSWP_RELAY_OWNERS: me, NSWP_RELAY_SESSIONS: KEYS, NSWP_RELAY_ORIGINS: `${WORLD},https://127.0.0.1:${GROVE}`, NSWP_RELAY_URLS: `${RELAY},wss://127.0.0.1:${GROVE}/sessions-relay` },
  });
  let relaySaid = "";
  relay.stdout.on("data", (d) => (relaySaid += d));
  await until("relay up", () => /relay on/.test(relaySaid), 15_000);
  // The tab tries again on its own (its backoff); a press of "Try again" if it is offered.
  const tabReady = await until(
    "tab ready",
    async () => {
      const t = await sessionsTab();
      if (t?.items.some((i) => i.id === "sessions-again")) await world.evaluate(() => window.__nswpTest.controls.run("sessions-again"));
      return t && /No session has said/.test(t.note) ? t : null;
    },
    60_000,
    1000,
  );
  check("the tab signs in to relay.mjs through the dev server, by BitLogin's frame", !!tabReady, await sessionsTab());

  // ---- Two sessions: nswp-agents' server.mjs, as Claude Code starts it, with scratch keys.
  const session = (name) => {
    const c = run(`server.mjs ${name}`, ["--import", join(AGENTS, "seal.mjs"), join(AGENTS, "server.mjs")], {
      cwd: FOLDER,
      env: { ...process.env, NSWP_SESSIONS_RELAY: `ws://127.0.0.1:${RP}`, NSWP_SESSIONS_OWNER: me, NSWP_SESSIONS_NAME: name, NSWP_SESSIONS_KEY: join(KEYS, `${name}.key`) },
    });
    c.heard = [];
    c.answers = new Map();
    let buf = "";
    c.stdout.on("data", (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        try {
          const m = JSON.parse(line);
          if (m.method === "notifications/claude/channel") c.heard.push(m.params);
          else if (m.id !== undefined) c.answers.set(m.id, m);
        } catch {}
      }
    });
    const send = (m) => c.stdin.write(JSON.stringify(m) + "\n");
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "trial", version: "0" } } });
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    c.reply = async (chat_id, text) => {
      const id = 100 + c.answers.size + Math.floor(Math.random() * 1000);
      send({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "reply", arguments: { chat_id, text } } });
      return until("reply", () => c.answers.get(id), 15_000);
    };
    return c;
  };
  const web = session("web");
  const rowOf = async (name) => (await sessionsTab())?.items.find((i) => i.label.startsWith(`${name} (make-it-blue), started`)) ?? null;
  const webRow = await until("web row", () => rowOf("web"), 30_000, 500);
  check("a session started: its row is in the tab, with its branch and \"started\"", !!webRow, await sessionsTab());
  const docs = session("docs");
  const docsRow = await until("docs row", () => rowOf("docs"), 30_000, 500);
  check("a second session: its own row", !!docsRow, await sessionsTab());
  await world.evaluate(() => window.__nswpTest.hud.setOpen(true, "sessions"));
  await world.waitForTimeout(800);
  await world.screenshot({ path: join(SHOTS, "2-sessions-tab.png") });

  mark("open thread");
  // ---- Open web's thread with a press, and write in it with the keyboard.
  const webAt = await rowAt(/^web \(make-it-blue\)|web \(make-it-blue\), started/);
  mark(`row at ${JSON.stringify(webAt)}`);
  if (webAt) await world.mouse.click(webAt[0], webAt[1]);
  mark("pressed");
  const alive = await Promise.race([world.evaluate(() => "alive"), new Promise((r) => setTimeout(() => r("NOT ANSWERING in 10 s"), 10_000))]);
  mark(`the page after the press: ${alive}`);
  check("the page still answers after the row is pressed", alive === "alive", alive);
  if (alive !== "alive") throw new Error("the page stopped answering when web's row was pressed");
  await world.waitForTimeout(800);
  mark("field");
  const fieldAt = await world.evaluate(() => {
    const f = document.querySelector("nswp-hud").shadowRoot.querySelector(".chat form input");
    if (!f || f.getBoundingClientRect().width === 0) return null;
    const r = f.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2, f.getAttribute("placeholder")];
  });
  check("the press opens web's thread, ready to write in", !!fieldAt, fieldAt);
  mark("ask");
  const ASK = "Make the floor blue.";
  if (fieldAt) {
    await world.mouse.click(fieldAt[0], fieldAt[1]);
    await world.keyboard.type(ASK, { delay: 15 });
    await world.keyboard.press("Enter");
  }
  mark("heard");
  const got = await until("session heard", () => web.heard.find((h) => h.content === ASK), 20_000, 300);
  check("the session gets the words, from its owner (server.mjs's channel notification)", !!got && got.meta?.from === "owner", web.heard);
  check("and only web got them, not docs", docs.heard.length === 0, docs.heard);

  // ---- web answers with its reply tool, as Claude Code would call it.
  mark("answer");
  const ANSWER = "Done: the floor is blue now. Build again to see it.";
  const answered = got ? await web.reply(got.meta.chat_id, ANSWER) : null;
  check("server.mjs's reply tool says sent", answered?.result?.content?.[0]?.text === "sent", answered);
  mark("lines");
  const lines = () => world.evaluate(() => [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".chat ol li")].map((li) => li.textContent.replace(/\s+/g, " ").trim()));
  const shown = await until("answer shown", async () => { const l = await lines(); return l.some((t) => t.includes(ANSWER)) ? l : null; }, 20_000, 300);
  check("the answer is drawn in the thread", !!shown, await lines());
  mark("order");
  const order = shown ? [shown.findIndex((t) => t.includes(ASK)), shown.findIndex((t) => t.includes(ANSWER))] : null;
  check("drawn after what it answers", !!order && order[0] >= 0 && order[0] < order[1], { order, shown });
  await world.waitForTimeout(500);
  await world.screenshot({ path: join(SHOTS, "3-thread.png") });

  mark("grove");
  // ---- The Grove, another address on the same machine, signed in all the same: BitLogin refuses it the relay.
  const grove = await ctx.newPage();
  watch(grove, "grove");
  await grove.goto(`https://127.0.0.1:${GROVE}/`, { timeout: 60_000 });
  await until("grove ready", () => grove.evaluate(() => window.__nswpTest?.state?.ready === true && !!document.querySelector("nswp-hud")).catch(() => false), 90_000);
  const gSigned = await until("grove signed", () => grove.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked").catch(() => false), 5_000);
  if (!gSigned) {
    await grove.evaluate(() => window.__nswpTest.hud.setOpen(true, "sessions"));
    await grove.waitForTimeout(600);
    const at = await grove.evaluate(() => {
      const row = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".rows button")].find((b) => /Sign in/.test(b.textContent));
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    const came = ctx.waitForEvent("page", { timeout: 20_000 });
    if (at) await grove.mouse.click(at[0], at[1]);
    const p2 = await came.catch(() => null);
    if (p2) await allowIn(p2);
  }
  await until("grove signed", () => grove.evaluate(() => window.__nswpTest.signer?.()?.state === "unlocked"), 30_000);
  const gTab = await until(
    "grove tab",
    async () => {
      const t = await grove.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "sessions") ?? null);
      return t && /wouldn't sign in/.test(t.note) ? t : null;
    },
    30_000,
    500,
  );
  check("the Grove, at another port, is refused by BitLogin, and its tab says why", !!gTab, await grove.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "sessions") ?? null));
  await grove.evaluate(() => window.__nswpTest.hud.setOpen(true, "sessions"));
  await grove.waitForTimeout(600);
  await grove.screenshot({ path: join(SHOTS, "4-grove-refused.png") });

  console.log(`\nrelay.mjs said: ${relay.said.trim().slice(-600) || relaySaid.trim()}`);
  console.log(`web said: ${web.said.trim().slice(-400)}`);
  console.log(`hosts refused by the routes: ${[...refused].join(", ") || "none"}`);
  console.log(`BitLogin paths served from the local build: ${[...new Set(blServed)].length}`);
  check("no page errors", errors.length === 0, errors);
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 800));
  for (const p of ctx.pages()) console.log(`(page ${p.url()}) frames: ${p.frames().map((f) => f.url()).join(" | ")}`);
  console.log(`(BitLogin paths served: ${[...new Set(blServed)].join(" ")})`);
  console.log(`(hosts refused: ${[...refused].join(" ")})`);
  console.log(`(errors: ${JSON.stringify(errors).slice(0, 3000)})`);
} finally {
  await browser.close().catch(() => {});
  for (const r of vault) r.close();
  stopAll();
}
console.log(JSON.stringify({ fail }, null, 1));
process.exit(fail.length ? 1 : 0);
