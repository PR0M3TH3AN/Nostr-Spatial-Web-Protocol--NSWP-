// A paid thing, to a visitor (selling.ts; docs/plans/selling-a-paid-item-and-skin.md, step 1): free, not known yet,
// for sale, or theirs, worked out from the thing's own note and a receipt this kit checks itself, and bought on the
// sign-in address's own panel. And the Bag showing it so: the price and "Buy" where Hold or Wear would be, and nothing
// held or worn that isn't theirs. The thing's note and every receipt are signed by test keys; the selling service is a
// test one, passed in as believed.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it, vi } from "vitest";
import { buildItem, finalizeEvent, getPublicKey, SELLING_OPEN, type NostrEvent, type Receipt } from "@nswp/core";
import { createSelling, LOOK_AGAIN_MS, salePrice, type SellingSigner } from "../src/selling.js";
import { CHECKING_PAID, CLOSED_WORD_MS, NO_RECEIPT_YET } from "../src/pay-answer.js";
import type { BuyAnswer } from "../src/signer.js";
import { setShowsBought, showsBought } from "../src/shows-bought.js";
import { createItemStore } from "../src/item-store.js";
import { addBagControls } from "../src/bagging.js";
import type { Bag } from "../src/bag.js";
import type { Controls, UiAction } from "../src/ui/model.js";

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
    const closed = createSelling({ note: () => hatNote(true), signer: () => signer, me: () => ME, issuers });
    expect(closed.own(HAT)).toBeNull();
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
    expect(shipped.answer(HAT)).toEqual({ is: "free" });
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
  const tab = async (have: NostrEvent | null, buy: NostrEvent | null = null, open = true, wears = false) => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t) } as unknown as Controls;
    const bag = { items: () => [HAT], looking: () => null, load: async () => [HAT], canChange: () => true, canAdd: () => true, add: async () => ({ ok: true, said: "" }), remove: async () => ({ ok: true, said: "" }), start: async () => ({ ok: true, said: "" }), tints: () => ({}), setTints: () => {}, onChange: () => () => {} } as unknown as Bag;
    const note = hatNote(true);
    const items = createItemStore({ keep: null, relays: ["wss://relay.stand-in.test"], query: (async (relays: string[]) => ({ events: [note], relays: Object.fromEntries(relays.map((r) => [r, "eose"])) })) as never });
    await items.describe(HAT);
    const s = signerWith(have, buy);
    const selling = createSelling({ open, note: (t) => items.note(t), signer: () => s.signer, me: () => ME, issuers, now: () => T + 10 });
    let held = "";
    let wearingNow = "";
    const bagging = addBagControls(controls, { bag, items, selling, me: () => ME, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: `You are holding ${item}.` }), ...(wears ? { wearing: () => wearingNow, wear: async (item: string) => ((wearingNow = item), { ok: true, said: "On." }) } : {}) });
    bagging.refresh();
    await settle();
    bagging.refresh();
    const tile = [...actions.values()].find((a) => a.kind === "tile")!;
    tile.act?.();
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
      expect(label(tile)).toBe("A hat, yours, only you see it");
      expect(label(theirs.actions.get("bag-yours"))).toBe('You have this. Only you see it held or worn: "Show what I bought" is off');
      expect(label(theirs.actions.get("bag-shows-bought"))).toBe("Show what I bought: off. Nobody sees me holding or wearing a paid thing");
      await theirs.actions.get("bag-shows-bought")!.act!();
      expect(showsBought()).toBe(true);
      theirs.bagging.refresh();
      expect(label([...theirs.actions.values()].find((a) => a.kind === "tile"))).toBe("A hat, yours");
      expect(label(theirs.actions.get("bag-yours"))).toBe("You have this");
    } finally {
      setShowsBought(true);
    }
  });

  it("shows one theirs as 'You have this', held as any thing is; and after Buy, the same", async () => {
    const theirs = await tab(receiptFor(ME));
    expect(label(theirs.actions.get("bag-yours"))).toBe("You have this");
    expect(theirs.actions.has("bag-buy")).toBe(false);
    expect(theirs.actions.has("bag-hold")).toBe(true);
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

  it("with selling closed (the kit's SELLING_OPEN, false), shows a thing for sale as any thing: no price, no Buy, held", async () => {
    expect(SELLING_OPEN).toBe(false);
    // The tab presses the hat's tile, as a visitor would: closed, that holds it at once, as any thing.
    const t = await tab(null, receiptFor(ME), false);
    expect(t.held()).toBe(HAT);
    const tile = [...t.actions.values()].find((a) => a.kind === "tile")!;
    expect(label(tile)).toBe("A hat, in your hand");
    expect(t.actions.has("bag-buy")).toBe(false);
    expect(t.actions.has("bag-yours")).toBe(false);
  });
});

describe("selling, closed", () => {
  it("is closed unless opened: every thing free, nothing asked of the sign-in address, nothing bought", async () => {
    const s = signerWith(receiptFor(ME), receiptFor(ME));
    const closed = createSelling({ note: () => hatNote(true), signer: () => s.signer, me: () => ME, issuers, now: () => T + 10 });
    expect(closed.answer(HAT)).toEqual({ is: "free" });
    expect(await closed.buy(HAT)).toEqual({ ok: false, said: "That isn't for sale." });
    expect(s.asked).toEqual([]);
  });
});
