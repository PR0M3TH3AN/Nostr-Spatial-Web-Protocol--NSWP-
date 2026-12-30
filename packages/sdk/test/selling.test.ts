// A paid thing, to a visitor (selling.ts; docs/plans/selling-a-paid-item-and-skin.md, step 1): free, not known yet,
// for sale, or theirs, worked out from the thing's own note and a receipt this kit checks itself, and bought on the
// sign-in address's own panel. And the Bag showing it so: the price and "Buy" where Hold or Wear would be, and nothing
// held or worn that isn't theirs. The thing's note and every receipt are signed by test keys; the selling service is a
// test one, passed in as believed.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildItem, cancelledMark, finalizeEvent, getPublicKey, saysForSale, SELLING_OPEN, type NostrEvent, type Receipt } from "@nswp/core";
import { ASK_AGAIN_MS, createSelling, LOOK_AGAIN_MS, NOT_LOOKED, SALE_WAITS, salePrice, type SellingSigner } from "../src/selling.js";
import { CHECKING_PAID, CLOSED_WORD_MS, NO_RECEIPT_YET } from "../src/pay-answer.js";
import type { BuyAnswer, HaveAnswer } from "../src/signer.js";
import { setShowsBought, showsBought } from "../src/shows-bought.js";
import { createCancelled } from "../src/cancelled.js";
import { forgetReceipts, keepReceipt, readKeptReceipt, RECEIPTS_KEPT } from "../src/receipts-kept.js";
import { arriveWith, resetSettings } from "../src/settings.js";
import { createItemStore } from "../src/item-store.js";
import { addBagControls } from "../src/bagging.js";
import type { Bag } from "../src/bag.js";
import type { Controls, UiAction } from "../src/ui/model.js";

// Nothing here reaches the network: the list of cancelled receipts can't be had, unless a test hands one in.
beforeEach(() => {
  vi.stubGlobal("fetch", async () => { throw new Error("no network in this test"); });
  vi.stubGlobal("WebSocket", class { constructor() { throw new Error("no network in this test"); } });
});

const key = (n: string) => sha256(utf8ToBytes(`nswp selling test ${n}`));
const MAKER_KEY = key("maker");
const SERVICE_KEY = key("service");
const MAKER = getPublicKey(MAKER_KEY);
const SERVICE = getPublicKey(SERVICE_KEY);
const PLATFORM = getPublicKey(key("platform"));
const ME = getPublicKey(key("me"));
const issuers = [{ name: "A test service", service: "https://unlock.test", pubkey: SERVICE }];
const HAT = `37303:${MAKER}:a-hat`;
const T = 1_800_000_000;

