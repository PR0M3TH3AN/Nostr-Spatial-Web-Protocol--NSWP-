import { describe, expect, it } from "vitest";
import { gameButtonsAtFoot } from "../src/game-hud.js";

/** The Woodland Dive's buttons on a phone lying down, 844 by 390 (the Forge's picture, 2026-12-25). */
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const LEFT = { row: box(76, 312, 343, 36), buttons: [box(76, 312, 90, 36), box(169, 312, 65, 36), box(238, 312, 75, 36), box(317, 312, 37, 36)] };
const RIGHT = { row: box(693, 312, 75, 36), buttons: [box(693, 312, 75, 36)] };

describe("where a game's buttons stand along the foot of the view", () => {
  it("is one box for each row, as wide as its buttons and no wider", () => {
    expect(gameButtonsAtFoot([LEFT, RIGHT], 390)).toEqual([box(76, 312, 278, 36), box(693, 312, 75, 36)]);
  });
  it("counts two rows of them in one strip as one box", () => {
    expect(gameButtonsAtFoot([{ row: box(8, 661, 160, 85), buttons: [box(8, 661, 90, 40), box(103, 661, 65, 40), box(8, 706, 74, 40)] }], 844)).toEqual([box(8, 661, 160, 85)]);
  });
  it("leaves out what is scrolled out of its row, and cuts what is half in", () => {
    const row = box(8, 700, 100, 44);
    expect(gameButtonsAtFoot([{ row, buttons: [box(-90, 700, 90, 44), box(8, 700, 60, 44), box(73, 700, 80, 44), box(160, 700, 80, 44)] }], 844)).toEqual([box(8, 700, 100, 44)]);
  });
  it("leaves out rows in the upper half, and empty ones", () => {
    expect(gameButtonsAtFoot([{ row: box(8, 120, 200, 44), buttons: [box(8, 120, 90, 44)] }, { row: box(8, 700, 0, 0), buttons: [] }], 844)).toEqual([]);
  });
});
