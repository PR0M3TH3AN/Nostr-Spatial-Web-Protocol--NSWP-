import { afterEach, describe, expect, it, vi } from "vitest";
import { createStepPace, createStroll, dotsBetween, DOUBLE_TAP, FACE_RATE, LOOK_MS, PATH_MOST, reachOf, RUN, STEP_LOOK_MS, stepAlong, TAP_REACH, TOP_SPEED, WALK_SPEED, wayRound } from "../src/stroll.js";
import { RUN_FACTOR, WALK_SPEED as HEADSET_WALK } from "../src/actions.js";
import { SPRINT } from "../src/fps.js";
import { CROUCH_PACE } from "../src/crouch.js";

const walker = (canStand: (x: number, z: number) => boolean = () => true) => {
  const at: [number, number] = [0, 0];
  const stroll = createStroll({ where: () => [at[0], at[1]], canStand, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)) });
  return { at, stroll };
};

describe("a tap on a flat screen", () => {
  it("crouched, walks at CROUCH_PACE of a walk, and a run stops (crouch.ts)", () => {
    const at: [number, number] = [0, 0];
    let crouched = true;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: () => true, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), crouched: () => crouched });
    stroll.to(20, 0, true);
    stroll.update(0.05);
    expect(at[0]).toBeCloseTo(WALK_SPEED * CROUCH_PACE * 0.05);
    expect(stroll.running).toBe(false);
    // Standing again: a walk, not the run it began as.
    crouched = false;
    const was = at[0];
    stroll.update(0.05);
    expect(at[0] - was).toBeCloseTo(WALK_SPEED * 0.05);
  });


  it("reaches no further than a few steps", () => {
    expect(reachOf(0, 0, 1, 0)).toEqual([1, 0]);
    const [x, z] = reachOf(0, 0, 30, 40);
    expect(Math.hypot(x, z)).toBeCloseTo(TAP_REACH);
    expect(x / z).toBeCloseTo(30 / 40);
    expect(reachOf(2, 2, 2, 2)).toEqual([2, 2]);
  });

  it("is a walk at the keys' pace, not a jump", () => {
    const { at, stroll } = walker();
    stroll.to(3, 0);
    stroll.update(1 / 60);
    expect(at[0]).toBeCloseTo(WALK_SPEED / 60);
    expect(stroll.going).toBe(true);
    for (let i = 0; i < 59; i++) stroll.update(1 / 60);
    expect(at[0]).toBeCloseTo(WALK_SPEED, 1); // a second in, a second's walk along
    for (let i = 0; i < 60; i++) stroll.update(1 / 60);
    expect(at[0]).toBeCloseTo(3, 1);
    expect(stroll.going).toBe(false);
  });

  it("doesn't leap after a long frame, stops at a wall, and can be redirected or stopped", () => {
    const a = walker();
    a.stroll.to(3, 0);
    a.stroll.update(5); // a tab that was away
    expect(a.at[0]).toBeLessThan(0.3);

    const b = walker((x) => x < 1);
    b.stroll.to(3, 0);
    for (let i = 0; i < 200; i++) b.stroll.update(1 / 60);
    expect(b.at[0]).toBeLessThan(1);
    expect(b.stroll.going).toBe(false);

    const c = walker();
    c.stroll.to(3, 0);
    c.stroll.update(0.1);
    c.stroll.to(0, -3);
    for (let i = 0; i < 200; i++) c.stroll.update(1 / 60);
    expect(c.at[1]).toBeCloseTo(-3, 1);
    c.stroll.to(9, 9);
    c.stroll.stop();
    c.stroll.update(0.1);
    expect(c.at[1]).toBeCloseTo(-3, 1);
    c.stroll.to(Number.NaN, 0);
    expect(c.stroll.going).toBe(false);
  });
});

