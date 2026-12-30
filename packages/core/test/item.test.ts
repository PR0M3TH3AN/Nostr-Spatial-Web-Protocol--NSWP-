import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { buildItem, buildWorldEvent, cleanItemsRule, finalizeEvent, getPublicKey, ITEM_CARRIES, ITEM_KIND, ITEM_LIMITS, ITEM_MOMENTS, itemBox, itemsWords, parseItem, parseWorldEvent, PLAY_LIMITS, RELOAD_WORDS, SEND_FLIGHT_LIMITS, signClass, type ItemGrip, type ItemInput } from "../src/index.js";

const KEY = sha256(utf8ToBytes("nswp item test key"));
const maker = getPublicKey(KEY);
const HASH = "a".repeat(64);
const T = 1_800_000_000;
const lantern: ItemInput = {
  d: "brass-lantern",
  title: "Brass lantern",
  summary: "A lantern that swings as you walk.",
  model: { url: `https://items.example/${HASH}.glb`, sha256: HASH },
  thumb: { url: `https://items.example/${"b".repeat(64)}.webp`, sha256: "b".repeat(64) },
  size: [0.18, 0.42, 0.18],
  colliders: [{ shape: "box", centre: [0, 0.21, 0], size: [0.18, 0.42, 0.18] }],
  clips: { idle: "Swing", use: "Flare" },
  behaviors: ["holdable"],
  fits: ["hand-right", "place", "hand-left"],
  script: { url: `https://items.example/${"c".repeat(64)}.js`, sha256: "c".repeat(64) },
  license: "CC-BY-4.0",
};
const signed = (o: ItemInput) => finalizeEvent(buildItem({ ...o, now: T })!, KEY);

describe("an item's description", () => {
  it("says what the thing is, and names every file with its hash", () => {
    const e = signed(lantern);
    expect(e.kind).toBe(ITEM_KIND);
    expect(parseItem(e)).toEqual({
      maker,
      id: `37303:${maker}:brass-lantern`,
      d: "brass-lantern",
      title: "Brass lantern",
      summary: "A lantern that swings as you walk.",
      model: lantern.model,
      thumb: lantern.thumb,
      size: [0.18, 0.42, 0.18],
      colliders: lantern.colliders,
      clips: { idle: "Swing", use: "Flare" },
      behaviors: ["holdable"],
      fits: ["place", "hand-left", "hand-right"],
      use: "anyone",
      guests: true,
      script: lantern.script,
      sounds: {},
      sends: [],
      rounds: [],
      plays: {},
      effects: [],
      does: {},
      tints: [],
      aim: null,
      grips: [],
      carry: null,
      muzzle: null,
      license: "CC-BY-4.0",
      at: T,
    });
    expect(e.tags.find((t) => t[0] === "model")).toEqual(["model", lantern.model.url, "glb", HASH]);
  });

  it("is the least it can be: a name, a title, a model and a size", () => {
    const plain = parseItem(signed({ d: "chair", title: "Chair", model: lantern.model, size: [0.5, 0.9, 0.5] }))!;
    expect(plain).toMatchObject({ summary: "", thumb: null, colliders: [], clips: {}, behaviors: [], fits: [], use: "anyone", script: null });
    expect(parseItem(signed({ d: "ticket", title: "Ticket", model: lantern.model, size: [0.1, 0.1, 0.1], use: "granted" }))!.use).toBe("granted");
  });

  it("is not written with anything that couldn't be used", () => {
    const bad = (o: Partial<ItemInput>) => buildItem({ ...lantern, ...o, now: T });
    expect(bad({ d: "Brass Lantern" })).toBeNull();
    expect(bad({ title: "  " })).toBeNull();
    expect(bad({ model: { url: "http://items.example/a.glb", sha256: HASH } })).toBeNull();
    expect(bad({ model: { url: lantern.model.url, sha256: "not a hash" } })).toBeNull();
    expect(bad({ size: [0.2, 0, 0.2] })).toBeNull();
    expect(bad({ size: [0.2, ITEM_LIMITS.metres + 1, 0.2] })).toBeNull();
    expect(bad({ script: { url: "javascript:alert(1)", sha256: HASH } })).toBeNull();
    expect(bad({ colliders: [{ shape: "sphere", centre: [0, 0, 0], radius: -1 }] })).toBeNull();
    expect(bad({ clips: { idle: "<script>" } })).toBeNull();
  });

  it("is read without what a reader doesn't understand, and not at all without a usable model", () => {
    const e = signed(lantern);
    const withMore = { ...e, tags: [...e.tags, ["behavior", "explodes"], ["collider", "blob", "0 0 0", "1"], ["clip", "dance", "Jig"], ["fits", "tail"]] };
    expect(parseItem(withMore)).toMatchObject({ behaviors: ["holdable"], colliders: lantern.colliders, clips: { idle: "Swing", use: "Flare" } });
    const drop = (name: string) => ({ ...e, tags: e.tags.filter((t) => t[0] !== name) });
    expect(parseItem(drop("model"))).toBeNull();
    expect(parseItem(drop("size"))).toBeNull();
    expect(parseItem(drop("title"))).toBeNull();
    expect(parseItem({ ...e, tags: e.tags.map((t) => (t[0] === "model" ? ["model", t[1]!, "fbx", t[3]!] : t)) })).toBeNull();
    expect(parseItem({ ...e, kind: 1 })).toBeNull();
    // A script that isn't an https address with a hash is left out; the item is still an item.
    expect(parseItem({ ...e, tags: e.tags.map((t) => (t[0] === "script" ? ["script", "data:text/javascript,alert(1)", HASH] : t)) })!.script).toBeNull();
  });

  it("is its maker's to sign, and never a world's", () => {
    expect(signClass(ITEM_KIND)).toBe("careful");
  });
});

