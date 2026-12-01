import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { buildItem, buildWorldEvent, cleanItemsRule, finalizeEvent, getPublicKey, ITEM_CARRIES, ITEM_KIND, ITEM_LIMITS, itemBox, itemsWords, parseItem, parseWorldEvent, signClass, type ItemGrip, type ItemInput } from "../src/index.js";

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