describe("running to a spot", () => {
  const runner = (clock: { t: number }) => {
    const at: [number, number] = [0, 0];
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: () => true, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => clock.t });
    return { at, stroll };
  };

  it("walks for one tap and runs for two close together", () => {
    const clock = { t: 1000 };
    const one = runner(clock);
    one.stroll.to(0, -3);
    expect(one.stroll.running).toBe(false);
    one.stroll.update(0.1);
    expect(one.at[1]).toBeCloseTo(-WALK_SPEED * 0.1, 6);

    const two = runner(clock);
    two.stroll.to(0, -3);
    clock.t += DOUBLE_TAP - 50;
    two.stroll.to(0, -3);
    expect(two.stroll.running).toBe(true);
    two.stroll.update(0.1);
    expect(two.at[1]).toBeCloseTo(-WALK_SPEED * RUN * 0.1, 6);
  });

  it("is a walk again for two taps far apart", () => {
    const clock = { t: 0 };
    const w = runner(clock);
    w.stroll.to(0, -3);
    for (let i = 0; i < 30; i++) w.stroll.update(0.1);
    clock.t += DOUBLE_TAP + 600;
    w.stroll.to(0, -6);
    expect(w.stroll.running).toBe(false);
  });

  it("keeps running for each tap while they are running, and stops running when they arrive", () => {
    const clock = { t: 0 };
    const w = runner(clock);
    w.stroll.to(0, -3);
    clock.t += 200;
    w.stroll.to(0, -3);
    w.stroll.update(0.1);
    // A while later, still on their way: one more tap, further on.
    clock.t += 5000;
    w.stroll.to(0, -6);
    expect(w.stroll.running).toBe(true);
    for (let i = 0; i < 40; i++) w.stroll.update(0.1);
    expect(w.stroll.going).toBe(false);
    expect(w.stroll.running).toBe(false);
    clock.t += 5000;
    w.stroll.to(0, -9);
    expect(w.stroll.running).toBe(false);
  });

  it("runs when told to, and never past the spot", () => {
    const clock = { t: 0 };
    const w = runner(clock);
    w.stroll.to(0, -1, true);
    expect(w.stroll.running).toBe(true);
    for (let i = 0; i < 20; i++) w.stroll.update(0.1);
    expect(w.at[1]).toBeCloseTo(-1, 2);
  });
});

describe("the dotted line to where a tap leads", () => {
  it("runs from a little way out from the visitor's feet to just short of where they are going", () => {
    const dots = dotsBetween(0, 0, 0, -3);
    expect(dots.length).toBeGreaterThan(5);
    for (const [x, z] of dots) {
      expect(x).toBeCloseTo(0, 9);
      expect(z).toBeLessThanOrEqual(-0.45 + 1e-9);
      expect(z).toBeGreaterThanOrEqual(-2.7 - 1e-9);
    }
    // Evenly spaced.
    const gaps = dots.slice(1).map((d, i) => Math.abs(d[1] - dots[i]![1]));
    for (const g of gaps) expect(g).toBeCloseTo(0.4, 9);
  });

  it("keeps its dots where they are on the floor as the visitor walks along it", () => {
    const before = dotsBetween(0, 0, 0, -3).map(([, z]) => z.toFixed(3));
    const after = dotsBetween(0, -0.8, 0, -3).map(([, z]) => z.toFixed(3));
    for (const z of after) expect(before).toContain(z);
    expect(after.length).toBeLessThan(before.length);
  });

  it("is nothing when they are nearly there, and never more than it is told", () => {
    expect(dotsBetween(0, 0, 0, -0.5)).toEqual([]);
    expect(dotsBetween(1, 1, 1, 1)).toEqual([]);
    expect(dotsBetween(0, 0, 0, Number.NaN)).toEqual([]);
    expect(dotsBetween(0, 0, 0, -500, { most: 12 })).toHaveLength(12);
  });

  it("is told where a tap is taking them", () => {
    const w = walker();
    expect(w.stroll.target).toBeNull();
    w.stroll.to(1, -2);
    expect(w.stroll.target).toEqual([1, -2]);
    w.stroll.stop();
    expect(w.stroll.target).toBeNull();
  });
});

describe("the fastest anyone goes", () => {
  it("is a run, and no way of moving on foot is faster", () => {
    expect(TOP_SPEED).toBeCloseTo(WALK_SPEED * RUN);
    // The keys with Shift, the intense way at a desk, and walking smoothly in a headset with the stick pressed in.
    expect(WALK_SPEED * SPRINT).toBeLessThanOrEqual(TOP_SPEED);
    expect(HEADSET_WALK * RUN_FACTOR).toBeLessThanOrEqual(TOP_SPEED);
  });

  it("holds for a tap however fast the taps come", () => {
    const { at, stroll } = walker();
    // Ten seconds of tapping as far ahead as a tap reaches, four times a second: running the whole way.
    for (let i = 0; i < 600; i++) {
      if (i % 15 === 0) stroll.to(at[0] + TAP_REACH, 0, true);
      stroll.update(1 / 60);
    }
    expect(at[0]).toBeLessThanOrEqual(TOP_SPEED * 10 + 0.01);
  });
});