describe("where an item is held from (grip, carry, muzzle)", () => {
  // A blaster, its grip under its back and a second hand cupped under the first, and a lantern by its handle.
  const blaster: ItemInput = {
    d: "dart-blaster",
    title: "Dart blaster",
    model: lantern.model,
    size: [0.075, 0.24, 0.306],
    behaviors: ["holdable"],
    fits: ["hand-right"],
    sends: [{ name: "dart", model: lantern.model, size: [0.02, 0.02, 0.08] }],
    aim: { at: [0, 0.217, -0.076], zoom: 0.6 },
  };
  const main: ItemGrip = { at: [0.0225, 0.056, 0.108], palm: [-1, 0, 0], fingers: [0, -0.35, -1], close: "wrap", trigger: [0, 0.092, 0.053] };
  const cupped: ItemGrip = { at: [0, -0.01, 0.105], palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: 0.5 };
  const withTags = (o: ItemInput, more: string[][]) => {
    const e = signed(o);
    return finalizeEvent({ kind: e.kind, created_at: e.created_at, content: "", tags: [...e.tags, ...more] }, KEY);
  };

  it("is written as its maker says, the grips' extras as words after the four, and read back the same", () => {
    const e = signed({ ...blaster, grips: [main, cupped], carry: "aimed", muzzle: [0, 0.141, -0.153] });
    expect(e.tags.filter((t) => ["grip", "carry", "muzzle"].includes(t[0]!))).toEqual([
      ["grip", "0.023 0.056 0.108", "-1 0 0", "0 -0.35 -1", "wrap", "trigger=0 0.092 0.053"],
      ["grip", "0 -0.01 0.105", "0 1 0", "1 0.25 0", "flat", "closed=0.5"],
      ["carry", "aimed"],
      ["muzzle", "0 0.141 -0.153"],
    ]);
    const read = parseItem(e)!;
    expect(read.grips).toEqual([{ ...main, at: [0.023, 0.056, 0.108] }, cupped]);
    expect([read.carry, read.muzzle]).toEqual(["aimed", [0, 0.141, -0.153]]);
  });

  it("puts the main hand's grip first: of two, the one further toward -x is the left hand's", () => {
    const left: ItemGrip = { at: [-0.2, 0, 0.1], palm: [0, 1, 0], fingers: [0, 0, -1], close: "flat" };
    const right: ItemGrip = { ...left, at: [0.2, 0, 0.1] };
    const box = { ...lantern, size: [0.5, 0.3, 0.4] as [number, number, number], colliders: [] };
    expect(parseItem(signed({ ...box, grips: [left, right] }))!.grips.map((g) => g.at[0])).toEqual([0.2, -0.2]);
    expect(parseItem(signed({ ...box, grips: [right, left] }))!.grips.map((g) => g.at[0])).toEqual([0.2, -0.2]);
  });

  it("knows each carry on the closed list; says none where it doesn't say", () => {
    for (const carry of ITEM_CARRIES) expect(parseItem(signed({ ...lantern, carry }))!.carry).toBe(carry);
    expect(parseItem(signed(lantern))).toMatchObject({ grips: [], carry: null, muzzle: null });
  });

  it("is never written out of the limits", () => {
    const at = (g: Partial<ItemGrip>) => buildItem({ ...blaster, grips: [{ ...main, ...g }], now: T });
    expect(at({})).not.toBeNull();
    expect(buildItem({ ...blaster, grips: [main, cupped, cupped], now: T })).toBeNull();
    expect(buildItem({ ...blaster, grips: [], now: T })).toBeNull();
    expect(at({ at: [0, 0.056, 0.4] })).toBeNull(); // more than 0.1 m outside its box
    expect(at({ fingers: [-1, 0.2, 0] })).toBeNull(); // palm and fingers under 30 degrees apart
    expect(at({ palm: [0, 0, 0] })).toBeNull();
    expect(at({ closed: 1.5 })).toBeNull();
    expect(at({ trigger: [0, 0, 0.6] })).toBeNull();
    expect(at({ close: "grab" as ItemGrip["close"] })).toBeNull();
    expect(buildItem({ ...blaster, carry: "juggled" as never, now: T })).toBeNull();
    expect(buildItem({ ...blaster, muzzle: [0, 0.1, -0.6], now: T })).toBeNull();
    // A muzzle only on a thing that sends something.
    expect(buildItem({ ...lantern, muzzle: [0, 0.4, -0.05], now: T })).toBeNull();
  });

  it("is read without the one tag out of the limits, never without the note: an unknown close is wrap, an unknown carry is none", () => {
    const e = withTags(blaster, [
      ["grip", "0 0.05 0.1", "-1 0 0", "0 -0.35 -1", "squeeze", "grip-strength=9"],
      ["grip", "0 0.05 0.9", "-1 0 0", "0 0 -1", "wrap"],
      ["carry", "juggled"],
      ["muzzle", "0 0.1 -0.9"],
    ]);
    const read = parseItem(e)!;
    expect(read.title).toBe("Dart blaster");
    expect(read.grips).toEqual([{ at: [0, 0.05, 0.1], palm: [-1, 0, 0], fingers: [0, -0.35, -1], close: "wrap" }]);
    expect([read.carry, read.muzzle]).toEqual([null, null]);
    // A bad extra drops its grip; more than two grips aren't read; a muzzle on a thing that sends nothing is none.
    expect(parseItem(withTags(blaster, [["grip", "0 0.05 0.1", "-1 0 0", "0 0 -1", "wrap", "closed=2"]]))!.grips).toEqual([]);
    const three = Array.from({ length: 3 }, (_, i) => ["grip", `0 0.05 ${0.1 - i * 0.01}`, "-1 0 0", "0 0 -1", "wrap"]);
    expect(parseItem(withTags(blaster, three))!.grips).toHaveLength(ITEM_LIMITS.grips);
    expect(parseItem(withTags(lantern, [["muzzle", "0 0.4 0"]]))!.muzzle).toBeNull();
  });

  it("is held within its box: from its colliders, else its size about the middle of its base", () => {
    expect(itemBox({ size: [0.075, 0.24, 0.306], colliders: [] })).toEqual({ min: [-0.0375, 0, -0.153], max: [0.0375, 0.24, 0.153] });
    expect(itemBox({ size: [1, 1, 1], colliders: [{ shape: "sphere", centre: [0, 0.1, 0], radius: 0.1 }, { shape: "box", centre: [0.2, 0.1, 0], size: [0.1, 0.2, 0.1] }] })).toEqual({ min: [-0.1, 0, -0.1], max: [0.25, 0.2, 0.1] });
  });
});

