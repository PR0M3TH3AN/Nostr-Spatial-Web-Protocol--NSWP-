/**
 * The arch comes to a wrist the other hand reaches for, however that arm is turned (the owner, 2026-12-30;
 * docs/backlog/arch-comes-to-a-pointing-hand.md): the rule (arm-up.ts `createPointedArm`), the menu of the kit's own worlds
 * (console.ts), and a world of another engine (`hands()`).
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ARM_POINT, ARM_UP, armPlace, createPointedArm, FOREARM, type PointingArmHand, type Vec3 } from "../src/arm-up.js";
import { createConsole } from "../src/console.js";
import { hands as engineHands, handsPresenting, resetHands, sayArmBar } from "../src/engine-hands.js";
import { tellHolds } from "../src/hand-holds.js";
import { createMenuAim, MENU_AIM } from "../src/menu-aim.js";
import { createControls } from "../src/ui/model.js";

const DT = 1 / 72;
const EYES: Vec3 = [0, 1.6, 0];
/** Looking a little down, at one's hands. */
const AHEAD: Vec3 = [0, -0.6, -0.8];
const three = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];
type Side = "left" | "right";
/** A controller held at `at`, turned by `turn`, as the rule is given it: its ray is Meta's, 45° up from its grip's -z. */
const held = (side: Side, at: Vec3, turn: THREE.Quaternion, o: Partial<PointingArmHand> = {}): PointingArmHand => ({
  side, at, busy: false, holds: false, pressing: false,
  palm: three(new THREE.Vector3(side === "left" ? 1 : -1, 0, 0).applyQuaternion(turn)),
  z: three(new THREE.Vector3(0, 0, 1).applyQuaternion(turn)),
  ray: { at, toward: three(new THREE.Vector3(0, 0, -1).applyQuaternion(turn)) },
  ...o,
});
const arch = (h: PointingArmHand) => armPlace({ at: h.at, palm: h.palm, z: h.z! }, h.side, EYES, undefined, undefined, true).tiles;
/** The other hand, `far` from the arch of this arm, its ray `off` degrees beside it. */
const reaching = (arm: PointingArmHand, far = 0.25, off = 0, o: Partial<PointingArmHand> = {}): PointingArmHand => {
  const at = new THREE.Vector3(...arch(arm));
  const from = at.clone().add(new THREE.Vector3(arm.side === "left" ? 0.6 : -0.6, 0.2, 0.77).normalize().multiplyScalar(far));
  const toward = at.sub(from).normalize();
  toward.applyAxisAngle(new THREE.Vector3(0, 1, 0).cross(toward).normalize(), (off * Math.PI) / 180);
  return held(arm.side === "left" ? "right" : "left", three(from), new THREE.Quaternion(), { ray: { at: three(from), toward: three(toward) }, ...o });
};
const rolled = (degrees: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (degrees * Math.PI) / 180);
/** The left forearm across the body, as one holds it to be pointed at, rolled about itself: it lies 45° from the grip's own z. */
const across = (degrees: number) => {
  const e = new THREE.Vector3(0, FOREARM.elbow.y, FOREARM.elbow.z).normalize();
  return new THREE.Quaternion().setFromUnitVectors(e, new THREE.Vector3(-0.94, -0.1, 0.33).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(e, (degrees * Math.PI) / 180));
};
const LEFT_AT: Vec3 = [-0.06, 1.3, -0.35];
/** Four ways round, none of them the wrist turned up by the usual rule's say-so alone. */
const ROLLS = [0, 90, 180, 270];
const steps = (p: ReturnType<typeof createPointedArm>, hs: PointingArmHand[], arm: Side | "" = "", menu: "away" | "arm" | "front" = "away", s = 0.2) => {
  let last: ReturnType<typeof p.frame> = { arm: "", by: "" };
  for (let t = 0; t < s; t += DT) last = p.frame(DT, hs, EYES, AHEAD, (arm = arm || last.arm), menu);
  return last;
};

