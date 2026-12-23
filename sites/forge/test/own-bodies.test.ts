import { expect, it } from "vitest";
import { DRY, Landscape } from "../src/landscape.js";
import { OwnBodies } from "../src/own-bodies.js";
import { studio, type Mark, type Studio } from "../src/voxel/studio.js";

const lake = (x: number, z: number, y: number, radius = 5000): Mark => ({ kind: "pond", natural: true, after: 0, radius, depth: 1200, points: [[x, z, y]] });
const brook = (...points: [number, number, number][]): Mark => ({ kind: "river", natural: true, after: 0, radius: 1500, depth: 500, points });
function plan(marks: Mark[], sea?: number, cells = 256) {
  const l = new Landscape(cells);
  l.compile({ ...studio(), marks, ...(sea === undefined ? {} : { sea }) } as Studio, [], () => true);
  return l;
}
/** Every wet cell of the map, slowly: the water it is in, by spreading to its neighbours one at a time. */
function slowly(l: Landscape, x: number, z: number) {
  const side = l.side, cell = (mm: number) => Math.floor((mm + l.half) / 250), at = (i: number) => {
    const p = l.channel(i)!, a = p.at(i % side, Math.floor(i / side));
    return { h: p.levels[a]!, river: !!(p.flow[2 * a] || p.flow[2 * a + 1]) };
  };
  const first = cell(x) + cell(z) * side, seen = new Set([first]), river = at(first).river;
  for (const i of seen) for (const o of [i % side ? i - 1 : -1, i % side < side - 1 ? i + 1 : -1, i - side, i + side]) {
    if (o < 0 || o >= side * side || seen.has(o) || !l.channel(o)) continue;
    const a = at(i), b = at(o);
    if (b.h !== DRY && b.river === river && (river || Math.abs(a.h - b.h) <= 30)) seen.add(o);
  }
  return seen;
}
const cells = (l: Landscape, own: OwnBodies, id: number) => {
  const out = new Set<number>();
  for (let i = 0; i < l.side ** 2; i++) if (own.at(((i % l.side) + 0.5) * 250 - l.half, (Math.floor(i / l.side) + 0.5) * 250 - l.half) === id) out.add(i);
  return out;
};

it("finds a lake without its river, the river without its lakes, and leaves another lake alone", () => {
  const l = plan([lake(-14000, 0, 3900), lake(14000, 0, 3500), brook([-10000, 0, 3900], [0, 0, 3700], [10000, 0, 3500]), lake(0, 22000, 3900)]);
  const own = new OwnBodies(l, [{ x: -15000, z: 0 }, { x: 0, z: 0 }]);
  expect(own.found).toEqual([true, true]);
  expect(own.at(-15000, 2000)).toBe(1);
  expect(own.at(0, 0)).toBe(2);
  expect(own.at(15000, 0)).toBe(0);
  expect(own.at(0, 22000)).toBe(0);
  expect(cells(l, own, 1)).toEqual(slowly(l, -15000, 0));
  expect(cells(l, own, 2)).toEqual(slowly(l, 0, 0));
});

it("gives a water to the first that asks, and lets one on dry ground wait", () => {
  const l = plan([lake(0, 0, 3900)]);
  const own = new OwnBodies(l, [{ x: 25000, z: 25000 }, { x: 1000, z: 0 }, { x: -1000, z: 0 }]);
  expect(own.found).toEqual([false, true, false]);
  expect(own.at(-1000, 0)).toBe(2);
});

it("finds the sea around an island, across whole pages of it, on both map sizes", () => {
  for (const side of [256, 2560]) {
    const l = plan([lake(0, 0, 3900)], 1500, side), half = l.half, own = new OwnBodies(l, [{ x: half - 300, z: half - 300, kind: "sea" }, { x: 0, z: 0 }]);
    expect(own.found).toEqual([true, true]);
    expect(own.at(300 - half, 300 - half)).toBe(1);
    expect(own.at(0, 0)).toBe(2);
    if (side === 256) expect(cells(l, own, 1)).toEqual(slowly(l, half - 300, half - 300));
  }
});

it("looks again only at what a stroke changed, and finds the same as afresh", () => {
  const l = new Landscape(1280), points = [{ x: -30000, z: 0 }, { x: 20000, z: 0 }, { x: 0, z: 0 }], base = [lake(-30000, 0, 3900, 9000), lake(20000, 0, 3900, 9000)];
  // Two lakes, then a third that joins them, then parted again.
  for (const [marks, found] of [[base, [true, true, false]], [[...base, lake(-5000, 0, 3900, 19000)], [true, false, false]], [base, [true, true, false]]] as [Mark[], boolean[]][]) {
    l.compile({ ...studio(), marks }, [], () => true);
    const own = new OwnBodies(l, points);
    expect(own.found).toEqual(found);
    expect(cells(l, own, 1)).toEqual(slowly(l, -30000, 0));
  }
});
