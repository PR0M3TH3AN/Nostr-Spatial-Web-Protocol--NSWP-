/**
 * The Bridge (browser/bridge.md): the pure parts of opening a terminal on a
 * person's own computer from their home.
 *
 * A grant is the owner's word that one throwaway session key may open a
 * terminal on one Bridge, for a few minutes. It has its own kind, and names a
 * Bridge and never a site, so it can't be mistaken for a pass
 * (protocol/10-identity.md) and a pass can't be mistaken for it.
 *
 * None of this is part of the protocol a world implements.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { finalizeEvent, getPublicKey, getTagValue, getTags, isHex64, nowSeconds, verifyEvent, type EventTemplate, type NostrEvent } from "./event.js";
import { getConversationKey, nip44Decrypt, nip44Encrypt } from "./nip44.js";
import { Collector, type Result } from "./result.js";
import { ROOM_SIGNAL_KIND } from "./room.js";

/** Experimental, ephemeral-range kind; not allocated by the NIPs process. */
export const BRIDGE_GRANT_KIND = 27302;

export const BRIDGE_LIMITS = {
  /** How long a grant is good for connecting. The connection it opens may last longer. */
  grantTtlSec: 300,
  /** How far the Bridge's clock and the signer's may disagree. */
  skewSec: 120,
  /** Notes older or newer than this are ignored. */
  signalMaxAgeSec: 60,
  maxSdpChars: 20000,
  minCols: 20,
  maxCols: 300,
  minRows: 5,
  maxRows: 120,
  /** The largest frame either side sends or accepts, in bytes. */
  frameBytes: 65536,
  nameChars: 80,
  whyChars: 200,
  /** Speech is sent as 16-bit samples, one channel, at this many a second. */
  speechRate: 16000,
  /** The longest anyone may speak in one go, in seconds. */
  speechSeconds: 90,
  /** The most text one go may come back as. */
  speechChars: 2000,
  /** The most terminals one Bridge has places for. */
  places: 8,
  /** The most a Bridge sends again of what a program wrote, in bytes. */
  pastBytes: 1024 * 1024,
} as const;

/** Where a Bridge listens on relays. */
export function bridgeTopic(bridge: string): string {
  return bytesToHex(sha256(utf8ToBytes(`nswp/bridge/1\n${bridge}`)));
}

/**
 * Four digits both ends work out from the grant, each on its own. The Bridge
 * shows them when it asks; the panel shows them while it waits. If they
 * differ, the question on the computer is about somebody else's request.
 */
export function grantCode(grantId: string): string {
  const n = parseInt(bytesToHex(sha256(utf8ToBytes(`nswp/bridge/code\n${grantId}`))).slice(0, 8), 16) % 10000;
  return String(n).padStart(4, "0");
}

export interface BridgeGrantInput {
  /** The throwaway session public key the grant is for. */
  session: string;
  /** The Bridge's public key. */
  bridge: string;
  createdAt?: number;
  ttlSec?: number;
}

/** A grant, ready for the owner's key to sign. */
export function buildBridgeGrant(input: BridgeGrantInput): EventTemplate {
  const created = input.createdAt ?? nowSeconds();
  const ttl = Math.max(30, Math.min(input.ttlSec ?? BRIDGE_LIMITS.grantTtlSec, BRIDGE_LIMITS.grantTtlSec));
  return {
    kind: BRIDGE_GRANT_KIND,
    created_at: created,
    tags: [
      ["nswp:session", input.session],
      ["nswp:bridge", input.bridge],
      ["expiration", String(created + ttl)],
    ],
    content: "",
  };
}

export interface VerifyGrantOptions {
  /** The one key this Bridge answers. */
  owner: string;
  /** This Bridge's own public key. */
  bridge: string;
  /** The key that sent the grant: it must be the session key the grant names. */
  session: string;
  now?: number;
  /** The ids of grants already used. */
  seen?: { has(id: string): boolean };
}

export interface VerifiedGrant {
  id: string;
  session: string;
  expiresAt: number;
}

