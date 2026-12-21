import { finalizeEvent, getConversationKey, getPublicKey, openSave, saveAddress, sealSave, SAVE_KIND, verifyEvent, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendLastWords } from "../src/leaving.js";
import { createSaves } from "../src/saves.js";
import type { WorldSigner } from "../src/signer.js";

const KEY = sha256(utf8ToBytes("nswp test vector key 1"));
const me = getPublicKey(KEY);
const mine = getConversationKey(KEY, me);

/** A signer as a visitor's own client would be, for one world: it does what protocol/12-saves.md says and no more. */
const signerFor = (world: string, clock: () => number) => {
  const s = {
    state: "unlocked" as "unlocked" | "locked",
    pubkey: me as string | null,
    refuse: false,
    save: async (slot: string, data: string) => {
      if (s.state !== "unlocked" || s.refuse) return null;
      const made = sealSave({ conversationKey: mine, world, slot, data, now: clock() / 1000 });
      return made ? finalizeEvent(made, KEY) : null;
    },
    find: async (slot: string) => (s.state === "unlocked" ? saveAddress(mine, world, slot) || null : null),
    open: async (event: NostrEvent) => (s.state === "unlocked" && verifyEvent(event) ? openSave(event, { conversationKey: mine, pubkey: me, world }) : null),
  };
  return s;
};
/** Relays that keep what they are sent and answer by kind, author and `d`. */
const relays = () => {
  const kept: NostrEvent[] = [];
  return {
    kept,
    down: false,
    query: async function (this: { down: boolean }, _relays: string[], filter: Filter) {
      const d = filter["#d"];
      return { events: kept.filter((e) => (!filter.kinds || filter.kinds.includes(e.kind)) && (!filter.authors || filter.authors.includes(e.pubkey)) && (!d || e.tags.some((t) => t[0] === "d" && d.includes(t[1]!)))), relays: {} };
    },
    publish: async function (this: { down: boolean }, to: string[], event: NostrEvent) {
      if (net.down) return { relays: Object.fromEntries(to.map((r) => [r, "timeout"])) };
      kept.push(event);
      return { relays: Object.fromEntries(to.map((r) => [r, "ok"])) };
    },
  };
};
let net = relays();
const device = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const setup = (world = "https://arcade.example") => {
  net = relays();
  let t = 1_800_000_000_000;
  const clock = () => (t += 1000);
  const signer = signerFor(world, clock);
  const storage = device();
  const make = (o: { signer?: ReturnType<typeof signerFor> | null; storage?: ReturnType<typeof device> } = {}) =>
    createSaves({ signer: (o.signer === undefined ? signer : o.signer) as unknown as WorldSigner | null, storage: o.storage ?? storage, now: clock, query: net.query as never, publish: net.publish as never, relays: ["wss://one.example", "wss://two.example"] });
  return { signer, storage, make, clock };
};