describe("stepping, as a headset moves", () => {
  it("lands at once and is paid for afterwards: the next step waits as long as running there would have taken", () => {
    let t = 0;
    const pace = createStepPace({ now: () => t });
    expect(pace.ready).toBe(true);
    expect(pace.take(5)).toBe(true);
    expect(pace.ready).toBe(false);
    expect(pace.wait).toBeCloseTo(5 / TOP_SPEED);
    // Pressing again and again does nothing, and costs nothing.
    for (t = 100; t < 1100; t += 100) expect(pace.take(5)).toBe(false);
    t = (5 / TOP_SPEED) * 1000;
    expect(pace.ready).toBe(true);
    expect(pace.take(1)).toBe(true);
    expect(pace.wait).toBeCloseTo(1 / TOP_SPEED);
  });

  it("covers ground no faster than a run, however fast the presses come", () => {
    let t = 0;
    let gone = 0;
    const pace = createStepPace({ now: () => t });
    // A minute of pressing twenty times a second for the longest step there is.
    for (t = 0; t <= 60_000; t += 50) if (pace.take(5)) gone += 5;
    // One step's head start, and nothing more.
    expect(gone).toBeLessThanOrEqual(TOP_SPEED * 60 + 5);
    expect(gone).toBeGreaterThan(TOP_SPEED * 60 * 0.9);
  });

  it("is ready again almost at once after a short step, and never held up by nonsense", () => {
    let t = 0;
    const pace = createStepPace({ now: () => t });
    expect(pace.take(0.5)).toBe(true);
    t = 130;
    expect(pace.take(0.5)).toBe(true);
    t = 10_000;
    expect(pace.take(Number.NaN)).toBe(true);
    expect(pace.take(-3)).toBe(true);
    expect(pace.ready).toBe(true);
  });
});

