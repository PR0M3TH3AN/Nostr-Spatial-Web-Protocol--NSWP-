import { expect, it } from "vitest";
import { drawingOf, turnDrawn } from "../src/drawn-by.js";

it("keeps a framebuffer refusal separate from an unanswered driver query", () => {
  const said = { foveation: "refused", foveationDriver: 0, foveationTest: null, pointTest: null };
  const expected = { ...said, foveationDriver: null };
  expect(drawingOf(said)).toEqual(expected);
  expect(turnDrawn(said)?.drawing).toEqual(expected);
});

it("does not read a rejected question or legacy not-sent placeholder as a driver answer", () => {
  const said = { foveation: 3, foveationDriver: 0, foveationTest: 100, pointTest: 100 };
  for (const foveationWhy of [512, 1024, 512 + 4096, 32768]) {
    expect(drawingOf({ ...said, foveationWhy })).toEqual({ ...said, foveationDriver: null });
  }
  expect(drawingOf({ ...said, foveationWhy: 16384 })).toEqual(said);
  expect(drawingOf({ ...said, foveationDriver: 3, foveationWhy: 0 })?.foveationDriver).toBe(3);
});
