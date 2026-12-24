import { expect, it } from "vitest";
import { Group, Scene } from "three";
import { Blockout } from "../src/blockout.js";
import { groundMaterial } from "../src/blockout.js";
import { Forge } from "../src/forge.js";
import { deletePiece } from "../src/delete-chosen.js";
import { applyEdit } from "../src/collaboration.js";
import { architecture, validateClearance } from "../src/voxel/architecture.js";
import { digs, dry } from "../src/voxel/cellars.js";
import { chunkField, foundationChunks, fieldAt, fieldReader, candidateChunks, keyOf } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { prepareCover } from "../src/region-cover.js";
import { connected, joined, rotate, translate } from "../src/voxel/frame.js";
import { resize } from "../src/voxel/joints.js";
import { newRecipe, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { addStair, dropStairs, ends, fit, goings, headroom, overlap, pierced, solve, stairHoles, stairPlans, stepsFor, subtract, type Stair } from "../src/voxel/stairs.js";
import { raise, roomAbove, roomBelow } from "../src/voxel/storeys.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 0, y: 4050, z: 0, w: 12000, d: 9000, h: 3000, thickness: 200, finish: "gray", ...more });
/** Two storeys whose floors lie `rise` apart, and stairs between them. */
const house = (rise = 3200, more: Partial<Stair> = {}, size: Partial<Block> = {}): Studio => {
  const lower = room({ h: rise - 200, ...size });
  return { ...studio(), blocks: [{ ...lower, id: 1 }, { ...lower, id: 2, y: lower.y + rise, h: 3000, closed: true }],
    stairs: [{ from: 1, to: 2, x: 2000, z: 6000, up: "+X", width: 1000, going: 270, ...more }] };
};
const kinds: [string, Partial<Stair>][] = [
  ["straight", {}],
  ["back right", { turn: "right", back: true, first: 9 }],
  ["back left", { turn: "left", back: true, first: 9 }],
  ["quarter left", { turn: "left", first: 9 }],
  ["quarter right", { turn: "right", first: 6, z: 2500 }],
  ["steep", { steep: true, width: 800, going: 150 }],
];
const built = (s: Studio) => { const b = new Blockout(new Scene(), new Group(), groundMaterial()); b.apply(layout(s)); return b; };
const recipe = (s: Studio, more: Partial<Recipe["terrain"]> = {}): Recipe => {
  const r = newRecipe(3);
  r.terrain = { ...r.terrain, heightMm: 0, ...more };
  return normalize({ ...r, studio: layout(s) });
};
/** Where one walks: the middle of the first flight, the landing and the second, half a metre before and after. */
function route(v: Stair, s: Studio) {
  const [a, b] = ends(s.blocks, [v])[0], p = solve(v, s.blocks[a], s.blocks[b]), mid = (r: { x: number; z: number; w: number; d: number }) => [(r.x + r.w / 2) / 1000, (r.z + r.d / 2) / 1000];
  const steps = p.parts.filter((q) => q.support).map(mid);
  // The first ramp begins half a metre before the first riser, so start further back.
  const foot = mid(p.foot), start = foot.map((q, i) => q + (q - steps[0][i]) * 0.35);
  return [start, ...steps, mid(p.head)];
}
/** Walks a line of places in small steps with the numbers the Forge moves a visitor by. */
function walk(b: Blockout, points: number[][], feet: number, head = 1.6, base = -Infinity) {
  let most = 0, least = Infinity;
  for (let k = 1; k < points.length; k++) {
    const [ax, az] = points[k - 1], [bx, bz] = points[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.02));
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, next = b.floor(x, z, feet + 0.501, base)!;
      if (!b.bodyClear(x, next, z, head)) throw Error("stopped at " + [x, z, next].map((q) => q.toFixed(2)));
      if (process.env.WALK && Math.abs(next - feet) > 0.045) console.log("bump", x.toFixed(2), z.toFixed(2), feet.toFixed(3), next.toFixed(3));
      most = Math.max(most, Math.abs(next - feet));
      feet = next;
      least = Math.min(least, feet);
    }
  }
  return { feet, most, least };
}

it("keeps every step in the sizes people build", () => {
  for (let rise = 2700; rise <= 6000; rise += 50) {
    const n = stepsFor(rise);
    expect(rise / n).toBeLessThanOrEqual(190);
    expect(rise / n).toBeGreaterThan(170);
  }
});

