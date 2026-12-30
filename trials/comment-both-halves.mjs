// A comment straight to one of the visitor's own agents (NSWP-19), both halves together: the kit's signer and its choice of a
// session (packages/sdk/src/signer.ts, comment-choice.ts) against BitLogin's own built pages, frame, worker and window. Each
// site answers with its own headers: BitLogin's from its vercel.json, the Forge's from its build. So the messages, the waits
// and the content rules are the real ones, which neither half's own tests have for the other.
//
// Sealed: every address there is leads to one server on 127.0.0.1. Made up: the relays, a page at the Forge's address with the
// kit's signer and some buttons, a throwaway account, and its computer, which answers in this process.
//
//   asked  nothing before the yes; a no and a closed window are a no; a third press within a minute puts nothing to them,
//          since BitLogin puts two a minute, and after it the next one does; the yes; a comment gets there once; loaded again it is
//          still allowed and the comment is found; a computer that offers no new chat shows none
//   build  leave to build goes along whole, and what the computer says of it is what the page hears; a leave that is over
//          sends nothing; a session that can't build is told apart
//   start  with a yes from before new chats: comments go on; the press that starts one asks; a no there starts nothing; a yes
//          and the same press goes on, with its leave; one chat however often it is pressed; the new chat is chosen once it is
//          listed; the computer's reasons for none; a computer that isn't there
//
// It needs BitLogin's checkout with `npm run build:demo` done, and the Forge's build:
//   npm run -s build -w @nswp/core && node sites/forge/build.mjs
//   BITLOGIN=<checkout> [ONLY=asked,build,start] node --import tsx trials/comment-both-halves.mjs
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as plainServer } from "node:http";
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
const FORGE = "https://forge.bitblocks.network";
const BITLOGIN = "https://bitlogin.network";
const ONLY = (process.env.ONLY ?? "asked,build,start").split(",");
/** Only the made-up computer and the relays, no browser: whether this file and BitLogin's own fit (for a machine that opens none). */
const DRY = process.argv.includes("--no-browser");
const missing = [
  !BL || (!DRY && !existsSync(join(PAGES, "connect", "index.html"))) ? "BITLOGIN: a BitLogin checkout with `npm run build:demo` done" : "",
  !DRY && !existsSync(join(FORGE_DIST, "vercel.json")) ? "the Forge's build: node sites/forge/build.mjs" : "",
].filter(Boolean);
if (missing.length) {
  console.error(`comment-both-halves: not run, it needs\n  ${missing.join("\n  ")}`);
  process.exit(2);
}
const SHOTS = join(ALL_SHOTS, "comment-both-halves");
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => {
  console.error("comment-both-halves: gave up after 9 minutes");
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
/** Kept, and told to whoever listens: the browser's connections, and the computer in this process. */
const ears = new Set();
const take = (e) => {
  const old = held.get(slot(e));
  if (!(e.kind >= 20000 && e.kind < 30000) && (!old || e.created_at > old.created_at || (e.created_at === old.created_at && e.id < old.id))) held.set(slot(e), e);
  for (const [other, all] of subs) for (const [id, fs] of all) if (other.readyState === 1 && fs.some((f) => fits(f, e))) other.send(JSON.stringify(["EVENT", id, e]));
  for (const hear of ears) hear(e);
};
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
      send("OK", a.id, true, "");
      take(a);
    } else if (t === "AUTH") send("OK", a.id, true, "");
  });
};

/** For BitLogin's own code in this process, which makes the account: every relay there is, is this one. */
const plain = plainServer();
new WebSocketServer({ server: plain }).on("connection", relay);
await new Promise((r) => plain.listen(0, "127.0.0.1", r));
const RealSocket = globalThis.WebSocket;
globalThis.WebSocket = class extends RealSocket {
  constructor(_url, protocols) {
    super(`ws://127.0.0.1:${plain.address().port}`, protocols);
  }
};
const from = (...path) => import(join(BL, "packages", ...path));
const { registerAccount } = await from("core", "src", "account", "create.ts");
const { NostrSigner } = await from("core", "src", "account", "signer.ts");
const { generatePrivateKey } = await from("core", "src", "crypto", "index.ts");
const { computeEventId } = await from("core", "src", "nostr", "event.ts");
const { BUILTIN_VAULT_RELAYS } = await from("core", "src", "nostr", "bootstrap.ts");
const { AGENTS_KIND, COMPUTERS_D, COMPUTERS_KIND, sealCommand } = await from("widget", "src", "embedded", "agents.ts");
const { siteYesRecord } = await from("widget", "src", "worker", "siteYes.ts");
const EXAMPLE = JSON.parse(readFileSync(join(BL, "packages", "widget", "src", "embedded", "spatial-comments.vectors.json"), "utf8")).reading[0].comment;

