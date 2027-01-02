import { describe, expect, it } from "vitest";
import { createHeldMoves, MOVES, type HeldDoing } from "../src/held-moves.js";

type V3 = [number, number, number];
const desk = { fov: 70, aspect: 1.6 };
const held = { base: [0.108, -0.33, -0.371] as V3, turn: [0.01, 0.03, 0] as V3 };
const dt = 1 / 60;
const doing = (more: Partial<HeldDoing> = {}): HeldDoing => ({ dt, side: "right", reload: null, speed: 0, step: 0, ready: false, ...more });
const after = (seconds: number, step: () => { base: V3; turn: V3 }) => {
  let at = step();
  for (let t = dt * 2; t < seconds; t += dt) at = step();
  return at;
};

describe("a rifle carried on a flat screen", () => {
  it("is just where the kit holds it while nothing is done, and while they walk", () => {
    const moves = createHeldMoves();
    for (const speed of [0, 2.4]) expect(after(1, () => moves.place(desk, held, doing({ speed })))).toEqual(held);
  });

  it("comes up from below the view as it is taken, and goes down as it is put away", () => {
    const moves = createHeldMoves();
    moves.take();
    expect(moves.place(desk, held, doing({ dt: 0 })).base[1]).toBeLessThan(held.base[1] - 0.25);
    expect(after(MOVES.taken + 0.05, () => moves.place(desk, held, doing()))).toEqual(held);
    moves.putAway();
    expect(moves.gone).toBe(false);
    expect(after(MOVES.away + 0.05, () => moves.place(desk, held, doing())).base[1]).toBeLessThan(held.base[1] - 0.25);
    expect(moves.gone).toBe(true);
  });

  it("is carried low and across while they run, and is back within a tenth of a second when they press or aim", () => {
    for (const side of ["right", "left"] as const) {
      const moves = createHeldMoves();
      const at = after(0.6, () => moves.place(desk, held, doing({ side, speed: 4.2 })));
      expect(at.base[1]).toBeLessThan(held.base[1]);
      expect(Math.sign(at.turn[1] - held.turn[1])).toBe(side === "left" ? -1 : 1);
      expect(after(0.12, () => moves.place(desk, held, doing({ side, speed: 4.2, ready: true })))).toEqual(held);
    }
  });

  it("is simply there for someone who asked for less movement", () => {
    const moves = createHeldMoves();
    moves.take();
    expect(moves.place(desk, held, doing({ still: true }))).toEqual(held);
    moves.putAway();
    moves.place(desk, held, doing({ still: true }));
    expect(moves.gone).toBe(true);
  });
});
