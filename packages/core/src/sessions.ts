/**
 * The owner's Sessions relay: the kit's side of BitLogin's three asks for it (BitLogin `docs/sessions-relay.md`,
 * R5a; docs/backlog/build-from-inside-a-world.md, part 3). A page served from the relay's own address asks its
 * visitor's signer to sign the relay's sign-in (NIP-42, kind 22242), to write and seal a message to one of their
 * Claude Code sessions, and to open a wrap from one. These check what comes back before the page uses it.
 *
 * 22242, 13, 14 and 1059 stay in `NEVER_KINDS`: none of this goes through `sign`. The signer makes each event
 * itself, from the few things the page gives, and only for the one relay its person set in BitLogin.
 */
import { getEventHash, isHex64, verifyEvent, type NostrEvent } from "./event.js";
import { cleanMessage, MESSAGE_KIND, readMessage, SEAL_KIND, SESSION_LIMITS, type Message } from "./message.js";

/** A relay's sign-in (NIP-42). */
export const RELAY_AUTH_KIND = 22242;

/** A message of the threads as the signer hands it over: the kind 14 rumor whole, never signed (NIP-17). */
export interface SessionsRumor {
  id: string;
  kind: number;
  pubkey: string;
  created_at: number;
  tags: string[][];
  content: string;
}

/** A challenge as BitLogin takes it: 1 to 256 printable characters. */
export function cleanChallenge(input: unknown): string {
  return typeof input === "string" && input.length >= 1 && input.length <= 256 && /^[\x20-\x7e]+$/.test(input) ? input : "";
}

/** Whether a relay sign-in is the one asked for: the visitor's, signed, kind 22242, exactly the relay and the challenge, nothing more. */
export function isSessionsAuthAsked(signed: unknown, o: { pubkey: string | null; relay: string; challenge: string }): signed is NostrEvent {
  if (!o.pubkey || !verifyEvent(signed) || signed.kind !== RELAY_AUTH_KIND || signed.pubkey !== o.pubkey || signed.content !== "") return false;
  const tags = signed.tags;
  return tags.length === 2 && tags.some((t) => t.length === 2 && t[0] === "relay" && t[1] === o.relay) && tags.some((t) => t.length === 2 && t[0] === "challenge" && t[1] === o.challenge);
}

/** Whether what came back from `sessionsSeal` is the message asked for, written by the visitor, and sealed twice by them. */
export function isSessionsSealAsked(sealed: unknown, o: { pubkey: string | null; to: string; text: string; replyTo?: string }): sealed is { message: SessionsRumor; seals: [NostrEvent, NostrEvent] } {
  const s = sealed as { message?: Partial<SessionsRumor>; seals?: unknown } | null;
  if (!o.pubkey || !s || typeof s !== "object" || !Array.isArray(s.seals) || s.seals.length !== 2) return false;
  const m = s.message;
  if (!m || typeof m !== "object" || m.kind !== MESSAGE_KIND || m.pubkey !== o.pubkey || !m.content || m.content !== o.text || typeof m.created_at !== "number") return false;
  const want = [["p", o.to], ...(o.replyTo ? [["e", o.replyTo, "", "reply"]] : [])];
  if (JSON.stringify(m.tags) !== JSON.stringify(want)) return false;
  if (m.id !== getEventHash({ kind: MESSAGE_KIND, pubkey: o.pubkey, created_at: m.created_at, tags: m.tags!, content: m.content })) return false;
  return (s.seals as unknown[]).every((seal) => verifyEvent(seal) && seal.kind === SEAL_KIND && seal.pubkey === o.pubkey && seal.tags.length === 0);
}

/**
 * A message of the threads, as `sessionsOpen` gave it, read as any message is (`readMessage`) at a session thread's
 * length (`SESSION_LIMITS`): its reply, subject and start kept, its id its own hash. Null for anything else.
 */
export function readSessionsMessage(rumor: unknown, reader: string): Message | null {
  const r = rumor as Partial<SessionsRumor> | null;
  if (!r || typeof r !== "object" || !isHex64(r.pubkey) || !isHex64(r.id)) return null;
  let read: Message | null;
  try {
    read = readMessage(JSON.stringify(r), { pubkey: r.pubkey }, reader, { chars: SESSION_LIMITS.chars });
  } catch {
    return null;
  }
  return read && read.id === r.id ? read : null;
}

/** The words of a message to a session as they are sent: cleaned, at a session thread's length. "" for nothing. */
export const cleanSessionsText = (text: unknown): string => cleanMessage(text, SESSION_LIMITS.chars);
