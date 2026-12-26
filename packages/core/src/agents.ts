/**
 * BitAgents' messages (docs/plans/bitportal-agents.md, "The messages"; nswp-agents docs/plans/agents-hosts.md,
 * section 2): what an owner's panel and the hosts on their computers say to each other, in one copy for both. Moved
 * here from nswp-agents' `sessions-channel/agents-format.mjs`, word for word in what it makes and what it accepts.
 *
 * Each message is a NIP-17 gift wrap (kind 1059) holding a seal (kind 13) holding a rumor of kind 24140: never signed
 * itself, as NIP-17's are. The seal carries the sender's signature, and the rumor's author must be the seal's. The
 * rumor says the verb, a one-time number, whom it is for, and the command it answers; its content is a JSON object.
 * Its own time is the only one that counts: NIP-59 dates the wrap and the seal back by up to two days on purpose.
 *
 * Who may command a host, and whether a command was seen before, are the host's to judge (its allowlist, and the
 * rumor ids and one-time numbers it remembers for `AGENTS_LIMITS.rememberSec`); `isAgentsFresh` says whether a
 * command's own time is now.
 *
 * This is between a person's own client and their own computers. A world can't make one: a host takes only what is
 * inside a seal, and a seal (kind 13) and a wrap (1059) are never signed or opened for a world (signing.ts,
 * `NEVER_KINDS`). The most a world can do is ask the person's signer to send a comment to a session, where they allowed
 * it (comment-to-session.ts): the signer writes the command itself, and it is never any other.
 * A kind 24140 event a world had signed outright would be no command, as no seal holds it.
 */
import { finalizeEvent, getEventHash, getPublicKey, isHex64, type NostrEvent, type UnsignedEvent } from "./event.js";
import { looksLikeWrap, readSeal, sealTemplate, wrapSeal } from "./message.js";
import { getConversationKey, nip44Decrypt, nip44Encrypt } from "./nip44.js";

/** The rumor's kind: an ephemeral number, since nothing of it is kept by a relay as itself. */
export const AGENTS_KIND = 24140;
/** A single pending request in a host's newest sealed snapshot (NSWP-14). */
export type AgentsInteraction = {
  id: string; expires: number; kind: "question" | "permission"; title: string;
  questions: { text: string; options: string[]; free: boolean }[];
};
export type AgentsAnswer = { session: string; id: string } &
  ({ answers: (string | number)[]; skip?: never } | { skip: true; answers?: never });

/** From an owner's panel: what a host does. */
export const AGENTS_COMMANDS = ["list", "send", "wake", "start", "stop", "attach", "detach", "answer", "download"] as const;
/** From a host: what it says back. */
export const AGENTS_REPLIES = ["state", "result", "turn"] as const;
export type AgentsCommand = (typeof AGENTS_COMMANDS)[number];
export type AgentsReply = (typeof AGENTS_REPLIES)[number];
export type AgentsVerb = AgentsCommand | AgentsReply;
/** The version a rumor says (its `v` tag). One without the tag is read as this one. */
export const AGENTS_VERSION = "1";

export const AGENTS_LIMITS = {
  /** How far a command's own time may be from the host's clock, either way. */
  windowSec: 120,
  /** How long a host remembers each command it took, by rumor id and by one-time number. */
  rememberSec: 600,
  /** A wrap's most, as JSON (48 KiB): under what public relays take. A host's `state` that would be more lists fewer sessions. */
  wrapBytes: 49_152,
} as const;

/** The words a wake puts in a session: the waker's fixed line (a host doesn't read the session's mailbox). */
export const AGENTS_WAKE_PROMPT = "New messages on the Sessions thread: call read_messages and act on them.";

/** A one-time number: 16 bytes, as lowercase hex. */
const NONCE = /^[0-9a-f]{32}$/;

/** A rumor of this kind, never signed: what is sealed. Its id is its own hash. */
export type AgentsRumor = UnsignedEvent & { id: string };

export const isAgentsCommand = (verb: unknown): verb is AgentsCommand => (AGENTS_COMMANDS as readonly unknown[]).includes(verb);
export const isAgentsReply = (verb: unknown): verb is AgentsReply => (AGENTS_REPLIES as readonly unknown[]).includes(verb);

/**
 * Write a message from `from` to `to` (hex keys): the rumor, with its tags in the order the hosts write them
 * (`p`, `v`, `verb`, `nonce`, then `e` where it answers a command). Null if a key isn't one, the verb isn't one of
 * these, the one-time number isn't 32 hex characters, `answers` isn't an id, or `content` isn't a plain object.
 * The one-time number is the caller's to make (16 random bytes), so that this stays the same for the same words.
 */
export function buildAgentsRumor(o: { from: string; to: string; verb: AgentsVerb; nonce: string; now: number; content?: Record<string, unknown>; answers?: string }): AgentsRumor | null {
  const content = o.content ?? {};
  if (!isHex64(o.from) || !isHex64(o.to) || !(isAgentsCommand(o.verb) || isAgentsReply(o.verb)) || !NONCE.test(o.nonce)) return null;
  if (o.answers !== undefined && !isHex64(o.answers)) return null;
  if (!content || typeof content !== "object" || Array.isArray(content)) return null;
  const tags = [["p", o.to], ["v", AGENTS_VERSION], ["verb", o.verb], ["nonce", o.nonce], ...(o.answers ? [["e", o.answers]] : [])];
  const rumor: UnsignedEvent = { kind: AGENTS_KIND, pubkey: o.from, created_at: Math.floor(o.now), tags, content: JSON.stringify(content) };
  return { ...rumor, id: getEventHash(rumor) };
}

