import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ARM_TILE, ARM_UP, armPlace, FOREARM, createArmKeeper, createHandsInUse, palmUpNow, rayHand, type ArmHand } from "../src/arm-up.js";

/**
 * Which forearm the arch is on in a headset (docs/backlog/headset-menu-on-the-arm.md): the same test and timing in
 * the kit's own worlds (console.ts) and in a world of another engine (engine-hands.ts, `arm`).
 */
const head = [0, 1.6, 0] as const;
const facing = [0, 0, -1] as const;
const hand = (side: "left" | "right", o: Partial<ArmHand> = {}): ArmHand => ({ side, at: [0, 1.3, -0.35], palm: [0, 1, 0], busy: false, ...o });

describe("a palm turned up", () => {
  it("is near, in view and up: a hand held out in front, palm up", () => {
    expect(palmUpNow([hand("left")], head, facing, "")).toBe("left");
    // Palm in, as a controller is held: not up, and neither face of the wrist to the eyes.
    expect(palmUpNow([hand("left", { palm: [1, 0, 0] })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, -0.9] })], head, facing, ""), "too far").toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, 0.35] })], head, facing, ""), "behind").toBe("");
  });

  it("isn't a busy hand, unless it is the arm already; and the arm already is held on to more loosely", () => {
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "left")).toBe("left");
    // Tilted away: half up, and the inside of the wrist turned from the eyes.
    const tilted = hand("left", { palm: [0, 0.5, -0.866] });
    expect(tilted.palm[1]).toBeLessThan(ARM_UP.up);
    expect(palmUpNow([tilted], head, facing, "")).toBe("");
    expect(palmUpNow([tilted], head, facing, "left")).toBe("left");
  });
  it("is also a face of the wrist turned to the eyes, its back as to read a watch or its inside; not a hand pointing ahead, palm down", () => {
    // 30 cm ahead and 30 cm below the eyes: the eyes are up and back from it.
    const toEyes = new THREE.Vector3(0, 0.3, 0.3).normalize();
    const watch = hand("left", { palm: toEyes.clone().negate().toArray() as [number, number, number] });
    expect(palmUpNow([watch], head, facing, "")).toBe("left");
    expect(palmUpNow([hand("left", { palm: toEyes.toArray() as [number, number, number] })], head, facing, ""), "the inside").toBe("left");
    // Held naturally, pointing ahead, palm in: neither face to the eyes, and not taken.
    expect(palmUpNow([hand("left", { palm: [1, 0, 0] })], head, facing, "")).toBe("");
    // A little to the left of the eyes, palm in: the inside about 0.4 to the eyes, not taken; the arm already, kept.
    const leftOf = hand("left", { at: [-0.2, 1.3, -0.35], palm: [1, 0, 0] });
    expect(palmUpNow([leftOf], head, facing, "")).toBe("");
    expect(palmUpNow([leftOf], head, facing, "left")).toBe("left");
    // The back half turned to the eyes, as held thumb up in the owner's drawing: taken.
    const half = new THREE.Vector3(0, 0.3, 0.3).normalize().multiplyScalar(-0.6).add(new THREE.Vector3(0.8, 0, 0)).normalize();
    expect(palmUpNow([hand("left", { palm: half.toArray() as [number, number, number] })], head, facing, "")).toBe("left");
  });
});

describe("the arm from frame to frame", () => {
  it("comes after a moment up, moves to the other hand after a moment, and goes after a moment down, saying so once", () => {
    const k = createArmKeeper();
    expect(k.frame(0.2, "left").arm).toBe("");
    expect(k.frame(0.2, "left").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("right");
    expect(k.frame(0.3, "")).toEqual({ arm: "right", dropped: false });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: true });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: false });
  });
});

/**
 * A hand using the menu doesn't take it to its own arm (BitPortal, 2026-12-16): the menu open on the left forearm,
 * the right hand pressing a row with its wrist turned to the eyes, then the left palm turned down. The menu went to
 * the right wrist and stayed open; it should go.
 */
