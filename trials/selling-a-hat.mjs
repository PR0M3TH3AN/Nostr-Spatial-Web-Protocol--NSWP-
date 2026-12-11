// A paid hat, tried on and bought in "Your look", then worn (docs/plans/selling-a-paid-item-and-skin.md, step 2): this
// checkout's Grove, at this machine's own network address, under its own rules, with a stand-in relay. The hat is the
// Crown as BitUnlock's own sandbox sells it: one of our twelve hats' words, signed with the sandbox's PUBLIC TEST maker
// key (its key 13, never ours) and registered under its test platform (`~/.local/state/bitunlock/sandbox-crown.json`,
// BitUnlock's file: read here, never changed). Pretend sats.
//
// The visitor's sign-in address is a stand-in here (`__nswpTrial.selling`), holding a fresh buyer key made for this run.
// Its `buy` buys from the real sandbox, as BitLogin will: a session; a quote signed by the buyer (NIP-98), whose
// `listingEventId` must be the note the page read; each leg settled; unlock. The page believes only the second-form
// receipt it checks itself, against the sandbox's key, which this trial (and nothing shipped) tells it to believe.
// - The Crown's tile says it is for sale, at its price.
// - In "Your look" its Hat row says the price. One press tries it on the preview: drawn on their own body, worn for
//   nobody. "Buy" is offered under it.
// - "Buy" buys it from the sandbox (the legs as the kit splits them), and then it is worn: the room is told.
//
//   npm run build && npm run trial -- trials/selling-a-hat.mjs
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const CROWN_FILE = join(homedir(), ".local", "state", "bitunlock", "sandbox-crown.json");
const STATE = join(homedir(), ".local", "state", "bitunlock", "sandbox-platform.json");
if (!existsSync(CROWN_FILE) || !existsSync(STATE)) {
  console.log("selling-a-hat: BitUnlock's sandbox Crown isn't set up here. Nothing was tried.");
  process.exit(0);
}
const crownRaw = JSON.parse(readFileSync(CROWN_FILE, "utf8"));
const note = crownRaw.kind ? crownRaw : (crownRaw.note ?? crownRaw.crownNote ?? crownRaw.event);
const sandbox = JSON.parse(readFileSync(STATE, "utf8"));
const base = sandbox.endpoint.replace(/\/$/, "");
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the sandbox's own certificate, on this machine only
if (!(await fetch(`${base}/health`).then((r) => r.json(), () => null))?.sandbox) {
  console.log(`selling-a-hat: ${base} isn't answering as a sandbox. Nothing was tried.`);
  process.exit(0);
}
const CROWN = `${note.kind}:${note.pubkey}:${note.tags.find((t) => t[0] === "d")[1]}`;
const ISSUER = { name: "BitUnlock's sandbox", service: note.tags.find((t) => t[0] === "br:unlock-service")[1], pubkey: sandbox.servicePubkey };
const model = note.tags.find((t) => t[0] === "model");
const MODEL_URL = model[1];
const MODEL_FILE = join(NSWP, "sites", "items", "models", `${model[3]}.glb`);

