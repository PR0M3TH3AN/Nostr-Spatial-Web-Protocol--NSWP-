import { BITRELAY, finalizeEvent, learnRelays, pickRelays, RELAY_DISCOVERY_KIND, RELAY_PICK, relayScore, type Filter, type NostrEvent, type QueryResult, type RelayNotes } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it } from "vitest";
import { askOwn, askSoon, askWell, forgetRelays, learnFrom, publishBacked, queryBacked, relayBackup, relaysWell, sendWell, surelyNone } from "../src/relay-book.js";
import { createProfiles } from "../src/profiles.js";

const A = "wss://a.example";
const B = "wss://b.example";
const C = "wss://c.example";
const U1 = "wss://usual-one.example";
const U2 = "wss://usual-two.example";
const U3 = "wss://usual-three.example";
const usual = [U1, U2, U3];
const t = 1_800_000_000_000;
const after = (notes: RelayNotes, results: Record<string, string>, times = 1) => {
  for (let i = 0; i < times; i++) notes = learnRelays(notes, results, t);
  return notes;
};

describe("which relays are working", () => {
  it("knows nothing of a relay it hasn't tried, and learns from each answer", () => {
    expect(relayScore(undefined, t)).toBe(0.5);
    const good = after({}, { [A]: "ok" }, 4);
    const bad = after({}, { [A]: "timeout" }, 4);
    expect(relayScore(good[A], t)).toBeGreaterThan(0.8);
    expect(relayScore(bad[A], t)).toBeLessThan(RELAY_PICK.working);
    // An answer to a question counts as an answer; a refusal doesn't.
    expect(relayScore(after({}, { [A]: "eose" })[A], t)).toBeGreaterThan(0.5);
    expect(relayScore(after({}, { [A]: "blocked: not on the list" })[A], t)).toBeLessThan(0.5);
  });

  it("lets lately count for more, and gives a relay another chance after a week", () => {
    // Long down, and then up again: a few answers bring it back.
    let notes = after({}, { [A]: "timeout" }, 30);
    notes = after(notes, { [A]: "ok" }, 8);
    expect(relayScore(notes[A], t)).toBeGreaterThan(0.5);
    const down = after({}, { [A]: "timeout" }, 10);
    expect(relayScore(down[A], t + RELAY_PICK.staleMs + 1)).toBe(0.5);
    // Only so many are remembered, and nothing that isn't a relay's address.
    const many = learnRelays({}, Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`wss://r${i}.example`, "ok"])), t);
    expect(Object.keys(many)).toHaveLength(RELAY_PICK.kept);
    expect(Object.keys(learnRelays({}, { "http://not-a-relay.example": "ok", nonsense: "ok" }, t))).toEqual([]);
  });
});

describe("where something of a person's is sent", () => {
  it("is their own relays, all of them, when they are answering", () => {
    const notes = after({}, { [A]: "ok", [B]: "ok", [C]: "ok" }, 3);
    expect(pickRelays({ own: [A, B, C], usual, notes, now: t })).toEqual({ relays: [A, B, C], own: 3, added: [] });
  });

  it("puts the ones that have been answering first, and still uses the rest", () => {
    let notes = after({}, { [A]: "timeout", [B]: "ok", [C]: "ok" }, 5);
    notes = after(notes, { [C]: "ok" }, 3);
    const picked = pickRelays({ own: [A, B, C], usual, notes, now: t });
    expect(picked.relays.slice(0, 3)).toEqual([C, B, A]);
    // Two of theirs are up, so one of the usual ones is added to make three that are.
    expect(picked.added).toHaveLength(1);
    expect(picked.own).toBe(3);
  });

  it("adds the best of the usual relays when too few of their own are up", () => {
    const notes = after(after({}, { [A]: "timeout" }, 6), { [U2]: "ok", [U1]: "timeout" }, 6);
    const picked = pickRelays({ own: [A], usual, notes, now: t });
    expect(picked.relays[0]).toBe(A);
    // The one that has been answering first, then one nothing is known of; the one known to be down is left out.
    expect(picked.added).toEqual([U2, U3]);
  });

  it("is the usual relays, best first, for someone who has published no list", () => {
    const notes = after({}, { [U3]: "ok", [U1]: "timeout" }, 6);
    const picked = pickRelays({ own: [], usual, notes, now: t });
    expect(picked.own).toBe(0);
    expect(picked.relays.slice(0, 2)).toEqual([U3, U2]);
  });

  it("never drops a person's own relay for being down: it is where they said to look", () => {
    const notes = after({}, { [A]: "timeout", [B]: "timeout" }, 10);
    expect(pickRelays({ own: [A, B], usual, notes, now: t }).relays.slice(0, 2).sort()).toEqual([A, B]);
  });
});