/** Check a grant. Nothing opens until this says so. */
export function verifyBridgeGrant(event: unknown, opts: VerifyGrantOptions): Result<VerifiedGrant> {
  const c = new Collector();
  if (!verifyEvent(event)) {
    c.error("bad_signature", "", "The grant is not a validly signed Nostr event.");
    return c.result(null as never);
  }
  const now = opts.now ?? nowSeconds();
  if (event.kind !== BRIDGE_GRANT_KIND) c.error("wrong_kind", "kind", `Expected kind ${BRIDGE_GRANT_KIND}.`);
  if (event.pubkey !== opts.owner) c.error("not_owner", "pubkey", "The grant was not signed by this Bridge's owner.");
  const one = (name: string) => {
    const t = getTags(event, name);
    if (t.length !== 1 || !t[0]![1]) {
      c.error(t.length > 1 ? "duplicate_tag" : "missing_tag", `tags.${name}`, `Exactly one "${name}" tag is required.`);
      return undefined;
    }
    return t[0]![1];
  };
  const session = one("nswp:session");
  const bridge = one("nswp:bridge");
  const exp = one("expiration");
  // Something that names a site is a pass, or was made to look like one.
  if (getTags(event, "nswp:origin").length) c.error("names_a_site", "tags.nswp:origin", "A grant names a Bridge and never a site.");
  if (bridge !== undefined && bridge !== opts.bridge) c.error("bridge_mismatch", "tags.nswp:bridge", "The grant was made for a different Bridge.");
  if (session !== undefined) {
    if (!isHex64(session)) c.error("invalid_session", "tags.nswp:session", "The session key must be 64 lowercase hex characters.");
    else if (session === event.pubkey || session === opts.bridge) c.error("invalid_session", "tags.nswp:session", "The session key must be a throwaway: not the owner's key, and not the Bridge's.");
    else if (session !== opts.session) c.error("session_mismatch", "tags.nswp:session", "The grant is for a different session key.");
  }
  const expiresAt = exp !== undefined ? Number(exp) : NaN;
  if (exp !== undefined) {
    if (!/^\d+$/.test(exp) || !Number.isSafeInteger(expiresAt)) c.error("invalid_expiration", "tags.expiration", "expiration must be an integer timestamp.");
    else {
      if (expiresAt <= now) c.error("grant_expired", "tags.expiration", "The grant has expired.");
      if (expiresAt - event.created_at > BRIDGE_LIMITS.grantTtlSec) c.error("ttl_too_long", "tags.expiration", `A grant may live at most ${BRIDGE_LIMITS.grantTtlSec} seconds.`);
    }
  }
  if (event.created_at > now + BRIDGE_LIMITS.skewSec) c.error("created_in_future", "created_at", "The grant is dated in the future.");
  if (opts.seen?.has(event.id)) c.error("grant_reused", "id", "The grant has been used before.");
  return c.result({ id: event.id, session: session ?? "", expiresAt });
}

// ------------------------------------------------------- a world of the owner's own

/**
 * A second kind of grant, for a world its owner is building. It lets that one
 * world's page open a terminal on the owner's computer, so the owner can work
 * on the world from inside it.
 *
 * It is a different thing from the grant above, and kept apart from it: its
 * own kind, a world named beside the Bridge, hours instead of minutes, and
 * good for more than one connection so a refresh doesn't end the work. A
 * Bridge honours one only for a world it was told about when it was started.
 * Whatever runs at that world's address can use it: that is the trust given.
 */
export const BRIDGE_WORLD_GRANT_KIND = 27303;

export const WORLD_GRANT_LIMITS = {
  defaultTtlSec: 8 * 3600,
  maxTtlSec: 12 * 3600,
} as const;

/**
 * A world's address, as the one thing a world grant names: its origin.
 * Encrypted sites, and this computer itself for a world still being built.
 * Null for anything else.
 */
export function cleanWorldOrigin(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 300) return null;
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.username || u.password) return null;
  const own = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && own)) return null;
  return u.origin;
}

