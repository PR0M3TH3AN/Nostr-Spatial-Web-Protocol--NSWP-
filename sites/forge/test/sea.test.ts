import { expect, it } from "vitest";
import { MathUtils, Group, Vector2 } from "three";
import { SeaGrid } from "../src/sea-grid.js";
import { FINEST, GATHER, LEAN, newSea, restAt, seaAt, seaHeight, shoreAt, shoreFront, shoreRise, swellHeight } from "../src/sea.js";
import type { Coast } from "../src/coast.js";
import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";
import { Landscape } from "../src/landscape.js";
import { studio } from "../src/voxel/studio.js";
import { coatings, waves } from "../src/environment.js";
import { original } from "../src/catalog.js";
import { normalize } from "../src/voxel/recipe.js";

it.each([[0, 0], [3.26, -7.74], [-101.4, 55.9], [12.01, 11.99], [0.5, 0.49]])("covers the sea once, without a gap, seen from %f, %f", (x, z) => {
  const grid = new SeaGrid(0.5, 90), at = grid.geometry.getAttribute("position"), index = grid.geometry.index!;
  grid.center(-40, 13);
  grid.center(x, z);
  // Twice the area of every triangle where it stands before it folds, and how often each edge is used.
  let area = 0;
  const seen = new Map<string, number>();
  const stand = (i: number) => { const l = grid.levels[at.getY(i)]; return [l.x + at.getX(i) * l.z, l.y + at.getZ(i) * l.z]; };
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => stand(index.getX(i + k)));
    const twice = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    expect(twice).toBeGreaterThan(0);
    area += twice / 2;
    const key = [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1])].join();
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const last = grid.levels.at(-1)!, wide = 48 * last.z;
  expect(area).toBeCloseTo(wide * wide, 3);
  expect([...seen.values()].every(n => n === 2)).toBe(true);
  expect(wide / 2).toBeGreaterThanOrEqual(90);
  expect(Math.abs(last.x - x)).toBeLessThanOrEqual(last.z);
  expect(grid.center(x, z)).toBe(false);
});