describe("an item's numbers, rounds and moments, as data (docs/plans/games-with-items.md, 1 and 5)", () => {
  const file = (c: string) => ({ url: `https://items.example/${c.repeat(64)}.ogg`, sha256: c.repeat(64) });
  const blaster: ItemInput = {
    d: "dart-blaster",
    title: "Dart blaster",
    model: lantern.model,
    size: [0.075, 0.24, 0.306],
    behaviors: ["holdable"],
    sounds: { fire: file("1"), reload: file("2"), equip: file("3"), unequip: file("4") },
    sends: [{ name: "dart", model: lantern.model, size: [0.02, 0.02, 0.09], lands: "fire", trail: 0.22, speed: 40, stick: 3, spread: 0.015 }],
    rounds: [{ of: "dart", count: 5, reload: 1.4, every: 0.3 }],
    clips: { use: "fire", reload: "reload", rounds: "pose#" },
    plays: { use: "fire", reload: "reload", held: "equip", away: "unequip" },
  };
  const withTags = (o: ItemInput, more: string[][], drop: string[] = []) => {
    const e = signed(o);
    return finalizeEvent({ kind: e.kind, created_at: e.created_at, content: "", tags: [...e.tags.filter((t) => !drop.includes(t[0]!)), ...more] }, KEY);
  };

  it("are written as words after a send's sounds, a `rounds` and `plays` of their own, and read back the same", () => {
    const e = signed(blaster);
    expect(e.tags.find((t) => t[0] === "sends")!.slice(6)).toEqual(["lands=fire", "trail=0.22", "speed=40", "stick=3", "spread=0.015"]);
    expect(e.tags.filter((t) => ["rounds", "plays"].includes(t[0]!) || (t[0] === "clip" && ["reload", "rounds"].includes(t[1]!)))).toEqual([
      ["clip", "reload", "reload"],
      ["clip", "rounds", "pose#"],
      ["rounds", "dart", "5", "reload=1.4", "every=0.3"],
      ["plays", "held", "equip"],
      ["plays", "use", "fire"],
      ["plays", "reload", "reload"],
      ["plays", "away", "unequip"],
    ]);
    const read = parseItem(e)!;
    expect(read.sends[0]).toMatchObject({ speed: 40, stick: 3, spread: 0.015 });
    expect(read.rounds).toEqual([{ of: "dart", count: 5, reload: 1.4, every: 0.3 }]);
    expect(read.clips).toEqual({ use: "fire", reload: "reload", rounds: "pose#" });
    expect(read.plays).toEqual({ use: "fire", reload: "reload", held: "equip", away: "unequip" });
    expect(ITEM_LIMITS.clips).toBe(16);
    // What a send may say is what anything may fly by.
    expect([SEND_FLIGHT_LIMITS.speed, SEND_FLIGHT_LIMITS.stick, SEND_FLIGHT_LIMITS.spread]).toEqual([PLAY_LIMITS.speed, PLAY_LIMITS.stick, PLAY_LIMITS.spread]);
    expect(ITEM_MOMENTS).toEqual(["idle", "touch", "held", "move", "use", "reload", "reloaded", "empty", "away", "rounds"]);
  });

  it("a `rounds` may say how it is reloaded in a headset, in three words, and one that doesn't reads as it always has", () => {
    const plain = { of: "dart", count: 5, reload: 1.4, every: 0.3 };
    const saying = (words: object) => ({ ...blaster, rounds: [{ ...plain, ...words }] }) as ItemInput;
    expect(RELOAD_WORDS).toEqual({ by: ["hand", "button", "itself"], from: ["shoulder", "hip", "chest"], dropped: ["kept", "gone"] });
    for (const [key, values] of Object.entries(RELOAD_WORDS))
      for (const value of values) {
        const e = signed(saying({ [key]: value }));
        expect(e.tags.find((t) => t[0] === "rounds")).toEqual(["rounds", "dart", "5", "reload=1.4", "every=0.3", `${key}=${value}`]);
        expect(parseItem(e)!.rounds).toEqual([{ ...plain, [key]: value }]);
      }
    const all = { by: "hand", from: "chest", dropped: "gone" };
    expect(signed(saying({ dropped: "gone", from: "chest", by: "hand" })).tags.find((t) => t[0] === "rounds")!.slice(5)).toEqual(["by=hand", "from=chest", "dropped=gone"]);
    expect(parseItem(signed(saying(all)))!.rounds).toEqual([{ ...plain, ...all }]);
    // An older note: nothing is made up for it.
    expect(parseItem(signed(blaster))!.rounds).toEqual([plain]);
    // A word from a later day, or nonsense, is left out by itself, and the rest is read; a maker's tool refuses to write it.
    for (const word of ["by=foot", "by=", "by", "by=Hand", "from=boot", "dropped=sold", "constructor=x", "later=yes"])
      expect(parseItem(withTags(blaster, [["rounds", "dart", "5", "reload=1.4", "every=0.3", word, "from=hip"]], ["rounds"]))!.rounds, word).toEqual([{ ...plain, from: "hip" }]);
    for (const words of [{ by: "foot" }, { by: "" }, { from: 1 }, { dropped: null }]) expect(buildItem({ ...saying(words), now: T }), JSON.stringify(words)).toBeNull();
  });

  it("are never written out of their limits", () => {
    const send = blaster.sends![0]!;
    const sending = (o: Partial<typeof send>) => buildItem({ ...blaster, sends: [{ ...send, ...o }], now: T });
    expect(sending({})).not.toBeNull();
    expect(sending({ speed: PLAY_LIMITS.speed + 1 })).toBeNull();
    expect(sending({ speed: 0 })).toBeNull();
    expect(sending({ stick: PLAY_LIMITS.stick + 1 })).toBeNull();
    expect(sending({ spread: PLAY_LIMITS.spread + 0.01 })).toBeNull();
    expect(sending({ lift: 0.6 })).toBeNull();
    const rounding = (r: Partial<NonNullable<ItemInput["rounds"]>[number]>) => buildItem({ ...blaster, rounds: [{ of: "dart", count: 5, ...r }], now: T });
    expect(rounding({ count: 0 })).toBeNull();
    expect(rounding({ count: 100 })).toBeNull();
    expect(rounding({ count: 2.5 })).toBeNull();
    expect(rounding({ reload: 0.05 })).toBeNull();
    expect(rounding({ every: 6 })).toBeNull();
    expect(rounding({ of: "ball" })).toBeNull();
    expect(buildItem({ ...blaster, rounds: [{ of: "dart", count: 5 }, { of: "dart", count: 6 }], now: T })).toBeNull();
    // A sound it doesn't have; a count's clip with no `#`, or one in another moment's.
    expect(buildItem({ ...blaster, plays: { use: "bang" }, now: T })).toBeNull();
    expect(buildItem({ ...blaster, clips: { rounds: "pose" }, now: T })).toBeNull();
    expect(buildItem({ ...blaster, clips: { use: "pose#" }, now: T })).toBeNull();
  });

  it("are read without the one word or tag out of their limits, never without the note", () => {
    const sendTag = signed(blaster).tags.find((t) => t[0] === "sends")!;
    const e = withTags(
      blaster,
      [
        [...sendTag.slice(0, 6), "lands=fire", "speed=900", "stick=3", "spread=x", "lift=0.2", "grip-strength=9"],
        ["rounds", "dart", "500"],
        ["rounds", "ball", "5"],
        ["plays", "use", "bang"],
        ["plays", "rounds", "fire"],
        ["plays", "juggle", "fire"],
        ["clip", "rounds", "pose"],
      ],
      ["sends", "rounds", "plays", "clip"],
    );
    const read = parseItem(e)!;
    expect(read.title).toBe("Dart blaster");
    expect(read.sends[0]).toMatchObject({ lands: "fire", stick: 3, lift: 0.2 });
    expect(read.sends[0]!.speed).toBeUndefined();
    expect(read.sends[0]!.spread).toBeUndefined();
    expect([read.rounds, read.plays, read.clips]).toEqual([[], {}, {}]);
    // The first `rounds` for a thing is the one read.
    expect(parseItem(withTags(blaster, [["rounds", "dart", "6"]]))!.rounds).toEqual([{ of: "dart", count: 5, reload: 1.4, every: 0.3 }]);
  });
});

