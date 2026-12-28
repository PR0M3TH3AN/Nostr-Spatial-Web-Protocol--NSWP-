// The kit's selling (packages/sdk/src/selling.ts) against BitUnlock's own sandbox: pretend sats, a real service and
// real signatures (docs/plans/selling-a-paid-item-and-skin.md, step 1). The sandbox's test hat, sold through a test
// platform, is bought the way BitUnlock bought it: a sandbox session; a quote signed by the buyer (NIP-98); each leg
// settled; unlock. A stand-in sign-in address here does those steps, as BitLogin will. The kit itself:
// - says the hat is for sale, at its price, from the hat's own signed note;
// - is told "not known", then "for sale" where the buyer has no receipt;
// - believes the purchase only on the second-form receipt the sandbox signs, checked by the kit (the sandbox's key
//   passed in as this trial's issuer: nothing as shipped believes it);
// - says it is the buyer's, and believes it of nobody else.
//
// Needs BitUnlock's sandbox running and its state file (`~/.local/state/bitunlock/sandbox-platform.json`, BitUnlock's:
// read here, never changed). A fresh buyer key is made for each run and kept nowhere.
//
//   npx tsx trials/selling-sandbox.ts
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import { finalizeEvent, getPublicKey, readReceipt, type NostrEvent } from "../packages/core/src/index.js";
import { createSelling, salePrice, type SellingSigner } from "../packages/sdk/src/selling.js";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the sandbox's own certificate, on this machine only
const STATE = join(homedir(), ".local", "state", "bitunlock", "sandbox-platform.json");
if (!existsSync(STATE)) {
  console.log(`selling-sandbox: no ${STATE}; BitUnlock's sandbox isn't set up here. Nothing was tried.`);
  process.exit(0);
}
const sandbox = JSON.parse(readFileSync(STATE, "utf8")) as { endpoint: string; servicePubkey: string; hatNote: NostrEvent };
const base = sandbox.endpoint.replace(/\/$/, "");
const health = await fetch(`${base}/health`).then((r) => r.json() as Promise<{ sandbox?: boolean }>, () => null);
if (!health?.sandbox) {
  console.log(`selling-sandbox: ${base} isn't answering as a sandbox. Nothing was tried.`);
  process.exit(0);
}
const HAT = `${sandbox.hatNote.kind}:${sandbox.hatNote.pubkey}:${sandbox.hatNote.tags.find((t) => t[0] === "d")![1]}`;
const serviceUrl = sandbox.hatNote.tags.find((t) => t[0] === "br:unlock-service")?.[1] ?? base;
const issuers = [{ name: "BitUnlock's sandbox", service: serviceUrl, pubkey: sandbox.servicePubkey }];