const now = () => Math.floor(Date.now() / 1000);
const hex = (bytes) => randomBytes(bytes).toString("hex");
const comment = () => ({ ...EXAMPLE, id: hex(12), site: FORGE });
const leave = (more = {}) => ({ v: 1, page: hex(32), relays: ["wss://relay.example"], seat: hex(16), place: { x: 1.5, z: -2 }, world: "Palm Bay", until: now() + 3600, ...more });
const verb = (m) => m.tags.find((t) => t[0] === "verb")?.[1];

/** A new person, with an account made as BitLogin makes one, and one computer on their list. */
const person = async () => {
  const login = { loginName: `both-${hex(4)}`, password: `throwaway ${hex(12)}` };
  const made = await registerAccount({ ...login, vaultRelayUrls: [...BUILTIN_VAULT_RELAYS] });
  const me = new NostrSigner(made.everydayPrivateKey), key = new NostrSigner(generatePrivateKey());
  const [mine, its] = [me.getPublicKey(), key.getPublicKey()];
  const list = { v: 1, computers: [{ pubkey: its, name: "Laptop", relays: ["wss://relay.example", "wss://second.example"], addedAt: now() }], forgotten: [] };
  take(me.signEvent({ kind: COMPUTERS_KIND, created_at: now(), tags: [["d", COMPUTERS_D], ["expiration", String(now() + 90 * 86_400)]], content: me.nip44Encrypt(mine, JSON.stringify(list)) }));
  const session = (id, title, more = {}) => ({ id, kind: "claude", title, state: "idle", sent: now(), can: ["send"], ...more });
  const computer = {
    login, me, on: true,
    starts: [],
    sessions: [session("11111111-2222-4333-8444-555555555555", "Forge work", { builds: "yes" }), session("22222222-2222-4333-8444-555555555555", "Taxes", { builds: "no", sent: now() - 900 })],
    /** What it says to a comment, by its content; null: nothing. */
    answer: () => ({ ok: true, step: "given" }),
    /** Every comment that came, with what it held. */
    came: [],
    say(what, content, answers) {
      const written = { kind: AGENTS_KIND, pubkey: its, created_at: now(), tags: [["p", mine], ["v", "1"], ["verb", what], ["nonce", hex(16)], ["e", answers]], content: JSON.stringify(content) };
      take(sealCommand(key, new NostrSigner(generatePrivateKey()), { ...written, id: computeEventId(written) }, { nowSeconds: now(), untilSeconds: now() + 1000, back: 0, words: false }));
    },
    session,
  };
  const seen = new Set();
  const hear = (wrap) => {
    if (wrap.kind !== 1059 || seen.has(wrap.id) || !wrap.tags.some((t) => t[0] === "p" && t[1] === its)) return;
    seen.add(wrap.id);
    if (!computer.on) return;
    const seal = JSON.parse(key.nip44Decrypt(wrap.pubkey, wrap.content));
    if (seal.pubkey !== mine) return;
    const m = JSON.parse(key.nip44Decrypt(seal.pubkey, seal.content));
    if (verb(m) === "list") return void setTimeout(() => computer.say("state", { host: "laptop", at: now(), starts: computer.starts, sessions: computer.sessions }, m.id), 20);
    if (verb(m) !== "comment") return;
    const held = JSON.parse(m.content);
    computer.came.push({ ...held, message: m.id });
    const said = computer.answer(held);
    if (said) setTimeout(() => computer.say("result", { comment: held.comment.id, ...said }, m.id), 20);
  };
  ears.add(hear);
  return Object.assign(computer, { gone: () => void ears.delete(hear) });
};
if (DRY) {
  const one = await person();
  check("an account was made, on this machine's relay alone", held.size > 1, held.size);
  const asks = (what, content) => {
    const written = { kind: AGENTS_KIND, pubkey: one.me.getPublicKey(), created_at: now(), tags: [["p", its(one)], ["v", "1"], ["verb", what], ["nonce", hex(16)]], content: JSON.stringify(content) };
    take(sealCommand(one.me, new NostrSigner(generatePrivateKey()), { ...written, id: computeEventId(written) }, { nowSeconds: now(), untilSeconds: now() + 1000, back: 0, words: false }));
  };
  const its = (c) => JSON.parse(c.me.nip44Decrypt(c.me.getPublicKey(), [...held.values()].find((e) => e.kind === COMPUTERS_KIND && e.pubkey === c.me.getPublicKey()).content)).computers[0].pubkey;
  const answers = () => [...held.values()].filter((e) => e.kind === 1059 && e.tags.some((t) => t[0] === "p" && t[1] === one.me.getPublicKey())).length;
  asks("list", {});
  check("the computer answers with its list", (await until(async () => answers(), (n) => n === 1, 3000)) === 1, answers());
  const c = comment();
  asks("comment", { session: "new", kind: "claude", comment: c, build: leave() });
  check("and takes a comment", (await until(async () => answers(), (n) => n === 2, 3000)) === 2 && one.came[0]?.comment.id === c.id, one.came);
  console.log(failed ? `comment-both-halves --no-browser: ${failed} FAILED` : "comment-both-halves --no-browser: all passed");
  process.exit(failed ? 1 : 0);
}

