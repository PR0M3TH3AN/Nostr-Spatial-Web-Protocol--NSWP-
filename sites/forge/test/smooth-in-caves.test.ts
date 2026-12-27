import { patchFace } from "../src/voxel/skin-code.js";
import { brushPatch } from "../src/voxel/skin-brush.js";
import { landscapeWriter } from "../src/landscape-writer.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { WorldKit } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { floorNear, overCave, room, touched } from "../src/voxel/hollow.js";
import { chunkField, fieldReader } from "../src/voxel/field.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

const shipped = landscapeWriter.open;
beforeEach(() => { landscapeWriter.open = true; });
afterEach(() => { landscapeWriter.open = shipped; vi.unstubAllGlobals(); });

/** A flat hill, 14 m above the map's floor, with a tunnel 4 m high along x whose floor lies `roof` + 4 m below its top. */
const HILL = 14000;
const tunnel = (roof: number, ...more: Stroke[]): Recipe => {
  const y = HILL - roof - 2000, r = newRecipe(7);
  return normalize({ ...r, terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, y, 0], [9000, y, 0]] }, ...more] });
};
const lump = (roof: number, x = 0): Stroke => ({ id: 2, op: "add", radiusMm: 700, pointsMm: [[x, HILL - roof - 3900, 0]] });
/** Every surface of a column, from below: [height, "floor" | "ceiling"]. */
const surfaces = (r: Recipe, x: number, z: number) => {
  const g = fieldReader(r), out: [number, string][] = [];
  let was = g(x, 0, z) <= 0;
  for (let y = 125; y <= 16000; y += 125) {
    const solid = g(x, y, z) <= 0;
    if (solid === was) continue;
    let lo = y - 125, hi = y;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if ((g(x, mid, z) <= 0) === was) lo = mid; else hi = mid; }
    out.push([lo, was ? "floor" : "ceiling"]); was = solid;
  }
  return out;
};
const grid = Array.from({ length: 21 }, (_, i) => (i - 10) * 500);
const all = (r: Recipe) => grid.flatMap((x) => grid.map((z) => surfaces(r, x, z)));

function editor(recipe: Recipe) {
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const say = vi.fn();
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say, add() {} }, sound() {}, note() {} } as unknown as WorldKit, recipe);
  const inside = f as unknown as { built: boolean; preview(): void; stroke: { s: Stroke } | null };
  inside.built = true; inside.preview = () => {};
  f.mode = "smooth"; f.volume = false; f.strength = 3; f.radiusM = 2.5;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x / 1000, y / 1000, z / 1000);
  return { f, say, inside, begin: (x: number, y: number, z: number) => f.begin(at(x, y, z), "mouse"), extend: (x: number, y: number, z: number) => f.extend(at(x, y, z)),
    /** The world with the stroke that is being drawn. */
    after: () => normalize({ ...recipe, edits: [...recipe.edits, { ...inside.stroke!.s, id: 99 }] }) };
}

it("knows what is touched: open ground, a cave's floor, its wall and its ceiling", () => {
  const g = fieldReader(tunnel(4)), floor = HILL - 8000;
  expect(touched(g, 0, HILL, 0)).toBe("open");
  const cave = fieldReader(tunnel(4000));
  expect([touched(cave, 0, floor, 0), touched(cave, 0, floor + 4000, 0), touched(cave, 0, floor + 2000, 1990), touched(cave, 0, HILL, 0)]).toEqual(["floor", "other", "other", "open"]);
  expect(floorNear(cave, 0, floor + 60, 0, 0)).toBeCloseTo(floor, -1);
  expect(floorNear(cave, 0, floor, 5000, 1000)).toBeNaN();
  expect(room(cave, 0, floor, 0, 400)).toBe(400);
});

it.each([2000, 4000, 6000])("smooths a cave's floor under %i mm of ground and moves nothing else", (roof) => {
  const world = tunnel(roof, lump(roof)), e = editor(world), floor = HILL - roof - 4000, was = all(world);
  const top = surfaces(world, 0, 0)[0]![0];
  expect(top).toBeGreaterThan(floor + 600);
  expect(e.begin(0, top, 0)).toBe(true);
  expect(e.inside.stroke!.s.profile).toBeUndefined();
  const next = e.after(), now = all(next);
  // The lump is lower, and roof and hill are the same to the millimetre.
  expect(surfaces(next, 0, 0)[0]![0]).toBeLessThan(top - 200);
  now.forEach((col, i) => expect(col.slice(1), String(i)).toEqual(was[i]!.slice(1)));
  // Where there is no hollow there is only the hill.
  now.forEach((col, i) => expect(col.length).toBe(was[i]!.length));
});

