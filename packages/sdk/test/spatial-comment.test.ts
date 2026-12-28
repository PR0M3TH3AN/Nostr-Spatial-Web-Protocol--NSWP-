/**
 * Sending a comment to the visitor's agents (protocol/19-spatial-comments.md): by the page above, or by their own
 * private inbox. The page above, the signer and the relays are stand-ins; nothing real is signed or sent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { buildMessageRelays, commentKept, commentParts, commentRefused, COMMENTS_ADDRESS, finalizeEvent, getPublicKey, joinCommentParts, MESSAGE_RELAYS_KIND, openWrap, readCommentWord, sealMessage, WRAP_KIND, type Filter, type Mm, type NostrEvent, type SpatialComment } from "@nswp/core";
import type { CommentToSend } from "../src/spatial-comment.js";

const WORLD = "https://world.example";
const CLIENT = "https://client.example";
const INBOX = "wss://inbox.example";
const KEY = sha256(utf8ToBytes("nswp comment sending test key"));
const me = getPublicKey(KEY);
const T = 1_800_000_000_000;
const comment: SpatialComment = {
  type: "spatial-comment",
  version: 1,
  id: "0123456789abcdef01234567",
  created: 1_800_000_000,
  site: "https://says.example",
  world: { name: "Grove" },
  frame: "world-mm-y-up",
  anchorMm: [0, 0, 0],
  view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], scale: 1, xr: false },
  marks: [{ mode: "surface", pointsMm: [[0, 0, 0]] }],
  color: "#ffbb32",
  weight: 1,
  text: "A bench here.",
};
const here = { ...comment, site: WORLD };
let r = 7;
const shake = () => (r = (r * 48271) % 2147483647) % 5000;
const big: SpatialComment = { ...comment, id: "f".repeat(24), marks: Array.from({ length: 12 }, (_, m) => ({ mode: "tip" as const, pointsMm: Array.from({ length: 384 }, (_, i): Mm => (m + i ? [shake(), shake(), shake()] : [0, 0, 0])) })) };

type Mod = typeof import("../src/spatial-comment.js");
let mod: Mod;
let above: { postMessage: ReturnType<typeof vi.fn> };
let ears: Set<(e: unknown) => void>;
const say = (data: unknown, origin = CLIENT, source: unknown = above) => [...ears].forEach((fn) => fn({ source, origin, data }));
/** What was handed to the page above as a comment, and to which site. */
const handed = () => above.postMessage.mock.calls.filter((c) => (c[0] as { nswp?: string }).nswp === "comment");

const load = async (inFrame: boolean, trusted = [CLIENT]) => {
  vi.resetModules();
  ears = new Set();
  above = { postMessage: vi.fn() };
  const self = {} as Record<string, unknown>;
  self.parent = inFrame ? above : self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("location", { origin: WORLD, host: "world.example", pathname: "/", search: "", href: `${WORLD}/` });
  vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => void (type === "message" && ears.add(fn)));
  vi.stubGlobal("removeEventListener", (_type: string, fn: (e: unknown) => void) => void ears.delete(fn));
  vi.stubGlobal("WebSocket", class { constructor() { throw new Error("no network in a test"); } });
  (await import("../src/index.js")).configure({ trustedClients: trusted });
  mod = await import("../src/spatial-comment.js");
  if (inFrame) say({ nswp: "screen", holds: true, filled: false });
};

/** Relays that keep what they are sent; the visitor's inbox list is on them unless it is taken off. */
const net = () => {
  const n = {
    list: true,
    down: false,
    refuse: "" as string,
    got: [] as { to: string[]; event: NostrEvent }[],
    query: vi.fn(async (asked: string[], filter: Filter) => ({
      events: !n.down && n.list && filter.kinds?.includes(MESSAGE_RELAYS_KIND) ? [finalizeEvent(buildMessageRelays([INBOX], T / 1000 - 5000)!, KEY)] : [],
      relays: Object.fromEntries(asked.map((u) => [u, n.down ? "timeout" : "eose"])),
    })),
    publish: vi.fn(async (to: string[], event: NostrEvent) => {
      if (event.kind === WRAP_KIND) n.got.push({ to, event });
      return { relays: Object.fromEntries(to.map((u) => [u, n.refuse || "ok"])) };
    }),
  };
  return n;
};
const signerOf = (over: Partial<CommentToSend["signer"]> = {}) => {
  const s = {
    state: "unlocked" as const,
    pubkey: me as string | null,
    guest: null as boolean | null,
    more: ["messages"] as never,
    offers: null,
    host: "signin.example",
    want: vi.fn(() => true),
    unlock: vi.fn(() => true),
    seal: vi.fn(async (to: string, text: string) => sealMessage({ secretKey: KEY, to, text, now: T / 1000 })),
    ...over,
  };
  return s as typeof s & CommentToSend["signer"];
};
const send = (signer: CommentToSend["signer"], n = net(), more: Partial<CommentToSend> = {}) => mod.sendCommentToAgents({ signer, comment, relays: ["wss://usual.example"], query: n.query as never, publish: n.publish as never, now: () => T, ...more });
const opened = (n: ReturnType<typeof net>) => n.got.map((g) => openWrap(g.event, KEY)!);

