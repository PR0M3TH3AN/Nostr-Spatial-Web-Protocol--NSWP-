import { describe, expect, it } from "vitest";
import { InStep, IN_STEP_SAMPLES, IN_STEP_WITHIN_S } from "../src/music-in-step.js";

describe("a player kept to a timeline others share", () => {
  it("says nothing until it has read the gap over its looks, and nothing within the bar", () => {
    let room = 10;
    const k = new InStep(() => room);
    for (let i = 0; i < IN_STEP_SAMPLES; i++) expect(k.look(room + 0.03)).toBeNull();
    expect(k.gap).toBeCloseTo(0.03, 9);
    expect(k.moves).toBe(0);
    room = 12;
    for (let i = 0; i < IN_STEP_SAMPLES; i++) expect(k.look(room - IN_STEP_WITHIN_S + 0.001)).toBeNull();
  });
  it("past the bar, how far to move: its position less the timeline's, the middle of its looks", () => {
    const room = 30;
    const k = new InStep(() => room);
    // Behind by about 0.3 s, one look thrown far by a late frame: the middle two say 0.295.
    const looks = [-0.3, -0.31, 2, -0.29];
    const said = looks.map((g) => k.look(room + g));
    expect(said.slice(0, 3)).toEqual([null, null, null]);
    expect(said[3]).toBeCloseTo(-0.295, 9);
    expect(k.moves).toBe(1);
    expect(k.moved).toBeCloseTo(-0.295, 9);
    // Ahead: moved later.
    for (let i = 0; i < 3; i++) k.look(room + 0.08);
    expect(k.look(room + 0.08)).toBeCloseTo(0.08, 9);
    expect(k.moves).toBe(2);
  });
  it("with nothing to keep to, or nothing playing, it starts its reading again", () => {
    let room: number | null = 5;
    const k = new InStep(() => room);
    k.look(4);
    k.look(4);
    room = null;
    expect(k.look(4)).toBeNull();
    room = 5;
    // Two looks noted before the break are forgotten: four more are needed.
    for (let i = 0; i < 3; i++) expect(k.look(4)).toBeNull();
    expect(k.look(4)).toBeCloseTo(-1, 9);
    expect(k.look(null)).toBeNull();
    expect(new InStep(() => Number.NaN).look(3)).toBeNull();
  });
  it("its bar and its looks can be the caller's", () => {
    const k = new InStep(() => 0, { within: 0.01, samples: 1 });
    expect(k.look(0.02)).toBeCloseTo(0.02, 9);
  });
});