describe("sending well", () => {
  const event = { id: "e".repeat(64) } as NostrEvent;
  beforeEach(() => forgetRelays());

  it("remembers who took it, and leans on them next time", async () => {
    const up = new Set([B, U2]);
    const publish = async (to: string[]) => ({ relays: Object.fromEntries(to.map((r) => [r, up.has(r) ? "ok" : "timeout"])) });
    for (let i = 0; i < 4; i++) await sendWell(event, { own: [A, B], usual, publish: publish as never, now: () => t });
    expect(relaysWell({ own: [A, B], usual }, t).relays[0]).toBe(B);
    expect(relaysWell({ own: [], usual }, t).relays[0]).toBe(U2);
  });

  it("tries the rest of the usual relays once when nothing took it", async () => {
    const tried: string[][] = [];
    const publish = async (to: string[]) => {
      tried.push(to);
      return { relays: Object.fromEntries(to.map((r) => [r, r === U3 ? "ok" : "timeout"])) };
    };
    // What is known: the first two usual relays have been answering, the third hasn't been tried.
    learnFrom({ [U1]: "ok", [U2]: "ok" }, t);
    learnFrom({ [U1]: "ok", [U2]: "ok" }, t);
    const sent = await sendWell(event, { own: [A], usual, publish: publish as never, now: () => t });
    expect(tried).toHaveLength(2);
    expect(tried[1]).toEqual([U3]);
    expect(sent).toMatchObject({ took: 1, own: 1 });
    expect(sent.relays).toContain(U3);
  });

  it("goes on where BitRelay makes up the number that is enough: it is one more, never one instead of another", async () => {
    const some = Array.from({ length: 8 }, (_, i) => `wss://some-${i}.example`);
    const sendWhere = async (up: string[]) => {
      forgetRelays();
      const tried: string[][] = [];
      const publish = async (relays: string[]) => {
        tried.push(relays);
        return { relays: Object.fromEntries(relays.map((r) => [r, up.includes(r) ? "ok" : "timeout"])) };
      };
      const sent = await sendWell(event, { own: [], usual: [BITRELAY, ...some], publish: publish as never, now: () => t });
      return { tried, took: sent.took };
    };
    // Those of the first round but BitRelay, and enough of them to need nothing more.
    const first = (await sendWhere([])).tried[0]!.filter((r) => r !== BITRELAY);
    expect(first.length).toBeGreaterThanOrEqual(RELAY_PICK.took);
    const short = await sendWhere([BITRELAY, ...first.slice(0, RELAY_PICK.took - 1), some[7]!]);
    expect(short.tried).toHaveLength(2);
    expect(short.tried[1]).toContain(some[7]);
    // All that took it are counted, BitRelay too.
    expect(short.took).toBe(RELAY_PICK.took + 1);
    const enough = await sendWhere([BITRELAY, ...first.slice(0, RELAY_PICK.took), some[7]!]);
    expect([enough.tried.length, enough.took]).toEqual([1, RELAY_PICK.took + 1]);
  });

  it("says plainly when nothing took it anywhere", async () => {
    const publish = async (to: string[]) => ({ relays: Object.fromEntries(to.map((r) => [r, "timeout"])) });
    expect((await sendWell(event, { own: [], usual, publish: publish as never, now: () => t })).took).toBe(0);
  });
});