it("aims into the air on both walls and ceilings", () => {
  for (const roof of [2000,4000,6000]) {
    const world=tunnel(roof), floor=HILL-roof-4000;
    for(const [y,z,face] of [[floor+4000,0,-2],[floor+2000,1990,-3],[floor+2000,-1990,3]]){
      const e=editor(world);
      expect(e.begin(0,y,z)).toBe(true);
      expect(patchFace(e.inside.stroke!.s.skin!.patches[0])).toBe(face);
      expect(fieldReader(e.after()).top(0,0)).toBe(HILL);
      expect(surfaces(e.after(),0,0)[0]).toEqual([floor,"floor"]);
    }
  }
});

it("goes on along the floor, and stops where the stroke would leave it", () => {
  const e = editor(tunnel(4000, lump(4000))), floor = HILL - 8000;
  expect(e.begin(-3000, floor, 0)).toBe(true);
  e.extend(-1500, floor, 0);
  expect(e.inside.stroke!.s.pointsMm).toHaveLength(2);
  e.extend(-1500, floor + 4000, 1000);
  expect(e.inside.stroke!.s.pointsMm).toHaveLength(2);
  const was = all(tunnel(4000, lump(4000)));
  all(e.after()).forEach((col, i) => expect(col.slice(1)).toEqual(was[i]!.slice(1)));
});

it("keeps the full brush on a raised hill and avoids jumping into a cave", () => {
  const world = tunnel(8500, { id: 2, op: "add", radiusMm: 1500, pointsMm: [[0, HILL, 0]] }), e = editor(world), y = fieldReader(world).top(0, 0);
  expect(e.begin(0, y, 0)).toBe(true);
  const { s } = e.inside.stroke!;
  expect(s).toMatchObject({ op: "smooth", radiusMm: 2500, skin: {patches: expect.any(Array)} });
  e.extend(1500, fieldReader(world).top(1500, 0), 0);
  expect(s.pointsMm).toHaveLength(2);
  // Going into the hill needs a stroke of its own.
  e.extend(3000, HILL - 12500, 0);
  expect(s.pointsMm).toHaveLength(2);
});

it("keeps to its own surface in caves dug by hand", () => {
  // Rooms and passages of many balls, over and beside each other, from a fixed row of numbers.
  let n = 11;
  const rnd = (from: number, to: number) => { n = (n * 16807) % 2147483647; return Math.round(from + (to - from) * (n / 2147483647)); };
  let strokes = 0;
  for (let cave = 0; cave < 3; cave++) {
    const digs: Stroke[] = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, op: "dig", radiusMm: rnd(1500, 3000), pointsMm: [[rnd(-6000, 6000), rnd(5000, 9500), rnd(-4000, 4000)], [rnd(-6000, 6000), rnd(5000, 9500), rnd(-4000, 4000)]] }));
    const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: digs }), was = all(world), g = fieldReader(world);
    for (let k = 0; k < 9; k++) {
      const x = rnd(-5000, 5000), z = rnd(-4000, 4000), floors = surfaces(world, x, z).filter(([y, kind]) => kind === "floor" && y < HILL - 100);
      if (!floors.length || touched(g, x, floors[0]![0], z) !== "floor") continue;
      const e = editor(world);
      if (!e.begin(x, floors[0]![0], z)) continue;
      strokes++;
      all(e.after()).forEach((col, i) => {
        expect(col.length,JSON.stringify({cave,k,i,x,z,was:was[i],col,face:e.inside.stroke!.s.skin?.patches[0]})).toBe(was[i]!.length);
        col.forEach(([y, kind], j) => { if (kind === "ceiling" || y >= HILL - 1) expect([cave, k, i, y]).toEqual([cave, k, i, was[i]![j]![0]]); });
      });
    }
  }
  expect(strokes).toBeGreaterThan(8);
});

