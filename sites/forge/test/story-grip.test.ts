import { expect, it } from "vitest";
import { landing } from "../src/story-grip.js";

it("a row lands behind the last one whose middle is above the hand", () => {
  const mids = [20, 60, 100, 140];
  // The third one, in hand: its own middle doesn't count.
  expect([-50, 19, 21, 61, 99, 141, 900].map((y) => landing(mids, 2, y))).toEqual([-1, -1, 0, 1, 1, 3, 3]);
  expect([landing(mids, 0, 0), landing([20], 0, 500), landing([], 0, 5)]).toEqual([-1, -1, -1]);
});