it("goes up and down every kind of stair without a bump, at several heights", () => {
  for (const [name, kind] of kinds) for (const rise of [2800, 3200, 3600, 4200]) {
    const n = stepsFor(rise, kind.steep), first = kind.turn ? Math.min(kind.first!, n - 4) : undefined;
    const s = house(rise, { ...kind, ...(first ? { first } : {}) }), v = s.stairs![0], b = built(s), way = route(v, s);
    const up = walk(b, way, s.blocks[0].y / 1000);
    expect(up.feet, name + rise).toBeCloseTo(s.blocks[1].y / 1000, 5);
    // Two centimetres on, never more than the slope of the steps: no riser is felt.
    expect(up.most, name + rise).toBeLessThan(kind.steep ? 0.06 : 0.05);
    const down = walk(b, [...way].reverse(), up.feet);
    expect(down.feet, name + rise).toBeCloseTo(s.blocks[0].y / 1000, 5);
    expect(down.most, name + rise).toBeLessThan(kind.steep ? 0.06 : 0.05);
  }
});

it("leaves two metres over one's head all the way, and never lets one fall in", () => {
  for (const [name, kind] of kinds) for (const rise of [2800, 3200, 4200]) {
    const n = stepsFor(rise, kind.steep), s = house(rise, { ...kind, ...(kind.turn ? { first: Math.min(kind.first!, n - 4) } : {}) }), v = s.stairs![0], b = built(s);
    // Blockout asks for 12 cm more than the height one gives it.
    const p = solve(v, s.blocks[0], s.blocks[1]);
    walk(b, route(v, s), 4.05, headroom / 1000 - 0.12);
    // Round the opening upstairs a guard, but where one arrives.
    const top = s.blocks[1].y / 1000, holes = p.holes;
    for (const h of holes) for (let k = 1; k < 40; k++) {
      const u = (h.x + (h.w * k) / 40) / 1000, w = (h.z + (h.d * k) / 40) / 1000;
      for (const [x, z] of [[u, h.z / 1000 - 0.02], [u, (h.z + h.d) / 1000 + 0.02], [h.x / 1000 - 0.02, w], [(h.x + h.w) / 1000 + 0.02, w]]) {
        const at = { x: x * 1000, z: z * 1000, w: 0, d: 0 };
        const inHead = at.x > p.head.x - 100 && at.x < p.head.x + p.head.w + 100 && at.z > p.head.z - 100 && at.z < p.head.z + p.head.d + 100;
        if (inHead || holes.some((o) => at.x >= o.x && at.x <= o.x + o.w && at.z >= o.z && at.z <= o.z + o.d)) continue;
        expect(b.clear(x, top, z, 1.6), name + rise + " " + x + " " + z).toBe(false);
      }
    }
  }
});

it("cuts exactly the opening out of the floor above, and out of a room's own ceiling", () => {
  const s = house(3600, {}, { h: 3000 });
  s.blocks[0].lid = 400;
  const holes = stairHoles(s.blocks, s.stairs), [plan] = stairPlans(s.blocks, s.stairs), area = (r: { w: number; d: number }) => r.w * r.d;
  const floor = pierced(architecture(s.blocks[1]), s.blocks[1], holes[1]).filter((p) => p.y + p.h === s.blocks[1].y);
  const lid = pierced(architecture(s.blocks[0]), s.blocks[0], holes[0]).filter((p) => p.y === s.blocks[0].y + s.blocks[0].h);
  const cut = 12000 * 9000 - plan.holes.reduce((n, h) => n + area(h), 0);
  for (const list of [floor, lid]) {
    expect(list.reduce((n, p) => n + area(p), 0)).toBe(cut);
    expect(list.some((p) => plan.holes.some((h) => overlap(p, h)))).toBe(false);
    expect(list.some((p, i) => list.some((q, j) => i < j && overlap(p, q)))).toBe(false);
  }
  expect(subtract({ x: 0, z: 0, w: 10, d: 10 }, [{ x: 0, z: 0, w: 10, d: 10 }])).toEqual([]);
});

