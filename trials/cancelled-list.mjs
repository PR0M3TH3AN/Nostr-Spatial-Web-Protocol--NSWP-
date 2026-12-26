// The list of cancelled receipts, read by the kit from BitUnlock's own server code, on a page at another address
// (protocol/10-identity.md, "The receipts taken back"): so a browser's rules for reading across addresses are met too.
// - one receipt on the list answers "cancelled", any other "clear";
// - one given back counts again, on the same page, once the list is an hour old;
// - a list split into parts is read by its parts;
// - with the server stopped: the copy the device kept still answers on the next visit, and a device that keeps nothing
//   takes the same signed note from a relay (a stand-in here).
//
// All of it on this machine: an empty database, a key made for the run, one made-up receipt. Nothing is bought.
//
//   BITUNLOCK=<a checkout of BitUnlock with its packages installed> node trials/cancelled-list.mjs [--no-browser]
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { ROOT, SEALED } from "./lib.mjs";

const BITUNLOCK = process.env.BITUNLOCK;
const wrangler = BITUNLOCK && join(BITUNLOCK, "node_modules/.bin/wrangler");
if (!wrangler || !existsSync(wrangler)) {
  console.error("cancelled-list: BITUNLOCK must name a checkout of BitUnlock with its packages installed.");
  process.exit(2);
}
const PORT = Number(process.env.PORT ?? 8791);
const base = `http://127.0.0.1:${PORT}`;
const kept = mkdtempSync(join(tmpdir(), "nswp-cancelled-list-"));
const theirs = createRequire(join(BITUNLOCK, "package.json"));
const { generateSecretKey, getPublicKey } = theirs("nostr-tools/pure");
const { nsecEncode } = theirs("nostr-tools/nip19");
const key = generateSecretKey();
const issuer = { name: "BitUnlock's own code", service: base, pubkey: getPublicKey(key) };
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" };
const config = join(kept, "wrangler.json");
writeFileSync(config, JSON.stringify({
  name: "nswp-cancelled-list-trial",
  main: join(BITUNLOCK, "src/index.ts"),
  compatibility_date: "2026-07-15",
  workers_dev: false,
  vars: { CANCELLED_LIST: "true", SERVICE_POLICY_VERSION: "trial-v1", SERVICE_POLICY_EFFECTIVE_AT: "1795000000", SERVICE_POLICY_STATUS: "active", BITUNLOCK_FEE_BPS: "100", BITUNLOCK_FEE_MIN_SATS: "10", BITUNLOCK_FEE_MAX_SATS: "5000", SERVICE_RELAYS: '["wss://relay.invalid"]', CORS_ALLOWED_ORIGINS: "*" },
  ratelimits: [{ name: "EDGE_RATE_LIMITER", namespace_id: "2098", simple: { limit: 300, period: 60 } }],
  durable_objects: { bindings: [{ name: "ORDER_COORDINATOR", class_name: "OrderCoordinator" }] },
  migrations: [{ tag: "v1", new_sqlite_classes: ["OrderCoordinator"] }],
  d1_databases: [{ binding: "DB", database_name: "nswp-cancelled-list-trial", database_id: "00000000-0000-0000-0000-000000000000", migrations_dir: join(BITUNLOCK, "migrations") }],
}));
const vars = join(kept, "vars");
writeFileSync(vars, `SERVICE_NSEC=${nsecEncode(key)}\nSERVICE_PUBKEY=${issuer.pubkey}\nSERVICE_BASE_URL=${base}\n`, { mode: 0o600 });

