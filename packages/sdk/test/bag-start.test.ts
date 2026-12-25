import { BAG_KIND, BAG_LIMITS, bagIn, finalizeEvent, getPublicKey, RELAY_LIST_KIND, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createBag, type BagHand } from "../src/bag.js";
import { forgetRelays } from "../src/relay-book.js";

/**
 * A first bag started with a client's starter things, in one note (`bag.start`): for BitPortal's guests, whose bags
 * BitLogin signs with no press, at three signatures a minute. The rule from the empty-Bag fault: it is written only
 * where there is surely none (enough relays answered, none had one, and the device keeps none), never over a bag
 * found anywhere, and never where the relays didn't answer. The relays are stand-ins, one by one.
 */
const KEY = sha256(utf8ToBytes("nswp sdk bag start test key"));
const MAKER = sha256(utf8ToBytes("nswp sdk bag start test maker"));
const me = getPublicKey(KEY);
const maker = getPublicKey(MAKER);
const STARTER = ["brass-lantern", "old-book", "dart-blaster", "lute", "map", "kite"].map((d) => `37303:${maker}:${d}`);
/** Their own relays, as their relay list says (NIP-65), and the place's usual ones. */
const OWN = ["wss://one.example", "wss://two.example", "wss://three.example", "wss://four.example", "wss://five.example", "wss://six.example"];
const USUAL = ["wss://usual-a.example", "wss://usual-b.example", "wss://usual-c.example"];
let T = 1_800_000_000_000;
const clock = () => (T += 1000);

/** Relays that each keep what they keep: `holding` has the visitor's old bag, `silent` never answers. */
const relays = (o: { holding?: string[]; silent?: string[] | "all" } = {}) => {
  const old = finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 - 1000, tags: [["d", "bag"], ["a", STARTER[0]!]], content: "" }, KEY);
  const list = finalizeEvent({ kind: RELAY_LIST_KIND, created_at: T / 1000 - 5000, tags: OWN.map((r) => ["r", r]), content: "" }, KEY);
  const silent = (r: string) => o.silent === "all" || (o.silent ?? []).includes(r);
  const net = {
    sent: [] as NostrEvent[],
    query: async (asked: string[], filter: Filter) => ({
      events: [
        // Their relay list is on the usual relays; their bag only where `holding` says.
        ...asked.filter((r) => !silent(r) && USUAL.includes(r) && filter.kinds?.includes(RELAY_LIST_KIND)).map(() => list),
        ...asked.filter((r) => !silent(r) && (o.holding ?? []).includes(r) && filter.kinds?.includes(BAG_KIND)).map(() => old),
      ],
      relays: Object.fromEntries(asked.map((r) => [r, silent(r) ? "timeout" : "eose"])),
    }),
    publish: async (to: string[], event: NostrEvent) => {
      net.sent.push(event);
      return { relays: Object.fromEntries(to.map((r) => [r, silent(r) ? "timeout" : "ok"])) };
    },
  };
  return net;
};
const memory = (kept?: NostrEvent) => {
  const m = new Map<string, string>(kept ? [[`nswp:bag:${me}`, JSON.stringify(kept)]] : []);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const hand = () => {
  const h = { signed: 0, ready: () => true, sign: async (bag: Parameters<BagHand["sign"]>[0]) => (h.signed++, finalizeEvent(bag, KEY)) };
  return h;
};
const set = (net: ReturnType<typeof relays>, storage = memory()) => {
  const h = hand();
  const bag = createBag({ me: () => me, hand: h, relays: USUAL, storage, now: clock, query: net.query, publish: net.publish });
  return { bag, h };
};

beforeEach(() => forgetRelays());

describe("starting a visitor's first bag", () => {
  it("writes all the starter things in one note, where there is surely none", async () => {
    const net = relays();
    const { bag, h } = set(net);
    const done = await bag.start(STARTER);
    expect(done).toEqual({ ok: true, said: "Your bag is started, with 6 things in it. Anyone can see what is in it." });
    expect(h.signed).toBe(1);
    const written = net.sent.filter((e) => e.kind === BAG_KIND);
    expect(new Set(written.map((e) => e.id)).size).toBe(1);
    expect(bagIn(written[0]!)).toEqual(STARTER);
    expect(bag.items()).toEqual(STARTER);
    // Asked again: it has one now, and nothing more is written.
    expect((await bag.start(STARTER)).why).toBe("already");
    expect(h.signed).toBe(1);
  });

  it("writes nothing where a bag is found on one of their relays of many", async () => {
    const net = relays({ holding: ["wss://five.example"] });
    const { bag, h } = set(net);
    const done = await bag.start(STARTER);
    expect(done.why).toBe("already");
    expect(h.signed).toBe(0);
    expect(net.sent.filter((e) => e.kind === BAG_KIND && e.created_at > T / 1000 - 500)).toEqual([]);
    expect(bag.items()).toEqual([STARTER[0]]);
  });

  it("writes nothing where the relays didn't answer", async () => {
    const net = relays({ silent: "all" });
    const { bag, h } = set(net);
    const done = await bag.start(STARTER);
    expect(done.why).toBe("unreachable");
    expect(h.signed).toBe(0);
    expect(net.sent).toEqual([]);
  });

  it("writes nothing on a partial answer: the usual relays answered, their own didn't", async () => {
    const net = relays({ silent: OWN });
    const { bag, h } = set(net);
    expect((await bag.start(STARTER)).why).toBe("unreachable");
    expect(h.signed).toBe(0);
    expect(net.sent.filter((e) => e.kind === BAG_KIND)).toEqual([]);
  });

  it("writes nothing where this device keeps a bag of theirs, whatever the relays say", async () => {
    const kept = finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 - 10, tags: [["d", "bag"], ["a", STARTER[1]!]], content: "" }, KEY);
    const net = relays();
    const { bag, h } = set(net, memory(kept));
    expect((await bag.start(STARTER)).why).toBe("already");
    expect(h.signed).toBe(0);
  });

  it("is one start when asked twice at once: the second finds the bag the first made", async () => {
    const net = relays();
    const { bag, h } = set(net);
    const [a, b] = await Promise.all([bag.start(STARTER), bag.start(STARTER)]);
    expect([a.ok, b.why]).toEqual([true, "already"]);
    expect(h.signed).toBe(1);
  });
});