describe("a backup from relay monitors (NIP-66)", () => {
  beforeEach(() => forgetRelays());
  const key = (n: number) => sha256(utf8ToBytes(`nswp relay-book monitor ${n}`));
  const NOW = 1_800_000_000_000;
  const finding = (by: number, url: string) => finalizeEvent({ kind: RELAY_DISCOVERY_KIND, created_at: NOW / 1000 - 600, tags: [["d", url], ["n", "clearnet"], ["R", "!auth"], ["R", "!payment"], ["rtt-open", "150"]], content: "" }, key(by));
  const monitors = [finding(1, "wss://spare.example"), finding(2, "wss://spare.example"), finding(1, "wss://lonely.example")];
  const note = finalizeEvent({ kind: 1, created_at: NOW / 1000, tags: [], content: "Hello." }, key(9));
  /** Relays where the named ones are down, and the rest keep what they are sent. Monitors' notes are on the discovery relays. */
  const net = (down: string[]) => {
    const n = {
      kept: [] as { relay: string; event: NostrEvent }[],
      asked: [] as string[][],
      query: async (relays: string[], filter: Filter) => {
        n.asked.push(relays);
        const up = relays.filter((r) => !down.includes(r));
        const events = filter.kinds?.includes(RELAY_DISCOVERY_KIND) ? monitors : n.kept.filter((k) => up.includes(k.relay) && (!filter.kinds || filter.kinds.includes(k.event.kind))).map((k) => k.event);
        return { events: up.length ? events : [], relays: Object.fromEntries(relays.map((r) => [r, down.includes(r) ? "timeout" : "eose"])) };
      },
      publish: async (relays: string[], event: NostrEvent) => {
        for (const r of relays) if (!down.includes(r)) n.kept.push({ relay: r, event });
        return { relays: Object.fromEntries(relays.map((r) => [r, down.includes(r) ? "timeout" : "ok"])) };
      },
    };
    return n;
  };
  const USUAL = ["wss://usual-a.example", "wss://usual-b.example"];
  const OWN = ["wss://mine.example"];

  it("is not asked for while anything the person chose is working", async () => {
    const n = net(["wss://mine.example"]);
    const sent = await sendWell(note, { own: OWN, usual: USUAL, publish: n.publish, query: n.query, now: () => NOW });
    expect(sent.took).toBeGreaterThan(0);
    expect(n.asked).toEqual([]);
  });

  it("is asked for where BitRelay alone took it, as it would be with nobody", async () => {
    const n = net(USUAL);
    const sent = await sendWell(note, { own: [], usual: [BITRELAY, ...USUAL], publish: n.publish, query: n.query, now: () => NOW });
    expect(n.kept.map((k) => k.relay)).toEqual([BITRELAY, "wss://spare.example"]);
    expect(sent.took).toBe(2);
  });

  it("takes what is sent when everything they chose is down: a relay two monitors found, never one found by one", async () => {
    const n = net([...OWN, ...USUAL]);
    const sent = await sendWell(note, { own: OWN, usual: USUAL, publish: n.publish, query: n.query, now: () => NOW });
    expect(sent.took).toBe(1);
    expect(n.kept.map((k) => k.relay)).toEqual(["wss://spare.example"]);
    expect(sent.relays).toContain("wss://spare.example");
    expect(sent.relays).not.toContain("wss://lonely.example");
    // And what was sent there is found there, the same way.
    const got = await askWell({ kinds: [1] }, { own: OWN, usual: USUAL, query: n.query, now: () => NOW });
    expect(got.events.map((e) => e.id)).toEqual([note.id]);
    // The monitors were asked once: what they said is kept.
    expect(n.asked.filter((r) => r.includes("wss://relay.nostr.watch")).length).toBe(1);
  });

  it("is never used for a wrapped private message", async () => {
    const n = net([...OWN, ...USUAL]);
    const wrap = finalizeEvent({ kind: 1059, created_at: NOW / 1000, tags: [["p", "a".repeat(64)]], content: "sealed" }, key(8));
    const sent = await publishBacked(USUAL, wrap, { publish: n.publish, query: n.query, now: () => NOW });
    expect(Object.keys(sent.relays)).toEqual(USUAL);
    expect(n.kept).toEqual([]);
  });

  it("goes on to the next few when the first found relays refuse, as most do", async () => {
    // Six relays that two monitors each found open. The first four refuse a note from a key they don't know.
    const urls = Array.from({ length: 6 }, (_, i) => `wss://found-${i}.example`);
    const many = urls.flatMap((u) => [finding(1, u), finding(2, u)]);
    const refusing = urls.slice(0, 4);
    const kept: string[] = [];
    const query = async (relays: string[], filter: Filter) => ({ events: filter.kinds?.includes(RELAY_DISCOVERY_KIND) ? many : [], relays: Object.fromEntries(relays.map((r) => [r, filter.kinds?.includes(RELAY_DISCOVERY_KIND) ? "eose" : "timeout"])) });
    const publish = async (relays: string[]) => {
      for (const r of relays) if (urls.includes(r) && !refusing.includes(r)) kept.push(r);
      return { relays: Object.fromEntries(relays.map((r) => [r, urls.includes(r) && !refusing.includes(r) ? "ok" : "blocked: not on the list"])) };
    };
    const sent = await sendWell(note, { own: OWN, usual: USUAL, publish, query, now: () => NOW });
    expect(sent.took).toBeGreaterThan(0);
    expect(kept.every((r) => !refusing.includes(r))).toBe(true);
    expect(sent.relays.filter((r) => urls.includes(r)).length).toBe(6);
  });

  it("never stands in for relays that were never named", async () => {
    const n = net([]);
    // Sent to nobody: it goes to nobody, monitors or no monitors.
    const sent = await publishBacked([], note, { publish: n.publish, query: n.query, now: () => NOW });
    expect(sent.relays).toEqual({});
    expect(n.kept).toEqual([]);
    expect((await queryBacked([], { kinds: [1] }, 1000, { query: n.query, now: () => NOW })).events).toEqual([]);
    expect(n.asked.filter((r) => r.includes("wss://relay.nostr.watch"))).toEqual([]);
  });

  it("reaches nothing from a script or a test that didn't hand in what does the sending", async () => {
    // No browser here, and nothing injected: no relay but the one named is tried, and nothing backs it up. Every socket
    // the real sending would open is refused and listed here, so nothing leaves the machine (the tests' own rule,
    // scripts/vitest-loopback-only.mjs): it returns at once, with nothing sent.
    const real = globalThis.WebSocket;
    const opened: string[] = [];
    (globalThis as { WebSocket: unknown }).WebSocket = class {
      constructor(url: string) {
        opened.push(String(url));
        throw new Error("no sockets in this test");
      }
    };
    try {
      const began = Date.now();
      const sent = await publishBacked(["wss://nobody-at-all.invalid"], note, { publish: undefined, now: () => NOW }).catch(() => ({ relays: {} as Record<string, string> }));
      expect(Object.values(sent.relays).filter((said) => said === "ok")).toEqual([]);
      expect(Object.keys(sent.relays).every((r) => r === "wss://nobody-at-all.invalid")).toBe(true);
      expect(opened.every((u) => u === "wss://nobody-at-all.invalid")).toBe(true);
      expect(Date.now() - began).toBeLessThan(15000);
    } finally {
      globalThis.WebSocket = real;
    }
  });

  it("asks no real relay where to go, for a caller that handed in the sending and not the asking", async () => {
    // A test's own way to send, and nothing to ask with: the question "where else?" must not go to real relays. Every
    // socket this page would open is refused and listed.
    const real = globalThis.WebSocket;
    const opened: string[] = [];
    (globalThis as { WebSocket: unknown }).WebSocket = class {
      constructor(url: string) {
        opened.push(String(url));
        throw new Error("no sockets in this test");
      }
    };
    try {
      const n = net([...OWN, ...USUAL]);
      expect((await sendWell(note, { own: OWN, usual: USUAL, publish: n.publish, now: () => NOW })).took).toBe(0);
      const sent = await publishBacked(OWN, note, { publish: n.publish, now: () => NOW });
      expect(Object.keys(sent.relays)).toEqual(OWN);
      expect(opened).toEqual([]);
      expect(n.kept).toEqual([]);
    } finally {
      globalThis.WebSocket = real;
    }
  });

  it("can be turned off, and changes nothing where there are no monitors to ask", async () => {
    const n = net([...OWN, ...USUAL]);
    relayBackup(false);
    expect((await sendWell(note, { own: OWN, usual: USUAL, publish: n.publish, query: n.query, now: () => NOW })).took).toBe(0);
    expect(n.asked).toEqual([]);
    relayBackup(true);
    const silent = { ...n, query: async (relays: string[]) => ({ events: [], relays: Object.fromEntries(relays.map((r) => [r, "timeout"])) }) };
    expect((await sendWell(note, { own: OWN, usual: USUAL, publish: n.publish, query: silent.query, now: () => NOW })).took).toBe(0);
    expect((await queryBacked(USUAL, { kinds: [1] }, 1000, { query: silent.query, now: () => NOW })).events).toEqual([]);
  });
});

