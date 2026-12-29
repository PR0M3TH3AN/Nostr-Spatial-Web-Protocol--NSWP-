// The livelier way of moving at a desk (brisk.ts): the body, the pace, a step in parts and the closer look by themselves,
// and that nothing of it reaches a world that doesn't ask.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BRISK, briskPace, briskWant, closerFov, createBrisk, createBriskBody, createBriskWalk, createBriskZoom, moveInParts, tellOfCtrlW, type BriskGround } from "../src/brisk.js";
import { CROUCH_DROP, CROUCH_EASE_S, CROUCH_PACE } from "../src/crouch.js";
import { JUMP_GRAVITY, JUMP_HEIGHT } from "../src/jump.js";
import { RUN, TOP_SPEED, WALK_SPEED } from "../src/stroll.js";
import { DESK_WORDS } from "../src/fps.js";
import { helpWords } from "../src/ui/help.js";
import { createControls } from "../src/ui/model.js";

const EYE = 1.6;
/** Frame lengths of 30, 60 and 144 pictures a second, and 60 with a long frame every eleventh. */
const RATES: [string, (i: number) => number][] = [
  ["30", () => 1 / 30],
  ["60", () => 1 / 60],
  ["144", () => 1 / 144],
  ["uneven", (i) => (i % 11 === 5 ? 0.1 : 1 / 60)],
];
/** A person half a head wide in a world of boxes along x: [from, to, bottom, top]. `solid` boxes hold nobody up by name. */
type Box = { from: number; to: number; bottom: number; top: number; noFloor?: boolean };
function place(boxes: Box[], x = 0) {
  const w = { x, base: 0 };
  const under = (at: number) => boxes.filter((b) => at + 0.2 > b.from && at - 0.2 < b.to);
  const fitsAt = (at: number, feet: number, tall: number) => !under(at).some((b) => b.bottom < feet + tall + 0.12 && b.top > feet + 0.025);
  const ground: BriskGround = {
    floor: (feet) => {
      const tops = under(w.x).filter((b) => !b.noFloor && b.top - w.base <= feet + 0.05).map((b) => b.top - w.base);
      const best = Math.max(-w.base, ...tops);
      // On a thing that is no floor by name, they stand all the same.
      return best < feet - 0.05 && !fitsAt(w.x, w.base + feet - 0.05, 0) && fitsAt(w.x, w.base + feet, 0) ? feet : best;
    },
    fits: (feet, tall) => fitsAt(w.x, w.base + feet, tall),
    holds: (feet) => !fitsAt(w.x, w.base + feet, 0),
    land: (feet) => void (w.base += feet),
  };
  return { w, ground, fitsAt };
}

describe("the usual way of moving", () => {
  it("is as it was, in every figure and word", () => {
    expect([WALK_SPEED, RUN, TOP_SPEED, JUMP_HEIGHT, JUMP_GRAVITY, CROUCH_DROP, CROUCH_PACE, CROUCH_EASE_S]).toEqual([2.4, 1.75, 2.4 * 1.75, 0.45, 9.8, 0.45, 0.5, 0.15]);
    expect(DESK_WORDS.nowIntense).toContain("Shift runs, Space jumps, F uses");
    expect(helpWords("world")).toContain("Shift runs and Space jumps.");
    expect(helpWords("world")).not.toContain("closer");
    expect(helpWords("world", true)).toContain("Z to look closer");
  });
});

