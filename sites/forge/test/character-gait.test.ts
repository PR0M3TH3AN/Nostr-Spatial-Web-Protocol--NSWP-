import { expect, it } from "vitest";
import * as T from "three";
import { chrCycle } from "../src/character-gait.js";
import { ChrActor, chrStep } from "../src/character-course.js";
import { chrExample } from "../src/character-examples.js";
import { ChrBatch } from "../src/character-draw.js";
import { ChrStudio } from "../src/character-commands.js";

it("measures the loaded knee from heel strike to heel strike, independently of the reference line", () => {
  const a = chrCycle(),
    b = chrCycle(
      [
        [0, 0],
        [100, 0],
      ],
      "Test only",
    );
  expect(a.samples).toEqual(b.samples);
  expect(a.svg.match(/<polyline/g)).toHaveLength(2);
  expect(a.stride).toBeGreaterThan(1.05);
  const peak = (from: number, to: number) =>
    Math.max(...a.samples.filter(([p]) => p >= from && p <= to).map(([, bend]) => bend));
  expect(a.samples[0][1]).toBeLessThan(10);
  expect(peak(7, 21)).toBeGreaterThan(12);
  expect(peak(26, 39)).toBeLessThan(9);
  expect(peak(65, 82)).toBeGreaterThan(52);
  expect(peak(65, 82)).toBeLessThan(68);
  expect(a.samples.at(-1)![1]).toBeLessThan(10);
});

it("keeps the loaded heel and then the toe stationary in the drawn boot", () => {
  const a = new ChrActor(chrExample("villager")),
    batch = new ChrBatch([a]),
    b = batch.bindings[0];
  const l = a.pose.rig.legs[0],
    f = a.pose.walk.feet[0],
    q = b.parts.find((v) => v.bone === l.first + 2)!;
  const pos = q.near.geometry.attributes.position;
  const v = new T.Vector3(),
    m = new T.Matrix4(),
    anchor = new T.Vector3();
  let side = 0,
    heels = 0,
    toes = 0,
    slip = 0;
  for (let t = 0; t < 500; t++) {
    a.root.z += a.speed * chrStep;
    a.pose.step(a.root, chrStep);
    b.solve();
    if (!f.contact || !f.pitch || t < 160) {
      side = 0;
      continue;
    }
    const s = Math.sign(f.pitch);
    if (s > 0) toes++;
    else heels++;
    m.multiplyMatrices(b.matrices[q.bone], q.local);
    let closest = Infinity,
      index = -1;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.y < closest) {
        index = i;
        closest = v.y;
      }
    }
    v.fromBufferAttribute(pos, index).applyMatrix4(m);
    expect(v.z * s).toBeGreaterThan(f.at.z * s);
    expect(Math.abs(v.y)).toBeLessThan(0.00001);
    if (side === s) slip = Math.max(slip, v.distanceTo(anchor));
    else anchor.copy(v);
    side = s;
  }
  expect(heels).toBeGreaterThan(15);
  expect(toes).toBeGreaterThan(15);
  expect(slip).toBeLessThan(0.00001);
  batch.dispose();
});

it("trots on alternating diagonals with paw centres passing below their roots", () => {
  const a = new ChrActor(chrExample("dog")),
    p = a.pose;
  const min = [1, 1, 1, 1],
    max = [-1, -1, -1, -1],
    mean = [0, 0, 0, 0],
    counts = [0, 0, 0, 0];
  for (let t = 0; t < 550; t++) {
    a.root.z += a.speed * chrStep;
    p.step(a.root, chrStep);
    if (t < 200) continue;
    const f = p.walk.feet;
    expect(f[0].contact).toBe(f[3].contact);
    expect(f[1].contact).toBe(f[2].contact);
    for (let i = 0; i < 4; i++) {
      if (!f[i].contact) continue;
      const z = f[i].at.z - p.joints[p.rig.legs[i].first].at.z;
      min[i] = Math.min(min[i], z);
      max[i] = Math.max(max[i], z);
      mean[i] += z;
      counts[i]++;
    }
  }
  for (let i = 0; i < 4; i++) {
    expect(max[i]).toBeGreaterThan(0.05);
    expect(min[i]).toBeLessThan(-0.05);
    expect(Math.abs(mean[i] / counts[i])).toBeLessThan(0.018);
  }
});

it("raises both feet for one hop and never moves the accepted root", () => {
  const studio = new ChrStudio(chrExample("child"));
  expect(
    studio.run([
      { do: "gesture", name: "hop" },
      { do: "when", trigger: "press" },
    ]).ok,
  ).toBe(true);
  const a = new ChrActor(studio.current),
    p = a.pose;
  p.play();
  let peak = 0;
  for (let i = 0; i < 160; i++) {
    p.step(a.root, chrStep);
    if (p.walk.feet.every((f) => !f.contact)) peak = Math.max(peak, p.joints[6].at.y - p.rig.legs[0].sole);
  }
  expect(peak).toBeGreaterThan(0.075);
  expect(p.walk.feet.every((f) => f.contact)).toBe(true);
  expect(a.root).toEqual({ x: 0, y: 0, z: 0, yaw: 0 });
});
