import { expect, it } from "vitest";
import { PlateFracture, type Cell, type Pt } from "../src/plate-fracture.js";

const standard = { strength: 65, density: 55, adhesion: 70, seed: 312 };
function area(cell: Cell) {
  return cell.reduce((sum, p, i) => {
    const q = cell[(i + 1) % cell.length]!;
    return sum + (p.x*q.y - q.x*p.y)/2;
  }, 0);
}
const total = (cells: Cell[]) => cells.reduce((sum, cell) => sum + area(cell), 0);
const center = { x: 0, y: 0 };
const beside = { x: .31, y: .06 };

it("starts intact, punches through, and does nothing when a shot passes through a hole", () => {
  const p = new PlateFracture(3, 2, standard);
  expect(p.cells).toHaveLength(1);
  expect(p.contains(center)).toBe(true);
  expect(p.contains({x:1.51,y:0})).toBe(false);
  const shards = p.hit(center);
  expect(shards.length).toBeGreaterThan(2);
  expect(p.contains(center)).toBe(false);
  expect(p.contains(beside)).toBe(true);
  expect(total(p.cells) + total(shards.flat())).toBeCloseTo(6, 9);
  expect(p.cracks.length).toBeGreaterThan(90);
  const unchanged = structuredClone([p.cells,p.cracks]);
  expect(p.hit(center)).toEqual([]);
  expect(p.hit({x:NaN,y:0})).toEqual([]);
  expect(p.hit(beside,0)).toEqual([]);
  expect([p.cells,p.cracks]).toEqual(unchanged);
  expect(p.tick(10)).toEqual([]);
});

it("releases a multi-cell crescent carrying earlier cracks when its last support fails", () => {
  const p = new PlateFracture(3, 2, standard);
  const shards = p.hit(center).flat(), old = p.cracks.slice();
  shards.push(...p.hit(beside).flat());
  expect(p.contains(beside)).toBe(false);
  expect(p.cracks.slice(0,old.length)).toEqual(old);
  expect(p.tick(.01)).toEqual([]);
  const loose = p.tick(2);
  expect(loose.some(group => group.length > 2 && total(group) > .04)).toBe(true);
  expect(p.tick(2)).toEqual([]);
  expect(total(p.cells)+total(shards)+total(loose.flat())).toBeCloseTo(6, 8);
  expect(p.contains({x:-1,y:0})).toBe(true);
});

it("is reproducible and responds to density, strength, adhesion and impact energy", () => {
  function run(settings = standard, force = 1) {
    const p = new PlateFracture(3, 2, settings);
    p.hit(center, force);
    return { left: total(p.cells), cracks: p.cracks, cells:p.cells };
  }
  const a = run();
  expect(run()).toEqual(a);
  expect(run({...standard,seed:22}).cracks).not.toEqual(a.cracks);
  expect(run({...standard,density:0}).cracks.length).toBeLessThan(run({...standard,density:100}).cracks.length);
  expect(run({...standard,strength:100}).left).toBeGreaterThan(run({...standard,strength:0}).left);
  expect(run(standard,1.4).left).toBeLessThan(a.left);
  const brittle = new PlateFracture(3, 2, {...standard,adhesion:0});
  brittle.hit(center);
  expect(brittle.hit(beside).some(group=>group.length>2)).toBe(true);
  expect(brittle.tick(2)).toEqual([]);
});

it("keeps an exact bounded convex partition under edge, corner and overlapping impacts", () => {
  const pane = new PlateFracture(2, 1, standard);
  function verify(cell: Cell) {
    if (cell.length < 3 || area(cell) <= 0) throw Error("empty or reversed glass");
    for (const [i, a] of cell.entries()) {
      const b = cell[(i+1)%cell.length]!, c = cell[(i+2)%cell.length]!;
      if (!(Math.abs(a.x) <= 1.000001 && Math.abs(a.y) <= .500001)) throw Error("out of frame");
      if ((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x) < -1e-9) throw Error("concave glass");
    }
  }
  let fallen = 0;
  function fire(p:Pt) {
    const intact = pane.contains(p);
    const parts = [...pane.hit(p).flat(), ...pane.tick(.11).flat()];
    fallen += total(parts);
    if (intact) expect(pane.contains(p)).toBe(false);
    for (const cell of [...pane.cells,...parts]) verify(cell);
    expect(pane.cells.length).toBeLessThanOrEqual(96);
    expect(pane.cracks.length).toBeLessThanOrEqual(720);
    expect(total(pane.cells)+fallen).toBeCloseTo(2,7);
  }
  fire({x:1,y:.5});
  fire({x:0,y:-.5});
  for (let i=0;i<90;i++) fire({x:(i*1.162)%2-1,y:(i*.467)%1-.5});
});

it("branches the long tips and curves clusters around the impact without closing a regular wheel", () => {
  const pane = new PlateFracture(3,2,standard);
  pane.hit(center);
  const distance = (p:Pt) => Math.hypot(p.x,p.y);
  const forks = new Map<Pt,number>();
  const arcRadii = new Set<number>();
  for (const [a,b] of pane.cracks) {
    forks.set(a,(forks.get(a) ?? 0)+1);
    const r = distance(a), s = distance(b);
    // Short glints nearly tangent to their local shock front.
    if (r > .12 && Math.abs(r-s) < .007 && Math.hypot(a.x-b.x,a.y-b.y) < .09)
      arcRadii.add(Math.round(r*100));
  }
  expect(Math.max(...pane.cracks.flat().map(distance))).toBeGreaterThan(1.1);
  expect([...forks].filter(([p,n])=>distance(p)>.28 && n>1).length).toBeGreaterThan(2);
  expect(arcRadii.size).toBeGreaterThan(12);
  // The first pair of strikes should both receive their full webs.
  pane.hit(beside);
  expect(pane.cracks.length).toBeLessThan(720);
});

it("peels a pointed tongue beyond the first shock front and leaves glass in the next notch", () => {
  const pane = new PlateFracture(3,2,standard);
  pane.hit(center);
  pane.hit(beside);
  const tip = {x:.53,y:.36}, tooth = {x:.34,y:.36};
  expect(pane.contains(tip)).toBe(true);
  pane.tick(2);
  expect(pane.contains(tip)).toBe(false);
  expect(pane.contains(tooth)).toBe(true);
  expect(pane.contains({x:.6,y:-.19})).toBe(true);
});