const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const results = { "the hat's maker": "BitUnlock's sandbox's public test key 13, never ours" };
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`selling-a-hat: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

// The stand-in sign-in address: a fresh buyer key, and the sandbox's own purchase, step by step.
const buyerKey = randomBytes(32);
const BUYER = core.getPublicKey(buyerKey);
const nip98 = (url, method, body) => `Nostr ${Buffer.from(JSON.stringify(core.finalizeEvent({ kind: 27235, created_at: Math.floor(Date.now() / 1000), tags: [["u", url], ["method", method], ["payload", createHash("sha256").update(body).digest("hex")]], content: "" }, buyerKey))).toString("base64")}`;
const call = async (method, path, o = {}) => {
  const url = `${base}${path}`;
  const body = o.body === undefined ? "" : JSON.stringify(o.body);
  const headers = { "content-type": "application/json" };
  if (o.bearer) headers.authorization = `Bearer ${o.bearer}`;
  if (o.signed) headers.authorization = nip98(url, method, body);
  if (o.session) headers["x-bitunlock-sandbox-session"] = o.session;
  const res = await fetch(url, { method, headers, ...(body ? { body } : {}) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
};
const legs = [];
let plan = null;
const sandboxBuy = async (listing) => {
  const s = await call("POST", "/sandbox/v1/sessions", { body: { ttlSeconds: 600 } });
  const token = s.json.token ?? s.json.sandboxToken;
  const id = s.json.sessionId ?? s.json.id ?? s.json.session?.id;
  const q = await call("POST", "/v1/quotes", { signed: true, session: id, body: { productCoordinate: listing, buyerPubkey: BUYER, idempotencyKey: randomBytes(16).toString("hex") } });
  if (q.status !== 201) throw new Error(`quote ${q.status}: ${JSON.stringify(q.json).slice(0, 200)}`);
  plan = { listingCoordinate: q.json.listingCoordinate ?? null, listingEventId: q.json.listingEventId ?? null };
  // BitLogin's check to be: the plan holds to the note the page read, by coordinate and event id, or nothing is paid.
  if (plan.listingCoordinate !== listing || plan.listingEventId !== note.id) throw new Error(`the plan isn't for the note read: ${JSON.stringify(plan)}`);
  for (const leg of q.json.legs) {
    const paid = await call("POST", `/sandbox/v1/payments/${leg.paymentHash}/settle`, { bearer: token, session: id, body: {} });
    legs.push({ role: leg.role, label: leg.label ?? null, sats: leg.amountSats, settled: paid.status });
  }
  const u = await call("POST", `/v1/orders/${q.json.orderId}/unlock`, { signed: true, session: id, body: { idempotencyKey: randomBytes(16).toString("hex") } });
  await call("DELETE", "/sandbox/v1/session", { bearer: token, session: id });
  if (u.status !== 200) throw new Error(`unlock ${u.status}`);
  return u.json.fulfillmentEvent;
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const origin = `https://${HOST}:4396`;
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 700 } });
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "REQ") {
        if (m.slice(2).some((f) => matches(f, note))) ws.send(JSON.stringify(["EVENT", m[1], note]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
      } else if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
    }),
  );
  const rules = siteRules(DIST);
  const elsewhere = new Set();
  const fetchedModel = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === "https://bitlogin.network" || url.hostname.endsWith(".workers.dev")) return route.abort();
    if (url.href === MODEL_URL) return fetchedModel.push(url.pathname), fulfill(route, { status: 200, contentType: TYPES[".glb"], headers: { "access-control-allow-origin": "*" }, body: readFileSync(MODEL_FILE) });
    if (url.origin !== origin) return elsewhere.add(url.origin), route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
  });
  await ctx.exposeFunction("__trialSandboxBuy", (listing) => sandboxBuy(listing));
  await ctx.addInitScript(([crown, issuer, me]) => {
    window.__nswpTrial = {
      has: [crown],
      me,
      lookEditor: { fromBag: true },
      selling: { issuers: [issuer], signer: { have: async () => null, buy: async (listing) => ({ event: await window.__trialSandboxBuy(listing) }) } },
    };
  }, [CROWN, ISSUER, BUYER]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`${origin}/`, { timeout: 60000 });
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none" && !!window.__nswpTest?.controls).catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const rowsOf = (section) => ev((id) => (window.__nswpTest.controls.view().sections.find((s) => s.id === id)?.items ?? []).map((i) => ({ id: i.id, label: i.label, kind: i.kind })), section);
  const until = async (section, ok, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const rows = await rowsOf(section);
      if (ok(rows) || Date.now() > end) return rows;
      await page.waitForTimeout(250);
    }
  };
  // The Bag: its tile and price.
  const bag = await until("bag", (r) => r.some((x) => x.kind === "tile" && /Crown: for sale/.test(x.label ?? "")));
  check("the Crown's tile says it is for sale, at its price", bag.some((x) => x.kind === "tile" && x.label === "Crown: for sale, 1,000 sats"), bag.filter((x) => x.kind === "tile"));
  // "Your look": the menu up (so the preview is drawn), and the Hat row.
  await ev(() => window.__nswpTest.controls.signal("menuOpen"));
  await ev(() => window.__nswpTest.controls.run("your-look-part-hat"));
  let look = await until("your-look", (r) => r.some((x) => /^Crown · /.test(x.label ?? "")));
  check(`"Your look"'s Hat row says the price`, look.some((x) => x.label === "Crown · 1,000 sats"), look);
  const crownRow = look.find((x) => x.label === "Crown · 1,000 sats")?.id;
  await ev((id) => window.__nswpTest.controls.run(id), crownRow);
  look = await until("your-look", (r) => r.some((x) => x.id === "your-look-hat-buy"));
  check(`one press tries it on, with "Buy" under it`, look.some((x) => x.id === "your-look-hat-buy" && x.label === "Buy Crown · 1,000 sats"), look);
  // The preview, drawn as a card is: the Crown on their own body there, once its model is fetched and checked.
  let previewHat = "";
  for (let i = 0; i < 40 && previewHat !== CROWN; i++) {
    previewHat = await ev(() => {
      const card = window.__nswpTest.controls.view().sections.find((s) => s.id === "your-look")?.card;
      card?.draw?.();
      return window.__nswpTest.lookEditor().preview.hat;
    });
    if (previewHat !== CROWN) await page.waitForTimeout(250);
  }
  check("tried on: the Crown on their own body in the preview, its model fetched by its hash", previewHat === CROWN && fetchedModel.length > 0, { previewHat, fetchedModel });
  check("tried on: worn for nobody, and nothing bought", (await ev(() => window.__nswpTest.wearing())) === "" && legs.length === 0, { wearing: await ev(() => window.__nswpTest.wearing()), legs });
  // Buy.
  await ev(() => window.__nswpTest.controls.run("your-look-hat-buy"));
  let wearing = "";
  for (let i = 0; i < 60 && wearing !== CROWN; i++) {
    await page.waitForTimeout(250);
    wearing = await ev(() => window.__nswpTest.wearing());
  }
  results["the plan, held to the note read"] = plan;
  results["the legs, as the sandbox planned and settled them"] = legs;
  check("bought from the sandbox, the plan holding to the note the page read (listingEventId)", plan?.listingEventId === note.id && legs.length > 0 && legs.every((l) => l.settled === 200), { plan, legs });
  check("the legs are as the kit splits the price: platform 70, fee 10, artist 200, maker 720", JSON.stringify(legs.map((l) => [l.role, l.label, l.sats]).sort()) === JSON.stringify([["bitunlock", null, 10], ["seller", null, 70], ["share", "artist", 200], ["share", "maker", 720]].sort()), legs);
  check("bought, it is worn: the room is told the Crown", wearing === CROWN, wearing);
  const after = await until("bag", (r) => r.some((x) => x.kind === "tile" && x.label === "Crown, on your head, yours"));
  check("the Bag shows no price now: it is on their head, and theirs", after.some((x) => x.kind === "tile" && x.label === "Crown, on your head, yours"), after.filter((x) => x.kind === "tile"));
  check("no page errors, no shader errors, nothing refused by the content rules", errors.length === 0, errors);
  check("the page fetched nothing from anywhere else (the sandbox is the stand-in sign-in address's, not the page's)", elsewhere.size === 0, [...elsewhere]);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`selling-a-hat: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("selling-a-hat: all passed");
