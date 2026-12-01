import { afterEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, queryRelays, type NostrEvent } from "../src/index.js";
import { TEST_KEY_1 } from "./helpers.js";

/** Asking relays (core relay.ts): each event handed over the moment it comes, while the slowest is still heard out. */
const note = finalizeEvent({ kind: 1, created_at: 1_700_000_000, tags: [], content: "hello" }, TEST_KEY_1);

/** A stand-in socket: answers a REQ with `note` after `eventMs`, and says it has sent everything after `endMs`. */
const sockets = (timing: Record<string, { eventMs: number; endMs: number }>) =>
  class {
    static OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(readonly url: string) {
      setTimeout(() => ((this.readyState = 1), this.onopen?.()), 0);
    }
    send(text: string) {
      const [type, sub] = JSON.parse(text) as [string, string];
      if (type !== "REQ") return;
      const t = timing[this.url]!;
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(["EVENT", sub, note]) }), t.eventMs);
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(["EOSE", sub]) }), t.endMs);
    }
    close() {}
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
});