export interface WorldGrantInput {
  session: string;
  bridge: string;
  /** The world's address, or its origin. */
  world: string;
  createdAt?: number;
  ttlSec?: number;
}

/** A world grant, ready for the owner's key to sign. Throws for an address that can't be a world's. */
export function buildWorldGrant(input: WorldGrantInput): EventTemplate {
  const world = cleanWorldOrigin(input.world);
  if (!world) throw new Error("not a world's address: https, or this computer itself");
  const created = input.createdAt ?? nowSeconds();
  const ttl = Math.max(300, Math.min(input.ttlSec ?? WORLD_GRANT_LIMITS.defaultTtlSec, WORLD_GRANT_LIMITS.maxTtlSec));
  return {
    kind: BRIDGE_WORLD_GRANT_KIND,
    created_at: created,
    tags: [
      ["nswp:session", input.session],
      ["nswp:bridge", input.bridge],
      ["nswp:world", world],
      ["expiration", String(created + ttl)],
    ],
    content: "",
  };
}

export interface VerifyWorldGrantOptions {
  owner: string;
  bridge: string;
  /** The key that sent it: it must be the session key the grant names. */
  session: string;
  /** The worlds this Bridge was told about, as origins. A world's own page gives the one it is at. */
  worlds: readonly string[];
  now?: number;
}

export interface VerifiedWorldGrant extends VerifiedGrant {
  world: string;
}

/** Check a world grant. It may be used again until it expires, by the session key it names and nobody else. */
export function verifyWorldGrant(event: unknown, opts: VerifyWorldGrantOptions): Result<VerifiedWorldGrant> {
  const c = new Collector();
  if (!verifyEvent(event)) {
    c.error("bad_signature", "", "The grant is not a validly signed Nostr event.");
    return c.result(null as never);
  }
  const now = opts.now ?? nowSeconds();
  if (event.kind !== BRIDGE_WORLD_GRANT_KIND) c.error("wrong_kind", "kind", `Expected kind ${BRIDGE_WORLD_GRANT_KIND}.`);
  if (event.pubkey !== opts.owner) c.error("not_owner", "pubkey", "The grant was not signed by this Bridge's owner.");
  const one = (name: string) => {
    const t = getTags(event, name);
    if (t.length !== 1 || !t[0]![1]) {
      c.error(t.length > 1 ? "duplicate_tag" : "missing_tag", `tags.${name}`, `Exactly one "${name}" tag is required.`);
      return undefined;
    }
    return t[0]![1];
  };
  const session = one("nswp:session");
  const bridge = one("nswp:bridge");
  const world = one("nswp:world");
  const exp = one("expiration");
  // A pass names a site with another tag. Something carrying it was made to be taken for one.
  if (getTags(event, "nswp:origin").length) c.error("names_a_site", "tags.nswp:origin", "A world grant names its world with nswp:world, and carries no nswp:origin.");
  if (bridge !== undefined && bridge !== opts.bridge) c.error("bridge_mismatch", "tags.nswp:bridge", "The grant was made for a different Bridge.");
  if (world !== undefined) {
    if (cleanWorldOrigin(world) !== world) c.error("invalid_world", "tags.nswp:world", "The world must be an origin: https, or this computer itself.");
    else if (!opts.worlds.includes(world)) c.error("world_not_allowed", "tags.nswp:world", "This Bridge was not told about that world.");
  }
  if (session !== undefined) {
    if (!isHex64(session)) c.error("invalid_session", "tags.nswp:session", "The session key must be 64 lowercase hex characters.");
    else if (session === event.pubkey || session === opts.bridge) c.error("invalid_session", "tags.nswp:session", "The session key must be a throwaway: not the owner's key, and not the Bridge's.");
    else if (session !== opts.session) c.error("session_mismatch", "tags.nswp:session", "The grant is for a different session key.");
  }
  const expiresAt = exp !== undefined ? Number(exp) : NaN;
  if (exp !== undefined) {
    if (!/^\d+$/.test(exp) || !Number.isSafeInteger(expiresAt)) c.error("invalid_expiration", "tags.expiration", "expiration must be an integer timestamp.");
    else {
      if (expiresAt <= now) c.error("grant_expired", "tags.expiration", "The grant has expired.");
      if (expiresAt - event.created_at > WORLD_GRANT_LIMITS.maxTtlSec) c.error("ttl_too_long", "tags.expiration", `A world grant may live at most ${WORLD_GRANT_LIMITS.maxTtlSec / 3600} hours.`);
    }
  }
  if (event.created_at > now + BRIDGE_LIMITS.skewSec) c.error("created_in_future", "created_at", "The grant is dated in the future.");
  return c.result({ id: event.id, session: session ?? "", world: world ?? "", expiresAt });
}

