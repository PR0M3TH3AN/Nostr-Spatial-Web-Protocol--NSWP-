// The kit's reader of the cancelled list (packages/core/src/cancelled.ts, packages/sdk/src/cancelled.ts) against
// BitUnlock's own sandbox: its real route and its real signature (docs/plans/selling-a-paid-item-and-skin.md, "A
// receipt taken back"). Read only: nothing is cancelled, stopped or bought here.
// - `GET /v1/cancelled` answers with the signed note itself, which the kit reads (the sandbox's key passed in as this
//   trial's issuer: nothing as shipped believes it);
// - the kit's keeper, asked about a mark, fetches it once by itself and answers from it;
// - a mark on the list answers "cancelled", and one not on it "clear".
//
// Needs BitUnlock's sandbox running and its state file (`~/.local/state/bitunlock/sandbox-platform.json`, BitUnlock's:
// read here, never changed).
//
//   npx tsx trials/cancelled-sandbox.ts
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { cancelledMark, readCancelled } from "../packages/core/src/index.js";
import { createCancelled, fetchCancelled } from "../packages/sdk/src/cancelled.js";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the sandbox's own certificate, on this machine only
const STATE = join(homedir(), ".local", "state", "bitunlock", "sandbox-platform.json");
if (!existsSync(STATE)) {
  console.log(`cancelled-sandbox: no ${STATE}; BitUnlock's sandbox isn't set up here. Nothing was tried.`);
  process.exit(0);
}
const sandbox = JSON.parse(readFileSync(STATE, "utf8")) as { endpoint: string; servicePubkey: string };
const base = sandbox.endpoint.replace(/\/$/, "");
const health = await fetch(`${base}/health`).then((r) => r.json() as Promise<{ sandbox?: boolean }>, () => null);
if (!health?.sandbox) {
  console.log(`cancelled-sandbox: ${base} isn't answering as a sandbox. Nothing was tried.`);
  process.exit(0);
}
const issuer = { name: "BitUnlock's sandbox", service: base, pubkey: sandbox.servicePubkey };
const fail: string[] = [];
const check = (name: string, ok: boolean, said?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${said === undefined ? "" : `: ${JSON.stringify(said)}`}`);
  if (!ok) fail.push(name);
};

const note = await fetchCancelled(issuer);
const read = readCancelled(note, { issuers: [issuer] });
check("the route answers the signed note itself, and the kit reads it", read.ok, read.ok ? { id: (note as { id: string }).id, entries: read.list.marks.size, validFor: read.list.validUntil - read.list.issuedAt } : read);
if (read.ok) {
  // How long is the service's own choice (protocol/10-identity.md): a day at first, seven since.
  check("validUntil is a day or more after issuedAt", read.list.validUntil - read.list.issuedAt >= 86_400, read.list.validUntil - read.list.issuedAt);
  check("it is the whole list, not a part", read.list.part === null);
  const now = Math.floor(Date.now() / 1000);
  check("it was issued just now (built on request, or cached five minutes)", Math.abs(now - read.list.issuedAt) <= 400, now - read.list.issuedAt);
  const keeper = createCancelled({ issuers: [issuer] });
  const stranger = cancelledMark(`fulfillment_trial_never_sold_${now}`);
  check("the keeper knows nothing before it has fetched", keeper.answer(stranger, issuer.pubkey) === "unknown");
  await keeper.refresh(issuer.pubkey, stranger);
  check("then a mark not on the list is clear", keeper.answer(stranger, issuer.pubkey) === "clear");
  const first = [...read.list.marks.keys()][0];
  if (first) check("and a mark on it is cancelled", keeper.answer(first, issuer.pubkey) === "cancelled", first);
  else console.log("note nothing is cancelled on the sandbox yet, so no mark on the list was asked about");
}
console.log(fail.length ? `cancelled-sandbox: ${fail.length} failed` : "cancelled-sandbox: all passed");
process.exit(fail.length ? 1 : 0);
