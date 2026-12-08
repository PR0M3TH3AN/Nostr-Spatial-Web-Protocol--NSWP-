import { DEFAULT_RELAYS, pickRelays, queryRelays, RELAY_KEEP_MS, RELAY_PICK, type RelayNotes } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askWell, forgetRelays, queryBacked } from "../src/relay-book.js";

/**
 * Relays that refuse, or say nothing, as BitPortal's ten-minute soak found them (2026-12-03): a refusing relay asked by
 * itself again and again, the monitors' relays asked again at every asking, and listeners left on every socket.
 */
type Way = "refuses" | "silent" | "answers";
const host = (url: string) => url.replace("wss://", "").replace(/\/$/, "");
/**
 * Stand-in sockets, each relay behaving one way; every socket counted, and every handler still set on one. A relay counts
 * as asked when a REQ is sent to it, or when a socket to it is opened and refused (so never gets one): sockets are shared
 * and kept a while in a browser (core relay.ts, `joinRelay`), so an asking may reach a relay with no new socket.
 */
const relays = (ways: Record<string, Way>, fallback: Way = "answers") => {
  const asked: string[][] = [];
  let batch: string[] = [];
  const sockets: Stand[] = [];
  class Stand {
    static OPEN = 1;
    readyState = 0;
    onopen: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    onmessage: ((e: unknown) => void) | null = null;
    constructor(public url: string) {
      sockets.push(this);
      const way = ways[host(url)] ?? fallback;
      if (way === "refuses") batch.push(host(url));
      setTimeout(() => {
        if (way === "refuses") return void (this.onerror?.({}), this.onclose?.({}));
        this.readyState = 1;
        this.onopen?.({});
      }, 5);
    }
    send(raw: string) {
      const m = JSON.parse(raw) as unknown[];
      if (m[0] === "REQ" && !batch.includes(host(this.url))) batch.push(host(this.url));
      if (m[0] === "REQ" && (ways[host(this.url)] ?? fallback) === "answers") setTimeout(() => this.onmessage?.({ data: JSON.stringify(["EOSE", m[1]]) }), 5);
    }
    close() {
      this.readyState = 3;
    }
  }
  vi.stubGlobal("WebSocket", Stand);
  return {
    asked,
    sockets,
    /** The handlers still set on any socket that has ended: what would be left of every asking. */
    handlers: () => sockets.filter((s) => s.readyState === 3).reduce((n, s) => n + [s.onopen, s.onerror, s.onclose, s.onmessage].filter(Boolean).length, 0),
    /** Sockets not ended: those kept for the next asking. */
    kept: () => sockets.filter((s) => s.readyState !== 3),
    next: () => {
      batch = [];
      asked.push(batch);
    },
  };
};
const askOnce = async (r: ReturnType<typeof relays>, usual = DEFAULT_RELAYS) => {
  r.next();
  const p = askWell({ kinds: [37303], "#d": ["a-hat"] }, { own: [], usual, timeoutMs: 4000 });
  await vi.advanceTimersByTimeAsync(9000);
  await p;
};

