import { expect, it } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { isStepRow, niceStep, sliderStep, withStepRows, STEP_DOWN, STEP_UP } from "../src/slider-steps.js";

it("a step is about a twentieth of the range, rounded to 1, 2 or 5 of a power of ten", () => {
  expect(niceStep(100)).toBe(5);
  expect(niceStep(9500)).toBe(500);
  expect(niceStep(3500)).toBe(200);
  expect(niceStep(7)).toBe(1);
  expect(niceStep(0)).toBe(1);
});

it("every slider gets a step down and up beside it, sharing its visibility and clamped to its range", () => {
  let value = 50, shown = true, hidden = false;
  const sent: string[] = [];
  const slider: UiAction = {
    id: "fg-test", label: "Test", kind: "slider", hidden: () => hidden,
    slider: { value: () => value, max: () => 100, text: () => value + "%" },
    act: (v) => { sent.push(v!); value = Number(v); },
  };
  const plain: UiAction = { id: "fg-plain", label: "Plain", act() {} };
  const rows = withStepRows([plain, slider], () => shown);
  expect(rows.map((r) => r.id)).toEqual(["fg-plain", "fg-test", "fg-test" + STEP_DOWN, "fg-test" + STEP_UP]);
  expect(rows.filter((r) => isStepRow(r.id))).toHaveLength(2);
  const [, , down, up] = rows;
  up.act(undefined);
  expect(value).toBe(55);
  down.act(undefined);
  down.act(undefined);
  expect(value).toBe(45);
  value = 98;
  up.act(undefined);
  expect(value).toBe(100);
  up.act(undefined);
  expect(sent.at(-1)).toBe("100");
  expect(sent).toHaveLength(4);
  hidden = true;
  expect(up.hidden?.()).toBe(true);
  hidden = false;
  shown = false;
  expect(down.hidden?.()).toBe(true);
});

it("a slider can set its own step in its own units", () => {
  let value = 3;
  const slider: UiAction = {
    id: "fg-own-step", label: "Turn", kind: "slider",
    slider: { value: () => value, max: () => 23, text: () => value * 15 + "°" },
    act: (v) => { value = Number(v); },
  };
  sliderStep.set("fg-own-step", 1);
  const [, , up] = withStepRows([slider], () => true);
  up.act(undefined);
  expect(value).toBe(4);
});