/** BitLogin's headers for a path, its content rules among them, as its vercel.json gives them. */
const rules = JSON.parse(readFileSync(join(BL, "vercel.json"), "utf8")).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);
const bitloginRules = (path) => Object.fromEntries(rules.filter(([re]) => re.test(path)).flatMap(([, headers]) => headers.map((h) => [h.key.toLowerCase(), h.value])));
const forgeRules = siteRules(FORGE_DIST);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm" };
const script = (await build({ entryPoints: [join(ROOT, "trials", "comment-both-halves-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: ROOT })).outputFiles[0].text;
const page = '<!doctype html><meta charset="utf-8"><title>The Forge, a stand-in</title><body><script type="module" src="/trial.js"></script>';

const scratch = mkdtempSync(join(tmpdir(), "nswp-comment-both-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const [keyFile, cert] = [join(scratch, "key.pem"), join(scratch, "cert.pem")];
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-keyout", keyFile, "-out", cert, "-subj", "/CN=a trial"], { stdio: "ignore" });

/** Asked of an address that is no stand-in here. */
const strange = new Set();
const server = createServer({ key: readFileSync(keyFile), cert: readFileSync(cert) }, (req, res) => {
  const host = (req.headers.host ?? "").split(":")[0], { pathname } = new URL(req.url, "https://x");
  const give = (status, headers, body) => res.writeHead(status, headers).end(req.method === "HEAD" ? undefined : body);
  if (host === new URL(FORGE).hostname) {
    if (pathname === "/") return give(200, { ...forgeRules("/"), "content-type": TYPES[".html"] }, page);
    if (pathname === "/trial.js") return give(200, { ...forgeRules(pathname), "content-type": TYPES[".js"] }, script);
    return give(404, {});
  }
  if (host === new URL(BITLOGIN).hostname) {
    const file = normalize(join(PAGES, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    if (!file.startsWith(PAGES) || !extname(file) || !existsSync(file)) return give(404, {});
    return give(200, { ...bitloginRules(pathname), "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }, readFileSync(file));
  }
  if (req.method !== "OPTIONS") strange.add(`${req.method} ${host}${pathname.slice(0, 40)}`);
  give(req.method === "OPTIONS" ? 204 : 404, { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" });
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
const watch = (p, who) => {
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`${who} console: ${m.text().slice(0, 300)}`));
  return p;
};
/** A browser with that person signed in at BitLogin, and at the Forge's address, on its page. */
const visit = async (them, who) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: "block", ignoreHTTPSErrors: true });
  const at = watch(await ctx.newPage(), "bitlogin");
  await at.goto(`${BITLOGIN}/demo.html`);
  const w = at.locator("#bitlogin-widget"), form = w.locator('form[data-form="login"]');
  await w.locator('[data-action="goto-login"]').first().click({ timeout: 60_000 });
  await form.locator('input[name="loginName"]').fill(them.login.loginName);
  await form.locator('input[name="password"]').fill(them.login.password);
  await form.locator('button[type="submit"]').click();
  await w.locator(".pubkey").first().waitFor({ timeout: 120_000 });
  await at.close();
  const p = watch(await ctx.newPage(), who);
  let windows = 0;
  /** When each question had its window: BitLogin puts two a minute to a person for a site, and no more. */
  const askedAt = [];
  ctx.on("page", () => windows++);
  const ready = async () => void (await p.waitForFunction(() => window.trial && window.trial.signer.state !== "none", null, { timeout: 60_000 }));
  await p.goto(`${FORGE}/`);
  await ready();
  const how = () => p.evaluate(() => window.trial.how());
  const windowOf = async (id) => watch((await Promise.all([ctx.waitForEvent("page"), p.click(id)]))[0], "window");
  const signedIn = (h) => h.state === "unlocked" && h.guest !== true && h.offered;
  if (!signedIn(await how())) {
    const win = await windowOf("#in"), allow = win.locator("#allow-family:visible, #allow:visible").first();
    await allow.waitFor({ timeout: 60_000 });
    await win.waitForTimeout(1200);
    await allow.click();
    await until(async () => win.isClosed(), Boolean, 20_000);
  }
  check(`${who}: signed in, and BitLogin offers the sending`, signedIn(await until(how, signedIn, 60_000)), await how());
  return {
    ctx, p, how, ready,
    windows: () => windows,
    look: () => p.evaluate(() => window.trial.look()),
    /** A press on `id`, and what BitLogin's window is answered: `yes`, `no`, or the window closed. */
    async answer(id, press, shot) {
      const win = await windowOf(id);
      askedAt.push(Date.now());
      await win.locator("#confirm").waitFor({ state: "visible", timeout: 60_000 });
      const title = await win.locator("#confirm-title").innerText();
      if (shot) await win.screenshot({ path: join(SHOTS, shot) });
      await win.waitForTimeout(1200);
      await (press === "close" ? win.close() : win.locator(`#confirm-${press}`).click());
      await until(async () => win.isClosed(), Boolean, 20_000);
      return title;
    },
    allowed: () => p.evaluate(() => window.trial.allowed),
    /** A third press on `id` within the minute, heard to its end by `heard`: no window comes, and the page knows that it was only too soon. */
    async pressedTooSoon(id, heard) {
      const before = windows, since = Date.now() - askedAt.at(-2);
      await p.click(id);
      const said = await heard();
      // Read at once: the next thing the page asks clears it.
      const tooSoon = await p.evaluate(() => window.trial.tooSoon());
      await p.waitForTimeout(1500);
      return { said, tooSoon, inTheMinute: since < 55_000, window: windows !== before };
    },
    /** Until the one before the last question is a minute old, so that the next one is put to them. */
    minuteOver: () => p.waitForTimeout(Math.max(0, askedAt.at(-2) + 62_000 - Date.now())),
    /** Lay a comment ready, choose whom it is for by name or "new", and press Send. */
    async lay(c, to, leaveToBuild) {
      const h = await how(), one = to === "new" ? h.starts[0] : h.targets.find((t) => t.name === to);
      if (one) await p.evaluate((id) => window.trial.choose(id), one.id);
      await p.evaluate(([c, b]) => window.trial.lay(c, b), [c, leaveToBuild]);
      return one;
    },
    async send(c, to, leaveToBuild) {
      await this.lay(c, to, leaveToBuild);
      await p.click("#send");
      return this.sent();
    },
    sent: () => p.evaluate(() => window.trial.sent),
    standing: async (id) => (await p.evaluate((id) => window.trial.standing([id]), id))?.[0],
  };
};
const cameFor = (them, id) => them.came.filter((c) => c.comment.id === id);
const stands = (v, id, ok) => until(() => v.standing(id), (s) => !!s && ok(s), 20_000);

const parts = {
  async asked() {
    const them = await person(), v = await visit(them, "asked");
    check("asked: before the yes, the look says that it is needed, and tells no session", (await v.look()) === "ask" && !(await v.how()).targets.length, await v.how());
    for (const press of ["no", "close"]) {
      await v.answer("#allow", press, press === "no" && "question.png");
      check(`asked: ${press === "no" ? "a no" : "the window closed"} is a no`, (await v.allowed()) === false && (await v.look()) === "ask", await v.how());
    }
    const third = await v.pressedTooSoon("#allow", v.allowed);
    check("asked: a third press within the minute puts nothing to them, and the page knows why", third.inTheMinute && third.said === false && !third.window && third.tooSoon, third);
    await v.minuteOver();
    await v.answer("#allow", "yes");
    check("asked: a yes is a yes", (await v.allowed()) === true, await v.allowed());
    const h = await until(v.how, (h) => h.targets.length === 2);
    check("asked: both sessions are there, the last used first, with their computer", h.targets.map((t) => `${t.name}, ${t.detail}`).join(" | ") === "Forge work, Laptop · idle | Taxes, Laptop · idle", h.targets);
    check("asked: what can build and what can't", h.targets.map((t) => t.builds).join() === "yes,no", h.targets);
    check("asked: this computer offers no new chat, and none is shown", h.starts.length === 0, h.starts);
    const c = comment(), sent = await v.send(c, "Forge work");
    check("asked: Send sends", sent.went === true && !("build" in sent), sent);
    check("asked: and the computer's word on it is heard", (await stands(v, c.id, (s) => s.step === "given"))?.step === "given", await v.standing(c.id));
    const again = await v.send(c, "Forge work");
    check("asked: pressed again, it stands where it stood and came once", again.step === "given" && cameFor(them, c.id).length === 1, [again, them.came.length]);
    check("asked: it came whole, for that session, with no leave to build", cameFor(them, c.id)[0]?.session === them.sessions[0].id && !("build" in cameFor(them, c.id)[0]), them.came);
    const before = v.windows();
    await v.p.reload();
    await v.ready();
    await until(v.how, (h) => h.offered);
    check("asked: loaded again, the look finds the sessions with no question", (await v.look()) === "ready" && v.windows() === before, await v.how());
    check("asked: and the comment is found by its id", (await v.standing(c.id))?.step === "given", await v.standing(c.id));
    them.gone();
    await v.ctx.close();
  },
  async build() {
    const them = await person();
    take(siteYesRecord(them.me, { agents: { [FORGE]: { on: true, at: now() - 3600 } }, files: {} }, now() - 3600));
    const v = await visit(them, "build");
    await until(v.look, (l) => l === "ready");
    them.answer = (held) => ({ ok: true, step: "given", ...(held.build ? { build: true } : {}) });
    const c = comment(), b = leave(), sent = await v.send(c, "Forge work", b);
    check("build: a comment with leave to build goes, and is said to have it along", sent.went && sent.build === true, sent);
    check("build: the leave came whole", JSON.stringify(cameFor(them, c.id)[0]?.build) === JSON.stringify(b), cameFor(them, c.id)[0]?.build);
    const s = await stands(v, c.id, (s) => s.step === "given");
    check("build: taken by the computer, it still stands", s?.build === true, s);
    them.answer = (held) => ({ ok: true, step: "given", ...(held.build ? { build: false } : {}) });
    const d = comment();
    await v.send(d, "Taxes", leave());
    const no = await stands(v, d.id, (s) => s.step === "given");
    check("build: the computer couldn't use it: the comment is there, the leave isn't", no?.step === "given" && no.build === false, no);
    const e = comment(), plain = await v.send(e, "Forge work");
    check("build: a comment without it says nothing of it", !("build" in plain), plain);
    const over = await v.send(comment(), "Forge work", leave({ until: now() - 5 }));
    check("build: a leave that is over sends nothing", over.went === false && over.refused === "build", over);
    check("build: three comments came, and no more", them.came.length === 3, them.came.length);
    check("build: and no window was needed for any", v.windows() <= 1, v.windows());
    them.gone();
    await v.ctx.close();
  },
  async start() {
    const them = await person();
    them.starts = ["claude"];
    take(siteYesRecord(them.me, { agents: { [FORGE]: { on: true, at: now() - 3600 } }, files: {} }, now() - 3600));
    const v = await visit(them, "start"), NEW = "33333333-2222-4333-8444-555555555555";
    await until(v.look, (l) => l === "ready");
    const h = await v.how();
    check("start: a new chat can be started, once it is asked for, and isn't chosen by itself", h.starts.length === 1 && h.starts[0].ask === true && h.chosen?.name === "Forge work", h);
    const plain = comment(), windows = v.windows();
    await v.send(plain, "Forge work");
    check("start: comments go as before, with no question", (await stands(v, plain.id, (s) => s.step === "given"))?.step === "given" && v.windows() === windows);

    const c = comment(), b = leave();
    them.answer = (held) => ({ ok: true, step: "given", ...(held.build ? { build: true } : {}), ...(held.session === "new" ? { session: NEW } : {}) });
    await v.lay(c, "new", b);
    for (const press of ["no", "close"]) {
      await v.answer("#send", press, press === "no" && "start.png");
      check(`start: the press that starts one asks; ${press === "no" ? "a no" : "the window closed"} there starts nothing`, (await v.sent()).asked === "no" && !cameFor(them, c.id).length, [await v.sent(), them.came.length]);
    }
    const kept = await v.how();
    check("start: and the sessions are all still there, the new chat still chosen", kept.targets.length === 2 && kept.chosen?.starts === true, kept);
    const third = await v.pressedTooSoon("#send", v.sent);
    check("start: a third press within the minute starts nothing, and the page knows why", third.inTheMinute && third.said.asked === "no" && !third.window && third.tooSoon && !cameFor(them, c.id).length, third);
    await v.minuteOver();
    await v.answer("#send", "yes");
    const went = await v.sent();
    check("start: a yes, and the same press goes on, with its leave to build", went.went === true && went.build === true, went);
    check("start: it came as a new chat's first comment", cameFor(them, c.id)[0]?.session === "new" && cameFor(them, c.id)[0].kind === "claude" && cameFor(them, c.id)[0].build?.seat === b.seat, cameFor(them, c.id));
    const after = await v.how();
    check("start: nobody is chosen until it stands in the list, so the next starts no other", after.chosen === null || after.chosen.starts !== true, after.chosen);
    const twice = await v.send(c, "new", b);
    check("start: the same comment pressed again starts no second", cameFor(them, c.id).length === 1 && twice.went === true, [twice, cameFor(them, c.id).length]);
    them.sessions = [them.session(NEW, "Builds in Palm Bay", { builds: "yes", buildsIn: { site: FORGE, name: "Palm Bay" } }), ...them.sessions];
    const chosen = await until(v.how, (h) => h.chosen?.name === "Builds in Palm Bay", 60_000);
    check("start: listed, it is the one chosen, with nothing pressed", chosen.chosen?.name === "Builds in Palm Bay" && chosen.chosen.buildsIn?.name === "Palm Bay", chosen);
    const next = comment();
    await v.send(next, "Builds in Palm Bay");
    check("start: and the next comment goes to it", (await until(async () => cameFor(them, next.id)[0]))?.session === NEW, cameFor(them, next.id));

    them.answer = () => ({ ok: false, step: "limited", why: "building" });
    const full = comment();
    await v.send(full, "new", leave());
    const held = await stands(v, full.id, (s) => s.step === "limited");
    check("start: enough at work already: said with its reason", held?.step === "limited" && held.why === "building", held);
    them.on = false;
    await v.p.waitForTimeout(66_000);
    const off = await v.send(comment(), "new", leave());
    check("start: a computer that isn't there starts nothing, and it is said", off.went === false && off.step === "unreached" && /isn't there now/.test(off.said), off);
    check("start: and that one never came", them.came.filter((c) => c.session === "new").length === 2, them.came.map((c) => c.session));
    them.gone();
    await v.ctx.close();
  },
};
try {
  for (const name of ONLY) {
    if (!parts[name]) throw new Error(`no part "${name}"`);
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
if (strange.size) say("asked of no stand-in:", [...strange].join(", "));
console.log(failed ? `comment-both-halves: ${failed} FAILED` : "comment-both-halves: all passed");
await browser.close();
process.exit(failed ? 1 : 0);
