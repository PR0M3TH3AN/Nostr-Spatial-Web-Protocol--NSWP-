import { afterEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, queryRelays, RELAY_ANSWER_MS, type NostrEvent, type QueryResult } from "../src/index.js";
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


/** Five hundred notes, each its own: a relay's whole answer to a pool's question (BitPortal's POOL_FILTER asks for 500). */
const many = Array.from({ length: 500 }, (_, i) => finalizeEvent({ kind: 1, created_at: 1_700_000_000 + i, tags: [], content: `note ${i}` }, TEST_KEY_1));

/**
 * A stand-in socket that sends a long answer slowly: opens after `openMs`, then `perTick` of `events` each `tickMs`
 * from the REQ, and says it has sent everything after the last (never, where `forever` is set: it starts over).
 */
const streaming = (o: { openMs: number; events: NostrEvent[]; perTick: number; tickMs: number; forever?: boolean; silent?: boolean }) =>
  class {
    static OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    static askedAt = 0;
    constructor(readonly url: string) {
      setTimeout(() => this.readyState === 0 && ((this.readyState = 1), this.onopen?.()), o.openMs);
    }
    send(text: string) {
      const [type, sub] = JSON.parse(text) as [string, string];
      if (type !== "REQ" || o.silent) return;
      const say = (word: unknown[]) => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify(word) });
      let next = 0;
      const tick = setInterval(() => {
        if (this.readyState !== 1) return clearInterval(tick);
        for (let k = 0; k < o.perTick; k++) {
          if (next >= o.events.length) {
            if (!o.forever) {
              clearInterval(tick);
              say(["EOSE", sub]);
              return;
            }
            next = 0;
          }
          say(["EVENT", sub, o.events[next++]]);
        }
      }, o.tickMs);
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
  describe("answering soon after the first relay that finishes (soonMs)", () => {
    // On the relays' own clock, so a busy machine changes nothing.
    const clocked = async <T>(run: () => Promise<T>): Promise<T> => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
      try {
        return await run();
      } finally {
        vi.useRealTimers();
      }
    };
    const ask = (relays: string[], o: Parameters<typeof queryRelays>[3]) => {
      const from = Date.now();
      const seen: { got?: QueryResult; at?: number; rest: { all: QueryResult; at: number }[] } = { rest: [] };
      void queryRelays(relays, { kinds: [1] }, 4000, { ...o, onRest: (all) => seen.rest.push({ all, at: Date.now() - from }) }).then((got) => {
        seen.got = got;
        seen.at = Date.now() - from;
      });
      return seen;
    };

    it("leaves a silent relay behind, says which it still hears, and tells the whole once it has given up", () =>
      clocked(async () => {
        vi.stubGlobal("WebSocket", sockets({ "wss://fast-s1.example": { eventMs: 10, endMs: 20 }, "wss://silent-s1.example": { endMs: 60_000 } }));
        const seen = ask(["wss://fast-s1.example", "wss://silent-s1.example"], { soonMs: 300 });
        await vi.advanceTimersByTimeAsync(300);
        expect(seen.got).toBeUndefined();
        await vi.advanceTimersByTimeAsync(100);
        expect(seen.got).toEqual({ events: [note], relays: { "wss://fast-s1.example": "eose" }, early: true });
        expect(seen.rest).toEqual([]);
        await vi.advanceTimersByTimeAsync(8000);
        expect(seen.rest.map((r) => r.all.relays)).toEqual([{ "wss://fast-s1.example": "eose", "wss://silent-s1.example": "timeout" }]);
      }));

    it("never takes a first empty answer for nothing there: it waits for the relay that has it", () =>
      clocked(async () => {
        vi.stubGlobal("WebSocket", sockets({ "wss://empty-s2.example": { endMs: 10 }, "wss://slow-s2.example": { eventMs: 1500, endMs: 1600 }, "wss://silent-s2.example": { endMs: 60_000 } }));
        const seen = ask(["wss://empty-s2.example", "wss://slow-s2.example", "wss://silent-s2.example"], { soonMs: 300 });
        await vi.advanceTimersByTimeAsync(1400);
        expect(seen.got).toBeUndefined();
        await vi.advanceTimersByTimeAsync(500);
        expect([seen.got?.events.length, seen.got?.early]).toEqual([1, true]);
      }));

    it("is a whole answer, told once, where every relay finishes in time, and where none has it", () =>
      clocked(async () => {
        vi.stubGlobal("WebSocket", sockets({ "wss://one-s3.example": { eventMs: 10, endMs: 20 }, "wss://two-s3.example": { endMs: 100 }, "wss://none-s3.example": { endMs: 50 } }));
        const both = ask(["wss://one-s3.example", "wss://two-s3.example"], { soonMs: 300 });
        const none = ask(["wss://none-s3.example"], { soonMs: 300 });
        await vi.advanceTimersByTimeAsync(5000);
        expect([both.got?.early, Object.keys(both.got!.relays).length, both.rest.length]).toEqual([undefined, 2, 0]);
        expect([none.got?.early, none.got?.events, none.rest.length]).toEqual([undefined, [], 0]);
      }));
  });
  // BitPortal (2026-12-08, load 25): Cyberspace's pool asked for up to 500 announcements as its build ran; the relay was
  // still sending them, each checked on the page's own thread as it came, when its moment from the REQ ran out.
  describe("a relay still sending is heard out, from the last thing it sent", () => {
    // A bound of RELAY_ANSWER_MS and a connection opening 50 ms in: the late-open moment, RELAY_ANSWER_MS from the REQ.
    const bound = RELAY_ANSWER_MS;
    it("takes all 500 of a slow answer that runs past RELAY_ANSWER_MS from the REQ, to its end", async () => {
      // Ten each 40 ms: 2 s from the REQ before the EOSE, never a gap near RELAY_ANSWER_MS. A bound of 3 s, opened
      // late at 1.55 s: the moment is RELAY_ANSWER_MS from the REQ, then from each thing sent, up to 4.5 s from it.
      // On the relay's clock, not the machine's: checking 500 signatures as they come took the answer past 4.5 s of
      // wall time at load 27 (the orchestrator's check:changed, 2026-12-09; here 1 in 3 under 8 busy cores). What is
      // asked is whether a relay still sending is heard out, so the time the checking takes is left out of it.
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
      try {
        vi.stubGlobal("WebSocket", streaming({ openMs: 1550, events: many, perTick: 10, tickMs: 40 }));
        const heard: NostrEvent[] = [];
        const asking = queryRelays(["wss://slow-500.example"], { kinds: [1] }, 3000, { onEvent: (e) => heard.push(e) });
        // Past the EOSE (1.55 s + 50 ticks of 40 ms), and short of the hard limit (1.55 s + 4.5 s).
        await vi.advanceTimersByTimeAsync(1550 + 51 * 40 + 100);
        const got = await asking;
        expect(got.relays).toEqual({ "wss://slow-500.example": "eose" });
        expect([got.events.length, heard.length]).toEqual([500, 500]);
      } finally {
        vi.useRealTimers();
      }
    }, 15_000);
    it("still gives up on a relay asked late that sends nothing, RELAY_ANSWER_MS from the REQ", async () => {
      vi.stubGlobal("WebSocket", streaming({ openMs: 50, events: [], perTick: 0, tickMs: 40, silent: true }));
      const started = Date.now();
      const got = await queryRelays(["wss://silent.example"], { kinds: [1] }, bound);
      const took = Date.now() - started;
      expect(got.relays).toEqual({ "wss://silent.example": "timeout" });
      expect(took).toBeGreaterThanOrEqual(50 + RELAY_ANSWER_MS - 20);
      expect(took).toBeLessThan(50 + RELAY_ANSWER_MS + 400);
    }, 15_000);
    it("ends a relay that never stops sending, at the bound and RELAY_ANSWER_MS more from the REQ", async () => {
      vi.stubGlobal("WebSocket", streaming({ openMs: 50, events: many.slice(0, 20), perTick: 1, tickMs: 20, forever: true }));
      const started = Date.now();
      const got = await queryRelays(["wss://endless.example"], { kinds: [1] }, bound);
      const took = Date.now() - started;
      expect(got.relays).toEqual({ "wss://endless.example": "timeout" });
      expect(got.events.length).toBe(20);
      expect(took).toBeGreaterThanOrEqual(50 + bound + RELAY_ANSWER_MS - 20);
      expect(took).toBeLessThan(50 + bound + RELAY_ANSWER_MS + 500);
    }, 15_000);
  });
});