/** A hat's own note: the item's words, and, where `sold`, BitUnlock's binding tags selling it through a platform. */
const hatNote = (sold: boolean, more: string[][] = []): NostrEvent => {
  const words = buildItem({ d: "a-hat", title: "A hat", model: { url: "https://x.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.1, 0.2], behaviors: ["holdable", "wearable"], fits: ["head", "hand-right"], now: T })!;
  const sale = sold
    ? [["price", "1000", "SAT"], ["br:status", "active"], ["br:delivery", "seller-unlock-service-v1"], ["br:delivery-mode", "access"], ["br:unlock-service", "https://unlock.test"], ["br:unlock-service-pubkey", SERVICE], ["nswp:platform", PLATFORM], ["nswp:share", PLATFORM, "800", "platform"], ["nswp:share", MAKER, "9200", "maker"]]
    : [];
  return finalizeEvent({ ...words, tags: [...words.tags, ...sale, ...more] }, MAKER_KEY);
};
/** A receipt in BitUnlock's second form for the hat, as a test service signs one. */
const receiptFor = (holder: string, o: { thing?: string; until?: number } = {}): NostrEvent => {
  const fulfillmentId = `fulfillment_test_${holder.slice(0, 8)}`;
  const doc = {
    schemaVersion: 2, protocolVersion: "seller-unlock-service-v1", accessPolicy: o.until ? { kind: "term-v1", expiresAt: o.until } : "perpetual-v1", status: "active", acquired: "bought", paidBy: "ecash",
    holderPubkey: holder, tenantId: "tenant_test_000001", sellerPubkey: PLATFORM, makerPubkey: MAKER, platformTerms: "7".repeat(64), productCoordinate: o.thing ?? HAT,
    orderId: "order_test_0000000001", fulfillmentId, claimEpoch: 1, shareMarks: ["a".repeat(64)], issuedAt: T,
  };
  return finalizeEvent({ kind: 30078, created_at: T, tags: [["d", `bitunlock:entitlement:v2:${fulfillmentId}`]], content: JSON.stringify(doc) }, SERVICE_KEY);
};
/** A sign-in address standing in, answering from what it is given. */
const signerWith = (have: NostrEvent | null, buy: NostrEvent | null = null) => {
  const asked: string[] = [];
  const signer: SellingSigner = {
    have: async (l) => (asked.push(`have ${l}`), have ? ({ event: have } as Receipt & { event: NostrEvent }) : null),
    buy: async (l) => (asked.push(`buy ${l}`), buy ? ({ event: buy } as Receipt & { event: NostrEvent }) : null),
  };
  return { signer, asked };
};
const settle = () => new Promise((ok) => setTimeout(ok, 0));
/** A sign-in address that gives these answers in turn, the last of them from then on. */
const answers = (...given: ("unanswered" | "none" | "yours" | "fails")[]) => {
  let asked = 0;
  const haveAnswer = async () => {
    const is = given[Math.min(asked++, given.length - 1)]!;
    if (is === "fails") throw new Error("gone");
    return is === "yours" ? ({ is, event: receiptFor(ME), proof: null } as HaveAnswer) : ({ is } as HaveAnswer);
  };
  return { signer: { have: async () => null, haveAnswer, buy: async () => null } satisfies SellingSigner, asked: () => asked };
};

describe("a paid thing, to a visitor", () => {
  it("hands on the proof that came with their receipt, for the room, and nothing for a thing not theirs or free", async () => {
    const proof = `never.${"1".repeat(32)}.${"2".repeat(128)}`;
    const signer: SellingSigner = { have: async () => ({ event: receiptFor(ME), proof }) as Receipt & { event: NostrEvent; proof: string }, buy: async () => null };
    const selling = createSelling({ open: true, note: () => hatNote(true), signer: () => signer, me: () => ME, issuers, now: () => T + 10 });
    expect(selling.own(HAT)).toEqual({ proof: null });
    await settle();
    expect(selling.own(HAT)).toEqual({ proof });
    expect(selling.answer(HAT)).toMatchObject({ is: "yours", proof });
    const free = createSelling({ open: true, note: () => hatNote(false), signer: () => signer, me: () => ME, issuers });
    expect(free.own(HAT)).toBeNull();
    // While the kit sells nothing, one they have is still theirs, and shown to the room with its proof.
    const closed = createSelling({ note: () => hatNote(true), signer: () => signer, me: () => ME, issuers, now: () => T + 10 });
    expect(closed.own(HAT)).toEqual({ proof: null });
    await closed.settled(HAT);
    expect(closed.own(HAT)).toEqual({ proof });
  });

  it("is free where its note doesn't sell it, and nothing is asked", async () => {
    const s = signerWith(null);
    const selling = createSelling({ open: true, note: () => hatNote(false), signer: () => s.signer, me: () => ME, issuers, now: () => T + 10 });
    expect(selling.answer(HAT)).toEqual({ is: "free" });
    expect(s.asked).toEqual([]);
  });

  it("is not known until their sign-in address answers, then for sale or theirs, asked once", async () => {
    for (const [have, is] of [[null, "for-sale"], [receiptFor(ME), "yours"]] as const) {
      const s = signerWith(have);
      const selling = createSelling({ open: true, note: () => hatNote(true), signer: () => s.signer, me: () => ME, issuers, now: () => T + 10 });
      expect(selling.answer(HAT)).toMatchObject({ is: "not-known", thing: { name: "A hat", sats: 1000 } });
      await settle();
      expect(selling.answer(HAT).is).toBe(is);
      selling.answer(HAT);
      expect(s.asked).toEqual([`have ${HAT}`]);
    }
  });

  it("believes no receipt it hasn't checked: another holder's, another thing's, or one run out is not theirs", async () => {
    for (const have of [receiptFor(getPublicKey(key("someone else"))), receiptFor(ME, { thing: `37303:${MAKER}:another-hat` }), receiptFor(ME, { until: T + 5 })]) {
      const selling = createSelling({ open: true, note: () => hatNote(true), signer: () => signerWith(have).signer, me: () => ME, issuers, now: () => T + 10 });
      selling.answer(HAT);
      await settle();
      expect(selling.answer(HAT).is).toBe("for-sale");
    }
    // Signed by a service the kit doesn't believe: the kit as shipped believes BitUnlock alone.
    const shipped = createSelling({ open: true, note: () => hatNote(true), signer: () => signerWith(receiptFor(ME)).signer, me: () => ME, now: () => T + 10 });
    await shipped.settled(HAT);
    expect(shipped.answer(HAT)).toEqual({ is: "not-here", asking: false });
  });

  it("says until when a thing bought for a time is theirs", async () => {
    const selling = createSelling({ open: true, note: () => hatNote(true), signer: () => signerWith(receiptFor(ME, { until: T + 86_400 })).signer, me: () => ME, issuers, now: () => T + 10 });
    selling.answer(HAT);
    await settle();
    expect(selling.answer(HAT)).toMatchObject({ is: "yours", until: T + 86_400 });
  });

  it("is bought on the sign-in address's own panel, and is theirs only on a receipt it checked", async () => {
    const good = signerWith(null, receiptFor(ME));
    const selling = createSelling({ open: true, note: () => hatNote(true), signer: () => good.signer, me: () => ME, issuers, now: () => T + 10 });
    let told = 0;
    selling.onChange(() => void told++);
    expect(await selling.buy(HAT)).toEqual({ ok: true, said: "A hat is yours, in every world." });
    expect(selling.answer(HAT).is).toBe("yours");
    expect(told).toBeGreaterThan(0);
    const wrong = createSelling({ open: true, note: () => hatNote(true), signer: () => signerWith(null, receiptFor(getPublicKey(key("someone else")))).signer, me: () => ME, issuers, now: () => T + 10 });
    expect(await wrong.buy(HAT)).toMatchObject({ ok: false, said: expect.stringMatching(/^Paid, but the receipt isn't here yet\. Don't pay again/) });
    const guest = createSelling({ open: true, note: () => hatNote(true), signer: () => null, me: () => null, issuers });
    expect((await guest.buy(HAT)).said).toMatch(/^Sign in to buy it/);
    expect(await createSelling({ open: true, note: () => hatNote(false), signer: () => good.signer, me: () => ME, issuers }).buy(HAT)).toEqual({ ok: false, said: "That isn't for sale." });
  });

  describe("what is said of their money", () => {
    /** Selling to a visitor whose sign-in address answers a Buy so, and `have` with what `held` gives. */
    const selling = (answer: () => Promise<BuyAnswer>, held: () => NostrEvent | null = () => null) => {
      const asked: string[] = [];
      let me: string | null = ME;
      const signer: SellingSigner = {
        have: async (l) => (asked.push(`have ${l}`), held() ? ({ event: held()! } as Receipt & { event: NostrEvent }) : null),
        buy: async () => null,
        buyAnswer: async (l) => (asked.push(`buy ${l}`), answer()),
      };
      return { asked, leave: () => void (me = getPublicKey(key("another account"))), selling: createSelling({ open: true, note: () => hatNote(true), signer: () => signer, me: () => me, issuers, now: () => T + 10 }) };
    };
    const NOTHING = /nothing was charged/i;

    it("says nothing was charged only for a certain no", async () => {
      const s = selling(async () => ({ is: "declined" }));
      expect(await s.selling.buy(HAT)).toEqual({ ok: false, said: "Not bought: nothing was charged for A hat." });
    });

    it("says how to find out where nothing certain came back: a question that ran out, a fault, or a stand-in's plain no", async () => {
      const stand = signerWith(null).signer;
      const plain = createSelling({ open: true, note: () => hatNote(true), signer: () => stand, me: () => ME, issuers, now: () => T + 10 });
      for (const s of [selling(async () => ({ is: "unanswered" })).selling, selling(async () => Promise.reject(new Error("gone"))).selling, plain]) {
        const done = await s.buy(HAT);
        expect(done.said).toMatch(/^That didn't finish\. If you did pay, press Buy again/);
        expect(done.said).not.toMatch(NOTHING);
        // Not a promise about money this page can't make.
        expect(done.said).not.toMatch(/charges nothing more/);
      }
    });

    it("shows the sign-in address's own words, such as for a purchase paid in part", async () => {
      const words = "600 sats of this was paid, and the rest didn't go.";
      expect(await selling(async () => ({ is: "refused", words })).selling.buy(HAT)).toEqual({ ok: false, said: words });
    });

    it("asked too often: not paid, try again later; and nothing is noted as begun", async () => {
      const words = "Not paid. Your sats are still yours. Try again in a little while.";
      const answers: BuyAnswer[] = [{ is: "refused", why: "slow", words }, { is: "unconfirmed", order: null }, { is: "refused", why: "slow", words }];
      const s = selling(async () => answers.shift()!);
      s.selling.answer(HAT);
      await settle();
      expect(await s.selling.buy(HAT)).toEqual({ ok: false, said: words });
      expect(s.selling.answer(HAT)).not.toHaveProperty("unfinished");
      // Paid toward before: their sats aren't all still theirs, so only that nothing more went.
      await s.selling.buy(HAT);
      expect(await s.selling.buy(HAT)).toEqual({ ok: false, said: "Nothing more was paid for A hat. Try again in a little while." });
      expect(s.selling.answer(HAT)).toMatchObject({ is: "for-sale", unfinished: true });
      s.leave();
    });

    it("paid with no receipt: says so, looks for it by itself, and says when it came", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        let came: NostrEvent | null = null;
        const s = selling(async () => ({ is: "unconfirmed", order: "order_1" }), () => came);
        const done = await s.selling.buy(HAT);
        expect(done).toMatchObject({ ok: false, said: "Paid, but the receipt isn't here yet. Don't pay again: it is being looked for." });
        s.selling.answer(HAT);
        await vi.advanceTimersByTimeAsync(0);
        expect(s.selling.answer(HAT)).toMatchObject({ is: "for-sale", unfinished: true });
        await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS[0]!);
        came = receiptFor(ME);
        await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS[1]!);
        expect(await done.later).toBe("The receipt came: A hat is yours, in every world.");
        expect(s.selling.answer(HAT).is).toBe("yours");
        // It never pays or asks to: one Buy, theirs.
        expect(s.asked.filter((a) => a.startsWith("buy"))).toHaveLength(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it("its page closed with nothing said: not known, and the next Buy only looks for it before one can be asked again", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const s = selling(async () => ({ is: "unanswered", later: new Promise(() => {}) }));
        const meanwhile: string[] = [];
        s.selling.answer(HAT);
        const buying = s.selling.buy(HAT, (words) => meanwhile.push(words));
        await vi.advanceTimersByTimeAsync(0);
        expect(meanwhile).toEqual([CHECKING_PAID]);
        expect(s.selling.answer(HAT)).toMatchObject({ is: "for-sale", closed: "checking" });
        expect(await s.selling.buy(HAT)).toEqual({ ok: false, said: CHECKING_PAID });
        await vi.advanceTimersByTimeAsync(CLOSED_WORD_MS);
        const done = await buying;
        expect(done.said).toBe(`We don't know yet. If you pressed Pay, your 1,000 sats may have gone. If you didn't, nothing was paid. Press "Look again".`);
        expect(done.said).not.toMatch(NOTHING);
        s.selling.answer(HAT);
        await vi.advanceTimersByTimeAsync(0);
        expect(s.selling.answer(HAT)).toMatchObject({ is: "for-sale", closed: "unknown" });
        const buys = () => s.asked.filter((a) => a.startsWith("buy")).length;
        expect(await s.selling.buy(HAT)).toEqual({ ok: false, said: NO_RECEIPT_YET });
        expect(buys()).toBe(1);
        expect(s.selling.answer(HAT)).toMatchObject({ is: "for-sale", closed: "looked" });
        await Promise.all([s.selling.buy(HAT), vi.advanceTimersByTimeAsync(CLOSED_WORD_MS)]);
        expect(buys()).toBe(2);
        // Nothing found by itself either: nothing is said of it minutes later.
        const quiet = selling(async () => ({ is: "unanswered", later: new Promise(() => {}) }));
        const [closed] = await Promise.all([quiet.selling.buy(HAT), vi.advanceTimersByTimeAsync(CLOSED_WORD_MS)]);
        for (const ms of LOOK_AGAIN_MS) await vi.advanceTimersByTimeAsync(ms);
        expect(await closed.later).toBeNull();
        quiet.selling.answer(HAT);
        await vi.advanceTimersByTimeAsync(0);
        expect(quiet.selling.answer(HAT)).toMatchObject({ is: "for-sale", closed: "looked" });
      } finally {
        vi.useRealTimers();
      }
    });

    it("its page closed: a receipt found at a look, by itself or by what is heard after all, makes it theirs", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        for (const how of ["a press", "by itself", "heard"] as const) {
          let came: NostrEvent | null = null;
          let hear: (a: BuyAnswer) => void = () => {};
          const s = selling(async () => ({ is: "unanswered", later: new Promise((ok) => (hear = ok)) }), () => came);
          const [done] = await Promise.all([s.selling.buy(HAT), vi.advanceTimersByTimeAsync(CLOSED_WORD_MS)]);
          if (how === "heard") hear({ is: "bought", event: receiptFor(ME), delivery: null, proof: null } as unknown as BuyAnswer);
          else came = receiptFor(ME);
          if (how === "a press") expect(await s.selling.buy(HAT)).toEqual({ ok: true, said: "A hat is yours, in every world." });
          await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS[0]!);
          if (how !== "a press") expect(await done.later, how).toMatch(/A hat is yours, in every world\.$/);
          expect(s.selling.answer(HAT).is, how).toBe("yours");
          expect(s.asked.filter((a) => a.startsWith("buy")), how).toHaveLength(1);
        }
        let hear: (a: BuyAnswer) => void = () => {};
        const no = selling(async () => ({ is: "unanswered", later: new Promise((ok) => (hear = ok)) }));
        const buying = no.selling.buy(HAT);
        await vi.advanceTimersByTimeAsync(500);
        hear({ is: "declined" });
        expect(await buying).toEqual({ ok: false, said: "Not paid." });
        // Its word late, and a receipt they hold already.
        const late = selling(async () => ({ is: "unanswered", later: new Promise((ok) => (hear = ok)) }));
        const [done] = await Promise.all([late.selling.buy(HAT), vi.advanceTimersByTimeAsync(CLOSED_WORD_MS)]);
        hear({ is: "declined" });
        expect(await done.later).toBe("Not paid.");
        const held = selling(async () => ({ is: "unanswered", later: new Promise(() => {}) }), () => receiptFor(ME));
        expect((await Promise.all([held.selling.buy(HAT), vi.advanceTimersByTimeAsync(CLOSED_WORD_MS)]))[0]).toEqual({ ok: true, said: "A hat is yours, in every world." });
      } finally {
        vi.useRealTimers();
      }
    });

    it("its page closed where nobody ever said whether they have it: it says so, offers no Buy, and an unanswered look isn't a no", async () => {
      vi.useFakeTimers();
      try {
        let says: HaveAnswer = { is: "unanswered" };
        let buys = 0;
        const signer = { have: async () => null, haveAnswer: async () => says, buy: async () => null, buyAnswer: async (): Promise<BuyAnswer> => (buys++, { is: "unanswered", later: new Promise(() => {}) }) } as SellingSigner;
        const s = createSelling({ note: () => hatNote(true), signer: () => signer, me: () => ME, issuers, open: true, now: () => T + 10 });
        s.answer(HAT);
        await vi.advanceTimersByTimeAsync(10);
        expect(s.answer(HAT)).toMatchObject({ is: "not-known", waits: "again" });
        const buying = s.buy(HAT);
        await vi.advanceTimersByTimeAsync(10);
        expect(s.answer(HAT)).toMatchObject({ is: "for-sale", closed: "checking" });
        await vi.advanceTimersByTimeAsync(CLOSED_WORD_MS);
        const done = await buying;
        expect(s.answer(HAT)).toMatchObject({ is: "for-sale", closed: "unknown" });
        // Looked for by itself, each time with no answer; and at a press the same.
        await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS.reduce((a, b) => a + b, 0) + 1000);
        expect(await done.later).toBeNull();
        expect(s.answer(HAT)).toMatchObject({ is: "for-sale", closed: "unknown" });
        expect((await s.buy(HAT)).said).toBe(NOT_LOOKED);
        expect(s.answer(HAT)).toMatchObject({ is: "for-sale", closed: "unknown" });
        // Answered "none" at a press: looked for, and it may be bought again.
        says = { is: "none" };
        expect((await s.buy(HAT)).said).toBe(NO_RECEIPT_YET);
        expect([s.answer(HAT), buys]).toMatchObject([{ is: "for-sale", closed: "looked" }, 1]);
      } finally {
        vi.useRealTimers();
      }
    });

    it("its page closed: still checking while the receipt is looked for, however often the row is drawn, and no press buys", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        for (const how of ["yours", "not paid", "unknown", "another account"] as const) {
          let hear: (a: BuyAnswer) => void = () => {};
          let found: (e: NostrEvent | null) => void = () => {};
          let me = ME;
          let haves = 0;
          let buys = 0;
          const signer = {
            pubkey: ME,
            state: "unlocked",
            // The first is the row's own question, answered with none; the one after the closed page hangs.
            have: () => (haves++ === 0 ? Promise.resolve(null) : new Promise((ok) => (found = (e) => ok(e ? { event: e, proof: null } : null)))),
            buy: async () => null,
            buyAnswer: async () => (buys++, { is: "unanswered", later: new Promise((ok) => (hear = ok)) }),
          } as unknown as SellingSigner;
          const s = createSelling({ open: true, note: () => hatNote(true), signer: () => signer, me: () => me, issuers, now: () => T + 10 });
          s.answer(HAT);
          await vi.advanceTimersByTimeAsync(0);
          const buying = s.buy(HAT);
          const drawn: unknown[] = [];
          s.onChange(() => drawn.push(s.answer(HAT)));
          await vi.advanceTimersByTimeAsync(CLOSED_WORD_MS + 5000);
          expect(haves, how).toBe(2);
          expect(s.answer(HAT), how).toMatchObject({ is: "for-sale", closed: "checking" });
          expect(await s.buy(HAT), how).toEqual({ ok: false, said: CHECKING_PAID });
          if (how === "not paid") hear({ is: "declined" });
          if (how === "another account") me = getPublicKey(key("someone else"));
          await vi.advanceTimersByTimeAsync(0);
          found(how === "yours" ? receiptFor(ME) : null);
          const done = await buying;
          expect(done.said, how).toMatch({ yours: /is yours/, "not paid": /^Not paid\.$/, unknown: /^We don't know yet\./, "another account": /didn't|heard|know/i }[how]);
          me = ME;
          expect(s.answer(HAT), how).toMatchObject(how === "yours" ? { is: "yours" } : { is: "for-sale", ...(how === "not paid" ? {} : { closed: "unknown" }) });
          if (how === "not paid") expect(s.answer(HAT)).not.toHaveProperty("closed");
          // Nothing was ever drawn as for sale again before it was known how it ended.
          if (how === "yours" || how === "unknown") expect(drawn.filter((d) => (d as { is: string }).is === "for-sale" && !(d as { closed?: string }).closed), how).toEqual([]);
          expect(buys, how).toBe(1);
        }
      } finally {
        vi.useRealTimers();
      }
    });

    it("gives up the looking with what to do, and says nothing of it to another account or after a newer Buy", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const all = LOOK_AGAIN_MS.reduce((a, b) => a + b, 0);
        const s = selling(async () => ({ is: "unconfirmed", order: null }));
        const first = await s.selling.buy(HAT);
        const second = await s.selling.buy(HAT);
        await vi.advanceTimersByTimeAsync(all);
        expect(await first.later).toBeNull();
        expect(await second.later).toMatch(/^No receipt for A hat yet\. Press Buy again/);
        const third = await s.selling.buy(HAT);
        s.leave();
        await vi.advanceTimersByTimeAsync(all);
        expect(await third.later).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("a No to finishing something paid toward says nothing more was charged, never nothing", async () => {
      const answers: BuyAnswer[] = [{ is: "unconfirmed", order: null }, { is: "declined" }];
      const s = selling(async () => answers.shift()!);
      await s.selling.buy(HAT);
      const { said } = await s.selling.buy(HAT);
      expect(said).toMatch(/^Nothing more was charged for A hat\. Press Buy again when you want to finish it/);
    });
  });

  it("puts a price in words, with how long it lasts", () => {
    expect(salePrice({ sats: 1000, term: null })).toBe("1,000 sats");
    expect(salePrice({ sats: 1, term: 30 * 86_400 })).toBe("1 sat for 30 days");
  });
});

