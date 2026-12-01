// Where a held thing sits in a flat screen's view (held-view.ts; docs/plans/games-with-items.md, step 6): by shares of
// the view, the same on a wide desk, a narrow window and a phone either way up, and clear of the bar and thumb buttons.
import { describe, expect, it } from "vitest";
import { clearOf, HELD_CLEAR, HELD_HOLD, heldBox, heldSize, placeInView, shareOfView, shownSize } from "../src/held-view.js";

const BLASTER = heldSize([0.075, 0.24, 0.306]);
const SCREENS = {
  desk: { fov: 70, aspect: 1100 / 700, width: 1100, height: 700 },
  narrow: { fov: 70, aspect: 500 / 800, width: 500, height: 800 },
  upright: { fov: 70, aspect: 390 / 844, width: 390, height: 844 },
  sideways: { fov: 70, aspect: 844 / 390, width: 844, height: 390 },
};

describe("a held thing in a flat screen's view", () => {
  it("is in the same corner on every screen, by shares of the view, and no bigger than its share of it", () => {
    for (const [name, view] of Object.entries(SCREENS)) {
      const at = placeInView(view, HELD_HOLD, BLASTER);
      const share = shareOfView(view, at);
      expect(share.across, name).toBeCloseTo(HELD_HOLD.across, 6);
      expect(share.down, name).toBeCloseTo(HELD_HOLD.down, 6);
      const box = heldBox(view, HELD_HOLD, BLASTER);
      expect(box.right - box.left, name).toBeLessThanOrEqual(HELD_HOLD.widest + 1e-9);
      expect(box.foot - box.top, name).toBeLessThanOrEqual(HELD_HOLD.tallest + 1e-9);
      expect(at.depth, name).toBeGreaterThanOrEqual(HELD_HOLD.depth);
    }
  });

  it("is turned in only a little (D178), and its grip runs off the foot of the view", () => {
    expect(HELD_HOLD.turn[1]).toBeCloseTo(0.07, 6);
    expect(heldBox(SCREENS.desk, HELD_HOLD, BLASTER).foot).toBeGreaterThan(1);
    // Its shadow on the view: hardly wider for the turn than it is.
    expect(shownSize(BLASTER, HELD_HOLD.turn).wide).toBeLessThan(BLASTER.wide * 1.5);
  });

  it("keeps clear of the bar by moving across at a desk, and of the thumb buttons by rising above them on a phone", () => {
    // A desk's bar, low in the middle.
    const desk = SCREENS.desk;
    const bar = { x: 433, y: 587, w: 234, h: 100 };
    const deskHold = clearOf(desk, { ...HELD_HOLD, across: 0.62 }, BLASTER, [bar]);
    const b = heldBox(desk, deskHold, BLASTER);
    expect(b.left * desk.width).toBeGreaterThanOrEqual(bar.x + bar.w + HELD_CLEAR - 0.01);
    expect(deskHold.down).toBe(HELD_HOLD.down);
    // A phone upright: Reload and Fire in the lower right, the bar the whole way across at the foot.
    const phone = SCREENS.upright;
    const covers = [
      { x: 245, y: 595, w: 53, h: 53 },
      { x: 299, y: 640, w: 76, h: 76 },
      { x: 0, y: 745, w: 390, h: 88 },
    ];
    const held = clearOf(phone, HELD_HOLD, BLASTER, covers);
    const p = heldBox(phone, held, BLASTER);
    expect(p.foot * phone.height).toBeLessThanOrEqual(595 - HELD_CLEAR + 0.01);
    expect(held.across).toBe(HELD_HOLD.across);
    // Nothing over the view: it is where it was.
    expect(clearOf(phone, HELD_HOLD, BLASTER, [])).toEqual(HELD_HOLD);
    // Below the foot of the view: never in the way.
    expect(clearOf(phone, HELD_HOLD, BLASTER, [{ x: 0, y: 900, w: 390, h: 50 }])).toEqual(HELD_HOLD);
  });
});
