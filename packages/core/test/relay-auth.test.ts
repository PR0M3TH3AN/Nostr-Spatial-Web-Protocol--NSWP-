import { afterEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, isRelayAuthFor, publishEvent, queryRelays, type Filter, type NostrEvent } from "../src/index.js";
import { TEST_KEY_1, TEST_KEY_2 } from "./helpers.js";

/** Signing in to a relay that asks (NIP-42; core relay.ts): only that relay, only its own challenge, once a connection. */

const me = getPublicKey(TEST_KEY_1);
const wrap = finalizeEvent({ kind: 1059, created_at: 1_800_000_000, tags: [["p", me]], content: "sealed" }, TEST_KEY_2);
const note = finalizeEvent({ kind: 1, created_at: 1_800_000_000, tags: [], content: "hello" }, TEST_KEY_2);
const signIn = (relay: string, challenge: string, key = TEST_KEY_1) =>
  finalizeEvent({ kind: 22242, created_at: 1_800_000_000, tags: [["relay", relay], ["challenge", challenge]], content: "" }, key);

/**
 * A stand-in relay at each address: it sends a challenge when a connection opens, and keeps private messages (kind
 * 1059) for whoever has signed in, refusing to give or take them before that ("auth-required:"), as many inbox
 * relays do. Anything else it gives and takes freely. Nothing leaves the test.
 */
const standIn = (o: { late?: boolean } = {}) => {
  const kept: Record<string, NostrEvent[]> = {};
  const log: { url: string; frame: unknown[] }[] = [];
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
        // At once, as most relays send it; or after its refusal of the first asking, as some do.
        if (o.late) setTimeout(() => this.say(["AUTH", this.challenge]), 10);
        else this.onmessage?.({ data: JSON.stringify(["AUTH", this.challenge]) });
      }, 1);
    }
    say(frame: unknown[]) {
      if (this.readyState === 1) setTimeout(() => this.onmessage?.({ data: JSON.stringify(frame) }), 1);
    }
    send(text: string) {
      const frame = JSON.parse(text) as unknown[];
      log.push({ url: this.url, frame });
      const [type] = frame;
      if (type === "AUTH") {
        const ev = frame[1] as NostrEvent;
        this.signedIn = isRelayAuthFor(ev, this.url, this.challenge);
        return this.say(["OK", ev.id, this.signedIn, this.signedIn ? "" : "invalid: not this relay's sign-in"]);
      }
      if (type === "REQ") {
        const [, sub, ...filters] = frame as [string, string, ...Filter[]];
        if (!this.signedIn && filters.some((f) => f.kinds?.includes(1059))) return this.say(["CLOSED", sub, "auth-required: sign in to read your messages"]);
        for (const e of kept[this.url] ?? []) if (filters.some((f) => !f.kinds || f.kinds.includes(e.kind))) this.say(["EVENT", sub, e]);
        return this.say(["EOSE", sub]);
      }
      if (type === "EVENT") {
        const ev = frame[1] as NostrEvent;
        if (ev.kind === 1059 && !this.signedIn) return this.say(["OK", ev.id, false, "auth-required: sign in to send messages here"]);
        (kept[this.url] ??= []).push(ev);
        return this.say(["OK", ev.id, true, ""]);
      }
    }
    close() {
      this.readyState = 3;
    }
  }
  vi.stubGlobal("WebSocket", Relay);
  return { kept, log, sent: (type: string) => log.filter((l) => l.frame[0] === type) };
};

afterEach(() => vi.unstubAllGlobals());