describe("a hand using the menu", () => {
  it("counts as busy while it presses or points at the menu, and for a moment after", () => {
    const u = createHandsInUse();
    u.use("right");
    expect([u.busy("right"), u.busy("left")]).toEqual([true, false]);
    u.frame(ARM_UP.heldAfter - 0.05);
    expect(u.busy("right")).toBe(true);
    u.frame(0.1);
    expect(u.busy("right")).toBe(false);
  });

  it("is the hand whose grip the ray starts nearest; a ray from the eyes is neither hand's", () => {
    const hands = [
      { side: "left" as const, at: [-0.1, 1.3, -0.35] as const },
      { side: "right" as const, at: [0.2, 1.4, -0.1] as const },
    ];
    expect(rayHand([0.21, 1.41, -0.15], hands)).toBe("right");
    expect(rayHand([-0.08, 1.32, -0.4], hands)).toBe("left");
    expect(rayHand([0, 1.6, 0], hands)).toBe("");
  });

  it("doesn't take the menu from the other arm: the other palm turned down, it goes", () => {
    // The right hand pressing a row from close in, its wrist's inside turned to the eyes.
    const right = (busy: boolean) => hand("right", { at: [0.15, 1.35, -0.25], palm: [-0.4, 0.25, 0.88], busy });
    const leftUp = hand("left");
    // Turned down and in, as a hand let fall: neither face of the wrist to the eyes.
    const leftDown = hand("left", { palm: [1, 0, 0] });
    expect(palmUpNow([right(false)], head, facing, ""), "the right hand alone is turned up enough to take it").toBe("right");
    const run = (inUse: boolean) => {
      const k = createArmKeeper();
      const u = createHandsInUse();
      const step = (dt: number, left: ArmHand, pointing: boolean) => {
        u.frame(dt);
        if (pointing) u.use("right");
        return k.frame(dt, palmUpNow([right(inUse && u.busy("right")), left], head, facing, k.arm));
      };
      for (let i = 0; i < 30; i++) step(1 / 72, leftUp, true);
      expect(k.arm).toBe("left");
      const seen: string[] = [];
      let dropped = false;
      // The left palm turned down; the right ray still on the menu, as it is while a row is read.
      for (let i = 0; i < 72; i++) {
        const s = step(1 / 72, leftDown, true);
        seen.push(s.arm);
        dropped ||= s.dropped;
      }
      return { arm: k.arm, dropped, toRight: seen.includes("right") };
    };
    expect(run(false), "as it was: the menu goes to the pressing hand").toMatchObject({ toRight: true, dropped: false });
    expect(run(true)).toEqual({ arm: "", dropped: true, toRight: false });
  });
});

/**
 * A Quest's left grip, from where its ray is: the ray's pose times Meta's grip offset for the Touch Plus controllers
 * of the Quest 3 and 3S (as iwer carries it, meta-quest-touch-plus, left; the same as oculus-touch-v3's): the grip turned 45° down from the ray, a few centimetres back). Built so,
 * the grip here is a real controller's, not one made up to suit the placement (the owner's Quest 3S, 2026-12-11).
 */
const GRIP_OFFSET_LEFT = new THREE.Matrix4().fromArray([0.9925461411476135, 2.08e-8, -0.12186937034130096, 0, 0.08617465198040009, 0.7071067094802856, 0.701836109161377, 0, 0.08617466688156128, -0.7071067690849304, 0.7018360495567322, 0, -0.003979838453233242, -0.015857907012104988, 0.04964181408286095, 1]);
const questLeftGrip = (rayAt: THREE.Vector3, rayTurn: THREE.Quaternion) => {
  const g = new THREE.Matrix4().compose(rayAt, rayTurn, new THREE.Vector3(1, 1, 1)).multiply(GRIP_OFFSET_LEFT);
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  g.extractBasis(x, y, z);
  const at = new THREE.Vector3().setFromMatrixPosition(g);
  return { at: at.toArray() as [number, number, number], palm: x.normalize().toArray() as [number, number, number], z: z.normalize().toArray() as [number, number, number] };
};
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
/** The left hand held out 35 cm ahead and 30 cm below the eyes, its ray level and forward, turned palm up. */
const eyes = new THREE.Vector3(0, 1.6, 0);
const palmUpRay = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), -Math.PI / 2);
const leftPalmUp = questLeftGrip(new THREE.Vector3(-0.1, 1.3, -0.35), palmUpRay);
const looking = v([0, -0.6, -0.8]).normalize().toArray() as [number, number, number];

