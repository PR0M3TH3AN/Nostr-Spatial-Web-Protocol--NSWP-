import { expect, it } from "vitest";
import { houseVerdict, limits, type Minute } from "../src/house-verdict.js";

const calm: Minute = { frames: 2880, fps: 48, late: 3, longest: 45 };
const say = (building: Partial<Minute> = {}, without: Partial<Minute> = {}, hz: number | null = 72) => houseVerdict({ ...calm, ...without }, { ...calm, ...building }, hz);
const answer = (...a: Parameters<typeof say>) => say(...a).answer;

it("holds up to six more late pictures, 100 ms and 95 % of the pictures", () => {
  expect(say()).toEqual({ answer: "yes", line: "It holds: the house goes up without a stall." });
  expect([answer({ late: 9 }), answer({ late: 10 })]).toEqual(["yes", "nearly"]);
  expect([answer({ longest: 100 }), answer({ longest: 100.1 }), answer({ longest: 101 })]).toEqual(["yes", "nearly", "nearly"]);
  // Of 100 without building, so that the edge is a whole number.
  expect([answer({ fps: 95 }, { fps: 100 }), answer({ fps: 94.9 }, { fps: 100 })]).toEqual(["yes", "nearly"]);
  // "More" is a difference: fewer late ones than without are none more.
  expect(answer({ late: 0 }, { late: 20 })).toBe("yes");
  expect(answer({ late: 26 }, { late: 20 })).toBe("yes");
});

it("doesn't hold from eleven more late pictures, or over 300 ms", () => {
  expect([answer({ late: 13 }), answer({ late: 14 })]).toEqual(["nearly", "no"]);
  expect([answer({ longest: 300 }), answer({ longest: 300.1 }), answer({ longest: 301 })]).toEqual(["nearly", "no", "no"]);
  expect(say({ late: 14 }).line).toBe("It doesn't hold: 11 more late pictures with a house going up.");
  expect(say({ longest: 301 }).line).toBe("It doesn't hold: the longest wait was 301 ms with a house going up.");
});

it("says what falls short when it nearly holds, and why fewer pictures alone say little", () => {
  expect(say({ fps: 40 }).line).toBe("Nearly: fewer pictures; the house itself has to be drawn too.");
  expect(say({ late: 10, longest: 120, fps: 40 }).line).toBe("Nearly: 7 more late pictures with a house going up, the longest wait was 120 ms, fewer pictures.");
  // However few the pictures: that alone is never a no.
  expect(answer({ fps: 25 })).toBe("nearly");
});

it("gives no answer, and says which reason, before anything else", () => {
  const bad = { late: 500, longest: 900, fps: 5 };
  expect(limits.pictures).toBe(1200);
  expect(answer({ frames: 1200 }, { frames: 1200 })).toBe("yes");
  expect(say({ ...bad, frames: 1199 }).line).toBe("No answer: only 1,199 pictures with a house going up, and it takes 1,200.");
  expect(say(bad, { frames: 1199 }).line).toBe("No answer: only 1,199 pictures without building, and it takes 1,200.");
  expect(say(bad, {}, null).line).toBe("No answer: the refresh rate isn't known.");
  expect(answer({}, { late: 20 })).toBe("yes");
  expect(say(bad, { late: 21 }).line).toBe("No answer: 21 pictures were late with nothing being built. Something else disturbed them.");
  expect(answer({}, { longest: 150 })).toBe("yes");
  expect(say(bad, { longest: 151 }).line).toBe("No answer: one picture took 151 ms with nothing being built. Something else disturbed it.");
});