beforeEach(() => load(false));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("by the visitor's own private inbox", () => {
  it("sends only their own copy, to their inbox relays, labelled and with an end date", async () => {
    const n = net();
    const signer = signerOf();
    expect(await send(signer, n)).toEqual({ ok: true, said: "Waiting in BitAgents. Open it to send." });
    expect(signer.seal.mock.calls.map((c) => c[0])).toEqual([COMMENTS_ADDRESS]);
    expect(n.got).toHaveLength(1);
    const [{ to, event }] = n.got as [(typeof n.got)[0]];
    expect(to).toEqual([INBOX]);
    expect(event.tags).toEqual([["p", me], ["L", "nswp.comment"], ["expiration", expect.stringMatching(/^\d{10}$/)]]);
    expect(Number(event.tags[2]![1]) % 86400).toBe(0);
    // The site is this page's own, whatever the comment said.
    expect(await joinCommentParts(opened(n), { from: me })).toEqual([here]);
  });

  it("sends a large drawing in four parts, all sealed before any is sent", async () => {
    const n = net();
    const signer = signerOf();
    signer.seal.mockImplementation(async (to, text) => {
      expect(n.got).toEqual([]);
      return sealMessage({ secretKey: KEY, to, text, now: T / 1000 });
    });
    expect((await send(signer, n, { comment: big })).ok).toBe(true);
    expect(n.got).toHaveLength(4);
    expect((await joinCommentParts(opened(n)))[0]!.id).toBe(big.id);
    // A no at the third part: nothing has gone.
    const m = net();
    const tired = signerOf();
    let left = 2;
    tired.seal.mockImplementation(async (to, text) => (left-- > 0 ? sealMessage({ secretKey: KEY, to, text, now: T / 1000 }) : null));
    expect(await send(tired, m, { comment: big })).toEqual({ ok: false, said: "Try again in a minute." });
    expect(m.got).toEqual([]);
  });

  it("says in one sentence why it didn't go", async () => {
    const why = async (signer: CommentToSend["signer"], change: Partial<ReturnType<typeof net>> = {}) => {
      const n = Object.assign(net(), change);
      const sent = await send(signer, n);
      return [sent.ok, sent.said, n.got.length];
    };
    expect(await why(signerOf({ state: "locked", pubkey: null }))).toEqual([false, "Sign in to send this to an agent.", 0]);
    expect(await why(signerOf({ state: "none", pubkey: null }))).toEqual([false, "Sign in to send this to an agent.", 0]);
    expect(await why(signerOf({ guest: true }))).toEqual([false, "Sign in to send this to an agent.", 0]);
    expect(await why(signerOf(), { list: false })).toEqual([false, "Open your messages in BitPortal once, then send it again.", 0]);
    expect(await why(signerOf(), { down: true })).toEqual([false, "No relay could be reached. Try again in a moment.", 0]);
    expect((await why(signerOf(), { refuse: "rejected: blocked: the recipient has no open inbox" })).slice(0, 2)).toEqual([false, "Open your messages in BitPortal once, then send it again."]);
    expect((await why(signerOf(), { refuse: "timeout" })).slice(0, 2)).toEqual([false, "No relay took it. Try again in a moment."]);
    expect(await why(signerOf({ seal: vi.fn(async () => { throw new Error("gone"); }) }))).toEqual([false, "Try again in a minute.", 0]);
    expect(await send(signerOf(), net(), { comment: { ...comment, text: "" } })).toEqual({ ok: false, said: "This comment can't be sent from here." });
  });

  it("stops where someone else has signed in meanwhile", async () => {
    const n = net();
    const signer = signerOf();
    signer.seal.mockImplementation(async (to, text) => {
      signer.pubkey = "a".repeat(64);
      return sealMessage({ secretKey: KEY, to, text, now: T / 1000 });
    });
    expect(await send(signer, n)).toEqual({ ok: false, said: "You signed in as someone else. Press Send again." });
    expect(n.got).toEqual([]);
  });

  it("asks for messages once, from the press itself, with what they have let it do already", async () => {
    const signer = signerOf({ more: ["follows"] as never });
    const going = send(signer);
    // Before anything is waited for: a browser opens a window only from the press.
    expect(signer.unlock).toHaveBeenCalledTimes(1);
    expect(signer.want).toHaveBeenCalledWith(["follows", "messages"]);
    expect(await going).toEqual({ ok: false, said: "Allow messages at signin.example, then press Send again.", asking: true });
    expect(signer.seal).not.toHaveBeenCalled();
    expect((await send(signerOf({ more: [] as never, unlock: vi.fn(() => false) }))).said).toMatch(/held the window back/);
    const never = signerOf({ more: [] as never, offers: ["follows"] as never });
    expect((await send(never)).said).toBe("signin.example doesn't let a world send messages yet.");
    expect(never.unlock).not.toHaveBeenCalled();
  });

  it("leaves the asking to the kit's own where it is given, and sends once they have said yes", async () => {
    const n = net();
    const signer = signerOf({ more: [] as never });
    let yes = () => {};
    const later = vi.fn();
    const ask = vi.fn((then: () => void) => ((yes = then), "Your sign-in address is asking."));
    expect(await send(signer, n, { ask, later })).toEqual({ ok: false, said: "Your sign-in address is asking.", asking: true });
    expect([signer.want.mock.calls.length, signer.unlock.mock.calls.length, n.got.length]).toEqual([0, 0, 0]);
    (signer as { more: unknown }).more = ["messages"];
    yes();
    await vi.waitFor(() => expect(later).toHaveBeenCalledWith({ ok: true, said: "Waiting in BitAgents. Open it to send." }));
    expect(n.got).toHaveLength(1);
  });

  it("sends once for two presses on the same comment", async () => {
    const n = net();
    const signer = signerOf();
    const [a, b] = await Promise.all([send(signer, n), send(signer, n)]);
    expect([a.ok, b.ok, n.got.length]).toEqual([true, true, 1]);
    expect((await send(signer, n)).ok).toBe(true);
    expect(n.got).toHaveLength(2);
  });
});

