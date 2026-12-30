import { BAG_KIND, bagIn, buildItem, changeBag, finalizeEvent, getPublicKey, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBag, type Bag, type BagHand } from "../src/bag.js";
import { addBagControls, itemIn } from "../src/bagging.js";
import { createItems, fitToSize, forgetItemsSwitch, ITEM_BUDGET, setShowsItems, showsItems, withinBudget } from "../src/items.js";
import { scriptAllowed } from "../src/play.js";
import { arriveWith, currentSettings, resetSettings, changeSettings } from "../src/settings.js";
import { forgetRelays } from "../src/relay-book.js";
import type { Controls, UiAction } from "../src/ui/model.js";

const KEY = sha256(utf8ToBytes("nswp sdk bag test key"));
const MAKER = sha256(utf8ToBytes("nswp sdk bag test maker"));
const me = getPublicKey(KEY);
const maker = getPublicKey(MAKER);
const LANTERN = `37303:${maker}:brass-lantern`;
const BOOK = `37303:${maker}:old-book`;
let T = 1_800_000_000_000;
const clock = () => (T += 1000);
const relays = () => {
  const net = {
    kept: [] as NostrEvent[],
    down: false,
    full: false,
    query: async (asked: string[], filter: Filter) => ({
      events: net.down ? [] : net.kept.filter((e) => (!filter.kinds || filter.kinds.includes(e.kind)) && (!filter.authors || filter.authors.includes(e.pubkey)) && (!filter["#d"] || e.tags.some((t) => t[0] === "d" && filter["#d"]!.includes(t[1]!)))),
      relays: Object.fromEntries(asked.map((r) => [r, net.down ? "timeout" : "eose"])),
    }),
    publish: async (to: string[], event: NostrEvent) => {
      const took = !net.down && !net.full;
      if (took) net.kept.push(event);
      return { relays: Object.fromEntries(to.map((r) => [r, took ? "ok" : "timeout"])) };
    },
  };
  return net;
};
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const hand = () => {
  const h = { allowed: true, signed: 0, ready: () => h.allowed, sign: async (bag: Parameters<BagHand["sign"]>[0]) => (h.signed++, finalizeEvent(bag, KEY)) };
  return h;
};
const bagEvent = (items: string[], at = T / 1000 - 100) => finalizeEvent({ kind: BAG_KIND, created_at: at, tags: [["d", "bag"], ...items.map((i) => ["a", i])], content: "" }, KEY);
const set = (o: { had?: NostrEvent; readOnly?: boolean } = {}) => {
  const net = relays();
  if (o.had) net.kept.push(o.had);
  const h = hand();
  const bag = createBag({ me: () => me, ...(o.readOnly ? {} : { hand: h }), relays: ["wss://one.example", "wss://two.example", "wss://three.example"], storage: memory(), now: clock, query: net.query, publish: net.publish });
  return { bag, net, h };
};

beforeEach(() => forgetRelays());

describe("a visitor's bag", () => {
  it("is read from their own newest, and can be looked through anywhere", async () => {
    const { bag } = set({ had: bagEvent([LANTERN, BOOK]), readOnly: true });
    expect(bag.items()).toBeNull();
    expect(await bag.load()).toEqual([LANTERN, BOOK]);
    expect(bag.canChange()).toBe(false);
    expect((await bag.add(BOOK)).why).toBe("read-only");
  });

  it("has an item put in and taken out, keeping the rest", async () => {
    const { bag, net } = set({ had: bagEvent([LANTERN]) });
    expect(await bag.add(BOOK, "Old book")).toEqual({ ok: true, said: "Old book is in your bag. Anyone can see what is in it." });
    expect(bagIn(net.kept.at(-1)!)).toEqual([LANTERN, BOOK]);
    expect((await bag.remove(LANTERN, "Brass lantern")).said).toBe("Brass lantern is out of your bag.");
    expect(bagIn(net.kept.at(-1)!)).toEqual([BOOK]);
    expect((await bag.add(BOOK)).why).toBe("already");
  });

  it("changes nothing when no relay could be reached, and starts a first bag in the same press", async () => {
    const down = set({ had: bagEvent([LANTERN]) });
    down.net.down = true;
    expect((await down.bag.add(BOOK)).why).toBe("unreachable");
    expect(down.h.signed).toBe(0);
    // Surely none (every relay answered, none has one, nor this device): one press starts it, never "press again".
    const none = set();
    const first = await none.bag.add(LANTERN, "Brass lantern");
    expect(first).toEqual({ ok: true, said: "Brass lantern is in your bag. Anyone can see what is in it." });
    expect(none.h.signed).toBe(1);
    expect(bagIn(none.net.kept.at(-1)!)).toEqual([LANTERN]);
  });

  it("tells nobody to sign in to keep a bag", async () => {
    const bag = createBag({ me: () => null, hand: hand(), storage: memory(), now: clock, query: relays().query, publish: relays().publish });
    for (const said of [(await bag.add(LANTERN)).said, (await bag.start([LANTERN])).said]) {
      expect(said).not.toMatch(/sign in/i);
      expect(said).toBe("No bag is kept on this visit: nothing here holds a key of yours.");
    }
  });

  it("isn't taken from a hand that gives back another bag, and is kept when no relay took it", async () => {
    const wrong = set({ had: bagEvent([LANTERN]) });
    wrong.h.sign = async () => finalizeEvent(changeBag(bagEvent([]), { add: BOOK, now: T / 1000 + 50 })!, KEY);
    expect((await wrong.bag.add(BOOK)).why).toBe("refused");
    const full = set({ had: bagEvent([LANTERN]) });
    full.net.full = true;
    expect((await full.bag.add(BOOK)).why).toBe("not-sent");
    expect(full.bag.items()).toEqual([LANTERN, BOOK]);
  });
});

