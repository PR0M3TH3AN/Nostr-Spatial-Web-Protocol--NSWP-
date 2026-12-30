import { BITRELAY, finalizeEvent, getPublicKey, learnRelays, publishEvent, signerMessage, readSignerReply, readSignerRequest, type NostrEvent, type RelayPublished } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGAIN, FINISH_AFTER_MS, HAND_OVER_MS, handOverSaves, type MayGo, publishWithRoom, savesOwed } from "../src/relay-room.js";
import { forgetRelays } from "../src/relay-book.js";
import { createSaves } from "../src/saves.js";
import type { WorldSigner } from "../src/signer.js";

/** Room on BitRelay for a signed-in person's records. The relays and the signer are stand-ins: nothing real is reached. */
const KEY = sha256(utf8ToBytes("nswp room test key"));
const me = getPublicKey(KEY);
const OTHER = "wss://other.example";
const ASKS = "rejected: auth-required: sign in as the author to use your BitLogin allowance";
let n = 0;
const record = (kind = 37304): NostrEvent => finalizeEvent({ kind, created_at: 1_800_000_000 + ++n, tags: [["d", "x"]], content: "" }, KEY);

const setup = (o: { can?: boolean; bitrelay?: string; other?: string; answer?: (e: NostrEvent) => Promise<RelayPublished | null> } = {}) => {
  const changes: (() => void)[] = [];
  const handed: string[] = [];
  const direct: { to: string[]; id: string }[] = [];
  const signer = {
    pubkey: me as string | null,
    canRelayPublish: o.can ?? true,
    onChange: (fn: () => void) => (changes.push(fn), () => {}),
    relayPublish: async (e: NostrEvent) => {
      handed.push(e.id);
      return o.answer ? o.answer(e) : { ok: true };
    },
  };
  const says: Record<string, string> = { [BITRELAY]: o.bitrelay ?? ASKS, [OTHER]: o.other ?? "ok" };
  const publish = (async (to: string[], e: NostrEvent) => {
    direct.push({ to, id: e.id });
    return { relays: Object.fromEntries(to.map((r) => [r, says[r]!])) };
  }) as typeof publishEvent;
  const send = publishWithRoom(() => signer as unknown as WorldSigner, publish);
  return { signer, handed, direct, send, says, changed: () => changes.forEach((fn) => fn()) };
};

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("room on BitRelay for a signed-in person's records", () => {
  it("hands over a record BitRelay asks a sign-in for, once, and says it was taken", async () => {
    const t = setup();
    const e = record();
    expect((await t.send([BITRELAY, OTHER], e)).relays).toEqual({ [BITRELAY]: "ok", [OTHER]: "ok" });
    expect(t.handed).toEqual([e.id]);
    expect(t.direct).toEqual([{ to: [BITRELAY, OTHER], id: e.id }]);
  });

  it("hands over what follows at once, and BitRelay isn't asked by the page again", async () => {
    const t = setup();
    await t.send([BITRELAY, OTHER], record());
    const e = record();
    expect((await t.send([BITRELAY, OTHER], e)).relays[BITRELAY]).toBe("ok");
    expect(t.direct.at(-1)).toEqual({ to: [OTHER], id: e.id });
    expect(t.handed).toHaveLength(2);
  });

  it("is as before with a sign-in address that can't, for another's record, for a private message, and while BitRelay takes it", async () => {
    const cases: [ReturnType<typeof setup>, NostrEvent][] = [
      [setup({ can: false }), record()],
      [setup(), finalizeEvent({ kind: 37304, created_at: 1, tags: [], content: "" }, sha256(utf8ToBytes("someone else")))],
      [setup(), record(1059)],
      [setup({ bitrelay: "ok" }), record()],
      [setup({ bitrelay: "rejected: restricted: your 10 MB on BitRelay is full." }), record()],
    ];
    for (const [t, e] of cases) {
      expect((await t.send([BITRELAY, OTHER], e)).relays[BITRELAY]).toBe(t.says[BITRELAY]);
      expect(t.handed).toEqual([]);
      expect(t.direct).toHaveLength(1);
    }
  });

  it("never hands over what another relay asks a sign-in for", async () => {
    const t = setup({ bitrelay: "ok", other: "rejected: auth-required: members only" });
    expect((await t.send([BITRELAY, OTHER], record())).relays[OTHER]).toBe("rejected: auth-required: members only");
    await t.send([OTHER], record());
    expect(t.handed).toEqual([]);
  });

  it("asks no more in this visit once it hears there is no larger room, until they sign in afresh", async () => {
    const t = setup({ answer: async () => ({ ok: false, why: "unclaimed" }) });
    expect((await t.send([BITRELAY, OTHER], record())).relays[BITRELAY]).toMatch(/^rejected: auth-required:/);
    await t.send([BITRELAY, OTHER], record());
    await t.send([BITRELAY, OTHER], record());
    expect(t.handed).toHaveLength(1);
    expect(t.direct.at(-1)!.to).toEqual([BITRELAY, OTHER]);
    t.signer.pubkey = null;
    t.changed();
    t.signer.pubkey = me;
    t.changed();
    await t.send([BITRELAY, OTHER], record());
    expect(t.handed).toHaveLength(2);
  });

  it("passes on BitRelay's own words, and tries it itself where the sign-in address couldn't reach it", async () => {
    const full = setup({ answer: async () => ({ ok: false, said: "restricted: your 10 MB on BitRelay is full." }) });
    expect((await full.send([BITRELAY], record())).relays[BITRELAY]).toBe("rejected: restricted: your 10 MB on BitRelay is full.");
    const off = setup({ answer: async () => ({ ok: false, why: "offline" }) });
    const e = record();
    expect((await off.send([BITRELAY, OTHER], e)).relays[BITRELAY]).toBe(ASKS);
    expect(off.direct.map((d) => d.to)).toEqual([[BITRELAY, OTHER], [BITRELAY]]);
    expect(off.handed).toEqual([e.id]);
  });

  it("leaves BitRelay's own words as they are wherever the sign-in address didn't send the record", async () => {
    const answers: (() => Promise<RelayPublished | null>)[] = [
      async () => null,
      async () => ({ ok: false, why: "unclaimed" }),
      async () => ({ ok: false, why: "not-ours" }),
      async () => Promise.reject(new Error("gone")),
      () => new Promise(() => {}),
    ];
    for (const answer of answers) {
      const t = setup({ answer });
      for (let i = 0; i < 2; i++) {
        const sent = t.send([BITRELAY], record());
        await vi.advanceTimersByTimeAsync(HAND_OVER_MS + 1);
        expect((await sent).relays[BITRELAY]).toBe(ASKS);
      }
    }
  });

  it("says full as full, for that record alone, so that the page can make room", async () => {
    let room = false;
    const t = setup({ answer: async () => (room ? { ok: true } : { ok: false, why: "full" }) });
    const e = record();
    const said = (await t.send([BITRELAY, OTHER], e)).relays[BITRELAY]!;
    // The Forge's own test for it (sending.ts, `saysFull`), and not the one for the day.
    expect(said).toMatch(/^rejected: restricted: .*\bfull\b/);
    expect(said).not.toMatch(/\btoday\b/);
    room = true;
    expect((await t.send([BITRELAY, OTHER], record())).relays[BITRELAY]).toBe("ok");
    expect((await t.send([BITRELAY, OTHER], e)).relays[BITRELAY]).toBe("ok");
    const own = setup({ answer: async () => ({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full. Delete old records" }) });
    expect((await own.send([BITRELAY], record())).relays[BITRELAY]).toBe("rejected: restricted: your 10 MB on BitRelay is full. Delete old records");
  });

  it("hands over no more once the day's records are used, until midnight UTC, and says so apart from full", async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 24, 23, 0));
    let spent = true;
    const t = setup({ answer: async () => (spent ? { ok: false, why: "limited" } : { ok: true }) });
    for (let i = 0; i < 3; i++) {
      const said = (await t.send([BITRELAY, OTHER], record())).relays[BITRELAY]!;
      expect(said).toMatch(/^rejected: rate-limited: .*\btoday\b/);
      expect(said).not.toMatch(/\bfull\b/);
    }
    expect(t.handed).toHaveLength(1);
    spent = false;
    vi.setSystemTime(Date.UTC(2026, 11, 25, 0, 0, 1));
    expect((await t.send([BITRELAY, OTHER], record())).relays[BITRELAY]).toBe("ok");
    expect(t.handed).toHaveLength(2);
  });

  it("never hands one record over a fourth time, nor again once BitRelay has it", async () => {
    const not = setup({ answer: async () => ({ ok: false, why: "not-ours" }) });
    const e = record();
    for (let i = 0; i < 6; i++) await not.send([BITRELAY, OTHER], e);
    expect(not.handed).toHaveLength(3);
    const has = setup();
    const f = record();
    for (let i = 0; i < 3; i++) expect((await has.send([BITRELAY, OTHER], f)).relays[BITRELAY]).toBe("ok");
    expect(has.handed).toHaveLength(1);
  });

  it("holds nothing up where another relay has it, and tells what comes later", async () => {
    let answer: (a: RelayPublished) => void = () => {};
    const t = setup({ answer: () => new Promise((r) => (answer = r)) });
    const onLate = vi.fn();
    let got: Record<string, string> | null = null;
    void t.send([BITRELAY, OTHER], record(), undefined, { onLate }).then((r) => (got = r.relays));
    await vi.advanceTimersByTimeAsync(600);
    expect(got).toEqual({ [OTHER]: "ok" });
    await vi.advanceTimersByTimeAsync(HAND_OVER_MS + 5000);
    expect(onLate.mock.calls.some(([l]) => l[BITRELAY] === "ok")).toBe(false);
    // Slower than the wait, and still counted.
    answer({ ok: true });
    await vi.advanceTimersByTimeAsync(1);
    expect(onLate).toHaveBeenLastCalledWith({ [BITRELAY]: "ok" });
  });

  it("tells a late no too, so that the page can make room, but nothing where nothing was learned", async () => {
    for (const [said, told] of [
      [{ ok: false, why: "full" }, "rejected: restricted: your storage on BitRelay is full"],
      [{ ok: false, why: "limited" }, "rejected: rate-limited: no more records today on BitRelay; more after 00:00 UTC"],
      [{ ok: false, why: "not-ours" }, null],
    ] as [RelayPublished, string | null][]) {
      let answer: (a: RelayPublished) => void = () => {};
      const t = setup({ answer: () => new Promise((r) => (answer = r)) });
      const onLate = vi.fn();
      void t.send([BITRELAY, OTHER], record(), undefined, { onLate });
      await vi.advanceTimersByTimeAsync(HAND_OVER_MS + 5000);
      const before = onLate.mock.calls.length;
      answer(said);
      await vi.advanceTimersByTimeAsync(1);
      expect(onLate.mock.calls.slice(before), said.why).toEqual(told ? [[{ [BITRELAY]: told }]] : []);
    }
  });

  it("hands over one at a time, and one with no answer holds up the next for ten seconds and no longer", async () => {
    const t = setup({ other: "timeout", answer: () => new Promise(() => {}) });
    const first = t.send([BITRELAY, OTHER], record());
    const second = t.send([BITRELAY, OTHER], record());
    await vi.advanceTimersByTimeAsync(HAND_OVER_MS - 100);
    expect(t.handed).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(t.handed).toHaveLength(2);
    expect((await first).relays[BITRELAY]).toMatch(/^rejected: auth-required:/);
    await vi.advanceTimersByTimeAsync(HAND_OVER_MS);
    expect((await second).relays[BITRELAY]).toMatch(/^rejected: auth-required:/);
  });
});

describe("a save left halfway, at the next visit", () => {
  const save = (d: string, at = 1_800_100_000 + ++n): NostrEvent => finalizeEvent({ kind: 37304, created_at: at, tags: [["d", d]], content: "" }, KEY);
  /** One device: what it keeps, and visits to the world on it. `has` is what the person's other relays have. */
  const device = () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    const has = new Map<string, NostrEvent>();
    const asked: string[][] = [];
    let silent = false;
    const says = { bitrelay: ASKS };
    const visit = (answer: (e: NostrEvent) => Promise<RelayPublished | null> = async () => ({ ok: true }), who: string | null = me) => {
      const handed: string[] = [];
      const changes: (() => void)[] = [];
      const signer = {
        pubkey: who,
        canRelayPublish: true,
        onChange: (fn: () => void) => (changes.push(fn), () => {}),
        relayPublish: async (e: NostrEvent) => (handed.push(e.id), answer(e)),
      };
      const publish = (async (to: string[], e: NostrEvent) => {
        if (to.includes(OTHER)) has.set(e.tags[0]![1]!, e);
        return { relays: Object.fromEntries(to.map((r) => [r, r === BITRELAY ? says.bitrelay : "ok"])) };
      }) as typeof publishEvent;
      const query = (async (urls: string[], filter: { ids?: string[] }) => {
        if (!filter.ids) return { events: [], relays: Object.fromEntries(urls.map((u) => [u, "eose"])) };
        asked.push(filter.ids);
        return { events: silent ? [] : [...has.values()].filter((e) => filter.ids!.includes(e.id)), relays: Object.fromEntries(urls.map((u) => [u, silent ? "timeout" : "eose"])) };
      }) as never;
      const send = publishWithRoom(() => signer as unknown as WorldSigner, publish, { query, usual: () => [BITRELAY, OTHER], storage });
      return { send, handed, signer, changed: () => changes.forEach((fn) => fn()) };
    };
    return { visit, kept, has, asked, storage, owed: () => savesOwed(me, storage), quiet: (is: boolean) => void (silent = is), set bitrelay(said: string) { says.bitrelay = said; } };
  };
  const never = () => new Promise<null>(() => {});
  /** Three of six reach BitRelay, and the page is closed. */
  const halfway = async (t: ReturnType<typeof device>) => {
    let left = 3;
    const v = t.visit(() => (left-- > 0 ? Promise.resolve({ ok: true }) : never()));
    const six = Array.from({ length: 6 }, (_, i) => save(`piece-${i}`));
    for (const e of six) void v.send([BITRELAY, OTHER], e);
    await vi.advanceTimersByTimeAsync(700);
    return six.map((e) => e.id);
  };

  it("hands over the rest, a while after the world has loaded, and remembers nothing more", async () => {
    const t = device();
    const ids = await halfway(t);
    expect(t.owed()).toEqual(new Set(ids.slice(3)));
    const v = t.visit();
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS - 100);
    expect(v.handed).toEqual([]);
    await vi.advanceTimersByTimeAsync(300);
    expect(new Set(v.handed)).toEqual(new Set(ids.slice(3)));
    expect(t.owed().size).toBe(0);
    expect(t.kept.size).toBe(0);
    // And with nothing owed, nothing is asked of anyone.
    t.asked.length = 0;
    const third = t.visit();
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect([third.handed, t.asked]).toEqual([[], []]);
  });

  it("waits for a sign-in, and never hands over somebody else's", async () => {
    const t = device();
    await halfway(t);
    const v = t.visit(undefined, "f".repeat(64));
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect(v.handed).toEqual([]);
    v.signer.pubkey = me;
    v.changed();
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect(v.handed).toHaveLength(3);
  });

  it("keeps what may go another time, and drops what never will", async () => {
    for (const [answer, left, asked] of [
      [{ ok: false, why: "not-ours" }, 0, 3],
      [{ ok: false, said: "blocked: deleted by its author" }, 0, 3],
      [{ ok: false, why: "full" }, 0, 3],
      [{ ok: false, said: "rate-limited: too many older saves this hour" }, 3, 1],
      [{ ok: false, why: "limited" }, 3, 1],
      [{ ok: false, why: "unclaimed" }, 3, 1],
      [{ ok: false, why: "offline" }, 3, 2],
      [null, 3, 1],
    ] as [RelayPublished | null, number, number][]) {
      const t = device();
      await halfway(t);
      const v = t.visit(async () => answer);
      await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 8000);
      expect([v.handed.length, t.owed().size], JSON.stringify(answer)).toEqual([asked, left]);
    }
  });

  /** BitRelay's words that pass by themselves: only the person's own room is for the page to make. */
  const PASSING = ["restricted: the relay is full; we're adding room", "restricted: the relay is busy; try again in a few minutes", "restricted: too many connections from your network; close some and try again"];
  const OWN_ROOM = "restricted: your 10 MB on BitRelay is full. Delete old records at https://relay.bitblocks.network/account";

  it("is still owed where BitRelay was only full or busy itself; their own room full settles it", async () => {
    for (const [said, left] of [...PASSING.map((s) => [s, 1]), [OWN_ROOM, 0]] as [string, number][]) {
      // Said to the page itself.
      const t = device();
      t.bitrelay = `rejected: ${said}`;
      const e = save("direct");
      expect((await t.visit().send([BITRELAY, OTHER], e)).relays[BITRELAY]).toBe(`rejected: ${said}`);
      expect(t.owed().size, said).toBe(left);
      // And through the sign-in address, now and at the next visit, whichever word it has for it.
      for (const why of [...(left ? (["offline"] as const) : []), ...(said.includes("full") ? (["full"] as const) : []), undefined]) {
        const u = device();
        const answer = async (): Promise<RelayPublished> => ({ ok: false, said, ...(why ? { why } : {}) });
        const got = u.visit(answer).send([BITRELAY, OTHER], save("handed"));
        await vi.advanceTimersByTimeAsync(700);
        expect((await got).relays[BITRELAY]).toBe(`rejected: ${said}`);
        expect(u.owed().size, `${why}: ${said}`).toBe(left);
        const w = device();
        await halfway(w);
        const v = w.visit(answer);
        await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
        // It isn't asked on and on while it is busy.
        expect([w.owed().size, v.handed.length], `later, ${why}: ${said}`).toEqual(left ? [3, 2] : [0, 3]);
      }
    }
  });

  it("is still owed where they changed who is signed in while it was on its way, heard of before the answer or just after", async () => {
    for (const after of [false, true]) {
      const t = device();
      const ids = await halfway(t);
      const change = () => ((v.signer.pubkey = "f".repeat(64)), v.changed());
      const v = t.visit(async () => (after ? void setTimeout(change, 200) : change(), { ok: false, why: "not-ours" }));
      await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 8000);
      expect([v.handed.length, t.owed()]).toEqual([1, new Set(ids.slice(3))]);
    }
  });

  it("a few that never get an answer don't keep those behind them from being tried", async () => {
    const t = device();
    const ids = await halfway(t);
    const bad = new Set(ids.slice(3, 5));
    const handed: string[] = [];
    for (let i = 0; i < 6; i++) {
      const v = t.visit(async (e) => (bad.has(e.id) ? null : { ok: true }));
      await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
      handed.push(...v.handed);
    }
    expect(handed).toContain(ids[5]);
    expect(t.owed()).toEqual(bad);
  });

  it("too many older saves this hour doesn't keep what is saved now from going", async () => {
    const t = device();
    await halfway(t);
    const older = t.owed();
    const v = t.visit(async (e) => (older.has(e.id) ? { ok: false, said: "rate-limited: too many older saves this hour" } : { ok: true }));
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect((await v.send([BITRELAY, OTHER], save("new"))).relays[BITRELAY]).toBe("ok");
  });

  it("a save made meanwhile waits ten seconds at most for an older one", async () => {
    const t = device();
    await halfway(t);
    const older = t.owed();
    const v = t.visit((e) => (older.has(e.id) ? never() : Promise.resolve({ ok: true })));
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 100);
    const late = vi.fn();
    const e = save("new");
    void v.send([BITRELAY, OTHER], e, undefined, { onLate: late });
    await vi.advanceTimersByTimeAsync(HAND_OVER_MS + 100);
    expect(late).toHaveBeenLastCalledWith({ [BITRELAY]: "ok" });
    expect(t.owed().has(e.id)).toBe(false);
  });

  it("forgets one that a newer save stands in for, and one no relay has; not one the relays were silent about", async () => {
    const t = device();
    const ids = await halfway(t);
    const v = t.visit(never);
    void v.send([BITRELAY, OTHER], save("piece-3"));
    await vi.advanceTimersByTimeAsync(700);
    expect(t.owed().has(ids[3]!)).toBe(false);
    expect(t.owed().size).toBe(3);
    t.quiet(true);
    t.visit();
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect(t.owed().size).toBe(3);
    t.quiet(false);
    t.has.clear();
    t.visit();
    await vi.advanceTimersByTimeAsync(FINISH_AFTER_MS + 1000);
    expect(t.owed().size).toBe(0);
  });

  it("notes only saves, and nothing where the sign-in address can't send them", async () => {
    const t = device();
    const v = t.visit(never);
    void v.send([BITRELAY, OTHER], record(1));
    await vi.advanceTimersByTimeAsync(700);
    v.signer.canRelayPublish = false;
    await v.send([BITRELAY, OTHER], save("x"));
    expect(t.owed().size).toBe(0);
  });

  it("a note on the device that isn't one is read as none", () => {
    for (const bad of ["x", "[]", "null", "{\"a\":1}", JSON.stringify({ [me]: { d: ["short", 1, 2] } })]) expect(savesOwed(me, { getItem: () => bad }).size).toBe(0);
  });
});

