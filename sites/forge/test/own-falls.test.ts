import * as T from "three";
import { expect, it } from "vitest";
import { Landscape } from "../src/landscape.js";
import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";
import type { OwnWater } from "../src/own-waters.js";
import { studio, type Mark } from "../src/voxel/studio.js";

const GREEN = 0x30a040;
/** A river that falls four metres, and a strand of falling water beside its drop, on one side of the map. */
const river = (x: number): Mark => ({ kind: "river", natural: true, radius: 1300, points: [[x, -3000, 8000], [x, -1000, 8000], [x, 1000, 4000], [x, 5000, 4000]] });
const strand = (x: number): Mark => ({ kind: "river", radius: 460, points: [[x, -1500, 8050], [x, -900, 8000], [x, 900, 4050]], falls: { layer: true, style: "braid", seed: 37, rate: 100 } });

function falls(waters: OwnWater[], sea?: number) {
  const marks = [river(-12000), river(12000), strand(-12000), strand(12000)], group = new T.Group(), water = new Water(group, new Wind()), plan = new Landscape();
  plan.compile({ ...studio(), marks, sea } as never, [], () => true);
  const set = (own: OwnWater[]) => water.configure({ ...original, waterFX: { current: { height: 0, size: 5, speed: 100, foam: 0, noise: 0 } } }, 90, own);
  set(waters);
  water.rebuild(plan, "Lagoon");
  water.ribbons.rebuild(marks, plan);
  water.spray.rebuild(plan, () => NaN, marks, water.ribbons.paths);
  const ribbons = group.getObjectByName("forge-ribbons") as T.Mesh, spray = group.getObjectByName("forge-spray") as T.Mesh<T.InstancedBufferGeometry>;
  const read = () => {
    const at = ribbons.geometry.getAttribute("position"), dye = ribbons.geometry.getAttribute("dye"), from = spray.geometry.getAttribute("origin"), pace = spray.geometry.getAttribute("pace");
    const side = (n: number, x: (i: number) => number, value: (i: number) => string) => [-1, 1].map((s) => [...new Set(Array.from({ length: n }, (_, i) => i).filter((i) => Math.sign(x(i)) === s).map(value))]);
    const color = new T.Color();
    return {
      dye: side(at.count, (i) => at.getX(i), (i) => color.setRGB(dye.getX(i), dye.getY(i), dye.getZ(i)).getHexString() + " " + dye.getW(i).toFixed(2)),
      pace: side(spray.geometry.instanceCount, (i) => from.getX(i), (i) => pace.getX(i).toFixed(2)),
    };
  };
  return { read, set, ribbons, water };
}
const own: OwnWater = { x: -12000, z: 4000, shallow: GREEN, fx: { current: { height: 0, size: 5, speed: 40, foam: 0, noise: 0 } } } as OwnWater;

it("falling water has the colour and the speed of its own river, and the other river's keeps the world's", () => {
  const plain = falls([]).read(), { read } = falls([own]);
  expect(plain.dye[0]).toEqual(plain.dye[1]);
  expect(plain.pace).toEqual([["1.00"], ["1.00"]]);
  const now = read();
  expect(now.dye[0]).toEqual(["30a040 0.40"]);
  expect(now.dye[1]).toEqual(plain.dye[1]);
  expect(now.pace).toEqual([["0.40"], ["1.00"]]);
});

it("follows a setting at once, without being built again", () => {
  const { read, set, ribbons } = falls([own]), mesh = ribbons.geometry;
  set([{ ...own, shallow: 0xff0000, fx: { current: { height: 0, size: 5, speed: 70, foam: 0, noise: 0 } } } as OwnWater]);
  expect(ribbons.geometry).toBe(mesh);
  expect(read().dye[0]).toEqual(["ff0000 0.70"]);
  expect(read().pace).toEqual([["0.70"], ["1.00"]]);
});

it("dry ground above the sea's level is no water, though that level lies under it", () => {
  const { water } = falls([], 2000);
  expect(water.which(0, 9000, 20000)).toBeUndefined();
  expect(water.which(-12000, 4000, 4000)?.kind).toBe("river");
});