describe("the Bag and a paid thing", () => {
  const tab = async (have: NostrEvent | null, buy: NostrEvent | null = null, open = true, wears = false, note = hatNote(true), press = true, ready = () => true, from?: SellingSigner) => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t), signal: () => {} } as unknown as Controls;
    const bag = { items: () => [HAT], looking: () => null, load: async () => [HAT], canChange: () => true, canAdd: () => true, add: async () => ({ ok: true, said: "" }), remove: async () => ({ ok: true, said: "" }), start: async () => ({ ok: true, said: "" }), tints: () => ({}), setTints: () => {}, onChange: () => () => {} } as unknown as Bag;
    const items = createItemStore({ keep: null, relays: ["wss://relay.stand-in.test"], query: (async (relays: string[]) => ({ events: [note], relays: Object.fromEntries(relays.map((r) => [r, "eose"])) })) as never });
    await items.describe(HAT);
    const s = signerWith(have, buy);
    const selling = createSelling({ open, note: (t) => items.note(t), signer: () => (ready() ? (from ?? s.signer) : null), me: () => ME, issuers, now: () => T + 10 });
    let held = "";
    let wearingNow = "";
    const bagging = addBagControls(controls, { bag, items, selling, me: () => ME, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: `You are holding ${item}.` }), ...(wears ? { wearing: () => wearingNow, wear: async (item: string) => ((wearingNow = item), { ok: true, said: "On." }) } : {}) });
    bagging.refresh();
    await settle();
    bagging.refresh();
    const tile = [...actions.values()].find((a) => a.kind === "tile")!;
    if (press) tile.act?.();
    bagging.refresh();
    // Their sign-in address's answer comes back in a moment: the Bag is drawn again with it.
    await settle();
    bagging.refresh();
    return { actions, said, held: () => held, wearing: () => wearingNow, bagging };
  };
  const label = (a: UiAction | undefined) => (typeof a?.label === "function" ? (a.label as () => string)() : a?.label);

  it("shows one not theirs with its price and Buy, where Hold would be, and holds it nowhere", async () => {
    const t = await tab(null);
    const tile = [...t.actions.values()].find((a) => a.kind === "tile")!;
    expect(label(tile)).toBe("A hat: for sale, 1,000 sats");
    expect(label(t.actions.get("bag-buy"))).toBe("Buy A hat · 1,000 sats");
    expect(t.actions.has("bag-hold")).toBe(false);
    await t.bagging.press(HAT);
    expect(t.held()).toBe("");
    expect(t.said.at(-1)).toMatch(/^A hat is for sale, 1,000 sats\. Buy it to hold it or wear it/);
  });

  it("says where one of theirs is seen by them alone, with 'Show what I bought' off, and offers that row", async () => {
    setShowsBought(false);
    try {
      const theirs = await tab(receiptFor(ME));
      const tile = [...theirs.actions.values()].find((a) => a.kind === "tile")!;
      expect(label(tile)).toBe("A hat, in your hand, yours, only you see it");
      expect(label(theirs.actions.get("bag-yours"))).toBe('You have this. Only you see it held or worn: "Show what I bought" is off');
      expect(label(theirs.actions.get("bag-shows-bought"))).toBe("Show what I bought: off. Nobody sees me holding or wearing a paid thing");
      await theirs.actions.get("bag-shows-bought")!.act!();
      expect(showsBought()).toBe(true);
      theirs.bagging.refresh();
      expect(label([...theirs.actions.values()].find((a) => a.kind === "tile"))).toBe("A hat, in your hand, yours");
      expect(label(theirs.actions.get("bag-yours"))).toBe("You have this");
    } finally {
      setShowsBought(true);
    }
  });

  it("shows one theirs as 'You have this', held as any thing is; and after Buy, the same", async () => {
    const theirs = await tab(receiptFor(ME));
    expect(label(theirs.actions.get("bag-yours"))).toBe("You have this");
    expect(theirs.actions.has("bag-buy")).toBe(false);
    // The press on its tile waited for the answer, and held it.
    expect(theirs.held()).toBe(HAT);
    expect(theirs.actions.has("bag-away")).toBe(true);
    const buying = await tab(null, receiptFor(ME));
    await buying.actions.get("bag-buy")!.act!();
    expect(buying.said.at(-1)).toBe("A hat is yours, in every world.");
    buying.bagging.refresh();
    expect(buying.actions.has("bag-yours")).toBe(true);
    await buying.bagging.press(HAT);
    expect(buying.held()).toBe(HAT);
  });

  it("hands Your look a hat for sale with its price, wears it only once bought, and buys it through selling", async () => {
    const t = await tab(null, receiptFor(ME), true, true);
    expect(t.bagging.hats()).toEqual([{ item: HAT, title: "A hat", price: "1,000 sats" }]);
    expect((await t.bagging.wear(HAT)).ok).toBe(false);
    expect(t.wearing()).toBe("");
    expect(await t.bagging.buy(HAT)).toEqual({ ok: true, said: "A hat is yours, in every world." });
    expect(t.bagging.hats()).toEqual([{ item: HAT, title: "A hat", bought: true }]);
    expect((await t.bagging.wear(HAT)).ok).toBe(true);
    expect(t.wearing()).toBe(HAT);
  });

  /** The hat sold by rules this kit doesn't know: two shops, each with its rate, and a share for the word `platform`. */
  const newer = () => hatNote(false, [["price", "1000", "SAT"], ["br:status", "active"], ["nswp:platform", PLATFORM, "800"], ["nswp:platform", SERVICE, "800"], ["nswp:share", "platform", "800"], ["nswp:share", MAKER, "9200"]]);

  it("shows one it can't sell, and neither holds nor wears it: selling closed, or a sale it can't read", async () => {
    expect(SELLING_OPEN).toBe(false);
    for (const [open, note] of [[false, hatNote(true)], [false, newer()], [true, newer()]] as const) {
      const t = await tab(null, receiptFor(ME), open, true, note);
      expect(t.held() + t.wearing()).toBe("");
      expect(t.said.at(-1)).toBe("A hat is for sale, but not here. This world can't sell this yet.");
      expect(label([...t.actions.values()].find((a) => a.kind === "tile"))).toBe("A hat: for sale, not here yet");
      expect(label(t.actions.get("bag-not-sold-here"))).toBe("This world can't sell this yet.");
      for (const id of ["bag-buy", "bag-hold", "bag-wear", "bag-yours"]) expect(t.actions.has(id), id).toBe(false);
      expect(t.bagging.hats()).toEqual([{ item: HAT, title: "A hat", elsewhere: true }]);
      expect(await t.bagging.wear(HAT)).toMatchObject({ ok: false });
      expect(await t.bagging.buy(HAT)).toEqual({ ok: false, said: "This world can't sell this yet." });
      expect(t.wearing()).toBe("");
    }
  });

  it("lets someone who has it hold and wear it all the same", async () => {
    for (const [open, note] of [[false, hatNote(true)], [false, newer()], [true, newer()]] as const) {
      const t = await tab(receiptFor(ME), null, open, true, note, false);
      expect(label(t.actions.get("bag-yours"))).toBe(undefined);
      await t.bagging.press(HAT);
      t.bagging.refresh();
      expect(t.wearing()).toBe(HAT);
      expect(label(t.actions.get("bag-yours"))).toBe("You have this");
      expect(t.bagging.hats()).toEqual([{ item: HAT, title: "A hat", bought: true }]);
    }
  });

  it("is still in their hand as they arrive only where they have it, and waits for a sign-in address not ready yet", async () => {
    try {
      arriveWith({ holding: { item: HAT } });
      expect((await tab(null, null, false, false, newer(), false)).held()).toBe("");
      arriveWith({ holding: { item: HAT } });
      expect((await tab(receiptFor(ME), null, false, false, newer(), false)).held()).toBe(HAT);
      arriveWith({ holding: { item: HAT } });
      let ready = false;
      const late = await tab(receiptFor(ME), null, false, false, newer(), false, () => ready);
      expect(late.held()).toBe("");
      ready = true;
      late.bagging.refresh();
      await settle();
      await settle();
      expect(late.held()).toBe(HAT);
    } finally {
      resetSettings();
    }
  });

  it("puts what they arrived wearing back on their head once the answer comes, with no press of theirs", async () => {
    try {
      arriveWith({ wearing: { item: HAT } });
      const s = answers("unanswered", "yours");
      // Only the wait before it is asked again is handed over: the rest of the page runs as it does.
      let again: (() => void) | null = null;
      const real = globalThis.setTimeout;
      vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) => (ms === ASK_AGAIN_MS[0] ? ((again = fn), 0) : real(fn, ms))) as never);
      const t = await tab(null, null, false, true, hatNote(true), false, () => true, s.signer);
      expect(t.wearing()).toBe("");
      expect(t.bagging.hats()).toEqual([{ item: HAT, title: "A hat", elsewhere: true }]);
      expect(again).not.toBeNull();
      again!();
      await settle();
      // A page draws its Bag again when an answer changes (`onChange`).
      t.bagging.refresh();
      await settle();
      expect(t.wearing()).toBe(HAT);
      expect(t.said.at(-1)).toBe("A hat is still on your head.");
    } finally {
      vi.restoreAllMocks();
      resetSettings();
    }
  });

  it("is said where Hold or Wear would be, with Check again beside it, and Wear asks at once", async () => {
    const s = answers("unanswered", "unanswered", "yours");
    const t = await tab(null, null, false, true, hatNote(true), false, () => true, s.signer);
    await t.bagging.press(HAT);
    t.bagging.refresh();
    expect(t.said.at(-1)).toBe("Can't check right now whether this is yours. It tries again by itself.");
    expect(label(t.actions.get("bag-not-sold-here"))).toBe("Can't check right now whether this is yours. It tries again by itself.");
    expect(t.actions.has("bag-check-again")).toBe(true);
    expect((await t.bagging.wear(HAT)).ok).toBe(true);
    expect(t.wearing()).toBe(HAT);
  });

  it("holds a free thing as ever, and offers no row about bought things where they have none", async () => {
    const t = await tab(null, null, false, false, hatNote(false));
    expect(t.held()).toBe(HAT);
    expect(t.actions.has("bag-shows-bought")).toBe(false);
    expect((await tab(receiptFor(ME), null, false)).actions.has("bag-shows-bought")).toBe(true);
  });
});