/** A message read: the rumor whole, and what it says. `verb` is as written: whether a host takes it is the host's to say. */
export interface AgentsMessage {
  rumor: AgentsRumor;
  from: string;
  verb: string;
  /** Its one-time number, or "" where it has none (a host refuses a command without one). */
  nonce: string;
  /** The command this answers (its `e` tag), or "" where it answers none. */
  answers: string;
  content: Record<string, unknown>;
}

const tagOf = (r: { tags: string[][] }, name: string): string => {
  const v = r.tags.find((t) => Array.isArray(t) && t[0] === name)?.[1];
  return typeof v === "string" ? v : "";
};

/**
 * A rumor read as one of these messages, for `reader` (hex): the message, else why it was dropped. It checks the
 * kind, that its id is its own hash, that it is addressed to the reader, its version, and that its content is a JSON
 * object. The same checks the hosts have made since phase 1, and a version check: a `v` other than this one is dropped.
 */
export function readAgentsRumor(rumor: unknown, reader: string): AgentsMessage | { drop: string } {
  const r = rumor as Partial<AgentsRumor> | null;
  if (!r || typeof r !== "object" || !Array.isArray(r.tags) || typeof r.content !== "string" || !isHex64(r.pubkey) || typeof r.created_at !== "number") return { drop: "not a rumor" };
  if (r.kind !== AGENTS_KIND) return { drop: "another kind" };
  if (getEventHash({ kind: r.kind, pubkey: r.pubkey, created_at: r.created_at, tags: r.tags, content: r.content }) !== r.id) return { drop: "forged" };
  if (!r.tags.some((t) => Array.isArray(t) && t[0] === "p" && t[1] === reader)) return { drop: "not ours" };
  const v = tagOf(r as AgentsRumor, "v");
  if (v && v !== AGENTS_VERSION) return { drop: "another version" };
  let content: unknown;
  try {
    content = JSON.parse(r.content);
  } catch {
    return { drop: "not JSON" };
  }
  if (!content || typeof content !== "object" || Array.isArray(content)) return { drop: "not an object" };
  const answers = tagOf(r as AgentsRumor, "e");
  return { rumor: r as AgentsRumor, from: r.pubkey, verb: tagOf(r as AgentsRumor, "verb"), nonce: tagOf(r as AgentsRumor, "nonce"), answers: isHex64(answers) ? answers : "", content: content as Record<string, unknown> };
}

/** Whether a command's own time is now, by the reader's clock (`now`, in seconds). */
export const isAgentsFresh = (rumor: Pick<AgentsRumor, "created_at">, now: number): boolean => Number.isFinite(rumor.created_at) && Math.abs(now - rumor.created_at) <= AGENTS_LIMITS.windowSec;

/** Whether a one-time number is one (32 lowercase hex characters): a host refuses a command without one. */
export const isAgentsNonce = (nonce: unknown): boolean => typeof nonce === "string" && NONCE.test(nonce);

/**
 * Seal and wrap a rumor for `to`, with the writer's key in hand (a host's; a panel's key is in its signer, which
 * seals with `sealTemplate`, and anyone wraps with `wrapSeal`). Null if the key isn't the rumor's author, or `to`
 * isn't a key.
 *
 * `nonce`, `once`, `random` and `auxRand` exist for reproducible test vectors: leave them unset for anything real.
 */
export function wrapAgentsRumor(
  rumor: AgentsRumor,
  secretKey: Uint8Array,
  to: string,
  o: { now: number; nonce?: Uint8Array; once?: Uint8Array; wrapNonce?: Uint8Array; random?: number; auxRand?: Uint8Array },
): NostrEvent | null {
  if (!isHex64(to) || getPublicKey(secretKey) !== rumor.pubkey) return null;
  try {
    const seal = finalizeEvent(sealTemplate(nip44Encrypt(JSON.stringify(rumor), getConversationKey(secretKey, to), o.nonce), o.now), secretKey, o.auxRand);
    return wrapSeal(seal, to, { now: o.now, ...(o.once ? { secretKey: o.once } : {}), ...(o.wrapNonce ? { nonce: o.wrapNonce } : {}), ...(o.random !== undefined ? { random: o.random } : {}), ...(o.auxRand ? { auxRand: o.auxRand } : {}) });
  } catch {
    return null;
  }
}

/**
 * Open a wrap as one of these messages, with the reader's key in hand: the wrap and the seal checked (their
 * signatures, a seal with no tags), the rumor's author the seal's signer, then `readAgentsRumor`. Else why it was
 * dropped: "unopened" for a wrap that isn't for this key or doesn't open, "another kind" for another conversation's.
 */
export function openAgentsWrap(wrap: NostrEvent | null | undefined, secretKey: Uint8Array): AgentsMessage | { drop: string } {
  if (wrap?.kind !== 1059) return { drop: "not a wrap" };
  const reader = getPublicKey(secretKey);
  if (!looksLikeWrap(wrap, reader)) return { drop: "unopened" };
  let rumor: unknown;
  try {
    const seal = readSeal(nip44Decrypt(wrap.content, getConversationKey(secretKey, wrap.pubkey)));
    if (!seal) return { drop: "unopened" };
    rumor = JSON.parse(nip44Decrypt(seal.content, getConversationKey(secretKey, seal.pubkey)));
    if (!rumor || typeof rumor !== "object" || (rumor as { pubkey?: unknown }).pubkey !== seal.pubkey) return { drop: "unopened" };
  } catch {
    return { drop: "unopened" };
  }
  return readAgentsRumor(rumor, reader);
}
