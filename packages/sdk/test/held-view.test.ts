// Where a held thing sits in a flat screen's view (held-view.ts; docs/plans/games-with-items.md, step 6): by shares of
// the view, the same on a wide desk, a narrow window and a phone either way up, and clear of the bar and thumb buttons.
import { describe, expect, it } from "vitest";
import { clearOf, clearParts, HELD_CLEAR, HELD_HOLD, HELD_HOLD_SHOULDER, atShoulder, heldCounter, HELD_NUDGE_MOST, HELD_SMALLEST, heldBox, heldSize, partOnView, placeInView, shareOfView, shownSize } from "../src/held-view.js";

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

  it("has a rifle at the shoulder: large, its muzzle just off the middle, its stock past the eye and never in the picture", () => {
    const RIFLE = heldSize([0.098, 0.275, 0.882]);
    // The rifle's own places (scripts/rifle-model.mjs, `HELD`): its muzzle, the top of its sight, and its stock's end.
    const [muzzle, sight] = [[0.005, 0.191, -0.443], [0.005, 0.256, -0.063]] as const;
    for (const [name, view] of Object.entries({ ...SCREENS, wide: { fov: 70, aspect: 2.37, width: 2560, height: 1080 } })) {
      if (name === "upright" || name === "narrow") continue;
      const m = partOnView(view, HELD_HOLD_SHOULDER, RIFLE, muzzle);
      expect(m.across, name).toBeGreaterThan(0.52);
      expect(m.across, name).toBeLessThan(0.6);
      expect(m.down, name).toBeGreaterThan(0.55);
      expect(m.down, name).toBeLessThan(0.67);
      // Its sight is off the middle, where the ring is.
      const s = partOnView(view, HELD_HOLD_SHOULDER, RIFLE, sight);
      expect(s.across, name).toBeGreaterThan(0.58);
      expect(s.down, name).toBeGreaterThan(0.57);
      // More than twice as near as it was, so more than twice as large.
      const at = placeInView(view, HELD_HOLD_SHOULDER, RIFLE);
      expect(at.depth, name).toBeLessThan(placeInView(view, HELD_HOLD, RIFLE).depth / 1.9);
      // Whatever of it is right before the eye, where the camera cuts it (5 cm), is below the foot of the view.
      const [ax] = HELD_HOLD_SHOULDER.turn;
      const near = at.depth - 0.05;
      const top = at.y - RIFLE.tall / 2 + 0.21 * Math.cos(ax!) - near * Math.sin(ax!);
      expect(top, name).toBeLessThan(-0.05 * Math.tan((view.fov * Math.PI) / 360));
    }
  });

  it("has a rifle's counter low at the right, clear of the ring and of the gun, and in the picture on every desk", () => {
    const RIFLE = heldSize([0.098, 0.275, 0.882]);
    for (const aspect of [1, 4 / 3, 1.571, 16 / 9, 2.37]) {
      const view = { fov: 70, aspect };
      const c = partOnView(view, HELD_HOLD_SHOULDER, RIFLE, heldCounter(RIFLE, aspect));
      // Half its card's width, as a share of the view, at the 0.44 m it is off.
      const half = 0.05 / (2 * 0.44 * Math.tan((35 * Math.PI) / 180) * aspect);
      expect(c.across + half, `${aspect}`).toBeLessThan(0.98);
      expect(c.across - half, `${aspect}`).toBeGreaterThan(0.72);
      expect(c.down, `${aspect}`).toBeGreaterThan(0.7);
      expect(c.down, `${aspect}`).toBeLessThan(0.9);
    }
    // Anything else has it over its top.
    expect(heldCounter(BLASTER)).toEqual([0, BLASTER.tall + 0.028, 0]);
  });

  it("has at the shoulder only what is long and aimed", () => {
    expect(atShoulder({ size: [0.098, 0.275, 0.882], muzzle: [0, 0.19, -0.44] })).toBe(true);
    expect(atShoulder({ size: [0.098, 0.275, 0.882], aim: { at: [0, 0.25, 0] } })).toBe(true);
    // A blaster; a guitar; nothing.
    expect(atShoulder({ size: [0.075, 0.24, 0.306], muzzle: [0, 0.1, -0.15] })).toBe(false);
    expect(atShoulder({ size: [0.35, 0.12, 1] })).toBe(false);
    expect(atShoulder(null)).toBe(false);
  });
});