it("works a stair out from two landings, says what is missing and offers the turn that fits", () => {
  const s = house(3200), go = (a: number[], b: number[]) => fit(s.blocks, 0, 1, { x: a[0], z: a[1] }, { x: b[0], z: b[1] });
  // 17 risers: 16 steps of 27 cm.
  expect(go([2000, 4500], [6320, 4500]).stair).toMatchObject({ x: 2000, up: "+X", going: 270 });
  // Further apart than the stair is long: it still arrives where one pointed.
  const far = go([2000, 4500], [8000, 4500]).stair!;
  expect(far).toMatchObject({ going: goings.max, x: 8000 - 16 * 300 });
  const turned = go([2000, 2500], [5500, 5500]).stair!;
  expect(turned).toMatchObject({ turn: "right" });
  expect(go([2000, 6500], [5500, 3500]).stair).toMatchObject({ turn: "left" });
  const short = go([2000, 4500], [4800, 4500]);
  expect(short.stair).toBeUndefined();
  expect(short.why).toBe("Needs 1.2 m more length.");
  expect(short.offer).toMatchObject({ back: true });
  expect(() => solve(short.offer!, s.blocks[0], s.blocks[1])).not.toThrow();
  const small = [room({ w: 3000, d: 3000, h: 3000 }), room({ w: 3000, d: 3000, y: 7250, closed: true })];
  const tight = fit(small, 0, 1, { x: 1500, z: 1200 }, { x: 1500, z: 2500 });
  expect(tight.why).toMatch(/^Needs .* more length/);
  expect(fit([small[0], room({ x: 9000, y: 7250 })], 0, 1, { x: 1500, z: 1500 }, { x: 10000, z: 1500 }).stair).toBeUndefined();
});

const eyes = (r: Recipe, b: Blockout, head = 1.6) => {
  const read = fieldReader(r);
  const f = Object.assign(Object.create(Forge.prototype), {
    view: { active: false }, blockout: b, recipe: () => r, sample: (_: Recipe, x: number, y: number, z: number) => read(x, y, z), reader: () => read,
    fx: { platform: (_x: number, _z: number, _s: number, y: number | null) => y, clear: () => true }, volumes: { clear: () => true }, displays: { clear: () => true },
    lastHead: { x: 0, y: head, z: 0 }, groundOffset: 0, exploring: false,
  });
  return f as Forge & { groundOffset: number };
};
/** The Forge's own question before every step, and the height it then stands at. */
function stride(f: Forge & { groundOffset: number }, points: number[][]) {
  let most = 0;
  for (let k = 1; k < points.length; k++) {
    const [ax, az] = points[k - 1], [bx, bz] = points[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.04));
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      if (!f.canStand(x, z)) throw Error("may not stand at " + [x, z, f.groundOffset].map((q) => q.toFixed(2)));
      const next = f.footing(f.recipe(), x, z, f.groundOffset + 1.2, f.groundOffset + 0.501)!;
      most = Math.max(most, Math.abs(next - f.groundOffset));
      f.groundOffset = next;
    }
  }
  return most;
}