describe("adding several things at once", () => {
  const [LANTERN, ...OTHERS] = STARTER as [string, ...string[]];
  const written = (net: ReturnType<typeof relays>) => net.sent.filter((e) => e.kind === BAG_KIND);

  it("puts in what is missing, in one note, and says how many, which were there and which are no items", async () => {
    const net = relays({ holding: [OWN[2]!] });
    const { bag, h } = set(net);
    const done = await bag.addAll([...STARTER, STARTER[1]!, "a lantern"]);
    expect(done).toEqual({ ok: true, said: "5 things added to your bag; 1 was in it already. Anyone can see what is in it.", added: OTHERS, had: [LANTERN], left: [{ item: "a lantern", why: "item" }] });
    expect(h.signed).toBe(1);
    // What was put back or sent is the old bag, or the one new note with everything in it.
    expect(new Set(written(net).filter((e) => bagIn(e).length > 1).map((e) => e.id)).size).toBe(1);
    expect(bag.items()).toEqual(STARTER);
    expect(await bag.addAll(STARTER)).toMatchObject({ ok: true, why: "already", added: [], had: STARTER });
    expect(h.signed).toBe(1);
  });

  it("starts from the newest bag there is, with everything another device put in it and the colours they chose", async () => {
    const net = relays();
    const older = finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 - 900, tags: [["d", "bag"], ["a", LANTERN]], content: "" }, KEY);
    const tint = ["tint", OTHERS[4]!, "body=#aabbcc"];
    const newer = finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 + 5000, tags: [["d", "bag"], ["a", LANTERN], ["a", OTHERS[4]!], tint], content: "" }, KEY);
    const query = net.query;
    net.query = async (asked, filter) => {
      const got = await query(asked, filter);
      return filter.kinds?.includes(BAG_KIND) ? { ...got, events: [...got.events, newer] } : got;
    };
    const { bag } = set(net, memory(older));
    expect(await bag.addAll([OTHERS[0]!, OTHERS[1]!])).toMatchObject({ ok: true, added: [OTHERS[0], OTHERS[1]] });
    const note = written(net).sort((a, b) => b.created_at - a.created_at)[0]!;
    expect(bagIn(note)).toEqual([LANTERN, OTHERS[4], OTHERS[0], OTHERS[1]]);
    expect(note.tags).toContainEqual(tint);
    expect(note.created_at).toBe(newer.created_at + 1);
  });

  it("writes nothing over a bag that couldn't be read, though this device keeps a copy", async () => {
    const kept = finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 - 900, tags: [["d", "bag"], ["a", LANTERN]], content: "" }, KEY);
    for (const storage of [memory(kept), memory()]) {
      const net = relays({ silent: "all" });
      const { bag, h } = set(net, storage);
      const done = await bag.addAll(OTHERS);
      expect(done).toMatchObject({ ok: false, why: "unreachable", said: "Your bag couldn't be read, so nothing was changed. Try again in a moment.", added: [] });
      expect(done.left).toEqual(OTHERS.map((item) => ({ item, why: "unreachable" })));
      expect(h.signed).toBe(0);
    }
  });

  it("is a first bag only where there is surely none", async () => {
    const { bag, h } = set(relays());
    expect(await bag.addAll(OTHERS)).toMatchObject({ ok: true, added: OTHERS, had: [], left: [] });
    expect([h.signed, bag.items()]).toEqual([1, OTHERS]);
  });

  it("says how much room there is before anything is signed, and adds none where they don't all fit", async () => {
    const things = (n: number, name: string) => Array.from({ length: n }, (_, i) => `37303:${maker}:${name}-${i}`);
    const full = (n: number) => memory(finalizeEvent({ kind: BAG_KIND, created_at: T / 1000 - 900, tags: [["d", "bag"], ...things(n, "had").map((i) => ["a", i])], content: "" }, KEY));
    const three = set(relays(), full(BAG_LIMITS.items - 3));
    expect(await three.bag.addAll(things(4, "new"))).toMatchObject({ ok: false, why: "full", room: 3, said: "Your bag has room for 3 more things, and these are 4. Nothing was added.", added: [] });
    expect(three.h.signed).toBe(0);
    // One of the four is in it already: the three that are missing fit.
    expect(await three.bag.addAll([...things(3, "new"), ...things(1, "had")])).toMatchObject({ ok: true, added: things(3, "new"), had: things(1, "had") });
    expect(three.bag.items()!.length).toBe(BAG_LIMITS.items);
    expect(await three.bag.addAll(things(1, "more"))).toMatchObject({ ok: false, why: "full", room: 0, said: "Your bag is full. Nothing was added." });
  });

  it("pressed twice at once, signs once", async () => {
    const { bag, h } = set(relays({ holding: [OWN[0]!] }));
    const [one, two] = await Promise.all([bag.addAll(OTHERS), bag.addAll(OTHERS)]);
    expect([one.added.length, two.why, h.signed]).toEqual([5, "already", 1]);
  });

  it("leaves the bag as it was where it isn't signed, or comes back as another", async () => {
    const net = relays({ holding: [OWN[0]!] });
    const { bag, h } = set(net);
    h.sign = async () => null as never;
    expect(await bag.addAll(OTHERS)).toMatchObject({ ok: false, why: "refused", added: [] });
    h.sign = async (b) => finalizeEvent({ ...b, tags: b.tags.slice(0, 3) }, KEY);
    expect(await bag.addAll(OTHERS)).toMatchObject({ ok: false, why: "refused", added: [] });
    expect(bag.items()).toEqual([LANTERN]);
  });
});
