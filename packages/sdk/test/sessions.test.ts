import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey, openWrap, signerMessage, SESSION_LIMITS, verifyEvent, type NostrEvent } from "@nswp/core";
import { sessionsStandIn, writeTo } from "./sessions-stand-in.js";

/**
 * The Sessions tab's reading and writing (sessions.ts), through the world's own signer (signer.ts) and a stand-in
 * for BitLogin's frame that answers its three asks by their own names (sessions-stand-in.ts), to a stand-in relay
 * that is only a socket this test speaks for. Test keys only; nothing leaves the test.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://192.168.1.20:4300";
const RELAY = "wss://192.168.1.20:4300/sessions-relay";
const key = (n: number) => sha256(utf8ToBytes(`nswp sessions test key ${n}`));
const owner = key(1);
const session = key(2);
const friend = key(3);
const T = Math.floor(Date.now() / 1000) - 100;

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let signer: Signer;
let standIn: ReturnType<typeof sessionsStandIn>;

/** The relay's side: what the page sent, and a way to answer. */
const relay = () => {
  const sent: unknown[][] = [];
  let socket: import("../src/sessions.js").SessionsSocket | null = null;
  const make = () => {
    socket = { readyState: 1, send: (d: string) => sent.push(JSON.parse(d) as unknown[]), close: () => socket?.onclose?.(), onopen: null, onmessage: null, onclose: null, onerror: null };
    return socket;
  };
  const say = (...frame: unknown[]) => socket?.onmessage?.({ data: JSON.stringify(frame) });
  return { sent, make, say, sent1: (what: string) => sent.filter((f) => f[0] === what) };
};
const settle = async () => {
  for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(0);
};

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  standIn = sessionsStandIn({ secretKey: owner, relay: RELAY });
  // The frame answers at once, as BitLogin's would, by BitLogin's names.
  frameWindow = { postMessage: vi.fn((data: unknown) => queueMicrotask(() => {
    const reply = standIn.answer(data);
    if (reply) hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
  })) };
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: vi.fn() } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: WORLD, search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await vi.advanceTimersByTimeAsync(0);
  hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage({ t: "ready" }) });
  hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage({ t: "state", unlocked: true, pubkey: standIn.pubkey, name: "Owner" }) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sessionsFor = async (r: ReturnType<typeof relay>, url = RELAY) => {
  const { createSessions } = await import("../src/sessions.js");
  return createSessions({
    url,
    socket: r.make,
    hand: {
      pubkey: () => signer.pubkey,
      auth: (relayUrl, challenge) => signer.sessionsAuth(relayUrl, challenge),
      seal: (to, text, replyTo) => signer.sessionsSeal(to, text, replyTo),
      open: (wrap) => signer.sessionsOpen(wrap),
    },
  });
};

describe("a thread, as it is drawn", () => {
  const m = (id: string, from: string, at: number, replyTo?: string) => ({ id: id.repeat(64), from, to: [], text: id, at, ...(replyTo ? { replyTo: replyTo.repeat(64) } : {}) });
  it("puts each reply under the message it answers, oldest first throughout", async () => {
    const { threaded } = await import("../src/sessions.js");
    const me = "1".repeat(64);
    const it2 = "2".repeat(64);
    // He asks two things; it answers the second first, then the first; a reply to something not here stands in time.
    const thread = [m("a", me, 10), m("b", me, 20), m("c", it2, 30, "b"), m("d", it2, 40, "a"), m("e", it2, 50, "f"), m("g", me, 60, "d")];
    expect(threaded(thread).map((x) => x.text)).toEqual(["a", "d", "g", "b", "c", "e"]);
  });

  it("says a message is not answered yet only after a few minutes with nothing from the session since", async () => {
    const { notAnswered, NOT_ANSWERED_SEC } = await import("../src/sessions.js");
    const me = "1".repeat(64);
    const it2 = "2".repeat(64);
    expect(notAnswered([m("a", me, 100)], it2, 100 + NOT_ANSWERED_SEC - 1)).toBeNull();
    expect(notAnswered([m("a", me, 100)], it2, 100 + NOT_ANSWERED_SEC)).toBe(100);
    expect(notAnswered([m("a", me, 100), m("b", it2, 150)], it2, 1000)).toBeNull();
    // Answered by a reply stamped a moment earlier on the session's clock, which marks what it answers.
    expect(notAnswered([m("a", me, 100), m("b", it2, 90, "a")], it2, 1000)).toBeNull();
    expect(notAnswered([m("b", it2, 90)], it2, 1000)).toBeNull();
  });
});

