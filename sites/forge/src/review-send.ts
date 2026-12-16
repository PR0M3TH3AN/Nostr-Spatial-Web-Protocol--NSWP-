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
import { account, Cloud } from "./cloud.js";
import type { Comment } from "./comments.js";
import { sha256Hex } from "./voxel/canonical.js";
import { localPrefix } from "./library.js";
import { configuredRunner } from "./review-runner.js";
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
    const peer = readInvite(invite);
    // The runner signs a fresh timestamp on each launch. Both invites must verify
    // for the same key and the fixed relay set before reusing the existing trust.
    const paired = invite === stored || (!!stored && readInvite(stored).pubkey === peer.pubkey);
    return { ...peer, paired };
  } catch {
    return null; // A broken invite must never select another recipient.
  }
}
export function clearProposal() {
  const url = new URL(location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  params.delete("forge-inbox");
  params.delete("forge-account");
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

// Only a selection inside Forge or the configured desktop can pair. A URL, a host advertising
// itself or an incoming DM cannot install an address. The signed destination
// travels inside this account's encrypted Forge save, never in a world post.
const binding = "forge-reviewer-v1";
type Store = Pick<Cloud, "reviewRead" | "reviewWrite">;
function readBinding(data: string, owner: string) {
  const record = JSON.parse(data);
  if (
    record?.owner !== owner ||
    !(record.invite === null || (typeof record.invite === "string" && readInvite(record.invite).pubkey !== owner))
  )
    throw Error("Invalid account inbox. Check the pairing.");
  return record.invite as string | null;
}
export async function restoreReviewer(
  s: WorldSigner, store: Store = new Cloud(s), desktop = configuredRunner,
) {
  const owner = ownerOf(s);
  const key = slot(owner);
  const before = localStorage.getItem(key);
  const remote = await store.reviewRead(binding);
  if (owner !== account(s) || before !== localStorage.getItem(key)) return;
  if (!remote) {
    // Upgrade an earlier, explicitly trusted device pairing once. Ignore URL offers.
    if (before) {
      if (readInvite(before).pubkey !== owner && reviewer(s)?.paired)
        await store.reviewWrite(binding, JSON.stringify({ owner, invite: before }), null);
      return;
    }
    // Never replace a preference, a pending manual invitation, or a Forget
    // marker. The account save checks again for conflicts before publishing.
    const empty = () => account(s) === owner && localStorage.getItem(key) === null && proposed() === null;
    if (!empty()) return;
    const invite = await desktop(s, owner);
    if (!invite || !empty() || !s.more.includes("messages") || readInvite(invite).pubkey === owner) return;
    await store.reviewWrite(binding, JSON.stringify({ owner, invite }), null);
    if (empty()) localStorage.setItem(key, invite);
    return;
  }
  const invite = readBinding(remote.data, owner);
  if (invite === null) localStorage.removeItem(key);
  else localStorage.setItem(key, invite);
}

export async function chooseReviewer(s: WorldSigner, expected: string, forget: boolean, store: Store = new Cloud(s)) {
  const owner = ownerOf(s);
  const key = slot(owner);
  const before = localStorage.getItem(key);
  const invite = forget ? null : proposed();
  const check = () => {
    if (
      owner !== account(s) ||
      before !== localStorage.getItem(key) ||
      (!forget && proposed() !== invite) ||
      readInvite((forget ? before : invite) ?? "").pubkey !== expected ||
      expected === owner
    )
      throw Error("Account or inbox changed. Check before retrying.");
  };
  check();
  const target = new URLSearchParams(location.hash.slice(1)).get("forge-account");
  if (!forget && target !== null && target !== (await sha256Hex(invite + ":" + owner)))
    throw Error("Sign in to the BitLogin account configured on your desktop runner.");
  check();
  const remote = await store.reviewRead(binding);
  check();
  if (remote) {
    const prior = readBinding(remote.data, owner);
    if (prior && readInvite(prior).pubkey !== expected)
      throw Error("Another agent is paired. Forget that inbox before replacing it.");
  }
  await store.reviewWrite(binding, JSON.stringify({ owner, invite }), remote?.id ?? null);
  check();
  if (forget) forgetReviewer(s, expected);
  else pairReviewer(s, expected);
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
