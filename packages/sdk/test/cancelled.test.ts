// Keeping the newest list of cancelled receipts for a visit (cancelled.ts): only a newer signed copy replaces the one
// kept, a fetch happens only when one is needed and never more than once in five minutes per service, and an answer
// of "clear" needs a copy in date. Every list is signed by a test service passed in as believed; nothing is fetched
// from anywhere: the source is a stand-in.
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CANCELLED_SPLIT_CODE, cancelledMark, finalizeEvent, getPublicKey, type NostrEvent } from "@nswp/core";
import { CANCELLED_FRESH_SECONDS, CANCELLED_KEPT, CANCELLED_RETRY_SEC, createCancelled, fetchCancelled } from "../src/cancelled.js";

const KEY = sha256(utf8ToBytes("nswp cancelled test service"));
const SERVICE = getPublicKey(KEY);
const issuers = [{ name: "A test service", service: "https://unlock.test", pubkey: SERVICE }];
const T = 1_800_000_000;
const A = cancelledMark("fulfillment_a");
const B = cancelledMark("fulfillment_b");
const list = (cancelled: string[], at = T, o: { d?: string; until?: number } = {}): NostrEvent =>
  finalizeEvent({ kind: 30078, created_at: at, tags: [["d", o.d ?? "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: at, validUntil: o.until ?? at + 86_400, cancelled: cancelled.map((m) => [m]) }) }, KEY);

/** A keeper on a clock the test moves, fed by a stand-in source that counts its calls. */
const keeper = (answers: unknown[]) => {
  let now = T + 60;
  const asked: number[] = [];
  const k = createCancelled({
    issuers,
    now: () => now,
    source: async () => {
      asked.push(now);
      return answers.length > 1 ? answers.shift() : answers[0];
    },
  });
  return { k, asked, at: (t: number) => void (now = t) };
};
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("the cancelled list, kept for a visit", () => {
  it("knows nothing until it has a copy, fetches one the first time it is asked, then answers from it", async () => {
    const { k, asked } = keeper([list([A])]);
    let told = 0;
    k.onChange(() => told++);
    expect(k.answer(A, SERVICE)).toBe("unknown");
    expect(k.answer(B, SERVICE)).toBe("unknown");
    await settle();
    expect(asked).toHaveLength(1);
    expect(told).toBe(1);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    expect(k.answer(B, SERVICE)).toBe("clear");
    // In date and far from its end: nothing more is fetched, however often it is asked.
    for (let i = 0; i < 50; i++) k.answer(B, SERVICE);
    await settle();
    expect(asked).toHaveLength(1);
  });

  it("asks a source that fails no oftener than every five minutes", async () => {
    const { k, asked, at } = keeper([null]);
    k.answer(A, SERVICE);
    await settle();
    k.answer(A, SERVICE);
    at(T + 60 + CANCELLED_RETRY_SEC - 1);
    k.answer(A, SERVICE);
    await settle();
    expect(asked).toHaveLength(1);
    at(T + 60 + CANCELLED_RETRY_SEC);
    k.answer(A, SERVICE);
    await settle();
    expect(asked).toHaveLength(2);
  });

  it("never takes an older copy, so an old one can't un-cancel anything", () => {
    const { k } = keeper([null]);
    expect(k.take(list([A], T + 10))).toBe(true);
    expect(k.take(list([], T))).toBe(false);
    expect(k.take(list([], T + 10))).toBe(false);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    expect(k.take(list([B], T + 20))).toBe(true);
    expect(k.answer(B, SERVICE)).toBe("cancelled");
  });

  it("refuses copies it can't believe: another signer, words changed after signing", () => {
    const { k } = keeper([null]);
    const stranger = finalizeEvent({ kind: 30078, created_at: T, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: T, validUntil: T + 86_400, cancelled: [] }) }, sha256(utf8ToBytes("a stranger")));
    expect(k.take(stranger)).toBe(false);
    expect(k.take({ ...list([A]), content: JSON.stringify({ v: 1, issuedAt: T, validUntil: T + 86_400, cancelled: [] }) })).toBe(false);
    expect(k.answer(B, SERVICE)).toBe("unknown");
    // And answers only for the services it believes.
    expect(k.answer(B, getPublicKey(sha256(utf8ToBytes("a stranger"))))).toBe("unknown");
  });

  it("past validUntil answers unknown, so nothing paid is drawn on anyone else; a cancellation stays known", async () => {
    const { k, asked, at } = keeper([null]);
    k.take(list([A]));
    at(T + 86_400);
    expect(k.answer(B, SERVICE)).toBe("unknown");
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    await settle();
    expect(asked).toHaveLength(1);
  });

  it("fetches again once the copy in hand is an hour old, so a cancel is seen within the hour", async () => {
    const { k, asked, at } = keeper([list([A], T + CANCELLED_FRESH_SECONDS)]);
    k.take(list([]));
    // Under an hour old: answered from it, and nothing fetched.
    at(T + CANCELLED_FRESH_SECONDS - 1);
    expect(k.answer(A, SERVICE)).toBe("clear");
    await settle();
    expect(asked).toHaveLength(0);
    // An hour old: still answered from it, and a newer one fetched, which says what changed.
    at(T + CANCELLED_FRESH_SECONDS);
    expect(k.answer(A, SERVICE)).toBe("clear");
    await settle();
    expect(asked).toHaveLength(1);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("keeps using the copy in hand where a fetch fails, until its validUntil, then answers unknown", async () => {
    const { k, asked, at } = keeper([null]);
    k.take(list([A]));
    at(T + 2 * CANCELLED_FRESH_SECONDS);
    expect(k.answer(B, SERVICE)).toBe("clear");
    await settle();
    expect(asked).toHaveLength(1);
    // The fetch failed: the copy in hand still answers, and the next try waits five minutes.
    expect(k.answer(B, SERVICE)).toBe("clear");
    await settle();
    expect(asked).toHaveLength(1);
    at(T + 86_400 - 1);
    expect(k.answer(B, SERVICE)).toBe("clear");
    await settle();
    expect(asked).toHaveLength(2);
    // A day with no newer copy: whether it was taken back can't be told, and nothing paid is drawn on others.
    at(T + 86_400);
    expect(k.answer(B, SERVICE)).toBe("unknown");
    expect(k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("reads a split list by parts: each answers for its own marks, and the source may hand several", async () => {
    const part = (m: string, cancelled: string[]) => list(cancelled, T, { d: `bitunlock:cancelled:v1:${m[0]}` });
    const { k } = keeper([[part(A, [A]), part(B, [])]]);
    expect(A[0]).not.toBe(B[0]);
    k.answer(A, SERVICE);
    await settle();
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    expect(k.answer(B, SERVICE)).toBe("clear");
    const other = [..."0123456789abcdef"].find((c) => c !== A[0] && c !== B[0])!;
    expect(k.answer(other.repeat(32), SERVICE)).toBe("unknown");
  });

  it("once the route says the list is split (409), reads the part for the mark asked about, and parts only from then on", async () => {
    const asked: (string | null)[] = [];
    const parts = new Map([[A[0]!, list([A], T, { d: `bitunlock:cancelled:v1:${A[0]}` })], [B[0]!, list([], T, { d: `bitunlock:cancelled:v1:${B[0]}` })]]);
    const k = createCancelled({
      issuers,
      now: () => T + 60,
      source: async (_issuer, part) => {
        asked.push(part);
        return part === null ? CANCELLED_SPLIT_CODE : (parts.get(part) ?? null);
      },
    });
    expect(k.answer(A, SERVICE)).toBe("unknown");
    await settle();
    await settle();
    expect(asked).toEqual([null, A[0]]);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    // Another mark, on another part: that part is asked for, and the whole list never again.
    expect(k.answer(B, SERVICE)).toBe("unknown");
    await settle();
    expect(asked).toEqual([null, A[0], B[0]]);
    expect(k.answer(B, SERVICE)).toBe("clear");
  });

  it("keeps answering from its last copy of the whole list after the split, until that copy's validUntil", async () => {
    const asked: (string | null)[] = [];
    let now = T + 60;
    const k = createCancelled({
      issuers,
      now: () => now,
      source: async (_issuer, part) => {
        asked.push(part);
        return part === null ? CANCELLED_SPLIT_CODE : null;
      },
    });
    k.take(list([A]));
    now = T + CANCELLED_FRESH_SECONDS;
    expect(k.answer(B, SERVICE)).toBe("clear");
    await settle();
    await settle();
    // Split, and its part couldn't be had: the whole copy still answers, and nothing is taken as "clear" from a part.
    expect(asked).toEqual([null, B[0]]);
    expect(k.answer(B, SERVICE)).toBe("clear");
    now = T + 86_400;
    expect(k.answer(B, SERVICE)).toBe("unknown");
    expect(k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("takes anything else it can't read as no copy, never as nothing cancelled", async () => {
    for (const answer of [null, "", {}, [], { error: { code: "service_unavailable" } }, "cancelled_list_split_not", list([A], T, { d: "bitunlock:cancelled:v2" })]) {
      const { k } = keeper([answer]);
      k.answer(A, SERVICE);
      await settle();
      expect(k.answer(A, SERVICE)).toBe("unknown");
      expect(k.answer(B, SERVICE)).toBe("unknown");
    }
  });
});

describe("the service's own routes", () => {
  afterEach(() => vi.unstubAllGlobals());
  const service = issuers[0]!;
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("asks the whole list at /v1/cancelled and a part at /v1/cancelled/<digit>, as anyone, and hands on the note itself", async () => {
    const urls: string[] = [];
    const inits: RequestInit[] = [];
    const note = list([A]);
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      urls.push(url);
      inits.push(init);
      return reply(200, note);
    });
    expect(await fetchCancelled(service)).toEqual(note);
    expect(await fetchCancelled(service, "3")).toEqual(note);
    expect(urls).toEqual(["https://unlock.test/v1/cancelled", "https://unlock.test/v1/cancelled/3"]);
    expect(inits.every((i) => i.credentials === "omit" && i.referrerPolicy === "no-referrer")).toBe(true);
    // Never a part that isn't one hex digit.
    expect(await fetchCancelled(service, "../x")).toBeNull();
    expect(urls).toHaveLength(2);
  });

  it("says the list is split only on a 409 whose code says so", async () => {
    vi.stubGlobal("fetch", async () => reply(409, { error: { code: "cancelled_list_split", message: "split" } }));
    expect(await fetchCancelled(service)).toBe(CANCELLED_SPLIT_CODE);
    // From a part's route it means nothing.
    expect(await fetchCancelled(service, "a")).toBeNull();
    vi.stubGlobal("fetch", async () => reply(409, { error: { code: "idempotency_conflict", message: "no" } }));
    expect(await fetchCancelled(service)).toBeNull();
    vi.stubGlobal("fetch", async () => new Response("not json", { status: 409 }));
    expect(await fetchCancelled(service)).toBeNull();
    for (const status of [404, 503]) {
      vi.stubGlobal("fetch", async () => reply(status, { error: { code: "service_unavailable", message: "later" } }));
      expect(await fetchCancelled(service)).toBeNull();
    }
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });
    expect(await fetchCancelled(service)).toBeNull();
  });
});

describe("the cancelled list while the service is silent, and between visits", () => {
  const device = () => {
    const held = new Map<string, string>();
    return { held, getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) };
  };
  const PART = (mark: string) => `bitunlock:cancelled:v1:${mark[0]}`;
  const page = (o: { service?: () => unknown; relays?: (names: readonly string[]) => readonly unknown[]; storage?: ReturnType<typeof device>; at?: number }) => {
    let now = o.at ?? T + 60;
    const asked: string[][] = [];
    const k = createCancelled({
      issuers,
      now: () => now,
      source: async (_, part) => (part === null ? (o.service?.() ?? null) : null),
      relays: async (issuer, names) => {
        expect(issuer.pubkey).toBe(SERVICE);
        asked.push([...names]);
        return o.relays?.(names) ?? [];
      },
      storage: o.storage ?? null,
    });
    return { k, asked, at: (t: number) => void (now = t) };
  };
  afterEach(() => vi.useRealTimers());

  it("takes the same note from a relay, the whole list or the part for the mark, and asks relays only then", async () => {
    for (const note of [list([A]), list([A], T, { d: PART(A) })]) {
      const { k, asked } = page({ relays: () => [note] });
      await k.refresh(SERVICE, A);
      expect(k.answer(A, SERVICE)).toBe("cancelled");
      expect(asked).toEqual([["bitunlock:cancelled:v1", PART(A)]]);
    }
    const answers = page({ service: () => list([A]), relays: () => [list([], T + 5)] });
    await answers.k.refresh(SERVICE, A);
    expect(answers.k.answer(A, SERVICE)).toBe("cancelled");
    expect(answers.asked).toEqual([]);
  });

  it("asks relays as well where the service is slow, and no oftener than every five minutes", async () => {
    vi.useFakeTimers();
    const { k, asked, at } = page({ service: () => new Promise(() => {}), relays: () => [list([A])] });
    void k.refresh(SERVICE, A);
    await vi.advanceTimersByTimeAsync(1400);
    expect(asked).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    void k.refresh(SERVICE, A);
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(1);
    at(T + 60 + CANCELLED_RETRY_SEC);
    void k.refresh(SERVICE, A);
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(2);
  });

  it("refuses an older note from a relay, and one signed by anyone else", async () => {
    const stranger = finalizeEvent({ kind: 30078, created_at: T + 50, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: T + 50, validUntil: T + 86_400, cancelled: [] }) }, sha256(utf8ToBytes("a stranger")));
    const { k } = page({ relays: () => [list([], T - 10), stranger] });
    k.take(list([A]));
    await k.refresh(SERVICE, A);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("keeps the newest on the device until its validUntil: with nothing answering, the next visit still knows", async () => {
    const storage = device();
    const week = T + 7 * 86_400;
    await page({ service: () => list([A], T, { until: week }), storage }).k.refresh(SERVICE, A);
    const next = page({ storage, at: week - 1 });
    expect(next.k.answer(A, SERVICE)).toBe("cancelled");
    expect(next.k.answer(B, SERVICE)).toBe("clear");
    // Never an older one than it had, on the next visit either.
    expect(next.k.take(list([], T - 10, { until: week }))).toBe(false);
    const late = page({ storage, at: week });
    expect(late.k.answer(B, SERVICE)).toBe("unknown");
  });

  it("checks what the device keeps as if it had just come", () => {
    const storage = device();
    const forged = { ...list([A]), content: JSON.stringify({ v: 1, issuedAt: T, validUntil: T + 86_400, cancelled: [] }) };
    for (const text of ["{", "null", "[null, 5]", JSON.stringify([forged]), "x".repeat(700_000)]) {
      storage.held.set(CANCELLED_KEPT.key, text);
      expect(page({ storage }).k.answer(A, SERVICE), text.slice(0, 20)).toBe("unknown");
    }
  });

  it("two tabs: the older one never writes over the newer list", async () => {
    const storage = device();
    const [one, two] = [page({ storage }), page({ storage })];
    one.k.answer(A, SERVICE);
    two.k.answer(A, SERVICE);
    two.k.take(list([A], T + 20));
    one.k.take(list([], T + 10));
    expect(page({ storage }).k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("the newer copy decides, whole or part: one given back counts again", () => {
    const { k } = page({});
    k.take(list([A]));
    k.take(list([], T, { d: PART(A) })); // the same second: the cancellation counts
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    k.take(list([], T + 1, { d: PART(A) }));
    expect(k.answer(A, SERVICE)).toBe("clear");
    k.take(list([A], T + 2));
    expect(k.answer(A, SERVICE)).toBe("cancelled");
  });

  it("asks again each hour about one on the list, with nobody asking it to, and says when it was given back", async () => {
    vi.useFakeTimers();
    let now = T;
    let fetched = 0;
    let marks = [A];
    const k = createCancelled({ issuers, now: () => now, source: async () => (fetched++, list(marks, now)), storage: null });
    const hour = async () => {
      now += CANCELLED_FRESH_SECONDS;
      await vi.advanceTimersByTimeAsync(CANCELLED_FRESH_SECONDS * 1000);
    };
    await k.refresh(SERVICE, A);
    let told = 0;
    k.onChange(() => told++);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    await hour();
    expect(fetched).toBe(2);
    expect(k.answer(A, SERVICE)).toBe("cancelled");
    marks = [];
    await hour();
    expect(fetched).toBe(3);
    expect(told).toBe(2);
    expect(k.answer(A, SERVICE)).toBe("clear");
    await hour();
    await hour();
    expect(fetched).toBe(3);
  });
});