describe("by the page above", () => {
  beforeEach(() => load(true));

  it("hands it to a client it believes, at that client's address only, with no sign-in", async () => {
    const n = net();
    const signer = signerOf({ state: "none", pubkey: null });
    const going = send(signer, n);
    expect(handed()).toHaveLength(1);
    const [word, to] = handed()[0]!;
    expect(to).toBe(CLIENT);
    expect(readCommentWord(word, WORLD)).toEqual(here);
    // Not from another page, not about another comment, not in other words.
    say(commentKept(comment.id), CLIENT, {});
    say(commentKept(comment.id), "https://other.example");
    say(commentKept("a".repeat(24)));
    say({ nswp: "comment", t: "comment-kept" });
    let done = false;
    void going.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    say(commentKept(comment.id));
    expect(await going).toEqual({ ok: true, said: "Waiting in BitAgents. Open it to send." });
    expect(n.query).not.toHaveBeenCalled();
  });

  it("takes a no as a no, and doesn't go round it", async () => {
    for (const [why, said] of [["full", /as many comments as it can/], ["off", /isn't taking comments/]] as const) {
      const n = net();
      const going = send(signerOf(), n);
      say(commentRefused(comment.id, why));
      const sent = await going;
      expect(sent.ok).toBe(false);
      expect(sent.said).toMatch(said);
      expect(n.got).toEqual([]);
    }
  });

  it("goes by the inbox where the page above says nothing, and stops listening", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const n = net();
    const listening = ears.size;
    const going = send(signerOf(), n);
    expect(ears.size).toBe(listening + 1);
    await vi.advanceTimersByTimeAsync(1500);
    vi.useRealTimers();
    expect((await going).ok).toBe(true);
    expect([n.got.length, ears.size]).toEqual([1, listening]);
  });

  it("says nothing of it to a page above that it doesn't believe", async () => {
    await load(true, []);
    const n = net();
    expect((await send(signerOf(), n)).ok).toBe(true);
    expect(handed()).toEqual([]);
    expect(n.got).toHaveLength(1);
  });
});

describe("the Messages tab", () => {
  it("leaves a comment out of its conversations", async () => {
    const { createMessages } = await import("../src/messages.js");
    const n = net();
    await send(signerOf(), n);
    const other = "b".repeat(64);
    const wraps = n.got.map((g) => g.event);
    const query = async (asked: string[], filter: Filter) => (filter.kinds?.includes(WRAP_KIND) ? { events: wraps, relays: Object.fromEntries(asked.map((u) => [u, "eose"])) } : n.query(asked, filter));
    const messages = createMessages({ hand: { pubkey: () => me, ready: () => true, seal: async () => null, open: async (wrap) => openWrap(wrap, KEY), reach: async () => null }, relays: ["wss://usual.example"], storage: null, now: () => T, query: query as never, publish: n.publish as never });
    await messages.load();
    expect(messages.state()).toBe("ready");
    expect(messages.conversations()).toEqual([]);
    expect(messages.thread(COMMENTS_ADDRESS)).toEqual([]);
    expect(messages.thread(other)).toEqual([]);
    expect((await commentParts(comment)).length).toBe(1);
  });
});