/**
 * Two ways the left forearm is turned to read the menu, across the body, the hand to the right of the elbow; each a
 * Quest's own grip from where its ray is, as `questLeftGrip` makes it. The inside of the wrist to the eyes, thumb up
 * (the owner's drawing, 2026-12-11): the ray turned 70° right, rolled 30°. And a watch checked: the back of the wrist
 * up and tilted to the eyes, the ray turned 90° right, 30° up, rolled 120°.
 */
const ray = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * (Math.PI / 180), yaw * (Math.PI / 180), roll * (Math.PI / 180), "YXZ"));
const leftReading = questLeftGrip(new THREE.Vector3(-0.05, 1.3, -0.35), ray(-70, 0, 30));
const leftWatch = questLeftGrip(new THREE.Vector3(0.05, 1.3, -0.35), ray(-90, 30, -120));
const mirror = (a: readonly number[]): [number, number, number] => [-a[0]!, a[1]!, a[2]!];
/** A right grip mirrored across the middle from a left one: x is into the right palm, so the palm's way mirrors too. */
const mirrored = (g: { at: number[]; palm: number[]; z: number[] }) => ({ at: mirror(g.at), palm: mirror(g.palm), z: mirror(g.z) });
/** The forearm's own face normal from a grip: the palm's way, square to the forearm. */
const faceOf = (palm: readonly number[], elbow: readonly number[]) => {
  const n = v(palm);
  return n.addScaledVector(v(elbow), -n.dot(v(elbow))).normalize();
};
/** Up as the eyes see a point: the room's up, square to the line of sight. */
const seenUp = (at: readonly number[]) => {
  const sight = v(at).sub(eyes).normalize();
  return new THREE.Vector3(0, 1, 0).addScaledVector(sight, -sight.y).normalize();
};
const DEG = Math.PI / 180;
const kept = (p: ReturnType<typeof armPlace>) => ({ seen: p.seen, edge: p.edge });