it("keeps the ground, its mesh and its plants out of a lower level, under flat ground and in a hill", () => {
  for (const heightMm of [0, 6000]) for (const angle of [0, 3000]) {
    const bare = recipe(studio(), { heightMm });
    const top = fieldReader(bare).top(6000, 4500), y = Math.round(top / 50) * 50 + 50;
    // As the Room tool does on soil: the ground is graded to the house.
    const upper = room({ x: 0, z: 0, y, windows: true, blend: 1500, ...(angle ? { frame: { angle, x: 6000, z: 4500 } } : {}) });
    const made = roomBelow(layout({ ...studio(), blocks: [upper] }), 0);
    expect(made.words).toBe("Room and stairs added");
    const r = recipe(made.next, { heightMm }), cellar = r.studio!.blocks[1], read = fieldReader(r);
    expect([cellar.dug, cellar.closed, cellar.lid]).toEqual([true, true, 400]);
    const turn = (x: number, z: number) => {
      const a = (angle * Math.PI) / 18000, c = Math.cos(a), t = Math.sin(a);
      return [Math.round(6000 + c * (x - 6000) - t * (z - 4500)), Math.round(4500 + t * (x - 6000) + c * (z - 4500))];
    };
    const back = (x: number, z: number) => {
      const a = (-angle * Math.PI) / 18000, c = Math.cos(a), t = Math.sin(a);
      return [6000 + c * (x - 6000) - t * (z - 4500), 4500 + t * (x - 6000) + c * (z - 4500)];
    };
    // Earth where the room is now, air there afterwards, and the ground elsewhere as it was.
    const [mx, mz] = turn(6000, 4500);
    expect(fieldAt(bare, mx, cellar.y + 1500, mz)).toBeLessThan(0);
    for (let x = 200; x <= 11800; x += 400) for (let z = 200; z <= 8800; z += 400) for (let h = 0; h <= 3000; h += 500) {
      const [u, w] = turn(x, z);
      expect(read(u, cellar.y + h, w)).toBeGreaterThan(0);
      expect(fieldAt(r, u, cellar.y + h, w)).toBe(read(u, cellar.y + h, w));
    }
    for (const [x, z] of [[-1500, 4500], [6000, -1500], [13500, 4500]]) for (const h of [500, 1500]) {
      const [u, w] = turn(x, z);
      expect(read(u, cellar.y + h, w)).toBeLessThan(0);
      expect(read.top(u, w)).toBe(fieldReader(bare).top(u, w));
    }
    // The drawn ground: no corner of it inside the walls, and none of it changed out of doors.
    const inside = (px: number, py: number, pz: number) => {
      const a = (-angle * Math.PI) / 18000, c = Math.cos(a), t = Math.sin(a), dx = px * 1000 - 6000, dz = pz * 1000 - 4500;
      const x = 6000 + c * dx - t * dz, z = 4500 + t * dx + c * dz, h = py * 1000 - cellar.y;
      return x > 201 && x < 11799 && z > 201 && z < 8799 && h > 1 && h < 2999;
    };
    let seen = 0;
    for (const c of candidateChunks(r)) {
      const f = chunkField(r, c);
      if (!f.crosses) continue;
      const { positions: p } = meshChunk(f, 250, false, r.boundsMm);
      for (let i = 0; i < p.length; i += 3) { seen++; if (inside(p[i], p[i + 1], p[i + 2])) throw Error(keyOf(c) + " comes into the room at " + [p[i], p[i + 1], p[i + 2]]); }
    }
    expect(seen).toBeGreaterThan(1000);
    // An edit makes only the chunks anew that `digs` names, so no other may differ.
    const named = new Set(foundationChunks(r, digs(r)).map(keyOf)), before = normalize({ ...r, studio: layout({ ...r.studio!, blocks: r.studio!.blocks.map(({ dug, ...b }) => b) }) });
    for (const c of candidateChunks(r)) if (!named.has(keyOf(c))) expect(chunkField(r, c).values).toEqual(chunkField(before, c).values);
    // No plant stands in the house or under it.
    const planted = prepareCover(normalize({ ...r, studio: layout({ ...r.studio!, marks: [{ kind: "forest", radius: 12000, points: [[6000, 4500, 100]] }] }) })).plants;
    expect(planted.length).toBeGreaterThan(10);
    for (const p of planted) { const [x, z] = back(p.x, p.z); expect(x > 0 && x < 12000 && z > 0 && z < 9000).toBe(false); }
    // One walks down and up again by the Forge's own rules.
    const b = built(r.studio!), f = eyes(r, b), v = r.studio!.stairs![0], down = route(v, r.studio!).reverse().map(([x, z]) => turn(x * 1000, z * 1000).map((q) => q / 1000));
    f.groundOffset = r.studio!.blocks[0].y / 1000;
    expect(stride(f, down)).toBeLessThan(0.12);
    expect(f.groundOffset).toBeCloseTo(cellar.y / 1000, 3);
    expect(stride(f, [...down].reverse())).toBeLessThan(0.12);
    expect(f.groundOffset).toBeCloseTo(r.studio!.blocks[0].y / 1000, 3);
    expect(b.dug(mx / 1000, cellar.y / 1000 + 1, mz / 1000)).toBe(true);
    expect(b.dug(mx / 1000, y / 1000 + 1, mz / 1000)).toBe(false);
    expect(dry(digs(r), mx, cellar.y + 3500, mz)).toBe(false);
  }
});

