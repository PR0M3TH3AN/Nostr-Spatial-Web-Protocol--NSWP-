// Sample the actual solver palette, not a second version of the walk.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { figure } from "../../src/figure-index.js";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const [root, id, base = id] = process.argv.slice(2);
const from = (name: string) =>
  import(pathToFileURL(resolve(root, "sites/forge/src/character-" + name + ".ts")).href);
const { chrExample } = await from("examples"),
  { ChrActor } = await from("course"),
  { ChrBatch } = await from("draw");
const f = figure(id)!;
const actor = new ChrActor(chrExample(base), 0, f),
  batch = new ChrBatch([actor]);
const feet = f.joints.map((b, i) => (b.name.startsWith("foot") ? i : -1)).filter((i) => i >= 0);
const l = f.levels[0],
  result = feet.map((bone, i) => {
    const ids: number[] = [];
    for (let j = 0; j < l.joint.length; j += 4)
      if (l.joint[j] === bone && l.weight[j] === 255 && l.position[(j / 4) * 3 + 1] < 0.001) ids.push(j / 4);
    assert.ok(ids.length > 0);
    const v = ids[Math.floor(ids.length / 2)];
    return {
      i,
      bone,
      point: Array.from(l.position.slice(v * 3, v * 3 + 3)),
      plants: 0,
      frames: 0,
      pointTravel: 0,
      contactStep: 0,
      contactSamples: 0,
      minFloor: Infinity,
      maxFloor: -Infinity,
      min: Infinity,
      max: -Infinity,
    };
  });
const contacts = new Map<number, number[]>();
const prev: (number[] | undefined)[] = [];
for (let frame = 0; frame < 288; frame++) {
  actor.root.z = frame * 0.011;
  actor.pose.step(actor.root, 1 / 72);
  const binding = batch.bindings[0],
    skin = binding.skin;
  skin.begin();
  binding.solve();
  binding.draw(0);
  skin.finish();
  if (frame < 36) continue;
  for (const r of result) {
    const foot = actor.pose.walk.feet[r.i];
    if (!foot.planted) {
      prev[r.i] = undefined;
      continue;
    }
    const t = skin.data,
      [x, y, z] = r.point;
    const at = [0, 1, 2].map((k) => {
      const a = r.bone * 16 + k;
      return 1000 * (x * t[a] + y * t[a + 4] + z * t[a + 8] + t[a + 12]);
    });
    // Compare the same rigid vertex across successive grounded frames only.
    let floor = Infinity;
    for (let j = 0; j < l.joint.length; j += 4) {
      if (l.joint[j] !== r.bone || l.weight[j] !== 255) continue;
      const b = (j / 4) * 3,
        a = r.bone * 16;
      const q = [0, 1, 2].map(
        (k) =>
          1000 *
          (l.position[b] * t[a + k] +
            l.position[b + 1] * t[a + k + 4] +
            l.position[b + 2] * t[a + k + 8] +
            t[a + k + 12]),
      );
      floor = Math.min(floor, q[1]);
      const prior = contacts.get(j);
      if (prev[r.i] && prior && Math.abs(q[1]) < 0.5 && Math.abs(prior[1]) < 0.5) {
        r.contactStep = Math.max(r.contactStep, Math.hypot(q[0] - prior[0], q[2] - prior[2]));
        r.contactSamples++;
      }
      contacts.set(j, q);
    }
    r.minFloor = Math.min(r.minFloor, floor);
    r.maxFloor = Math.max(r.maxFloor, floor);
    const last = prev[r.i];
    if (last) r.pointTravel = Math.max(r.pointTravel, Math.hypot(at[0] - last[0], at[2] - last[2]));
    else {
      prev[r.i] = at;
      r.plants++;
    }
    r.frames++;
    r.min = Math.min(r.min, at[1]);
    r.max = Math.max(r.max, at[1]);
  }
}
batch.dispose();
writeFileSync("sites/forge/review/figures/round3/" + id + "-plants.json", JSON.stringify(result, null, 2));
console.table(
  result.map(({ i, plants, frames, pointTravel, contactStep, minFloor, maxFloor }) => ({
    i,
    plants,
    frames,
    pointTravel: +pointTravel.toFixed(4),
    contactStep: +contactStep.toFixed(4),
    min: +minFloor.toFixed(4),
    max: +maxFloor.toFixed(4),
  })),
);
assert.ok(result.every((v) => v.plants >= 2 && v.frames >= 50));
