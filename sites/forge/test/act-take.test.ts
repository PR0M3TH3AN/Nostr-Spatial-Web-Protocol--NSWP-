// Acting for a character: what a person's hands did, another body's hands do.
import { Matrix4, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { ActArms, actForm, actAt, actAxes, actFilled, actMirrored, actShoulder, type ActFrame, type ActHand, type P3 } from "../src/act-take.js";
import { actFrame, actFrom } from "../src/act-read.js";
import { ChrActor } from "../src/character-course.js";
import { chrExample } from "../src/character-examples.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

const eye = 1.64, hand = (at: P3, more: Partial<ActHand> = {}): ActHand => ({ at, fingers: [0, 1, 0], thumb: [0, 0, 1], grip: 0, ...more });
const still = (right: P3 | null, left: P3 | null = null): ActFrame => ({ head: [0, eye, 0], look: [0, 0, 1], hands: [right && hand(right), left && hand(left)] });
const up: P3 = [-0.45, 1.75, 0.2], out: P3 = [-0.15, 1.2, 0.48];

for (const who of ["villager", "robot"] as const) it("a " + who + "'s palm goes where the actor's went, in its own arms, whichever way it faces", () => {
  for (const yaw of [0, 1.1, Math.PI]) for (const at of [up, out]) {
    // Held out, the fingers point ahead: with them up nobody's palm comes that far.
    const turned: Partial<ActHand> = at === out ? { fingers: [0, 0, 1], thumb: [1, 0, 0] } : {};
    const a = new ChrActor(chrExample(who)), form = actForm(a), arms = new ActArms(form), f: ActFrame = { ...still(null), hands: [hand(at, turned), null] }, from = actShoulder(f, eye, 0);
    a.ground = chrFlat; Object.assign(a.root, { x: 3, y: 0, z: -2, yaw });
    for (let i = 0; i < 72; i++) { a.pose.step(a.root, 1 / 72, a.ground, a.input); arms.pose(a.pose, yaw, f, eye, 1 / 72); }
    const l = a.pose.rig.arms[0]!, u = a.pose.joints[l.first]!.at, p = a.pose.joints[l.first + 2]!.at, own = form.hands[0], k = (l.upper + l.lower - own.y) / (0.405 * eye);
    // The middle of the palm, that far from the wrist, along the hand as it is turned.
    const [, y, z] = actAxes(f.hands[0]!, yaw), palm = { x: p.x + y.x * own.y + z.x * own.z, y: p.y + y.y * own.y + z.y * own.z, z: p.z + y.z * own.y + z.z * own.z };
    const dx = palm.x - u.x, dz = palm.z - u.z, c = Math.cos(yaw), s = Math.sin(yaw);
    expect(c * dx - s * dz).toBeCloseTo((at[0] - from[0]) * k, 2); expect(s * dx + c * dz).toBeCloseTo((at[2] - from[2]) * k, 2);
    // Up it goes by the head: a hand at the height of the actor's eyes is at the height of these.
    const above = 0.126 * eye, high = at[1] - from[1];
    expect(palm.y - u.y).toBeCloseTo(high < 0 ? high * k : Math.min(high, above) * form.above / above + Math.max(0, high - above) * k, 2);
    expect([arms.short[0]! < 0.01, arms.weight[1]]).toEqual([true, 0]);
    // The other arm hangs as before, and this one goes back once the take has ended.
    const other = a.pose.joints[a.pose.rig.arms[1]!.first + 2]!.at;
    expect(other.y).toBeLessThan(a.pose.joints[a.pose.rig.arms[1]!.first]!.at.y - 0.2);
    for (let i = 0; i < 72; i++) { a.pose.step(a.root, 1 / 72, a.ground, a.input); arms.pose(a.pose, yaw, undefined, eye, 1 / 72); }
    expect(p.y).toBeLessThan(u.y - 0.2);
  }
});
it("reads head and hands from wherever the actor stands, and faces the way they faced", () => {
  // At (4, 2), looking along +x: their left is -z.
  const head = new Matrix4().compose(new Vector3(4, eye, 2), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2), new Vector3(1, 1, 1));
  const world = { x: 0, y: 0, z: 0, yaw: 0 }, start = { x: 4, y: 0, z: 2, yaw: Math.PI / 2 }, f = actFrame(head, [null, null], start);
  f.head.concat(f.look).forEach((v, i) => expect(v).toBeCloseTo([0, eye, 0, 0, 0, 1][i]!));
  const moved = actFrame(head.clone().setPosition(4.5, eye, 1.8), [null, null], start);
  moved.head.forEach((v, i) => expect(v).toBeCloseTo([0.2, eye, 0.5][i]!));
  // Kept in the room's own space, and put into the actor's afterward: the same.
  const there = actFrame(head, [hand([4.6, 1.2, 2.3], { fingers: [1, 0, 0], thumb: [0, 1, 0] }), null], world), own = actFrom(there, start);
  own.head.concat(own.look).forEach((v, i) => expect(v).toBeCloseTo([0, eye, 0, 0, 0, 1][i]!));
  own.hands[0]!.at.concat(own.hands[0]!.fingers).forEach((v, i) => expect(v).toBeCloseTo([-0.3, 1.2, 0.6, 0, 0, 1][i]!)); expect(own.hands[1]).toBeNull();
});
it("fills a moment out of sight, leaves a long one out, and blends between frames", () => {
  const gap = (n: number) => actFilled([still([0, 1, 0]), ...Array.from({ length: n }, () => still(null)), still([0, 2, 0])]);
  expect(gap(3).map((f) => f.hands[0]?.at[1])).toEqual([1, 1.25, 1.5, 1.75, 2]);
  expect(gap(40)[20]!.hands[0]).toBeNull();
  expect(actAt({ name: "x", hz: 30, eye, frames: gap(0) }, 0.5 / 30).hands[0]!.at[1]).toBeCloseTo(1.5);
});
it("as in a mirror, the right hand is the other's left", () => {
  const m = actMirrored(still(up));
  expect([m.hands[0], m.hands[1]!.at]).toEqual([null, [0.45, 1.75, 0.2]]);
  expect(actMirrored(m).hands[0]!.at).toEqual(up);
});
it("turns a hand so that its fingers and its thumb point where the actor's did", () => {
  for (const yaw of [0, 2]) for (const h of [hand(up), hand(out, { fingers: [0, 0, 1], thumb: [1, 0.2, 0] })]) {
    const [x, y, z] = actAxes(h, yaw), dot = (a: typeof x, b: typeof x) => a.x * b.x + a.y * b.y + a.z * b.z;
    for (const [a, b, want] of [[x, x, 1], [y, y, 1], [z, z, 1], [x, y, 0], [y, z, 0]] as const) expect(dot(a, b)).toBeCloseTo(want);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    expect(-(c * y.x - s * y.z)).toBeCloseTo(h.fingers[0]); expect(-y.y).toBeCloseTo(h.fingers[1]);
  }
});