it("keeps its radius where the hollow gets lower, without letting go, and still touches only the floor", () => {
  // The same floor under a roof that comes down from 4 m to 2 m.
  const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, 6000, 0], [0, 6000, 0]] }, { id: 2, op: "dig", radiusMm: 1000, pointsMm: [[0, 5000, 0], [9000, 5000, 0]] }, { id: 3, op: "add", radiusMm: 300, pointsMm: [[-3000, 4100, 0]] }] });
  const e = editor(world), g = fieldReader(world), y = (x: number) => floorNear(g, x, 4100, 0, 1500), was = all(world);
  expect(e.begin(-4000, y(-4000), 0)).toBe(true);
  const wide = e.inside.stroke!.s.radiusMm;
  for (let x = -3500; x <= 4000; x += 500) e.extend(x, y(x), 0);
  const { s } = e.inside.stroke!;
  expect(s.radiusMm).toBe(wide);
  expect(s.pointsMm.at(-1)![0]).toBeGreaterThan(3000);
  expect(e.say).not.toHaveBeenCalled();
  all(e.after()).forEach((col, i) => expect(col.slice(1)).toEqual(was[i]!.slice(1)));
});

/** Where straight lines from outside first meet a hill, all round it and at many heights. */
const seen = (r: Recipe, rays = 400) => {
  const g = fieldReader(r), out: [number, number, number][] = [];
  for (let i = 0; i < rays; i++) {
    const turn = i * 2.399963, up = 300 + (i % 25) * 440, dx = -Math.cos(turn), dz = -Math.sin(turn);
    let d = 0;
    while (d < 40000 && g(Math.round(-dx * 20000 + dx * d), up, Math.round(-dz * 20000 + dz * d)) > 0) d += 60;
    if (d < 40000) out.push([Math.round(-dx * 20000 + dx * d), up, Math.round(-dz * 20000 + dz * d)]);
  }
  return { g, out };
};
const hill = (...more: Stroke[]): Recipe => normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: 0 }, edits: [{ id: 1, op: "add", radiusMm: 11000, pointsMm: [[0, 0, 0]] }, ...more] });
const weathered = (pattern: "strata" | "runoff") => hill(...[[5000, 5000, 0], [-3000, 6000, 4000]].map((p, i): Stroke => ({ id: i + 2, op: "erode", pattern, strength: 3, radiusMm: 9000, pointsMm: [p as [number, number, number]] })));

it("counts the lips of a weathered hill as open ground, and smooths them as before", () => {
  let n = 5, bare = 0;
  const rnd = (from: number, to: number) => { n = (n * 16807) % 2147483647; return Math.round(from + (to - from) * (n / 2147483647)); };
  const rough = hill(...Array.from({ length: 60 }, (_, i): Stroke => { const a = rnd(0, 6283) / 1000, up = rnd(500, 10000), far = Math.sqrt(11000 ** 2 - up ** 2); return { id: i + 2, op: i % 2 ? "dig" : "add", radiusMm: 900, pointsMm: [[Math.round(Math.cos(a) * far), up, Math.round(Math.sin(a) * far)]] }; }));
  for (const world of [hill(), weathered("runoff"), weathered("strata"), rough]) {
    const { g, out } = seen(world);
    expect(out.length).toBeGreaterThan(300);
    const kept = out.filter((p) => touched(g, ...p) !== "open");
    // Balls of 0.9 m dig a few pockets one can stand in. They stay protected, and a stroke that passes one goes on behind it.
    expect(kept.length).toBeLessThanOrEqual(world === rough ? out.length / 100 : 0);
    for (const [x, y, z] of kept) {
      let high = 0;
      for (const way of [-50, 50]) for (let h = way; Math.abs(h) < 3000 && g(Math.round(x * 1.04), y + h, Math.round(z * 1.04)) > 0; h += way) high += 50;
      expect(high).toBeGreaterThanOrEqual(1500);
      const e=editor(world);
      expect(e.begin(x,y,z)).toBe(true);
      expect(e.inside.stroke!.s.radiusMm).toBe(2500);
    }
    for(const p of out.filter((_,i)=>i%5===0)){
      const e=editor(world);
      expect(e.begin(...p),String(p)).toBe(true);
      expect(e.inside.stroke!.s.radiusMm).toBe(2500);
    }
    const lips = out.filter((p) => g.top(p[0], p[2]) > p[1] + 600 && !kept.includes(p));
    bare += lips.length;
    for (const p of lips.slice(0, 6)) {
      const e = editor(world);
      expect(e.begin(...p)).toBe(true);
      expect(e.inside.stroke!.s).toMatchObject({ op: "smooth", radiusMm: 2500, skin: {patches: expect.any(Array)} });
    }
  }
  expect(bare).toBeGreaterThan(5);
});