/**
 * What an owner's home hands a world they are building, so the world can
 * open terminals on their computer: the grant, the throwaway key it names,
 * and where the Bridge is found. It travels in the address, after `#`, and
 * is kept by the world for the tab.
 */
export interface Brought {
  grant: NostrEvent;
  /** The throwaway's secret half, as hex. */
  sessionKey: string;
  /** The Bridge's public key. */
  bridge: string;
  /** What the owner calls that computer. */
  name: string;
  /** Where the Bridge listens. Empty for the usual relays. */
  relays: string[];
  /** The owner left a headset session to come here. */
  immersive: boolean;
}

const b64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (text: string): Uint8Array => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0));

/** Pack it for the address. */
export function packBrought(b: Brought): string {
  return b64url(utf8ToBytes(JSON.stringify({ v: 1, grant: b.grant, sessionKey: b.sessionKey, bridge: b.bridge, name: b.name, relays: b.relays, immersive: b.immersive })));
}

/**
 * Read what was handed over, at the world `origin`. Null unless every part
 * holds together: a world grant that verifies, made for this very origin,
 * for the session key that came with it, and not yet expired. Who signed it
 * is the Bridge's to judge; a world can't know its visitor's key.
 */
export function readBrought(text: string, origin: string, now = nowSeconds()): Brought | null {
  if (typeof text !== "string" || text.length > 6000) return null;
  let o: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(unb64url(text)));
    if (typeof parsed !== "object" || parsed === null) return null;
    o = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const world = cleanWorldOrigin(origin);
  if (o.v !== 1 || !world || typeof o.sessionKey !== "string" || !/^[0-9a-f]{64}$/.test(o.sessionKey) || !isHex64(o.bridge)) return null;
  let session: string;
  try {
    session = getPublicKey(Uint8Array.from(o.sessionKey.match(/../g)!.map((h) => parseInt(h, 16))));
  } catch {
    return null;
  }
  if (!verifyEvent(o.grant)) return null;
  const checked = verifyWorldGrant(o.grant, { owner: o.grant.pubkey, bridge: o.bridge, session, worlds: [world], now });
  if (!checked.ok) return null;
  const relays = (Array.isArray(o.relays) ? o.relays : []).filter((r): r is string => typeof r === "string" && r.length <= 200 && /^wss:\/\/[^\s]+$/.test(r)).slice(0, 4);
  const name = typeof o.name === "string" ? [...o.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim()].slice(0, 32).join("") : "";
  return { grant: o.grant, sessionKey: o.sessionKey, bridge: o.bridge, name: name || "your computer", relays, immersive: o.immersive === true };
}

// ------------------------------------------------------------------- notes

export type BridgeMessage =
  /** `back` is what the Bridge gave this page the last time (`ready`): with it, the page takes up the program it had. */
  | { t: "open"; grant: NostrEvent; sdp: string; back?: string }
  /** The Bridge is asking at the computer. */
  | { t: "wait" }
  | { t: "answer"; sdp: string }
  | { t: "refused"; why: string };