describe("a brisk body", () => {
  it.each(RATES)("jumps as high and as long at %s pictures a second", (_, frame) => {
    let landed = 0;
    const body = createBriskBody({ eye: EYE, onLand: () => landed++ });
    expect(body.jump()).toBe(true);
    expect(body.jump()).toBe(false);
    let top = 0;
    let t = 0;
    for (let i = 0; body.airborne; i++) {
      const dt = frame(i);
      body.step(dt, false);
      t += dt;
      top = Math.max(top, body.feet);
    }
    // The highest picture is a little under the highest point, by at most half a frame's fall.
    expect(top).toBeGreaterThan(BRISK.jump - (BRISK.gravity * 0.05 ** 2) / 2 - 1e-6);
    expect(top).toBeLessThanOrEqual(BRISK.jump + 1e-9);
    expect(t).toBeGreaterThanOrEqual(0.628);
    expect(t).toBeLessThan(0.628 + 0.1);
    expect([body.feet, body.raised, landed]).toEqual([0, 0, 1]);
  });

  it("goes down to 0.75 m in 0.4 s and up again in 0.2 s", () => {
    const body = createBriskBody({ eye: EYE });
    const after = (s: number, crouch: boolean) => {
      for (let i = 0; i < Math.round(s * 100); i++) body.step(0.01, crouch);
      return body.tall;
    };
    expect(after(0.3, true)).toBeGreaterThan(0.76);
    expect(after(0.11, true)).toBeCloseTo(0.75, 6);
    expect(body.raised).toBeCloseTo(-0.85, 6);
    expect(after(0.1, false)).toBeLessThan(1.5);
    expect(after(0.11, false)).toBeCloseTo(1.6, 6);
  });

  it.each([["crouched on the way up", 0.05], ["crouched before it", -1]])("pulls the feet up to 1.4 m, %s", (_, from) => {
    const body = createBriskBody({ eye: EYE });
    if (from < 0) for (let i = 0; i < 60; i++) body.step(1 / 60, true);
    body.jump();
    let top = 0;
    let jolt = 0;
    let was = body.raised;
    for (let t = 0; body.airborne; t += 1 / 120) {
      body.step(1 / 120, t >= from);
      top = Math.max(top, body.feet);
      jolt = Math.max(jolt, Math.abs(body.raised - was));
      was = body.raised;
    }
    expect(top).toBeGreaterThan(1.39);
    expect(top).toBeLessThanOrEqual(1.4 + 1e-9);
    // The view goes no faster than the body does, landing and all.
    expect(jolt).toBeLessThan(0.07);
  });

  it.each(RATES)("climbs onto 0.7 m with a jump, onto 1.3 m with a crouch too, and never onto 1.6 m, at %s", (_, frame) => {
    const climb = (height: number, crouch: boolean) => {
      const { w, ground, fitsAt } = place([{ from: 1, to: 4, bottom: 0, top: height }], 0.6);
      const body = createBriskBody({ eye: EYE, ground: () => ground });
      const walk = createBriskWalk();
      body.jump();
      let jolt = 0;
      let was = EYE;
      for (let i = 0, t = 0; t < 1.2; i++) {
        const dt = frame(i);
        body.step(dt, crouch && t > 0.02 && t < 0.9);
        const eye = w.base + body.feet + body.tall;
        jolt = Math.max(jolt, Math.abs(eye - was) / dt);
        was = eye;
        const [dx] = walk.step(dt, BRISK.walk, 0, body.airborne);
        moveInParts({ where: () => [w.x, 0], canStand: (x) => x < 3 && fitsAt(x, w.base + body.feet, body.down ? body.tall : EYE), move: (mx) => void (w.x += mx) }, dx, 0);
        t += dt;
      }
      expect(jolt).toBeLessThan(8);
      return w.base + body.feet;
    };
    expect(climb(0.7, false)).toBeCloseTo(0.7, 2);
    expect(climb(1.3, false)).toBe(0);
    expect(climb(1.3, true)).toBeCloseTo(1.3, 2);
    expect(climb(1.6, true)).toBe(0);
  });

  it("stays low under something 1 m up, and gets up once out from under it", () => {
    const { w, ground, fitsAt } = place([{ from: 1, to: 3, bottom: 1, top: 2 }]);
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    expect(fitsAt(2, 0, body.tall)).toBe(false);
    for (let i = 0; i < 30; i++) body.step(1 / 60, true);
    expect(fitsAt(2, 0, body.tall)).toBe(true);
    w.x = 2;
    for (let i = 0; i < 60; i++) body.step(1 / 60, false);
    expect([body.down, body.tall]).toEqual([true, 0.75]);
    // Nor can they jump up through it.
    body.jump();
    for (let i = 0; i < 60; i++) {
      body.step(1 / 60, false);
      expect(body.feet + body.tall).toBeLessThan(1);
    }
    expect(body.airborne).toBe(false);
    w.x = 0;
    for (let i = 0; i < 30; i++) body.step(1 / 60, false);
    expect([body.down, body.tall]).toEqual([false, 1.6]);
  });

  it("lets the feet down again when crouch is let go in the air, and not where there is no room", () => {
    const body = createBriskBody({ eye: EYE });
    body.jump();
    for (let i = 0; i < 15; i++) body.step(1 / 60, true);
    expect(body.feet).toBeGreaterThan(1.3);
    for (let i = 0; i < 12; i++) body.step(1 / 60, false);
    expect(body.tall).toBeCloseTo(1.6, 6);
    // A ledge 1.3 m up with 1 m of room above it.
    const { w, ground } = place([{ from: 1, to: 3, bottom: 0, top: 1.3 }, { from: 1, to: 3, bottom: 2.3, top: 3 }]);
    const low = createBriskBody({ eye: EYE, ground: () => ground });
    low.jump();
    for (let i = 0; i < 18; i++) low.step(1 / 60, true);
    w.x = 2;
    for (let i = 0; i < 60; i++) low.step(1 / 60, false);
    expect(w.base).toBeCloseTo(1.3, 2);
    expect([low.down, low.airborne]).toEqual([true, false]);
  });

  it.each([1 / 60, 0.1, 1])("falls off an edge onto the floor below, and through nothing, with frames of %s s", (dt) => {
    const { w, ground } = place([{ from: -1, to: 1, bottom: 11.9, top: 12 }, { from: 1.5, to: 9, bottom: 4.95, top: 5 }], 0);
    w.base = 12;
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    body.step(dt, false);
    expect(body.airborne).toBe(false);
    w.x = 2;
    body.step(1 / 60, false);
    expect(body.airborne).toBe(true);
    for (let t = 0; t < 3; t += dt) body.step(dt, false);
    expect([body.airborne, w.base]).toEqual([false, 5]);
  });

  it("stands on a wall whose top is no floor by name", () => {
    const { w, ground } = place([{ from: 1, to: 1.2, bottom: 0, top: 0.6, noFloor: true }]);
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    body.jump();
    for (let i = 0; i < 18; i++) body.step(1 / 60, false);
    w.x = 1.1;
    for (let i = 0; i < 60; i++) body.step(1 / 60, false);
    expect(body.airborne).toBe(false);
    expect(w.base).toBeCloseTo(0.6, 1);
  });

  it("stops where it is when a page plants it", () => {
    const { w, ground } = place([]);
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    body.jump();
    for (let i = 0; i < 12; i++) body.step(1 / 60, false);
    const eye = body.feet + body.tall;
    body.plant();
    expect([body.airborne, body.feet]).toEqual([false, 0]);
    expect(w.base + body.tall).toBeCloseTo(eye, 6);
  });
});