/** One change to the trial's own database. */
const sql = (text, ...values) => {
  const at = join(kept, "v3/d1/miniflare-D1DatabaseObject");
  const file = readdirSync(at).find((f) => /^[0-9a-f]{64}\.sqlite$/.test(f));
  const db = new DatabaseSync(join(at, file), { enableForeignKeyConstraints: false, timeout: 5000 });
  try {
    return db.prepare(text).run(...values).changes;
  } finally {
    db.close();
  }
};
/** Until the server itself says what was changed: it may hand out an answer up to a minute old, or five at most. */
const served = async (is) => {
  for (let i = 0; i < 100; i++) {
    if (await is(await fetch(`${base}/v1/cancelled`, { cache: "no-store" }))) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("the server never said what was changed in its database");
};
let failed = 0;
const check = (name, ok, said) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${said === undefined ? "" : `: ${JSON.stringify(said)}`}`);
  if (!ok) failed++;
};
const RECEIPT = "fulfillment_nswp_trial_given_back";
let server, pages, browser;
try {
  const made = spawnSync(wrangler, ["d1", "migrations", "apply", "DB", "--local", "--persist-to", kept, "-c", config], { cwd: kept, env, encoding: "utf8" });
  if (made.status !== 0) throw new Error(`the database wasn't made: ${made.stderr || made.stdout}`);
  sql(
    `INSERT INTO fulfillments (fulfillment_id, order_id, tenant_id, product_coordinate, buyer_pubkey, claim_epoch, buyer_envelope, first_fulfilled_at, last_retrieved_at, access_period_key, revoked_at)
     VALUES (?, 'order_nswp_trial_1', 'tenant_trial', ?, ?, 0, 'made up for a trial', 1795000000, 1795000000, 'perpetual', 1795000001)`,
    RECEIPT, `37303:${"a".repeat(64)}:trial-hat`, "b".repeat(64),
  );
  server = spawn(wrangler, ["dev", "-c", config, "--local", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", kept, "--env-file", vars, "--log-level", "warn", "--show-interactive-dev-session=false"], { cwd: kept, env, stdio: ["ignore", "inherit", "inherit"] });
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/v1/cancelled`).catch((e) => e);
    if (up.ok) break;
    if (i > 120 || server.exitCode !== null) throw new Error(`BitUnlock's server didn't answer: ${up.status ?? up}`);
    await new Promise((r) => setTimeout(r, 500));
  }

  const kitFile = join(kept, "kit.mjs");
  await build({ stdin: { contents: 'export { createCancelled, fetchCancelled } from "./packages/sdk/src/cancelled.ts"; export { cancelledMark, readCancelled } from "@nswp/core";', resolveDir: ROOT, loader: "ts" }, bundle: true, format: "esm", outfile: kitFile, logLevel: "error" });
  let run;
  if (process.argv.includes("--no-browser")) {
    globalThis.kit = await import(pathToFileURL(kitFile).href);
    const held = new Map();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => void held.set(k, v), removeItem: (k) => void held.delete(k) } });
    run = (fn, arg) => fn(arg);
  } else {
    const { readFileSync } = await import("node:fs");
    pages = createServer((req, res) => {
      const script = req.url === "/kit.mjs";
      res.writeHead(200, { "content-type": script ? "text/javascript" : "text/html" });
      res.end(script ? readFileSync(kitFile) : "<!doctype html><title>A world at another address</title>");
    });
    await new Promise((r) => pages.listen(0, "127.0.0.1", r));
    const { chromium } = await import("playwright-core");
    browser = await chromium.launch({ channel: "chrome", args: [...SEALED("127.0.0.1")] });
    const tab = await browser.newPage();
    const world = `http://127.0.0.1:${pages.address().port}/`;
    run = async (fn, arg) => {
      // Each asking is a visit of its own: the page is loaded anew, and only what the device kept is left.
      await tab.goto(world);
      await tab.evaluate(async () => void (globalThis.kit = await import("/kit.mjs")));
      return tab.evaluate(fn, arg);
    };
  }

  const first = await run(async ({ issuer, id }) => {
    const { createCancelled, cancelledMark } = globalThis.kit;
    const lists = createCancelled({ issuers: [issuer], relays: null });
    const [mark, other] = [cancelledMark(id), cancelledMark("fulfillment_never_sold")];
    await lists.refresh(issuer.pubkey, mark);
    return { onIt: lists.answer(mark, issuer.pubkey), other: lists.answer(other, issuer.pubkey), kept: JSON.parse(localStorage.getItem("nswp:cancelled") ?? "[]") };
  }, { issuer, id: RECEIPT });
  check(`${browser ? "a page at another address" : "without a browser, the kit"} reads the list: the one on it is cancelled, another is clear`, first.onIt === "cancelled" && first.other === "clear", { onIt: first.onIt, other: first.other });
  check("and keeps it on the device", first.kept.length === 1);
  const says = JSON.parse(first.kept[0]?.content ?? "{}");
  console.log(`note its list may be used for ${(says.validUntil - says.issuedAt) / 86_400} day(s)`);

  const back = await run(async ({ issuer, id }) => {
    const { createCancelled, cancelledMark } = globalThis.kit;
    let later = 0;
    const lists = createCancelled({ issuers: [issuer], relays: null, now: () => Math.floor(Date.now() / 1000) + later });
    const mark = cancelledMark(id);
    const before = lists.answer(mark, issuer.pubkey);
    globalThis.giveBack = async () => {
      later = 3600;
      const heard = new Promise((r) => { lists.onChange(() => r(true)); setTimeout(() => r(false), 15_000); });
      lists.answer(mark, issuer.pubkey);
      return { heard: await heard, after: lists.answer(mark, issuer.pubkey) };
    };
    return before;
  }, { issuer, id: RECEIPT });
  await new Promise((r) => setTimeout(r, 1100)); // a newer list is one signed in a later second
  const freed = sql("UPDATE fulfillments SET revoked_at = NULL WHERE fulfillment_id = ?", RECEIPT);
  await served(async (res) => res.ok && JSON.parse((await res.json()).content).cancelled.length === 0);
  const tabNow = browser?.contexts()[0].pages()[0];
  const after = tabNow ? await tabNow.evaluate(() => globalThis.giveBack()) : await globalThis.giveBack();
  check("given back: the same page asks again once its list is an hour old, and it counts again", freed === 1 && back === "cancelled" && after.heard && after.after === "clear", { back, ...after });

  sql("UPDATE fulfillments SET revoked_at = 1795000002 WHERE fulfillment_id = ?", RECEIPT);
  sql("INSERT INTO cancelled_list_split (id, split_at) VALUES (1, 1800000000)");
  await served((res) => res.status === 409);
  const split = await run(async ({ issuer, id }) => {
    const { createCancelled, fetchCancelled, cancelledMark } = globalThis.kit;
    const lists = createCancelled({ issuers: [issuer], relays: null, storage: null });
    const mark = cancelledMark(id);
    const other = `${mark[0]}${"0".repeat(31)}`;
    await lists.refresh(issuer.pubkey, mark);
    return { whole: await fetchCancelled(issuer), onIt: lists.answer(mark, issuer.pubkey), other: lists.answer(other, issuer.pubkey), part: await fetchCancelled(issuer, mark[0]) };
  }, { issuer, id: RECEIPT });
  check("once split, the page is told so, and reads the part", split.whole === "cancelled_list_split" && split.onIt === "cancelled" && split.other === "clear", { whole: split.whole, onIt: split.onIt, other: split.other });

  server.kill("SIGTERM");
  await new Promise((r) => (server.exitCode !== null || server.signalCode ? r() : server.once("exit", r)));
  const silent = await run(async ({ issuer, id, note }) => {
    const { createCancelled, cancelledMark } = globalThis.kit;
    const mark = cancelledMark(id);
    const device = createCancelled({ issuers: [issuer], relays: null }).answer(cancelledMark("fulfillment_never_sold"), issuer.pubkey);
    const asked = [];
    const bare = createCancelled({ issuers: [issuer], storage: null, relays: async (_, names) => (asked.push(names), [note]) });
    const start = performance.now();
    await bare.refresh(issuer.pubkey, mark);
    return { device, relay: bare.answer(mark, issuer.pubkey), asked, ms: Math.round(performance.now() - start) };
  }, { issuer, id: RECEIPT, note: split.part });
  check("the server stopped: the copy kept on the device still answers", silent.device === "clear", silent.device);
  check("and one with none takes the same note from a relay", silent.relay === "cancelled" && silent.asked.length === 1, { relay: silent.relay, asked: silent.asked, ms: silent.ms });
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 900));
} finally {
  await browser?.close();
  pages?.close();
  if (server && server.exitCode === null && !server.signalCode) {
    server.kill("SIGTERM");
    await new Promise((r) => server.once("exit", r));
  }
  rmSync(kept, { recursive: true, force: true });
}
console.log(failed ? `cancelled-list: ${failed} failed` : "cancelled-list: all passed");
process.exit(failed ? 1 : 0);
