// A paid thing in a world's Bag (docs/plans/selling-a-paid-item-and-skin.md, step 1): this checkout's Grove, at this
// machine's own network address, under its own rules, with a stand-in relay. The visitor has in their bag a mug sold
// through a platform: its own note carries the mug's words and the selling service's tags (signed by a test maker).
// Their sign-in address is a stand-in (`__nswpTrial.selling`): it holds nothing, and `buy` answers with a receipt in
// BitUnlock's second form signed by a test service, which the page is told to believe. The page itself:
// - shows the mug's tile with its price, and "Buy" where Hold would be; nothing holds it;
// - buys it on a press, believing it only on the receipt it checked;
// - then says "You have this", and holds it: its model, fetched and checked by its hash, in the visitor's hand.
// And first, as every world is while the kit's SELLING_OPEN is false: nothing is sold, so the same mug says it is for
// sale and not here, has no "Buy", and one press on it holds nothing and fetches nothing. Twice: where their sign-in
// address says they don't have it, and where nobody answers, which is said as that, with "Check again".
// The selling service is asked for one thing only, once they have a receipt: its list of cancelled receipts. It is
// silent here, and the mug stays theirs.
// The trial against BitUnlock's own sandbox, with real signatures over pretend sats, is trials/selling-sandbox.ts.
//
//   npm run build && npm run trial -- trials/selling-in-a-world.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createHash } from "node:crypto";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`selling-in-a-world: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const key = (label) => createHash("sha256").update(`nswp trial selling ${label}`).digest();
const MAKER_KEY = key("maker");
const SERVICE_KEY = key("service");
const MAKER = core.getPublicKey(MAKER_KEY);
const SERVICE = core.getPublicKey(SERVICE_KEY);
const PLATFORM = core.getPublicKey(key("platform"));
const VISITOR = "e".repeat(64); // the Grove's stand-in visitor, on this machine only
const ISSUER = { name: "A test service", service: "https://unlock.test", pubkey: SERVICE };
const T = Math.floor(Date.now() / 1000);
const mug = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "tin-mug");
const MUG_FILE = join(NSWP, "sites", "items", "models", `${mug.model.sha256}.glb`);
const words = core.buildItem({ d: "a-paid-mug", title: "A paid mug", model: mug.model, size: mug.size, behaviors: ["holdable"], fits: ["hand-right", "hand-left", "place"], now: T - 60 });
const sale = [["price", "1000", "SAT"], ["br:status", "active"], ["br:delivery", "seller-unlock-service-v1"], ["br:delivery-mode", "access"], ["br:unlock-service", ISSUER.service], ["br:unlock-service-pubkey", SERVICE], ["nswp:platform", PLATFORM], ["nswp:share", PLATFORM, "800", "platform"], ["nswp:share", MAKER, "9200", "maker"]];
const note = core.finalizeEvent({ ...words, tags: [...words.tags, ...sale] }, MAKER_KEY);
const PAID = `37303:${MAKER}:a-paid-mug`;
const receiptFor = (listing) => {
  const fulfillmentId = `fulfillment_trial_${Date.now()}`;
  const doc = { schemaVersion: 2, protocolVersion: "seller-unlock-service-v1", accessPolicy: "perpetual-v1", status: "active", acquired: "bought", paidBy: "ecash", holderPubkey: VISITOR, tenantId: "tenant_trial_000001", sellerPubkey: PLATFORM, makerPubkey: MAKER, platformTerms: "7".repeat(64), productCoordinate: listing, orderId: "order_trial_0000000001", fulfillmentId, claimEpoch: 1, shareMarks: ["a".repeat(64)], issuedAt: T };
  return core.finalizeEvent({ kind: 30078, created_at: T, tags: [["d", `bitunlock:entitlement:v2:${fulfillmentId}`]], content: JSON.stringify(doc) }, SERVICE_KEY);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const origin = `https://${HOST}:4396`;
const bought = [];
/**
 * One visit to the Grove. `open`: this world sells, through the trial's stand-in sign-in address. `none`: it sells
 * nothing, as every world while SELLING_OPEN is false, and that address answers that they don't have the mug. `silent`:
 * the same, with nobody to ask.
 */
const visit = async (way) => {
  const open = way === "open";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 700 } });
  const relay = [note];
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "REQ") {
        for (const e of relay) if (m.slice(2).some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
      } else if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
    }),
  );
  const rules = siteRules(DIST);
  const elsewhere = new Set();
  /** What the selling service was asked: the method, the address and anything sent. */
  const service = [];
  const fetchedModel = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === "https://bitlogin.network" || url.hostname.endsWith(".workers.dev")) return route.abort();
    if (url.href === mug.model.url) return fetchedModel.push(url.pathname), fulfill(route, { status: 200, contentType: TYPES[".glb"], headers: { "access-control-allow-origin": "*" }, body: readFileSync(MUG_FILE) });
    if (url.origin === ISSUER.service) return service.push(`${route.request().method()} ${url.pathname}${url.search}${route.request().postData() ?? ""}`), route.abort();
    if (url.origin !== origin) return elsewhere.add(url.origin), route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
  });
  // The stand-in sign-in address: it holds nothing, and buying answers with a receipt the test service signed.
  await ctx.exposeFunction("__trialBuy", (listing) => {
    bought.push(listing);
    return receiptFor(listing);
  });
  await ctx.addInitScript(([paid, issuer, way]) => {
    window.__nswpTrial = {
      has: [paid],
      ...(way !== "silent" ? { selling: { open: way === "open", issuers: [issuer], signer: { have: async () => null, buy: async (listing) => ({ event: await window.__trialBuy(listing) }) } } } : {}),
    };
  }, [PAID, ISSUER, way]);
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
  const bag = () => ev(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items ?? []).map((i) => ({ id: i.id, label: i.label, kind: i.kind })));
  const until = async (ok, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const rows = await bag();
      if (ok(rows) || Date.now() > end) return rows;
      await page.waitForTimeout(250);
    }
  };
  const tileOf = (rows) => rows.find((r) => r.kind === "tile" && /paid mug/i.test(r.label ?? ""));
  if (!open) {
    // Selling closed: the same mug, whose note says it is for sale, is shown as that, and isn't handed out.
    const rows = await until((r) => /for sale/.test(tileOf(r)?.label ?? ""));
    const tile = tileOf(rows);
    check(`closed, ${way}: its tile says it is for sale, not here yet`, tile?.label === "A paid mug: for sale, not here yet", tile);
    await ev((id) => window.__nswpTest.controls.run(id), tile?.id);
    const said = way === "none" ? "This world can't sell this yet." : "Can't check right now whether this is yours. It tries again by itself.";
    const chosen = await until((r) => r.some((x) => x.id === "bag-not-sold-here" && x.label === said));
    const offered = chosen.filter((r) => ["bag-buy", "bag-yours", "bag-hold", "bag-away"].includes(r.id));
    check(`closed, ${way}: chosen, it says "${said}", with no Buy and no Hold`, chosen.some((r) => r.id === "bag-not-sold-here" && r.label === said) && !offered.length, chosen.filter((r) => r.kind !== "tile"));
    check(`closed, ${way}: "Check again" is there only where nobody answered`, chosen.some((r) => r.id === "bag-check-again") === (way === "silent"), chosen.filter((r) => r.kind !== "tile"));
    await page.waitForTimeout(1500);
    const onView = await ev(() => window.__nswpTest.heldOnView());
    check(`closed, ${way}: nothing is in their hand, its model wasn't fetched, and nothing was bought`, !onView && !fetchedModel.length && bought.length === 0, { onView, fetchedModel, bought });
    check(`closed, ${way}: no page errors`, errors.length === 0, errors);
    check(`closed, ${way}: nothing was fetched from anywhere else, and the selling service was asked nothing`, elsewhere.size === 0 && service.length === 0, { elsewhere: [...elsewhere], service });
    await ctx.close();
    return;
  }
  let rows = await until((r) => /for sale/.test(tileOf(r)?.label ?? ""));
  const tile = tileOf(rows);
  check("its tile says it is for sale, at its price", tile?.label === "A paid mug: for sale, 1,000 sats", tile);
  await ev((id) => window.__nswpTest.controls.run(id), tile?.id);
  rows = await until((r) => r.some((x) => x.id === "bag-buy" && /^Buy /.test(x.label)));
  check(`chosen, it offers "Buy" with its price, where Hold would be`, rows.some((r) => r.id === "bag-buy" && r.label === "Buy A paid mug · 1,000 sats") && !rows.some((r) => r.id === "bag-hold"), rows.filter((r) => r.kind !== "tile"));
  await page.waitForTimeout(1500);
  check("nothing has fetched its model or put it in a hand", fetchedModel.length === 0 && (await ev(() => window.__nswpTest.heldOnView())) === null, { fetchedModel });
  check("before it is bought, the selling service is asked nothing", service.length === 0, service);
  await ev(() => window.__nswpTest.controls.run("bag-buy"));
  rows = await until((r) => r.some((x) => x.id === "bag-yours"));
  check("one press buys it, through the sign-in address, and the Bag says it is theirs", bought.length === 1 && bought[0] === PAID && rows.some((r) => r.id === "bag-yours" && r.label === "You have this"), { bought, rows: rows.filter((r) => r.kind !== "tile") });
  check("it is held as any thing of theirs is", rows.some((r) => r.id === "bag-hold"), rows.filter((r) => r.kind !== "tile"));
  await ev(() => window.__nswpTest.controls.run("bag-hold"));
  let onView = null;
  for (let i = 0; i < 40 && !onView; i++) {
    await page.waitForTimeout(250);
    onView = await ev(() => window.__nswpTest.heldOnView());
  }
  check("held: its model, fetched and checked by its hash, is in the visitor's hand", !!onView && fetchedModel.length > 0, { onView, fetchedModel });
  check("no page errors, no shader errors, nothing refused by the content rules", errors.length === 0, errors);
  check("nothing was fetched from anywhere else", elsewhere.size === 0, [...elsewhere]);
  check("the selling service was asked for its list of cancelled receipts, once, and for nothing else", service.length === 1 && service[0] === `GET ${core.CANCELLED_ROUTE}`, service);
  await ctx.close();
};
try {
  await visit("none");
  await visit("silent");
  await visit("open");
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`selling-in-a-world: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("selling-in-a-world: all passed");