describe("no answer to whether they have it", () => {
  const closed = (s: { signer: SellingSigner }, me: () => string | null = () => ME) => createSelling({ note: () => hatNote(true), signer: () => s.signer, me, issuers, now: () => T + 10 });

  it("is never taken for a no: it is asked again by itself, with growing gaps, until it is answered", async () => {
    vi.useFakeTimers();
    try {
      const s = answers("unanswered", "fails", "yours");
      const selling = closed(s);
      let told = 0;
      selling.onChange(() => told++);
      expect(await selling.settled(HAT)).toBe(false);
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "again" });
      // Asked for again and again by a page that draws: nothing more is asked before its time.
      for (let i = 0; i < 20; i++) expect(await selling.settled(HAT)).toBe(false);
      expect(s.asked()).toBe(1);
      await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS[0]!);
      expect(s.asked()).toBe(2);
      expect(selling.answer(HAT)).toMatchObject({ waits: "again" });
      await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS[1]!);
      expect(selling.answer(HAT)).toMatchObject({ is: "yours" });
      expect(await selling.settled(HAT)).toBe(true);
      expect(told).toBe(3);
      await vi.advanceTimersByTimeAsync(1_000_000);
      expect(s.asked()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes on for as long as the page is open, with the longest gap; a press asks at once, and nothing goes on for another account", async () => {
    vi.useFakeTimers();
    try {
      const s = answers("unanswered");
      let me = ME;
      const selling = closed(s, () => me);
      await selling.settled(HAT);
      const gaps = ASK_AGAIN_MS.reduce((a, b) => a + b, 0);
      await vi.advanceTimersByTimeAsync(gaps + 3 * ASK_AGAIN_MS.at(-1)!);
      expect(s.asked()).toBe(1 + ASK_AGAIN_MS.length + 3);
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "again" });
      await selling.settled(HAT, true);
      expect(s.asked()).toBe(2 + ASK_AGAIN_MS.length + 3);
      const other = answers("unanswered");
      const theirs = closed(other, () => me);
      await theirs.settled(HAT);
      me = MAKER;
      await vi.advanceTimersByTimeAsync(1_000_000);
      expect(other.asked()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("somebody known, with nobody to ask yet: the same words, and asked by itself once there is", async () => {
    vi.useFakeTimers();
    try {
      const s = answers("yours");
      let there = false;
      const selling = createSelling({ note: () => hatNote(true), signer: () => (there ? s.signer : null), me: () => ME, issuers, storage: null, now: () => T + 10 });
      expect(await selling.settled(HAT)).toBe(false);
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "again" });
      there = true;
      await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS[0]!);
      expect(selling.answer(HAT).is).toBe("yours");
    } finally {
      vi.useRealTimers();
    }
  });

  it("tells nobody to sign in because nothing was heard: it asks who is there by itself, until that is known", async () => {
    vi.useFakeTimers();
    try {
      const s = answers("yours");
      let heard = false;
      let me: string | null = null;
      let asked = 0;
      const told = new Set<() => void>();
      const who = { heard: () => heard, ask: () => void asked++, onChange: (fn: () => void) => (told.add(fn), () => void told.delete(fn)) };
      const make = () => createSelling({ note: () => hatNote(true), signer: () => (me ? s.signer : null), me: () => me, who, issuers, storage: null, now: () => T + 10 });
      const selling = make();
      let drawn = 0;
      selling.onChange(() => drawn++);
      // Just come: it is being asked, and nothing is wrong yet.
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: true });
      expect(await selling.settled(HAT)).toBe(false);
      expect(asked).toBe(0);
      await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS[0]! - 1);
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: true });
      await vi.advanceTimersByTimeAsync(1);
      expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "again" });
      await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS[1]!);
      expect(asked).toBe(2);
      await selling.settled(HAT, true); // "Check again"
      expect(asked).toBe(3);
      heard = true;
      me = ME;
      for (const fn of [...told]) fn();
      expect(drawn).toBe(2); // as it was silent, and as it was heard
      await selling.settled(HAT);
      expect(selling.answer(HAT).is).toBe("yours");
      await vi.advanceTimersByTimeAsync(1_000_000);
      expect(asked).toBe(3);
      // Heard, and nobody is signed in: then, and only then, to sign in.
      me = null;
      expect(make().answer(HAT)).toMatchObject({ waits: "sign-in" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks again after a no as well, where they press for it", async () => {
    const s = answers("none", "yours");
    const selling = closed(s);
    await selling.settled(HAT);
    await selling.settled(HAT);
    expect(selling.answer(HAT)).toEqual({ is: "not-here", asking: false });
    expect(s.asked()).toBe(1);
    await selling.settled(HAT, true);
    expect(selling.answer(HAT).is).toBe("yours");
  });

  it("says to sign in where nobody is", () => {
    const guest = createSelling({ note: () => hatNote(true), signer: () => null, me: () => null, issuers });
    expect(guest.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "sign-in" });
    expect(SALE_WAITS["sign-in"]).toBe("This is for sale. Sign in if you have it already.");
  });
});

