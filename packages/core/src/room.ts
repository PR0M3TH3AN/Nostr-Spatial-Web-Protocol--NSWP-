/**
 * Shared rooms: the pure parts of the peer-to-peer handshake (spec §9.4).
 *
 * This is the Phase 4b SPIKE format: guests only, rooms named by a string
 * instead of a room event, no room passes. It will change when room events
 * and passes are implemented.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { finalizeEvent, getPublicKey, getTagValue, hasEventShape, isHex64, nowSeconds, verifyEvent, type NostrEvent } from "./event.js";
import { getConversationKey, nip44Decrypt, nip44Encrypt } from "./nip44.js";

/** Experimental, ephemeral-range kinds; not allocated by the NIPs process. */
export const ROOM_PASS_KIND = 27300;
export const ROOM_SIGNAL_KIND = 27301;

export const ROOM_LIMITS = {
  defaultMaxMembers: 8,
  /** Handshake messages older or newer than this are ignored. */
  signalMaxAgeSec: 60,
  maxSdpChars: 20000,
  maxNameChars: 48,
  /**
   * How many lobbies a world's default room may run to: "lobby", "lobby-2", … "lobby-32". A newcomer told a lobby
   * is full goes on to the next (protocol/06-rooms.md, "Lobbies that fill"). With 8 to a lobby, 256 people.
   */
  lobbies: 32,
} as const;

/**
 * Where a room's handshake happens on relays. It is a hash, so knowing a
 * world's address is not enough to find a room with an unguessable name.
 */
export function roomTopic(worldUrl: string, roomName: string): string {
  const u = new URL(worldUrl);
  return bytesToHex(sha256(utf8ToBytes(`nswp/room/spike-1\n${u.origin}${u.pathname}\n${roomName}`)));
}

/**
 * What an open room by name may be called: 1 to 44 of `A-Z a-z 0-9 _ -`, so that its last lobby's name ("-32" after
 * it) is within `ROOM_LIMITS.maxNameChars`.
 */
export const OPEN_ROOM_NAME = /^[A-Za-z0-9_-]{1,44}$/;

/**
 * The name of a room's `n`th lobby, counting from 1: "lobby", then "lobby-2", "lobby-3" and on, to
 * `ROOM_LIMITS.lobbies`. Null for anything else. The world's default room fills this way, and so does an open room by
 * name (`base`, protocol/06-rooms.md, "Open rooms by name"): "cyberspace", then "cyberspace-2". A private room is one
 * room.
 */
export function lobbyName(n: number, base = "lobby"): string | null {
  if (!Number.isInteger(n) || n < 1 || n > ROOM_LIMITS.lobbies || typeof base !== "string" || !OPEN_ROOM_NAME.test(base)) return null;
  return n === 1 ? base : `${base}-${n}`;
}

/** Of two members, the one with the lower session pubkey makes the offer. */
export function shouldInitiate(self: string, other: string): boolean {
  return self < other;
}

export function guestName(pubkey: string): string {
  return `Guest ${pubkey.slice(0, 4)}`;
}

/** A stable colour per session key, as a 24-bit RGB number. */
export function guestColor(pubkey: string): number {
  const hue = parseInt(pubkey.slice(4, 8), 16) / 0xffff;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/**
 * Spreads arrivals around a spawn point so people don't appear inside each other.
 * @deprecated A guess that checks nothing: use `entryPlaces` and `pickEntryPlace` (entry-places.ts). Kept so nothing outside the kit breaks.
 */
export function spawnOffset(pubkey: string, radius = 1.3): { x: number; z: number } {
  const angle = (parseInt(pubkey.slice(8, 12), 16) / 0xffff) * Math.PI * 2;
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
}

export type SignalMessage =
  | { t: "hello"; v: 1; first?: true }
  | { t: "welcome" }
  | { t: "offer"; sdp: string }
  | { t: "answer"; sdp: string }
  | { t: "bye" }
  /** Said by a member of a full room to someone joining it: go on to the next lobby (or, in a room by name, it is full). */
  | { t: "full" };

function validMessage(m: unknown): m is SignalMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case "hello":
      return o.v === 1;
    case "welcome":
    case "bye":
    case "full":
      return true;
    case "offer":
    case "answer":
      return typeof o.sdp === "string" && o.sdp.length > 0 && o.sdp.length <= ROOM_LIMITS.maxSdpChars;
    default:
      return false;
  }
}

/** A public "I'm here" on the room's topic. Carries nothing but the session key. */
/**
 * A hello to the room. `first` marks the one sent on joining, not the one repeated every 20 seconds: whoever hears
 * it knows this member joined after them (protocol/06-rooms.md; for "Places to arrive", protocol/01-worlds.md).
 */
