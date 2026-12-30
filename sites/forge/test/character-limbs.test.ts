// Every figure keeps its hands and its feet: at each level of detail, however it stands, walks or acts.
import { Mesh, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { ActBody, actInPalm, actTurn } from "../src/act-body.js";
import type { ActFrame, ActHand, P3 } from "../src/act-take.js";
import { ChrActor } from "../src/character-course.js";
import { ChrBatch } from "../src/character-draw.js";
import { chrExample, type ChrName } from "../src/character-examples.js";
import { catalogue, figure } from "../src/figure-index.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

const eye = 1.64, dt = 1 / 72;
const hand = (at: P3, fingers: P3, thumb: P3): ActHand => ({ at, fingers, thumb, grip: 0 });
const base = (who: string) => (who === "wolf" ? "dog" : who === "mara" || who === "tobin" ? "villager" : who) as ChrName;
/** Beside the head and palm forward, as one waves; and held out with the palm up. The actor's right is -x here. */
const waved: ActFrame = { head: [0, eye, 0], look: [0, 0, 1], hands: [hand([-0.38, 1.68, 0.28], [0, 1, 0.2], [1, 0, 0]), null] };
const offered: ActFrame = { head: [0, eye, 0], look: [0, 0, 1], hands: [hand([-0.12, 1.2, 0.48], [0, 0, 1], [-1, 0, 0]), null] };

function stands(who: string, x = 3) {
  const f = figure(who)!, actor = new ChrActor(chrExample(base(who), f)), batch = new ChrBatch([actor]);
  actor.ground = chrFlat; Object.assign(actor.root, { x, y: 0, z: -2, yaw: 0.6 });
  const body = new ActBody(actor, batch.bindings[0]!), { rig } = actor.pose;
  /** What the picture draws of one bone at one level: the vertices that go with it, where they come out. */
  const drawn = (tier: 0 | 1 | 2, name: string) => {
    batch.begin(); batch.draw(0, tier); batch.finish();
    const l = f.levels[tier], data = batch.skins[0]!.data, joint = f.joints.findIndex((j) => j.name === name), at: Vector3[] = [], near = new Set<number>();
    for (let v = 0; v < l.surface.length; v++) for (let k = 4 * v; k < 4 * v + 4; k++) if (l.joint[k] === joint && l.weight[k]! > 200) {
      near.add(v);
      const out = [0, 0, 0];
      for (let n = 4 * v; n < 4 * v + 4; n++) if (l.weight[n]) for (const r of [0, 1, 2]) {
        const m = 16 * l.joint[n]!;
        out[r]! += (l.weight[n]! / 255) * (data[m + r]! * l.position[3 * v]! + data[m + 4 + r]! * l.position[3 * v + 1]! + data[m + 8 + r]! * l.position[3 * v + 2]! + data[m + 12 + r]!);
      }
      at.push(new Vector3(...out));
    }
    let faces = 0;
    for (let i = 0; i < l.index.length; i += 3) if (near.has(l.index[i]!) && near.has(l.index[i + 1]!) && near.has(l.index[i + 2]!)) faces++;
    return { at, faces };
  };
  /** How long it was built. */
  const built = (name: string) => {
    const l = f.levels[0], joint = f.joints.findIndex((j) => j.name === name), all: Vector3[] = [];
    for (let v = 0; v < l.surface.length; v++) for (let k = 4 * v; k < 4 * v + 4; k++) if (l.joint[k] === joint && l.weight[k]! > 200) all.push(new Vector3().fromArray(l.position, 3 * v));
    return reach(all);
  };
  const ends = [...rig.arms, ...rig.legs].map((l) => l.first + 2);
  /** Each hand and each foot is there: enough of it, at the end of its own arm or leg, and as large as it was built. */
  const whole = (tier: 0 | 1 | 2, when: string) => {
    for (const end of ends) {
      const name = rig.bones[end]!.name, what = who + " " + name + " at level " + tier + ", " + when, { at, faces } = drawn(tier, name), joint = actor.pose.joints[end]!.at, size = built(name);
      expect(faces, what).toBeGreaterThan(3);
      expect(at.every((p) => Number.isFinite(p.x + p.y + p.z)), what).toBe(true);
      expect(Math.min(...at.map((p) => Math.hypot(p.x - joint.x, p.y - joint.y, p.z - joint.z))), what).toBeLessThan(0.12);
      expect(reach(at), what).toBeGreaterThan(0.6 * size);
      expect(reach(at), what).toBeLessThan(1.1 * size);
    }
  };
  return { actor, batch, body, drawn, whole, f, arms: rig.arms.length, step(frame?: ActFrame, tier = 0) { actor.pose.step(actor.root, dt, actor.ground, actor.input); if (frame) body.pose(frame, eye, dt, tier); else batch.bindings[0]!.solve(tier); } };
}
/** The longest way through it. */
function reach(all: Vector3[]) { let far = 0; for (const a of all) for (const b of all) far = Math.max(far, a.distanceToSquared(b)); return Math.sqrt(far); }

it.each([...catalogue])("%s has its hands and feet at each level, standing and walking", (who) => {
  const s = stands(who);
  for (const tier of [0, 1, 2] as const) { for (let i = 0; i < 30; i++) s.step(undefined, tier); s.whole(tier, "standing"); }
  for (const tier of [0, 1, 2] as const) for (let i = 0; i < 60; i++) {
    s.actor.root.x += Math.sin(0.6) * 0.9 * dt; s.actor.root.z += Math.cos(0.6) * 0.9 * dt;
    s.step(undefined, tier);
    if (i % 15 === 0) s.whole(tier, "walking");
  }
  s.batch.dispose();
});
const people = ["villager", "child", "robot", "mara", "tobin"];
it.each(people)("%s keeps its hands while it acts, and waves beside its own head with the forearm up", (who) => {
  const s = stands(who), head = s.actor.pose.joints[2]!.at, l = s.actor.pose.rig.arms[0]!, joints = s.actor.pose.joints;
  for (let i = 0; i < 72; i++) { s.step(waved); if (i % 12 === 0) s.whole(0, "raising it"); }
  for (const tier of [0, 1, 2] as const) { s.step(waved, tier); s.whole(tier, "waving"); }
  const { at } = s.drawn(0, "hand0"), middle = at.reduce((m, p) => m.add(p), new Vector3()).divideScalar(at.length), top = Math.max(...at.map((p) => p.y));
  // Between the chin and the crown, and a hand's width or more to the side of it.
  expect(middle.y).toBeGreaterThan(head.y - 0.03); expect(middle.y).toBeLessThan(s.f.height + 0.05); expect(top).toBeGreaterThan(head.y + 0.04);
  expect(Math.hypot(middle.x - head.x, middle.z - head.z)).toBeGreaterThan(0.12);
  const [shoulder, elbow, wrist] = [0, 1, 2].map((n) => joints[l.first + n]!.at);
  expect(wrist!.y - elbow!.y, "forearm up").toBeGreaterThan(0.6 * l.lower);
  const a = new Vector3(shoulder!.x - elbow!.x, shoulder!.y - elbow!.y, shoulder!.z - elbow!.z), b = new Vector3(wrist!.x - elbow!.x, wrist!.y - elbow!.y, wrist!.z - elbow!.z);
  expect(a.angleTo(b) * 180 / Math.PI, "elbow bent").toBeLessThan(145);
  s.batch.dispose();
});
it.each(people)("what %s holds out lies on the palm", (who) => {
  const s = stands(who), thing = new Mesh(), thick = 0.05;
  for (let i = 0; i < 72; i++) s.step(offered);
  s.body.hold(thing, 0, thick);
  const { at } = s.drawn(0, "hand0"), side = new Vector3(0, 1, 0).applyQuaternion(thing.quaternion);
  // Palm up: it lies on top, level, and touches the hand instead of floating over it or sinking in.
  expect(side.y).toBeGreaterThan(0.98);
  const middle = at.reduce((m, p) => m.add(p), new Vector3()).divideScalar(at.length), under = thing.position.y - thick / 2;
  const palm = Math.max(...at.filter((p) => Math.hypot(p.x - middle.x, p.z - middle.z) < 0.035).map((p) => p.y));
  expect(Math.hypot(thing.position.x - middle.x, thing.position.z - middle.z)).toBeLessThan(0.03);
  expect(Math.abs(under - palm)).toBeLessThan(0.012);
  // It waited where the hand then took it.
  const there = new Mesh(); s.body.await(there, offered, 0, eye, thick);
  expect(there.position.distanceTo(thing.position)).toBeLessThan(0.02);
  s.batch.dispose();
});
it("a left hand holds it on its palm as well", () => {
  const q = actTurn(hand([0.12, 1.2, 0.48], [0, 0, 1], [1, 0, 0]), 0, new Quaternion()), thing = new Mesh();
  actInPalm(thing, new Vector3(0, 1, 0), q, 1, 0.02, 0.05);
  expect(thing.position.toArray().map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 1.045, 0]);
});
