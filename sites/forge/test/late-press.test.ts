import { expect, it } from "vitest";
import { LATE_MS, LatePress } from "../src/late-press.js";

it("begins a line where the ray first lands, once", () => {
  const late = new LatePress();
  late.miss(1, 5000);
  expect(late.look(1, true, false, 5014)).toBeUndefined();
  expect(late.look(1, true, true, 5400)).toBe("begin");
  expect(late.look(1, true, true, 5414)).toBeUndefined();
  expect(late.waits(1)).toBe(false);
});

it("says it missed once: let go before it landed, or held too long", () => {
  const late = new LatePress();
  late.miss(0, 5000);
  expect(late.look(0, false, false, 5100)).toBe("missed");
  expect(late.look(0, false, false, 5114)).toBeUndefined();
  late.miss(0, 6000);
  expect(late.look(0, true, false, 6000 + LATE_MS - 1)).toBeUndefined();
  expect(late.look(0, true, true, 6000 + LATE_MS)).toBe("missed");
  expect(late.look(0, true, true, 6000 + LATE_MS + 14)).toBeUndefined();
});

it("let go in the very frame it lands is no line", () => {
  const late = new LatePress();
  late.miss(0, 0);
  expect(late.look(0, false, true, 200)).toBe("missed");
});

it("is nothing any more after a menu or a grab, each hand for itself", () => {
  const late = new LatePress();
  late.miss(0, 0); late.miss(1, 0);
  late.drop(0);
  expect(late.look(0, true, true, 100)).toBeUndefined();
  expect(late.look(1, true, true, 100)).toBe("begin");
  late.miss(0, 200); late.miss(1, 200);
  late.drop();
  expect([late.waits(0), late.waits(1)]).toEqual([false, false]);
});