describe("BitRelay, which has nothing older than itself", () => {
  const me = sha256(utf8ToBytes("someone with a Bag"));
  const note = finalizeEvent({ kind: 37308, created_at: 1_700_000_000, tags: [["d", "bag"]], content: "" }, me);
  const all = [BITRELAY, ...usual];
  beforeEach(() => forgetRelays());

  it("saying it has nothing doesn't make a note 'none' while the others can't be reached", async () => {
    const query: typeof import("@nswp/core").queryRelays = async (relays) => ({ events: [], relays: Object.fromEntries(relays.map((r) => [r, r === BITRELAY || r === U1 || r === U2 ? "eose" : "timeout"])) });
    const got = await askOwn({ kinds: [37308], authors: [note.pubkey] }, note.pubkey, { usual: all, mine: { kept: null }, query, publish: async () => ({ relays: {} }), now: () => t });
    expect(got.state).toBe("unreached");
    const every = await askOwn({ kinds: [37308], authors: [note.pubkey] }, note.pubkey, { usual: all, mine: { kept: null }, query: async (relays) => ({ events: [], relays: Object.fromEntries(relays.map((r) => [r, "eose"])) }), publish: async () => ({ relays: {} }), now: () => t });
    expect(every.state).toBe("none");
  });

  it("isn't tried, even at the last, for someone whose own list leaves it out", async () => {
    const tried: string[] = [];
    const publish = async (urls: string[]) => (tried.push(...urls), { relays: Object.fromEntries(urls.map((r) => [r, "timeout"])) });
    await sendWell(note, { own: [A, B, C], usual: all, publish, now: () => t });
    expect(tried).not.toContain(BITRELAY);
    expect(tried).toEqual(expect.arrayContaining([A, B, C, ...usual]));
    tried.length = 0;
    await sendWell(note, { own: [], usual: all, publish, now: () => t + 8 * 24 * 3600 * 1000 });
    expect(tried[0]).toBe(BITRELAY);
  });
});

