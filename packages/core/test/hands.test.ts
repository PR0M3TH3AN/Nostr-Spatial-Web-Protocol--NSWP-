import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildHands, cleanHands, handsClosedAny, HANDS_OPEN, parseHands } from "../src/index.js";

/** The word `hands` (docs/plans/docent-figure.md, phase 2, slice 3): how closed a visitor's hands are. */
describe("the word hands", () => {
  it("says four numbers in tenths, and reads only exactly that", () => {
    expect(buildHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0.2, squeeze: 0.9 } })).toBe("hands:0029");
    expect(parseHands("hands:0029")).toEqual({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0.2, squeeze: 0.9 } });
    expect([parseHands("hands:00290"), parseHands("size:0029"), parseHands(29)]).toEqual([null, null, null]);
    expect(buildHands(null)).toBe("hands:0000");
    expect(cleanHands({ left: { trigger: "x" }, right: null })).toEqual(HANDS_OPEN);
    expect([handsClosedAny(HANDS_OPEN), handsClosedAny(parseHands("hands:0100")!)]).toEqual([false, true]);
  });
  it("agrees with the vectors", () => {
    const v = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/hands.json"), "utf8")) as { said: { hands: unknown; word: string }[]; read: { word: string; expect: unknown }[] };
    for (const c of v.said) expect(buildHands(c.hands as never)).toBe(c.word);
    for (const c of v.read) expect(parseHands(c.word)).toEqual(c.expect);
  });
});