describe("a hand that reaches for the other's wrist", () => {
  it("two hands on a rifle bring nothing, whichever hand holds it and wherever the other lies on it", () => {
    for (const main of ["left", "right"] as const)
      for (const along of [0.1, 0.2, 0.3, 0.4])
        for (const roll of [-60, -30, 0, 30, 60]) {
          const other: Side = main === "left" ? "right" : "left";
          const x = main === "left" ? -0.1 : 0.1;
          const back = held(main, [x, 1.35, -0.2], rolled(0), { holds: true });
          const front = held(other, [x, 1.38, -0.2 - along], rolled(roll));
          // The free hand's own ray turned right at the holding one's arch, and the holding one's along the barrel, at the free one's.
          const at = (from: PointingArmHand, to: PointingArmHand) => ({ ...from, ray: { at: from.at, toward: three(new THREE.Vector3(...arch(to)).sub(new THREE.Vector3(...from.at)).normalize()) } });
          expect(steps(createPointedArm(), [at(back, front), at(front, back)]), `${main} ${along} ${roll}`).toMatchObject({ arm: "", by: "" });
          // The very same hands with nothing in them do: it is the rifle that is seen, and not the place they are in.
          expect(steps(createPointedArm(), [{ ...at(back, front), holds: false }, at(front, back)]).arm).not.toBe("");
        }
  });

  it("finds the arch on either arm, however it is turned, within a tenth of a second or so", () => {
    for (const side of ["left", "right"] as const)
      for (const roll of ROLLS) {
        const arm = held(side, side === "left" ? LEFT_AT : [0.06, 1.3, -0.35], rolled(roll));
        const p = createPointedArm();
        const both = [arm, reaching(arm)];
        expect(p.frame(DT, both, EYES, AHEAD, "", "away").arm, "not in passing").toBe("");
        expect(steps(p, both, "", "away", ARM_POINT.afterS + 2 * DT), `${side} ${roll}`).toMatchObject({ arm: side, by: side === "left" ? "right" : "left" });
      }
  });

  it("a bare hand is as near as its fingers, which point, not as its wrist", () => {
    const arm = held("left", LEFT_AT, across(0));
    const arch = new THREE.Vector3(...armPlace({ at: arm.at, palm: arm.palm, z: arm.z! }, "left", EYES, undefined, undefined, true).tiles);
    const way = new THREE.Vector3(1, 0.35, 0.4).normalize();
    const by = (wrist: number, fingers: number) => {
      const from = arch.clone().addScaledVector(way, fingers);
      return { ...held("right", three(arch.clone().addScaledVector(way, wrist)), rolled(0), { ray: { at: three(from), toward: three(way.clone().negate()) } }) };
    };
    const got = (wrist: number, fingers: number) => {
      const p = createPointedArm();
      let a = { arm: "" };
      for (let i = 0; i < 20; i++) a = p.frame(1 / 72, [arm, by(wrist, fingers)], EYES, AHEAD, "", "away");
      return a.arm;
    };
    expect(got(ARM_POINT.near + 0.05, ARM_POINT.near - 0.03)).toBe("left");
    expect(got(ARM_POINT.near + 0.1, ARM_POINT.near + 0.02)).toBe("");
  });

  it("lies on a side of that forearm the eyes can see, however it is turned, and doesn't flicker between two", () => {
    // Rolled all the way round and back again.
    const faces = (degrees: number, all: boolean, was?: ReturnType<typeof armPlace>) => {
      const h = held("left", [0.1, 1.25, -0.35], across(degrees));
      const p = armPlace({ at: h.at, palm: h.palm, z: h.z! }, "left", EYES, was, undefined, all);
      const to = new THREE.Vector3(...EYES).sub(new THREE.Vector3(...p.wrist)).normalize();
      return { p, seen: to.dot(new THREE.Vector3(...p.top)) };
    };
    let least = 1;
    let two = 1;
    let turns = 0;
    let was: ReturnType<typeof armPlace> | undefined;
    for (let d = 0; d <= 720; d += 5) {
      const now = faces(d <= 360 ? d : 720 - d, true, was);
      least = Math.min(least, now.seen);
      two = Math.min(two, faces(d <= 360 ? d : 720 - d, false).seen);
      if (was && was.top.reduce((n, v, i) => n + v * now.p.top[i]!, 0) < 0.5) turns++;
      was = now.p;
      // Flat on that side, its words level to the forearm, as on the broad ones.
      expect(Math.abs(new THREE.Vector3(...now.p.arch.face).dot(new THREE.Vector3(...now.p.elbow)))).toBeLessThan(1e-6);
    }
    expect(least, "never near edge-on").toBeGreaterThan(0.5);
    expect(two, "the two broad sides alone are, with the thumb up").toBeLessThan(0.1);
    expect(turns, "four sides, there and back").toBe(8);
  });

  it("not from farther off, nor pointing past it, nor at an arm out of sight; and once there it is held on to more loosely", () => {
    const arm = held("left", LEFT_AT, rolled(0));
    const asked = (hand: PointingArmHand, on: Side | "" = "") => steps(createPointedArm(), [arm, hand], on).arm;
    expect([asked(reaching(arm, ARM_POINT.near - 0.02)), asked(reaching(arm, ARM_POINT.near + 0.02))]).toEqual(["left", ""]);
    // Past the wrist, at something in the world: the tile itself is 5° wide from here, and its half is counted to it.
    expect([asked(reaching(arm, 0.25, 17)), asked(reaching(arm, 0.25, 24))]).toEqual(["left", ""]);
    expect([asked(reaching(arm, ARM_POINT.near + 0.1), "left"), asked(reaching(arm, 0.25, 24), "left")]).toEqual(["left", "left"]);
    expect([asked(reaching(arm, ARM_POINT.keep.near + 0.02), "left"), asked(reaching(arm, 0.25, 40), "left")]).toEqual(["", ""]);
    const behind = held("left", [-0.1, 1.3, 0.3], rolled(0));
    expect(steps(createPointedArm(), [behind, reaching(behind)]).arm).toBe("");
    expect(ARM_POINT.off).toBe(MENU_AIM.near);
  });

  it("not from a hand that presses, or to one that does; a press while the arch is there leaves it there", () => {
    const arm = held("left", LEFT_AT, rolled(0));
    const hand = reaching(arm);
    expect(steps(createPointedArm(), [arm, { ...hand, pressing: true }]).arm).toBe("");
    expect(steps(createPointedArm(), [{ ...arm, pressing: true }, hand]).arm).toBe("");
    expect(steps(createPointedArm(), [arm, { ...hand, holds: true }], "left").arm, "something taken in hand ends it").toBe("");
    expect(steps(createPointedArm(), [arm, { ...hand, pressing: true }], "left").arm).toBe("left");
  });

  it("never takes the arch from the other arm, nor a menu that is before the eyes", () => {
    const arm = held("left", LEFT_AT, rolled(0));
    const both = [arm, reaching(arm)];
    expect(steps(createPointedArm(), both, "right").arm).toBe("");
    expect(steps(createPointedArm(), both, "", "front").arm).toBe("");
  });

  it("what was opened there stays while that arm is near and in view; opened on a wrist turned up, it goes by that rule", () => {
    const palmUp = rolled(90);
    const flat = held("left", LEFT_AT, rolled(0));
    expect(armPlace({ at: flat.at, palm: flat.palm, z: flat.z! }, "left", EYES)).toBeTruthy();
    const opened = (turn: THREE.Quaternion) => {
      const p = createPointedArm();
      const arm = held("left", LEFT_AT, turn);
      expect(steps(p, [arm, reaching(arm)]).arm).toBe("left");
      return p;
    };
    const away = held("right", [0.3, 0.9, -0.1], rolled(0));
    const p = opened(rolled(0));
    expect(steps(p, [flat, away], "left", "arm", 3).arm, "the hand gone").toBe("left");
    expect(steps(p, [{ ...flat, at: [-0.2, 0.75, 0.05] }, away], "left", "arm").arm, "the arm down").toBe("");
    expect(steps(opened(palmUp), [flat, away], "left", "arm").arm).toBe("");
  });
});

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });

