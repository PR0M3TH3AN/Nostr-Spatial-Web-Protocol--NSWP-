// A world with no client putting one thing it offers in its visitor's bag (bag.ts `addOne`, bagging.ts `bagIt`,
// bag-add.ts `offerItemFor`; BitLogin's `bagAdd`, its docs/bag-add.md). The signer and the relays are stand-ins.
import { BAG_KIND, finalizeEvent, getPublicKey, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it } from "vitest";
import { ADD_REFUSED, createBag } from "../src/bag.js";
import { offerItemFor } from "../src/bag-add.js";
import { addBagControls } from "../src/bagging.js";
import { forgetRelays } from "../src/relay-book.js";
import type { BagAdded } from "../src/signer.js";
import { createControls, type Controls, type UiAction } from "../src/ui/model.js";

const KEY = sha256(utf8ToBytes("nswp sdk bag-add test key"));
const me = getPublicKey(KEY);
const maker = "a".repeat(64);
const BLASTER = `37303:${maker}:dart-blaster`;
const LANTERN = `37303:${maker}:brass-lantern`;
let T = 1_800_000_000_000;
const clock = () => (T += 1000);
const bagEvent = (items: string[], at = T / 1000 - 100) => finalizeEvent({ kind: BAG_KIND, created_at: at, tags: [["d", "bag"], ...items.map((i) => ["a", i])], content: "" }, KEY);
const relays = () => {
  const net = {
    kept: [] as NostrEvent[],
    query: async (asked: string[], filter: Filter) => ({
      events: net.kept.filter((e) => (!filter.kinds || filter.kinds.includes(e.kind)) && (!filter.authors || filter.authors.includes(e.pubkey))),
      relays: Object.fromEntries(asked.map((r) => [r, "eose"])),
    }),
    publish: async (to: string[], event: NostrEvent) => (net.kept.push(event), { relays: Object.fromEntries(to.map((r) => [r, "ok"])) }),
  };
  return net;
};
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
/** A signer stood in as BitLogin answers: the newest bag with the item put last, or a refusal. */
const signer = (o: { refuse?: BagAdded } = {}) => {
  const asked: { item: string; bag: NostrEvent | null }[] = [];
  const addOne = async (item: string, bag: NostrEvent | null): Promise<BagAdded> => {
    asked.push({ item, bag });
    if (o.refuse) return o.refuse;
    const had = (bag?.tags ?? []).some((t) => t[0] === "a" && t[1] === item);
    const items = [...(bag?.tags ?? []).filter((t) => t[0] === "a").map((t) => t[1]!), ...(had ? [] : [item])];
    return { event: had && bag ? bag : bagEvent(items, T / 1000), had };
  };
  return { asked, addOne };
};
const set = (o: { had?: NostrEvent; refuse?: BagAdded; may?: () => boolean } = {}) => {
  const net = relays();
  if (o.had) net.kept.push(o.had);
  const s = signer(o.refuse ? { refuse: o.refuse } : {});
  const bag = createBag({ me: () => me, addOne: s.addOne, ...(o.may ? { mayAdd: o.may } : {}), relays: ["wss://one.example", "wss://two.example"], storage: memory(), now: clock, query: net.query, publish: net.publish });
  return { bag, net, s };
};

beforeEach(() => forgetRelays());

describe("a world adding one thing it offers", () => {
  it("adds through the signer, handing over the bag it found; keeps and publishes what came back", async () => {
    const had = bagEvent([LANTERN]);
    const { bag, net, s } = set({ had });
    expect(bag.canAdd()).toBe(true);
    // Never a removal, never colours: changing it stays the client's.
    expect(bag.canChange()).toBe(false);
    const done = await bag.add(BLASTER, "Dart blaster");
    expect(done).toMatchObject({ ok: true });
    expect(done.said).toContain("Dart blaster is in your bag");
    expect(s.asked).toEqual([{ item: BLASTER, bag: had }]);
    expect(bag.items()).toEqual([LANTERN, BLASTER]);
    expect(net.kept.at(-1)!.tags.filter((t) => t[0] === "a").map((t) => t[1])).toEqual([LANTERN, BLASTER]);
    // Taking one out is not a world's to do.
    expect((await bag.remove(LANTERN, "Lantern")).why).toBe("read-only");
  });

  it("says plainly when it was there already, and each of the signer's reasons not to", async () => {
    const { bag } = set({ had: bagEvent([BLASTER]) });
    expect(await bag.add(BLASTER, "Dart blaster")).toMatchObject({ ok: true, why: "already", said: "Dart blaster is already in your bag." });
    for (const why of ["item", "unread", "full", "slow"] as const) {
      const refused = set({ refuse: { refused: why } });
      expect((await refused.bag.add(BLASTER)).said).toBe(ADD_REFUSED[why]);
    }
    expect(ADD_REFUSED).toEqual({ item: "This can't be added.", unread: "Your bag couldn't be read. Try again.", full: "Your bag is full.", slow: "Try again later." });
    const plain = set({ refuse: { refused: null } });
    expect(await plain.bag.add(BLASTER)).toMatchObject({ ok: false, said: "It wasn't put in your bag. Your bag is as it was." });
  });

  it("isn't used while a client above writes the bag (`mayAdd`)", async () => {
    let under = true;
    const { bag, s } = set({ may: () => !under });
    expect(bag.canAdd()).toBe(false);
    expect((await bag.add(BLASTER)).why).toBe("read-only");
    expect(s.asked).toEqual([]);
    under = false;
    expect(bag.canAdd()).toBe(true);
  });
});

