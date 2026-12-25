// "Your menu is behind this sign" (ui/model.ts `signLine`, ui/sign-place.ts): beside the sign, true of where it is.
import { describe, expect, it } from "vitest";
import { signPlace } from "../src/ui/sign-place.js";
import { isSignLine, signLine } from "../src/ui/model.js";

const desk = { w: 1280, h: 800 };
const phone = { w: 390, h: 844 };
const line = { w: 280, h: 38 };

describe("the words beside the sign", () => {
  it("name a place only where the sign is at the top right", () => {
    expect(signLine("top-right")).toBe("Your menu is behind this sign, top right.");
    for (const corner of ["top-left", "bottom-left", "bottom-right"] as const) expect(signLine(corner)).toBe("Your menu is behind this sign.");
  });
  it("are known from any other line, and so is what older worlds say", () => {
    expect(isSignLine("Your menu is behind this sign, top right.")).toBe(true);
    expect(isSignLine("Playing: your controls are behind the mark.")).toBe(true);
    expect(isSignLine("Your menu is behind this sign, says Ada.")).toBe(false);
  });
});

describe("where they stand", () => {
  it("under a sign in a top corner, the tail at the sign's middle, inside the view", () => {
    for (const view of [desk, phone]) {
      const at = signPlace({ x: view.w - 56, y: 12, w: 44, h: 48 }, line, view)!;
      expect(at.side).toBe("top");
      expect(at.y).toBe(72);
      expect(at.x + line.w).toBe(view.w - 12);
      expect(at.x + at.tail).toBe(view.w - 34);
    }
    const left = signPlace({ x: 12, y: 12, w: 44, h: 48 }, line, phone)!;
    expect([left.x, left.x + left.tail]).toEqual([12, 34]);
  });
  it("beside a sign in a bottom corner", () => {
    const right = signPlace({ x: 1224, y: 740, w: 44, h: 48 }, line, desk)!;
    expect(right).toMatchObject({ side: "right", x: 1224 - 12 - 280, y: 745, tail: 19 });
    const left = signPlace({ x: 12, y: 740, w: 44, h: 48 }, line, desk)!;
    expect(left).toMatchObject({ side: "left", x: 68 });
  });
  it("never over what can be pressed under a top sign: below it, or nowhere", () => {
    const sign = { x: 1224, y: 12, w: 44, h: 48 };
    const bar = { x: 900, y: 64, w: 370, h: 40 };
    expect(signPlace(sign, line, desk, [bar])!.y).toBeGreaterThanOrEqual(104);
    const wall = Array.from({ length: 12 }, (_, i) => ({ x: 900, y: 60 + i * 60, w: 370, h: 55 }));
    expect(signPlace(sign, line, desk, wall)).toBeNull();
  });
  it("nowhere without a sign, or where a small view has no room at its side", () => {
    expect(signPlace({ x: 0, y: 0, w: 0, h: 0 }, line, desk)).toBeNull();
    expect(signPlace({ x: 12, y: 500, w: 44, h: 48 }, line, { w: 320, h: 560 })).toBeNull();
  });
});
