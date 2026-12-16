/** Minimal NIP-01 event handling: hashing, signing, verification, shape checks. */
import { schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export interface EventTemplate {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

export interface UnsignedEvent extends EventTemplate {
  pubkey: string;
}

export interface NostrEvent extends UnsignedEvent {
  id: string;
  sig: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

export function isHex64(v: unknown): v is string {
  return typeof v === "string" && HEX64.test(v);
}

/**
 * Whether 64 hex characters are a public key at all. About half of all such
 * strings are not: no point on the curve has that x. A key written down by a
 * person, or handed over in a link, is checked with this before it is kept.
 */
export function isPublicKey(v: unknown): v is string {
  if (!isHex64(v)) return false;
  try {
    schnorr.utils.lift_x(BigInt(`0x${v}`));
    return true;
  } catch {
    return false;
  }
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export function serializeEvent(e: UnsignedEvent): string {
  return JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]);
}

export function getEventHash(e: UnsignedEvent): string {
  return bytesToHex(sha256(utf8ToBytes(serializeEvent(e))));
}

export function getPublicKey(secretKey: Uint8Array): string {
  return bytesToHex(schnorr.getPublicKey(secretKey));
}

/**
 * Sign a template. `auxRand` exists only for reproducible test vectors;
 * leave it unset for anything real.
 */
export function finalizeEvent(template: EventTemplate, secretKey: Uint8Array, auxRand?: Uint8Array): NostrEvent {
  const pubkey = getPublicKey(secretKey);
  const unsigned: UnsignedEvent = {
    kind: template.kind,
    created_at: template.created_at,
    tags: template.tags,
    content: template.content,
    pubkey,
  };
  const id = getEventHash(unsigned);
  const sig = bytesToHex(schnorr.sign(hexToBytes(id), secretKey, auxRand));
  return { ...unsigned, id, sig };
}

/** True if `v` has the field types of a NIP-01 event (signature not checked). */
export function hasEventShape(v: unknown): v is NostrEvent {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    Number.isInteger(e.kind) &&
    (e.kind as number) >= 0 &&
    Number.isInteger(e.created_at) &&
    typeof e.content === "string" &&
    Array.isArray(e.tags) &&
    e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string")) &&
    isHex64(e.pubkey) &&
    isHex64(e.id) &&
    typeof e.sig === "string" &&
    HEX128.test(e.sig)
  );
}

/**
 * Signatures already found good: `id + sig + pubkey`. A BIP-340 check is a pure function of those three (the message
 * signed is the id), so one passed before passes again: the same event from four relays, or read again by a second
 * parser, is checked once. The id is still recomputed from the content every time, so a copy whose content differs
 * never matches. Only good ones are kept, at most VERIFIED_MOST, the oldest let go first.
 *
 * Why: a check costs 1 to 4 ms on a desk and several times that on a phone, on the main thread, and each relay
 * answering sends its own copy (docs/backlog/performance-whole-stack.md, 2026-12-08).
 */
const VERIFIED_MOST = 4096;
const verified = new Set<string>();
/**
 * How many signatures have been checked in full; how many were found among those already good (the id hashed again);
 * and how many events were the very object found good before, unchanged since (nothing hashed): for tests and trials.
 */
export const verifyCounts = { checked: 0, remembered: 0, known: 0 };

/**
 * An event object found good, and what it was then: its own fields, with its tags copied (a new array for the list and
 * for each tag, holding the same strings). A catalog or a feed built again from the events it holds asks of the same
 * objects each time, and hashing each again cost BitPortal's Cyberspace search about 2.6 ms of a slow frame
 * (docs/backlog/verified-event-objects.md, 2026-12-16).
 *
 * Never the object's identity alone (nostr-tools' `verifiedSymbol` passes an object changed after it was checked):
 * every field is compared with what was found good, tags string by string, so a write of any kind (new content, a tag
 * pushed or changed, the tags replaced) is seen, and that call takes the full check. A string can't be changed in place,
 * so `===` on each is exact, and an unchanged one compares by reference: no serializing, no hashing. Nothing is added
 * to the caller's object and nothing is frozen: a world may still write to its own events (it is then checked again).
 */
interface FoundGood {
  id: string;
  sig: string;
  pubkey: string;
  kind: number;
  created_at: number;
  content: string;
  tags: string[][];
}
const foundGood = new WeakMap<object, FoundGood>();
const unchangedSince = (e: Record<string, unknown>, was: FoundGood): boolean => {
  if (e.id !== was.id || e.sig !== was.sig || e.pubkey !== was.pubkey || e.kind !== was.kind || e.created_at !== was.created_at || e.content !== was.content) return false;
  const tags = e.tags;
  if (!Array.isArray(tags) || tags.length !== was.tags.length) return false;
  for (let i = 0; i < tags.length; i++) {
    const tag: unknown = tags[i];
    const then = was.tags[i]!;
    if (!Array.isArray(tag) || tag.length !== then.length) return false;
    for (let j = 0; j < tag.length; j++) if (tag[j] !== then[j]) return false;
  }
  return true;
};

/** Checks shape, that `id` is the event hash, and the BIP-340 signature. */
export function verifyEvent(v: unknown): v is NostrEvent {
  if (typeof v === "object" && v !== null) {
    const was = foundGood.get(v);
    if (was) {
      if (unchangedSince(v as Record<string, unknown>, was)) {
        verifyCounts.known++;
        return true;
      }
      foundGood.delete(v);
    }
  }
  const ok = verifyInFull(v);
  if (ok) {
    const e = v as NostrEvent;
    foundGood.set(e, { id: e.id, sig: e.sig, pubkey: e.pubkey, kind: e.kind, created_at: e.created_at, content: e.content, tags: e.tags.map((t) => t.slice()) });
  }
  return ok;
}

function verifyInFull(v: unknown): v is NostrEvent {
  if (!hasEventShape(v)) return false;
  if (getEventHash(v) !== v.id) return false;
  const key = v.id + v.sig + v.pubkey;
  if (verified.has(key)) {
    verifyCounts.remembered++;
    return true;
  }
  verifyCounts.checked++;
  let ok: boolean;
  try {
    ok = schnorr.verify(hexToBytes(v.sig), hexToBytes(v.id), hexToBytes(v.pubkey));
  } catch {
    return false;
  }
  if (ok) {
    if (verified.size >= VERIFIED_MOST) verified.delete(verified.values().next().value as string);
    verified.add(key);
  }
  return ok;
}

export function getTags(e: { tags: string[][] }, name: string): string[][] {
  return e.tags.filter((t) => t[0] === name);
}

export function getTagValue(e: { tags: string[][] }, name: string): string | undefined {
  return e.tags.find((t) => t[0] === name)?.[1];
}