describe("a path, tapped out while walking", () => {
  /** A walker whose clock the test holds, so two taps are as far apart as it says. */
  const timed = () => {
    const at: [number, number] = [0, 0];
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: (x) => x < 50, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms });
    return { at, stroll, wait: (by: number) => (ms += by), walk: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) stroll.update(1 / 60); } };
  };
  it("starts from their feet when they are standing, and no further than a press reaches", () => {
    const { stroll } = timed();
    stroll.tap(0, -20);
    expect(stroll.path).toEqual([[0, -TAP_REACH]]);
    expect(stroll.target).toEqual([0, -TAP_REACH]);
  });
  it("goes on from where it ended, not from their feet, for each tap after", () => {
    const { at, stroll, wait, walk } = timed();
    stroll.tap(0, -4);
    wait(1000);
    walk(0.5);
    expect(at[1]).toBeLessThan(-1);
    stroll.tap(4, -4);
    wait(1000);
    stroll.tap(4, -30);
    // Three stretches: the first tap, then each from the end of the one before, each as far as a press reaches.
    expect(stroll.path).toEqual([[0, -4], [4, -4], [4, -4 - TAP_REACH]]);
    expect(stroll.target).toEqual([4, -4 - TAP_REACH]);
  });
  it("is walked in order, at a walk, to its end", () => {
    const { at, stroll, wait, walk } = timed();
    stroll.tap(0, -3);
    wait(1000);
    stroll.tap(3, -3);
    walk(1.2);
    // Still on the first stretch after 1.2 s at 2.4 m/s: they haven't cut the corner.
    expect(at[0]).toBeCloseTo(0, 5);
    expect(stroll.path.length).toBe(2);
    walk(0.3);
    expect(stroll.path).toEqual([[3, -3]]);
    walk(2);
    expect(stroll.going).toBe(false);
    expect(at[0]).toBeCloseTo(3, 1);
    expect(at[1]).toBeCloseTo(-3, 1);
  });
  it("is covered no faster than a walk, however many stretches it has", () => {
    const { at, stroll, wait, walk } = timed();
    stroll.tap(0, -6);
    for (let i = 0; i < 5; i++) {
      wait(1000);
      stroll.tap(i % 2 ? 0 : 6, -6 * (i + 2));
    }
    const before: [number, number] = [at[0], at[1]];
    let far = 0;
    for (let i = 0; i < 120; i++) {
      const was: [number, number] = [at[0], at[1]];
      stroll.update(1 / 60);
      far += Math.hypot(at[0] - was[0], at[1] - was[1]);
    }
    expect(far).toBeLessThanOrEqual(WALK_SPEED * 2 + 0.01);
    expect(before).toEqual([0, 0]);
  });
  it("takes two taps close together as a run straight there, with the rest forgotten", () => {
    const { stroll, wait } = timed();
    stroll.tap(0, -4);
    wait(1000);
    stroll.tap(4, -4);
    wait(1000);
    stroll.tap(-3, 0);
    wait(DOUBLE_TAP - 50);
    stroll.tap(-3, 0);
    expect(stroll.path).toEqual([[-3, 0]]);
    expect(stroll.running).toBe(true);
  });
  it("ends whole at a wall: nothing of it is walked after", () => {
    const at: [number, number] = [0, 0];
    let blocked = 0;
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: (_x, z) => z > -2, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms, onBlocked: () => blocked++ });
    stroll.tap(0, -4);
    ms += 1000;
    stroll.tap(4, -4);
    for (let i = 0; i < 240; i++) stroll.update(1 / 60);
    expect(blocked).toBe(1);
    expect(stroll.going).toBe(false);
    expect(stroll.path).toEqual([]);
    expect(at[0]).toBeCloseTo(0, 1);
  });
  it("holds no more stretches than it may, and adds none for a tap on its own end", () => {
    const { stroll, wait } = timed();
    stroll.tap(0, -3);
    for (let i = 0; i < PATH_MOST + 6; i++) {
      wait(1000);
      stroll.tap(i % 2 ? 0 : 3, -3 * (i + 2));
    }
    expect(stroll.path.length).toBe(PATH_MOST);
    const end = stroll.target!;
    wait(1000);
    stroll.tap(end[0] + 0.1, end[1]);
    expect(stroll.path.length).toBe(PATH_MOST);
  });
  it("says where a press would lead: from their feet standing, from the path's end walking", () => {
    const { stroll } = timed();
    expect(stroll.reach(0, -30)).toEqual([0, -TAP_REACH]);
    stroll.tap(0, -4);
    expect(stroll.reach(0, -30)).toEqual([0, -4 - TAP_REACH]);
    expect(stroll.reach(2, -4)).toEqual([2, -4]);
  });
  it("is forgotten by a walk the page starts itself, and by stopping", () => {
    const { stroll, wait } = timed();
    stroll.tap(0, -4);
    wait(1000);
    stroll.tap(4, -4);
    wait(1000);
    stroll.to(1, 1);
    expect(stroll.path).toEqual([[1, 1]]);
    stroll.stop();
    expect(stroll.path).toEqual([]);
    expect(stroll.heading).toBeNull();
  });
});

