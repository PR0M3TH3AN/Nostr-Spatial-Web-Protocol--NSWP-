import { BufferGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { expect, it } from "vitest";
import { groundIs, groundLast, orderLines, ordersSent, orderSteps, orderVerdict, orderViews, threeWays, waysLines, waysS, waysVerdict, type OrderStep } from "../src/ground-order.js";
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
  expect(orderVerdict(run([13, 11, 11.5, 13], same))).toMatch(/^Ground drawn last/);
  expect(orderVerdict(run([13, 11, 11.51, 13], same))).toMatch(/not clear\. At the fires, the ground last differs from itself by 0\.51 ms\.$/);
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
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 2 ? { triangles: 450_000 } : {})))).toMatch(/no answer, more than the order changed/);
  // A head that turns a little between two steps: other counts, the same answer.
  expect(orderVerdict(run([13, 11, 11, 13], good, (_, i) => (i === 2 ? { triangles: 430_000, calls: 160 } : {})))).toBe(orderVerdict(run([13, 11, 11, 13], good)));
  expect(orderVerdict(null)).toMatch(/not measured/);
});

it("sends all eight steps or nothing, with null where a figure isn't known", () => {
  const steps = run([13, 11.61, 11.8, 13.2], [9, 9.2, 9.3, 9.1], (_, i) => (i === 2 ? { seconds: 7 } : i === 3 ? { MHz: null } : {}));
  expect(ordersSent(steps)).toEqual([[860, 1300, 545], [860, 1161, 545], [860, null, 545], [860, 1320, null], [860, 900, 545], [860, 920, 545], [860, 930, 545], [860, 910, 545]]);
  expect(ordersSent(null)).toBeNull();
  expect(ordersSent(steps.slice(1))).toBeNull();
  expect(ordersSent(steps.map((s, i) => (i ? s : { ...s, triangles: 450_000 })))).toBeNull();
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

/** Twelve steps: graphics times a place, as today, ground last, far plants last, and back. */
const six = (fires: number[], ridge: number[], change: (s: OrderStep, i: number) => Partial<OrderStep> = () => ({})) =>
  orderViews.flatMap(([place], p) => threeWays.map((way, i): OrderStep => ({
    place, ...way, frames: 570, calls: 120, triangles: 400_000, gpuMs: [fires, ridge][p][i], MHz: 545, busy: 87, seconds: 7,
  }))).map((s, i) => ({ ...s, ...change(s, i) }));
const good = [13, 11.6, 12, 12, 11.8, 13.2], flat = [9, 9.1, 9, 9, 9.1, 9];

it("takes the ground last if it pays, then the far plants after it only where the ground alone costs too much at the ridge", () => {
  expect(waysVerdict(six(good, flat))).toBe("Draw the ground last: 1.4 ms less graphics at the fires, 0.1 ms more at the ridge.");
  expect(waysVerdict(six(good, [9, 10, 9.1, 9.1, 10, 9]))).toBe("Draw the ground last, then the far plants: 1.1 ms less graphics at the fires, 0.1 ms more at the ridge.");
  // Exactly half a millisecond lost is too much. Neither pays: today's order, with what the ground last did.
  expect(waysVerdict(six(good, [9, 9.5, 9.5, 9.5, 9.5, 9]))).toBe("Keep today's order. The ground last: 1.4 ms less graphics at the fires, 0.5 ms more at the ridge.");
  // The ground last saves too little at the fires: the third order isn't a second chance at that.
  expect(waysVerdict(six([13, 12.2, 11, 11, 12.2, 13], flat))).toMatch(/^Keep today's order/);
});

it("gives no answer from three orders where a step is missing, unsteady or drew something else", () => {
  const clear = (change: (s: OrderStep, i: number) => Partial<OrderStep>) => waysVerdict(six(good, flat, change));
  expect(waysVerdict(six([13, 12, 12, 12, 12, 13.51], flat))).toBe("Not clear. At the fires, today's order differs from itself by 0.51 ms.");
  // A head that turned during one of the new orders' steps must not pass for a saving.
  expect(waysVerdict(six([13, 11.51, 12, 12, 11, 13], flat))).toBe("Not clear. At the fires, the ground last differs from itself by 0.51 ms.");
  expect(waysVerdict(six(good, [9, 9.1, 8.4, 9, 9.1, 9]))).toBe("Not clear. At the ridge, the far plants last differs from itself by 0.60 ms.");
  expect(waysVerdict(six([13, 11.5, 12, 12.5, 11, 13], flat))).toMatch(/^Draw the ground last/);
  expect(clear((_, i) => (i === 3 ? { MHz: 492 } : {}))).toMatch(/At the fires, the graphics clock changed\.$/);
  expect(clear((_, i) => (i === 7 ? { MHz: null } : {}))).toMatch(/At the ridge, the graphics clock isn't known\.$/);
  expect([clear((_, i) => (i === 7 ? { seconds: 6 } : {})), clear((_, i) => (i === 7 ? { seconds: 5 } : {}))]).toEqual([expect.stringMatching(/^Draw/), expect.stringMatching(/At the ridge, too few readings/)]);
  expect(clear((s) => (s.far ? { gpuMs: null } : {}))).toMatch(/At the fires, a step has no graphics time\. At the ridge, a step/);
  expect(clear((s) => (s.far ? { triangles: 450_000 } : {}))).toMatch(/^No answer/);
  expect(clear((s) => (s.far ? { triangles: 430_000, calls: 160 } : {}))).toBe(clear(() => ({})));
  expect(waysVerdict(six(good, flat).slice(1))).toMatch(/^No answer/);
});

it("shows both readings of each order, and takes about two minutes", () => {
  expect(waysLines(six(good, flat, (_, i) => (i === 8 ? { gpuMs: null, MHz: 492 } : {})))).toEqual([
    "Fires: today 13.0 and 13.2 ms · ground last 11.6 and 11.8 · then far plants 12.0 and 12.0",
    "Ridge: today 9.0 and 9.0 ms · ground last 9.1 and 9.1 · then far plants not known and 9.0",
    "Graphics clock 492 to 545 MHz",
  ]);
  expect(waysLines(six(good, flat, () => ({ MHz: null }))).at(-1)).toBe("The browser didn't give the graphics clock.");
  // A second to settle each time. Two landings come on top.
  expect(orderViews.length * threeWays.length * (waysS + 1)).toBeLessThanOrEqual(110);
});

it("puts only the solid far plants after the ground, and all of it back", () => {
  const plant = (detail?: number, transparent = false) => { const m = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ transparent })); if (detail !== undefined) m.userData.detail = detail; return m; };
  const ground = new TerrainMesh(new BufferGeometry()), house = plant(), near = plant(2), middle = plant(1), distant = plant(0), glass = plant(0, true), scene = new Group();
  scene.add(ground, house, near, middle, distant, glass);
  const orders = () => [house, near, ground, middle, distant, glass].map((o) => o.renderOrder);
  groundLast(scene, true, true);
  expect([orders(), groundIs(scene, true, true), groundIs(scene, true)]).toEqual([[0, 0, 1, 2, 2, 0], true, false]);
  scene.add(plant(1));
  expect(groundIs(scene, true, true)).toBe(false);
  groundLast(scene, true);
  expect([orders(), groundIs(scene, true)]).toEqual([[0, 0, 1, 0, 0, 0], true]);
  groundLast(scene, false);
  expect([orders(), groundIs(scene, false)]).toEqual([[0, 0, 0, 0, 0, 0], true]);
});