describe("saves", () => {
  it("keeps a guest's save on the device, and says so", async () => {
    const { make } = setup();
    const saves = make({ signer: null });
    expect(await saves.load()).toBeNull();
    expect(await saves.save("level 2")).toMatchObject({ kept: "device" });
    expect(await saves.load()).toMatchObject({ data: "level 2", from: "device" });
    expect(net.kept).toHaveLength(0);
  });

  it("keeps a signed-in visitor's save with their account, where another device finds it", async () => {
    const { make } = setup();
    expect(await make().save("level 3")).toEqual({ kept: "account", said: "Saved to your account." });
    expect(net.kept).toHaveLength(1);
    expect(net.kept[0]!.kind).toBe(SAVE_KIND);
    expect(JSON.stringify(net.kept[0])).not.toContain("level 3");
    // Another device: nothing kept there, the same account.
    expect(await make({ storage: device() }).load()).toMatchObject({ data: "level 3", from: "account" });
  });

  it("gives the newer of the device's and the account's", async () => {
    const { make, signer } = setup();
    const here = make();
    await here.save("old, from here");
    const elsewhere = make({ storage: device() });
    await elsewhere.save("newer, from another device");
    expect(await here.load()).toMatchObject({ data: "newer, from another device", from: "account" });
    // Offline, and saved here since: this device's is the newer.
    net.down = true;
    expect(await here.save("newest, offline")).toMatchObject({ kept: "device" });
    expect(await here.load()).toMatchObject({ data: "newest, offline", from: "device" });
    // Back in reach: opened again, the world takes it up into their account.
    net.down = false;
    const again = make();
    await again.load();
    await again.flush();
    expect(await make({ storage: device() }).load()).toMatchObject({ data: "newest, offline", from: "account" });
    void signer;
  });

  it("takes up what a guest saved once they sign in", async () => {
    const { make, storage } = setup();
    await make({ signer: null }).save("as a guest");
    const saves = make({ storage });
    // Loading it is enough: the world doesn't have to save again for it to follow them. Loading twice in one
    // moment has it signed once.
    const [first] = await Promise.all([saves.load(), saves.load()]);
    expect(first).toMatchObject({ data: "as a guest", from: "device" });
    await new Promise((done) => setTimeout(done, 20));
    expect(net.kept).toHaveLength(1);
    expect(await make({ storage: device() }).load()).toMatchObject({ data: "as a guest", from: "account" });
    // And it is taken up once: loading again sends nothing more.
    await saves.load();
    await new Promise((done) => setTimeout(done, 20));
    expect(net.kept).toHaveLength(1);
  });

  it("keeps slots apart, and clears one", async () => {
    const { make } = setup();
    const saves = make();
    await saves.save("one", "run-1");
    await saves.save("two", "run-2");
    expect((await saves.load("run-1"))?.data).toBe("one");
    expect((await saves.load("run-2"))?.data).toBe("two");
    expect(await saves.load()).toBeNull();
    await saves.clear("run-1");
    expect(await saves.load("run-1")).toBeNull();
    expect(await make({ storage: device() }).load("run-1")).toBeNull();
    expect((await make({ storage: device() }).load("run-2"))?.data).toBe("two");
  });

  it("never hands one world another world's save", async () => {
    const a = setup("https://arcade.example");
    await a.make().save("the arcade's");
    const kept = [...net.kept];
    // Another world, the same person, the same relays: it finds nothing at its own address, and can't open the arcade's.
    const other = signerFor("https://other.example", a.clock);
    const b = createSaves({ signer: other as unknown as WorldSigner, storage: device(), now: a.clock, query: net.query as never, publish: net.publish as never, relays: ["wss://one.example"] });
    expect(await b.load()).toBeNull();
    expect(await other.open(kept[0]!)).toBeNull();
  });

  it("falls back to the device when the sign-in says no, and refuses what won't fit", async () => {
    const { make, signer } = setup();
    signer.refuse = true;
    expect(await make().save("x")).toMatchObject({ kept: "device" });
    expect(await make().save("x".repeat(40_000))).toMatchObject({ kept: "nowhere" });
    expect(await make().save("x", "Not A Slot")).toMatchObject({ kept: "nowhere" });
    expect(await make().load("Not A Slot")).toBeNull();
  });
});

/**
 * How often a save goes to relays (BitRelay's 200 records a day, 2026-12-21): the first at once, then the newest at most
 * every five minutes, and as the visitor leaves or the page is hidden. Nothing is ever lost on this device.
 */