describe("one press on a thing offered", () => {
  const menu = () => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t), signal: () => {} } as unknown as Controls;
    return { controls, said };
  };
  const tab = (allowed: () => boolean) => {
    const { bag, s } = set({ had: bagEvent([LANTERN]) });
    const m = menu();
    let held = "";
    let then: (() => void) | null = null;
    const thing = (id: string) => ({ id, title: "Dart blaster", tints: [] });
    const items = { known: (id: string) => thing(id), describe: async (id: string) => thing(id) } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, {
      bag,
      items,
      me: () => me,
      rule: () => "allowed",
      holding: () => held,
      hold: async (item) => ((held = item), { ok: true, said: item ? "Held." : "Put away." }),
      offered: () => [BLASTER],
      allowed,
      ask: (go) => ((then = go), "This world needs your say before it can put things it offers in your bag: once."),
    });
    return { bag, s, m, bagging, held: () => held, answer: () => then?.() };
  };

  it("a guest (or an account that let it): held and in the bag in the same press", async () => {
    const t = tab(() => true);
    await t.bag.load();
    await t.bagging.press(BLASTER);
    expect(t.held()).toBe(BLASTER);
    expect(t.s.asked.map((a) => a.item)).toEqual([BLASTER]);
    expect(t.m.said.at(-1)).toMatch(/^Held\. Dart blaster is in your bag\. Anyone can see what is in it\./);
  });

  it("an account asked once: held at once, and put in the bag when they say yes", async () => {
    let allowed = false;
    const t = tab(() => allowed);
    await t.bag.load();
    await t.bagging.press(BLASTER);
    expect(t.held()).toBe(BLASTER);
    expect(t.s.asked).toEqual([]);
    expect(t.m.said.join(" ")).toContain("needs your say");
    allowed = true;
    t.answer();
    await new Promise((ok) => setTimeout(ok, 20));
    expect(t.s.asked.map((a) => a.item)).toEqual([BLASTER]);
    expect(t.bag.items()).toEqual([LANTERN, BLASTER]);
  });
});

describe("kit.offerItem", () => {
  it("names a thing in the world as one offered: a click on it is that one press; anything not offered is refused, with one line", () => {
    const controls = createControls({ title: "The Range" });
    const pressed: string[] = [];
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (line: string) => void warned.push(line);
    try {
      const offerItem = offerItemFor(controls, { offered: () => [BLASTER], press: async (item) => void pressed.push(item) });
      const stand = { name: "blaster-stand" };
      expect(offerItem(stand, BLASTER)).toBe(true);
      controls.meanOn("take", stand);
      expect(pressed).toEqual([BLASTER]);
      // Some other thing, clicked: not this one.
      controls.meanOn("take", { name: "elsewhere" });
      expect(pressed).toEqual([BLASTER]);
      expect(offerItem({ name: "lamp" }, LANTERN)).toBe(false);
      expect(offerItem({ name: "lamp again" }, LANTERN)).toBe(false);
      expect(warned).toEqual([`[nswp] offerItem: ${LANTERN} isn't in this world's items_offered, so a press on it does nothing.`]);
      // Offered again: one offer, the last; a click is one press, not two.
      expect(offerItem(stand, BLASTER)).toBe(true);
      expect(offerItem(stand, BLASTER)).toBe(true);
      expect(controls.meantThings().filter((t) => t.thing === stand)).toHaveLength(1);
      pressed.length = 0;
      controls.meanOn("take", stand);
      expect(pressed).toEqual([BLASTER]);
      // Taken away: nothing more, and nothing said of it.
      expect(offerItem(stand, "")).toBe(false);
      controls.meanOn("take", stand);
      expect(pressed).toEqual([BLASTER]);
      expect(warned).toHaveLength(1);
      // Room by room: a hundred things offered and taken away leave no meanings behind.
      for (let i = 0; i < 100; i++) {
        const thing = { name: `room-thing-${i}` };
        offerItem(thing, BLASTER);
        offerItem(thing, "");
      }
      expect(controls.meantThings().filter((t) => String((t.thing as { name?: string }).name).startsWith("room-thing"))).toEqual([]);
      // Nor is the stand, taken away above.
      expect(controls.meantThings().filter((t) => t.thing === stand)).toHaveLength(0);
    } finally {
      console.warn = warn;
    }
  });
});