describe("an item's address, copied or typed", () => {
  it("is found as a coordinate among other words, and is nothing when it isn't an item", () => {
    expect(itemIn(`Take this: ${LANTERN} thanks`)).toBe(LANTERN);
    for (const bad of ["", "hello", `37300:${maker}:a-world`, `37303:${maker}:Not A Name`, 5]) expect(itemIn(bad), String(bad)).toBe("");
  });
});

describe("the switch for all items", () => {
  it("is on until they turn it off, and goes with them to the next world", () => {
    arriveWith({});
    forgetItemsSwitch();
    expect(showsItems()).toBe(true);
    setShowsItems(false);
    expect(showsItems()).toBe(false);
    expect(currentSettings().items).toBe(false);
    setShowsItems(true);
    expect(currentSettings().items).toBe(true);
  });

  it("starts as they left it in the world they came from", () => {
    arriveWith({ items: false });
    forgetItemsSwitch();
    expect(showsItems()).toBe(false);
    arriveWith({});
    forgetItemsSwitch();
  });
});

describe("the Bag tab", () => {
  /** A menu that only keeps what it is given, to press by name. */
  const menu = () => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t), signal: () => {} } as unknown as Controls;
    return { controls, actions, said, press: (id: string) => actions.get(id)?.act?.() };
  };
  const tab = async (rule: string) => {
    const { bag } = set({ had: bagEvent([LANTERN]), readOnly: true });
    const m = menu();
    let held = "";
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => rule, holding: () => held, hold: async (item) => ((held = item), { ok: true, said: item ? "Held." : "Put away." }) });
    await bag.load();
    bagging.refresh();
    // One press on the thing: held (where things can be held here).
    await m.press(`bag-${maker.slice(0, 8)}-brass-lantern`);
    return { ...m, held: () => held };
  };

  it("says how far the look has got while it goes on in waves through their relays", () => {
    let far: { asked: number; of: number } | null = null;
    const looking = { items: () => null, looking: () => far, load: () => new Promise(() => {}), canChange: () => false, canAdd: () => false, tints: () => ({}), setTints: () => {}, onChange: () => () => {} } as unknown as Bag;
    const m = menu();
    let note: (() => string) | null = null;
    m.controls.addSection = ((section: { id: string; note?: () => string }) => void (section.id === "bag" && (note = section.note ?? null))) as never;
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag: looking, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }) } as unknown as Parameters<typeof addBagControls>[1]);
    bagging.refresh();
    expect(note!()).toBe("Looking for your bag.");
    far = { asked: 14, of: 23 };
    expect(note!()).toBe("Still looking: 14 of your 23 relays asked.");
    far = { asked: 23, of: 23 };
    expect(note!()).toBe("Still looking: waiting for your slowest relays.");
  });

  it("holds a thing with one press on it, only in a place that draws what is held, and puts it away with another", async () => {
    const allowed = await tab("allowed");
    expect(allowed.held()).toBe(LANTERN);
    expect(allowed.said.at(-1)).toBe("Held.");
    // The card is open on it, with the way to put it away first.
    expect(allowed.actions.has("bag-away")).toBe(true);
    await allowed.press(`bag-${maker.slice(0, 8)}-brass-lantern`);
    expect(allowed.held()).toBe("");

    const none = await tab("none");
    expect(none.held()).toBe("");
    expect(none.said.at(-1)).toBe("Can't be held here: this place doesn't have items.");
    expect(none.actions.has("bag-hold")).toBe(false);
  });

  it("holds a thing in one press with their items switched off, turning items on and saying so", async () => {
    arriveWith({});
    forgetItemsSwitch();
    setShowsItems(false);
    try {
      // The one press on the thing itself.
      const off = await tab("allowed");
      expect(off.held()).toBe(LANTERN);
      expect(showsItems()).toBe(true);
      expect(off.said.at(-1)).toBe("Items are on for you again, here and in the next world. Held.");
    } finally {
      setShowsItems(true);
    }
  });

  describe("what was in their hand goes through a door with them", () => {
    const SCRIPT = "c".repeat(64);
    /** They arrive, as a link says they left: and the tab is made as a world makes it. */
    const arrive = async (came: unknown, o: { rule?: string; inBag?: string[]; script?: string } = {}) => {
      arriveWith(came === undefined ? {} : { holding: came });
      const { bag } = set({ had: bagEvent(o.inBag ?? [LANTERN]), readOnly: true });
      const m = menu();
      let held = "";
      let tints: Record<string, string> | undefined;
      const thing = (id: string) => ({ id, title: "Brass lantern", tints: [], ...(o.script ? { script: { sha256: o.script } } : {}) });
      const items = { known: (id: string) => thing(id), describe: async (id: string) => thing(id) } as unknown as Parameters<typeof addBagControls>[1]["items"];
      const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => o.rule ?? "allowed", holding: () => held, hold: async (item, t) => ((held = item), (tints = t), { ok: true, said: item ? "Held." : "Put away." }) });
      await bag.load();
      bagging.refresh();
      await new Promise((ok) => setTimeout(ok, 20));
      return { ...m, held: () => held, tints: () => tints, leaving: () => currentSettings().holding, leftBehind: () => bagging.leftBehind(), hold: (item: string) => void (held = item) };
    };
    const forget = () => {
      arriveWith({});
      resetSettings();
      try {
        localStorage.removeItem("nswp:item-scripts");
      } catch {
        /* none kept */
      }
    };

    it("is in their hand again where they arrive, in their colours, and goes on from there", async () => {
      const there = await arrive({ item: LANTERN, tints: { accent: "#8b5cf6" } });
      expect(there.held()).toBe(LANTERN);
      expect(there.tints()).toEqual({ accent: "#8b5cf6" });
      expect(there.said.join(" ")).toContain("still in your hand");
      expect(there.leaving()).toMatchObject({ item: LANTERN });
      forget();
    });

    it("isn't carried where it isn't in their bag, and the door says it stays here", async () => {
      // In hand and in their bag: carried, and nothing is left behind.
      const there = await arrive(undefined, { inBag: [LANTERN] });
      there.hold(LANTERN);
      expect(there.leaving()).toMatchObject({ item: LANTERN });
      expect(there.leftBehind()).toBeNull();
      // In hand and not in their bag (held with one press where the bag can't be written): the next world wouldn't
      // take it up, so the link doesn't say it, and the door says so.
      there.hold(BOOK);
      expect(there.leaving()).toBeUndefined();
      expect(there.leftBehind()).toBe("Brass lantern stays here: it isn't in your bag, so it isn't carried through a door.");
      forget();
    });

    describe("and is taken from their own client, which draws their Bag above the world", () => {
      it("is in their hand at once when their client says they took it up, in their colours", async () => {
        const there = await arrive(undefined);
        expect(there.held()).toBe("");
        changeSettings({ holding: { item: LANTERN, tints: { accent: "#8b5cf6" } } });
        await new Promise((ok) => setTimeout(ok, 30));
        expect(there.held()).toBe(LANTERN);
        expect(there.tints()).toEqual({ accent: "#8b5cf6" });
        forget();
      });

      it("is put away when their client says they put it away", async () => {
        const there = await arrive({ item: LANTERN });
        expect(there.held()).toBe(LANTERN);
        changeSettings({ holding: "" });
        await new Promise((ok) => setTimeout(ok, 30));
        expect(there.held()).toBe("");
        forget();
      });

      it("is never a thing they don't have, whoever says so: a client's word is held to a link's rule", async () => {
        const there = await arrive(undefined);
        changeSettings({ holding: { item: BOOK } });
        await new Promise((ok) => setTimeout(ok, 30));
        expect(there.held()).toBe("");
        forget();
      });

      it("is never taken where the place lets nothing be carried", async () => {
        const there = await arrive(undefined, { rule: "none" });
        changeSettings({ holding: { item: LANTERN } });
        await new Promise((ok) => setTimeout(ok, 30));
        expect(there.held()).toBe("");
        forget();
      });

      it("is left as it is when their client says something else has changed", async () => {
        const there = await arrive({ item: LANTERN });
        changeSettings({ text: 1.2 });
        await new Promise((ok) => setTimeout(ok, 30));
        expect(there.held()).toBe(LANTERN);
        forget();
      });
    });

    it("is not taken in hand for a link that names a thing they don't have: anyone can write a link", async () => {
      const there = await arrive({ item: BOOK });
      expect(there.held()).toBe("");
      expect(there.said).toEqual([]);
      forget();
    });

    it("goes on through a place with no items, and is not taken in hand there", async () => {
      const there = await arrive({ item: LANTERN }, { rule: "none" });
      expect(there.held()).toBe("");
      // Nothing was put away by their hand, so the next world is still told what they carried.
      expect(there.leaving()).toEqual({ item: LANTERN });
      forget();
    });

    it("is not taken out again once they have put it away themselves", async () => {
      const there = await arrive({ item: LANTERN });
      await there.press("bag-away");
      expect(there.held()).toBe("");
      expect(there.leaving()).toBe("");
      forget();
    });

    it("lets its own logic run unasked only for the very script the link names", async () => {
      // Somewhere to keep what they have let run, as a browser has.
      const kept = new Map<string, string>();
      vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
      const same = await arrive({ item: LANTERN, script: SCRIPT }, { script: SCRIPT });
      expect(same.held()).toBe(LANTERN);
      expect(scriptAllowed(SCRIPT)).toBe(true);
      forget();
      const changed = await arrive({ item: LANTERN, script: SCRIPT }, { script: "d".repeat(64) });
      expect(changed.held()).toBe(LANTERN);
      expect(scriptAllowed("d".repeat(64))).toBe(false);
      forget();
      vi.unstubAllGlobals();
    });

    it("arriving with nothing said takes nothing in hand", async () => {
      const there = await arrive(undefined);
      expect(there.held()).toBe("");
      expect(there.leaving()).toBeUndefined();
      forget();
    });
  });

  it("offers a few things to take, at a place that can change the bag, and takes one on a press", async () => {
    const { bag, h } = set({ had: bagEvent([LANTERN]) });
    const m = menu();
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "none", holding: () => "", hold: async () => ({ ok: false, said: "" }), offered: () => [LANTERN, BOOK, "not an item"] });
    await bag.load();
    bagging.refresh();
    // The lantern is already theirs: only the book is offered.
    expect(m.actions.has(`bag-offer-${maker.slice(0, 8)}-old-book`)).toBe(true);
    expect(m.actions.has(`bag-offer-${maker.slice(0, 8)}-brass-lantern`)).toBe(false);
    // What is theirs carries the bag in its corner; what is offered is faint, says it isn't theirs, and is no less pressable.
    const theirs = m.actions.get(`bag-${maker.slice(0, 8)}-brass-lantern`)!;
    const offeredTile = m.actions.get(`bag-offer-${maker.slice(0, 8)}-old-book`)!;
    expect([theirs.mark, theirs.faint?.() ?? false]).toEqual(["bag", false]);
    expect([offeredTile.mark ?? null, offeredTile.faint?.()]).toEqual([null, true]);
    expect(typeof offeredTile.label === "function" ? offeredTile.label() : offeredTile.label).toMatch(/, offered here, not in your bag$/);
    expect(typeof offeredTile.act).toBe("function");
    m.press(`bag-offer-${maker.slice(0, 8)}-old-book`);
    expect(m.actions.has("bag-take")).toBe(true);
    m.press("bag-take");
    await new Promise((done) => setTimeout(done, 20));
    expect(h.signed).toBe(1);
    expect(bag.items()).toEqual([LANTERN, BOOK]);
  });

  it("changes nothing from a world: a bag is changed at its owner's home, and a thing offered is held there in one press", async () => {
    const t = await tab("allowed");
    expect(t.actions.has("bag-add")).toBe(false);
    expect(t.actions.has("bag-remove")).toBe(false);
    // A thing offered, where the bag can't be written: shown, held with one press, the bag unchanged, said plainly.
    const { bag } = set({ had: bagEvent([LANTERN]), readOnly: true });
    const m = menu();
    let held = "";
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: "Held." }), offered: () => [BOOK] });
    await bag.load();
    bagging.refresh();
    const offer = `bag-offer-${maker.slice(0, 8)}-old-book`;
    expect(m.actions.has(offer)).toBe(true);
    await m.press(offer);
    expect(held).toBe(BOOK);
    expect(bag.items()).toEqual([LANTERN]);
    expect(m.said.at(-1)).toBe("Held. Your bag isn't changed from here: it is kept by your own client.");
  });

  it("takes a thing offered into the bag and the hand with one press, where the bag can be written: a first bag too", async () => {
    // A client: it holds the hand that signs the bag. Nothing in it yet: the bag is started by the same press.
    const { bag, net } = set();
    const m = menu();
    let held = "";
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: "Held." }), offered: () => [LANTERN] });
    await bag.load();
    bagging.refresh();
    await m.press(`bag-offer-${maker.slice(0, 8)}-brass-lantern`);
    expect(held).toBe(LANTERN);
    expect(bagIn(net.kept.at(-1)!)).toEqual([LANTERN]);
    expect(m.said.at(-1)).toBe("Held. brass-lantern is in your bag. Anyone can see what is in it.");
  });

  it("lets a visitor with no key of theirs here hold a thing offered, with one press, and keeps nothing", async () => {
    const { bag } = set({ readOnly: true });
    const m = menu();
    let held = "";
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => null, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: "Held." }), offered: () => [BOOK] });
    bagging.refresh();
    await m.press(`bag-offer-${maker.slice(0, 8)}-old-book`);
    expect(held).toBe(BOOK);
    expect(m.said.at(-1)).toBe("Held. It isn't kept: no bag is kept on this visit.");
  });

  it("says once of a thing that fires that it isn't kept: with no bag, and with one their client keeps", async () => {
    for (const [who, words] of [[null, "It isn't kept: no bag is kept on this visit."], [me, "Your bag isn't changed from here: it is kept by your own client."]] as const) {
      const { bag } = set({ had: bagEvent([LANTERN]), readOnly: true });
      const m = menu();
      let held = "";
      const items = { known: () => ({ does: { use: "Fire" } }), describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
      const bagging = addBagControls(m.controls, { bag, items, me: () => who, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: "Held." }), offered: () => [BOOK] });
      await bag.load();
      bagging.refresh();
      const unkept: number[] = [];
      for (let i = 0; i < 3; i++) {
        await m.press(`bag-offer-${maker.slice(0, 8)}-old-book`);
        expect(held).toBe(BOOK);
        unkept.push(m.said.filter((t) => t === words).length);
        await m.press(`bag-offer-${maker.slice(0, 8)}-old-book`);
        expect(held).toBe("");
      }
      // How it is pressed is said by its own line, so "Held." isn't.
      expect(unkept).toEqual([1, 1, 1]);
    }
  });
});

