import { buildMessageRelays, finalizeEvent, getPublicKey, isRelayAuthFor, openWrap, sealMessage, WRAP_KIND, wrapSeal, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMessages, type MessageHand } from "../src/messages.js";
import { forgetRelays } from "../src/relay-book.js";

/**
 * Messages from an inbox relay that keeps them for the person they are for (NIP-42): the hand's `auth` signs in
 * there, and only there, with that relay's own challenge. Through core's own sockets, to stand-in relays: nothing
 * leaves the test.
 */
const key = (n: number) => sha256(utf8ToBytes(`nswp messages auth test key ${n}`));
const ANN = key(1);
const BO = key(2);
const ann = getPublicKey(ANN);
const bo = getPublicKey(BO);
const T = 1_800_000_000;

/** Relays at each address, as in core's relay-auth test: private messages only for whoever signed in. */
const standIn = (kept: Record<string, NostrEvent[]>) => {
  const signIns: string[] = [];
  let made = 0;
  class Relay {
    static OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    readonly challenge = `challenge-${++made}`;
    signedIn = false;
    constructor(readonly url: string) {
      setTimeout(() => {
        this.readyState = 1;
        this.onopen?.();
        this.onmessage?.({ data: JSON.stringify(["AUTH", this.challenge]) });
      }, 1);
    }
    say(frame: unknown[]) {
      if (this.readyState === 1) setTimeout(() => this.onmessage?.({ data: JSON.stringify(frame) }), 1);
    }
    send(text: string) {
      const frame = JSON.parse(text) as unknown[];
      if (frame[0] === "AUTH") {
        const ev = frame[1] as NostrEvent;
        this.signedIn = isRelayAuthFor(ev, this.url, this.challenge);
        signIns.push(this.url);
        return this.say(["OK", ev.id, this.signedIn, ""]);
      }
      if (frame[0] === "REQ") {
        const [, sub, ...filters] = frame as [string, string, ...Filter[]];
        if (!this.signedIn && filters.some((f) => f.kinds?.includes(WRAP_KIND))) return this.say(["CLOSED", sub, "auth-required: yours only"]);
        const fits = (e: NostrEvent, f: Filter) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f["#p"] || e.tags.some((t) => t[0] === "p" && f["#p"]!.includes(t[1]!)));
        for (const e of kept[this.url] ?? []) if (filters.some((f) => fits(e, f))) this.say(["EVENT", sub, e]);
        return this.say(["EOSE", sub]);
      }
      if (frame[0] === "EVENT") {
        const ev = frame[1] as NostrEvent;
        if (ev.kind === WRAP_KIND && !this.signedIn) return this.say(["OK", ev.id, false, "auth-required: yours only"]);
        (kept[this.url] ??= []).push(ev);
        return this.say(["OK", ev.id, true, ""]);
      }
    }
    close() {
      this.readyState = 3;
    }
  }
  vi.stubGlobal("WebSocket", Relay);
  return signIns;
};

/** Ann's hand, with or without a way to sign in to relays. */
const hand = (signs: boolean) => {
  const asked: [string, string][] = [];
  const h: MessageHand = {
    pubkey: () => ann,
    ready: () => true,
    seal: async (to, text) => sealMessage({ secretKey: ANN, to, text, now: T }),
    open: async (wrap) => openWrap(wrap, ANN),
    reach: async (list) => finalizeEvent(buildMessageRelays(list, T)!, ANN),
    ...(signs
      ? {
          auth: async (relay: string, challenge: string) => {
            asked.push([relay, challenge]);
            return finalizeEvent({ kind: 22242, created_at: T, tags: [["relay", relay], ["challenge", challenge]], content: "" }, ANN);
          },
        }
      : {}),
  };
  return { h, asked };
};

/**
 * Ann reads at wss://ann-<n>.example and Bo at wss://bo-<n>.example, both relays that keep messages for their person;
 * Bo has written to her. Each test has its own addresses: in a page, core keeps a connection a while for the next asking.
 */
let n = 0;
const world = () => {
  n++;
  const at = (who: string) => `wss://${who}-${n}.example`;
  const fromBo = sealMessage({ secretKey: BO, to: ann, text: "The door in the Grove is wider now.", now: T })!;
  return {
    kept: {
      [at("usual")]: [finalizeEvent(buildMessageRelays([at("ann")], T)!, ANN), finalizeEvent(buildMessageRelays([at("bo")], T)!, BO)],
      [at("ann")]: [wrapSeal(fromBo.seals[0], ann, { now: T })!],
    } as Record<string, NostrEvent[]>,
    at,
  };
};

beforeEach(() => forgetRelays());
afterEach(() => vi.unstubAllGlobals());

describe("messages from relays that ask the visitor to sign in", () => {
  it("signs in to the inbox that asks, reads what is there, and sends through one that asks too", async () => {
    const { kept, at } = world();
    const signIns = standIn(kept);
    const { h, asked } = hand(true);
    const messages = createMessages({ hand: h, relays: [at("usual")], storage: null });
    await messages.load();
    expect(messages.thread(bo).map((m) => m.text)).toEqual(["The door in the Grove is wider now."]);
    // Only the relay that asked, with its own challenge: never the usual relay, which didn't.
    expect(asked.map(([relay]) => relay)).toEqual([at("ann")]);
    expect(asked[0]![1]).toMatch(/^challenge-\d+$/);
    expect((await messages.send(bo, "I'll walk through it.")).ok).toBe(true);
    expect(kept[at("bo")]?.filter((e) => e.kind === WRAP_KIND)).toHaveLength(1);
    expect(signIns.every((url) => url !== at("usual"))).toBe(true);
  });

  it("without `auth` on the hand, such an inbox is passed over, as before", async () => {
    const { kept, at } = world();
    standIn(kept);
    const { h } = hand(false);
    const messages = createMessages({ hand: h, relays: [at("usual")], storage: null });
    await messages.load();
    expect(messages.thread(bo)).toEqual([]);
  });
});
