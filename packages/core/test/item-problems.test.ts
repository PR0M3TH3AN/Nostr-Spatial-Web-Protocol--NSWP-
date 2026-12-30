// itemProblems (protocol/17-items.md): every word of an item's description that stops it being signed, said by
// itself, and `buildItem` null exactly where there is one. The vectors (vectors/items.json, `checking`) hold what is
// said for each case; this holds the two together over many more, and that neither throws whatever it is given.
import { describe, expect, it } from "vitest";
import { buildItem, itemProblems, type ItemInput } from "../src/index.js";

const H = (c: string) => c.repeat(64);
const file = (c: string, ext = "glb") => ({ url: `https://items.example/${H(c)}.${ext}`, sha256: H(c) });
/** A blaster that says nearly everything an item may: every word below is broken in turn. */
const full: ItemInput = {
  d: "dart-blaster",
  title: "Dart blaster",
  summary: "Fires foam darts.",
  model: file("a"),
  thumb: file("b", "webp"),
  size: [0.075, 0.24, 0.306],
  colliders: [{ shape: "box", centre: [0, 0.12, 0], size: [0.075, 0.24, 0.306] }],
  clips: { use: "Fire", reload: "Reload", rounds: "Mag#" },
  behaviors: ["holdable"],
  fits: ["hand-right", "place"],
  script: file("c", "js"),
  sounds: { fire: file("d", "ogg"), hit: file("e", "ogg") },
  sends: [{ name: "dart", model: file("f"), size: [0.012, 0.012, 0.06], strikes: "hit", trail: 0.2, speed: 30 }],
  rounds: [{ of: "dart", count: 5, reload: 1.4, every: 0.3, by: "hand", from: "hip", dropped: "gone" }],
  plays: { use: "fire" },
  effects: [{ of: "dart", state: "health", take: 1 }],
  does: { use: "Fire", second: "Reload" },
  aim: { at: [0, 0.2, -0.1], zoom: 0.6 },
  tints: [{ slot: "accent", label: "Accent", color: "#f2691c" }],
  grips: [{ at: [0, 0.05, 0.08], palm: [1, 0, 0], fingers: [0, 0, -1], close: "wrap" }],
  carry: "aimed",
  muzzle: [0, 0.14, -0.15],
  license: "CC-BY-4.0",
};
/** Things a word can be that it shouldn't: wrong kinds, out of range, garbage. */
const WRONG: unknown[] = [undefined, null, 0, -1, 99, "x", "Not a name", "", [], [1, 2], {}, { url: "http://x/" }, [0, 0, 0], [5, 5, 5], true, NaN];

const agrees = (input: unknown) => {
  let problems: ReturnType<typeof itemProblems>;
  let built: unknown;
  expect(() => (problems = itemProblems(input))).not.toThrow();
  expect(() => (built = buildItem({ ...(input as ItemInput), now: 1 }))).not.toThrow();
  expect(built === null, JSON.stringify(input).slice(0, 300)).toBe(problems!.errors.length > 0);
  for (const e of problems!.errors) expect(e.message.startsWith(e.path)).toBe(true);
};

describe("itemProblems and buildItem", () => {
  it("find nothing wrong with an item that says everything well", () => {
    expect(itemProblems(full)).toEqual({ errors: [], warnings: [] });
    expect(buildItem({ ...full, now: 1 })).not.toBeNull();
  });

  it("agree, and never throw, with every word of it broken in turn, each to everything it shouldn't be", () => {
    let tried = 0;
    for (const key of Object.keys(full) as (keyof ItemInput)[]) {
      for (const wrong of WRONG) {
        agrees({ ...full, [key]: wrong });
        tried++;
      }
    }
    // And one level in: each word of each list's first entry, and each word of an object's.
    for (const key of ["colliders", "sends", "rounds", "effects", "tints", "grips"] as const) {
      const first = (full[key] as unknown as Record<string, unknown>[])[0]!;
      for (const word of Object.keys(first)) for (const wrong of WRONG) {
        agrees({ ...full, [key]: [{ ...first, [word]: wrong }] });
        tried++;
      }
    }
    for (const key of ["model", "aim", "clips", "sounds", "plays", "does"] as const) {
      for (const word of Object.keys(full[key] as object)) for (const wrong of WRONG) {
        agrees({ ...full, [key]: { ...(full[key] as object), [word]: wrong } });
        tried++;
      }
    }
    expect(tried).toBeGreaterThan(900);
  });

  it("say nothing but warnings for words a reader leaves out alone, and the item is still built", () => {
    const got = itemProblems({ ...full, behaviors: ["holdable", "juggle"], use: "everyone", guests: "no", summary: 5, colliders: Array(9).fill(full.colliders![0]) });
    expect(got.errors).toEqual([]);
    expect(got.warnings.map((w) => [w.path, w.code])).toEqual([["summary", "not-words"], ["colliders", "too-many"], ["behaviors[1]", "unknown"], ["use", "unknown"], ["guests", "unknown"]]);
    expect(buildItem({ ...(full as ItemInput), behaviors: ["holdable", "juggle" as never], now: 1 })).not.toBeNull();
  });
});