describe("what a screen waits on (askSoon)", () => {
  const key = sha256(utf8ToBytes("someone with a name"));
  const named = (name: string, at: number) => finalizeEvent({ kind: 0, created_at: at, tags: [], content: JSON.stringify({ name }) }, key);
  const [old, newer] = [named("Old name", 1_700_000_000), named("New name", 1_700_000_100)];
  /** Relays of which the first answers at once with what it has, and the rest when `finish` is called. */
  const slowRest = (first: NostrEvent[], all: NostrEvent[]) => {
    let finish = () => {};
    const query: typeof import("@nswp/core").queryRelays = async (relays, _f, _ms, o = {}) => {
      const [r, ...rest] = relays;
      if (o.soonMs === undefined) return { events: all, relays: Object.fromEntries(relays.map((u) => [u, "eose"])) };
      finish = () => o.onRest?.({ events: all, relays: { [r!]: "eose", ...Object.fromEntries(rest.map((u) => [u, "timeout"])) } });
      return { events: first, relays: { [r!]: "eose" }, early: true };
    };
    return { query, finish: () => finish() };
  };

  it("is used once with the first answer, and once more with the whole, each saying which it is", async () => {
    const { query, finish } = slowRest([old], [old, newer]);
    const used: [number | undefined, boolean][] = [];
    await askSoon({ kinds: [0] }, { own: [], usual, query, now: () => t }, (got: QueryResult | null, whole) => used.push([got?.events.length, whole]));
    expect(used).toEqual([[1, false]]);
    finish();
    expect(used).toEqual([[1, false], [2, true]]);
  });

  it("says a failed asking is the whole of it, with nothing", async () => {
    const used: [QueryResult | null, boolean][] = [];
    await askSoon({ kinds: [0] }, { own: [], usual, query: () => Promise.reject(new Error("no")), now: () => t }, (got, whole) => used.push([got, whole]));
    expect(used).toEqual([[null, true]]);
  });

  it("holds against a relay only what it did in the end, not that it was slower than the first", async () => {
    const { query, finish } = slowRest([old], [old]);
    forgetRelays();
    await askSoon({ kinds: [0] }, { own: [], usual, query, now: () => t }, () => {});
    const first = relaysWell({ own: [], usual }, t).relays;
    expect([...first].sort()).toEqual([...usual].sort());
    finish();
    // The two that ran out of time now come after the one that answered.
    expect(relaysWell({ own: [], usual }, t).relays[0]).toBe(U1);
    forgetRelays();
  });

  it("gives a name from the first relay, then the newer one; and nobody is held to have none until all have finished", async () => {
    const { query, finish } = slowRest([old], [old, newer]);
    const profiles = createProfiles({ relays: usual, query, now: () => t, storage: null });
    let told = 0;
    profiles.onChange(() => told++);
    const other = "ab".repeat(32);
    await profiles.fetch([old.pubkey, other]);
    expect([profiles.get(old.pubkey)?.name, profiles.get(other), told]).toEqual(["Old name", null, 1]);
    finish();
    expect([profiles.get(old.pubkey)?.name, profiles.get(other)?.name, told]).toEqual(["New name", "", 2]);
    forgetRelays();
  });
});