describe("where the arch and the menu sit on the forearm (the owner's Quest and drawings, 2026-12-11)", () => {
  it("the poses are what they say: palm up; the inside of the wrist, and its back, to the eyes; each brings the arch", () => {
    expect(leftPalmUp.palm[1]).toBeGreaterThan(0.95);
    for (const [g, sign] of [
      [leftReading, 1],
      [leftWatch, -1],
    ] as const) {
      const toEyes = eyes.clone().sub(v(g.at)).normalize();
      expect(sign * v(g.palm).dot(toEyes), "that face to the eyes").toBeGreaterThan(sign > 0 ? ARM_UP.inside : ARM_UP.back);
      const look = v(g.at).sub(eyes).normalize().toArray() as [number, number, number];
      expect(palmUpNow([{ side: "left", at: g.at, palm: g.palm, busy: false }], eyes.toArray(), look, "")).toBe("left");
    }
  });

  for (const [name, grip, seen] of [
    ["palm up", leftPalmUp, "inside"],
    ["the inside of the wrist to the eyes", leftReading, "inside"],
    ["a watch checked", leftWatch, "back"],
  ] as const) {
    it(`${name}: everything lies flat on the face seen (${seen}), within 2° of the forearm's own plane, beside it`, () => {
      const p = armPlace(grip, "left", eyes.toArray());
      expect(p.seen).toBe(seen);
      const face = faceOf(grip.palm, p.elbow).multiplyScalar(seen === "inside" ? 1 : -1);
      for (const [what, n] of [["menu", p.menu.face], ["arch", p.arch.face]] as const) {
        expect(v(n).angleTo(face), `the ${what}'s normal is the forearm's`).toBeLessThan(2 * DEG);
        expect(Math.abs(v(n).dot(v(p.elbow))), `the ${what} lies along the forearm`).toBeLessThan(Math.sin(2 * DEG));
      }
      // Its words along the forearm, their up across it in its plane; a right-handed frame.
      expect(Math.abs(v(p.menu.right).dot(v(p.elbow)))).toBeGreaterThan(Math.cos(2 * DEG));
      expect(Math.abs(v(p.menu.up).dot(v(p.elbow)))).toBeLessThan(1e-6);
      expect(v(p.menu.right).cross(v(p.menu.up)).angleTo(v(p.menu.face))).toBeLessThan(1e-6);
      // The arch a watch face just behind the wrist on that face; the world's tile beside it toward the elbow.
      const arch = v(p.tiles).sub(v(p.wrist));
      expect(arch.dot(v(p.elbow))).toBeCloseTo(FOREARM.tiles.up, 3);
      expect(arch.dot(v(p.top))).toBeCloseTo(FOREARM.tiles.off, 3);
      expect(v(p.world).sub(v(p.tiles)).dot(v(p.elbow))).toBeCloseTo(ARM_TILE.width + ARM_TILE.gap, 3);
      // The menu beside the forearm: its lower edge along the forearm's edge, measured from the wrist and the
      // forearm, not from the eyes.
      const foot = v(p.menu.foot).sub(v(p.wrist));
      expect(foot.dot(v(p.elbow)), "up the forearm").toBeCloseTo(FOREARM.menu.along, 3);
      // As the owner set it by hand (2026-12-21, and higher off the arm on 2026-12-22): round the forearm by -13°, away from the edge it is on, so a little
      // nearer the middle and higher off it; then tipped back by 11.5°, which leaves it all but flat (above).
      expect(foot.dot(v(p.out)), "beside it, past its edge").toBeCloseTo(0.0242, 3);
      expect(foot.dot(v(p.top)), "off its middle on the face seen, about as high as the arch").toBeCloseTo(0.0328, 3);
      expect(v(p.menu.up).angleTo(v(p.out)) / DEG, "round and tip together").toBeCloseTo(1.5, 3);
      expect(v(p.menu.up).dot(v(p.top)), "its top edge toward the eyes").toBeGreaterThan(0);
    });
  }

  it("turned to read, it is beside the forearm's upper edge as seen, its words upright and toward the hand", () => {
    for (const [grip, edge] of [
      [leftReading, "thumb"],
      [leftWatch, "little"],
    ] as const) {
      const p = armPlace(grip, "left", eyes.toArray());
      // The inside to the eyes, the thumb is up; the back up, the thumb is toward the body, so the far edge is up.
      expect(p.edge).toBe(edge);
      expect(v(p.menu.up).dot(seenUp(p.menu.foot)), "its up is up as seen").toBeGreaterThan(0.5);
      expect(v(p.menu.right).dot(v(p.elbow)), "on the left arm, read toward the hand").toBeLessThan(-0.9);
    }
  });

  it("follows the forearm's roll: turned 30° about the forearm, the menu turns 30° with it, not toward the eyes", () => {
    const p = armPlace(leftReading, "left", eyes.toArray());
    const roll = new THREE.Quaternion().setFromAxisAngle(v(p.elbow), 30 * DEG);
    const turn = (a: readonly number[]) => v(a).applyQuaternion(roll).toArray() as [number, number, number];
    const wrist = v(p.wrist);
    const rolled = { at: v(leftReading.at).sub(wrist).applyQuaternion(roll).add(wrist).toArray() as [number, number, number], palm: turn(leftReading.palm), z: turn(leftReading.z) };
    const q = armPlace(rolled, "left", eyes.toArray(), kept(p));
    expect(v(q.menu.face).angleTo(v(p.menu.face))).toBeCloseTo(30 * DEG, 2);
    expect(v(q.menu.face).angleTo(v(p.menu.face).applyQuaternion(roll))).toBeLessThan(0.5 * DEG);
    expect(v(q.menu.up).angleTo(v(p.menu.up).applyQuaternion(roll))).toBeLessThan(0.5 * DEG);
  });

  it("the right hand mirrored: the same places on its forearm; its words still read, toward the elbow", () => {
    for (const left of [leftPalmUp, leftReading, leftWatch]) {
      const l = armPlace(left, "left", eyes.toArray());
      const r = armPlace(mirrored(left), "right", eyes.toArray());
      expect([r.seen, r.edge]).toEqual([l.seen, l.edge]);
      expect(v(r.menu.foot).distanceTo(v(mirror(l.menu.foot)))).toBeLessThan(1e-6);
      expect(v(r.tiles).distanceTo(v(mirror(l.tiles)))).toBeLessThan(1e-6);
      expect(v(r.menu.face).angleTo(v(mirror(l.menu.face)))).toBeLessThan(1e-6);
      expect(v(r.menu.up).angleTo(v(mirror(l.menu.up)))).toBeLessThan(1e-6);
      // Not mirrored words: a right-handed frame, so its right is the mirror's opposite.
      expect(v(r.menu.right).cross(v(r.menu.up)).angleTo(v(r.menu.face))).toBeLessThan(1e-6);
    }
    for (const left of [leftReading, leftWatch]) {
      const r = armPlace(mirrored(left), "right", eyes.toArray());
      expect(v(r.menu.right).dot(v(r.elbow)), "its right toward the elbow").toBeGreaterThan(0.9);
      expect(v(r.menu.up).dot(seenUp(r.menu.foot))).toBeGreaterThan(0.5);
    }
  });

  it("keeps the face it had until the other is well turned to the eyes, so nothing flickers edge-on", () => {
    // Rolled from palm up toward the back, a degree at a time: the face changes once each way, past edge-on.
    const at = new THREE.Vector3(-0.1, 1.3, -0.35);
    const place = (deg: number, was?: ReturnType<typeof kept>) => armPlace(questLeftGrip(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), (-90 + deg) * DEG)), "left", eyes.toArray(), was);
    let was = kept(place(0));
    expect(was.seen).toBe("inside");
    const flips: number[] = [];
    for (let deg = 1; deg <= 180; deg++) {
      const now = kept(place(deg, was));
      if (now.seen !== was.seen) flips.push(deg);
      was = now;
    }
    expect(flips.length, "once").toBe(1);
    expect(was.seen).toBe("back");
    const flipsBack: number[] = [];
    for (let deg = 179; deg >= 0; deg--) {
      const now = kept(place(deg, was));
      if (now.seen !== was.seen) flipsBack.push(deg);
      was = now;
    }
    expect(flipsBack.length).toBe(1);
    expect(flips[0]! - flipsBack[0]!, "later each way than edge-on").toBeGreaterThan(10);
  });

  /** The left arm on its way from a watch checked (0) to palm up (1), by thumb up, as an arm turns: trials/arm-place.mjs's E and F. */
  const between = (k: number, tilt = 0) =>
    questLeftGrip(new THREE.Vector3(0.05, 1.3, -0.35).lerp(new THREE.Vector3(-0.06, 1.3, -0.32), k), ray(-90 + 90 * k, 30 - 30 * k, -120 + 210 * k + tilt));
  const on = (g: ReturnType<typeof questLeftGrip>, was?: ReturnType<typeof kept>) => kept(armPlace(g, "left", eyes.toArray(), was));

  it("a jump from a watch checked to palm up, as when tracking is lost for a moment, takes the thumb's edge", () => {
    const watch = on(between(0));
    expect(watch).toEqual({ seen: "back", edge: "little" });
    expect(on(between(1), watch)).toEqual({ seen: "inside", edge: "thumb" });
    expect(on(between(0), on(between(1)))).toEqual({ seen: "back", edge: "little" });
  });

  it("turned there in small steps, and back, each edge and face is taken once", () => {
    const turned = (from: number, to: number) => {
      const steps = 200;
      const seq: string[] = [];
      let was: ReturnType<typeof kept> | undefined;
      for (let i = 0; i <= steps; i++) {
        was = on(between(from + ((to - from) * i) / steps), was);
        const now = `${was.seen}, ${was.edge}`;
        if (seq.at(-1) !== now) seq.push(now);
      }
      return seq;
    };
    // As before 2026-12-23, when the edge was kept over a change of face too.
    expect(turned(0, 1)).toEqual(["back, little", "inside, thumb"]);
    expect(turned(1, 0)).toEqual(["inside, thumb", "inside, little", "back, little"]);
  });

  it("held still anywhere on the way, shaking by 2° each way, it changes at most once", () => {
    for (const start of [0, 1]) {
      let was = on(between(start));
      for (let i = 0; i <= 200; i++) {
        const k = start ? 1 - i / 200 : i / 200;
        was = on(between(k), was);
        let held = was;
        const changes = { seen: 0, edge: 0 };
        for (let n = 0; n < 40; n++) {
          const now = on(between(k, n % 2 ? 2 : -2), held);
          if (now.seen !== held.seen) changes.seen++;
          if (now.edge !== held.edge) changes.edge++;
          held = now;
        }
        expect(Math.max(changes.seen, changes.edge), `at ${k}`).toBeLessThanOrEqual(1);
      }
    }
  });
});