/** A cliff, 14 m high and steep, along z, with a tunnel into it: its mouth is at x = 0 and it goes on to the right. */
const mouth = (radius: number, y: number): Recipe => normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 8000, pointsMm: [[-8000, 8000, -14000], [-8000, 8000, 14000]] }, { id: 2, op: "dig", radiusMm: 8000, pointsMm: [[-8000, 14000, -14000], [-8000, 14000, 14000]] }, { id: 3, op: "dig", radiusMm: radius, pointsMm: [[-2000, y, 0], [9000, y, 0]] }] });

it.each([[2000, 8000], [1000, 8000]])("keeps the mouth of a tunnel of %i mm a cave: floor, edge of the ceiling, and beside them", (radius, y) => {
  const world = mouth(radius, y), g = fieldReader(world), was = all(world);
  // The first place with the hill above it, and from there half a metre in.
  let edge = -1000; while (g.top(edge, 0) < y + radius + 500) edge += 25;
  for (const inside of [500, 1000, 3000]) {
    const x = edge + inside;
    expect(touched(g, x, y + radius, 0), `ceiling ${inside}`).toBe("other");
    expect(touched(g, x, floorNear(g, x, y - radius, 0, 0), 0), `floor ${inside}`).toBe("floor");
    for (const z of [-0.7, 0.7]) expect(touched(g, x, Math.round(y + radius * 0.71), Math.round(z * radius)), `side ${inside}`).toBe("other");
    const e = editor(world);
    expect(e.begin(x, y + radius, 0)).toBe(true);
    expect(patchFace(e.inside.stroke!.s.skin!.patches[0])).toBe(-2);
    e.f.cancel();
    if (!e.begin(x, floorNear(g, x, y - radius, 0, 0), 0)) continue;
    // Nothing of the roof moves: every ceiling, and the ground on top of it.
    all(e.after()).forEach((col, i) => col.length === was[i]!.length && col.forEach(([h, kind], j) => { if (kind === "ceiling" || j === col.length - 1 && col.length > 1) expect([inside, i, h]).toEqual([inside, i, was[i]![j]![0]]); }));
  }
});

it("keeps an overhang one can stand under", () => {
  // A slab 3 m deep that stands out from the cliff, 2.5 m above the ground in front of it.
  const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 8000, pointsMm: [[-8000, 14000, -14000], [-8000, 14000, 14000]] }, { id: 2, op: "dig", radiusMm: 1500, pointsMm: [[0, 8000, -9000], [0, 8000, 9000]] }, { id: 3, op: "dig", radiusMm: 1500, pointsMm: [[1500, 8000, -9000], [1500, 8000, 9000]] }] });
  const g = fieldReader(world), under: string[] = [];
  for (let x = -500; x <= 2500; x += 250) if (g(x, 8000, 0) > 0 && g.top(x, 0) > 9700) { let y = 8000; while (g(x, y, 0) > 0) y += 25; under.push(touched(g, x, y, 0)); }
  expect(under.length).toBeGreaterThan(6);
  expect(new Set(under)).toEqual(new Set(["other"]));
});

/** Everything under the ground's own surface: floors and ceilings of what is hollow. */
const below = (r: Recipe) => all(r).map((col) => col.slice(0, -1));