function validMessage(m: unknown): m is BridgeMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  const sdp = () => typeof o.sdp === "string" && o.sdp.length > 0 && o.sdp.length <= BRIDGE_LIMITS.maxSdpChars;
  switch (o.t) {
    case "open":
      return sdp() && typeof o.grant === "object" && o.grant !== null && (o.back === undefined || isHex64(o.back));
    case "wait":
      return true;
    case "answer":
      return sdp();
    case "refused":
      return typeof o.why === "string" && o.why.length <= BRIDGE_LIMITS.whyChars;
    default:
      return false;
  }
}

/**
 * A note for the other end, encrypted to its key (NIP-44). `bridge` is the
 * Bridge's public key, whichever end is writing. A reply names the note it
 * answers in `re`, so an old reply is never taken for a new one.
 */
export function buildBridgeSignal(bridge: string, key: Uint8Array, to: string, message: BridgeMessage, o: { re?: string; createdAt?: number } = {}): NostrEvent {
  const content = nip44Encrypt(JSON.stringify(message), getConversationKey(key, to));
  const tags = [["x", bridgeTopic(bridge)], ["p", to], ...(o.re ? [["e", o.re]] : [])];
  return finalizeEvent({ kind: ROOM_SIGNAL_KIND, created_at: o.createdAt ?? nowSeconds(), tags, content }, key);
}

export interface OpenedBridgeSignal {
  from: string;
  message: BridgeMessage;
  id: string;
  /** The id of the note this one answers, when it is a reply. */
  re?: string;
}

/**
 * Check and decrypt a note. Returns null for anything that isn't a valid,
 * fresh note addressed to this key on this Bridge's topic. Who it is from,
 * and what it answers, are for the caller to judge: the Bridge by the grant
 * inside, the page by the Bridge's key and its own request's id.
 */
export function openBridgeSignal(event: unknown, key: Uint8Array, bridge: string, now = nowSeconds()): OpenedBridgeSignal | null {
  if (!verifyEvent(event) || event.kind !== ROOM_SIGNAL_KIND) return null;
  if (getTagValue(event, "x") !== bridgeTopic(bridge)) return null;
  if (Math.abs(now - event.created_at) > BRIDGE_LIMITS.signalMaxAgeSec) return null;
  const self = getPublicKey(key);
  if (event.pubkey === self || getTagValue(event, "p") !== self) return null;
  let message: unknown;
  try {
    message = JSON.parse(nip44Decrypt(event.content, getConversationKey(key, event.pubkey)));
  } catch {
    return null;
  }
  if (!validMessage(message)) return null;
  // An `open` begins a conversation; everything else answers one.
  const re = getTagValue(event, "e");
  if ((message.t === "open") !== (re === undefined)) return null;
  if (re !== undefined && !isHex64(re)) return null;
  return { from: event.pubkey, message, id: event.id, ...(re !== undefined ? { re } : {}) };
}

// ----------------------------------------------------------------- channel

/** A program that runs on without a page, as the Bridge lists it. */
export interface KeptTerminal {
  /** Its place, 1 to 8. */
  place: number;
  /** For how many seconds its page has been gone. */
  gone: number;
  /** In how many it is ended, if nobody takes it up. */
  left: number;
}

export type BridgeControl =
  /** `keep`: this page says `end` when a terminal is put away by a press, and can take a program up again. */
  | { t: "size"; cols: number; rows: number; keep?: true }
  | { t: "here" }
  /** The person put it away themselves: its program is ended now. */
  | { t: "end" }
  /** Instead of `ready`: these run on without a page. The page answers with `take`. */
  | { t: "kept"; list: KeptTerminal[] }
  /** Take up the one at this place; 0 opens another. */
  | { t: "take"; place: number }
  /**
   * `back` is for this page alone, kept with care, good for one return, and gone when the terminal ends. `past` says how
   * many of the bytes that follow were written before: they are only to be shown, and nothing in them is answered.
   */
  | { t: "ready"; name: string; speech: boolean; back?: string; keptSec?: number; past?: number }
  | { t: "exit"; code: number };

const whole = (n: unknown, lo: number, hi: number): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.floor(n))) : null);

