import { expect, it } from "vitest";
import * as T from "three";
import { Landscape } from "../src/landscape.js";
import { Wind } from "../src/wind.js";
import { Water, waterGeometry } from "../src/water.js";
import { liftAt } from "../src/swell.js";
import { waves } from "../src/environment.js";
import { studio, type Mark, type Studio } from "../src/voxel/studio.js";

const sea = { still: { ...waves.Ocean, height: 400 }, current: waves.River };
function pool(s: Partial<Studio>, side = 256, waterFX = sea) {
  const plan = new Landscape(side), group = new T.Group(), water = new Water(group, new Wind());
  plan.compile({ ...studio(), ...s }, [], () => true);
  water.configure({ waterFX });
  water.rebuild(plan, "Lagoon");
  water.roll(1_790_000_000.25);
  return { plan, water, group };
}
// The same corners and triangles as on the graphics card, moved by the same rule, looked at from straight above.
function drawn(plan: Landscape, water: Water) {
  const g = waterGeometry(plan, true), at = g.getAttribute("position") as T.BufferAttribute;
  const [channel, shore, current] = ["channel", "shore", "current"].map(name => g.getAttribute(name));
  const { basin, stream, heading, calmBeat, streamBeat } =
    ((water as unknown as { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial> }).mesh.material.uniforms);
  for (let i = 0; i < at.count; i++) {
    const river = channel.getX(i) > 0.5;
    if (channel.getX(i) < 0) continue;
    const calm = Math.max(T.MathUtils.smoothstep(shore.getX(i), 0.52, 0.85), current.getW(i));
    at.setY(i, at.getY(i) + (1 - calm) * liftAt(at.getX(i), at.getZ(i), river, plan.half > 160000,
      river ? stream.value : basin.value, heading.value, river ? streamBeat.value : calmBeat.value));
  }
  // Only the triangles near the middle: a whole large map takes seconds to look through.
  const near: number[] = [], index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const face = [0, 1, 2].map(k => index.getX(i + k));
    if (face.some(k => Math.abs(at.getX(k)) < 36 && Math.abs(at.getZ(k)) < 36)) near.push(...face);
  }
  g.setIndex(near);
  g.computeBoundingSphere();
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  return (x: number, z: number) => new T.Raycaster(new T.Vector3(x, 50, z), new T.Vector3(0, -1, 0)).intersectObject(mesh)[0]?.point.y;
}
const mark = (kind: "pond" | "river", points: number[][], radius: number): Mark => ({ kind, natural: true, radius, depth: 700, points: points as Mark["points"] });

it.each([
  ["one open sea", 256, { sea: 2000 }],
  ["a sea with a pond's edge on the largest map", 2560, { sea: 0, marks: [mark("river", [[-19000, 4000, 2600], [30000, 9000, 0]], 3000)] }],
  ["a lake and a stream on dry land", 256, { marks: [mark("pond", [[-9000, -9000, 3000]], 7000), mark("river", [[2000, 2000, 5200], [6000, 7000, 3400], [20000, 12000, 2600]], 2000)] }],
] as [string, number, Partial<Studio>][])("floats on the water that is drawn: %s", (_name, side, s) => {
  const { plan, water } = pool(s, side), height = drawn(plan, water);
  let seen = 0, moved = 0, worst = 0;
  for (let i = 0; i < 500; i++) {
    const x = ((i * 7.31) % 48) - 20 + 0.013, z = ((i * 3.77) % 40) - 20 + 0.021;
    const y = height(x, z), level = water.surfaceLevel(x * 1000, z * 1000) / 1000;
    if (y === undefined) { expect(level).toBe(-Infinity); continue; }
    seen++;
    if (Math.abs(level - water.waterLevel(x * 1000, z * 1000) / 1000) > 0.03) moved++;
    worst = Math.max(worst, Math.abs(y - level));
  }
  expect(seen).toBeGreaterThan(20);
  expect(moved).toBeGreaterThan(5);
  expect(worst).toBeLessThan(0.002);
});

it("shows everyone the same wave at the same moment, and moves on", () => {
  const a = pool({ sea: 2000 }).water, b = pool({ sea: 2000 }).water;
  a.roll(1_790_000_123.4);
  b.roll(5);
  b.roll(1_790_000_123.4);
  const there = [-7300, 5100] as const, was = a.surfaceLevel(...there);
  expect(b.surfaceLevel(...there)).toBe(was);
  a.roll(1_790_000_125);
  expect(a.surfaceLevel(...there)).not.toBeCloseTo(was, 0);
});

it("leaves still water flat", () => {
  const { water } = pool({ sea: 2000 }, 256, { still: waves.Lake, current: { ...waves.River, height: 0 } });
  expect(water.surfaceLevel(1234, -4321)).toBe(2000);
});
