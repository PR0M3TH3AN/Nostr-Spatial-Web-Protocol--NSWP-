import { expect, it } from "vitest";
import { mobileEditor } from "../src/welcome.js";

it("detects mobile guest arrivals, including phones with an attached pointer", () => {
  const mouse = { main:"desk" as const, mouse:true, touch:false };
  expect(mobileEditor(mouse, "Linux x86_64")).toBe(false);
  expect(mobileEditor({ ...mouse, touch:true }, "Windows NT")).toBe(false);
  expect(mobileEditor({ ...mouse, touch:true }, "Android")).toBe(true);
  expect(mobileEditor(mouse, "iPhone")).toBe(true);
  expect(mobileEditor(mouse, "", true)).toBe(true);
  expect(mobileEditor({ ...mouse, main:"touch", touch:true }, "")).toBe(true);
});
