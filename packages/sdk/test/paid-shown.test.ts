// Whether a paid thing someone holds or wears is drawn on them (paid-shown.ts): only beside a proof that checks out
// for this thing and their checked pass, not run out, with the service's cancelled list in date and not naming it.
// Free things are drawn as always. The thing's note, every proof and every
// list are signed by test keys; the service is a test one, passed in as believed; the lists come from a stand-in.
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildItem, cancelledMark, finalizeEvent, getPublicKey, signProof, type NostrEvent } from "@nswp/core";
import { createCancelled } from "../src/cancelled.js";
import { createPaidShown } from "../src/paid-shown.js";

const key = (n: string) => sha256(utf8ToBytes(`nswp paid shown test ${n}`));
const MAKER_KEY = key("maker");
const SERVICE_KEY = key("service");
const MAKER = getPublicKey(MAKER_KEY);
const SERVICE = getPublicKey(SERVICE_KEY);
const PLATFORM = getPublicKey(key("platform"));
const ADA = getPublicKey(key("ada"));
const BEN = getPublicKey(key("ben"));
const issuers = [{ name: "A test service", service: "https://unlock.test", pubkey: SERVICE }];
const HAT = `37303:${MAKER}:a-hat`;
const CAP = `37303:${MAKER}:a-cap`;
const T = 1_800_000_000;

const note = (d: string, sold: boolean): NostrEvent => {
  const words = buildItem({ d, title: d, model: { url: "https://x.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.1, 0.2], behaviors: ["holdable", "wearable"], fits: ["head", "hand-right"], now: T })!;
  const sale = sold
    ? [["price", "1000", "SAT"], ["br:status", "active"], ["br:delivery", "seller-unlock-service-v1"], ["br:delivery-mode", "access"], ["br:unlock-service", "https://unlock.test"], ["br:unlock-service-pubkey", SERVICE], ["nswp:platform", PLATFORM], ["nswp:share", PLATFORM, "800", "platform"], ["nswp:share", MAKER, "9200", "maker"]]
    : [];
  return finalizeEvent({ ...words, tags: [...words.tags, ...sale] }, MAKER_KEY);
};
/** Sold by rules this kit doesn't know. */
const NEWER = `37303:${MAKER}:a-newer-hat`;
const newer = note("a-newer-hat", false);
const notes = new Map([[HAT, note("a-hat", true)], [CAP, note("a-cap", false)], [NEWER, finalizeEvent({ ...newer, tags: [...newer.tags, ["nswp:platform", PLATFORM, "800"], ["nswp:share", "platform", "800"]] }, MAKER_KEY)]]);
const mark = (n: string) => cancelledMark(`fulfillment_${n}`);
const proof = (thing: string, holder: string, n: string, ends: number | null = null) => signProof({ thing, holder, ends, mark: mark(n), secretKey: SERVICE_KEY });
const list = (cancelled: string[], at = T) => finalizeEvent({ kind: 30078, created_at: at, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: at, validUntil: at + 86_400, cancelled: cancelled.map((m) => [m]) }) }, SERVICE_KEY);
const settle = () => new Promise((ok) => setTimeout(ok, 0));

const made = (o: { lists?: unknown[] } = {}) => {
  let now = T + 60;
  const answers = [...(o.lists ?? [list([])])];
  const cancelled = createCancelled({ issuers, now: () => now, source: async () => (answers.length > 1 ? answers.shift() : answers[0]) });
  const shown = createPaidShown({ note: (t) => notes.get(t) ?? null, cancelled, issuers, now: () => now });
  let told = 0;
  shown.onChange(() => told++);
  return { shown, cancelled, at: (t: number) => void (now = t), told: () => told };
};

afterEach(() => vi.useRealTimers());

describe("a paid thing on someone else", () => {
  it("is any whose note says a word of a sale, one this kit can't read among them; a free thing is drawn always", async () => {
    const { shown } = made();
    expect(shown.paid(CAP)).toBe(false);
    expect(shown.shows({}, CAP)).toBe(true);
    for (const thing of [HAT, NEWER]) {
      expect(shown.paid(thing)).toBe(true);
      expect(shown.shows({}, thing)).toBe(false);
      const wearer = { identity: ADA, proofs: [proof(thing, ADA, "new")] };
      shown.shows(wearer, thing);
      await settle();
      expect(shown.shows(wearer, thing)).toBe(true);
    }
  });

  it("is drawn on nobody without a proof: a guest, no proof, another's, or another thing's", async () => {
    const { shown } = made();
    expect(shown.shows({ proofs: [proof(HAT, ADA, "a")] }, HAT)).toBe(false);
    expect(shown.shows({ identity: ADA }, HAT)).toBe(false);
    expect(shown.shows({ identity: BEN, proofs: [proof(HAT, ADA, "a")] }, HAT)).toBe(false);
    expect(shown.shows({ identity: ADA, proofs: [proof(`37303:${MAKER}:another`, ADA, "a")] }, HAT)).toBe(false);
  });

  it("waits for the cancelled list, then is drawn, and the drawer is told", async () => {
    const r = made();
    const ada = { identity: ADA, proofs: [proof(HAT, ADA, "a")] };
    expect(r.shown.shows(ada, HAT)).toBe(false);
    await settle();
    expect(r.told()).toBe(1);
    expect(r.shown.shows(ada, HAT)).toBe(true);
  });

  it("tries a thing against each of a member's two proofs: one held, one worn", async () => {
    const r = made();
    r.cancelled.take(list([]));
    const ada = { identity: ADA, proofs: [proof(`37303:${MAKER}:a-coat`, ADA, "c"), proof(HAT, ADA, "a")] };
    expect(r.shown.shows(ada, HAT)).toBe(true);
  });

  it("is put away once its receipt is on the cancelled list, within the hour", async () => {
    const r = made({ lists: [list([mark("a")], T + 3600)] });
    r.cancelled.take(list([]));
    const ada = { identity: ADA, proofs: [proof(HAT, ADA, "a")] };
    expect(r.shown.shows(ada, HAT)).toBe(true);
    const before = r.told();
    r.at(T + 3600);
    expect(r.shown.shows(ada, HAT)).toBe(true);
    await settle();
    expect(r.told()).toBe(before + 1);
    expect(r.shown.shows(ada, HAT)).toBe(false);
  });

  it("is put away when its proof runs out, and the drawer is told then", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = made();
    r.cancelled.take(list([]));
    const ada = { identity: ADA, proofs: [proof(HAT, ADA, "a", T + 120)] };
    const before = r.told();
    expect(r.shown.shows(ada, HAT)).toBe(true);
    r.at(T + 120);
    vi.advanceTimersByTime(61_000);
    expect(r.told()).toBe(before + 1);
    expect(r.shown.shows(ada, HAT)).toBe(false);
  });
});