it.each([1000, 2000, 4000, 6000])("smooths the hill over a cave with %i mm between them, and the cave stays to the millimetre", (roof) => {
  for (const [radiusM, volume] of [[2.5, false], [2.5, true], [6, false], [1, false], [20, false]] as const) {
    const world = tunnel(roof, { id: 2, op: "add", radiusMm: 900, pointsMm: [[0, HILL, 0]] }), e = editor(world), y = fieldReader(world).top(0, 0);
    e.f.radiusM = radiusM; e.f.volume = volume;
    expect(e.begin(0, y, 0)).toBe(true);
    for (const x of [1500, 3000]) e.extend(x, fieldReader(world).top(x, 0), 0);
    expect(e.inside.stroke!.s.pointsMm.length).toBeGreaterThan(1);
    const next = e.after();
    expect(below(next)).toEqual(below(world));
    // The bump is lower even with only a metre of ground behind it.
    expect(fieldReader(next).top(0, 0)).toBeLessThan(y - (roof < 2000 ? 50 : 100));
  }
});
it("protects a cave crossed by a fast stroke without narrowing the brush", () => {
  const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 1500, pointsMm: [[0, HILL - 4500, -6000], [0, HILL - 4500, 6000]] }] });
  for (const steps of [[-9000, 9000], [-9000, -6000, -3000, 0, 3000]]) {
    const e = editor(world);
    expect(e.begin(steps[0]!, HILL, 0)).toBe(true);
    expect(e.inside.stroke!.s.radiusMm).toBe(2500);
    for (const x of steps.slice(1)) e.extend(x, HILL, 0);
    const { s } = e.inside.stroke!;
    expect(s.radiusMm).toBe(2500);
    expect(s.pointsMm).toHaveLength(steps.length);
    expect(e.say).not.toHaveBeenCalled();
    expect(below(e.after())).toEqual(below(world));
  }
});
it("accepts a thin roof without changing the ceiling below", () => {
  const world=tunnel(700),e=editor(world);
  expect(e.begin(0,HILL,0)).toBe(true);
  expect(below(e.after())).toEqual(below(world));
});
it("leaves caves dug by hand alone from above", () => {
  let n = 23, strokes = 0, layered = 0;
  const rnd = (from: number, to: number) => { n = (n * 16807) % 2147483647; return Math.round(from + (to - from) * (n / 2147483647)); };
  for (let cave = 0; cave < 4; cave++) {
    const digs: Stroke[] = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, op: "dig", radiusMm: rnd(1000, 3000), pointsMm: [[rnd(-6000, 6000), rnd(4000, 11000), rnd(-4000, 4000)], [rnd(-6000, 6000), rnd(4000, 11000), rnd(-4000, 4000)]] }));
    const bumps: Stroke[] = Array.from({ length: 6 }, (_, i) => ({ id: 20 + i, op: "add", radiusMm: rnd(600, 1500), pointsMm: [[rnd(-5000, 5000), HILL, rnd(-4000, 4000)]] }));
    const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [...digs, ...bumps] }), g = fieldReader(world), was = below(world);
    for (let k = 0; k < 8; k++) {
      const x = rnd(-5000, 5000), z = rnd(-4000, 4000), to = rnd(-4000, 4000), y = g.top(x, z);
      if (touched(g, x, y, z) !== "open") continue;
      const e = editor(world);
      if (!e.begin(x, y, z)) continue;
      e.extend(to, g.top(to, z), z);
      strokes++; layered += Number(!!e.inside.stroke!.s.skin);
      below(e.after()).forEach((col, i) => { if (col.length || was[i]!.length) expect([cave, k, i, col]).toEqual([cave, k, i, was[i]]); });
    }
  }
  expect([strokes > 12, layered > 5]).toEqual([true, true]);
});
it("asks nothing of the ground where nobody dug under it", () => {
  let asked = 0;
  const flat = Object.assign(() => (asked++, 0), { top: () => (asked++, 0) });
  expect(overCave(flat, [], 0, 0, 0, 25000, 25000, -8000)).toBe(Infinity);
  expect(asked).toBe(0);
});

it("reads one upright line of the ground exactly as it reads single points", () => {
  const edits: Stroke[] = [
    { id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-6000, 6000, 0], [6000, 6000, 0]] },
    { id: 2, op: "add", radiusMm: 1500, pointsMm: [[1000, 14000, 500]] },
    { id: 3, op: "smooth", radiusMm: 2500, strength: 3, pointsMm: [[1000, 14000, 0]] },
    { id: 4, op: "add", radiusMm: 3000, profile: { curve: "round", core: 40, height: 1800, noise: 20, scale: 2000 }, pointsMm: [[-3000, 14000, 0]] },
    { id: 5, op: "smooth", radiusMm: 2500, strength: 3, profile: { curve: "round", core: 40, height: 900, noise: 0, scale: 2000 }, pointsMm: [[-3000, 15000, 1000], [2000, 15000, 1000]] },
  ];
  const g = fieldReader(normalize({ ...newRecipe(7), terrain: { heightMm: 3000, baseMm: 14000 }, edits }));
  for (let x = -7000; x <= 7000; x += 875) for (let z = -3000; z <= 3000; z += 750) {
    const at = g.column(x, z);
    for (let y = 0; y <= 20000; y += 625) expect(at(y), [x, y, z].join()).toBe(g(x, y, z));
  }
});