describe("a brisk pace", () => {
  it("is a walk, a sprint, a slow walk and a third of a walk crouched, and crouching in the air slows nobody", () => {
    expect([briskPace({}, false), briskPace({ sprint: true }, false), briskPace({ slow: true }, false), briskPace({ sprint: true }, true), briskPace({ sprint: true }, true, true)]).toEqual([3.6, 6.5, 2.4, 1.2, 6.5]);
    const [x, z] = briskWant({ forward: true, right: true }, 0, 3.6);
    expect(Math.hypot(x, z)).toBeCloseTo(3.6, 9);
    expect(z).toBeLessThan(0);
  });

  it.each(RATES)("covers the same ground at %s pictures a second, and starts and stops within a tenth of a second or so", (_, frame) => {
    const walk = createBriskWalk();
    const go = (seconds: number, speed: number) => {
      let far = 0;
      for (let i = 0, t = 0; t < seconds - 1e-9; i++) {
        const dt = Math.min(frame(i), seconds - t);
        far += walk.step(dt, speed, 0, false)[0];
        t += dt;
      }
      return far;
    };
    // The whole second less half of the time getting up to speed.
    expect(go(1, 6.5)).toBeCloseTo(6.5 * (1 - 0.065), 6);
    expect(go(0.13, 0)).toBeCloseTo(6.5 * 0.065, 6);
    expect(go(0.5, 0)).toBeCloseTo(0, 9);
  });

  it("asks along the way, so a sprint at 20 pictures a second doesn't step over a thin wall", () => {
    let at = 0;
    const wall = (x: number) => !(x > 1 - 0.23 && x < 1.1 + 0.23);
    const o = { where: () => [at, 0] as const, canStand: (x: number) => wall(x), move: (dx: number) => void (at += dx) };
    let blocked = 0;
    for (let i = 0; i < 40; i++) if (!moveInParts(o, 6.5 / 20, 0)) blocked++;
    expect(at).toBeGreaterThan(0.6);
    expect(at).toBeLessThan(0.77);
    expect(blocked).toBeGreaterThan(30);
  });
});