describe("fetching an item", () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const hash = Array.from(sha256(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  const described = (o: { sha256?: string } = {}) => finalizeEvent(buildItem({ d: "brass-lantern", title: "Brass lantern", model: { url: "https://items.example/a.glb", sha256: o.sha256 ?? hash }, size: [0.2, 0.4, 0.2], behaviors: ["holdable"], now: T / 1000 })!, MAKER);

  it("takes a description only from the maker its coordinate names, really signed", async () => {
    const net = relays();
    net.kept.push(described());
    const items = createItems({ relays: ["wss://one.example"], query: net.query, now: clock });
    expect((await items.describe(LANTERN))?.title).toBe("Brass lantern");
    expect(items.known(LANTERN)?.id).toBe(LANTERN);
    expect(await items.describe(`37303:${me}:brass-lantern`)).toBeNull();
    expect(await items.describe("not an item")).toBeNull();
    const forged = relays();
    forged.kept.push({ ...finalizeEvent(buildItem({ d: "brass-lantern", title: "Forged", model: { url: "https://items.example/a.glb", sha256: hash }, size: [0.2, 0.4, 0.2], now: T / 1000 })!, KEY), pubkey: maker });
    expect(await createItems({ relays: ["wss://one.example"], query: forged.query, now: clock }).describe(LANTERN)).toBeNull();
  });

  it("draws a plain marker of the item's size where its file is missing or isn't what was promised", async () => {
    const net = relays();
    net.kept.push(described({ sha256: "f".repeat(64) }));
    const fetched: string[] = [];
    const items = createItems({ relays: ["wss://one.example"], query: net.query, now: clock, fetchBytes: async (url) => (fetched.push(url), bytes) });
    const item = (await items.describe(LANTERN))!;
    const drawn = await items.model(item);
    // Try each distinct default host once. The maker's untrusted hint is never fetched.
    expect(fetched).toEqual([
      `https://grove.bitblocks.network/items/${"f".repeat(64)}.glb`,
      `https://blossom.bitblocks.network/${"f".repeat(64)}.glb`,
    ]);
    // Not the file's own shape: a box of the size its description gives, standing on its floor.
    const box = new THREE.Box3().setFromObject(drawn);
    expect(box.getSize(new THREE.Vector3()).toArray().map((n) => Math.round(n * 100) / 100)).toEqual([0.2, 0.4, 0.2]);
    expect(box.min.y).toBeCloseTo(0, 3);
    const none = createItems({ relays: ["wss://one.example"], query: net.query, now: clock, fetchBytes: async () => null });
    expect((await none.model(item)).children.length).toBe(1);
  });

  it("counts what a model holds, and fits one into the box its description gives", () => {
    const small = new THREE.Group();
    small.add(new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2), new THREE.MeshBasicMaterial()));
    expect(withinBudget(small)).toBe(true);
    const fitted = fitToSize(small, [0.2, 0.4, 0.2]);
    const box = new THREE.Box3().setFromObject(fitted);
    expect(box.getSize(new THREE.Vector3()).toArray().map((n) => Math.round(n * 100) / 100)).toEqual([0.2, 0.4, 0.2]);
    expect(box.min.y).toBeCloseTo(0, 3);
    const heavy = new THREE.Group();
    heavy.add(new THREE.Mesh(new THREE.SphereGeometry(1, 200, 200), new THREE.MeshBasicMaterial()));
    expect(withinBudget(heavy)).toBe(false);
    const crowded = new THREE.Group();
    for (let i = 0; i <= ITEM_BUDGET.meshes; i++) crowded.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    expect(withinBudget(crowded)).toBe(false);
    expect(withinBudget(new THREE.Group())).toBe(false);
  });
});