/** A terminal's size, held to what a Bridge will make. */
export function cleanSize(cols: unknown, rows: unknown): { cols: number; rows: number } | null {
  const c = whole(cols, BRIDGE_LIMITS.minCols, BRIDGE_LIMITS.maxCols);
  const r = whole(rows, BRIDGE_LIMITS.minRows, BRIDGE_LIMITS.maxRows);
  return c === null || r === null ? null : { cols: c, rows: r };
}

/** Read a text frame from the channel. Returns null for anything that isn't one of the few things either side says. */
export function parseBridgeControl(text: string): BridgeControl | null {
  if (text.length > 1000) return null;
  let o: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return null;
    o = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  if (o.t === "size") {
    const size = cleanSize(o.cols, o.rows);
    return size ? { t: "size", ...size, ...(o.keep === true ? { keep: true as const } : {}) } : null;
  }
  if (o.t === "here" || o.t === "end") return { t: o.t };
  if (o.t === "take") {
    const place = o.place;
    return typeof place === "number" && Number.isInteger(place) && place >= 0 && place <= BRIDGE_LIMITS.places ? { t: "take", place } : null;
  }
  if (o.t === "kept") {
    if (!Array.isArray(o.list)) return null;
    const list = o.list.slice(0, BRIDGE_LIMITS.places).flatMap((x: unknown) => {
      const k = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
      const gone = whole(k.gone, 0, 86400);
      const left = whole(k.left, 0, 86400);
      return typeof k.place === "number" && Number.isInteger(k.place) && k.place >= 1 && k.place <= BRIDGE_LIMITS.places && gone !== null && left !== null ? [{ place: k.place, gone, left }] : [];
    });
    return { t: "kept", list };
  }
  if (o.t === "ready") {
    if (typeof o.name !== "string") return null;
    // One line that can be shown as it is.
    const name = [...o.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim()].slice(0, BRIDGE_LIMITS.nameChars).join("");
    // Whether this computer will turn speech into text.
    const keptSec = whole(o.keptSec, 0, 86400);
    const past = whole(o.past, 0, BRIDGE_LIMITS.pastBytes);
    return { t: "ready", name, speech: o.speech === true, ...(isHex64(o.back) ? { back: o.back, ...(keptSec === null ? {} : { keptSec }) } : {}), ...(past === null ? {} : { past }) };
  }
  if (o.t === "exit") {
    const code = whole(o.code, -1, 255);
    return code === null ? null : { t: "exit", code };
  }
  return null;
}

// ------------------------------------------------------------------ speech

/**
 * What is said on the second channel, `speech`: the page sends what a
 * microphone heard, and the computer sends back the words. Sound goes one
 * way as binary frames between a `begin` and an `end`.
 */
export type SpeechControl =
  | { t: "begin"; lang: string }
  | { t: "end" }
  | { t: "cancel" }
  /** The words. Never a line break: speaking types, and never presses Enter. */
  | { t: "text"; text: string }
  | { t: "sorry"; why: string };

/** Words as they may be typed: one line, nothing hidden, nothing that is a key rather than a letter. */
export function cleanSpeechText(text: string): string {
  const cleaned = text
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...cleaned].slice(0, BRIDGE_LIMITS.speechChars).join("");
}

/** Read a text frame from the speech channel, from either end. Null for anything else. */
export function parseSpeechControl(text: string): SpeechControl | null {
  if (text.length > BRIDGE_LIMITS.speechChars * 8) return null;
  let o: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return null;
    o = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  if (o.t === "begin") return { t: "begin", lang: typeof o.lang === "string" && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(o.lang) ? o.lang : "en" };
  if (o.t === "end" || o.t === "cancel") return { t: o.t };
  if (o.t === "text") return typeof o.text === "string" ? { t: "text", text: cleanSpeechText(o.text) } : null;
  if (o.t === "sorry") return { t: "sorry", why: typeof o.why === "string" ? cleanSpeechText(o.why).slice(0, BRIDGE_LIMITS.whyChars) : "" };
  return null;
}
