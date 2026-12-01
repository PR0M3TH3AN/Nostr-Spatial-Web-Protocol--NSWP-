import { afterEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, queryRelays, type NostrEvent } from "../src/index.js";
import { TEST_KEY_1 } from "./helpers.js";

/** Asking relays (core relay.ts): each event handed over the moment it comes, while the slowest is still heard out. */
const note = finalizeEvent({ kind: 1, created_at: 1_700_000_000, tags: [], content: "hello" }, TEST_KEY_1);

/**
 * A stand-in socket: opens after `openMs`, answers a REQ with `note` after `eventMs` (never, where it is left out),
 * and says it has sent everything after `endMs`. Once closed, nothing more reaches the page, as with a real socket.
 */
const sockets = (timing: Record<string, { openMs?: number; eventMs?: number; endMs: number }>) =>
  class {
    static OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(readonly url: string) {
      setTimeout(() => this.readyState === 0 && ((this.readyState = 1), this.onopen?.()), timing[url]?.openMs ?? 0);
    }
    send(text: string) {
      const [type, sub] = JSON.parse(text) as [string, string];
      if (type !== "REQ") return;
      const t = timing[this.url]!;
      const say = (word: unknown[]) => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify(word) });
      if (t.eventMs !== undefined) setTimeout(() => say(["EVENT", sub, note]), t.eventMs);
      setTimeout(() => say(["EOSE", sub]), t.endMs);
    }
    close() {
      this.readyState = 3;
    }
  };

afterEach(() => vi.unstubAllGlobals());

describe("asking relays", () => {
  it("hands each new event over the moment it comes, once, and still waits for every relay before it is done", async () => {
    vi.stubGlobal("WebSocket", sockets({ "wss://fast.example": { eventMs: 10, endMs: 20 }, "wss://slow.example": { eventMs: 300, endMs: 400 } }));
    const started = Date.now();
    const heard: { e: NostrEvent; at: number }[] = [];
    const got = await queryRelays(["wss://fast.example", "wss://slow.example"], { kinds: [1] }, 2000, { onEvent: (e) => heard.push({ e, at: Date.now() - started }) });
    // Handed over once (the slow relay sends the same event again), long before the slow relay has finished.
    expect(heard.length).toBe(1);
    expect(heard[0]!.at).toBeLessThan(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(390);
    expect(got.relays).toEqual({ "wss://fast.example": "eose", "wss://slow.example": "eose" });
    expect(got.events.map((e) => e.id)).toEqual([note.id]);
  });

  it("gives a relay that opens late its moment to answer, though another said it had nothing long before", async () => {
    // A page opening many sockets at once (a Bag's six items, each asked of three relays): the one relay with the
    // note opens near the end of the bound, and answers 0.2 s after it is asked (the live portal, 0.103.0: tin-mug).
    vi.stubGlobal("WebSocket", sockets({ "wss://empty.example": { endMs: 10 }, "wss://late.example": { openMs: 380, eventMs: 200, endMs: 250 } }));
    const heard: NostrEvent[] = [];
    const got = await queryRelays(["wss://empty.example", "wss://late.example"], { kinds: [1] }, 400, { onEvent: (e) => heard.push(e) });
    expect([heard.length, got.events.map((e) => e.id)]).toEqual([1, [note.id]]);
    expect(got.relays).toEqual({ "wss://empty.example": "eose", "wss://late.example": "eose" });
  });
  it("still gives up on a relay that never opens, at the bound", async () => {
    vi.stubGlobal("WebSocket", sockets({ "wss://never.example": { openMs: 60_000, endMs: 0 } }));
    const started = Date.now();
    expect((await queryRelays(["wss://never.example"], { kinds: [1] }, 300)).relays).toEqual({ "wss://never.example": "timeout" });
    expect(Date.now() - started).toBeLessThan(600);
  });
});