describe("the Bag card, where a thing is shown as a plain box", () => {
  it("says why by its cause, and where it is kept only elsewhere offers the press that lets it come", async () => {
    const { setOwnHostsOnly, ownHostsOnly, forgetFileHosts } = await import("../src/file-hosts.js");
    forgetFileHosts();
    arriveWith({});
    resetSettings();
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    let card: (() => { text: string; acts?: string[] } | null) | null = null;
    const controls = {
      add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)),
      remove: (id: string) => void actions.delete(id),
      addSection: (s: { card?: () => { text: string; acts?: string[] } | null }) => void (card = s.card ?? null),
      say: (t: string) => void said.push(t), signal: () => {},
      theme: { motion: true },
    } as unknown as Controls;
    const lantern = { id: LANTERN, title: "Brass lantern", maker, summary: "A lantern.", model: { url: "https://maker.example/x.glb", sha256: "a".repeat(64) }, script: null, size: [0.2, 0.4, 0.2], tints: [], behaviors: [], fits: [], clips: {}, sends: [], sounds: {} };
    let fault: { cause: "elsewhere" | "not-own" | "missing" | "wrong"; host: string } | null = { cause: "elsewhere", host: "maker.example" };
    const items = { known: (c: string) => (c === LANTERN ? lantern : null), describe: async (c: string) => (c === LANTERN ? lantern : null), fault: () => fault } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const { bag } = set({ had: bagEvent([LANTERN]), readOnly: true });
    setOwnHostsOnly(true);
    const bagging = addBagControls(controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), place: () => "The Gallery" });
    await bag.load();
    bagging.refresh();
    await actions.get(`bag-${maker.slice(0, 8)}-brass-lantern`)?.act?.();
    bagging.refresh();
    expect(card!()?.text).toBe(`A lantern. Kept at maker.example, and you load files only from hosts you use. "Only load files from hosts I use", under People, turned off would fetch it.`);
    expect(card!()?.acts).toContain("bag-files-makers");
    expect(actions.get("bag-files-makers")?.label).toBe("Load files from where their makers keep them");
    await actions.get("bag-files-makers")?.act?.();
    expect(ownHostsOnly()).toBe(false);
    expect(said.at(-1)).toMatch(/^Things people carry are fetched from where their makers keep them again\./);
    // Each other cause, its own line, and no press: turning the choice off wouldn't bring it.
    for (const [f, line] of [
      [{ cause: "not-own", host: "maker.example" }, "Its maker named its file at an address that isn't the file's own, so it isn't fetched from there."],
      [{ cause: "missing", host: "maker.example" }, "Its file didn't come from maker.example just now. Its site may be down, or may not let other worlds read it."],
      [{ cause: "wrong", host: "maker.example" }, "The file at maker.example isn't the one its maker signed."],
    ] as const) {
      fault = { ...f };
      setOwnHostsOnly(true);
      bagging.refresh();
      expect(card!()?.text).toBe(`A lantern. ${line}`);
      expect(card!()?.acts ?? []).not.toContain("bag-files-makers");
    }
    // Nothing wrong: what its maker says of it, alone.
    fault = null;
    bagging.refresh();
    expect(card!()?.text).toBe("A lantern.");
    setOwnHostsOnly(false);
    resetSettings();
  });
});

