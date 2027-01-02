import { expect, it } from "vitest";
import { menuUploads } from "../src/menu-uploads.js";

it("uploads just the repainted menu layer unless the canvas pair changes", () => {
  const desk = {}, wrist = {}, uploads = menuUploads();
  uploads.begin(desk);
  expect([uploads.sheet, uploads.bar]).toEqual([true, true]);
  uploads.begin(desk);
  uploads.painted("bar");
  expect([uploads.sheet, uploads.bar]).toEqual([false, true]);
  uploads.begin(desk);
  uploads.painted("sheet");
  expect([uploads.sheet, uploads.bar]).toEqual([true, false]);
  uploads.begin(desk);
  expect([uploads.sheet, uploads.bar]).toEqual([false, false]);
  for (const layout of [wrist, desk]) {
    uploads.begin(layout);
    expect([uploads.sheet, uploads.bar]).toEqual([true, true]);
  }
});