describe("facing the way they walk", () => {
  const walker2 = () => {
    const at: [number, number] = [0, 0];
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: () => true, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms });
    return { at, stroll, wait: (by: number) => (ms += by) };
  };
  it("is no turn at all while they stand", () => {
    const { stroll } = walker2();
    expect(stroll.heading).toBeNull();
    expect(stroll.face(1.2, 1 / 60)).toBe(1.2);
  });
  it("looks along the stretch being walked: straight ahead is no turn, to the left is a quarter turn", () => {
    const { stroll } = walker2();
    stroll.tap(0, -4);
    expect(stroll.heading).toBeCloseTo(0, 6);
    stroll.stop();
    stroll.tap(-4, 0);
    expect(stroll.heading).toBeCloseTo(Math.PI / 2, 6);
    stroll.stop();
    stroll.tap(4, 0);
    expect(stroll.heading).toBeCloseTo(-Math.PI / 2, 6);
  });
  it("turns the view there at an easy rate, the short way round, and settles on it", () => {
    const { stroll } = walker2();
    stroll.tap(-4, 0.001);
    let yaw = -Math.PI * 0.9; // nearly facing the other way: the short way is through the back
    let most = 0;
    for (let i = 0; i < 240; i++) {
      const next = stroll.face(yaw, 1 / 60);
      most = Math.max(most, Math.abs(next - yaw));
      yaw = next;
    }
    expect(most).toBeLessThanOrEqual(FACE_RATE / 60 + 1e-9);
    // Settled on the heading, give or take whole turns.
    const off = Math.abs((((yaw - stroll.heading!) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
    expect(off).toBeLessThan(0.01);
    // And it went the short way: down past -pi, not up through zero.
    expect(yaw).toBeLessThan(-Math.PI * 0.9);
  });
  it("turns to each stretch as it is reached, and keeps its last heading as they arrive", () => {
    const { at, stroll, wait } = walker2();
    stroll.tap(0, -2);
    wait(1000);
    stroll.tap(-2, -2);
    for (let i = 0; i < 40; i++) stroll.update(1 / 60);
    expect(stroll.heading).toBeCloseTo(0, 3);
    for (let i = 0; i < 40; i++) stroll.update(1 / 60);
    expect(at[1]).toBeCloseTo(-2, 1);
    expect(stroll.heading).toBeCloseTo(Math.PI / 2, 2);
  });
});

/** A headset's step, asked where it lands once a frame until it says: the spot, and how many frames that took. */
const lands = (...step: Parameters<typeof stepAlong>): { at: [number, number]; frames: number } => {
  const where = stepAlong(...step);
  for (let frames = 1; ; frames++) {
    const at = where();
    if (at) return { at, frames };
  }
};

describe("an edge in the way of a tapped walk", () => {
  type May = (x: number, z: number) => boolean;
  /** Walks from `from` towards `to`, as `to` does (no reach), and says how it went. */
  const walked = (may: May, from: [number, number], to: [number, number], seconds = 12) => {
    const at: [number, number] = [...from];
    let blocked = 0;
    let far = 0;
    let off = 0;
    const seen: [number, number][] = [];
    const stroll = createStroll({
      where: () => [at[0], at[1]],
      canStand: may,
      move: (dx, dz) => {
        at[0] += dx;
        at[1] += dz;
        far += Math.hypot(dx, dz);
        if (!may(at[0], at[1])) off++;
        seen.push([at[0], at[1]]);
      },
      now: () => 0,
      onBlocked: () => blocked++,
    });
    stroll.to(...to);
    let took = 0;
    while (stroll.going && took < seconds) {
      stroll.update(1 / 60);
      took += 1 / 60;
    }
    return { at, blocked, far, off, took, going: stroll.going, target: stroll.target, seen, left: Math.hypot(at[0] - to[0], at[1] - to[1]) };
  };
  /** Cyberspace's floor: a cross, 2.5 m to each side of its two middles. */
  const cross: May = (x, z) => (Math.abs(x) < 2.5 && Math.abs(z) < 20) || (Math.abs(z) < 2.5 && Math.abs(x) < 20);

  it("a cross-shaped floor: a door in the side arm is reached with one press, past the corner", () => {
    for (const [from, to] of [[[0, 10], [9, 0]], [[-2, 12], [9, 2]], [[0, 8], [-7, -1]]] as [[number, number], [number, number]][]) {
      const w = walked(cross, from, to);
      expect(w.left).toBeLessThan(0.05);
      expect(w.blocked).toBe(0);
      expect(w.off).toBe(0);
    }
  });

  it("a spot off the floor: as near as the edge comes, then over, and each press from there goes on", () => {
    // Pressed on a door far down the side arm: a press reaches six metres, to a spot that is no floor.
    const at: [number, number] = [0, 14];
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: cross, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms });
    let presses = 0;
    while (Math.hypot(at[0] - 9, at[1] - 1) > 0.1 && presses < 6) {
      ms += 1000;
      stroll.tap(9, 1);
      presses++;
      for (let i = 0; i < 600 && stroll.going; i++) stroll.update(1 / 60);
      expect(stroll.going).toBe(false);
      expect(stroll.target).toBeNull();
    }
    expect(presses).toBeLessThanOrEqual(4);
  });

  it("a pillar and a table straight ahead: round it, and not far about", () => {
    const pillar: May = (x, z) => Math.hypot(x, z - 3) > 0.7;
    const table: May = (x, z) => Math.abs(x) > 1 || Math.abs(z - 3) > 0.6;
    for (const may of [pillar, table]) {
      for (const aside of [0, 0.2, -0.3]) {
        const w = walked(may, [aside, 0], [0, 6]);
        expect(w.left).toBeLessThan(0.05);
        expect(w.off).toBe(0);
        expect(w.far).toBeLessThan(9);
      }
    }
  });

  it("a wall straight ahead with no end near: stopped where it is met, with no steps to the side", () => {
    const w = walked((_x, z) => z < 3, [0, 0], [0, 5]);
    expect(w.blocked).toBe(1);
    expect(w.at[0]).toBeCloseTo(0, 1);
    expect(w.at[1]).toBeGreaterThan(2.9);
    expect(w.target).toBeNull();
    expect(w.took).toBeLessThan(2);
  });

  it("a corner inwards: into it as far as it comes nearer, then over within a second", () => {
    const w = walked((x, z) => x < 3 && z < 3, [0, 0], [5, 4]);
    expect(w.at[0]).toBeGreaterThan(2.7);
    expect(w.at[1]).toBeGreaterThan(2.7);
    expect(w.blocked).toBe(1);
    expect(w.took).toBeLessThan(4);
  });

  it("a dead end: out of a shallow one and on, and over in a deep one; never on for ever", () => {
    const bay = (deep: number): May => (x, z) => !(z > 3 && z < 3.4 && Math.abs(x) < 1.4) && !(Math.abs(Math.abs(x) - 1.2) < 0.2 && z > 3 - deep && z < 3.4);
    const shallow = walked(bay(1), [0, 0], [0, 6], 30);
    expect(shallow.left).toBeLessThan(0.05);
    const deep = walked(bay(9), [0, 0], [0, 6], 30);
    expect(deep.going).toBe(false);
    expect(deep.blocked).toBe(1);
    expect(deep.off).toBe(0);
  });

  it("a wall at any angle is slid along", () => {
    for (let deg = 10; deg <= 70; deg += 10) {
      const a = (deg * Math.PI) / 180;
      // Free where the spot lies before a wall that is turned by `a` from straight across.
      const may: May = (x, z) => x * Math.sin(a) + z * Math.cos(a) < 2;
      const w = walked(may, [0, 0], [0, 8]);
      // The foot of the spot on the wall: the nearest anyone can stand to it.
      const near = 8 * Math.cos(a) - 2;
      expect(w.left - near).toBeLessThan(0.1);
      expect(w.going).toBe(false);
    }
  });

  it("past the doorways of a hall's wall, never into one it is only passing", () => {
    // The kit's own hall (door-hall.ts): floor 2.05 m to each side, every 2.5 m a doorway 1.2 m wide whose plane is at 2.2.
    const PLANE = 2.2;
    const hall: May = (x, z) => {
      if (z < 0 || z > 30) return false;
      if (Math.abs(x) < 2.05) return true;
      return Math.abs(x) < PLANE + 0.1 && Math.abs(z - Math.round(z / 2.5) * 2.5) < 0.6;
    };
    let slid = 0;
    for (const from of [[0, 1], [1.5, 1], [2, 4.4], [2, 5.1], [-1, 2]] as [number, number][])
      for (const to of [[4, 12], [3, 20], [2, 14], [6, 9], [2.6, 17.5]] as [number, number][]) {
        // Headed straight through a doorway from where they stood: that is walking in, as it was.
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        let straightIn = false;
        for (let d = 0; d < long && hall(from[0] + ((to[0] - from[0]) * d) / long, from[1] + ((to[1] - from[1]) * d) / long); d += 0.01) straightIn ||= from[0] + ((to[0] - from[0]) * d) / long > PLANE;
        if (straightIn) continue;
        const w = walked(hall, from, to);
        // Up to the one beside the spot they pressed, which is the one they meant.
        const passing = w.seen.filter(([, z]) => z < to[1] - 1.6);
        slid += passing.filter(([x]) => x > 2).length;
        expect(Math.max(...passing.map(([x]) => x)), `${from} to ${to}`).toBeLessThan(PLANE);
        expect(w.off).toBe(0);
      }
    expect(slid).toBeGreaterThan(500);
  });

  it("goes no faster along an edge than anywhere, and looks for a way round once and not every frame", () => {
    let asked = 0;
    const may: May = (x, z) => (asked++, Math.abs(x) > 1 || Math.abs(z - 3) > 0.6);
    const most: number[] = [];
    const at: [number, number] = [0, 0];
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: may, move: (dx, dz) => (expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(WALK_SPEED / 60 + 1e-9), (at[0] += dx), (at[1] += dz)), now: () => 0 });
    stroll.to(0, 6);
    for (let i = 0; i < 400 && stroll.going; i++) {
      asked = 0;
      stroll.update(1 / 60);
      most.push(asked);
    }
    most.sort((a, b) => b - a);
    expect(most[0]!).toBeLessThan(3000);
    expect(most[3]!).toBeLessThan(400);
    // And nothing more than before where nothing is in the way.
    expect(most[Math.floor(most.length / 2)]!).toBeLessThanOrEqual(1);
  });

  it("the way round is part of the path that is shown, and a press on the way changes it", () => {
    const at: [number, number] = [0, 0];
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: (x, z) => Math.abs(x) > 1 || Math.abs(z - 3) > 0.6, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms });
    stroll.tap(0, 6);
    for (let i = 0; i < 90; i++) stroll.update(1 / 60);
    expect(stroll.path.length).toBeGreaterThan(1);
    expect(stroll.target).toEqual([0, 6]);
    ms += 1000;
    stroll.to(0, 0);
    expect(stroll.path).toEqual([[0, 0]]);
    for (let i = 0; i < 300; i++) stroll.update(1 / 60);
    expect(Math.hypot(...at)).toBeLessThan(0.05);
  });

  it("a headset's step slides too, no further than it is long, and never off the floor", () => {
    expect(stepAlong(0, 0, 0, 4, () => true)()).toEqual([expect.closeTo(0, 5), expect.closeTo(4, 1)]);
    const [x, z] = lands(0, 6, 5, 2, cross).at;
    expect(cross(x, z)).toBe(true);
    expect(z).toBeLessThan(3);
    expect(Math.hypot(x, z - 6)).toBeLessThanOrEqual(Math.hypot(5, 4) + 1e-6);
    const wall = lands(0, 0, 0, 4, (_x, zz) => zz < 2).at;
    expect(wall[0]).toBeCloseTo(0, 1);
    expect(wall[1]).toBeGreaterThan(1.85);
    expect(stepAlong(0, 0, Number.NaN, 1, () => true)()).toEqual([0, 0]);
  });

  it("round a round place (the Arcade's edge): from every spot by it, a step and a walk aslant both go along it", () => {
    const field = (x: number, z: number) => Math.hypot(x, z + 9) <= 15.5;
    for (let z = -8.6; z <= -3; z += 0.05)
      for (const inside of [0, 0.004, 0.013, 0.04]) {
        const from: [number, number] = [-(Math.sqrt(15.5 ** 2 - (z + 9) ** 2) - inside), z];
        const [x, zz] = lands(...from, from[0] - 3, z + 3, field).at;
        expect(field(x, zz)).toBe(true);
        expect(Math.hypot(x - from[0], zz - z), `a step from ${from}`).toBeGreaterThan(0.8);
        const at: [number, number] = [...from];
        const stroll = createStroll({ where: () => [at[0], at[1]], canStand: field, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)) });
        stroll.tap(from[0] - 3, z + 3);
        for (let i = 0; i < 600 && stroll.going; i++) stroll.update(1 / 60);
        expect(Math.hypot(at[0] - from[0], at[1] - z), `a walk from ${from}`).toBeGreaterThan(0.8);
      }
  });

  it("finds no way to a spot nobody may stand on, and none that is long", () => {
    expect(wayRound(0, 2.3, 0, 3, (x, z) => Math.abs(x) > 1 || Math.abs(z - 3) > 0.6)).toBeNull();
    expect(wayRound(0, 2.3, 0, 6, (x, z) => Math.abs(x) > 30 || Math.abs(z - 3) > 0.6)).toBeNull();
  });
});

