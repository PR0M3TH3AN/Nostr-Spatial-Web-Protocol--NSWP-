import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ARM_MENU, armGripFromWrist, armPlace, FOREARM, palmUpNow, WRIST_JOINT, type ArmWrist, type Vec3 } from "../src/arm-up.js";

/**
 * A bare hand's wrist joint, to the menu's place on its forearm. The cases are written out in arm-from-the-wrist.json, for
 * whoever places something on the arm in another language: BitBrowser's window is to stand where the kit's menu does.
 */
type Case = {
  name: string;
  side: "left" | "right";
  head: Vec3;
  /** The bar's width on the arm, in metres; 0 without one. */
  bar: number;
  /** The joint's place and its turn as WebXR gives them (x, y, z, w), in metres, y up. */
  wrist: { at: Vec3; turn: [number, number, number, number] };
  expect: { seen: string; edge: string; aside: number; wrist: Vec3; elbow: Vec3; menu: { foot: Vec3; right: Vec3; up: Vec3; face: Vec3 } };
};
const file = JSON.parse(readFileSync(new URL("./arm-from-the-wrist.json", import.meta.url), "utf8")) as { measures: unknown; cases: Case[] };
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const out = (a: THREE.Vector3) => a.toArray() as [number, number, number];
const joint = (w: Case["wrist"]): ArmWrist => {
  const q = new THREE.Quaternion(...w.turn);
  return { at: w.at, y: out(new THREE.Vector3(0, 1, 0).applyQuaternion(q)), z: out(new THREE.Vector3(0, 0, 1).applyQuaternion(q)) };
};
const placeOf = (c: Case) => armPlace(armGripFromWrist(joint(c.wrist), c.side), c.side, c.head, undefined, c.bar);
const near = (got: readonly number[], want: readonly number[], what: string) => want.forEach((n, i) => expect(got[i], `${what} ${i}`).toBeCloseTo(n, 4));

describe("the forearm of a bare hand, from its wrist joint", () => {
  it("is the joint's own: up it along z, its back along y, the thumb along x on the left and against it on the right", () => {
    for (const side of ["left", "right"] as const) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -1.1, 0.4));
      const w = joint({ at: [0.1, 1.2, -0.3], turn: q.toArray() as [number, number, number, number] });
      const g = armGripFromWrist(w, side);
      expect(v(g.palm).length()).toBeCloseTo(1, 6);
      expect(v(g.z).length()).toBeCloseTo(1, 6);
      expect(v(g.palm).dot(v(g.z)), "square to each other, as a grip's ways are").toBeCloseTo(0, 6);
      const back = v(w.y);
      const thumb = new THREE.Vector3(side === "left" ? 1 : -1, 0, 0).applyQuaternion(q);
      // Seen from straight over the back of the hand: that face. Which edge is up depends on the turn.
      const p = armPlace(g, side, out(v(w.at).add(back)));
      expect(p.seen).toBe("back");
      expect(v(p.elbow).distanceTo(v(w.z))).toBeLessThan(1e-6);
      expect(v(p.top).distanceTo(back)).toBeLessThan(1e-6);
      expect(v(p.out).dot(thumb)).toBeCloseTo(p.edge === "thumb" ? 1 : -1, 6);
      expect(v(p.wrist).distanceTo(v(w.at).addScaledVector(v(w.z), WRIST_JOINT.up)), "the point measured from").toBeLessThan(1e-6);
    }
  });

  it("the way up the forearm from the joint is what the artist's hand on a controller gives", () => {
    // Its wrist, in the grip's own space (`FOREARM`): 3.8 cm toward the back of the hand, 5.6 cm along y.
    const [w, e] = [FOREARM.wrist, FOREARM.elbow];
    expect((w.back - 0.038) * e.back + (w.y - 0.056) * e.y + w.z * e.z).toBeCloseTo(WRIST_JOINT.up, 4);
  });

  it("a hand turned palm up brings the arch, and one held naturally, its palm in, doesn't", () => {
    const up = file.cases.find((c) => c.name === "left, palm up")!;
    const at = (turn: Case["wrist"]["turn"]) => {
      const g = armGripFromWrist(joint({ at: up.wrist.at, turn }), "left");
      return palmUpNow([{ side: "left", at: g.at, palm: g.palm, busy: false }], up.head, out(v(up.wrist.at).sub(v(up.head)).normalize()), "");
    };
    expect(at(up.wrist.turn)).toBe("left");
    expect(at([0, 0, Math.SQRT1_2, Math.SQRT1_2])).toBe("");
  });
});

describe("the cases written out for others", () => {
  it("carry the kit's own measures", () => {
    expect(file.measures).toEqual({ scale: ARM_MENU.scale, joint: { ...WRIST_JOINT }, menu: { ...FOREARM.menu }, aside: { ...FOREARM.aside }, turnOver: FOREARM.turnOver });
  });
  it("are each arm, each face, and a menu slid aside", () => {
    expect(new Set(file.cases.map((c) => c.side)).size).toBe(2);
    expect(new Set(file.cases.map((c) => c.expect.seen)).size).toBe(2);
    expect(file.cases.some((c) => c.expect.aside > 0) && file.cases.some((c) => c.expect.aside === 0)).toBe(true);
  });
  for (const c of file.cases)
    it(c.name, () => {
      const p = placeOf(c);
      expect({ seen: p.seen, edge: p.edge, aside: p.aside }).toEqual({ seen: c.expect.seen, edge: c.expect.edge, aside: c.expect.aside });
      near(p.wrist, c.expect.wrist, "wrist");
      near(p.elbow, c.expect.elbow, "elbow");
      for (const k of ["foot", "right", "up", "face"] as const) near(p.menu[k], c.expect.menu[k], k);
      expect(v(p.menu.right).cross(v(p.menu.up)).distanceTo(v(p.menu.face)), "right × up is the face").toBeLessThan(1e-6);
    });
});