it("saves and opens the same, and leaves worlds without storeys as they were", () => {
  const plainWorld = recipe({ ...studio(), blocks: [room()] });
  expect(plainWorld.format).toBeUndefined();
  const saved = recipeText(plainWorld);
  expect(recipeText(normalize(JSON.parse(saved)))).toBe(saved);
  expect(saved).not.toMatch(/stairs|closed|dug|lid/);
  for (const [, kind] of kinds) {
    const r = recipe(house(3200, kind)), text = recipeText(r), again = normalize(JSON.parse(text));
    expect(r.format).toBe(24);
    expect(recipeText(again)).toBe(text);
    expect(again.studio!.stairs).toEqual(r.studio!.stairs);
  }
  for (const flag of [{ closed: true as const }, { dug: true as const }, { lid: 300 }]) expect(recipe({ ...studio(), blocks: [room(flag)] }).format).toBe(24);
  const bad = (v: object) => () => layout({ ...house(), stairs: [{ ...house().stairs![0], ...v }] });
  for (const v of [{ from: 7 }, { width: 700 }, { going: 200 }, { up: "+Y" }, { extra: 1 }, { back: true }, { turn: "left" }, { x: 1.5 }, { from: 2, to: 1 }]) expect(bad(v)).toThrow();
});

it("takes a room's stairs with it, and one step back brings all of it again", () => {
  const s = layout({ ...house(), blocks: [room({ x: 20000 }), ...house().blocks], stairs: house().stairs }), before = JSON.stringify(s);
  const without = structuredClone(s);
  deletePiece(without, 0);
  // The numbers stay with their rooms, whatever their place in the list.
  expect(without.stairs).toEqual(s.stairs);
  expect(ends(without.blocks, without.stairs)).toEqual([[0, 1]]);
  for (const i of [1, 2]) {
    const next = structuredClone(s);
    deletePiece(next, i);
    expect(layout(next).stairs).toBeUndefined();
    // And go when no stair needs them.
    expect(next.blocks.some((b) => b.id)).toBe(false);
    expect(normalize({ ...newRecipe(3), studio: layout(next) }).format).toBe(i === 1 ? 24 : undefined);
  }
  // The Forge keeps the whole studio of before for Undo, and nothing here writes into it.
  expect(JSON.stringify(s)).toBe(before);
  expect(JSON.stringify(layout(JSON.parse(before)))).toBe(before);
});

it("goes along when a room is moved, turned, pulled or made higher, or says why not", () => {
  const start = () => layout(house());
  const moved = start();
  translate(moved, 1, 1500, -700);
  expect(moved.stairs![0]).toMatchObject({ x: 3500, z: 5300 });
  expect(moved.blocks.map((b) => b.x)).toEqual([1500, 1500]);
  layout(moved);
  const turned = start();
  rotate(turned, 0, 4500);
  layout(turned);
  const higher = start();
  resize(higher, 0, { ...higher.blocks[0], h: 3600 });
  expect(higher.blocks[1].y).toBe(start().blocks[1].y + 600);
  expect(solve(layout(higher).stairs![0], higher.blocks[0], higher.blocks[1]).risers).toBe(20);
  const wider = start();
  resize(wider, 0, { ...wider.blocks[0], w: 14000 });
  layout(wider);
  const narrow = start();
  expect(() => resize(narrow, 0, { ...narrow.blocks[0], w: 6000 })).toThrow(/^Needs .* more length/);
  const lifted = start();
  lifted.blocks[1] = { ...lifted.blocks[1], y: lifted.blocks[1].y + 1000 };
  expect(() => layout(lifted)).toThrow(/floats 1 m/);
  // A cellar gets deeper. The house on it stays.
  const cellar = layout(roomBelow(layout({ ...studio(), blocks: [room()] }), 0).next), floor = cellar.blocks[1].y;
  resize(cellar, 1, { ...cellar.blocks[1], h: 3500 });
  expect([cellar.blocks[0].y, cellar.blocks[1].y]).toEqual([4050, floor - 500]);
  layout(cellar);
});

it("raises a whole building at once, and leaves its foundation's foot where it was", () => {
  const lower = room({ x: 0, z: 0, base: 1000 }), s = roomAbove(layout({ ...studio(), blocks: [lower, room({ x: 20000, z: 0 })] }), 0).next;
  const ys = s.blocks.map((b) => b.y), next = structuredClone(s);
  raise(next, connected(next, 0), 400);
  expect(next.blocks.map((b, i) => b.y - ys[i])).toEqual([400, 0, 400]);
  expect(next.blocks[0].base).toBe(1400);
  expect(layout(next).stairs).toEqual(s.stairs);
  raise(next, connected(next, 0), -1400);
  expect(next.blocks[0]).not.toHaveProperty("base");
  expect([joined(s, 0), joined(s, 1), joined(s, 2)]).toEqual([true, false, true]);
});