export function buildHello(topic: string, sessionKey: Uint8Array, createdAt = nowSeconds(), opts: { first?: boolean } = {}): NostrEvent {
  return finalizeEvent({ kind: ROOM_SIGNAL_KIND, created_at: createdAt, tags: [["x", topic]], content: JSON.stringify({ t: "hello", v: 1, ...(opts.first ? { first: true } : {}) }) }, sessionKey);
}

/** A message for one member, encrypted to their session key (NIP-44). */
export function buildSignal(topic: string, sessionKey: Uint8Array, to: string, message: Exclude<SignalMessage, { t: "hello" }>, createdAt = nowSeconds()): NostrEvent {
  const content = nip44Encrypt(JSON.stringify(message), getConversationKey(sessionKey, to));
  return finalizeEvent({ kind: ROOM_SIGNAL_KIND, created_at: createdAt, tags: [["x", topic], ["p", to]], content }, sessionKey);
}

export interface OpenedSignal {
  from: string;
  message: SignalMessage;
  id: string;
}

/**
 * A session key's public key, worked out again only when the key changes: deriving it is a curve multiplication. Kept
 * by the SHA-256 of the key's bytes, not the array, so a key changed in place is never mistaken for the one before; and
 * not by the bytes themselves, so no copy of the secret is left in the memo.
 */
let selfMemo: { digest: string; self: string } | null = null;
const selfOf = (sessionKey: Uint8Array): string => {
  const digest = bytesToHex(sha256(sessionKey));
  if (selfMemo?.digest !== digest) selfMemo = { digest, self: getPublicKey(sessionKey) };
  return selfMemo.self;
};

/**
 * Check and decrypt a handshake event. Returns null for anything that isn't a
 * valid, fresh message for this member in this room: wrong topic, bad
 * signature, stale, addressed to someone else, or our own.
 */
export function openSignal(event: unknown, sessionKey: Uint8Array, topic: string, now = nowSeconds()): OpenedSignal | null {
  // What costs nothing first (its shape, kind, room, age, and whom it is for), the signature last: every member sees
  // every other pair's offers and answers, and a signature check is milliseconds on a phone's main thread. The
  // answer for any event is the same as checking the signature first.
  if (!hasEventShape(event) || event.kind !== ROOM_SIGNAL_KIND) return null;
  if (getTagValue(event, "x") !== topic) return null;
  if (Math.abs(now - event.created_at) > ROOM_LIMITS.signalMaxAgeSec) return null;
  const self = selfOf(sessionKey);
  if (event.pubkey === self) return null;
  const to = getTagValue(event, "p");
  if (to !== undefined && (to !== self || !isHex64(to))) return null;
  if (!verifyEvent(event)) return null;
  let text: string;
  if (to === undefined) text = event.content;
  else {
    try {
      text = nip44Decrypt(event.content, getConversationKey(sessionKey, event.pubkey));
    } catch {
      return null;
    }
  }
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return null;
  }
  if (!validMessage(message)) return null;
  // A hello must be public and everything else must be addressed.
  if ((message.t === "hello") !== (to === undefined)) return null;
  return { from: event.pubkey, message, id: event.id };
}

// ----------------------------------------------------------------- poses

export interface Transform {
  position: [number, number, number];
  quaternion: [number, number, number, number];
}

export interface Pose {
  head: Transform;
  left?: Transform;
  right?: Transform;
}

const POSE_FLOATS = 22;
export const POSE_BYTES = POSE_FLOATS * 4;
const IDENTITY: Transform = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] };

export function packPose(pose: Pose): ArrayBuffer {
  const f = new Float32Array(POSE_FLOATS);
  const put = (t: Transform, at: number) => {
    f.set(t.position, at);
    f.set(t.quaternion, at + 3);
  };
  put(pose.head, 0);
  put(pose.left ?? IDENTITY, 7);
  put(pose.right ?? IDENTITY, 14);
  f[21] = (pose.left ? 1 : 0) | (pose.right ? 2 : 0);
  return f.buffer;
}

/** Returns null for anything malformed: wrong size, non-finite or absurd values. */
export function unpackPose(data: ArrayBuffer): Pose | null {
  if (data.byteLength !== POSE_BYTES) return null;
  const f = new Float32Array(data);
  for (let i = 0; i < 21; i++) if (!Number.isFinite(f[i]!) || Math.abs(f[i]!) > 10000) return null;
  const get = (at: number): Transform => ({
    position: [f[at]!, f[at + 1]!, f[at + 2]!],
    quaternion: [f[at + 3]!, f[at + 4]!, f[at + 5]!, f[at + 6]!],
  });
  const flags = f[21]!;
  const pose: Pose = { head: get(0) };
  if (flags === 1 || flags === 3) pose.left = get(7);
  if (flags === 2 || flags === 3) pose.right = get(14);
  return pose;
}