describe("what says a thing is for sale", () => {
  it("is any word of a sale on its note, read or not, and never anything else", () => {
    for (const tag of [["price", "1000", "SAT"], ["price", "12", "EUR"], ["price"], ["nswp:platform", "x", "800", "y"], ["nswp:share", "platform", "800"], ["nswp:term", "soon"], ["br:status", "sold-out"], ["br:something-new"]])
      expect(saysForSale(hatNote(false, [tag])), tag.join(" ")).toBe(true);
    for (const tag of [["price", "0", "SAT"], ["price", "0.00"], ["status", "active"], ["nswp:for", "x"], ["t", "price"]]) expect(saysForSale(hatNote(false, [tag])), tag.join(" ")).toBe(false);
    for (const odd of [null, undefined, {}, { tags: "price" }, { tags: [null, 3, []] }]) expect(saysForSale(odd)).toBe(false);
  });
});

describe("selling, closed", () => {
  it("buys nothing, and says it isn't sold here; a guest is asked nothing and has nothing", async () => {
    const s = signerWith(null, receiptFor(ME));
    const closed = createSelling({ note: () => hatNote(true), signer: () => s.signer, me: () => ME, issuers, now: () => T + 10 });
    expect(closed.answer(HAT)).toEqual({ is: "not-here", asking: true });
    expect(await closed.settled(HAT)).toBe(true);
    expect(closed.answer(HAT)).toEqual({ is: "not-here", asking: false });
    expect(await closed.buy(HAT)).toEqual({ ok: false, said: "This world can't sell this yet." });
    expect(s.asked).toEqual([`have ${HAT}`]);
    const guest = createSelling({ note: () => hatNote(true), signer: () => null, me: () => null, issuers });
    expect(await guest.settled(HAT)).toBe(false);
    expect(guest.answer(HAT)).toEqual({ is: "not-here", asking: false, waits: "sign-in" });
  });
});