describe("the closer look", () => {
  it("is three and a half times closer in 0.4 s and gone in 0.2 s", () => {
    const zoom = createBriskZoom();
    zoom.hold("right", true);
    expect(zoom.step(0.2, true)).toBeLessThan(3.4);
    expect(zoom.step(0.2, true)).toBeCloseTo(3.5, 9);
    expect(Math.tan((closerFov(60, 3.5) * Math.PI) / 360) * 3.5).toBeCloseTo(Math.tan(Math.PI / 6), 9);
    zoom.hold("key", true);
    zoom.hold("right", false);
    expect(zoom.step(0.1, true)).toBeCloseTo(3.5, 9);
    zoom.release();
    expect(zoom.step(0.1, true)).toBeGreaterThan(1);
    expect(zoom.step(0.1, true)).toBe(1);
  });

  it("ends at once where it isn't allowed, and doesn't come back by itself", () => {
    const zoom = createBriskZoom();
    zoom.hold("key", true);
    zoom.step(1, true);
    expect(zoom.step(0.01, false)).toBe(1);
    expect(zoom.step(1, true)).toBe(1);
  });
});

describe("keys and camera", () => {
  type Ev = Record<string, unknown> & { stopped?: boolean };
  let page: Map<string, Set<(e: Ev) => void>>;
  let canvas: Map<string, Set<(e: Ev) => void>>;
  const before = { ...(globalThis as Record<string, unknown>) };
  const target = (all: Map<string, Set<(e: Ev) => void>>) => ({
    addEventListener: (t: string, fn: (e: Ev) => void) => void (all.get(t) ?? all.set(t, new Set()).get(t)!).add(fn),
    removeEventListener: (t: string, fn: (e: Ev) => void) => void all.get(t)?.delete(fn),
  });
  const send = (all: Map<string, Set<(e: Ev) => void>>, type: string, e: Ev = {}) => {
    const ev: Ev = { target: null, repeat: false, ctrlKey: false, metaKey: false, altKey: false, buttons: 0, ...e, preventDefault: () => void (ev.stopped = true) };
    for (const fn of [...(all.get(type) ?? [])]) fn(ev);
    return !!ev.stopped;
  };
  const g = globalThis as Record<string, unknown>;
  beforeEach(() => {
    page = new Map();
    canvas = new Map();
    Object.assign(g, target(page));
    g.document = { ...target(page), pointerLockElement: null };
  });
  let made: (() => void)[] = [];
  afterEach(() => {
    // A key still held at the end of one test is let go before the next.
    for (const done of made.splice(0)) done();
    for (const k of ["addEventListener", "removeEventListener", "document"]) {
      if (k in before) g[k] = before[k];
      else delete g[k];
    }
  });
  const make = (o: { shortcuts?: boolean; itemHasButton?: boolean; ground?: BriskGround; canStand?: (x: number, z: number) => boolean } = {}) => {
    const controls = createControls({ title: "The Range" });
    controls.setMoving("intense");
    const camera = { fov: 60, updateProjectionMatrix() {} };
    const now = { asked: true, covered: false, above: false, swims: false };
    const told = vi.fn();
    const at = [0, 0];
    const brisk = createBrisk({
      controls,
      dom: target(canvas) as unknown as HTMLElement,
      camera,
      eye: EYE,
      asked: () => now.asked,
      covered: () => now.covered,
      sight: () => ({ button: !!o.itemHasButton, up: false }),
      shortcuts: () => !!o.shortcuts,
      above: () => now.above,
      swims: () => now.swims,
      onCtrlCrouch: told,
      ground: () => o.ground,
      where: () => [at[0]!, at[1]!],
      canStand: o.canStand ?? (() => true),
      move: (x, z) => void ((at[0]! += x), (at[1]! += z)),
    });
    made.push(() => brisk.dispose());
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s * 100); i++) brisk.update(0.01);
      return camera.fov;
    };
    run(0.01);
    return { brisk, camera, now, run, controls, at, told };
  };

  it("stands down whole while it isn't asked for", () => {
    const { brisk, now, run, camera } = make();
    now.asked = false;
    expect(brisk.update(0.01)).toBeNull();
    send(canvas, "mousedown", { button: 2 });
    send(page, "keydown", { code: "KeyZ" });
    expect(send(canvas, "contextmenu")).toBe(false);
    expect(brisk.jump()).toBe(false);
    now.asked = true;
    expect(run(1)).toBe(60);
    expect(camera.fov).toBe(60);
  });

  it("looks closer by the right button, Z and the left, and slows the mouse by the same", () => {
    const { brisk, run } = make();
    const near = closerFov(60, 3.5);
    send(canvas, "mousedown", { button: 2 });
    expect(send(canvas, "contextmenu")).toBe(true);
    expect(run(0.5)).toBeCloseTo(near, 6);
    expect(brisk.look).toBeCloseTo(1 / 3.5, 6);
    send(page, "mouseup", { button: 2 });
    expect(run(0.3)).toBe(60);
    send(page, "keydown", { code: "KeyZ" });
    expect(run(0.5)).toBeCloseTo(near, 6);
    send(page, "keyup", { code: "KeyZ" });
    expect(run(0.3)).toBe(60);
    brisk.left();
    expect(run(0.5)).toBeCloseTo(near, 6);
    send(page, "mouseup", { button: 0 });
    expect(run(0.3)).toBe(60);
  });

  it("never looks closer for Undo, nor by a button that is an item's", () => {
    const { brisk, run } = make({ itemHasButton: true });
    send(page, "keydown", { code: "KeyZ", ctrlKey: true });
    send(canvas, "mousedown", { button: 2 });
    brisk.left();
    expect(run(1)).toBe(60);
  });

  it("never sticks: the menu, a lost window, a lost pointer, a hidden page, a button let go outside", () => {
    const { now, run } = make();
    const ends: [string, () => void][] = [
      ["menu", () => void (now.covered = true)],
      ["blur", () => void send(page, "blur")],
      ["pointer", () => void send(page, "pointerlockchange")],
      ["hidden", () => void send(page, "visibilitychange")],
    ];
    for (const [name, end] of ends) {
      now.covered = false;
      send(canvas, "mousedown", { button: 2 });
      send(page, "keydown", { code: "KeyZ" });
      expect(run(0.5), name).toBeLessThan(30);
      end();
      expect(run(0.3), name).toBe(60);
      now.covered = false;
      expect(run(0.5), name).toBe(60);
    }
    send(canvas, "mousedown", { button: 2 });
    run(0.5);
    send(page, "mousemove", { buttons: 0 });
    expect(run(0.3)).toBe(60);
    // It ends at once, in the same frame, where the world stops asking (a headset, the map from above).
    send(canvas, "mousedown", { button: 2 });
    run(0.5);
    now.asked = false;
    expect(run(0.01)).toBe(60);
  });

  it("goes back to the width the visitor chose meanwhile", () => {
    const { camera, run } = make();
    send(canvas, "mousedown", { button: 2 });
    run(0.5);
    camera.fov = 90;
    expect(run(0.01)).toBeCloseTo(closerFov(90, 3.5), 6);
    send(page, "mouseup", { button: 2 });
    expect(run(0.3)).toBe(90);
  });

  it("crouches on Ctrl and C at once in play; while building, Ctrl waits, and a shortcut never dips the view", () => {
    const ctrl = { code: "ControlLeft", ctrlKey: true };
    const play = make();
    send(page, "keydown", ctrl);
    play.run(0.05);
    expect(play.brisk.body.down).toBe(true);
    send(page, "keyup", { code: "ControlLeft" });
    play.brisk.dispose();
    const build = make({ shortcuts: true });
    send(page, "keydown", ctrl);
    build.run(0.2);
    expect(build.brisk.body.tall).toBe(1.6);
    send(page, "keydown", { code: "KeyZ", ctrlKey: true });
    build.run(1);
    expect(build.brisk.body.tall).toBe(1.6);
    send(page, "keyup", { code: "ControlLeft" });
    send(page, "keydown", ctrl);
    build.run(0.85);
    expect(build.brisk.body.tall).toBeCloseTo(0.75, 6);
    send(page, "keyup", { code: "ControlLeft" });
    send(page, "keydown", { code: "KeyC" });
    build.run(0.05);
    expect(build.brisk.body.down).toBe(true);
  });

  it("keeps Alt from the browser, and walks slowly with it", () => {
    const { brisk, run } = make();
    expect(send(page, "keydown", { code: "AltLeft", altKey: true })).toBe(true);
    expect(send(page, "keydown", { code: "KeyD", altKey: true })).toBe(true);
    run(0.01);
    expect(brisk.slow).toBe(true);
    send(page, "blur");
    expect(brisk.slow).toBe(false);
  });

  it("crouches with Alt held, on C and on Ctrl, and only here", () => {
    const { brisk, run, controls } = make();
    send(page, "keydown", { code: "AltLeft", altKey: true });
    for (const [code, ctrlKey] of [["KeyC", false], ["ControlLeft", true]] as const) {
      send(page, "keydown", { code, altKey: true, ctrlKey });
      run(0.5);
      expect(brisk.body.tall, code).toBeCloseTo(0.75, 6);
      send(page, "keyup", { code, altKey: true });
      run(0.5);
      expect(brisk.body.tall, code).toBe(1.6);
    }
    // Any other world leaves Alt with a letter to the browser, as before.
    brisk.dispose();
    const means = controls.means([{ meaning: "crouch" }]);
    send(page, "keydown", { code: "KeyC", altKey: true });
    expect(means.is("crouch")).toBe(false);
    means.done();
  });

  it("keeps the wait on Ctrl with a walking key too while building: Save neither dips the view nor takes a step", () => {
    const { brisk, at, run } = make({ shortcuts: true });
    const frames = (n: number, held = {}) => {
      for (let i = 0; i < n; i++) {
        brisk.update(1 / 60);
        brisk.walk(1 / 60, held, 0);
      }
    };
    send(page, "keydown", { code: "ControlLeft", ctrlKey: true });
    frames(6);
    send(page, "keydown", { code: "KeyS", ctrlKey: true });
    frames(9, { back: true });
    expect([brisk.body.tall, at]).toEqual([1.6, [0, 0]]);
    // Held on, it is a crouch, and they walk.
    frames(60, { back: true });
    expect(brisk.body.tall).toBeCloseTo(0.75, 6);
    expect(at[1]).toBeGreaterThan(0.5);
    // Somebody walking already walks on through the wait.
    send(page, "keyup", { code: "ControlLeft" });
    run(0.5);
    frames(30, { back: true });
    const z = at[1]!;
    send(page, "keydown", { code: "ControlLeft", ctrlKey: true });
    frames(12, { back: true });
    expect(brisk.body.tall).toBe(1.6);
    expect(at[1]! - z).toBeGreaterThan(0.6);
  });

  it("doesn't crouch under an open menu", () => {
    const { brisk, now, run } = make();
    now.covered = true;
    send(page, "keydown", { code: "KeyC" });
    run(0.5);
    expect([brisk.body.down, brisk.body.tall]).toEqual([false, 1.6]);
  });

  it("asks along the way, not only at the end of a long frame's step", () => {
    const { brisk, at } = make({ canStand: (_x, z) => Math.abs(z + 1) > 0.06 });
    for (let i = 0; i < 20; i++) {
      brisk.update(0.1);
      brisk.walk(0.1, { forward: true, sprint: true }, 0);
    }
    expect(at[1]).toBeGreaterThan(-1);
    expect(at[1]).toBeLessThan(-0.7);
  });

  it("stays low when it ends under something low, until there is room, and never on a map from above", () => {
    let roof = true;
    const ground: BriskGround = { floor: () => 0, fits: (_feet, tall) => !roof || tall < 1, land() {} };
    const { brisk, now, run } = make({ ground });
    send(page, "keydown", { code: "KeyC" });
    run(0.5);
    now.asked = false;
    run(1);
    expect(brisk.stoop).toBeCloseTo(0.85, 6);
    roof = false;
    run(0.1);
    expect(brisk.stoop).toBeGreaterThan(0.2);
    expect(brisk.stoop).toBeLessThan(0.6);
    run(0.2);
    expect(brisk.stoop).toBe(0);
    roof = now.asked = true;
    run(0.01);
    expect(brisk.body.tall).toBeCloseTo(0.75, 6);
    now.asked = false;
    now.above = true;
    run(0.01);
    expect(brisk.stoop).toBe(0);
  });

  it("tells of a crouch on Ctrl once each time, and never of one on C or of a shortcut", () => {
    const { told, run } = make({ shortcuts: true });
    send(page, "keydown", { code: "KeyC" });
    run(0.5);
    send(page, "keyup", { code: "KeyC" });
    run(0.5);
    send(page, "keydown", { code: "ControlLeft", ctrlKey: true });
    run(0.1);
    send(page, "keydown", { code: "KeyZ", ctrlKey: true });
    run(1);
    send(page, "keyup", { code: "ControlLeft" });
    expect(told).not.toHaveBeenCalled();
    run(0.1);
    send(page, "keydown", { code: "ControlLeft", ctrlKey: true });
    run(1);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("goes down on C and on Ctrl pressed in the water, not on a crouch they came in with", () => {
    const { brisk, now, run, told } = make();
    send(page, "keydown", { code: "KeyC" });
    run(0.5);
    expect(brisk.body.down).toBe(true);
    now.swims = true;
    run(0.5);
    expect([brisk.afloat, brisk.dives, brisk.body.down, brisk.body.tall]).toEqual([true, false, false, EYE]);
    send(page, "keyup", { code: "KeyC" });
    run(0.1);
    send(page, "keydown", { code: "KeyC" });
    run(0.1);
    expect(brisk.dives).toBe(true);
    send(page, "keyup", { code: "KeyC" });
    run(0.1);
    expect([brisk.dives, told.mock.calls.length]).toEqual([false, 0]);
    send(page, "keydown", { code: "ControlLeft", ctrlKey: true });
    run(0.5);
    expect([brisk.dives, told.mock.calls.length]).toEqual([true, 1]);
    now.covered = true;
    run(0.1);
    expect(brisk.dives).toBe(false);
    now.covered = false;
    now.swims = false;
    run(0.5);
    expect([brisk.dives, brisk.body.down]).toEqual([false, true]);
  });

  it("doesn't jump, and neither Shift nor Alt changes a swimmer's pace", () => {
    const { brisk, now, run, at } = make();
    const second = (held: { sprint?: boolean }) => {
      const from = at[1]!;
      for (let i = 0; i < 100; i++) { brisk.update(0.01); brisk.walk(0.01, { forward: true, ...held }, 0); }
      return from - at[1]!;
    };
    expect(second({ sprint: true })).toBeGreaterThan(6);
    now.swims = true;
    run(0.01);
    expect(brisk.jump()).toBe(false);
    // In with the speed they had, which the water takes from them.
    const first = second({ sprint: true });
    expect(first).toBeGreaterThan(2.8);
    expect(first).toBeLessThan(4);
    expect(second({ sprint: true })).toBeCloseTo(WALK_SPEED, 6);
    send(page, "keydown", { code: "AltLeft", altKey: true });
    expect(second({})).toBeCloseTo(WALK_SPEED, 6);
    now.swims = false;
    run(0.01);
    expect(brisk.jump()).toBe(true);
  });
});

