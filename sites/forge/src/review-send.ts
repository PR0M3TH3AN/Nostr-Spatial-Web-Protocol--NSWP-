// Two separate choices: keep a review in account saves, or address one copy to a reviewer.
// The URL is a pairing proposal only. Neither arrival nor account sync requests Messages.
import {
  DEFAULT_RELAYS,
  MESSAGE_RELAYS_KIND,
  isSealAsked,
  publishEvent,
  queryRelays,
  readMessageRelays,
  verifyEvent,
  wrapSeal,
} from "@nswp/core";
import type { WorldSigner } from "nswp-sdk/three";
import { askOwn } from "../../../packages/sdk/src/relay-book.js";
import { account } from "./cloud.js";
import type { Comment } from "./comments.js";
import { localPrefix } from "./library.js";
import { mailParts, readInvite } from "./review-mail.js";

const slot = (owner: string) => localPrefix(owner) + "reviewer:v1";
const proposed = () => new URLSearchParams(location.hash.slice(1)).get("forge-inbox");
function ownerOf(s: WorldSigner) {
  const owner = account(s);
  if (!owner) throw Error("Sign in with BitLogin first.");
  return owner;
}
export function reviewer(s: WorldSigner) {
  const owner = account(s);
  if (!owner) return null;
  try {
    const stored = localStorage.getItem(slot(owner));
    const invite = proposed() ?? stored;
    if (!invite) return null;
    return { ...readInvite(invite), paired: invite === stored };
  } catch {
    return null; // A broken invite must never select another recipient.
  }
}
function clearProposal() {
  const url = new URL(location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  params.delete("forge-inbox");
  url.hash = params.toString();
  history.replaceState(history.state, "", url);
}
export function pairReviewer(s: WorldSigner, expected?: string) {
  const owner = ownerOf(s);
  const invite = proposed();
  if (!invite) throw Error("Check the invitation and try again.");
  const peer = readInvite(invite);
  if (expected && expected !== peer.pubkey) throw Error("Invitation changed. Check the key again.");
  if (peer.pubkey === owner) throw Error("Choose a different inbox.");
  localStorage.setItem(slot(owner), invite);
  clearProposal();
}
export function forgetReviewer(s: WorldSigner, expected?: string) {
  const owner = ownerOf(s);
  const stored = localStorage.getItem(slot(owner));
  if (stored && (!expected || readInvite(stored).pubkey === expected)) localStorage.removeItem(slot(owner));
  clearProposal();
}
export async function sendReview(
  s: WorldSigner,
  comment: Comment,
  expected?: string,
  query = queryRelays,
  publish = publishEvent,
) {
  const owner = ownerOf(s);
  const peer = reviewer(s);
  if (!peer?.paired || peer.pubkey === owner || (expected && peer.pubkey !== expected))
    throw Error("Check your paired inbox first.");
  const to = peer.pubkey;
  const active = () => {
    const current = reviewer(s);
    if (account(s) !== owner || !current?.paired || current.pubkey !== to || !s.more.includes("messages"))
      throw Error("Account or inbox changed. Check before retrying.");
  };
  if (!s.more.includes("messages")) throw Error("Open the Arch and enable Messages in BitLogin first.");
  const parts = await mailParts(comment);
  active();
  // Look up each inbox independently. No public fallback and no private message reads.
  const filter = (key: string) => ({ kinds: [MESSAGE_RELAYS_KIND], authors: [key], limit: 4 });
  const [self, destination] = await Promise.all([
    askOwn(filter(owner), owner, { usual: DEFAULT_RELAYS, mine: false, query }),
    query(DEFAULT_RELAYS, filter(to), 4500),
  ]);
  const mine = readMessageRelays(
    self.events.filter((e) => verifyEvent(e)),
    owner,
  );
  const theirs = readMessageRelays(
    destination.events.filter((e) => verifyEvent(e)),
    to,
  );
  if (!mine.length) throw Error("Set up your own inbox in Arch → Messages, then retry.");
  if (!theirs.length || JSON.stringify(theirs) !== JSON.stringify(peer.relays))
    throw Error("Cannot verify this inbox. Check the invitation and connection.");
  const envelopes = [];
  for (const text of parts) {
    active();
    const signed = await s.seal(to, text);
    if (!isSealAsked(signed, { pubkey: owner, to, text }))
      throw Error("BitLogin did not seal the review. Wait a minute and retry.");
    const now = Date.now() / 1000;
    const other = wrapSeal(signed.seals[0], to, { now });
    const copy = wrapSeal(signed.seals[1], owner, { now });
    if (!other || !copy) throw Error("Could not protect the review.");
    envelopes.push({ other, copy });
  }
  // Seal all parts first. Partial deliveries are invisible to the reader until complete.
  let copied = true;
  for (const { other, copy } of envelopes) {
    active();
    const accepted = (r: { relays: Record<string, string> }) => Object.values(r.relays).includes("ok");
    const [sent, kept] = await Promise.all([
      publish(theirs, other).then(accepted, () => false),
      publish(mine, copy).then(accepted, () => false),
    ]);
    if (!sent) throw Error("Delivery incomplete. Resend the same comment to retry.");
    copied &&= kept;
  }
  if (!copied) throw Error("Reviewer relays accepted it. Your message copy may be incomplete.");
}
