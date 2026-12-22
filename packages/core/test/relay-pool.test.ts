import { afterEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, publishEvent, queryRelays, RELAY_ASK_MOST, RELAY_KEEP_MS, RELAY_SUBS_PER_SOCKET, relayQuestions } from "../src/index.js";
import { TEST_KEY_1 } from "./helpers.js";

// Askings of one relay share its connection (core relay.ts, RELAY_KEEP_MS): what reaches the relay is the same
// subscriptions with the same filters as before, on fewer sockets; and how each asking ends is as it was.
const one = finalizeEvent({ kind: 1, created_at: 1_700_000_000, tags: [], content: "kind one" }, TEST_KEY_1);
const two = finalizeEvent({ kind: 2, created_at: 1_700_000_000, tags: [], content: "kind two" }, TEST_KEY_1);

type Said = { url: string; word: unknown[] };
/**
 * Stand-in relays. Each socket made is kept in `made`, and each word sent in `said`. A relay answers a REQ with the
 * notes its filter's kinds name, then EOSE, unless told otherwise: `silent` answers nothing, `noEnd` never says EOSE,
 * `drops` closes the connection 20 ms after its first REQ. OK answers an EVENT.
 */
const relays = (how: Record<string, "silent" | "noEnd" | "drops" | "ok" | "tampers" | "slow"> = {}) => {
  const made: { url: string; closed: boolean }[] = [];
  const said: Said[] = [];
  class Stand {
    static OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((m: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    record: { url: string; closed: boolean };
    constructor(readonly url: string) {
      this.record = { url, closed: false };
      made.push(this.record);
      setTimeout(() => this.readyState === 0 && ((this.readyState = 1), this.onopen?.()), 1);
    }
    send(text: string) {
      const word = JSON.parse(text) as unknown[];
      said.push({ url: this.url, word });
      const way = how[this.url] ?? "ok";
      // A slow relay takes 300 ms over each answer.
      const say = (w: unknown[]) => setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify(w) }), way === "slow" ? 300 : 2);
      if (word[0] === "EVENT") return say(["OK", (word[1] as { id: string }).id, true, ""]);
      if (word[0] !== "REQ" || way === "silent") return;
      // As BitRelay does: a question over its size is refused whole.
      if (way === "strict" && (word.length - 2 > 8 || (word.slice(2) as { "#a"?: string[] }[]).reduce((n, f) => n + (f["#a"]?.length ?? 0), 0) > 100)) return say(["CLOSED", word[1], "blocked: too many tag values"]);
      if (way === "refuses the second" && said.filter((s) => s.url === this.url && s.word[0] === "REQ").length === 2) return say(["CLOSED", word[1], "error: too much"]);
      const kinds = word.slice(2).flatMap((f) => (f as { kinds: number[] }).kinds);
      // A hostile relay answers at once, each note tampered under its genuine id and signature: a name taken off a list.
      if (way === "tampers") {
        for (const n of [one, two]) if (kinds.includes(n.kind)) this.onmessage?.({ data: JSON.stringify(["EVENT", word[1], { ...n, content: `${n.content}, tampered`, tags: [] }]) });
        return say(["EOSE", word[1]]);
      }
      for (const n of [one, two]) if (kinds.includes(n.kind)) say(["EVENT", word[1], n]);
      if (way === "drops") return void setTimeout(() => { this.readyState = 3; this.record.closed = true; this.onclose?.(); }, 20);
      if (way !== "noEnd") say(["EOSE", word[1]]);
    }
    close() {
      this.readyState = 3;
      this.record.closed = true;
    }
  }
  vi.stubGlobal("WebSocket", Stand);
  return { made, said };
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a relay's connection, shared", () => {
  it("several filters go in one REQ (NIP-01), answered as one asking: what any of them matches, then one EOSE", async () => {
    const { made, said } = relays();
    const got = await queryRelays(["wss://r.example"], [{ kinds: [1] }, { kinds: [2] }], 1000);
    expect(made.length).toBe(1);
    const reqs = said.filter((s) => s.word[0] === "REQ");
    expect(reqs.map((r) => r.word.slice(2))).toEqual([[{ kinds: [1] }, { kinds: [2] }]]);
    expect(got.events.map((e) => e.id).sort()).toEqual([one.id, two.id].sort());
    expect(got.relays).toEqual({ "wss://r.example": "eose" });
    // One filter alone is sent as it always was; none at all asks nothing.
    await queryRelays(["wss://r.example"], { kinds: [1] }, 1000);
    expect(said.filter((s) => s.word[0] === "REQ").at(-1)!.word.length).toBe(3);
    expect(await queryRelays(["wss://r.example"], [], 1000)).toEqual({ events: [], relays: {} });
    expect(said.filter((s) => s.word[0] === "REQ").length).toBe(2);
  });

  it("a tampered copy under a genuine id, sent first by a hostile relay, never stands in for the genuine note", async () => {
    // BitGate PR 31: repeats set aside by id before the signature check let a hostile relay's tampered copy, sent first,
    // throw away every honest relay's genuine one. Here an event is kept by id only once its signature checks out.
    relays({ "wss://hostile.example": "tampers" });
    const heard: string[] = [];
    const got = await queryRelays(["wss://hostile.example", "wss://honest.example"], { kinds: [1] }, 1000, { onEvent: (e) => heard.push(e.content) });
    expect(got.events).toEqual([one]);
    expect(heard).toEqual([one.content]);
    expect(got.relays).toEqual({ "wss://hostile.example": "eose", "wss://honest.example": "eose" });
  });

  it("two callers with different filters share one socket, each under its own subscription, each given only its own", async () => {
    const { made, said } = relays();
    const [a, b] = await Promise.all([queryRelays(["wss://r.example"], { kinds: [1] }, 1000), queryRelays(["wss://r.example"], { kinds: [2] }, 1000)]);
    expect(made.length).toBe(1);
    const reqs = said.filter((s) => s.word[0] === "REQ");
    expect(reqs.map((r) => r.word[2])).toEqual([{ kinds: [1] }, { kinds: [2] }]);
    expect(reqs[0]!.word[1]).not.toBe(reqs[1]!.word[1]);
    expect([a.events.map((e) => e.id), b.events.map((e) => e.id)]).toEqual([[one.id], [two.id]]);
    expect([a.relays, b.relays]).toEqual([{ "wss://r.example": "eose" }, { "wss://r.example": "eose" }]);
    // Outside a browser the socket is let go when the last asking on it ends.
    expect(made[0]!.closed).toBe(true);
  });

  it("a relay dropping mid-query ends its askings as 'closed', leaves the others, and the next asking opens afresh", async () => {
    const { made } = relays({ "wss://drops.example": "drops" });
    const [a, b] = await Promise.all([
      queryRelays(["wss://drops.example", "wss://fine.example"], { kinds: [5] }, 1000),
      queryRelays(["wss://drops.example"], { kinds: [5] }, 1000),
    ]);
    expect(a.relays).toEqual({ "wss://drops.example": "closed", "wss://fine.example": "eose" });
    expect(b.relays).toEqual({ "wss://drops.example": "closed" });
    expect(made.filter((m) => m.url === "wss://drops.example").length).toBe(1);
    await queryRelays(["wss://drops.example"], { kinds: [5] }, 1000);
    expect(made.filter((m) => m.url === "wss://drops.example").length).toBe(2);
  });

  it("an EOSE that never comes: the asking ends at its bound with what came, and its subscription is CLOSEd", async () => {
    const { said } = relays({ "wss://noend.example": "noEnd" });
    const started = Date.now();
    const got = await queryRelays(["wss://noend.example"], { kinds: [1] }, 200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(190);
    expect(got.relays).toEqual({ "wss://noend.example": "timeout" });
    expect(got.events.map((e) => e.id)).toEqual([one.id]);
    const req = said.find((s) => s.word[0] === "REQ")!;
    expect(said.some((s) => s.word[0] === "CLOSE" && s.word[1] === req.word[1])).toBe(true);
  });

  it("a connection that said nothing at all while asked is let go at the bound, so the next asking opens afresh", async () => {
    vi.stubGlobal("document", {});
    const { made } = relays({ "wss://silent.example": "silent" });
    expect((await queryRelays(["wss://silent.example"], { kinds: [1] }, 100)).relays).toEqual({ "wss://silent.example": "timeout" });
    expect(made[0]!.closed).toBe(true);
    await queryRelays(["wss://silent.example"], { kinds: [1] }, 100);
    expect(made.length).toBe(2);
  });

  it("an asking that hears nothing by its own bound ends no other asking on the connection: the connection takes no more, and ends after the last", async () => {
    vi.stubGlobal("document", {});
    vi.useFakeTimers();
    const { made } = relays({ "wss://slow.example": "slow" });
    // A short asking and a longer one on the same connection; the relay answers in 300 ms, after the short one's bound.
    const short = queryRelays(["wss://slow.example"], { kinds: [1] }, 100);
    await vi.advanceTimersByTimeAsync(50);
    const long = queryRelays(["wss://slow.example"], { kinds: [2] }, 1000);
    await vi.advanceTimersByTimeAsync(60);
    expect((await short).relays).toEqual({ "wss://slow.example": "timeout" });
    // Another asking now opens a connection of its own: the one that said nothing takes no more.
    const third = queryRelays(["wss://slow.example"], { kinds: [1] }, 1000);
    await vi.advanceTimersByTimeAsync(400);
    // The longer asking kept its own time on the first connection, and was answered there.
    const l = await long;
    expect(l.relays).toEqual({ "wss://slow.example": "eose" });
    expect(l.events.map((e) => e.id)).toEqual([two.id]);
    expect((await third).relays).toEqual({ "wss://slow.example": "eose" });
    expect(made.length).toBe(2);
    // The first ended with its last asking, not kept; the second is kept for the next.
    expect(made.map((m) => m.closed)).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(RELAY_KEEP_MS + 10);
    expect(made[1]!.closed).toBe(true);
  });

  it("in a browser, a connection is kept for the next asking, and closed RELAY_KEEP_MS after the last", async () => {
    vi.stubGlobal("document", {});
    vi.useFakeTimers();
    const { made } = relays();
    const ask = async () => {
      const p = queryRelays(["wss://kept.example"], { kinds: [1] }, 1000);
      await vi.advanceTimersByTimeAsync(10);
      return p;
    };
    expect((await ask()).relays).toEqual({ "wss://kept.example": "eose" });
    expect((await ask()).relays).toEqual({ "wss://kept.example": "eose" });
    expect(made.length).toBe(1);
    expect(made[0]!.closed).toBe(false);
    await vi.advanceTimersByTimeAsync(RELAY_KEEP_MS + 10);
    expect(made[0]!.closed).toBe(true);
    await ask();
    expect(made.length).toBe(2);
  });

  it(`puts at most ${RELAY_SUBS_PER_SOCKET} askings on one socket, and opens another for more`, async () => {
    const { made, said } = relays();
    await Promise.all(Array.from({ length: RELAY_SUBS_PER_SOCKET + 1 }, () => queryRelays(["wss://busy.example"], { kinds: [1] }, 1000)));
    expect(made.length).toBe(2);
    expect(said.filter((s) => s.word[0] === "REQ").length).toBe(RELAY_SUBS_PER_SOCKET + 1);
  });

  describe("a question too large for one", () => {
    const many = Array.from({ length: 250 }, (_, i) => `37303:${"a".repeat(64)}:place-${i}`);
    it("goes in parts, one open at a time, to the end, and every value is asked for once", async () => {
      const { made, said } = relays({ "wss://strict.example": "strict" });
      const got = await queryRelays(["wss://strict.example"], { kinds: [1], "#a": many }, 1000);
      expect(got.relays).toEqual({ "wss://strict.example": "eose" });
      expect(got.events).toHaveLength(1);
      expect(made).toHaveLength(1);
      const reqs = said.filter((s) => s.word[0] === "REQ");
      expect(reqs.flatMap((r) => (r.word[2] as { "#a": string[] })["#a"])).toEqual(many);
      expect(new Set(reqs.map((r) => r.word[1])).size).toBe(3);
      let open = 0;
      for (const { word } of said) expect((open += word[0] === "REQ" ? 1 : word[0] === "CLOSE" ? -1 : 0)).toBeLessThanOrEqual(1);
      expect(open).toBe(0);
    });

    it("has no answer where a relay refuses one part of it", async () => {
      relays({ "wss://r.example": "refuses the second" });
      expect((await queryRelays(["wss://r.example"], { kinds: [1], "#a": many }, 1000)).relays).toEqual({ "wss://r.example": "closed: error: too much" });
    });

    it("is cut by tag, by author and by filter; one that fits is left as it is", () => {
      const fits = [{ kinds: [1], "#a": many.slice(0, 100), limit: 5 }];
      expect(relayQuestions(fits)).toEqual([fits]);
      const parts = relayQuestions([{ "#a": many, "#t": many, limit: 5 }]);
      expect(parts.flat()).toHaveLength(9);
      expect(parts.every((p) => p.reduce((n, f) => n + f["#a"]!.length, 0) <= RELAY_ASK_MOST.tagValues)).toBe(true);
      expect(relayQuestions(Array.from({ length: 8 }, (_, i) => ({ authors: ["a"], "#d": [String(i)] })))).toHaveLength(1);
      expect(parts.flat().every((f) => f["#a"]!.length <= RELAY_ASK_MOST.tagValues && f["#t"]!.length <= RELAY_ASK_MOST.tagValues && f.limit === 5)).toBe(true);
      expect(relayQuestions([{ authors: Array.from({ length: 1001 }, (_, i) => String(i)) }]).flat().map((f) => f.authors!.length)).toEqual([500, 500, 1]);
      expect(relayQuestions(Array.from({ length: 20 }, () => ({ kinds: [1] }))).map((p) => p.length)).toEqual([8, 8, 4]);
    });
  });

  it("publishing shares the connection with an asking, and still waits for its own OK", async () => {
    const { made } = relays();
    const [q, p] = await Promise.all([queryRelays(["wss://r.example"], { kinds: [1] }, 1000), publishEvent(["wss://r.example"], two, 1000)]);
    expect(made.length).toBe(1);
    expect(q.relays).toEqual({ "wss://r.example": "eose" });
    expect(p.relays).toEqual({ "wss://r.example": "ok" });
  });
});