it("adds storeys above and below, with the roof on top and doors kept free", () => {
  const s = layout({ ...studio(), blocks: [room({ roof: true, windows: true, trim: true, profile: "timber" })] });
  const one = roomAbove(s, 0), two = roomAbove(layout(one.next), one.index), all = roomBelow(layout(two.next), 0);
  expect([one.words, two.words, all.words]).toEqual(Array(3).fill("Room and stairs added"));
  const done = layout(all.next);
  validateClearance(done);
  expect(done.blocks.map((b) => !!b.roof)).toEqual([false, false, true, false]);
  expect(done.stairs).toHaveLength(3);
  expect(() => roomAbove(done, 0)).toThrow(/stands there already/);
  expect(() => roomBelow(done, 0)).toThrow(/stands there already/);
  const b = built(done);
  for (const v of done.stairs!) walk(b, route(v, done), done.blocks[ends(done.blocks, [v])[0][0]].y / 1000);
  // A stair before the door.
  const shut = house(3200, { up: "+X", x: 3000, z: 8200 });
  expect(() => validateClearance(layout(shut))).toThrow(/doors free/);
  expect(() => layout({ ...house(), stairs: [house().stairs![0], { ...house().stairs![0], z: 5500 }] })).toThrow(/each other/);
});

it("goes to others who build along, as a list of its own", () => {
  const r = recipe({ ...studio(), blocks: house().blocks }), next = applyEdit(r, { patch: [["stairs", 0, 0, house().stairs]] } as never);
  expect(next.studio!.stairs).toEqual(layout(house()).stairs);
  expect(applyEdit(next, { patch: [["stairs", 0, 1, []]] } as never).studio!.stairs).toBeUndefined();
});

it("numbers a room only once, and leaves the number of a fastened piece alone", () => {
  const s = layout({ ...studio(), blocks: [room({ y: 4050 }), room({ y: 7250, closed: true }), room({ y: 10450, closed: true, id: 1 })] });
  const flight = { x: 2000, z: 6000, up: "+X" as const, width: 1000, going: 270 };
  const one = addStair(s, 0, 1, flight), two = addStair(one, 1, 2, { ...flight, x: 7000, z: 2500, up: "-X" });
  expect(two.blocks.map((b) => b.id)).toEqual([2, 3, 1]);
  expect(two.stairs!.map((v) => [v.from, v.to])).toEqual([[2, 3], [3, 1]]);
  const hung = { ...two, models: [{ hash: "x", model: {}, poses: [{ fix: { to: 1 } }] }] } as unknown as Studio;
  dropStairs(hung, () => true);
  expect(hung.blocks.map((b) => b.id)).toEqual([undefined, undefined, 1]);
  expect(() => layout({ ...two, blocks: two.blocks.map((b) => ({ ...b, id: 1 })) })).toThrow(/same number/);
  expect(() => layout({ ...two, blocks: two.blocks.slice(1) })).toThrow(/lost its room/);
});

it("counts what a stair costs", () => {
  const cost = kinds.map(([name, kind]) => {
    const s = layout(house(3200, kind)), [p] = stairPlans(s.blocks, s.stairs);
    const floor = pierced(architecture(s.blocks[1]), s.blocks[1], stairHoles(s.blocks, s.stairs)[1]).length - architecture(s.blocks[1]).length;
    expect(p.parts.length + floor).toBeLessThanOrEqual(60);
    return name + ": " + p.parts.length + " boxes and " + floor + " more in the floor, " + (p.parts.length + floor) * 12 + " triangles, " + JSON.stringify(s.stairs![0]).length + " bytes";
  });
  if (process.env.COST) console.log(cost.join("\n"));
  const full = layout({ ...house(), blocks: [...house().blocks, ...Array.from({ length: 253 }, (_, i) => room({ type: "floor", x: 20000, z: i * 100, w: 100, d: 100, h: 100 }))] });
  expect(() => layout({ ...full, blocks: [...full.blocks, full.blocks[2]] })).toThrow(/stairs counted/);
});
