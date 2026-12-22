import { BufferGeometry, Group, Mesh } from "three";
import { expect, it } from "vitest";
import { groundIs, groundLast, orderLines, ordersSent, orderSteps, orderVerdict, orderViews, type OrderStep } from "../src/ground-order.js";
import { TerrainMesh } from "../src/visibility.js";

/** Eight steps, from graphics times a place. */
const run = (fires: number[], ridge: number[], change: (s: OrderStep, i: number) => Partial<OrderStep> = () => ({})) =>
  orderViews.flatMap(([place], p) => orderSteps.map((last, i): OrderStep => ({
    place, last, frames: 860, calls: 120, triangles: 400_000, gpuMs: [fires, ridge][p][i], MHz: 545, busy: 87, seconds: 11,
  }))).map((s, i) => ({ ...s, ...change(s, i) }));

it("puts ground last in only for 1 ms or more at the fires and under 0.5 ms lost at the ridge", () => {
  expect(orderVerdict(run([13, 11.6, 11.8, 13.2], [9, 9.2, 9.3, 9.1]))).toBe(
    "Ground drawn last: 1.4 ms less graphics at the fires, 0.2 ms more at the ridge. That is enough to use it.");
  expect(orderVerdict(run([13, 12.2, 12.2, 13], [9, 9, 9, 9]))).toMatch(/0\.8 ms less .* Not enough to use it: today's order stays\.$/);
  expect(orderVerdict(run([13, 10, 10, 13], [9, 9.6, 9.6, 9]))).toMatch(/3\.0 ms less .* 0\.6 ms more at the ridge\. Not enough/);
});

it("meets every limit exactly, as BitPulse does", () => {
  const same = [9, 9, 9, 9], clock = (low: number) => orderVerdict(run([13, 11, 11, 13], same, (_, i) => (i === 1 ? { MHz: low } : { MHz: 600 })));
  expect(orderVerdict(run([13, 11, 11, 13.5], same))).toMatch(/^Ground drawn last/);
  expect(orderVerdict(run([13, 11, 11, 13.51], same))).toMatch(/by 0\.51 ms/);
  expect(orderVerdict(run([13.1, 12.1, 12.1, 13.1], [9.3, 9.79, 9.79, 9.3]))).toMatch(/That is enough/);
  expect(orderVerdict(run([13.1, 12.11, 12.1, 13.1], same))).toMatch(/Not enough/);
  expect(orderVerdict(run([13.1, 12.1, 12.1, 13.1], [9.3, 9.8, 9.8, 9.3]))).toMatch(/Not enough/);
  // 5% of the highest clock.
  expect([clock(570), clock(569)]).toEqual([expect.stringMatching(/^Ground drawn last/), expect.stringMatching(/clock changed/)]);
});

it("says what makes a place not clear", () => {
  const good = [9, 9, 9, 9];
  expect(orderVerdict(run([13, 11, 11, 13.6], good))).toBe("Drawing the ground last: not clear. At the fires, today's order differs from itself by 0.60 ms.");
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 6 ? { MHz: 492 } : {})))).toMatch(/not clear\. At the ridge, the graphics clock changed\.$/);
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 1 ? { MHz: null } : {})))).toMatch(/At the fires, the graphics clock isn't known\.$/);
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 1 ? { seconds: 7 } : {})))).toMatch(/At the fires, too few readings\.$/);
  expect(orderVerdict(run([13, 11, 11, 13], good, (s) => (s.last ? { gpuMs: null } : {})))).toMatch(/At the fires, a step has no graphics time\. At the ridge, a step/);
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 2 ? { triangles: 420_000 } : {})))).toMatch(/no answer, more than the order changed/);
  expect(orderVerdict(null)).toMatch(/not measured/);
});

it("sends all eight steps or nothing, with null where a figure isn't known", () => {
  const steps = run([13, 11.61, 11.8, 13.2], [9, 9.2, 9.3, 9.1], (_, i) => (i === 2 ? { seconds: 7 } : i === 3 ? { MHz: null } : {}));
  expect(ordersSent(steps)).toEqual([[860, 1300, 545], [860, 1161, 545], [860, null, 545], [860, 1320, null], [860, 900, 545], [860, 920, 545], [860, 930, 545], [860, 910, 545]]);
  expect(ordersSent(null)).toBeNull();
  expect(ordersSent(steps.slice(1))).toBeNull();
  expect(ordersSent(steps.map((s, i) => (i ? s : { ...s, calls: 130 })))).toBeNull();
  expect(ordersSent(steps.map((s, i) => (i ? s : { ...s, frames: 19 })))).toBeNull();
});

it("shows every step by itself", () => {
  const lines = orderLines(run([13, 11.6, 11.8, 13.2], [9, 9, 9, 9], (_, i) => (i === 3 ? { gpuMs: null, MHz: null, busy: null, seconds: null } : {})));
  expect(lines[0]).toBe("fires: today 13.0 ms at 545 MHz, 87% busy, 11 readings · ground last 11.6 ms at 545 MHz, 87% busy, 11 readings · " +
    "ground last 11.8 ms at 545 MHz, 87% busy, 11 readings · today graphics time not known");
  expect([lines.length, orderLines(null)]).toEqual([2, []]);
});

it("moves the ground alone, and notices a piece built since", () => {
  const scene = new Group(), tree = new Mesh(), chunk = () => new TerrainMesh(new BufferGeometry());
  expect(groundIs(scene, false)).toBe(false);
  scene.add(tree, chunk(), new Group().add(chunk()));
  expect(groundIs(scene, false)).toBe(true);
  groundLast(scene, true);
  expect([groundIs(scene, true), tree.renderOrder]).toEqual([true, 0]);
  scene.add(chunk());
  expect(groundIs(scene, true)).toBe(false);
  groundLast(scene, false);
  expect(groundIs(scene, false)).toBe(true);
});
