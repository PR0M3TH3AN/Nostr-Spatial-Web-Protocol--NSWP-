import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import {
  finalizeEvent,
  getConversationKey,
  getEventHash,
  getPublicKey,
  isSessionsAuthAsked,
  isSessionsSealAsked,
  nip44Encrypt,
  readSessionsMessage,
  readSignerReply,
  readSignerRequest,
  sealTemplate,
  sessionsRelayAt,
  SESSION_LIMITS,
  signerMessage,
} from "../src/index.js";

/** The kit's side of BitLogin's three Sessions relay asks (sessions.ts; BitLogin `docs/sessions-relay.md`, R5a). Test keys only. */
const owner = sha256(utf8ToBytes("nswp sessions core key 1"));
const me = getPublicKey(owner);
const session = getPublicKey(sha256(utf8ToBytes("nswp sessions core key 2")));
const RELAY = "wss://192.168.1.20:4300/sessions-relay";
const T = 1_765_000_000;
const auth = (tags: string[][], o: { content?: string; kind?: number } = {}) => finalizeEvent({ kind: o.kind ?? 22242, created_at: T, tags, content: o.content ?? "" }, owner);
const rumor = (tags: string[][], content: string) => {
  const w = { kind: 14, pubkey: me, created_at: T, tags, content };
  return { ...w, id: getEventHash(w) };
};
const seal = (m: unknown, to: string) => finalizeEvent(sealTemplate(nip44Encrypt(JSON.stringify(m), getConversationKey(owner, to)), T), owner);

describe("the Sessions relay's asks, checked on the kit's side", () => {
  it("a sign-in is taken only as asked: the owner's 22242, exactly the relay and the challenge", () => {
    const asked = { pubkey: me, relay: RELAY, challenge: "c-1" };
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-1"]]), asked)).toBe(true);
    expect(isSessionsAuthAsked(auth([["relay", "wss://192.168.1.20:4301/sessions-relay"], ["challenge", "c-1"]]), asked)).toBe(false);
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-2"]]), asked)).toBe(false);
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-1"], ["p", session]]), asked)).toBe(false);
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-1"]], { content: "x" }), asked)).toBe(false);
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-1"]], { kind: 1 }), asked)).toBe(false);
    expect(isSessionsAuthAsked(auth([["relay", RELAY], ["challenge", "c-1"]]), { ...asked, pubkey: session })).toBe(false);
  });

  it("a message to a session is taken only as written: its words, to it, its reply in its one form, sealed twice by the owner", () => {
    const m = rumor([["p", session], ["e", "a".repeat(64), "", "reply"]], "Make the door wider.");
    const sealed = { message: m, seals: [seal(m, session), seal(m, me)] };
    const asked = { pubkey: me, to: session, text: "Make the door wider.", replyTo: "a".repeat(64) };
    expect(isSessionsSealAsked(sealed, asked)).toBe(true);
    expect(isSessionsSealAsked(sealed, { ...asked, replyTo: undefined })).toBe(false);
    expect(isSessionsSealAsked(sealed, { ...asked, text: "Something else." })).toBe(false);
    expect(isSessionsSealAsked({ ...sealed, message: { ...m, id: "f".repeat(64) } }, asked)).toBe(false);
    expect(isSessionsSealAsked({ ...sealed, seals: [sealed.seals[0]] }, asked)).toBe(false);
  });

  it("a message of the threads is read at a session's length, its id its own hash", () => {
    const long = rumor([["p", me], ["subject", "grove-door"]], "y".repeat(9000));
    const read = readSessionsMessage({ ...long, pubkey: me }, me);
    expect(read?.text.length).toBe(SESSION_LIMITS.chars);
    expect(read?.subject).toBe("grove-door");
    expect(readSessionsMessage({ ...long, id: "f".repeat(64) }, me)).toBeNull();
    expect(readSessionsMessage({ ...long, kind: 1 }, me)).toBeNull();
    expect(readSessionsMessage("not a message", me)).toBeNull();
  });

  it("the asks and answers are read by BitLogin's names", () => {
    expect(readSignerRequest(signerMessage({ t: "sessionsAuth", id: "s1", relay: RELAY, challenge: "c-1" }))).toEqual({ t: "sessionsAuth", id: "s1", relay: RELAY, challenge: "c-1" });
    expect(readSignerRequest(signerMessage({ t: "sessionsAuth", id: "s1", relay: RELAY, challenge: "" }))).toBeNull();
    expect(readSignerRequest(signerMessage({ t: "sessionsSeal", id: "s2", to: session, text: "hi", replyTo: "a".repeat(64) }))).toEqual({ t: "sessionsSeal", id: "s2", to: session, text: "hi", replyTo: "a".repeat(64) });
    expect(readSignerRequest(signerMessage({ t: "sessionsSeal", id: "s2", to: session, text: "hi", replyTo: "nope" }))).toBeNull();
    const m = rumor([["p", session]], "hi");
    const reply = readSignerReply(signerMessage({ t: "sessionsSealed", id: "s2", message: m, seals: [seal(m, session), seal(m, me)] }));
    expect(reply?.t).toBe("sessionsSealed");
    expect(readSignerReply(signerMessage({ t: "sessionsMessage", id: "s3", message: m }))).toEqual({ t: "sessionsMessage", id: "s3", message: m });
    expect(readSignerReply(signerMessage({ t: "refused", id: "s3", why: "not-sessions" }))).toEqual({ t: "refused", id: "s3", why: "not-sessions" });
  });
});

describe("where this page's Sessions relay is", () => {
  const page = { protocol: "https:", host: "192.168.1.20:4300", hostname: "192.168.1.20" };
  it("on this page's own address, over wss, only for a local https page and a short path", () => {
    expect(sessionsRelayAt({ sessionsRelay: "/sessions-relay" }, page)).toBe(RELAY);
    expect(sessionsRelayAt({ "https://mine.world": "https://192.168.1.20:4300" }, page)).toBeNull();
    expect(sessionsRelayAt({ sessionsRelay: "/sessions-relay" }, { ...page, protocol: "http:" })).toBeNull();
    expect(sessionsRelayAt({ sessionsRelay: "/sessions-relay" }, { protocol: "https:", host: "bitportal.network", hostname: "bitportal.network" })).toBeNull();
    for (const bad of ["//evil.example/x", "wss://evil.example", "/a/b", "/", 42, null]) expect(sessionsRelayAt({ sessionsRelay: bad }, page), String(bad)).toBeNull();
    expect(sessionsRelayAt(null, page)).toBeNull();
  });
});