describe("saves sent to relays", () => {
  const MIN = 60_000;
  beforeEach(() => void vi.useFakeTimers({ now: 1_800_000_000_000 }));
  afterEach(() => void vi.useRealTimers());
  const world = "https://arcade.example";
  /** One world open in one tab: `page` is hidden or shown by hand. */
  const open = (storage = device(), signer = signerFor(world, () => Date.now())) => {
    const heard = new Set<() => void>();
    const page = {
      visibilityState: "visible",
      addEventListener: (_: string, fn: () => void) => void heard.add(fn),
      removeEventListener: (_: string, fn: () => void) => void heard.delete(fn),
      show: (state: "visible" | "hidden") => {
        page.visibilityState = state;
        for (const fn of [...heard]) fn();
      },
    };
    const saves = createSaves({ signer: signer as unknown as WorldSigner, storage, page: page as never, query: net.query as never, publish: net.publish as never, relays: ["wss://one.example"] });
    // A signer dates a save to the second: here each is made a second after the last, as by a person.
    const save: typeof saves.save = async (...a) => {
      await vi.advanceTimersByTimeAsync(1000);
      return saves.save(...a);
    };
    return { saves: { ...saves, save, clear: () => save("", undefined, { now: true }) }, page, heard, storage, signer };
  };
  /** What another device finds in their account now. */
  const elsewhere = async () => (await open().saves.load())?.data ?? null;
  beforeEach(() => void (net = relays()));

  it("sends the first at once, then the newest and no other, five minutes on", async () => {
    const { saves, heard } = open();
    expect(await saves.save("1")).toMatchObject({ kept: "account" });
    for (let i = 2; i <= 5; i++) {
      await vi.advanceTimersByTimeAsync(MIN / 2);
      expect(await saves.save(String(i))).toEqual({ kept: "device", later: true, said: "Saved. It reaches your account in a few minutes, or as you leave." });
      expect(await saves.load()).toMatchObject({ data: String(i), from: "device" });
    }
    expect(net.kept).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect([net.kept.length, await elsewhere()]).toEqual([2, "5"]);
    // Nothing waits: the page isn't listened to, and nothing more is sent.
    expect(heard.size).toBe(0);
    await vi.advanceTimersByTimeAsync(20 * MIN);
    expect(net.kept).toHaveLength(2);
  });

  it("a save each minute is 13 records in an hour, not 60", async () => {
    const { saves } = open();
    for (let i = 0; i < 60; i++) {
      await saves.save(`level ${i}`);
      await vi.advanceTimersByTimeAsync(MIN);
    }
    expect(net.kept.length).toBeLessThanOrEqual(13);
  });

  it("sends the newest as they leave by a door, and holds the door no longer than a second", async () => {
    const { saves } = open();
    await saves.save("1");
    await saves.save("2");
    await sendLastWords();
    expect(await elsewhere()).toBe("2");
    expect(sendLastWords()).toBeNull();
    // A relay that never answers.
    await saves.save("3");
    const stuck = createSaves({ signer: signerFor(world, () => Date.now()) as unknown as WorldSigner, storage: device(), page: null, query: net.query as never, publish: (() => new Promise(() => {})) as never, relays: ["wss://one.example"] });
    void stuck.save("x");
    await vi.advanceTimersByTimeAsync(10);
    void stuck.save("y");
    await vi.advanceTimersByTimeAsync(10);
    let left = false;
    void sendLastWords()!.then(() => (left = true));
    await vi.advanceTimersByTimeAsync(990);
    expect(left).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    expect(left).toBe(true);
  });

  it("sends the newest as the page is hidden, and what is saved while it is", async () => {
    const { saves, page } = open();
    await saves.save("1");
    await saves.save("2");
    page.show("hidden");
    await vi.advanceTimersByTimeAsync(1);
    expect(await elsewhere()).toBe("2");
    expect(await saves.save("3")).toMatchObject({ kept: "account" });
    expect(await elsewhere()).toBe("3");
  });

  it("loses nothing on this device in a crash, and is five minutes behind at most on another", async () => {
    const first = open();
    await first.saves.save("1");
    await vi.advanceTimersByTimeAsync(2 * MIN);
    await first.saves.save("2");
    // The browser is killed: nothing of that page runs again.
    // (Clearing the clock's timers sets it back: put right.)
    const at = Date.now();
    vi.clearAllTimers();
    vi.setSystemTime(at);
    expect(await elsewhere()).toBe("1");
    const second = open(first.storage);
    expect(await second.saves.load()).toMatchObject({ data: "2", from: "device" });
    await vi.advanceTimersByTimeAsync(3 * MIN + 1000);
    expect(await elsewhere()).toBe("2");
  });

  it("sends one the visitor pressed for at once, and says so; and a slot cleared", async () => {
    const { saves } = open();
    await saves.save("1");
    expect(await saves.save("2", undefined, { now: true })).toMatchObject({ kept: "account" });
    expect(await elsewhere()).toBe("2");
    expect(await saves.clear()).toMatchObject({ kept: "account" });
    expect(await elsewhere()).toBeNull();
  });

  it("still sends what was signed when they sign out, as theirs; and says so where their sign-in refuses", async () => {
    const { saves, signer, page } = open();
    await saves.save("1");
    await saves.save("2");
    signer.state = "locked";
    page.show("hidden");
    await vi.advanceTimersByTimeAsync(1);
    expect(await elsewhere()).toBe("2");
    signer.state = "unlocked";
    signer.refuse = true;
    expect(await saves.save("3")).toEqual({ kept: "device", said: "Saved on this device. It didn't reach your account this time." });
  });

  it("tries again in five minutes where no relay took it", async () => {
    const { saves } = open();
    net.down = true;
    expect(await saves.save("1")).toMatchObject({ kept: "device" });
    net.down = false;
    await vi.advanceTimersByTimeAsync(5 * MIN + 1);
    expect(await elsewhere()).toBe("1");
  });

  it("never gives this device's copy back to an older save signed late", async () => {
    const { saves, signer } = open();
    const real = signer.save;
    let go = () => {};
    signer.save = async (slot, data) => {
      if (data === "old") await new Promise<void>((done) => (go = done));
      return real(slot, data);
    };
    const old = saves.save("old");
    await saves.save("new");
    go();
    await old;
    expect(await saves.load()).toMatchObject({ data: "new" });
  });
});