describe("a relay that asks for a sign-in or a payment (NIP-01's reasons)", () => {
  it("is closed to reading for CLOSED, to writing for OK false, kept apart, and forgotten after a week", () => {
    const notes = learnRelays({}, { [A]: "closed: auth-required: sign in", [B]: "rejected: restricted: pay first", [C]: "eose" }, t);
    expect(notes[A]?.closed).toEqual({ read: t });
    expect(notes[B]?.closed).toEqual({ write: t });
    expect(notes[C]?.closed).toBeUndefined();
    // Closed to reading: no place in a look, kept in a send. Closed to writing: the other way round.
    expect(pickRelays({ own: [A, B, C], usual: [], notes, now: t, for: "read" }).relays).toEqual([C, B]);
    expect(pickRelays({ own: [A, B, C], usual: [], notes, now: t, for: "write" }).relays.sort()).toEqual([A, C].sort());
    // Without saying what for, as before: nothing left out.
    expect(pickRelays({ own: [A, B, C], usual: [], notes, now: t }).relays.length).toBe(3);
    expect(pickRelays({ own: [A], usual: [], notes, now: t + RELAY_PICK.staleMs + 1, for: "read" }).relays).toEqual([A]);
  });

  it("is not closed for a challenge to sign in followed by an answer to the end", async () => {
    // A relay that sends AUTH and then answers the question to its end, as three of the owner's do.
    const real = globalThis.WebSocket;
    class Challenging {
      static OPEN = 1;
      readyState = 1;
      onopen: (() => void) | null = null;
      onmessage: ((m: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      constructor() {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(raw: string) {
        const m = JSON.parse(raw) as unknown[];
        if (m[0] !== "REQ") return;
        this.onmessage?.({ data: JSON.stringify(["AUTH", "a-challenge"]) });
        this.onmessage?.({ data: JSON.stringify(["EOSE", m[1]]) });
      }
      close() {}
    }
    (globalThis as { WebSocket: unknown }).WebSocket = Challenging;
    try {
      const { queryRelays } = await import("@nswp/core");
      const got = await queryRelays([A], { kinds: [1] }, 1000);
      expect(got.relays[A]).toBe("eose");
      const notes = learnRelays({}, got.relays, t);
      expect(notes[A]?.closed).toBeUndefined();
      expect(pickRelays({ own: [A], usual: [], notes, now: t, for: "read" }).relays).toEqual([A]);
    } finally {
      (globalThis as { WebSocket: unknown }).WebSocket = real;
    }
  });

  it("a relay that closed the question hasn't said there is nothing there", () => {
    // BitRelay closes a question that is over its limits: never "none", however many others ended theirs.
    for (const why of ["blocked: too many tag values", "rate-limited: slow down", "error: x"]) {
      forgetRelays();
      expect(surelyNone({ [A]: "eose", [B]: "eose", [C]: `closed: ${why}` }, t)).toBe(false);
    }
    expect(surelyNone({ [A]: "closed: error: x" }, t)).toBe(false);
  });
});