describe("what a world does with items", () => {
  const world = { d: "arena", title: "The Arena", url: "https://arena.example/", summary: "A place to play.", modes: ["inline-3d" as const], createdAt: T };

  it("is one of three things, and allowed where it doesn't say", () => {
    expect(cleanItemsRule("play")).toBe("play");
    expect(cleanItemsRule("allowed")).toBe("allowed");
    expect(cleanItemsRule("none")).toBe("none");
    // Nothing said: things can be carried. A place turns them off by saying so.
    for (const unsaid of [undefined, null]) expect(cleanItemsRule(unsaid)).toBe("allowed");
    // Something said that nobody knows is never taken as the way in.
    for (const other of ["", "everything", 5, {}, "ALLOWED"]) expect(cleanItemsRule(other)).toBe("none");
  });

  it("is said in its announcement as the world said it, so that turning items off is said", () => {
    const tags = (items?: "none" | "allowed" | "play") => buildWorldEvent({ ...world, ...(items ? { items } : {}) }).tags.filter((t) => t[0] === "items");
    expect(tags("play")).toEqual([["items", "play"]]);
    expect(tags("allowed")).toEqual([["items", "allowed"]]);
    expect(tags("none")).toEqual([["items", "none"]]);
    expect(tags()).toEqual([]);
  });

  it("is read back, and an unknown rule is none, with a word of warning", () => {
    const read = (value?: string) => parseWorldEvent(finalizeEvent({ ...buildWorldEvent(world), tags: [...buildWorldEvent(world).tags, ...(value === undefined ? [] : [["items", value]])] }, KEY), { requireSigned: true });
    const play = read("play");
    expect(play.ok && play.value.items).toBe("play");
    const off = read("none");
    expect(off.ok && off.value.items).toBe("none");
    // One that says nothing is left saying nothing, which is allowed.
    const unsaid = read();
    expect(unsaid.ok && unsaid.value.items).toBeUndefined();
    expect(unsaid.ok && cleanItemsRule(unsaid.value.items)).toBe("allowed");
    const odd = read("anything-goes");
    expect(odd.ok && odd.value.items).toBe("none");
    expect(odd.warnings.map((w) => w.code)).toContain("unknown_items_rule");
  });

  it("is told to a visitor before they go in only where it isn't the ordinary rule", () => {
    expect(itemsWords("play")).toBe("Items are part of play here");
    expect(itemsWords("none")).toBe("No items here");
    expect(itemsWords("anything-goes")).toBe("No items here");
    expect(itemsWords("allowed")).toBeNull();
    expect(itemsWords(undefined)).toBeNull();
  });
});