describe("a bought thing stays in their hand when nobody answers", () => {
  const OTHER = getPublicKey(key("the next person"));
  const device = () => {
    const held = new Map<string, string>();
    return { held, getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) };
  };
  type Device = ReturnType<typeof device>;
  const visit = (storage: Device, signer: SellingSigner | null, o: { me?: string | null; at?: number; cancelled?: ReturnType<typeof createCancelled>; open?: boolean } = {}) =>
    createSelling({ open: o.open ?? true, note: () => hatNote(true), signer: () => signer, me: () => (o.me === undefined ? ME : o.me), issuers, storage, now: () => o.at ?? T + 10, ...(o.cancelled ? { cancelled: o.cancelled } : {}) });
  /** A first visit on which it was answered: theirs, and kept. */
  const bought = async (o: { until?: number; proof?: string } = {}): Promise<Device> => {
    const storage = device();
    const s = visit(storage, { have: async () => ({ event: receiptFor(ME, o), proof: o.proof ?? null }) as Receipt & { event: NostrEvent; proof: string | null }, buy: async () => null });
    await s.settled(HAT);
    expect(s.answer(HAT).is).toBe("yours");
    return storage;
  };

  it("is theirs at once on the next visit: with no answer, a none, a signer that isn't there, or one that fails", async () => {
    const silent: SellingSigner = { have: () => new Promise(() => {}), haveAnswer: () => new Promise(() => {}), buy: async () => null };
    const proof = `never.${"1".repeat(32)}.${"2".repeat(128)}`;
    for (const [how, signer] of [["never answers", silent], ["none", answers("none").signer], ["unanswered", answers("unanswered").signer], ["fails", answers("fails").signer], ["not there", null]] as const) {
      const storage = await bought({ proof });
      for (const open of [true, false]) {
        const s = visit(storage, signer, { open });
        // Never "couldn't check", not for one look: before any answer, at it, and after.
        expect(s.answer(HAT), how).toMatchObject({ is: "yours", until: null, proof });
        expect(await s.settled(HAT, true), how).toBe(true);
        await settle();
        expect(s.answer(HAT), how).toMatchObject({ is: "yours", proof });
        expect(s.own(HAT), how).toEqual({ proof });
      }
      expect(storage.held.has(RECEIPTS_KEPT.key), how).toBe(true);
    }
  });

  it("is kept from a purchase too", async () => {
    const storage = device();
    const s = visit(storage, signerWith(null, receiptFor(ME)).signer);
    await s.settled(HAT);
    expect(storage.held.size).toBe(0);
    expect((await s.buy(HAT)).ok).toBe(true);
    expect(visit(storage, null).answer(HAT).is).toBe("yours");
  });

  it("is never another person's, and goes as they sign out or somebody else signs in", async () => {
    const storage = await bought();
    expect(visit(storage, null, { me: OTHER }).answer(HAT)).toMatchObject({ is: "not-known" });
    expect(visit(storage, null, { me: null }).answer(HAT)).toMatchObject({ is: "not-known", waits: "sign-in" });
    forgetReceipts(ME, storage); // still them: it stays
    expect(visit(storage, null).answer(HAT).is).toBe("yours");
    forgetReceipts(null, storage);
    expect(storage.held.size).toBe(0);
    expect(visit(storage, null).answer(HAT).is).toBe("not-known");
    const again = await bought();
    forgetReceipts(OTHER, again);
    expect(again.held.size).toBe(0);
  });

  it("checks what it reads as if it had just come: words changed on the device, or another's receipt, are not theirs", async () => {
    const storage = await bought({ until: T + 100 });
    const text = storage.held.get(RECEIPTS_KEPT.key)!;
    const longer = JSON.parse(text) as { me: string; things: [string, NostrEvent, null][] };
    longer.things[0]![1].content = longer.things[0]![1].content.replace(String(T + 100), String(T + 100_000));
    const others = { me: ME, things: [[HAT, receiptFor(OTHER), null]] };
    for (const put of [JSON.stringify(longer), JSON.stringify(others), "{", "null", JSON.stringify({ me: ME, things: [null, [HAT], [HAT, 5, null]] }), "x".repeat(RECEIPTS_KEPT.chars + 1)]) {
      storage.held.set(RECEIPTS_KEPT.key, put);
      expect(visit(storage, null).answer(HAT).is, put.slice(0, 40)).toBe("not-known");
    }
  });

  it("ends on its last day, and when the service says it was taken back, both without an answer from anyone else", async () => {
    const storage = await bought({ until: T + 100 });
    expect(visit(storage, null, { at: T + 99 }).answer(HAT)).toMatchObject({ is: "yours", until: T + 100 });
    expect(visit(storage, null, { at: T + 100 }).answer(HAT).is).toBe("not-known");

    const mark = cancelledMark(`fulfillment_test_${ME.slice(0, 8)}`);
    const list = finalizeEvent({ kind: 30078, created_at: T, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: T, validUntil: T + 86_400, cancelled: [[mark]] }) }, SERVICE_KEY);
    const kept = await bought();
    const s = visit(kept, null, { cancelled: createCancelled({ issuers, now: () => T + 10, source: async () => list }) });
    let told = 0;
    s.onChange(() => told++);
    expect(s.answer(HAT).is).toBe("yours"); // the list is only being fetched
    await settle();
    expect(told).toBeGreaterThan(0);
    expect(s.answer(HAT).is).toBe("not-known");
    expect(kept.held.size).toBe(0);
    // Gone for the next visit too, where that list can't be had.
    expect(visit(kept, null).answer(HAT).is).toBe("not-known");
  });

  it("a tab that still holds a cancelled receipt leaves the newer one another tab kept", async () => {
    const list = finalizeEvent({ kind: 30078, created_at: T, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: T, validUntil: T + 86_400, cancelled: [[cancelledMark(`fulfillment_test_${ME.slice(0, 8)}`)]] }) }, SERVICE_KEY);
    const storage = await bought();
    const cancelled = createCancelled({ issuers, now: () => T + 10, source: async () => null, storage: null });
    const old = visit(storage, null, { cancelled });
    expect(old.answer(HAT).is).toBe("yours");
    // Bought again in another tab: another receipt, for the same thing.
    const newer = { ...receiptFor(ME), id: "f".repeat(64) };
    keepReceipt(ME, HAT, { event: newer, proof: null }, storage);
    cancelled.take(list);
    expect(old.answer(HAT).is).toBe("not-known");
    expect(readKeptReceipt(ME, HAT, storage)?.event.id).toBe(newer.id);
  });

  it("counts again once it was given back: with the page open, and on the next visit", async () => {
    const mark = cancelledMark(`fulfillment_test_${ME.slice(0, 8)}`);
    const list = (cancelled: string[][], at: number) => finalizeEvent({ kind: 30078, created_at: at, tags: [["d", "bitunlock:cancelled:v1"]], content: JSON.stringify({ v: 1, issuedAt: at, validUntil: T + 86_400, cancelled }) }, SERVICE_KEY);
    const lists = () => createCancelled({ issuers, now: () => T + 10, source: async () => null, storage: null });
    const kept = await bought();
    const cancelled = lists();
    const s = visit(kept, null, { cancelled });
    cancelled.take(list([[mark]], T));
    expect(s.answer(HAT).is).toBe("not-known");
    expect(kept.held.size).toBe(0);
    cancelled.take(list([], T + 5));
    expect(s.answer(HAT).is).toBe("yours");
    expect(kept.held.size).toBe(1);

    // Closed on one visit, given back before the next: that device kept nothing, and nothing that says "never again".
    const empty = await bought();
    const closed = lists();
    closed.take(list([[mark]], T));
    expect(visit(empty, null, { cancelled: closed }).answer(HAT).is).toBe("not-known");
    expect(empty.held.size).toBe(0);
    const later = lists();
    later.take(list([], T + 5));
    const next = visit(empty, answers("yours").signer, { cancelled: later });
    await next.settled(HAT);
    expect(next.answer(HAT).is).toBe("yours");
    expect(empty.held.size).toBe(1);
  });

  it("goes on where the device keeps nothing, or refuses to", async () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} };
    for (const storage of [null, full]) {
      const s = createSelling({ open: true, note: () => hatNote(true), signer: () => signerWith(receiptFor(ME)).signer, me: () => ME, issuers, storage, now: () => T + 10 });
      await s.settled(HAT);
      expect(s.answer(HAT).is).toBe("yours");
    }
  });
});
