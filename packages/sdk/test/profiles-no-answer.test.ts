import { getPublicKey, type Filter, type QueryResult } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addFollowingControls } from "../src/following.js";
import { NO_ANSWER_HOLD } from "../src/no-answer.js";
import { createProfiles } from "../src/profiles.js";
import { forgetRelays } from "../src/relay-book.js";
import { createControls } from "../src/ui/model.js";

/**
 * People's names where no relay answers (offline, or every relay refusing): the Following tab, rebuilt each time its
 * profiles change and on the menu's 400 ms tick, asks each person once and then only as the hold allows
 * (`NO_ANSWER_HOLD`). Before, an empty answer told the tab, the tab rebuilt and asked again, as fast as relays failed.
 */
const ME = getPublicKey(new Uint8Array(32).fill(1));
const FOLLOWS = Array.from({ length: 20 }, (_, i) => getPublicKey(new Uint8Array(32).fill(i + 2)));
const tabOpen = (profiles: ReturnType<typeof createProfiles>) => {
  const people = { follows: () => FOLLOWS, isFollowing: () => true, load: async () => FOLLOWS, follow: async () => ({ ok: true, said: "" }), unfollow: async () => ({ ok: true, said: "" }), onChange: () => () => {} };
  const following = addFollowingControls(createControls({ title: "A world" }), { follows: { people: people as never, pubkey: () => ME, allowed: () => true, ask: () => "" }, profiles });
  return following;
};

beforeEach(() => {
  forgetRelays();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "queueMicrotask"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("people's names, where no relay answers", () => {
  it("are asked at most twice in a minute with the Following tab open and rebuilt every 400 ms, and the tab is never told of an empty answer", async () => {
    let asked = 0;
    const query = (_r: string[], filter: Filter, timeout = 4000): Promise<QueryResult> => {
      if (filter.kinds?.includes(0)) asked++;
      return new Promise((ok) => setTimeout(() => ok({ events: [], relays: { "wss://one.example": "timeout" } }), timeout));
    };
    const profiles = createProfiles({ relays: ["wss://one.example"], storage: null, query });
    let told = 0;
    profiles.onChange(() => told++);
    const following = tabOpen(profiles);
    for (let t = 0; t < 60_000; t += 400) {
      following.refresh();
      await vi.advanceTimersByTimeAsync(400);
    }
    // One asking is two queries (its relays, then the fallback ones where none answered: relay-book.ts), over 8 s. Then
    // held 30 s (NO_ANSWER_HOLD.first): at most two askings in the minute, never one at each rebuild.
    expect(NO_ANSWER_HOLD.first).toBe(30);
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThanOrEqual(4);
    expect(told).toBe(0);
  });

  it("are asked afresh at the visitor's own press on someone, held or not", async () => {
    let asked = 0;
    const query = (_r: string[], filter: Filter, timeout = 4000): Promise<QueryResult> => {
      if (filter.kinds?.includes(0)) asked++;
      return new Promise((ok) => setTimeout(() => ok({ events: [], relays: { "wss://one.example": "timeout" } }), timeout));
    };
    const profiles = createProfiles({ relays: ["wss://one.example"], storage: null, query });
    const following = tabOpen(profiles);
    // The first asking over (its relays, then the fallback ones) and held.
    await vi.advanceTimersByTimeAsync(10_000);
    const before = asked;
    following.refresh();
    await vi.advanceTimersByTimeAsync(400);
    expect(asked).toBe(before);
    following.choose(FOLLOWS[3]!);
    await vi.advanceTimersByTimeAsync(10);
    expect(asked).toBe(before + 1);
  });

  it("where every relay refuses the connection, open a bounded number of sockets in a minute of the tab open", async () => {
    let opened = 0;
    class Refused {
      onopen: ((e: unknown) => void) | null = null;
      onmessage: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onclose: ((e: unknown) => void) | null = null;
      readyState = 0;
      constructor(public url: string) {
        opened++;
        setTimeout(() => {
          this.readyState = 3;
          this.onerror?.({ type: "error" });
          this.onclose?.({ type: "close", code: 1006 });
        }, 5);
      }
      send() {}
      close() {}
      addEventListener(type: string, fn: (e: unknown) => void) {
        (this as unknown as Record<string, unknown>)[`on${type}`] = fn;
      }
      removeEventListener() {}
    }
    vi.stubGlobal("WebSocket", Refused);
    // One asking, alone, on profiles of its own: how many sockets it opens, fallbacks included.
    void createProfiles({ relays: ["wss://refuses.example"], storage: null }).fetch([FOLLOWS[0]!]);
    await vi.advanceTimersByTimeAsync(6000);
    const perAsk = opened;
    expect(perAsk).toBeGreaterThan(0);
    opened = 0;
    forgetRelays();
    const profiles = createProfiles({ relays: ["wss://refuses.example"], storage: null });
    const following = tabOpen(profiles);
    for (let t = 0; t < 60_000; t += 400) {
      following.refresh();
      await vi.advanceTimersByTimeAsync(400);
    }
    // The tab's page of people asked as one asking, at most twice in the minute (the hold), each opening what one opens.
    expect(opened).toBeLessThanOrEqual(2 * perAsk);
  });
});