describe("relay sign-in (NIP-42)", () => {
  it("signs in where a relay asks, with its own challenge, and asks again", async () => {
    const r = standIn();
    r.kept["wss://inbox.example"] = [wrap];
    const asked: [string, string][] = [];
    const auth = vi.fn(async (relay: string, challenge: string) => (asked.push([relay, challenge]), signIn(relay, challenge)));
    const got = await queryRelays(["wss://inbox.example"], { kinds: [1059], "#p": [me] }, 2000, { auth });
    expect(got.events.map((e) => e.id)).toEqual([wrap.id]);
    expect(got.relays["wss://inbox.example"]).toBe("eose");
    expect(asked).toEqual([["wss://inbox.example", "challenge-1"]]);
    expect(r.sent("AUTH")).toHaveLength(1);
  });

  it("waits a moment for a challenge sent after the refusal", async () => {
    const r = standIn({ late: true });
    r.kept["wss://inbox.example"] = [wrap];
    const got = await queryRelays(["wss://inbox.example"], { kinds: [1059] }, 2000, { auth: async (relay, challenge) => signIn(relay, challenge) });
    expect(got.events.map((e) => e.id)).toEqual([wrap.id]);
    expect(r.sent("AUTH")).toHaveLength(1);
  });

  it("without a way to sign in, says the relay refused, as before", async () => {
    const r = standIn();
    r.kept["wss://inbox.example"] = [wrap];
    const got = await queryRelays(["wss://inbox.example"], { kinds: [1059] }, 2000);
    expect(got.events).toEqual([]);
    expect(got.relays["wss://inbox.example"]).toBe("closed: auth-required: sign in to read your messages");
    expect(r.sent("AUTH")).toEqual([]);
  });

  it("doesn't sign in where no relay asks", async () => {
    const r = standIn();
    r.kept["wss://open.example"] = [note];
    const auth = vi.fn(async () => null);
    const got = await queryRelays(["wss://open.example"], { kinds: [1] }, 2000, { auth });
    expect(got.events.map((e) => e.id)).toEqual([note.id]);
    expect(auth).not.toHaveBeenCalled();
  });

  it("sends nothing that isn't exactly this relay's sign-in, and nothing where the visitor won't", async () => {
    for (const answer of [
      (_relay: string, challenge: string) => signIn("wss://another.example", challenge),
      (relay: string) => signIn(relay, "an old challenge"),
      (relay: string, challenge: string) => ({ ...signIn(relay, challenge), content: "and more" }),
      () => null,
    ]) {
      const r = standIn();
      r.kept["wss://inbox.example"] = [wrap];
      const got = await queryRelays(["wss://inbox.example"], { kinds: [1059] }, 2000, { auth: async (relay, challenge) => answer(relay, challenge) as NostrEvent | null });
      expect(got.events).toEqual([]);
      expect(got.relays["wss://inbox.example"]).toMatch(/^closed: auth-required/);
      expect(r.sent("AUTH")).toEqual([]);
      vi.unstubAllGlobals();
    }
  });

  it("signs in to each relay that asks, each with its own challenge, and once for askings that share a connection", async () => {
    const r = standIn();
    r.kept["wss://a.example"] = [wrap];
    r.kept["wss://b.example"] = [wrap];
    const asked: [string, string][] = [];
    const auth = async (relay: string, challenge: string) => (asked.push([relay, challenge]), signIn(relay, challenge));
    const [one, two] = await Promise.all([
      queryRelays(["wss://a.example", "wss://b.example"], { kinds: [1059] }, 2000, { auth }),
      queryRelays(["wss://a.example"], { kinds: [1059], "#p": [me] }, 2000, { auth }),
    ]);
    expect(one.relays).toEqual({ "wss://a.example": "eose", "wss://b.example": "eose" });
    expect(two.relays).toEqual({ "wss://a.example": "eose" });
    expect(asked.map(([relay]) => relay).sort()).toEqual(["wss://a.example", "wss://b.example"]);
    for (const [relay, challenge] of asked) expect(r.sent("AUTH").find((l) => l.url === relay)?.frame[1]).toMatchObject({ tags: [["relay", relay], ["challenge", challenge]] });
  });

  it("publishing: signs in where a relay refuses for want of it, and sends it again", async () => {
    const r = standIn();
    const auth = vi.fn(async (relay: string, challenge: string) => signIn(relay, challenge));
    const done = await publishEvent(["wss://inbox.example"], wrap, 2000, { auth });
    expect(done.relays["wss://inbox.example"]).toBe("ok");
    expect(r.kept["wss://inbox.example"]?.map((e) => e.id)).toEqual([wrap.id]);
    expect(auth).toHaveBeenCalledTimes(1);
    expect(r.sent("EVENT")).toHaveLength(2);
    standIn();
    const without = await publishEvent(["wss://inbox.example"], wrap, 2000);
    expect(without.relays["wss://inbox.example"]).toBe("rejected: auth-required: sign in to send messages here");
  });

  it("isRelayAuthFor: kind 22242, signed, nothing said, one relay tag and one challenge tag, both exact", () => {
    const good = signIn("wss://inbox.example", "c1");
    expect(isRelayAuthFor(good, "wss://inbox.example", "c1")).toBe(true);
    expect(isRelayAuthFor(good, "wss://inbox.example/", "c1")).toBe(false);
    expect(isRelayAuthFor(good, "wss://inbox.example", "c2")).toBe(false);
    expect(isRelayAuthFor({ ...good, id: "0".repeat(64) }, "wss://inbox.example", "c1")).toBe(false);
    const twice = finalizeEvent({ kind: 22242, created_at: 1, tags: [["relay", "wss://inbox.example"], ["relay", "wss://other.example"], ["challenge", "c1"]], content: "" }, TEST_KEY_1);
    expect(isRelayAuthFor(twice, "wss://inbox.example", "c1")).toBe(false);
    expect(isRelayAuthFor(finalizeEvent({ kind: 1, created_at: 1, tags: [["relay", "wss://inbox.example"], ["challenge", "c1"]], content: "" }, TEST_KEY_1), "wss://inbox.example", "c1")).toBe(false);
  });
});
