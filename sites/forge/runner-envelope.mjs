// Offline preparation by the desktop operator. Never ship the host configuration,
// owner address, command key or plain invitation in a site release.
import { getPublicKey, isPublicKey, nowSeconds, sealMessage, wrapSeal } from "@nswp/core";
import { decode } from "nostr-tools/nip19";
import { createInvite } from "./src/review-mail.ts";
import { RUNNER_PREFIX } from "./src/review-runner.ts";

export function runnerOwner(config, key) {
  const owners = Array.isArray(config.owners) ? config.owners : String(config.owners ?? "").split(",");
  if (owners.length !== 1 || typeof owners[0] !== "string")
    throw Error("Expected one runner account. Use --invite for a shared runner.");
  const address = owners[0].trim();
  const owner = address.startsWith("npub1") ? decode(address).data : address;
  if (!isPublicKey(owner) || owner === getPublicKey(key)) throw Error("Invalid runner owner.");
  return owner;
}

export function prepareRunner(config, key) {
  const owner = runnerOwner(config, key);
  const now = nowSeconds();
  const sealed = sealMessage({secretKey: key, to: owner, text: RUNNER_PREFIX + createInvite(key), now});
  const wrap = sealed && wrapSeal(sealed.seals[0], owner, {now});
  if (!wrap) throw Error("Could not seal the desktop inbox.");
  const {kind, created_at, content, pubkey, sig, id} = wrap;
  return {kind, created_at, content, pubkey, sig, id};
}