const results: Record<string, unknown> = {};
const fail: string[] = [];
const check = (name: string, ok: boolean, got?: unknown) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`selling-sandbox: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const buyerKey = randomBytes(32);
const BUYER = getPublicKey(buyerKey);
/** A NIP-98 header for one request, signed by the buyer. */
const nip98 = (url: string, method: string, body: string) => {
  const e = finalizeEvent({ kind: 27235, created_at: Math.floor(Date.now() / 1000), tags: [["u", url], ["method", method], ["payload", createHash("sha256").update(body).digest("hex")]], content: "" }, buyerKey);
  return `Nostr ${Buffer.from(JSON.stringify(e)).toString("base64")}`;
};
const call = async (method: string, path: string, o: { body?: unknown; bearer?: string; session?: string; signed?: boolean } = {}) => {
  const url = `${base}${path}`;
  const body = o.body === undefined ? "" : JSON.stringify(o.body);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (o.bearer) headers.authorization = `Bearer ${o.bearer}`;
  if (o.signed) headers.authorization = nip98(url, method, body);
  if (o.session) headers["x-bitunlock-sandbox-session"] = o.session;
  const res = await fetch(url, { method, headers, ...(body ? { body } : {}) });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json: json as Record<string, unknown> };
};

/** The stand-in sign-in address: what BitLogin's `buy` and `have` will do, against the sandbox. */
let session: { token: string; id: string } | null = null;
const held: NostrEvent[] = [];
const legsPaid: unknown[] = [];
const standIn: SellingSigner = {
  async have() {
    return null; // a new buyer holds nothing yet
  },
  async buy(listing) {
    const s = await call("POST", "/sandbox/v1/sessions", { body: { ttlSeconds: 600 } });
    const token = (s.json.token ?? s.json.sandboxToken) as string;
    const id = (s.json.sessionId ?? s.json.id ?? (s.json.session as { id?: string } | undefined)?.id) as string;
    results["the sandbox session"] = s.status;
    if (!token || !id) throw new Error(`no session: ${JSON.stringify(s.json).slice(0, 200)}`);
    session = { token, id };
    const q = await call("POST", "/v1/quotes", { signed: true, session: id, body: { productCoordinate: listing, buyerPubkey: BUYER, idempotencyKey: randomBytes(16).toString("hex") } });
    if (q.status !== 201) throw new Error(`quote ${q.status}: ${JSON.stringify(q.json).slice(0, 300)}`);
    const legs = q.json.legs as { role: string; amountSats: number; paymentHash: string; label?: string }[];
    for (const leg of legs) {
      const paid = await call("POST", `/sandbox/v1/payments/${leg.paymentHash}/settle`, { bearer: token, session: id, body: {} });
      legsPaid.push({ role: leg.role, label: leg.label ?? null, sats: leg.amountSats, settled: paid.status });
    }
    const u = await call("POST", `/v1/orders/${q.json.orderId as string}/unlock`, { signed: true, session: id, body: { idempotencyKey: randomBytes(16).toString("hex") } });
    if (u.status !== 200) throw new Error(`unlock ${u.status}: ${JSON.stringify(u.json).slice(0, 300)}`);
    const receipt = u.json.fulfillmentEvent as NostrEvent;
    held.push(receipt);
    return { event: receipt } as never;
  },
};

const selling = createSelling({ note: (t) => (t === HAT ? sandbox.hatNote : null), signer: () => standIn, me: () => BUYER, issuers, open: true });
const first = selling.answer(HAT);
check("the hat is for sale, from its own signed note, at its price", first.is === "not-known" && first.thing.sats === 1000, first);
results["its price, in words"] = first.is === "not-known" ? salePrice(first.thing) : null;
await new Promise((ok) => setTimeout(ok, 50));
check("with no receipt, it is for sale", selling.answer(HAT).is === "for-sale", selling.answer(HAT));
const bought = await selling.buy(HAT).catch((e: unknown) => ({ ok: false, said: String(e) }));
results["the legs, as the sandbox planned and settled them"] = legsPaid;
check("bought through the sandbox: the kit says it is the buyer's", bought.ok, bought);
const after = selling.answer(HAT);
check("it is the buyer's, on the receipt the kit checked", after.is === "yours", after);
const r = held[0] ? readReceipt(held[0], { listing: HAT, buyer: BUYER, issuers }) : null;
check("the receipt is BitUnlock's second form: the hat itself, its maker, the platform as seller, paid", !!r?.ok && r.receipt.form === 2 && r.receipt.maker === sandbox.hatNote.pubkey && r.receipt.listing === HAT && r.receipt.acquired === "bought", r);
check("the kit as shipped doesn't believe a sandbox receipt", held[0] ? !readReceipt(held[0], { listing: HAT, buyer: BUYER }).ok : false);
const SOMEONE_ELSE = getPublicKey(randomBytes(32));
const someoneElse = createSelling({ note: (t) => (t === HAT ? sandbox.hatNote : null), signer: () => ({ have: async () => ({ event: held[0] }) as never, buy: async () => null }), me: () => SOMEONE_ELSE, issuers });
someoneElse.answer(HAT);
await new Promise((ok) => setTimeout(ok, 50));
check("shown the buyer's receipt, the kit doesn't believe it of anyone else", someoneElse.answer(HAT).is === "for-sale", someoneElse.answer(HAT));
if (session) await call("DELETE", "/sandbox/v1/session", { bearer: (session as { token: string; id: string }).token, session: (session as { token: string; id: string }).id });

console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`selling-sandbox: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("selling-sandbox: all passed");
