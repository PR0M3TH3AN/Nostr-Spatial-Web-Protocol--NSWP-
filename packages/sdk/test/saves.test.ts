import { BITRELAY, LIVE_RELAYS, finalizeEvent, getConversationKey, getPublicKey, openSave, saveAddress, sealSave, SAVE_KIND, verifyEvent, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendLastWords } from "../src/leaving.js";
import { forgetRelays, surelyNone } from "../src/relay-book.js";
import { createSaves, SAVE_NEWS } from "../src/saves.js";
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
    query: async function (this: { down: boolean }, asked: string[], filter: Filter) {
      const d = filter["#d"];
      return { events: kept.filter((e) => (!filter.kinds || filter.kinds.includes(e.kind)) && (!filter.authors || filter.authors.includes(e.pubkey)) && (!d || e.tags.some((t) => t[0] === "d" && d.includes(t[1]!)))), relays: Object.fromEntries(asked.map((r) => [r, "eose"])) };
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

/**
 * Nobody's progress is lost to an older copy (docs/backlog/saves-kept-by-more-relays.md, 2026-12-21). Three relays that
 * each keep the newest they were sent and can be away one by one, and two devices.
 */
describe("a save and another device", () => {
  const R = ["wss://a.example", "wss://b.example", "wss://c.example"];
  beforeEach(() => forgetRelays());
  /** `list`: their own relay list; `usual`: the relays the world asks beside. */
  const world = ({ list, usual = R }: { list?: string[]; usual?: string[] } = {}) => {
    const theirs = list && finalizeEvent({ kind: 10002, created_at: 1_700_000_000, content: "", tags: list.map((r) => ["r", r]) }, KEY);
    let t = 1_800_000_000_000;
    const clock = () => (t += 10);
    const at: Record<string, NostrEvent> = {};
    const away = new Set<string>();
    /** Answers what it is asked, and takes nothing. */
    const full = new Set<string>();
    const sent: NostrEvent[] = [];
    let asked = 0;
    const query = async (rs: string[], f: Filter) => {
      asked++;
      const got = rs.filter((r) => !away.has(r) && at[r] && f.kinds?.includes(at[r]!.kind)).map((r) => at[r]!);
      if (theirs && f.kinds?.includes(10002) && rs.some((r) => !away.has(r))) got.push(theirs);
      return { events: [...new Map(got.map((e) => [e.id, e])).values()], relays: Object.fromEntries(rs.map((r) => [r, away.has(r) ? "timeout" : "eose"])) };
    };
    const publish = async (rs: string[], e: NostrEvent) => {
      sent.push(e);
      for (const r of rs) if (!away.has(r) && !full.has(r) && (at[r]?.created_at ?? 0) < e.created_at) at[r] = e;
      return { relays: Object.fromEntries(rs.map((r) => [r, away.has(r) ? "timeout" : full.has(r) ? "rejected: full" : "ok"])) };
    };
    const signer = signerFor("https://w.example", clock);
    const signed: string[] = [];
    const real = signer.save;
    signer.save = async (slot, data) => {
      signed.push(data);
      return real(slot, data);
    };
    const said: string[] = [];
    const open = (storage: ReturnType<typeof device> | null, who: typeof signer | null = signer) =>
      createSaves({ signer: who as unknown as WorldSigner | null, storage, now: clock, query: query as never, publish: publish as never, relays: usual, page: null, onNews: (w) => void said.push(w) });
    return {
      at, away, full, sent, signed, said, signer, open,
      later: (min = 60) => void (t += min * 60_000),
      asked: () => asked,
      /** What the account holds: read by a device that never was here. */
      account: async () => (await open(null).load())?.data ?? null,
      cut: () => R.forEach((r) => away.add(r)),
      back: () => (away.clear(), full.clear()),
    };
  };
  const rest = () => new Promise((done) => setTimeout(done, 30));
  /** A played, then B went on: what each has, an hour apart. */
  const twoDevices = async (w: ReturnType<typeof world>, thin = false) => {
    const [A, B] = [device(), device()];
    // With `thin`, one relay alone ever took any of it.
    if (thin) R.slice(1).forEach((r) => w.full.add(r));
    await w.open(A).save("from A");
    w.later();
    const b = w.open(B);
    expect((await b.load())?.data).toBe("from A");
    expect(await b.save("further, on B")).toMatchObject({ kept: "account" });
    w.back();
    w.later();
    return { A, B };
  };

  it("opening the old device with the network away sends nothing, says so, and the newer save lives", async () => {
    const w = world();
    const { A } = await twoDevices(w);
    w.cut();
    w.signed.length = 0;
    const a = w.open(A);
    expect(await a.load()).toMatchObject({ data: "from A", from: "device", away: true });
    expect(w.said).toEqual([SAVE_NEWS.away]);
    await rest();
    w.back();
    await a.flush();
    w.later();
    await rest();
    expect(w.signed).toEqual([]);
    expect(await w.account()).toBe("further, on B");
    expect(await w.open(A).load()).toEqual({ data: "further, on B", at: expect.any(Number), from: "account" });
  });

  it("nor does it where the only relay with the newer one is away", async () => {
    const w = world();
    const { A } = await twoDevices(w, true);
    w.away.add(R[0]!);
    w.signed.length = 0;
    const a = w.open(A);
    expect((await a.load())?.data).toBe("from A");
    await a.flush();
    await rest();
    w.back();
    expect(w.signed).toEqual([]);
    expect(await w.account()).toBe("further, on B");
  });

  it("nor from a copy kept by an older kit, which noted neither", async () => {
    const w = world();
    const { A } = await twoDevices(w);
    for (const [k, v] of A.m) {
      const { data, at } = JSON.parse(v) as { data: string; at: number };
      A.m.set(k, JSON.stringify({ data, at }));
    }
    w.cut();
    w.signed.length = 0;
    const a = w.open(A);
    await a.load();
    w.back();
    await a.load();
    await a.flush();
    await rest();
    expect(w.signed).toEqual([]);
    expect(await w.account()).toBe("further, on B");
  });

  it("a save made offline still goes up, as it was signed, when the world is next opened", async () => {
    const w = world();
    const A = device();
    await w.open(A).save("1");
    w.later();
    w.cut();
    const a = w.open(A);
    await a.load();
    expect(await a.save("2, offline")).toMatchObject({ kept: "device" });
    const offline = JSON.parse(A.m.get(`nswp:save:${me}:main`)!) as { event: NostrEvent };
    w.later();
    w.back();
    w.signed.length = 0;
    const again = w.open(A);
    expect(await again.load()).toMatchObject({ data: "2, offline", from: "device" });
    await again.flush();
    await rest();
    expect(w.signed).toEqual([]);
    expect(w.sent.at(-1)!.id).toBe(offline.event.id);
    expect(await w.account()).toBe("2, offline");
    expect(again.others()).toEqual([]);
    // And it is with the account now: nothing goes again.
    const n = w.sent.length;
    const third = w.open(A);
    await third.load();
    await third.flush();
    expect(w.sent.length).toBe(n);
  });

  it("in the same visit too, once the network is back", async () => {
    vi.useFakeTimers();
    try {
      const w = world();
      w.cut();
      const a = w.open(device());
      const saving = a.save("1");
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await saving).toMatchObject({ kept: "device" });
      w.back();
      const account = async () => {
        const got = w.account();
        await vi.advanceTimersByTimeAsync(2000);
        return got;
      };
      expect(await account()).toBeNull();
      await vi.advanceTimersByTimeAsync(300_000);
      expect(await account()).toBe("1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("where both went on, the newer is used and the other kept: made offline here, then found there", async () => {
    const w = world();
    const { A } = await twoDevices(w);
    w.cut();
    const a = w.open(A);
    await a.load();
    await a.save("and on, on A");
    w.later();
    w.back();
    const again = w.open(A);
    expect((await again.load())?.data).toBe("and on, on A");
    expect(again.others()).toMatchObject([{ slot: "main", data: "further, on B" }]);
    expect(w.said.at(-1)).toBe(SAVE_NEWS.otherKept);
    await again.flush();
    expect(await w.account()).toBe("and on, on A");
    // The player goes back to it: it is the save, everywhere, and the one there was is kept in its place.
    const [other] = again.others();
    expect(await again.useOther("main", other!.at)).toMatchObject({ kept: "account" });
    expect(await w.account()).toBe("further, on B");
    expect(again.others()).toMatchObject([{ data: "and on, on A" }]);
    // The state still running can't go over it, until the slot is loaded again.
    await again.save("the old state, as the page goes", undefined, { now: true });
    expect(await w.account()).toBe("further, on B");
    expect((await again.load())?.data).toBe("further, on B");
    w.later();
    expect(await again.save("on from there", undefined, { now: true })).toMatchObject({ kept: "account" });
    expect(await w.account()).toBe("on from there");
  });

  it("where both went on and theirs is the newer, this device's is the one kept", async () => {
    const w = world();
    const { A, B } = await twoDevices(w);
    w.cut();
    const a = w.open(A);
    await a.load();
    await a.save("and on, on A");
    w.back();
    w.later();
    const b = w.open(B);
    await b.load();
    await b.save("further still, on B", undefined, { now: true });
    const again = w.open(A);
    expect(await again.load()).toMatchObject({ data: "further still, on B", from: "account" });
    expect(again.others()).toMatchObject([{ data: "and on, on A" }]);
    expect(w.said.at(-1)).toBe(SAVE_NEWS.hereKept);
    await again.flush();
    expect(await w.account()).toBe("further still, on B");
  });

  it("notices what another device sent while this page was open, before it sends over it", async () => {
    const w = world();
    const [A, B] = [device(), device()];
    const a = w.open(A);
    await a.save("1");
    w.later();
    const b = w.open(B);
    await b.load();
    await b.save("2, on B", undefined, { now: true });
    w.later();
    expect(await a.save("2, on A", undefined, { now: true })).toMatchObject({ kept: "account" });
    expect(await w.account()).toBe("2, on A");
    expect(a.others()).toMatchObject([{ data: "2, on B" }]);
    // One device going on by itself is never told of another's.
    w.later();
    await a.save("3, on A", undefined, { now: true });
    expect(a.others()).toHaveLength(1);
  });

  it("as they leave, a save their relays were never asked about stays here for the next visit", async () => {
    const w = world();
    const { A } = await twoDevices(w);
    w.cut();
    const a = w.open(A);
    await a.load();
    await a.save("and on, on A");
    w.back();
    await a.flush();
    expect(await w.account()).toBe("further, on B");
    const again = w.open(A);
    expect((await again.load())?.data).toBe("and on, on A");
    expect(again.others()).toMatchObject([{ data: "further, on B" }]);
  });

  it("a new game on a new device never goes over the account's on one relay's word", async () => {
    const w = world();
    // One relay alone has it; a new device hears "nothing here" from another, and the rest are silent.
    R.slice(1).forEach((r) => w.full.add(r));
    await w.open(device()).save("the account's");
    w.later();
    w.back();
    [R[0]!, R[2]!].forEach((r) => w.away.add(r));
    const a = w.open(device());
    expect(a.looked()).toBeNull();
    expect(await a.load()).toBeNull();
    expect(a.looked()).toBe("unreached");
    expect(w.said).toEqual([SAVE_NEWS.awayNone]);
    const n = w.sent.length;
    expect(await a.save("a new game")).toMatchObject({ kept: "device" });
    await a.flush();
    expect(w.sent).toHaveLength(n);
    w.back();
    // Everyone answers: the account's is found, and neither is dropped.
    expect(await a.save("a new game, on", undefined, { now: true })).toMatchObject({ kept: "account" });
    expect(a.others()).toMatchObject([{ data: "the account's" }]);
    expect(a.looked()).toBe("found");
    // Where there really is none, enough of them say so.
    const b = w.open(device());
    expect(await b.load("another")).toBeNull();
    expect(b.looked("another")).toBe("none");
  });

  it("too few relays for a whole visit: kept here and never said to be with the account, asked again, and sent in the end", async () => {
    vi.useFakeTimers();
    try {
      const w = world();
      const settled = async <T>(p: Promise<T>): Promise<T> => {
        await vi.advanceTimersByTimeAsync(20_000);
        return p;
      };
      R.slice(1).forEach((r) => w.away.add(r));
      const A = device();
      const a = w.open(A);
      expect(await settled(a.load())).toBeNull();
      expect(w.said).toEqual([SAVE_NEWS.awayNone]);
      const saved = await settled(a.save("a new game"));
      expect(saved).toEqual({ kept: "device", said: "Saved on this device. It didn't reach your account this time." });
      const id = (JSON.parse(A.m.get(`nswp:save:${me}:main`)!) as { event: NostrEvent }).event.id;
      // The same visit: asked again five minutes on, and still held; pressed for, it still says so.
      const n = w.asked();
      w.later(5);
      await vi.advanceTimersByTimeAsync(300_000);
      expect(w.asked()).toBeGreaterThan(n);
      expect(await settled(a.save("a new game", undefined, { now: true }))).toMatchObject({ kept: "device" });
      await settled(a.flush());
      expect(w.sent).toEqual([]);
      // The next visit, no better: still here, still held.
      w.later();
      const b = w.open(A);
      expect(await settled(b.load())).toMatchObject({ data: "a new game", from: "device", away: true });
      await settled(b.flush());
      expect(w.sent).toEqual([]);
      // Enough of them answer, in that same visit: it goes by itself, as it was signed.
      w.back();
      w.later(5);
      await vi.advanceTimersByTimeAsync(330_000);
      expect(w.sent.length).toBeGreaterThan(0);
      expect(await settled(w.account())).toBe("a new game");
      expect(w.sent.every((e) => e.id === w.sent[0]!.id)).toBe(true);
      expect(id).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  const D = (n: number, up: number) => Array.from({ length: n }, (_, i) => `wss://${i < up ? "up" : "dead"}${i}.example`);
  const four = [...R, "wss://d.example"];
  it.each([
    ["one relay of their own", D(1, 1), four],
    ["two", D(2, 2), four],
    ["two, both the world's as well", D(2, 2), D(2, 2)],
    ["one, and it is all the world asks", D(1, 1), D(1, 1)],
    ["four, two of them dead", D(4, 2), four],
    ["six, four of them dead", D(6, 2), four],
  ])("a new game reaches the account of someone with %s, at once", async (_, list, usual) => {
    const w = world({ list, usual });
    list.filter((r) => r.includes("dead")).forEach((r) => w.away.add(r));
    const a = w.open(device());
    expect(await a.load()).toBeNull();
    expect(a.looked()).toBe("none");
    expect(await a.save("a new game")).toMatchObject({ kept: "account" });
  });

  it.each([
    ["eight, six of them dead", D(8, 2), four],
    ["four, two of them dead, and the world asks no others", D(4, 2), D(4, 2)],
    ["two, one of them dead, and the world asks no others", D(2, 1), D(2, 1)],
  ])("and of someone with %s, once those have been silent three times over a day", async (_, list, usual) => {
    const w = world({ list, usual });
    list.filter((r) => r.includes("dead")).forEach((r) => w.away.add(r));
    const A = device();
    const a = w.open(A);
    expect(await a.save("a new game")).toMatchObject({ kept: "device" });
    w.later(23 * 60);
    expect(await w.open(A).save("on", undefined, { now: true })).toMatchObject({ kept: "device" });
    w.later(2 * 60);
    expect(await w.open(A).save("and on", undefined, { now: true })).toMatchObject({ kept: "account" });
  });

  describe("a relay's say in whether there is a save", () => {
    const H = 3600_000;
    const T = 1_800_000_000_000;
    const [one, two, slow] = R as [string, string, string];
    /** Two of three answer, the third doesn't: enough only once the third has no say. */
    const silent = (at: number) => surelyNone({ [one]: "eose", [two]: "eose", [slow]: "timeout" }, T + at);
    const store = (kept?: unknown) => {
      const d = device();
      if (kept !== undefined) d.setItem("nswp:relays:silent", typeof kept === "string" ? kept : JSON.stringify(kept));
      vi.stubGlobal("localStorage", d);
      return () => JSON.parse(d.getItem("nswp:relays:silent") ?? "null") as unknown;
    };
    afterEach(() => vi.unstubAllGlobals());

    it("is kept after two silences, though they are 14 days apart", () => {
      const kept = store();
      expect(silent(0)).toBe(false);
      expect(silent(14 * 24 * H)).toBe(false);
      expect(kept()).toEqual({ [slow]: { since: T, last: T + 14 * 24 * H, times: 2 } });
    });

    it("is lost after three on different days, and had again at one answer", () => {
      const kept = store();
      expect([0, 24 * H, 48 * H].map(silent)).toEqual([false, false, true]);
      expect(surelyNone({ [one]: "eose", [two]: "timeout", [slow]: "eose" }, T + 49 * H)).toBe(false);
      expect(kept()).toEqual({ [two]: { since: T + 49 * H, last: T + 49 * H, times: 1 } });
      expect(silent(50 * H)).toBe(false);
    });

    it("counts ten reloads in five minutes as one silence, and three in one evening as too soon", () => {
      const kept = store();
      for (let i = 0; i < 10; i++) expect(silent(i * 30_000)).toBe(false);
      expect(kept()).toEqual({ [slow]: { since: T, last: T, times: 1 } });
      expect(silent(24 * H)).toBe(false);
      for (let i = 0; i < 10; i++) expect(silent(24 * H + i * 30_000)).toBe(false);
      expect(silent(25 * H)).toBe(true);
      store();
      forgetRelays();
      expect([0, 1, 2, 3].map((h) => silent(h * H))).toEqual([false, false, false, false]);
    });

    it("with the person's own relays named, is every one of theirs, and nobody else's word", () => {
      store();
      const spares = Object.fromEntries([1, 2, 3, 4].map((n) => [`wss://spare-${n}.example`, "eose"]));
      const BITRELAY = "wss://relay.bitblocks.network";
      // Four backups and one of theirs say nothing: the other one of theirs may have it.
      expect(surelyNone({ [one]: "eose", [slow]: "timeout", ...spares }, T, [one, slow])).toBe(false);
      expect(surelyNone({ [one]: "timeout", [slow]: "timeout", ...spares }, T, [one, slow])).toBe(false);
      expect(surelyNone({ [one]: "eose", [two]: "eose", [slow]: "timeout" }, T, [one, `${two}/`])).toBe(true);
      // One of theirs never asked, or none of theirs named, is no answer. One that lets nobody read has no say.
      expect(surelyNone({ [one]: "eose" }, T, [one, two])).toBe(false);
      expect(surelyNone(spares, T, [])).toBe(false);
      expect(surelyNone({ [one]: "eose", [two]: "closed: auth-required: sign in" }, T, [one, two])).toBe(true);
      // BitRelay beside others isn't counted, either way; alone it is.
      expect([surelyNone({ [one]: "timeout", [BITRELAY]: "eose" }, T, [one, BITRELAY]), surelyNone({ [one]: "eose", [BITRELAY]: "timeout" }, T, [one, BITRELAY]), surelyNone({ [BITRELAY]: "eose" }, T, [BITRELAY])]).toEqual([false, true, true]);
    });

    it("waits for one of theirs that is silent until it has been so three times over a day", () => {
      store();
      const at = (h: number) => surelyNone({ [one]: "eose", [slow]: "timeout" }, T + h * H, [one, slow]);
      expect([at(0), at(23), at(25)]).toEqual([false, false, true]);
    });

    it("reads a number, as first kept, as one silence, and anything broken as none", () => {
      store({ [slow]: T });
      expect([24 * H, 48 * H].map(silent)).toEqual([false, true]);
      for (const bad of [{ [slow]: "x" }, { [slow]: { since: 1, last: 2 } }, { [slow]: { since: 5, last: 2, times: 9 } }, { [slow]: null }, [1], "{oh", { [slow]: { since: T + 99 * H, last: T + 99 * H, times: 9 } }]) {
        store(bad);
        expect(silent(0)).toBe(false);
        expect(silent(24 * H)).toBe(false);
      }
    });
  });

  it("keeps the account's newer save from an older game where its one relay was slow twice, two weeks apart", async () => {
    const w = world();
    R.slice(0, 2).forEach((r) => w.full.add(r));
    await w.open(device()).save("the account's");
    w.back();
    w.away.add(R[2]!);
    const A = device();
    expect(await w.open(A).load()).toBeNull();
    w.later(14 * 24 * 60);
    const a = w.open(A);
    expect(await a.load()).toBeNull();
    expect(await a.save("a new game")).toMatchObject({ kept: "device" });
  });

  it("BitRelay's word alone sends nothing: not a new game, nor one that goes on from the account's save", async () => {
    const usual = [BITRELAY, ...LIVE_RELAYS];
    const w = world({ usual });
    LIVE_RELAYS.forEach((r) => w.away.add(r));
    const a = w.open(device());
    expect(await a.load()).toBeNull();
    expect(a.looked()).toBe("unreached");
    expect(await a.save("a new game")).toMatchObject({ kept: "device" });
    expect(w.sent).toEqual([]);
  });

  it("three of the usual four with BitRelay silent: a new game goes at once", async () => {
    const w = world({ usual: [BITRELAY, ...LIVE_RELAYS] });
    w.away.add(BITRELAY);
    const a = w.open(device());
    expect(await a.load()).toBeNull();
    expect(await a.save("a new game")).toMatchObject({ kept: "account" });
  });

  it("half is not enough: with six asked, the three silent ones may be the three that have it", async () => {
    const six = [...four, "wss://e.example", "wss://f.example"];
    const w = world({ list: six, usual: six });
    six.slice(3).forEach((r) => w.full.add(r));
    await w.open(device()).save("the account's");
    w.later();
    w.back();
    six.slice(0, 3).forEach((r) => w.away.add(r));
    const a = w.open(device());
    expect(await a.load()).toBeNull();
    expect(a.looked()).toBe("unreached");
    expect(await a.save("a new game")).toMatchObject({ kept: "device" });
  });

  it("a network that is away says nothing of any relay: a day of it wins nobody a say", async () => {
    const w = world();
    const A = device();
    w.cut();
    await w.open(A).save("a new game");
    w.later(25 * 60);
    w.back();
    R.slice(1).forEach((r) => w.away.add(r));
    expect(await w.open(A).save("on", undefined, { now: true })).toMatchObject({ kept: "device" });
  });

  it("an older save that turns up after a new game was begun: the game being played goes on, the older is offered", async () => {
    const w = world();
    R.slice(1).forEach((r) => w.full.add(r));
    await w.open(device()).save("the old game");
    w.back();
    w.later();
    [R[0]!, R[2]!].forEach((r) => w.away.add(r));
    const C = device();
    const c = w.open(C);
    expect(await c.load()).toBeNull();
    await c.save("a new game");
    w.back();
    w.later();
    expect(await c.save("a new game, on", undefined, { now: true })).toMatchObject({ kept: "account" });
    expect(w.said).toEqual([SAVE_NEWS.awayNone, SAVE_NEWS.otherKept]);
    expect(c.others()).toMatchObject([{ slot: "main", data: "the old game" }]);
    // At the next visit too, and it can still be gone back to.
    w.later();
    const next = w.open(C);
    expect(await next.load()).toMatchObject({ data: "a new game, on" });
    expect(next.others()).toMatchObject([{ data: "the old game" }]);
    expect(await next.useOther("main", next.others()[0]!.at)).toMatchObject({ kept: "account" });
    expect(await w.account()).toBe("the old game");
    expect(next.others()).toMatchObject([{ data: "a new game, on" }]);
  });

  it("a guest's save is taken up only once their relays were asked, and the account's own is kept", async () => {
    const w = world();
    await w.open(device()).save("the account's");
    w.later();
    const A = device();
    await w.open(A, null).save("a guest's, later");
    w.cut();
    w.signed.length = 0;
    const a = w.open(A);
    expect(await a.load()).toMatchObject({ data: "a guest's, later", away: true });
    await a.flush();
    await rest();
    expect(w.signed).toEqual([]);
    w.back();
    const again = w.open(A);
    await again.load();
    await rest();
    expect(await w.account()).toBe("a guest's, later");
    expect(again.others()).toMatchObject([{ data: "the account's" }]);
    // Once: neither is offered again to the next visit.
    const n = w.sent.length;
    const third = w.open(A);
    expect(await third.load()).toMatchObject({ data: "a guest's, later", from: "account" });
    await third.flush();
    expect(w.sent.length).toBe(n);
  });

  it("the very save the account has isn't signed again as if it were new", async () => {
    const w = world();
    const A = device();
    await w.open(A).save("same");
    w.later();
    w.signed.length = 0;
    const a = w.open(A);
    await a.load();
    expect(await a.save("same", undefined, { now: true })).toEqual({ kept: "account", said: "Saved to your account." });
    expect(w.signed).toEqual([]);
  });

  it("one too few relays took goes to the others at the next visit, as it is", async () => {
    const w = world();
    const A = device();
    R.slice(1).forEach((r) => w.full.add(r));
    expect(await w.open(A).save("x")).toMatchObject({ kept: "account" });
    const id = w.at[R[0]!]!.id;
    w.back();
    w.away.add(R[0]!);
    w.later();
    w.signed.length = 0;
    const a = w.open(A);
    expect(await a.load()).toMatchObject({ data: "x", from: "device" });
    await a.flush();
    await rest();
    expect(w.signed).toEqual([]);
    expect(R.map((r) => w.at[r]?.id)).toEqual([id, id, id]);
  });

  it("keeps the newest three set aside, and says what happened once", async () => {
    const w = world();
    const A = device();
    const a = w.open(A);
    await a.save("0");
    for (let i = 1; i <= 5; i++) {
      w.later();
      const b = w.open(device());
      await b.load();
      await b.save(`B ${i}`, undefined, { now: true });
      w.later();
      await a.save(`A ${i}`, undefined, { now: true });
    }
    expect(a.others().map((o) => o.data)).toEqual(["B 5", "B 4", "B 3"]);
    expect(w.said.filter((s) => s === SAVE_NEWS.otherKept)).toHaveLength(1);
    w.later(31 * 24 * 60);
    expect(a.others()).toEqual([]);
  });
});