describe("the owner's sessions, through his own relay and the world's signer", () => {
  it("signs in for the address it connected to, reads a session's thread whatever order it comes in, and leaves a friend's message unread", async () => {
    const r = relay();
    const s = await sessionsFor(r);
    s.start();
    expect(s.state()).toBe("connecting");
    r.say("AUTH", "challenge-123");
    await settle();
    // The 22242 the stand-in made, checked by the kit: the owner's, for exactly this relay and challenge.
    const [, auth] = r.sent1("AUTH")[0] as [string, NostrEvent];
    expect(verifyEvent(auth)).toBe(true);
    expect(auth.kind).toBe(22242);
    expect(auth.tags).toEqual([["relay", RELAY], ["challenge", "challenge-123"]]);
    expect(standIn.asked).toContain("sessionsAuth");
    // Nothing is asked for until the relay has taken the sign-in.
    expect(r.sent1("REQ")).toHaveLength(0);
    r.say("OK", auth.id, true, "");
    await settle();
    expect(s.state()).toBe("ready");
    expect(r.sent1("REQ")[0]).toEqual(["REQ", "sessions", { kinds: [1059], "#p": [standIn.pubkey] }]);

    const me = standIn.pubkey;
    const sk = getPublicKey(session);
    // The session's reply comes before its announcement, and a friend's private message is among them.
    const reply = writeTo(session, me, { text: "Done: the door is wider.", tags: [["e", "a".repeat(64), "", "reply"], ["subject", "grove-door"]], at: T + 20 });
    const announced = writeTo(session, me, { text: "grove-door is here.", tags: [["nswp-session", "start", "grove-door", "/home/owner/worlds/grove", "wider-door"], ["subject", "grove-door"]], at: T + 10 });
    const friends = writeTo(friend, me, { text: "Hello from a friend", at: T + 15 });
    for (const w of [reply.wrap, friends.wrap, announced.wrap]) r.say("EVENT", "sessions", w);
    r.say("EOSE", "sessions");
    await settle();
    expect(s.sessions()).toEqual([{ key: sk, name: "grove-door", folder: "/home/owner/worlds/grove", branch: "wider-door", started: T + 10, at: T + 20, unread: 0 }]);
    const thread = s.thread(sk);
    expect(thread.map((m) => m.text)).toEqual(["grove-door is here.", "Done: the door is wider."]);
    expect(thread[1]).toMatchObject({ id: reply.id, replyTo: "a".repeat(64), subject: "grove-door" });
    expect(JSON.stringify(s.thread(getPublicKey(friend)))).not.toContain("friend");

    // A new one after he has caught up is counted as new.
    const later = writeTo(session, me, { text: "Pushed.", at: Math.floor(Date.now() / 1000) + 5 });
    r.say("EVENT", "sessions", later.wrap);
    await settle();
    expect(s.sessions()[0]!.unread).toBe(1);
    s.seen(sk);
    expect(s.sessions()[0]!.unread).toBe(0);
    // Seen again with nothing new: nothing has changed, so nothing is said to have. The panel says "seen" each time it
    // is drawn, and the tab draws it again on every change, so saying so held the page in that loop (2026-12-11).
    let told = 0;
    const off = s.onChange(() => {
      told++;
      if (told < 50) s.seen(sk);
    });
    s.seen(sk);
    s.seen(sk);
    expect(told).toBe(0);
    off();

    // Started again, on another branch: its latest announcement says what it is now; an older one doesn't undo it.
    r.say("EVENT", "sessions", writeTo(session, me, { text: "grove-door is here again.", tags: [["nswp-session", "start", "grove-door", "/home/owner/worlds/grove", "next-door"]], at: T + 40 }).wrap);
    r.say("EVENT", "sessions", writeTo(session, me, { text: "an old start", tags: [["nswp-session", "start", "grove-door", "/home/owner/worlds/grove", "old-door"]], at: T + 1 }).wrap);
    await settle();
    expect(s.sessions()[0]).toMatchObject({ branch: "next-door", started: T + 40 });
    // Started again after he has looked: in the thread, and not counted as new.
    r.say("EVENT", "sessions", writeTo(session, me, { text: "grove-door started again.", tags: [["nswp-session", "start", "grove-door", "/home/owner/worlds/grove", "wider-door"]], at: Math.floor(Date.now() / 1000) + 6 }).wrap);
    await settle();
    expect(s.thread(sk).map((m) => m.text)).toContain("grove-door started again.");
    expect(s.sessions()[0]!.unread).toBe(0);
  });

  it("writes to a session: the signer writes and seals, this page wraps and sends both, and the session can read it", async () => {
    const r = relay();
    const s = await sessionsFor(r);
    s.start();
    r.say("AUTH", "c1");
    await settle();
    r.say("OK", (r.sent1("AUTH")[0]![1] as NostrEvent).id, true, "");
    await settle();
    const sk = getPublicKey(session);
    r.say("EVENT", "sessions", writeTo(session, standIn.pubkey, { text: "hi", tags: [["nswp-session", "start", "grove-door", "/w", "main"]], at: T }).wrap);
    r.say("EOSE", "sessions");
    await settle();
    const long = "word ".repeat(1900);
    const going = s.send(sk, long);
    await settle();
    const events = r.sent1("EVENT").map((f) => f[1] as NostrEvent);
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.kind)).toEqual([1059, 1059]);
    expect(events[0]!.tags).toEqual([["p", sk]]);
    expect(events[1]!.tags).toEqual([["p", standIn.pubkey]]);
    r.say("OK", events[0]!.id, true, "");
    expect(await going).toEqual({ ok: true, said: "" });
    // The session opens it with its own key: from the owner, to it, every word (longer than a person's 2,000).
    const read = openWrap(events[0]!, session, { chars: SESSION_LIMITS.chars });
    expect(read).toMatchObject({ from: standIn.pubkey, to: [sk] });
    expect(read!.text.length).toBeGreaterThan(2000);
    expect(s.thread(sk).at(-1)).toMatchObject({ from: standIn.pubkey, text: read!.text });
  });

  it("a relay BitLogin doesn't hold: no sign-in is sent, and it says so", async () => {
    const r = relay();
    const s = await sessionsFor(r, "wss://192.168.1.20:4301/sessions-relay");
    s.start();
    r.say("AUTH", "c2");
    await settle();
    expect(r.sent1("AUTH")).toHaveLength(0);
    expect(s.state()).toBe("refused");
  });

  it("a session that hasn't announced itself can't be written to", async () => {
    const r = relay();
    const s = await sessionsFor(r);
    s.start();
    r.say("AUTH", "c3");
    await settle();
    r.say("OK", (r.sent1("AUTH")[0]![1] as NostrEvent).id, true, "");
    await settle();
    expect(await s.send(getPublicKey(session), "hello")).toMatchObject({ ok: false });
    expect(r.sent1("EVENT")).toHaveLength(0);
  });
});