// The owner, 2026-12-03, choosing between his two pictures: "like cyberspace for the gun position". The one place is
// the kit's `HELD_HOLD`, low at the right; only what matters on the thing (its sight, its muzzle, its counter) is kept
// clear of what covers the view, and the grip may run off the foot behind the bar.
describe("the parts that matter on a held thing, clear of the bar", () => {
  const SIGHT = [0, 0.217, -0.076] as const;
  const MUZZLE = [0, 0.144, -0.153] as const;
  const COUNTER = [0, BLASTER.tall + 0.028, 0] as const;
  const PARTS = [SIGHT, MUZZLE, COUNTER];
  /** The kit's bar at a desk: 64 px across the foot's middle, as tall as the kit draws it. */
  const bar = (view: { width: number; height: number }, tall = 64) => ({ x: view.width * 0.2, y: view.height - tall, w: view.width * 0.6, h: tall });
  const inside = (p: { across: number; down: number }, view: { width: number; height: number }, c: { x: number; y: number; w: number; h: number }) => {
    const x = p.across * view.width;
    const y = p.down * view.height;
    return x > c.x - HELD_CLEAR && x < c.x + c.w + HELD_CLEAR && y > c.y - HELD_CLEAR && y < c.y + c.h + HELD_CLEAR;
  };

  it("stays where the kit holds it where nothing that matters is covered, the grip running behind the bar", () => {
    const view = SCREENS.desk;
    const wide = { x: 0, y: view.height - 64, w: view.width, h: 64 };
    const held = clearParts(view, HELD_HOLD, BLASTER, PARTS, [wide]);
    expect(held).toEqual(HELD_HOLD);
    // Its foot is off the view, behind the bar: the grip, as in his picture.
    expect(heldBox(view, held, BLASTER).foot).toBeGreaterThan(1);
    for (const p of PARTS) expect(inside(partOnView(view, held, BLASTER, p), view, wide)).toBe(false);
  });

  it("never carries its highest part more than HELD_NUDGE_MOST of the view up, nor anything across, and is drawn smaller where that isn't enough", () => {
    for (const [name, view] of Object.entries(SCREENS)) {
      const top = (h: typeof HELD_HOLD) => Math.min(...PARTS.map((p) => partOnView(view, h, BLASTER, p).down));
      for (const tall of [64, 140, 220]) {
        const cover = { x: 0, y: view.height - tall, w: view.width, h: tall };
        const held = clearParts(view, HELD_HOLD, BLASTER, PARTS, [cover]);
        expect(held.across, `${name} ${tall}`).toBe(HELD_HOLD.across);
        expect(top(HELD_HOLD) - top(held), `${name} ${tall}`).toBeLessThanOrEqual(HELD_NUDGE_MOST + 0.005);
        expect(held.widest / HELD_HOLD.widest, `${name} ${tall}`).toBeGreaterThanOrEqual(HELD_SMALLEST - 1e-9);
      }
    }
  });

  it("keeps the sight, the muzzle and the counter clear on the small views tried: moved up on a phone on its side, drawn smaller on a small window", () => {
    // A phone on its side (844 x 390) under a client's bar 100 px tall, a quarter of the view: moved up, not smaller.
    const sideways = SCREENS.sideways;
    const low = { x: 0, y: sideways.height - 100, w: sideways.width, h: 100 };
    const lifted = clearParts(sideways, HELD_HOLD, BLASTER, PARTS, [low]);
    expect(lifted.widest).toBe(HELD_HOLD.widest);
    for (const p of PARTS) expect(inside(partOnView(sideways, lifted, BLASTER, p), sideways, low), JSON.stringify(p)).toBe(false);
    // A small window (800 x 450) under a bar 120 px tall: moved the most it may, then drawn smaller, its counter kept there.
    const small = { fov: 70, aspect: 800 / 450, width: 800, height: 450 };
    const tall = { x: 0, y: small.height - 120, w: small.width, h: 120 };
    const smaller = clearParts(small, HELD_HOLD, BLASTER, PARTS, [tall]);
    expect(smaller.widest).toBeLessThan(HELD_HOLD.widest);
    for (const p of PARTS) expect(inside(partOnView(small, smaller, BLASTER, p), small, tall), JSON.stringify(p)).toBe(false);
    // Its highest part rises no more than the most it may move.
    const top = (h: typeof HELD_HOLD) => Math.min(...PARTS.map((p) => partOnView(small, h, BLASTER, p).down));
    expect(top(HELD_HOLD) - top(smaller)).toBeLessThanOrEqual(HELD_NUDGE_MOST + 0.005);
  });

  it("puts a part where three.js would draw it, turned as it is held", () => {
    const view = SCREENS.desk;
    // With no turn, the base's middle is straight below the thing's middle: half its height lower on the view.
    const flat = { ...HELD_HOLD, turn: [0, 0, 0] as [number, number, number] };
    const mid = partOnView(view, flat, BLASTER, [0, BLASTER.tall / 2, 0]);
    expect(mid.across).toBeCloseTo(flat.across, 6);
    expect(mid.down).toBeCloseTo(flat.down, 6);
  });
});