it.each(["mouse",0] as const)("smooths ceiling and wall protrusions from the same ray hit with %s",hand=>{
  const world=tunnel(700,
    {id:2,op:"add",radiusMm:500,pointsMm:[[0,13300,0]]},
    {id:3,op:"add",radiusMm:500,pointsMm:[[0,11300,2000]]});
  for(const ceiling of [false,true]){
    const e=editor(world), origin=new THREE.Vector3(0,11.3,0);
    e.f.group.updateMatrixWorld(true);
    const hit=e.f.hit(e.f.group.localToWorld(origin),new THREE.Vector3(0,+ceiling,+!ceiling));
    expect(hit).toBeTruthy();
    expect(e.f.begin(hit!,hand)).toBe(true);
    const next=e.after(),g=fieldReader(next);
    expect(next.format).toBe(31);
    expect(ceiling ? g(0,12950,0):g(0,11300,1650)).toBeGreaterThan(0);
    expect(ceiling ? g(0,11300,1500):g(0,12800,0)).toBe(0);
    expect(g(0,11300,-2000)).toBe(fieldReader(world)(0,11300,-2000));
    expect(g(0,9300,0)).toBe(fieldReader(world)(0,9300,0));
    expect(g.top(0,0)).toBe(HILL);
  }
});

it("moves straight up a wall and around the bend with a controller",()=>{
  const e=editor(tunnel(4000));
  e.f.radiusM=1;
  expect(e.f.begin(new THREE.Vector3(0,7.2,1.833),1)).toBe(true);
  for(const y of [7600,8000,8400,8800,9200,9600,10000])
    e.extend(0,y,Math.round(Math.sqrt(2000**2-(y-8000)**2)));
  const s=e.after().edits.at(-1)!;
  expect(s.pointsMm).toHaveLength(8);
  expect(s.skin!.patches.map(patchFace)).toContain(-3);
  expect(patchFace(s.skin!.patches.at(-1)!)).toBe(-2);
});

it.each(["raise","lower","level","runoff","hydraulic"] as const)("uses the touched ceiling for %s, keeping the floor and thin roof",tool=>{
  const world=tunnel(700,{id:2,op:"add",radiusMm:500,pointsMm:[[0,13300,0]]});
  const e=editor(world);
  e.f.mode=tool==="raise"||tool==="level"?"add":tool==="lower"?"dig":"erode";
  if(tool==="level")e.f.profile.curve="level";
  if(tool==="runoff"||tool==="hydraulic")e.f.pattern=tool;
  expect(e.begin(tool==="level"?-1000:0,tool==="level"?13300:12800,0)).toBe(true);
  if(tool==="level")e.extend(0,12800,0);
  const after=e.after(),g=fieldReader(after);
  if(tool==="raise")expect(g(0,12800,0)).toBeLessThan(0);
  else expect(g(0,12800,0)).toBeGreaterThan(0);
  for(const x of grid){
    expect(g.top(x,0)).toBe(HILL);
    expect(g(x,9300,0)).toBe(fieldReader(world)(x,9300,0));
  }
  expect(normalize(JSON.parse(JSON.stringify(after)))).toEqual(after);
});

it("rejects malformed surface data and a mixed replay rule",()=>{
  const e=editor(tunnel(1000,lump(1000)));
  expect(e.begin(0,9800,0)).toBe(true);
  const world=e.after(),s=world.edits.at(-1)!,data=s.skin!.patches[0];
  for(const patch of [[],data.slice(1),data.slice(0,-1),data+"A","!"+data.slice(1),"G"+data.slice(1),"A".repeat(117),[0,...data.slice(1)],[2,NaN,...data.slice(2)],[2,2**30,...data.slice(2)]]){
    expect(()=>normalize({...world,edits:[{...s,skin:{patches:[patch]}}]})).toThrow();
  }
  expect(()=>normalize({...world,edits:[{...s,along:[[0,1000,0]]}]})).toThrow();
});

it("replays the same skin at both chunk seams, before and after saving",()=>{
  const world=tunnel(700,lump(700)),e=editor(world);
  expect(e.begin(-8000,9300,0)).toBe(true);
  for(let x=-7200;x<=8000;x+=800)e.extend(x,x===0?10100:9300,0);
  const saved=normalize(JSON.parse(JSON.stringify(e.after())));
  expect(saved.edits.at(-1)!.skin!.patches.length).toBeGreaterThan(15);
  const g=fieldReader(saved);
  for(const cx of [-1,0])for(const cz of [-1,0]){
    const {values,origin,size}=chunkField(saved,{cx,cy:1,cz});
    for(let i=0;i<size;i+=2)for(let j=1;j<=10;j++)for(let k=0;k<size;k+=2){
      const x=(origin[0]+i)*250,y=(origin[1]+j)*250,z=(origin[2]+k)*250;
      expect(values[i+size*(j+size*k)]-g(x,y,z)).toBe(0);
    }
  }
});

