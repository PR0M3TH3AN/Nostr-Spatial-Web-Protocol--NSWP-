import { expect, it } from "vitest";
import { original } from "../src/catalog.js";
import { noon, type Climate } from "../src/environment.js";
import { leafLighting } from "../src/leaf-light.js";
import { prepareRoots, rootStride } from "../src/prepared-roots.js";
import { resolveSky } from "../src/solar.js";
import { studio, type Plant } from "../src/voxel/studio.js";
import { WoodShade, woodAt, woodMap, woodReach, woodSteps } from "../src/wood-shade.js";

/** A square wood from -40 to 40 m with a tree every 5 m, and an empty round of 16 m around (20, 20). */
const wood = (y = (_x: number, _z: number) => 0) => { const all = []; for (let x = -40; x <= 40; x += 5) for (let z = -40; z <= 40; z += 5) if (Math.hypot(x - 20, z - 20) > 16) all.push({ x, z, y: y(x, z), height: 12 }); return all; };
const open = (map: ReturnType<typeof woodMap>, x: number, z: number) => woodAt(map, x, z).open;

it("gets darker with every few steps into a wood, and stays light outside, in a clearing and under one tree", () => {
  const map = woodMap(wood(), 160)!, inward = [-60, -46, -40, -36, -32, -28].map((x) => open(map, x, -20));
  for (let i = 1; i < inward.length; i++) expect(inward[i]).toBeLessThanOrEqual(inward[i - 1]!);
  expect(inward[0]).toBe(1); expect(inward[2]).toBeGreaterThan(1.8 * inward[5]!); expect(inward[5]).toBeLessThan(.3);
  expect(open(map, 20, 20)).toBeGreaterThan(.9);
  expect(open(woodMap([{ x: 0, z: 0, y: 0, height: 12 }], 160), 0, 0)).toBeGreaterThan(.9);
  expect(woodMap([], 160)).toBeUndefined(); expect(open(undefined, 0, 0)).toBe(1);
});

it("is the same wherever the wood stands, on every size of map, up to its edge", () => {
  for (const width of [64, 160, 320, 640]) {
    const trees = wood().filter((t) => Math.abs(t.x) < width / 2 && Math.abs(t.z) < width / 2);
    expect(Math.abs(open(woodMap(trees, width), -15, -15) - open(woodMap(wood(), 640), -15, -15))).toBeLessThan(.03);
    const moved = woodMap(trees.map((t) => ({ ...t, x: t.x + .9 })), width);
    expect(Math.abs(open(moved, -14.1, -15) - open(woodMap(trees, width), -15, -15))).toBeLessThan(.04);
  }
  const all = woodMap(wood(), 80)!; for (const v of all.data) expect(Number.isFinite(v)).toBe(true);
  expect(open(all, 1e4, -1e4)).toBeLessThanOrEqual(1);
  expect(woodReach).toBe(12);
});

it("is worked out in small pieces for a large world, and the one before is drawn until the last", () => {
  const steps = woodSteps(wood(), 640), shade = new WoodShade();
  shade.set(woodMap(wood(), 160));
  const before = shade.uniforms.woodField.value;
  let pieces = 0, end = steps.next();
  for (; !end.done; end = steps.next()) pieces++;
  expect(pieces).toBeGreaterThan(15);
  expect(end.value).toEqual(woodMap(wood(), 640));
  for (const _ of shade.renew(end.value)) expect(shade.uniforms.woodField.value).toBe(before);
  expect(shade.uniforms.woodField.value).not.toBe(before); expect(shade.uniforms.woodWidth.value).toBe(640);
  const whole = new WoodShade(); whole.set(woodMap(wood(), 640));
  expect(shade.uniforms.woodField.value.image.data).toEqual(whole.uniforms.woodField.value.image.data);
});

it("knows the ground and the height of the wood on a hill", () => {
  const map = woodMap(wood((x) => 100 + x / 2), 160)!, side = map.side, at = 4 * ((side / 2 - 10) * side + side / 2 - 10);
  expect(map.data[at + 1]).toBeCloseTo(12, 1); expect(Math.abs(map.data[at + 2]! - (100 - 19 / 2))).toBeLessThan(1);
});

it("gives each plant its share with its place, in the worker as on the page, and none without the width of the map", () => {
  const plants: Plant[] = wood().map((t) => ({ kind: "oak", x: t.x * 1000, z: t.z * 1000, scale: 500 }));
  plants.push({ kind: "grass", x: -20000, z: -20000 }, { kind: "grass", x: -70000, z: -70000 });
  const { rows, wood: map } = prepareRoots(plants, () => 0, () => true, original, 24, 160), plain = prepareRoots(plants, () => 0, () => true, original);
  const at = (i: number) => rows[i * rootStride + 11]!;
  const n = rows.length / rootStride; expect(n).toBeGreaterThan(200);
  expect(at(n - 2)).toBeLessThan(.4); expect(at(n - 1)).toBe(1); expect(at(n - 2)).toBeCloseTo(open(map, -20, -20), 6);
  expect(plain.wood).toBeUndefined();
  for (let i = 0; i < rows.length; i++) expect(i % rootStride === 11 ? plain.rows[i] : i % rootStride === 12 ? 0 : rows[i]).toBe(i % rootStride === 11 ? 1 : i % rootStride === 12 ? 0 : plain.rows[i]);
});

it("is strong by day, weaker at dusk and in the rain, and nothing at night, in soft light or without air", () => {
  const rain: Climate = { kind: "Rain", amount: 100, fog: 65, channel: 0, sound: 0 };
  const power = (minutes: number, light?: "soft", weather?: Climate, more = {}) => resolveSky({ ...studio(), atmosphere: { ...noon, minutes, ...more }, ...(light ? { light } : {}) }, weather).wood;
  expect(power(720)).toBeCloseTo(1, 1); expect(power(1070)).toBeLessThan(.75); expect(power(720, undefined, rain)).toBeLessThan(.8); expect(power(720, undefined, rain)).toBeGreaterThan(.4);
  expect([power(0), power(720, "soft"), power(720, undefined, undefined, { space: true })]).toEqual([0, 0, 0]);
  const shade = new WoodShade(); shade.under(1); shade.amount(0); expect(shade.uniforms.woodPower.value).toBe(0); shade.amount(); expect(shade.uniforms.woodPower.value).toBe(1);
});

it("takes light from the sky and the sun, and leaves lamps alone", () => {
  const sun = leafLighting.indexOf("getDirectionalLightInfo("), before = leafLighting.slice(0, sun);
  expect(before).toContain("getPointLightInfo("); expect(before.slice(before.indexOf("IncidentLight"))).not.toContain("wood");
  expect(leafLighting.slice(sun)).toContain("woodSun"); expect(leafLighting).toContain("irradiance *= min(skyHere, woodSky);");
});