describe("the Bag tab, as it is laid out", () => {
  const menu = () => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t), signal: () => {}, theme: { motion: true } } as unknown as Controls;
    return { controls, actions, said, order: () => [...actions.keys()], press: (id: string) => actions.get(id)?.act?.() };
  };
  const tile = `bag-${maker.slice(0, 8)}-brass-lantern`;
  const tab = async (rule: string, hold: (item: string) => Promise<{ ok: boolean; said: string }>) => {
    const { bag } = set({ had: bagEvent([LANTERN, BOOK]), readOnly: true });
    const m = menu();
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => rule, holding: () => "", hold, place: () => "The Gallery" });
    await bag.load();
    bagging.refresh();
    return { ...m, bagging };
  };

  it("shows what they have as things side by side, and keeps its housekeeping for last", async () => {
    const m = await tab("allowed", async () => ({ ok: true, said: "Held." }));
    expect(m.actions.get(tile)?.kind).toBe("tile");
    const order = m.order();
    expect(order.indexOf(tile)).toBeLessThan(order.indexOf("bag-items"));
    expect(order.indexOf(tile)).toBeLessThan(order.indexOf("bag-look"));
  });

  it("with items off, says so first and plainly, with a plain way back, and says why each thing is a letter", async () => {
    arriveWith({});
    forgetItemsSwitch();
    setShowsItems(false);
    try {
      const m = await tab("allowed", async () => ({ ok: true, said: "Held." }));
      expect(m.order()[0]).toBe("bag-items-on");
      expect(m.actions.get("bag-items-on")?.label).toBe("Turn items on");
      expect(m.actions.get("bag-items-on")?.tone).toBe("primary");
      const label = m.actions.get(tile)?.label;
      expect(typeof label === "function" ? label() : label).toBe("brass-lantern: shown by its letter while items are off");
      // Their own housekeeping switch stays where it was, last.
      expect(m.order().indexOf("bag-items")).toBeGreaterThan(m.order().indexOf(tile));
      m.press("bag-items-on");
      expect(showsItems()).toBe(true);
      expect(m.said.at(-1)).toBe("Items are on: drawn, and working where a place lets them, here and in the next world.");
      expect(m.actions.has("bag-items-on")).toBe(false);
    } finally {
      setShowsItems(true);
    }
  });

  it("keeps a thing on the bar from its card, where one press holds it and another puts it away, in every world", async () => {
    arriveWith({});
    resetSettings();
    try {
      localStorage.removeItem("nswp:bag:pinned");
    } catch {
      /* none kept */
    }
    let held = "";
    const { bag } = set({ had: bagEvent([LANTERN, BOOK]), readOnly: true });
    const m = menu();
    const items = { known: () => null, describe: async () => null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    let rule = "allowed";
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => rule, holding: () => held, hold: async (item) => ((held = item), { ok: true, said: item ? "Held." : "Put away." }), place: () => "The Gallery" });
    await bag.load();
    bagging.refresh();
    await m.press(tile);
    expect(m.actions.get("bag-keep")?.label).toBe("Keep this on your bar");
    await m.press("bag-keep");
    const key = `bag-kept-${maker.slice(0, 8)}-brass-lantern`;
    expect(m.actions.get(key)?.kept).toBe(true);
    expect(m.actions.get("bag-keep")?.label).toBe("On your bar. Take it off");
    // It travels with them, as the tabs they pin do.
    expect(currentSettings().pinnedItems).toEqual([LANTERN]);
    // One press on it there: put away (it was in hand from the press on its tile), then held again.
    await m.press(key);
    expect(held).toBe("");
    await m.press(key);
    expect(held).toBe(LANTERN);
    // Where things can't be held, dimmed, not dropped.
    rule = "none";
    bagging.refresh();
    expect(m.actions.get(key)?.faint?.()).toBe(true);
    await m.press("bag-keep");
    expect(m.actions.has(key)).toBe(false);
    expect(currentSettings().pinnedItems).toEqual([]);
    resetSettings();
  });

  it("wears a hat with one press and takes it off with another, from its tile or the bar, and carries it through a door", async () => {
    const HAT = `37303:${maker}:party`;
    const party = { id: HAT, title: "Party hat", maker, behaviors: ["wearable"], fits: ["head"], tints: [], clips: {}, summary: "", script: null };
    arriveWith({});
    resetSettings();
    try {
      localStorage.removeItem("nswp:bag:pinned");
      localStorage.removeItem("nswp:wearing");
    } catch {
      /* none kept */
    }
    let held = "";
    let worn = "";
    const { bag } = set({ had: bagEvent([LANTERN, HAT]), readOnly: true });
    const m = menu();
    const items = { known: (i: string) => (i === HAT ? party : null), describe: async (i: string) => (i === HAT ? party : null) } as unknown as Parameters<typeof addBagControls>[1]["items"];
    const bagging = addBagControls(m.controls, {
      bag,
      items,
      me: () => me,
      rule: () => "allowed",
      holding: () => held,
      hold: async (item) => ((held = item), { ok: true, said: item ? "Held." : "Put away." }),
      wearing: () => worn,
      wear: async (item) => ((worn = item), { ok: true, said: item ? "Worn." : "Taken off." }),
    });
    await bag.load();
    bagging.refresh();
    const hatTile = `bag-${maker.slice(0, 8)}-party`;
    await m.press(hatTile);
    // On her head, not in her hand; the card says so, with the way to take it off first.
    expect([worn, held]).toEqual([HAT, ""]);
    expect(m.actions.get("bag-off")?.label).toBe("Take Party hat off");
    const label = m.actions.get(hatTile)?.label;
    expect(typeof label === "function" ? label() : label).toBe("Party hat, on your head");
    // Worn and held at once: a hat and a thing in hand.
    await m.press(tile);
    expect([worn, held]).toEqual([HAT, LANTERN]);
    expect(currentSettings().wearing).toEqual({ item: HAT });
    // Pinned to the bar and worn: one press there takes it off, another puts it on.
    await m.press(hatTile);
    expect(worn).toBe("");
    expect(currentSettings().wearing).toBe("");
    await m.press(hatTile);
    await m.press("bag-keep");
    const key = `bag-kept-${maker.slice(0, 8)}-party`;
    expect(m.actions.get(key)?.on?.()).toBe(true);
    await m.press(key);
    expect(worn).toBe("");
    await m.press(key);
    expect(worn).toBe(HAT);
    expect(m.actions.has("bag-wear")).toBe(false);
    await m.press("bag-off");
    expect(worn).toBe("");
    expect(m.actions.get("bag-wear")?.label).toBe("Wear Party hat");
    resetSettings();
  });

  it("puts on in the next world the hat they came wearing, only where it is in their own bag", async () => {
    const HAT = `37303:${maker}:party`;
    const party = { id: HAT, title: "Party hat", maker, behaviors: ["wearable"], fits: ["head"], tints: [], clips: {}, summary: "", script: null };
    const items = { known: (i: string) => (i === HAT ? party : null), describe: async (i: string) => (i === HAT ? party : null) } as unknown as Parameters<typeof addBagControls>[1]["items"];
    for (const [has, put] of [[[HAT], true], [[LANTERN], false]] as const) {
      arriveWith({ wearing: { item: HAT, tints: { cone: "#46d95a" } } });
      let worn = "";
      let tints: Record<string, string> | undefined;
      const { bag } = set({ had: bagEvent([...has]), readOnly: true });
      const m = menu();
      const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => worn, wear: async (item, t) => ((worn = item), (tints = t), { ok: true, said: "Worn." }) });
      await bag.load();
      bagging.refresh();
      await new Promise((r) => setTimeout(r, 0));
      expect(worn).toBe(put ? HAT : "");
      if (put) expect([tints, m.said.at(-1)]).toEqual([{ cone: "#46d95a" }, "Party hat is still on your head."]);
    }
    arriveWith({});
    resetSettings();
  });

  it("lists the hats in the bag for Your look, and puts one on or takes it off as Wear does (`hats`, `wear`)", async () => {
    const HAT = `37303:${maker}:party`;
    const party = { id: HAT, title: "Party hat", maker, behaviors: ["wearable"], fits: ["head"], tints: [{ slot: "cone", color: "#ff5fa2" }], clips: {}, summary: "", script: null };
    const lantern = { id: LANTERN, title: "Lantern", maker, behaviors: [], fits: [], tints: [], clips: {}, summary: "", script: null };
    const items = { known: (i: string) => (i === HAT ? party : i === LANTERN ? lantern : null), describe: async (i: string) => (i === HAT ? party : i === LANTERN ? lantern : null) } as unknown as Parameters<typeof addBagControls>[1]["items"];
    arriveWith({});
    resetSettings();
    let worn = "";
    const { bag } = set({ had: bagEvent([LANTERN, HAT]), readOnly: true });
    const m = menu();
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => worn, wear: async (item) => ((worn = item), { ok: true, said: item ? "Worn." : "Taken off." }) });
    await bag.load();
    // Only what fits the head: the lantern is held, not worn.
    expect(bagging.hats()).toEqual([{ item: HAT, title: "Party hat" }]);
    expect(await bagging.wear(HAT)).toEqual({ ok: true, said: "Worn." });
    expect(worn).toBe(HAT);
    expect(await bagging.wear("")).toEqual({ ok: true, said: "Taken off." });
    expect(worn).toBe("");
    // Where hats aren't worn (no `wear`), or for nobody signed in: none.
    const plain = addBagControls(menu().controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }) });
    expect(plain.hats()).toEqual([]);
    const guest = addBagControls(menu().controls, { bag, items, me: () => null, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => worn, wear: async () => ({ ok: true, said: "" }) });
    expect(guest.hats()).toEqual([]);
    resetSettings();
  });

  it("asks nothing from inside a draw of Your look: each unknown hat asked once, after, however often it is drawn", async () => {
    const HATS = Array.from({ length: 12 }, (_, i) => `37303:${maker}:hat-${i}`);
    const asked: string[] = [];
    const items = { known: () => null, describe: async (i: string) => (asked.push(i), null) } as unknown as Parameters<typeof addBagControls>[1]["items"];
    arriveWith({});
    resetSettings();
    const { bag } = set({ had: bagEvent([]) });
    const m = menu();
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => "", wear: async () => ({ ok: true, said: "" }) });
    await bag.load();
    asked.length = 0;
    // Drawn a hundred times in one go, as a menu redrawn on its tick: nothing asked while drawing.
    for (let i = 0; i < 100; i++) bagging.hatsOffered(HATS);
    expect(asked).toEqual([]);
    // After it, once each.
    await Promise.resolve();
    expect(asked).toEqual(HATS);
  });

  it("offers hats given to everyone in Your look, not in the Bag tab: one press wears it and puts it in the bag (`hatsOffered`, `wear`)", async () => {
    const HAT = `37303:${maker}:party`;
    const CROWN = `37303:${maker}:crown`;
    const hat = (id: string, title: string) => ({ id, title, maker, behaviors: ["wearable"], fits: ["head"], tints: [], clips: {}, summary: "", script: null });
    const known = new Map<string, unknown>([[HAT, hat(HAT, "Party hat")], [CROWN, hat(CROWN, "Crown")], [LANTERN, { id: LANTERN, title: "Lantern", maker, behaviors: [], fits: [], tints: [], clips: {}, summary: "", script: null }]]);
    const items = { known: (i: string) => known.get(i) ?? null, describe: async (i: string) => known.get(i) ?? null } as unknown as Parameters<typeof addBagControls>[1]["items"];
    arriveWith({});
    resetSettings();
    let worn = "";
    const { bag, net } = set({ had: bagEvent([CROWN]) });
    const m = menu();
    const bagging = addBagControls(m.controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => worn, wear: async (item) => ((worn = item), { ok: true, said: item ? "Worn." : "Taken off." }) });
    await bag.load();
    // Of those offered: hats only, and not one already in the bag.
    expect(bagging.hatsOffered([HAT, CROWN, LANTERN])).toEqual([{ item: HAT, title: "Party hat" }]);
    // One press: on, and in the bag (adding only), said in one line.
    const done = await bagging.wear(HAT);
    expect(worn).toBe(HAT);
    expect(done.ok).toBe(true);
    expect(done.said).toBe("Worn. Party hat is in your bag. Anyone can see what is in it.");
    expect(bagIn(net.kept.at(-1)!)).toEqual([CROWN, HAT]);
    expect(bagging.hatsOffered([HAT, CROWN])).toEqual([]);
    // Nobody signed in: worn for this visit, and the line says it isn't kept.
    let guestWorn = "";
    const guest = addBagControls(menu().controls, { bag, items, me: () => null, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => guestWorn, wear: async (item) => ((guestWorn = item), { ok: true, said: "Worn." }) });
    expect((await guest.wear(CROWN)).said).toBe("Worn. It isn't kept: no bag is kept on this visit.");
    // A bag kept by their own client, not changed from here: said plainly.
    const { bag: theirs } = set({ had: bagEvent([]), readOnly: true });
    await theirs.load();
    const kept = addBagControls(menu().controls, { bag: theirs, items, me: () => me, rule: () => "allowed", holding: () => "", hold: async () => ({ ok: true, said: "" }), wearing: () => "", wear: async () => ({ ok: true, said: "Worn." }) });
    expect((await kept.wear(HAT)).said).toBe("Worn. Your bag isn't changed from here: it is kept by your own client.");
    resetSettings();
  });

  it("draws the things kept on the bar after the place's own keys, and not as rows of a tab", async () => {
    const { createControls } = await import("../src/ui/model.js");
    const c = createControls({ title: "A place" });
    for (let i = 0; i < 7; i++) c.add({ id: `own-${i}`, section: "travel", label: `Own ${i}`, hotbar: true, act: () => {} });
    c.add({ id: "kept-1", section: "bag", label: "A lantern", kept: true, act: () => {} });
    const view = c.view();
    expect(view.hotbar.map((i) => i.id)).toEqual(["own-0", "own-1", "own-2", "own-3", "own-4", "own-5", "kept-1"]);
    expect(view.hotbar.at(-1)?.kept).toBe(true);
    expect(view.sections.find((s) => s.id === "bag")).toBeUndefined();
  });

  it("puts taking a thing in hand first, straight under the thing chosen: ahead of everything else", async () => {
    const m = await tab("allowed", async () => ({ ok: true, said: "Held." }));
    // The press takes it in hand at once, and says so first while its files are fetched.
    const pressed = m.press(tile);
    expect(m.order()[0]).toBe("bag-taking");
    await pressed;
    // Its card, first under it (held nowhere in this stand-in, so the way to hold it).
    expect(m.order()[0]).toBe("bag-hold");
    expect(m.actions.get("bag-hold")?.tone).toBe("primary");
  });

  it("says where a thing can't be held, and why, in the place the button would be", async () => {
    const m = await tab("none", async () => ({ ok: false, said: "" }));
    m.press(tile);
    expect(m.order()[0]).toBe("bag-nohold");
    expect(String(m.actions.get("bag-nohold")?.label)).toBe("Can't be held here: The Gallery doesn't have items");
    expect(m.actions.has("bag-hold")).toBe(false);
  });

  it("says on the button itself that a second press lets an item's own logic run, and forgets that for another thing", async () => {
    let asked = 0;
    const m = await tab("allowed", async () => (asked++ === 0 ? { ok: false, said: "It runs shut away on your device. Press Hold again to let it." } : { ok: false, said: "Not this time." }));
    // The one press on the thing asks first, on the button itself.
    await m.press(tile);
    // It was no button called Hold that they pressed.
    expect(m.said.at(-1)).toBe("It runs shut away on your device. Press it again to take it.");
    expect(m.actions.get("bag-hold")?.label).toBe("Let it run, and hold brass-lantern");
    // Another thing pressed: its button is the plain one again.
    await m.press(`bag-${maker.slice(0, 8)}-old-book`);
    expect(m.actions.get("bag-hold")?.label).toBe("Hold old-book");
  });

  it("names the press they made: Hold's own button says Hold, and a hand that reached for it in a headset the grip", async () => {
    const m = await tab("allowed", async () => ({ ok: false, said: "It asks. Press Hold again to let it." }));
    await m.press(tile);
    await m.press("bag-hold");
    expect(m.said.at(-1)).toBe("It asks. Press Hold again to let it.");
    await m.bagging.press(LANTERN, "Squeeze the grip again to take it.");
    expect(m.said.at(-1)).toBe("It asks. Squeeze the grip again to take it.");
  });

  it("has no picture where there is nothing to draw one with, and says a thing's name all the same", async () => {
    const m = await tab("allowed", async () => ({ ok: true, said: "" }));
    expect(m.actions.get(tile)?.picture?.()).toBeNull();
    expect((m.actions.get(tile)?.label as () => string)()).toBe("brass-lantern");
  });
});