describe("in the water", () => {
  it("has the body rest while they swim: no edge to fall off, no landing, no crouch, and in with the speed they had", () => {
    const landed: number[] = [];
    const ground: BriskGround = { floor: () => -30, fits: () => true, land: (feet) => void landed.push(feet) };
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    for (let i = 0; i < 60; i++) body.step(1 / 60, true, true);
    expect([body.airborne, body.feet, body.tall, body.speed, landed.length]).toEqual([false, 0, EYE, 0, 0]);
    for (let i = 0; i < 60; i++) body.step(1 / 60, false);
    expect(body.speed).toBeCloseTo(-BRISK.gravity, 6);
    const feet = body.feet;
    body.step(1 / 60, false, true);
    expect([body.airborne, body.feet, body.speed]).toEqual([false, 0, 0]);
    expect(landed).toEqual([feet]);
  });

  it("keeps the eye as high as the water they stand in asks, but never into a roof", () => {
    let level = 1, roof = 9;
    const ground: BriskGround = { floor: () => 0, fits: (_feet, tall) => tall < roof, lowest: () => level + 0.1, land() {} };
    const body = createBriskBody({ eye: EYE, ground: () => ground });
    const run = (s: number, crouch = true) => { for (let i = 0; i < s * 60; i++) body.step(1 / 60, crouch); return body.tall; };
    expect(run(1)).toBeCloseTo(1.1, 9);
    expect(body.down).toBe(true);
    level = 0.3;
    expect(run(1)).toBeCloseTo(0.75, 9);
    level = 1;
    expect(run(1 / 60)).toBeLessThan(0.9);
    expect(run(1)).toBeCloseTo(1.1, 9);
    level = 2;
    expect(run(1)).toBe(EYE);
    expect(body.down).toBe(false);
    roof = 1;
    expect(run(1)).toBeCloseTo(0.75, 9);
    roof = 9;
    expect(run(1, false)).toBe(EYE);
  });
});

describe("what Ctrl+W does, told once", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("says it once on a device, only outside full screen, and never where nothing is kept", () => {
    const kept = new Map<string, string>();
    const page = { fullscreenElement: {} as object | null };
    vi.stubGlobal("document", page);
    vi.stubGlobal("navigator", { platform: "Linux x86_64" });
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const say = vi.fn();
    tellOfCtrlW(say);
    expect(say).not.toHaveBeenCalled();
    page.fullscreenElement = null;
    tellOfCtrlW(say);
    tellOfCtrlW(say);
    expect(say.mock.calls).toEqual([["C also crouches. Ctrl+W would close this tab."]]);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    tellOfCtrlW(say);
    expect(say).toHaveBeenCalledTimes(1);
  });
});
