// Only a signed inbox address goes in a pairing link. A link grants no permission
// to send. Check the published relay list again at the time of sending.
import { buildMessageRelays, finalizeEvent, getEventHash, isReachAsked, nowSeconds, type Message } from "@nswp/core";
import { feedback, readFeedback, type Comment } from "./comments.js";
import { pack, unpack } from "./library.js";

// Fixed for this invitation format. Don't let a link direct the browser to an arbitrary host.
export const REVIEW_RELAYS = ["wss://nos.lol", "wss://relay.primal.net", "wss://relay.snort.social", "wss://nostr.mom"];

export function createInvite(secretKey: Uint8Array): string {
  const signed = finalizeEvent(buildMessageRelays(REVIEW_RELAYS, nowSeconds())!, secretKey);
  return [signed.pubkey, signed.created_at, signed.sig].join(".");
}

export function readInvite(value: string) {
  const match = /^([0-9a-f]{64})\.([1-9]\d{9})\.([0-9a-f]{128})$/.exec(value);
  if (match && Number(match[2]) <= nowSeconds() + 300) {
    const pubkey = match[1]!;
    const unsigned = { ...buildMessageRelays(REVIEW_RELAYS, Number(match[2]))!, pubkey };
    const signed = { ...unsigned, id: getEventHash(unsigned), sig: match[3] };
    if (isReachAsked(signed, { pubkey, relays: REVIEW_RELAYS })) return { pubkey, relays: [...REVIEW_RELAYS] };
  }
  throw Error("Invalid Forge inbox invitation.");
}

// Keep each sealed message below the 2,000-character NIP-17 text budget.
// The digest is inside the seal. A relay never sees a hash of the feedback.
const width = 1880,
  maximum = 8;
async function digest(data: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}

export async function mailParts(comment: Comment): Promise<string[]> {
  const raw = feedback(comment);
  readFeedback(raw);
  const data = await pack(new TextEncoder().encode(raw));
  const count = Math.ceil(data.length / width);
  if (count > maximum) throw Error("Drawing too large for private delivery. Split it into smaller comments.");
  const hash = await digest(data);
  return Array.from(
    { length: count },
    (_, i) => `Forge review v1 ${hash} ${i + 1}/${count} ${data.slice(i * width, (i + 1) * width)}`,
  );
}

// CLI only. Input messages must come from openWrap, which authenticates the sender.
// Never combine fragments across senders. Retry duplicates and relay order are harmless.
export async function readMail(messages: Message[], inbox: string) {
  const groups = new Map<
    string,
    { from: string; hash: string; parts: Map<number, string>; count: number; conflict: boolean }
  >();
  for (const { from, to, text } of messages) {
    if (from === inbox || to.length !== 1 || to[0] !== inbox) continue;
    const match = /^Forge review v1 ([0-9a-f]{64}) ([1-8])\/([1-8]) ([A-Za-z0-9+/]{1,1880}={0,2})$/.exec(text);
    if (!match) continue;
    const hash = match[1]!,
      i = Number(match[2]),
      count = Number(match[3]),
      part = match[4]!;
    if (
      i > count ||
      part.length > width ||
      part.length % 4 ||
      (i < count && (part.length !== width || part.includes("=")))
    )
      continue;
    const key = from + hash;
    const group = groups.get(key) ?? { from, hash, parts: new Map<number, string>(), count, conflict: false };
    if (count !== group.count || (group.parts.has(i) && group.parts.get(i) !== part)) group.conflict = true;
    group.parts.set(i, part);
    groups.set(key, group);
  }
  const reviews = [];
  for (const { from, hash, parts, count, conflict } of groups.values()) {
    if (conflict || parts.size !== count) continue;
    const data = Array.from({ length: count }, (_, i) => parts.get(i + 1)).join("");
    if ((await digest(data)) !== hash) continue;
    try {
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(await unpack(data));
      reviews.push({ from, hash, ...readFeedback(raw) });
    } catch {
      // Malformed, oversized or unrelated mail must not hide a valid review.
    }
  }
  return reviews;
}