beforeEach(() => {
  forgetRelays();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  // A browser's page: the backup may be used (relay-book.ts, `mayAskBackUp`).
  vi.stubGlobal("document", {});
});
afterEach(async () => {
  // Connections kept for the next asking are let go, so none is shared into the next test's stand-ins.
  await vi.advanceTimersByTimeAsync(RELAY_KEEP_MS + 1);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("picking relays when none is working", () => {
  it("asks the best few, never one alone", () => {
    const now = Date.now();
    const failing: RelayNotes = Object.fromEntries(DEFAULT_RELAYS.map((u, i) => [u, { ok: 0, failed: 4 + i, at: now }]));
    const picked = pickRelays({ own: [], usual: DEFAULT_RELAYS, notes: failing, now }).relays;
    expect(picked.length).toBe(RELAY_PICK.least);
    // Where one is working, the failing ones are passed over as before.
    const oneUp: RelayNotes = { ...failing, [DEFAULT_RELAYS[2]!]: { ok: 6, failed: 0, at: now } };
    expect(pickRelays({ own: [], usual: DEFAULT_RELAYS, notes: oneUp, now }).relays).toEqual([DEFAULT_RELAYS[2]]);
  });
});

describe("a relay that refuses, one that says nothing, and ones that answer", () => {
  it("a refusing relay is counted against, and not asked again while the others answer", async () => {
    const r = relays({ "nos.lol": "refuses" });
    for (let i = 0; i < 6; i++) await askOnce(r);
    expect(r.asked[0]).toContain("nos.lol");
    for (const batch of r.asked.slice(1)) expect(batch).not.toContain("nos.lol");
    for (const batch of r.asked) expect(batch.length).toBeGreaterThanOrEqual(3);
  });

  it("a relay that connects and says nothing is counted against too", async () => {
    const r = relays({ "nos.lol": "silent" });
    for (let i = 0; i < 6; i++) await askOnce(r);
    for (const batch of r.asked.slice(1)) expect(batch).not.toContain("nos.lol");
  });

  it("where every relay refuses, no asking goes to a relay that refused by itself", async () => {
    const r = relays({}, "refuses");
    for (let i = 0; i < 8; i++) await askOnce(r);
    const usual = DEFAULT_RELAYS.map(host);
    const refusedBefore = new Set<string>();
    for (const batch of r.asked) {
      const ofUsual = batch.filter((h) => usual.includes(h));
      // One alone only where it hadn't been tried: one that refused is asked with others, or not at all.
      if (ofUsual.length === 1) expect(refusedBefore.has(ofUsual[0]!), JSON.stringify(r.asked)).toBe(false);
      for (const h of ofUsual) refusedBefore.add(h);
    }
    // Once every one has refused, each asking goes to the best few of them.
    for (const batch of r.asked.slice(-3)) expect(batch.filter((h) => usual.includes(h)).length).toBe(RELAY_PICK.least);
  });
});

describe("relay discovery that finds nothing", () => {
  it("is held, not asked again at every asking that no relay answered", async () => {
    let discovered = 0;
    const query = vi.fn(async (urls: string[], filter: { kinds?: number[] }) => {
      if (filter.kinds?.includes(30166)) discovered++;
      return { events: [], relays: Object.fromEntries(urls.map((u) => [u, "error: connection failed"])) };
    });
    for (let i = 0; i < 20; i++) {
      const p = queryBacked(["wss://nos.lol"], { kinds: [37303] }, 4000, { query });
      await vi.advanceTimersByTimeAsync(1000);
      await p;
    }
    expect(discovered).toBe(1);
    // Past its hold (30 s), asked once more.
    await vi.advanceTimersByTimeAsync(31_000);
    await queryBacked(["wss://nos.lol"], { kinds: [37303] }, 4000, { query });
    expect(discovered).toBe(2);
  });
});

describe("a socket's listeners", () => {
  it("are taken off as its asking ends: 100 askings leave no more than one", async () => {
    const r = relays({ "nos.lol": "refuses", "relay.primal.net": "silent" });
    const ask = async () => {
      const p = queryRelays(["wss://nos.lol", "wss://relay.primal.net", "wss://relay.snort.social"], { kinds: [1] }, 4000);
      await vi.advanceTimersByTimeAsync(5000);
      await p;
    };
    await ask();
    const afterOne = r.handlers();
    for (let i = 0; i < 99; i++) await ask();
    // The refusing and the silent relay's sockets end each time; the answering one's is kept and shared, one at most.
    expect(r.sockets.length).toBeLessThanOrEqual(201);
    expect(r.handlers()).toBeLessThanOrEqual(afterOne);
    expect(r.handlers()).toBe(0);
    expect(r.kept().map((s) => host(s.url))).toEqual(["relay.snort.social"]);
  });
});