describe("a save BitRelay didn't answer, in a page that stays open", () => {
  const WHO = getPublicKey(sha256(utf8ToBytes("somebody else")));
  let at = 1_800_200_000;
  const save = (d: string): NostrEvent => finalizeEvent({ kind: 37304, created_at: ++at, tags: [["d", d]], content: "" }, KEY);
  /** One browser and the relays: `up` is BitRelay answering, `there` what it has. Each `tab` is a page of its own on it. */
  const browser = (o: { asks?: boolean } = {}) => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    const others = new Map<string, NostrEvent>();
    const there = new Set<string>();
    const w = { storage, there, up: true, handed: [] as string[], looks: 0, answer: null as null | ((e: NostrEvent) => Promise<RelayPublished | null>), owed: () => savesOwed(me, storage).size };
    const tab = () => {
      const changes: (() => void)[] = [];
      const signer = {
        pubkey: me as string | null,
        canRelayPublish: true,
        onChange: (fn: () => void) => (changes.push(fn), () => {}),
        relayPublish: async (e: NostrEvent): Promise<RelayPublished | null> => {
          w.handed.push(e.id);
          if (w.answer) return w.answer(e);
          if (!w.up) return { ok: false, why: "offline" };
          there.add(e.id);
          return { ok: true };
        },
      };
      const publish = (async (to: string[], e: NostrEvent) => {
        if (to.includes(OTHER)) others.set(e.id, e);
        const own = !w.up ? "timeout" : o.asks ? ASKS : (there.add(e.id), "ok");
        return { relays: Object.fromEntries(to.map((r) => [r, r === BITRELAY ? own : "ok"])) };
      }) as typeof publishEvent;
      const query = (async (urls: string[], filter: { ids?: string[] }) => {
        const own = urls.length === 1 && urls[0] === BITRELAY;
        if (own && filter.ids) w.looks++;
        if (own && !w.up) return { events: [], relays: { [BITRELAY]: "timeout" } };
        return { events: [...others.values()].filter((e) => filter.ids?.includes(e.id) && (!own || there.has(e.id))), relays: Object.fromEntries(urls.map((u) => [u, "eose"])) };
      }) as never;
      const send = publishWithRoom(() => signer as unknown as WorldSigner, publish, { query, usual: () => [BITRELAY, OTHER], storage });
      return { signer, send: (e: NostrEvent) => send([BITRELAY, OTHER], e), as: (who: string | null) => ((signer.pubkey = who), changes.forEach((fn) => fn())) };
    };
    return Object.assign(w, { tab });
  };
  const MIN = 60_000;
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  for (const asks of [false, true])
    it(`goes there by itself once BitRelay answers again${asks ? ", where it asks for a sign-in" : ""}: all of it, once, and nothing after`, async () => {
      const w = browser({ asks }), t = w.tab();
      if (asks) await t.send(save("before"));
      w.up = false;
      const some = Array.from({ length: 8 }, (_, i) => save(`piece-${i}`));
      for (const e of some) void t.send(e);
      await pass(2 * MIN);
      expect(w.owed()).toBe(8);
      w.up = true;
      w.handed = [];
      await pass(AGAIN.firstMs);
      expect([w.owed(), some.filter((e) => w.there.has(e.id)).length]).toEqual([0, 8]);
      expect([...w.handed].sort()).toEqual(some.map((e) => e.id).sort());
      const looks = w.looks;
      await pass(5 * 3600_000);
      expect([w.looks, w.handed.length]).toEqual([looks, 8]);
    });

  it("silent for good, it is asked seldom and given nothing, however many saves wait", async () => {
    const w = browser(), t = w.tab();
    w.up = false;
    for (let i = 0; i < 40; i++) {
      await t.send(save(`piece-${i}`));
      await pass(6000);
    }
    expect(w.owed()).toBe(40);
    await pass(8 * 3600_000);
    expect(w.handed).toEqual([]);
    // After 5, 10 and 20 minutes, then every half hour.
    expect(w.looks).toBeGreaterThan(14);
    expect(w.looks).toBeLessThan(20);
    expect(w.owed()).toBe(40);
  });

  it("one that never gets an answer goes three times in a visit at most, and then holds up nobody", async () => {
    const w = browser(), t = w.tab();
    w.up = false;
    const bad = save("bad");
    await t.send(bad);
    w.up = true;
    w.answer = async (e) => (e.id === bad.id ? null : (w.there.add(e.id), { ok: true }));
    await pass(10 * 3600_000);
    expect(w.handed).toEqual([bad.id, bad.id, bad.id]);
    w.up = false;
    await t.send(save("good"));
    w.up = true;
    await pass(AGAIN.mostMs + MIN);
    expect([w.owed(), w.handed.length]).toEqual([1, 4]);
  });

  it("one it took without a word is found there and not given again", async () => {
    const w = browser(), t = w.tab(), e = save("x");
    w.up = false;
    await t.send(e);
    w.there.add(e.id);
    w.up = true;
    await pass(AGAIN.firstMs + MIN);
    expect([w.owed(), w.handed]).toEqual([0, []]);
  });

  it("what settles it ends it: their room full, no more today, no larger room", async () => {
    for (const [no, owed] of [[{ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full." }, 0], [{ ok: false, why: "limited" }, 2], [{ ok: false, why: "unclaimed" }, 2]] as [RelayPublished, number][]) {
      const w = browser(), t = w.tab();
      w.up = false;
      await t.send(save("a"));
      await t.send(save("b"));
      w.up = true;
      w.answer = async () => no;
      await pass(3 * 3600_000);
      expect([no.why, w.owed(), w.handed.length]).toEqual([no.why, owed, owed ? 1 : 2]);
    }
  });

  it("signed out, or somebody else signed in, nothing goes; back again, theirs does", async () => {
    const w = browser(), t = w.tab();
    w.up = false;
    await t.send(save("x"));
    w.up = true;
    for (const who of [null, WHO]) {
      t.as(who);
      await pass(2 * 3600_000);
      expect([who, w.handed, w.looks]).toEqual([who, [], 0]);
    }
    t.as(me);
    await pass(AGAIN.firstMs + MIN);
    expect([w.owed(), w.handed.length]).toEqual([0, 1]);
  });

  it("changed while it is at it: it ends there", async () => {
    const w = browser(), t = w.tab();
    w.up = false;
    for (let i = 0; i < 4; i++) await t.send(save(`piece-${i}`));
    w.up = true;
    w.answer = async (e) => (w.there.add(e.id), t.as(WHO), { ok: true });
    await pass(3600_000);
    expect(w.handed.length).toBe(1);
  });

  it("waits while a save is on its way, and goes after it", async () => {
    const w = browser({ asks: true }), t = w.tab();
    await t.send(save("before"));
    w.up = false;
    await t.send(save("x"));
    await pass(AGAIN.firstMs - 5000);
    w.up = true;
    w.handed = [];
    let answered = (_: RelayPublished): void => {};
    w.answer = () => new Promise((ok) => (answered = ok));
    // Sent to BitRelay alone, so its answer is waited for: ten seconds, across the time of the look.
    const now = save("now");
    const looks = w.looks;
    void t.send(now);
    await pass(8000);
    expect([w.looks, w.handed]).toEqual([looks, [now.id]]);
    w.answer = null;
    answered({ ok: true });
    await pass(2 * MIN);
    expect([w.owed(), w.handed.length]).toEqual([0, 2]);
  });

  for (const locks of [true, false])
    it(`two tabs: nothing goes twice${locks ? "" : ", also where a page is given no locks"}`, async () => {
      let taken = false;
      const request = async (_name: string, _o: object, run: (lock: object | null) => Promise<void>) => {
        if (!locks) throw new Error("not here");
        if (taken) return run(null);
        taken = true;
        return run({}).finally(() => (taken = false));
      };
      vi.stubGlobal("navigator", { locks: { request } });
      const w = browser(), [a, b] = [w.tab(), w.tab()];
      w.up = false;
      const mine = Array.from({ length: 5 }, (_, i) => save(`a-${i}`)), its = Array.from({ length: 5 }, (_, i) => save(`b-${i}`));
      for (const e of mine) await a.send(e);
      if (!locks) await pass(30_000);
      for (const e of its) await b.send(e);
      w.up = true;
      w.answer = (e) => new Promise((ok) => setTimeout(() => (w.there.add(e.id), ok({ ok: true })), 300));
      await pass(20 * MIN);
      expect(w.owed()).toBe(0);
      expect([...w.handed].sort()).toEqual([...mine, ...its].map((e) => e.id).sort());
    });

  it("back in sight or online it looks a few seconds later, and not again and again", async () => {
    const page = Object.assign(new EventTarget(), { visibilityState: "visible" }), win = new EventTarget();
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", win);
    const w = browser(), t = w.tab();
    w.up = false;
    await t.send(save("x"));
    await pass(MIN);
    win.dispatchEvent(new Event("online"));
    await pass(AGAIN.soonMs + 100);
    expect(w.looks).toBe(1);
    for (let i = 0; i < 20; i++) {
      page.dispatchEvent(new Event("visibilitychange"));
      await pass(1000);
    }
    expect(w.looks).toBe(1);
    w.up = true;
    await pass(MIN);
    expect([w.looks, w.owed()]).toEqual([2, 0]);
  });
});

describe("older saves a page names by their ids", () => {
  const save = (d: string): NostrEvent => finalizeEvent({ kind: 37304, created_at: 1_800_200_000 + ++n, tags: [["d", d]], content: "" }, KEY);
  /** `many` saves on the person's other relay, and a BitRelay that has the first `there` of them. */
  const library = (many: number, o: { there?: number; answer?: (e: NostrEvent) => Promise<RelayPublished | null> } = {}) => {
    const all = Array.from({ length: many }, (_, i) => save(`old-${i}`));
    const at: Record<string, Map<string, NostrEvent>> = { [BITRELAY]: new Map(all.slice(0, o.there ?? 0).map((e) => [e.id, e])), [OTHER]: new Map(all.map((e) => [e.id, e])) };
    const handed: string[] = [];
    const asked: [string, number][] = [];
    const silent = new Set<string>();
    const signer = {
      pubkey: me as string | null,
      canRelayPublish: true,
      onChange: () => () => {},
      relayPublish: async (e: NostrEvent) => (handed.push(e.id), o.answer ? o.answer(e) : { ok: true }),
    };
    const query = (async (urls: string[], filter: { ids?: string[] }) => {
      if (filter.ids) for (const u of urls) asked.push([u, filter.ids.length]);
      return { events: urls.flatMap((u) => (silent.has(u) ? [] : (filter.ids ?? []).flatMap((id) => at[u]?.get(id) ?? []))), relays: Object.fromEntries(urls.map((u) => [u, silent.has(u) ? "timeout" : "eose"])) };
    }) as never;
    const publish = (async (to: string[]) => ({ relays: Object.fromEntries(to.map((r) => [r, r === BITRELAY ? ASKS : "ok"])) })) as unknown as typeof publishEvent;
    const room = { query, publish, usual: () => [BITRELAY, OTHER], storage: null };
    const give = (more: { may?: (id: string) => MayGo | Promise<MayGo>; most?: number; storage?: Storage } = {}, ids = all.map((e) => e.id)) => handOverSaves(signer as unknown as WorldSigner, ids, { ...room, ...more });
    return { all, ids: all.map((e) => e.id), at, handed, asked, silent, signer, give, publish, room };
  };
  const settle = () => vi.advanceTimersByTimeAsync(100);

  it("go in the page's order, one at a time, and only those BitRelay lacks", async () => {
    const t = library(8, { there: 2 });
    const order = [...t.ids].reverse();
    expect(await t.give({}, [...order, order[0]!, "no id"])).toEqual({ done: 8, left: [], gone: [] });
    expect(t.handed).toEqual(order.slice(0, 6));
  });

  it("no more than `most` are handed over, and what BitRelay has already doesn't count", async () => {
    const t = library(9, { there: 3 });
    expect(await t.give({ most: 4 })).toEqual({ done: 7, left: t.ids.slice(7), gone: [] });
    expect(t.handed).toEqual(t.ids.slice(3, 7));
    const many = library(50);
    expect((await many.give()).done).toBe(40);
  });

  it("wait while the page says not now, asking no relay anything, and one left out stays out", async () => {
    const t = library(3);
    let playing = true;
    const got = t.give({ may: (id) => (id === t.ids[1] ? "never" : !playing) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect([t.asked, t.handed]).toEqual([[], []]);
    playing = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(await got).toEqual({ done: 2, left: [], gone: [] });
    expect(t.handed).toEqual([t.ids[0], t.ids[2]]);
  });

  it("the page may take a moment to say, and what it can't tell isn't sent yet", async () => {
    const t = library(3);
    let asked = 0;
    const got = t.give({ may: (id) => new Promise((ok, no) => setTimeout(() => (id === t.ids[1] ? ok("never") : id === t.ids[2] && asked++ < 1 ? no(new Error("not read")) : ok(true)), 50)) });
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.handed).toEqual([]);
    await vi.advanceTimersByTimeAsync(5000);
    expect([await got, t.handed]).toEqual([{ done: 2, left: [], gone: [] }, [t.ids[0], t.ids[2]]]);
    // They changed who is signed in while the page was still finding out.
    const u = library(1);
    let n = 0;
    const giving = u.give({ may: async () => (n++ && (u.signer.pubkey = "f".repeat(64)), true) });
    await settle();
    expect([(await giving).why, u.handed]).toEqual(["signed-out", []]);
  });

  it("each is asked for again as its turn comes: deleted, or play begun, while another was on its way", async () => {
    let go: () => void = () => {};
    const t = library(4, { answer: (e) => (e.id === t.ids[0] ? new Promise((ok) => (go = () => ok({ ok: true }))) : Promise.resolve({ ok: true })) });
    const deleted = new Set<string>();
    let playing = false;
    const got = t.give({ may: (id) => (deleted.has(id) ? "never" : !playing) });
    await settle();
    expect(t.handed).toEqual([t.ids[0]]);
    deleted.add(t.ids[1]!);
    playing = true;
    go();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(t.handed).toEqual([t.ids[0]]);
    playing = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(await got).toEqual({ done: 3, left: [], gone: [] });
    expect(t.handed).not.toContain(t.ids[1]);
  });

  it("says which never will be there, and why it ended early", async () => {
    for (const [answer, gone, handed, why] of [
      [{ ok: false, why: "not-ours" }, 3, 3, undefined],
      [{ ok: false, said: "blocked: deleted by its author" }, 3, 3, undefined],
      [{ ok: false, why: "full" }, 0, 1, "full"],
      [{ ok: false, said: "restricted: storage-full" }, 0, 1, "full"],
      [{ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full." }, 0, 1, "full"],
      [{ ok: false, why: "full", said: "restricted: the relay is full; we're adding room" }, 0, 2, "offline"],
      [{ ok: false, why: "offline", said: "restricted: the relay is full; we're adding room" }, 0, 2, "offline"],
      [{ ok: false, said: "restricted: the relay is busy; try again in a few minutes" }, 0, 2, "offline"],
      [{ ok: false, why: "limited" }, 0, 1, "today"],
      [{ ok: false, said: "restricted: the relay is full for today; try again tomorrow" }, 0, 1, "today"],
      [{ ok: false, said: "rate-limited: too many older saves this hour" }, 0, 1, "hour"],
      [{ ok: false, why: "unclaimed" }, 0, 1, "unclaimed"],
      [{ ok: false, why: "offline" }, 0, 2, "offline"],
      [null, 0, 2, "offline"],
    ] as [RelayPublished | null, number, number, string | undefined][]) {
      const t = library(3, { answer: async () => answer });
      const giving = t.give();
      await vi.advanceTimersByTimeAsync(8000);
      const got = await giving;
      expect([got.done, got.gone.length, got.left.length, t.handed.length, got.why], JSON.stringify(answer)).toEqual([0, gone, 3 - gone, handed, why]);
      // Ended for today, or for good in this visit: another list asks nobody anything.
      if (why !== "today" && why !== "unclaimed") continue;
      t.asked.length = 0;
      expect([(await t.give()).why, t.asked, t.handed.length]).toEqual([why, [], 1]);
    }
  });

  it("a few that never get an answer don't keep those behind them from being tried, and one outage changes no order", async () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as unknown as Storage;
    const t = library(9);
    const bad = new Set(t.ids.slice(0, 5));
    // The first five never get a clear answer, each in a way of its own. Every visit is a page of its own.
    const odd: (RelayPublished | null)[] = [null, { ok: false, why: "offline" }, { ok: false, said: "error: something odd" }, { ok: false }, null];
    const orders: string[][] = [];
    let out = false;
    const visit = async (ids: string[]) => {
      const handed: string[] = [];
      const signer = { pubkey: me, canRelayPublish: true, onChange: () => () => {}, relayPublish: async (e: NostrEvent) => (handed.push(e.id), out ? null : bad.has(e.id) ? odd[t.ids.indexOf(e.id)]! : { ok: true }) };
      const got = await handOverSaves(signer as unknown as WorldSigner, ids, { ...t.room, storage });
      orders.push(handed);
      return got;
    };
    let left = t.ids;
    for (let i = 0; i < 12 && left.length > bad.size; i++) left = (await visit(left)).left;
    expect(new Set(left)).toEqual(bad);
    expect(orders.length).toBeLessThanOrEqual(6);
    // Two are enough to end a visit where nothing gets through.
    expect(orders.every((o) => o.length <= 2 || o.some((id) => !bad.has(id)))).toBe(true);
    // Mended, they go, and nothing is remembered.
    bad.clear();
    for (let i = 0; i < 3 && left.length; i++) left = (await visit(left)).left;
    expect([left, kept.size]).toEqual([[], 0]);
    // BitRelay full as a whole, visit after visit: no fault of the first ones, so the order stands.
    const busy = { pubkey: me, canRelayPublish: true, onChange: () => () => {}, relayPublish: async () => ({ ok: false, why: "offline", said: "restricted: the relay is full; we're adding room" }) };
    for (let i = 0; i < 3; i++) expect((await handOverSaves({ ...busy } as unknown as WorldSigner, t.ids, { ...t.room, storage })).left).toEqual(t.ids);
    expect(kept.size).toBe(0);
    // One visit in which nobody answered: the page's order stands in the next.
    out = true;
    await visit(t.ids);
    out = false;
    await visit(t.ids);
    expect(orders.at(-1)).toEqual(t.ids);
  });

  it("one on no relay any more is gone; where the relays were silent nothing is, and nothing goes that BitRelay may have", async () => {
    const t = library(3);
    t.at[OTHER]!.delete(t.ids[1]!);
    expect(await t.give()).toEqual({ done: 2, left: [], gone: [t.ids[1]] });
    for (const quiet of [BITRELAY, OTHER]) {
      const s = library(2);
      s.silent.add(quiet);
      expect([await s.give(), s.handed]).toEqual([{ done: 0, left: s.ids, gone: [], why: "offline" }, []]);
    }
  });

  it("a switch of who is signed in, heard of just after a no, puts nothing among those that are gone", async () => {
    const t = library(3, { answer: async () => (setTimeout(() => (t.signer.pubkey = "f".repeat(64)), 200), { ok: false, why: "not-ours" }) });
    const giving = t.give();
    await vi.advanceTimersByTimeAsync(8000);
    expect([await giving, t.handed.length]).toEqual([{ done: 0, left: t.ids, gone: [], why: "signed-out" }, 1]);
  });

  it("end with the one who was signed in, and need a sign-in address that can", async () => {
    const t = library(3, { answer: async () => ((t.signer.pubkey = "f".repeat(64)), { ok: true }) });
    expect(await t.give()).toMatchObject({ done: 1, why: "signed-out" });
    expect(t.handed).toHaveLength(1);
    const out = library(1);
    out.signer.pubkey = null;
    expect(await out.give()).toMatchObject({ done: 0, why: "signed-out" });
    const old = library(1);
    old.signer.canRelayPublish = false;
    expect([(await old.give()).why, old.asked]).toEqual(["unclaimed", []]);
  });

  it("a save made now goes right after the one on its way, and a second list after the first", async () => {
    const go: (() => void)[] = [];
    const t = library(4, { answer: () => new Promise((ok) => go.push(() => ok({ ok: true }))) });
    const first = t.give({}, t.ids.slice(0, 3));
    const second = t.give({}, t.ids.slice(3));
    await settle();
    const now = save("now");
    const sent = publishWithRoom(() => t.signer as unknown as WorldSigner, t.publish, { query: t.room.query, usual: t.room.usual, storage: null })([BITRELAY], now);
    await settle();
    for (let i = 0; i < 5; i++) {
      go[i]?.();
      await settle();
    }
    expect((await sent).relays[BITRELAY]).toBe("ok");
    expect(t.handed).toEqual([t.ids[0], now.id, t.ids[1], t.ids[2], t.ids[3]]);
    expect([(await first).done, (await second).done]).toEqual([3, 1]);
  });
});

describe("a save, from the world to BitRelay", () => {
  /** Stand-in sockets: BitRelay asks for a sign-in, every other relay takes what it is sent. Every frame sent is kept. */
  const sockets = () => {
    const frames: { url: string; frame: unknown[] }[] = [];
    class Stand {
      readyState = 0;
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      constructor(public url: string) {
        setTimeout(() => ((this.readyState = 1), this.onopen?.()), 5);
      }
      send(raw: string) {
        const frame = JSON.parse(raw) as [string, NostrEvent & string];
        frames.push({ url: this.url, frame });
        const say = (...said: unknown[][]) => setTimeout(() => said.forEach((d) => this.onmessage?.({ data: JSON.stringify(d) })), 5);
        if (frame[0] === "REQ") return void say(["EOSE", frame[1]]);
        if (frame[0] !== "EVENT") return;
        if (this.url !== BITRELAY) return void say(["OK", frame[1].id, true, ""]);
        say(["AUTH", "a-challenge"], ["OK", frame[1].id, false, "auth-required: sign in as the author to use your BitLogin allowance"]);
      }
      close() {
        this.readyState = 3;
      }
    }
    vi.stubGlobal("WebSocket", Stand);
    return frames;
  };
  const savesWith = (can: boolean) => {
    const handed: NostrEvent[] = [];
    let at = Math.floor(Date.now() / 1000);
    const signer = {
      state: "unlocked",
      pubkey: me,
      canRelayPublish: can,
      onChange: () => () => {},
      find: async () => "ab".repeat(32),
      open: async () => null,
      save: async (_slot: string, data: string) => finalizeEvent({ kind: 37304, created_at: ++at, tags: [["d", "ab".repeat(32)]], content: data }, KEY),
      relayPublish: async (e: NostrEvent) => (handed.push(e), { ok: true }),
    };
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    return { handed, saves: createSaves({ signer: signer as unknown as WorldSigner, storage, page: null, relays: [BITRELAY, OTHER, "wss://third.example", "wss://fourth.example"] }) };
  };

  it("is refused once by BitRelay and then goes by the sign-in address, the world signing in nowhere", async () => {
    forgetRelays();
    const frames = sockets();
    const { saves, handed } = savesWith(true);
    void saves.save("level 3", undefined, { now: true });
    await vi.advanceTimersByTimeAsync(20_000);
    const sent = frames.filter((f) => f.frame[0] === "EVENT");
    expect(handed).toHaveLength(1);
    expect(sent.filter((f) => f.url === BITRELAY)).toHaveLength(1);
    expect(sent.filter((f) => f.url === OTHER)).toHaveLength(1);
    expect((sent.find((f) => f.url === BITRELAY)!.frame[1] as NostrEvent).id).toBe(handed[0]!.id);
    expect(frames.some((f) => f.frame[0] === "AUTH")).toBe(false);
  });

  it("stays as it was with an older sign-in address", async () => {
    forgetRelays();
    const frames = sockets();
    const { saves, handed } = savesWith(false);
    void saves.save("level 3", undefined, { now: true });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(handed).toEqual([]);
    expect(frames.filter((f) => f.frame[0] === "EVENT" && f.url === BITRELAY)).toHaveLength(1);
    expect(frames.some((f) => f.frame[0] === "AUTH")).toBe(false);
  });
});

describe("what BitRelay says of one account", () => {
  it("doesn't count against BitRelay: only a full room of the person's own sets it aside", () => {
    const now = 1_800_000_000_000;
    for (const said of [ASKS, "rejected: rate-limited: 1,000 new records today on BitRelay; more after 00:00 UTC"]) expect(learnRelays({}, { [BITRELAY]: said }, now)).toEqual({});
    for (const said of ["rejected: restricted: your 10 MB on BitRelay is full.", "rejected: restricted: storage-full"]) expect(learnRelays({}, { [BITRELAY]: said }, now)[BITRELAY]!.closed).toEqual({ write: now });
    expect(learnRelays({}, { [BITRELAY]: "rejected: restricted: the relay is full for today; try again tomorrow" }, now)[BITRELAY]).toEqual({ ok: 0, failed: 1, at: now });
    expect(learnRelays({}, { [OTHER]: "rejected: restricted: members only" }, now)[OTHER]!.closed).toEqual({ write: now });
  });
});

describe("the words between a world and its sign-in address", () => {
  it("reads the ask and its answers, and nothing looser", () => {
    const event = record();
    expect(readSignerRequest(signerMessage({ t: "relayPublish", id: "rp1", event }))).toEqual({ t: "relayPublish", id: "rp1", event });
    const read = (more: object) => readSignerReply({ nswp: "nswp-signer", v: 1, t: "relayPublished", id: "rp1", ...more });
    expect(read({ ok: true, said: "x" })).toEqual({ t: "relayPublished", id: "rp1", ok: true });
    // How full the room is: in steps of five, never finer, and only with an "ok".
    expect([72, 70, 0, 100, 4.9].map((room) => (read({ ok: true, room }) as { room?: number }).room)).toEqual([70, 70, 0, 100, 0]);
    for (const room of [-1, 101, NaN, "70", null]) expect(read({ ok: true, room })).toEqual({ t: "relayPublished", id: "rp1", ok: true });
    expect(read({ ok: false, why: "full", room: 100 })).toEqual({ t: "relayPublished", id: "rp1", ok: false, why: "full" });
    expect(read({ ok: false, why: "unclaimed" })).toEqual({ t: "relayPublished", id: "rp1", ok: false, why: "unclaimed" });
    expect(read({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full." })).toMatchObject({ why: "full", said: "restricted: your 10 MB on BitRelay is full." });
    expect(read({ ok: false, why: "whatever" })).toEqual({ t: "relayPublished", id: "rp1", ok: false });
    expect((read({ ok: false, said: "a".repeat(400) }) as { said?: string }).said?.length ?? 0).toBeLessThanOrEqual(160);
    expect(read({})).toBeNull();
    const state = (more: object) => readSignerReply({ nswp: "nswp-signer", v: 1, t: "state", pubkey: me, ...more });
    expect(state({ unlocked: true, supportsRelayPublish: true })).toMatchObject({ supportsRelayPublish: true });
    expect(state({ unlocked: false, supportsRelayPublish: true })).not.toHaveProperty("supportsRelayPublish");
  });
});