// The head, and one eye beside it: on the other side of a line of the sheet, too.
it.each([[0.1, 0.1, 0, 0], [3.26, -7.74, 0, 0], [12.01, 11.99, 0, 0], [-101.4, 55.9, 0, 0], [0.5, 0.49, 0, 0], [20.5, 0, 0, -0.03], [20.5, 0, 0, 0.03], [0.01, 0.49, -0.03, 0.03], [0.3, 0.31, 0.03, -0.03]])("draws what is far before what is near, seen from %f, %f with an eye %f, %f beside it", (x, z, besideX, besideZ) => {
  const grid = new SeaGrid(0.5, 90), at = grid.geometry.getAttribute("position"), index = grid.geometry.index!;
  grid.center(-40, 13);
  // Written in two steps, as on a walk.
  grid.center(x - 0.3, z);
  grid.center(x, z);
  // Where the graphics card puts it (gridGLSL).
  const stand = (i: number) => {
    const l = grid.levels[at.getY(i)], p = [l.x + at.getX(i) * l.z, l.y + at.getZ(i) * l.z], eye = [x, z], cell = [at.getX(i), at.getZ(i)];
    const away = Math.max(...p.map((v, k) => Math.abs(v - eye[k]))) / (l.z * 24);
    const fold = Math.max(...cell.map(Math.abs)) > 23.5 ? 1 : MathUtils.smoothstep(away, 0.62, 0.9);
    return p.map((v, k) => v - (v < eye[k] ? -1 : 1) * Math.abs(cell[k] % 2) * l.z * fold);
  };
  const triangles = Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map(k => stand(index.getX(i * 3 + k))));
  // Along every line of sight, each triangle it meets was drawn after the ones behind it.
  let met = 0;
  const wrong: number[][] = [];
  for (let turn = 0; turn < 80; turn++) {
    // All round, and along the rows and columns.
    const a = turn < 40 ? (turn / 40) * Math.PI * 2 + 0.013 : (turn % 4) * Math.PI / 2 + ((turn - 60) / 20) * 0.06 + 0.0007, ex = x + besideX, ez = z + besideZ, c = Math.cos(a), s = Math.sin(a);
    const hits = triangles.flatMap((t, order) => {
      let near = Infinity, far = -Infinity;
      t.forEach((p, k) => {
        const q = t[(k + 1) % 3], side = (v: number[]) => (v[0] - ex) * s - (v[1] - ez) * c, m = side(p), n = side(q);
        if (m > 0 === n > 0) return;
        const f = m / (m - n), away = (p[0] + (q[0] - p[0]) * f - ex) * c + (p[1] + (q[1] - p[1]) * f - ez) * s;
        near = Math.min(near, away); far = Math.max(far, away);
      });
      return far - Math.max(0, near) > 1e-6 ? [{ order, near: Math.max(0, near), far }] : [];
    }).sort((m, n) => n.near + n.far - m.near - m.far);
    met += hits.length;
    // Beside the viewer's own row a line may slide back across the view: there up to three squares drawn one right after the
    // other may change places. And nobody sees a wave behind a wave right under their feet.
    // An eye beside the head shares the head's order: where it looks along a column from its other side, two neighbours in one
    // row may change places, half a row apart.
    const swap = besideX || besideZ ? 50 : 6;
    let last = -1;
    for (const h of hits) { if (h.far > 1 && last - h.order > swap) wrong.push([a, h.near, h.far]); last = Math.max(last, h.order); }
  }
  expect(met).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

const heading = new Vector2(0.6, 0.8), sea = (t: number, surf = 70) => seaAt(t, { ...waves.Ocean, height: 350, size: 12 }, surf, heading, newSea());
it("shows large waves offshore, none on dry land, and none taller than the shallows allow", () => {
  let high = -9, low = 9;
  for (let t = 0; t < 60; t += 0.37) {
    const now = sea(1_790_000_000 + t);
    for (let x = 0; x < 200; x += 13) { const y = seaHeight(x, 5, 8, 32, now); high = Math.max(high, y); low = Math.min(low, y); }
    expect(seaHeight(3, 5, -2, 0, now)).toBeLessThanOrEqual(0.31 * now.surf.x);
    expect(seaHeight(3, 5, -2, 0, now)).toBeGreaterThanOrEqual(0);
  }
  expect(high).toBeGreaterThan(0.25);
  expect(high).toBeLessThan(0.7);
  expect(low).toBeLessThan(-0.1);
  expect(shoreRise(0.3, 5, 2)).toBeCloseTo(0.62 * 0.3 + 0.6);
});
// Where the sheet moves a point of open, deep water (seaPoint in seaGLSL).
const moved = (x: number, z: number, now: ReturnType<typeof newSea>) => {
  let dx = 0, dz = 0;
  now.swells.forEach((s, i) => {
    const k = Math.hypot(s.x, s.y), far = (now.pull.value[i] * s.z * (1 - MathUtils.smoothstep(k * FINEST, 0.9, 1.8)) * Math.cos(x * s.x + z * s.y - s.w - LEAN)) / k;
    dx += far * s.x; dz += far * s.y;
  });
  return [x + dx, z + dz];
};
const deep = () => ({ depth: 12, pull: 1 });
const steepSea = (t: number, steep: number, w = {}) => seaAt(1_790_000_000 + t, { ...waves.Ocean, height: 600, size: 12, ...w }, 0, heading, newSea(), steep);
it("moves no water sideways up to 50, and more and more after it", () => {
  for (const steep of [0, 25, 50]) expect(steepSea(3, steep).pull.value).toEqual([0, 0, 0, 0, 0, 0]);
  expect(steepSea(3, 80).pull.value[0]).toBeGreaterThan(0);
  expect(steepSea(3, 100).pull.value[0]).toBeGreaterThan(steepSea(3, 80).pull.value[0]);
  expect(seaAt(0, waves.Lake, 0, heading, newSea(), 100).pull.value).toEqual([0, 0, 0, 0, 0, 0]);
  expect(GATHER.reduce((a, b) => a + b)).toBeLessThan(0.9);
});
it("makes the water much steeper at 100 than at 50", () => {
  const steepest = (steep: number) => {
    let most = 0;
    for (let t = 0; t < 8; t++) {
      const now = steepSea(t * 1.7, steep), high = (x: number, z: number) => { const from = restAt(x, z, now, deep); return swellHeight(from.x, from.z, 12, now); };
      for (let i = 0; i < 400; i++) { const x = i * 0.37, z = (i * 7.31) % 60; most = Math.max(most, Math.hypot(high(x + 0.05, z) - high(x - 0.05, z), high(x, z + 0.05) - high(x, z - 0.05)) / 0.1); }
    }
    return most;
  };
  expect(steepest(100)).toBeGreaterThan(1.5 * steepest(50));
});
it.each([[600, 4, 100], [600, 20, 0], [30, 4, 100], [250, 9, 60]])("never folds the sea over itself, and finds every point again: waves of %i mm, %i m long, chop %i", (height, size, noise) => {
  let least = 1, off = 0;
  for (let t = 0; t < 10; t++) {
    const now = steepSea(t * 2.3, 100, { height, size, noise });
    for (let i = 0; i < 500; i++) {
      const x = i * 0.31, z = (i * 5.17) % 70, [a, b] = moved(x, z, now), [c, d] = moved(x + 0.01, z, now), [e, f] = moved(x, z + 0.01, now);
      least = Math.min(least, ((c - a) * (f - b) - (d - b) * (e - a)) / 1e-4);
      const from = restAt(a, b, now, deep);
      off = Math.max(off, Math.abs(swellHeight(from.x, from.z, 12, now) - swellHeight(x, z, 12, now)));
    }
  }
  expect(least).toBeGreaterThan(0.1);
  expect(off).toBeLessThan(0.01);
});
it("brings the waves in towards the land", () => {
  // The steep front, followed for a second, comes closer to the beach.
  const front = (t: number) => { const now = sea(t); let at = 0, steep = 0; for (let away = 4; away < 16; away += 0.05) { const rise = seaHeight(0, 0, 6, away + 0.05, now) - seaHeight(0, 0, 6, away, now); if (rise > steep) { steep = rise; at = away; } } return at; };
  let nearer = 0, tried = 0;
  for (let i = 0; i < 40; i++) { const a = front(500 + i * 0.7), b = front(500.1 + i * 0.7); if (Math.abs(a - b) > 0.8) continue; tried++; if (b < a) nearer++; }
  expect(tried).toBeGreaterThan(20);
  expect(nearer / tried).toBeGreaterThan(0.9);
});
it("never makes a wave's front narrower than the points that draw it", () => {
  for (const apart of [5, 9, 15]) for (let away = 0; away < 30; away += 0.5) for (const cell of [0.5, 1, 2, 4]) {
    const { front, left } = shoreFront(away, apart, cell), long = 1.05 * Math.sqrt((away + 4) * (apart / 8));
    // A wave that still stands has more than two points along it, and at least one step for its front.
    if (left > 0) expect(long / cell).toBeGreaterThan(2);
    if (left > 0.5) expect(front * long).toBeGreaterThan(cell);
  }
  expect(shoreFront(20, 9, FINEST)).toEqual({ front: 0.14, left: 1 });
  expect(shoreFront(20, 9, 8).left).toBe(0);
});
it("lets the bottom fall away outside the map, from where the map left it, with no land out there", () => {
  const side = 128, coast = (depth: number, away: number) => ({ side, data: Uint8Array.from({ length: side * side * 4 }, (_, i) => (i % 2 ? away : depth)) }) as unknown as Coast;
  const at = (c: Coast, out: number) => shoreAt(c, 32 + out, 0, 64, true), three = coast(128, 100);
  expect(at(three, 0.01).depth).toBeCloseTo(at(three, -0.01).depth, 1);
  expect(at(three, 5).depth).toBeLessThan(3.6);
  expect(at(three, 30).depth).toBeCloseTo(8);
  expect(at(three, 4).away - at(three, 0).away).toBeCloseTo(4);
  // Land right up to the border: the water begins there.
  expect(at(coast(0, 0), 0.01).depth).toBeGreaterThanOrEqual(0.5);
  expect(shoreAt(three, 40, 0, 64, false).depth).toBeCloseTo(at(three, 0).depth);
});
it("rolls only where the builder asked for it", () => {
  const plan = new Landscape(), group = new Group(), water = new Water(group, new Wind());
  plan.compile({ ...studio(), sea: 2000 }, [], () => true);
  water.configure({ waterFX: { still: waves.Ocean } });
  water.rebuild(plan, "Lagoon", undefined, 2000);
  expect(group.getObjectByName("forge-sea")).toBeUndefined();
  expect(group.getObjectByName("forge-water")!.visible).toBe(true);
  water.configure({ waterFX: { still: waves.Ocean, surf: 70 } });
  water.rebuild(plan, "Lagoon", undefined, 2000);
  expect(group.getObjectByName("forge-sea")!.visible).toBe(true);
  expect(group.getObjectByName("forge-water")!.visible).toBe(false);
  water.roll(12);
  const was = water.surfaceLevel(1000, 1000);
  water.roll(13);
  expect(water.surfaceLevel(1000, 1000)).not.toBe(was);
  expect(coatings({ waterFX: { surf: 70 } })).toEqual({ waterFX: { surf: 70 } });
  expect(() => coatings({ waterFX: { surf: 101 } })).toThrow();
});
it("names the world format only for a rolling sea, so an older Forge says it needs a newer one", () => {
  const world = (waterFX?: object) => normalize({ seed: 1, studio: { ...studio(), paint: { ...original, ...(waterFX ? { waterFX } : {}) } } });
  expect(world({ surf: 60 }).format).toBe(14);
  expect(world({ surf: 0 }).studio!.paint!.waterFX).toEqual({ surf: 0 });
  expect(world({ still: waves.Ocean })).not.toHaveProperty("format");
  expect(world()).not.toHaveProperty("format");
});
