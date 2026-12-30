// Every figure keeps its hands and its feet: at each level of detail, standing and walking.
import { Vector3 } from "three";
import { expect, it } from "vitest";
import { ChrActor } from "../src/character-course.js";
import { ChrBatch } from "../src/character-draw.js";
import { chrExample, type ChrName } from "../src/character-examples.js";
import { catalogue, figure } from "../src/figure-index.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

const dt = 1 / 72;
const base = (who: string) => (who === "wolf" ? "dog" : who === "mara" || who === "tobin" ? "villager" : who) as ChrName;

function stands(who: string, x = 3) {
  const f = figure(who)!, actor = new ChrActor(chrExample(base(who), f)), batch = new ChrBatch([actor]);
  actor.ground = chrFlat; Object.assign(actor.root, { x, y: 0, z: -2, yaw: 0.6 });
  const { rig } = actor.pose;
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
  return { actor, batch, whole, step(tier: 0 | 1 | 2) { actor.pose.step(actor.root, dt, actor.ground, actor.input); batch.bindings[0]!.solve(tier); } };
}
/** The longest way through it. */
function reach(all: Vector3[]) { let far = 0; for (const a of all) for (const b of all) far = Math.max(far, a.distanceToSquared(b)); return Math.sqrt(far); }

it.each([...catalogue])("%s has its hands and feet at each level, standing and walking", (who) => {
  const s = stands(who);
  for (const tier of [0, 1, 2] as const) { for (let i = 0; i < 30; i++) s.step(tier); s.whole(tier, "standing"); }
  for (const tier of [0, 1, 2] as const) for (let i = 0; i < 60; i++) {
    s.actor.root.x += Math.sin(0.6) * 0.9 * dt; s.actor.root.z += Math.cos(0.6) * 0.9 * dt;
    s.step(tier);
    if (i % 15 === 0) s.whole(tier, "walking");
  }
  s.batch.dispose();
});