describe("on ground where every look costs", () => {
  /** A clock that runs only while the floor is asked about: `cost` ms for each spot, as in a world with much sculpted ground. */
  const dear = (cost: number, floor: (x: number, z: number) => boolean) => {
    const it = { t: 0, may: (x: number, z: number) => ((it.t += cost), floor(x, z)) };
    vi.spyOn(performance, "now").mockImplementation(() => it.t);
    return it;
  };
  afterEach(() => vi.restoreAllMocks());
  // A wall ahead with an end to go round, and one that runs on past any reach.
  const pillar = (x: number, z: number) => Math.abs(x - 0.2) > 1.6 || Math.abs(z - 3) > 0.6;
  const wall = (_x: number, z: number) => z < 2;
  const walk = (cost: number, floor: typeof pillar, to: [number, number]) => {
    const ground = dear(cost, floor);
    const at: [number, number] = [0, 0];
    let blocked = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: ground.may, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => 0, onBlocked: () => blocked++ });
    stroll.to(...to);
    let worst = 0;
    let frames = 0;
    for (; stroll.going && frames < 2000; frames++) {
      const began = ground.t;
      stroll.update(1 / 60);
      expect(floor(at[0], at[1])).toBe(true);
      worst = Math.max(worst, ground.t - began);
    }
    return { at, blocked, worst, frames, stroll };
  };

  it("never holds a frame for long, and still finds the same way round a little later", () => {
    const free = walk(0, pillar, [0, 6]);
    expect(free.at).toEqual([expect.closeTo(0, 1), expect.closeTo(6, 1)]);
    for (const cost of [0.05, 0.2, 0.7]) {
      const got = walk(cost, pillar, [0, 6]);
      expect(got.at, String(cost)).toEqual([expect.closeTo(0, 1), expect.closeTo(6, 1)]);
      // The looking's own time, the spot it ran out on, and the two asked about to take the step itself.
      expect(got.worst, String(cost)).toBeLessThanOrEqual(LOOK_MS + 3 * cost + 1e-6);
      expect(got.frames).toBeLessThan(free.frames + 240);
    }
  });

  it("starts at once, whatever a look costs, and stops at the edge where there is no way", () => {
    const got = walk(0.7, wall, [0, 6]);
    expect(got.at[1]).toBeCloseTo(2, 1);
    expect(got.blocked).toBe(1);
    const ground = dear(0.7, wall);
    const at: [number, number] = [0, 0];
    let ms = 0;
    const stroll = createStroll({ where: () => [at[0], at[1]], canStand: ground.may, move: (dx, dz) => ((at[0] += dx), (at[1] += dz)), now: () => ms });
    stroll.to(0, 6);
    stroll.update(1 / 60);
    expect(at[1]).toBeCloseTo(WALK_SPEED / 60, 5);
    // Pressed elsewhere while it looks: they go there in the very next frame.
    for (let i = 0; i < 200 && at[1] < 1.95; i++) stroll.update(1 / 60);
    for (let i = 0; i < 3; i++) stroll.update(1 / 60);
    const [x, z] = at;
    ms = 5000;
    stroll.to(0, -3);
    stroll.update(1 / 60);
    expect([at[0] - x, at[1] - z]).toEqual([expect.closeTo(0, 2), expect.closeTo(-WALK_SPEED / 60, 2)]);
  });

  it("a headset's step lands on the same spot, whatever a look costs: only a few frames later, and none of them held", () => {
    const corner = (x: number, z: number) => x > 1.8 || z < 2;
    const cheap = dear(0.0001, corner);
    const free = lands(0, 0, 2.5, 4, cheap.may);
    expect(free.frames).toBe(1);
    expect(Math.hypot(2.5 - free.at[0], 4 - free.at[1])).toBeLessThan(1);
    for (const cost of [0.02, 0.05, 0.2]) {
      const ground = dear(cost, corner);
      const where = stepAlong(0, 0, 2.5, 4, ground.may);
      let at: [number, number] | null = null;
      let frames = 0;
      while (!at) {
        const began = ground.t;
        at = where();
        frames++;
        // The straight part asks about each 10 cm of it, as ever; the looking has its own two milliseconds.
        expect(ground.t - began, String(cost)).toBeLessThanOrEqual(50 * cost + STEP_LOOK_MS + 3 * cost);
      }
      expect(at, String(cost)).toEqual(free.at);
      expect(frames).toBeGreaterThan(1);
      expect(frames, String(cost)).toBeLessThan(22);
    }
  });

  it("one slow moment, at any question, never loses a headset's step", () => {
    const field = (x: number, z: number) => Math.hypot(x, z + 9) <= 15.5;
    const free = lands(-15.44, -7.78, -18.44, -4.78, dear(0, field).may);
    expect(free.at[1]).toBeGreaterThan(-5.7);
    for (let slow = 1; slow < 320; slow += 3) {
      const ground = dear(0, field);
      let n = 0;
      const got = lands(-15.44, -7.78, -18.44, -4.78, (x, z) => (++n === slow && (ground.t += 3), ground.may(x, z)));
      expect(got.at, `slow at question ${slow}`).toEqual(free.at);
      expect(got.frames).toBeLessThanOrEqual(2);
    }
  });

  it("where every question is very dear it gives up after a while, and lands where it has come to", () => {
    const got = lands(0, 0, 2.5, 4, dear(3, (x, z) => x > 1.8 || z < 2).may);
    expect(got.frames).toBe(22);
    expect(got.at[1]).toBeGreaterThan(1.8);
  });
});
