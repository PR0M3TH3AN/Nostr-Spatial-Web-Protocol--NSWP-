// A paid hat, seen by someone else only beside its proof, and put away once its receipt is cancelled
// (protocol/10-identity.md, "A paid thing held or worn shows its proof"; docs/plans/selling-a-paid-item-and-skin.md,
// "Shown to others"). This checkout's Grove at its own local name, under its own content rules, with a stand-in relay.
// The hat is the Crown as BitUnlock's own sandbox sells it: one of our hats' words, signed with the sandbox's PUBLIC
// TEST maker key (its key 13, never ours) (`~/.local/state/bitunlock/sandbox-crown.json`, BitUnlock's: read here,
// never changed). Pretend sats.
//
// Ada goes by name with a pass made by a throwaway key made for this run, which is also her buyer key. Her sign-in
// address is a stand-in that buys from the real sandbox: a session, a quote signed by her (NIP-98), each leg settled,
// unlock. The unlock answer carries the receipt and its proof, both signed by the sandbox's own service key, which
// this trial (and nothing shipped) tells the pages to believe. Ben is a guest; Cal comes in last.
// - Before: Ada wears nothing paid. She buys the Crown in "Your look"; it is worn, and the room is told it and its
//   proof. Ben sees it on her Docent's head.
// - The proof is the sandbox's: read in this script against its key, it is held.
// - Then this run's own receipt, and only it, is cancelled on the sandbox, through BitUnlock's own script signing as
//   its PUBLIC TEST super-admin key 15 (the orchestrator's terms). Its fulfillment is printed.
// - The sandbox's own `GET /v1/cancelled` lists its mark, the proof's middle part.
// - Cal, coming in after, reads the list fresh: his kit answers "cancelled" for the proof, and never draws the Crown
//   on her. Ben's copy, minutes old, is asked again within the hour (shown in paid-shown.test.ts, not here).
// Ada still sees it on herself throughout: her own kit isn't asked.
//
// The pages read the cancelled list through this script (`__nswpTrial.selling.cancelled`), which asks the sandbox's
// real route: the Grove's own rules let a page ask no other address. Nothing is published, and nothing of anyone
// else's on the sandbox is touched.
//
//   npm run build && npm run trial -- trials/proof-in-a-world.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const STATE_DIR = join(homedir(), ".local", "state", "bitunlock");
const CROWN_FILE = join(STATE_DIR, "sandbox-crown.json");
const STATE = join(STATE_DIR, "sandbox-platform.json");
const ADMIN = join(STATE_DIR, "sandbox-admin.mjs");
const CA = join(homedir(), ".config", "nswp", "dev-https", "cert.pem");
if (![CROWN_FILE, STATE, ADMIN, CA].every(existsSync)) {
  console.log("proof-in-a-world: BitUnlock's sandbox, its Crown or its admin script isn't set up here. Nothing was tried.");
  process.exit(0);
}
const crownRaw = JSON.parse(readFileSync(CROWN_FILE, "utf8"));
const note = crownRaw.kind ? crownRaw : (crownRaw.note ?? crownRaw.crownNote ?? crownRaw.event);
const sandbox = JSON.parse(readFileSync(STATE, "utf8"));
const base = sandbox.endpoint.replace(/\/$/, "");
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the sandbox's own certificate, on this machine only
if (!(await fetch(`${base}/health`).then((r) => r.json(), () => null))?.sandbox) {
  console.log(`proof-in-a-world: ${base} isn't answering as a sandbox. Nothing was tried.`);
  process.exit(0);
}
const CROWN = `${note.kind}:${note.pubkey}:${note.tags.find((t) => t[0] === "d")[1]}`;
const ISSUER = { name: "BitUnlock's sandbox", service: note.tags.find((t) => t[0] === "br:unlock-service")[1], pubkey: sandbox.servicePubkey };
const model = note.tags.find((t) => t[0] === "model");
const MODEL_URL = model[1];
const MODEL_FILE = join(NSWP, "sites", "items", "models", `${model[3]}.glb`);
const WORLD = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = { "the hat's maker": "BitUnlock's sandbox's public test key 13, never ours", "the cancel signed as": "BitUnlock's sandbox's public test super-admin key 15" };
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`proof-in-a-world: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

// Ada's key, made for this run and kept nowhere: her pass's key, and the buyer's.
const adaKey = randomBytes(32);
const ADA = core.getPublicKey(adaKey);
const nip98 = (url, method, body) => `Nostr ${Buffer.from(JSON.stringify(core.finalizeEvent({ kind: 27235, created_at: Math.floor(Date.now() / 1000), tags: [["u", url], ["method", method], ["payload", createHash("sha256").update(body).digest("hex")]], content: "" }, adaKey))).toString("base64")}`;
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
/** What this run bought: its receipt and proof. Only this run's receipt is ever cancelled. */
let bought = null;
/** The sandbox session this run bought in: closed at the end. */
let session = null;
const sandboxBuy = async (listing) => {
  // Longer than the run: what a sandbox session bought goes when it ends, and the cancel comes near the end.
  const s = await call("POST", "/sandbox/v1/sessions", { body: { ttlSeconds: 1800 } });
  const token = s.json.token ?? s.json.sandboxToken;
  const id = s.json.sessionId ?? s.json.id ?? s.json.session?.id;
  const q = await call("POST", "/v1/quotes", { signed: true, session: id, body: { productCoordinate: listing, buyerPubkey: ADA, idempotencyKey: randomBytes(16).toString("hex") } });
  if (q.status !== 201) throw new Error(`quote ${q.status}: ${JSON.stringify(q.json).slice(0, 200)}`);
  for (const leg of q.json.legs) await call("POST", `/sandbox/v1/payments/${leg.paymentHash}/settle`, { bearer: token, session: id, body: {} });
  const u = await call("POST", `/v1/orders/${q.json.orderId}/unlock`, { signed: true, session: id, body: { idempotencyKey: randomBytes(16).toString("hex") } });
  // The sandbox session is kept until the end: what it bought is gone with it, and the cancel needs it still there.
  session = { token, id };
  if (u.status !== 200) throw new Error(`unlock ${u.status}`);
  const event = u.json.fulfillmentEvent;
  bought = { event, proof: u.json.proof ?? null, fulfillmentId: JSON.parse(event.content).fulfillmentId };
  return { event, proof: bought.proof };
};
/** The sandbox's own cancelled list, as its route serves it: asked for each page by this script. */
const asked = { Ada: 0, Ben: 0, Cal: 0 };
const cancelledFor = (name) => async () => {
  asked[name]++;
  const r = await fetch(`${base}/v1/cancelled`);
  return r.ok ? r.json() : null;
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
try {
  const relay = [note];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && (!f.ids || f.ids.includes(e.id)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const elsewhere = new Set();
  const visitor = async (name, o = {}) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((raw) => {
        let m;
        try { m = JSON.parse(String(raw)); } catch { return; }
        if (m[0] === "EVENT") {
          const e = m[1];
          if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
          ws.send(JSON.stringify(["OK", e.id, true, ""]));
          for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
        } else if (m[0] === "REQ") {
          const filters = m.slice(2);
          for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
          ws.send(JSON.stringify(["EOSE", m[1]]));
          subs.add({ ws, id: m[1], filters });
        } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
      }),
    );
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.href === MODEL_URL) return route.fulfill({ status: 200, contentType: TYPES[".glb"], headers: { "access-control-allow-origin": "*" }, body: readFileSync(MODEL_FILE) });
      // The sign-in address, the client that sent Ada and the room's connection helpers: asked by every page, and
      // never reached here. Anything else asked for is counted.
      if (url.origin === "https://bitlogin.network" || url.origin === "https://client.example" || url.hostname.endsWith(".workers.dev")) return route.abort();
      if (url.origin !== WORLD) return elsewhere.add(url.origin), route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    await ctx.exposeFunction("__trialCancelled", cancelledFor(name));
    if (o.buys) await ctx.exposeFunction("__trialSandboxBuy", (listing) => sandboxBuy(listing));
    await ctx.addInitScript(([crown, issuer, me, buys]) => {
      if (location.origin !== "https://grove.localhost") return;
      window.__nswpTrial = {
        has: buys ? [crown] : [],
        ...(me ? { me } : {}),
        lookEditor: { fromBag: true },
        selling: {
          issuers: [issuer],
          cancelled: async () => window.__trialCancelled(),
          signer: { have: async () => null, buy: async (listing) => (buys ? await window.__trialSandboxBuy(listing) : null) },
        },
      };
    }, [CROWN, ISSUER, o.me ?? null, !!o.buys]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused/i.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
    await page.goto(o.arrival ? core.buildArrivalUrl(`${WORLD}/`, { entry: "main-entrance", ...o.arrival }) : `${WORLD}/`, { timeout: 120000, waitUntil: "domcontentloaded" });
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none" && !!window.__nswpTest?.controls).catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(800);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    return { name, page, errors, ev, info: () => ev(() => window.__nswpTest.roomInfo()) };
  };
  const until = async (who, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await who.info().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await who.page.waitForTimeout(400);
    }
  };

  // Ada, by name: her pass, made by her key for this world.
  const sessionKey = randomBytes(32);
  const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(sessionKey), origin: `${WORLD}/`, createdAt: Math.floor(Date.now() / 1000), name: "Ada" }), adaKey);
  const ada = await visitor("Ada", { buys: true, me: ADA, arrival: { airlock: "https://client.example/airlock/", pass, sessionKey: hex(sessionKey) } });
  const ben = await visitor("Ben");
  await ada.ev(() => window.__nswpTest.controls.run("room-join"));
  await ada.page.waitForTimeout(2000);
  await ben.ev(() => window.__nswpTest.controls.run("room-join"));
  const seen = await until(ben, (people) => people.length === 1 && people[0].figure === "docent" && people[0].visible && people[0]);
  check("Ben sees Ada as the Docent, wearing nothing paid", !!seen && !seen.hatDrawn, seen);

  // Ada buys the Crown in "Your look"; it is worn.
  await ada.ev(() => window.__nswpTest.controls.signal("menuOpen"));
  await ada.ev(() => window.__nswpTest.controls.run("your-look-part-hat"));
  const rows = async () => ada.ev(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "your-look")?.items ?? []).map((i) => ({ id: i.id, label: i.label })));
  let look = [];
  for (let i = 0; i < 60 && !look.some((x) => /^Crown · /.test(x.label ?? "")); i++) (look = await rows()), await ada.page.waitForTimeout(250);
  await ada.ev((id) => window.__nswpTest.controls.run(id), look.find((x) => /^Crown · /.test(x.label ?? ""))?.id);
  for (let i = 0; i < 60 && !look.some((x) => x.id === "your-look-hat-buy"); i++) (look = await rows()), await ada.page.waitForTimeout(250);
  await ada.ev(() => window.__nswpTest.controls.run("your-look-hat-buy"));
  let wearing = "";
  for (let i = 0; i < 80 && wearing !== CROWN; i++) (await ada.page.waitForTimeout(250)), (wearing = await ada.ev(() => window.__nswpTest.wearing()));
  const wornAt = Date.now();
  check("Ada buys the Crown from the sandbox, and wears it", wearing === CROWN && !!bought, { wearing, bought: !!bought });
  results["this run's own receipt"] = bought && { fulfillmentId: bought.fulfillmentId, holder: ADA };
  check("the unlock answer carries a proof, 167 characters", typeof bought?.proof === "string" && bought.proof.length === 167, bought?.proof ?? null);
  // The proof, read here against the sandbox's own key, with nothing cancelled yet.
  const before = core.readCancelled(await (await fetch(`${base}/v1/cancelled`)).json(), { issuers: [ISSUER] });
  const answer = (list) => (mark) => core.cancelledAnswer(list.ok ? list.list : null, mark, Math.floor(Date.now() / 1000));
  const held = core.readProof(bought?.proof, { thing: CROWN, holder: ADA, now: Math.floor(Date.now() / 1000), cancelled: answer(before), issuers: [ISSUER] });
  check("the proof, read against the sandbox's key: held", held.ok, held);
  check("its mark is the receipt's mark on the cancelled list", held.ok && held.proof.mark === core.cancelledMark(bought.fulfillmentId), { proof: held.ok ? held.proof.mark : null, receipt: bought && core.cancelledMark(bought.fulfillmentId) });

  // Ben sees it on her head, beside its proof.
  const onHer = await until(ben, (people) => people[0]?.hatDrawn && people[0], 90000);
  results["seconds from Ada wearing it to Ben drawing it"] = onHer ? Math.round((Date.now() - wornAt) / 100) / 10 : null;
  const benSaw = (people) => people.map(({ name, wearing, hatDrawn, proofs, wornShown, figure, visible }) => ({ name, wearing, hatDrawn, proofs, wornShown, figure, visible }));
  check("Ben sees the Crown on Ada's Docent's head, beside its proof", onHer?.wearing === CROWN && onHer?.screens?.head === "hat", onHer || benSaw(await ben.info()));
  check("Ben's kit asked the sandbox's list, once", asked.Ben >= 1, asked);

  // This run's own receipt, and only it, is cancelled on the sandbox.
  console.log(`proof-in-a-world: cancelling this run's own receipt on the sandbox: ${bought?.fulfillmentId}`);
  const revoked = bought ? execFileSync(process.execPath, [ADMIN, base, "POST", `/v1/admin/fulfillments/${bought.fulfillmentId}/revoke`, JSON.stringify({ reason: "proof trial" })], { env: { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: "1", NODE_EXTRA_CA_CERTS: CA }, encoding: "utf8" }).trim() : "";
  results["the cancel, as the sandbox answered"] = revoked.slice(0, 200);
  check("the sandbox cancelled this run's receipt (200, revokedAt)", /^200 /.test(revoked) && /revokedAt/.test(revoked), revoked.slice(0, 200));
  const after = core.readCancelled(await (await fetch(`${base}/v1/cancelled`)).json(), { issuers: [ISSUER] });
  check("the sandbox's own GET /v1/cancelled lists its mark, the proof's middle part, signed by its key", after.ok && after.list.marks.has(held.ok ? held.proof.mark : "-"), after.ok ? { marks: after.list.marks.size } : after);
  const now = Math.floor(Date.now() / 1000);
  check("read against that list, the proof is cancelled", core.readProof(bought?.proof, { thing: CROWN, holder: ADA, now, cancelled: answer(after), issuers: [ISSUER] }).why === "cancelled");

  // Ben's copy of the list is minutes old: his kit asks again within the hour of drawing it (paid-shown.test.ts shows
  // that hour pass; a page's clock moved an hour on runs an hour of its frames and timers, and drops everyone).
  check("Ben's kit, its copy minutes old, has asked the list once and not again yet", asked.Ben === 1, asked);
  check("Ada still sees it on herself: her own kit isn't asked", (await ada.ev(() => window.__nswpTest.wearing())) === CROWN);

  // Cal, coming in after, never sees it on her.
  const cal = await visitor("Cal");
  await cal.ev(() => window.__nswpTest.controls.run("room-join"));
  const calSees = await until(cal, (people) => people.find((p) => p.figure === "docent" && p.visible && p.wearing === CROWN), 30000);
  await cal.page.waitForTimeout(4000);
  const calNow = (await cal.info()).find((p) => p.wearing === CROWN);
  check("Cal, coming in after, is told the Crown and its proof; his kit, having read the list, answers that it isn't drawn, and never draws it", !!calSees && calNow?.proofs >= 1 && calNow?.wornShown?.paid === true && calNow?.wornShown?.shows === false && !calNow?.hatDrawn && asked.Cal >= 1, { cal: benSaw(await cal.info()), asked });

  for (const v of [ada, ben, cal]) check(`${v.name}: no page errors, no shader errors, nothing refused by the content rules`, v.errors.length === 0, v.errors);
  check("the pages fetched nothing from anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
  if (session) await call("DELETE", "/sandbox/v1/session", { bearer: session.token, session: session.id });
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`proof-in-a-world: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("proof-in-a-world: all passed");