it("fills a dent on the underside of an overhang without moving its upper face",()=>{
  const world=tunnel(1400,{id:2,op:"dig",radiusMm:400,pointsMm:[[0,12600,0]]});
  const e=editor(world);
  expect(e.begin(0,13000,0)).toBe(true);
  const g=fieldReader(e.after());
  expect(g(0,12900,0)).toBeLessThan(0);
  for(const x of grid){
    expect(g.top(x,0)).toBe(HILL);
    expect(g(x,8600,0)).toBe(fieldReader(world)(x,8600,0));
  }
});

it("reprojects a Level drag arriving above a tunnel using the actual hit heights",()=>{
  const world=tunnel(700,{id:2,op:"add",radiusMm:500,pointsMm:[[0,14000,0]],profile:{curve:"round",core:10,height:200,noise:0,scale:2000}});
  const e=editor(world);
  e.f.mode="add";
  e.f.profile.curve="level";
  e.f.radiusM=1;
  expect(e.begin(-16000,HILL,0)).toBe(true);
  expect(e.inside.stroke!.s.profile?.curve).toBe("level");
  for(let x=-15000;x<=0;x+=1000)e.extend(x,fieldReader(world).top(x,0),0);
  const next=e.after(),s=next.edits.at(-1)!;
  expect(s.skin!.patches).toHaveLength(s.pointsMm.length);
  expect(s.pointsMm.at(-1)![1]).toBe(fieldReader(world).top(0,0));
  expect(fieldReader(next).top(0,0)).toBeLessThan(fieldReader(world).top(0,0));
  expect(fieldReader(next)(0,13300,0)).toBe(fieldReader(world)(0,13300,0));
});

it("keeps the original floor brush until the surface writer is enabled",()=>{
  landscapeWriter.open=false;
  const wall=editor(tunnel(4000));
  expect(wall.begin(0,8000,1990)).toBe(false);
  expect(wall.say.mock.calls.flat().join()).toMatch(/not on walls/);
  const floor=editor(tunnel(4000,lump(4000)));
  expect(floor.begin(-3000,6000,0)).toBe(true);
  floor.extend(-1500,6000,0);
  const stored=floor.after().edits.at(-1)!;
  expect(stored.op).toBe("smooth");
  expect(stored.pointsMm).toHaveLength(2);
  expect(stored.skin).toBeUndefined();
  expect(stored.profile).toBeUndefined();
});

it("packs identical Smooth patches with column and point sampling on a cave floor, ceiling and roof",()=>{
  const r=tunnel(700,lump(700)),g=fieldReader(r);
  const profile={curve:"round" as const,core:40,height:900,noise:0,scale:2000};
  const s:Stroke={id:3,op:"smooth",strength:3,radiusMm:2500,pointsMm:[]};
  for(const y of [10100,13300,14000]){
    const p:[number,number,number]=[0,y,0];
    const patch=brushPatch(r,g,s,profile,p);
    expect(patchFace(patch!)).toBe(y===13300?-2:2);
    expect(patch).toEqual(brushPatch(r,(x,y,z)=>g(x,y,z),s,profile,p));
  }
});

it("warns before previewing near the save limit and refuses if even one contact cannot fit",()=>{
  const e=editor(tunnel(2000));
  const shown=(e.f as unknown as {displayed:{text?:string}}).displayed;
  shown.text="x".repeat(1024*1024-4096-800);
  expect(e.begin(0,8000,0)).toBe(true);
  expect(e.say).toHaveBeenCalledWith(expect.stringContaining("Near the save limit"));
  const full=editor(tunnel(2000));
  (full.f as unknown as {displayed:{text?:string}}).displayed.text="é".repeat((1024*1024-4096-100)/2);
  expect(full.begin(0,8000,0)).toBe(false);
  expect(full.inside.stroke).toBeNull();
  expect(full.say).toHaveBeenCalledWith(expect.stringContaining("save space"));
});