describe("in the kit's own worlds", () => {
  beforeEach(() => {
    g.Path2D = class {};
    g.addEventListener = g.removeEventListener = () => {};
    g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
  });
  afterEach(() => {
    for (const k of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[k];
  });

  function room() {
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
    camera.position.set(...EYES);
    camera.lookAt(new THREE.Vector3(...EYES).add(new THREE.Vector3(...AHEAD)));
    const grips = [new THREE.Group(), new THREE.Group()] as const;
    const rays = [new THREE.Group(), new THREE.Group()] as const;
    rig.add(camera, ...rays);
    scene.add(rig);
    const pads = (["left", "right"] as const).map((handedness) => ({ handedness, gamepad: { buttons: [0, 1, 2, 3, 4, 5].map(() => ({ pressed: false })), axes: [0, 0, 0, 0] } }));
    const session = Object.assign(new EventTarget(), { inputSources: pads, visibilityState: "visible" });
    const renderer = { xr: { isPresenting: true, getController: (i: number) => rays[i], getControllerGrip: (i: number) => grips[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
    const controls = createControls({ title: "A world" });
    const con = createConsole(controls, { renderer, rig });
    scene.add(con.group);
    const menus = createMenuAim(scene, { console: con });
    const put = (i: 0 | 1, h: PointingArmHand, turn: THREE.Quaternion) => {
      grips[i].position.set(...h.at);
      grips[i].quaternion.copy(turn);
      rays[i].position.set(...h.ray!.at);
      rays[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...h.ray!.toward));
    };
    const down = held("right", [0.3, 0.9, -0.1], rolled(0));
    let arm = held("left", LEFT_AT, rolled(0));
    const hold = (at: Vec3, turned: THREE.Quaternion) => put(0, (arm = held("left", at, turned)), turned);
    const turn = (degrees: number, at = LEFT_AT) => hold(at, rolled(degrees));
    const reach = (far = 0.25, off = 0) => put(1, reaching(arm, far, off), rolled(0));
    const rest = () => put(1, down, rolled(0));
    turn(0);
    rest();
    (["left", "right"] as const).forEach((handedness, i) => grips[i]!.dispatchEvent({ type: "connected", data: { handedness } } as never));
    const ray = () => new THREE.Raycaster(rays[1].getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0, -1).applyQuaternion(rays[1].getWorldQuaternion(new THREE.Quaternion())));
    let says: string | null = null;
    const frames = (seconds = DT) => {
      for (let s = 0; s < seconds - 1e-6; s += DT) {
        scene.updateMatrixWorld(true);
        con.update(DT, camera, true);
        scene.updateMatrixWorld(true);
        says = menus.update(DT, camera, [{ hand: 1, side: "right", down: pads[1]!.gamepad.buttons[0]!.pressed }], { ray }).says;
      }
    };
    const trigger = (on: boolean) => {
      pads[1]!.gamepad.buttons[0]!.pressed = on;
      if (on) return void menus.down(ray(), 1);
      const nobodys = menus.up(ray(), 1);
      const hit = nobodys ? null : menus.pick(ray());
      if (hit?.button) menus.press(hit);
      menus.drop(1);
    };
    frames(0.1);
    /** The right hand beside the eyes, as one holds it, its ray on the arch as it stands. */
    const aimAtArch = () => {
      const pad = con.boards().find((b) => b.boxes[0]?.id === "open")!.surface;
      const from = new THREE.Vector3(0.2, 1.4, -0.1);
      put(1, held("right", three(from), rolled(0), { ray: { at: three(from), toward: three(pad.getWorldPosition(new THREE.Vector3()).sub(from).normalize()) } }), rolled(0));
    };
    /** How squarely the eyes see what lies on the arm, 1 to 0: its menu, or its arch. */
    const seen = () => {
      const on = con.boards().find((b) => (con.open ? b.menu : b.boxes[0]?.id === "open"))!.surface;
      const face = new THREE.Vector3(0, 0, 1).applyQuaternion(on.getWorldQuaternion(new THREE.Quaternion()));
      return face.dot(new THREE.Vector3(...EYES).sub(on.getWorldPosition(new THREE.Vector3())).normalize());
    };
    return { hold, aimAtArch, seen, rig, controls, con, turn, reach, rest, frames, trigger, arch: () => con.boards().some((b) => b.boxes[0]?.id === "open"), says: () => says };
  }

  it("the arch is there for the hand, whichever way that wrist is turned; pressed, the menu stays with the hand gone", () => {
    for (const roll of ROLLS) {
      const r = room();
      r.turn(roll);
      r.reach();
      r.frames(0.2);
      expect(r.arch(), `turned ${roll}`).toBe(true);
      expect(r.says()).toBe("button");
      r.trigger(true);
      r.frames(0.1);
      r.trigger(false);
      r.frames(0.1);
      expect([r.con.open, r.con.describe().mount], `turned ${roll}`).toEqual([true, "wrist"]);
      r.rest();
      r.frames(roll === 0 || roll === 180 ? 3 : 0.3);
      expect(r.con.open, `stays, turned ${roll}`).toBe(true);
      r.turn(roll, [-0.25, 0.75, 0.1]);
      r.frames(ARM_UP.hideAfter + 0.2);
      expect(r.con.open, "the arm down").toBe(false);
    }
  });

  it("pressed from beside the eyes, the trigger is the arch's, and both arch and menu can be seen", () => {
    for (let roll = 0; roll < 360; roll += 30) {
      const r = room();
      r.hold([0.1, 1.25, -0.35], across(roll));
      r.reach();
      r.frames(0.2);
      r.aimAtArch();
      r.frames(0.1);
      expect(r.says(), `the ray is on it, turned ${roll}`).toBe("button");
      expect(r.seen(), `the arch, turned ${roll}`).toBeGreaterThan(0.45);
      r.trigger(true);
      r.frames(0.1);
      r.trigger(false);
      r.frames(0.1);
      expect(r.con.open, `turned ${roll}`).toBe(true);
      expect(r.seen(), `the menu, turned ${roll}`).toBeGreaterThan(0.4);
    }
  });

  it("shows the way from beside it, as to an open menu; and goes half a second after the hand has", () => {
    const r = room();
    r.reach(0.25, 13);
    r.frames(0.2);
    expect([r.arch(), r.says()]).toEqual([true, "near"]);
    r.rest();
    r.frames(ARM_UP.hideAfter - 0.1);
    expect(r.arch(), "no flicker").toBe(true);
    r.frames(0.2);
    expect(r.arch()).toBe(false);
  });

  it("a trigger already down as it comes doesn't press it", () => {
    const r = room();
    r.trigger(true);
    r.reach();
    r.frames(0.3);
    expect(r.arch(), "nor does it come to a hand that presses").toBe(false);
    r.trigger(false);
    r.frames(0.3);
    expect([r.arch(), r.con.open]).toEqual([true, false]);
  });

  it("not while either hand holds something the kit knows of", () => {
    for (const side of ["left", "right"] as const) {
      const r = room();
      const stop = tellHolds(r.rig, (s) => s === side);
      r.reach();
      r.frames(0.3);
      expect(r.arch(), side).toBe(false);
      stop();
      r.frames(0.3);
      expect(r.arch()).toBe(true);
    }
  });
});

describe("in a world of another engine", () => {
  beforeEach(() => {
    resetHands(() => 0);
    handsPresenting(true);
    sayArmBar(undefined);
  });
  const ask = (hs: PointingArmHand[], s: number, o: { rays?: boolean; pads?: Record<string, unknown> } = {}) => {
    let last: Record<string, unknown> = {};
    const pads = hs.map((h, index) => ({ index, hand: h.side, stick: [0, 0], grip: { at: h.at, palm: h.palm, along: h.z }, ...(o.rays === false ? {} : { ray: h.ray }), ...(h.holds ? { holds: true } : {}), ...o.pads }));
    for (let t = 0; t < s; t += DT) last = JSON.parse(engineHands(JSON.stringify({ dt: DT, pads, head: { at: EYES, facing: AHEAD } })));
    return last;
  };
  const arm = held("left", LEFT_AT, rolled(0));

  it("the arch comes to the wrist where each pad says its ray, and an older one is answered as before", () => {
    expect(ask([arm, reaching(arm)], 0.3)).toMatchObject({ arm: "left", armPointed: true, armPlace: { seen: expect.any(String) } });
    resetHands(() => 0);
    const old = ask([arm, reaching(arm)], 0.3, { rays: false });
    expect([old.arm, "armPointed" in old]).toEqual(["", false]);
  });

  it("not from a hand that holds something, and the menu opened there stays", () => {
    expect(ask([arm, reaching(arm, 0.25, 0, { holds: true })], 0.3).arm).toBe("");
    ask([arm, reaching(arm)], 0.3);
    sayArmBar(0.2);
    const away = held("right", [0.3, 0.9, -0.1], rolled(0));
    expect(ask([arm, away], 2)).toMatchObject({ arm: "left", armPointed: false });
    sayArmBar(undefined);
  });
});
