import { afterEach, beforeEach, expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Crags } from "../src/crags.js";
import { DRY, Landscape } from "../src/landscape.js";
import { highWater, openBanks } from "../src/new-kinds.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { FORMAT, formatNeeded, normalize, recipeText, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { settleWater } from "../src/water-lay.js";
import { paintedLevel } from "../src/water-level.js";
import { canMend, mended, releveled } from "../src/water-mend.js";

// Every kind of water, drawn by hand into every other, at every height and on every size of map. What must hold is written
// once, as rules, and each case is measured on the ground and the water the Forge itself draws. All lengths in metres.
type Line = [number, number][];
type Kind = "pond by outline" | "pond by brush" | "river" | "layered stream";
type Into = "nothing" | "pond" | "lake" | "river" | "sea";
const SEA = 2, DEPTH = 0.7;

class World {
  r: Recipe; plan!: Landscape; read!: ReturnType<typeof fieldReader>;
  constructor(half: number, base: number, o: { sea?: number; edits?: unknown[]; marks?: Mark[] } = {}) {
    // A tall map has coarse landscape strokes. This one changes nothing.
    const tall = half > 32, flat = { id: 1, op: "add", radiusMm: 16000, pointsMm: [[-half * 1000 + 20000, Math.round(base * 1000), -half * 1000 + 20000]], profile: { curve: "round", core: 0, height: 10, noise: 0, scale: 8000, pitchMm: 1000 } };
    const edits = [...(tall ? [flat] : []), ...(o.edits ?? [])].map((s, i) => ({ ...(s as object), id: i + 1 }));
    this.r = normalize({ seed: 4, boundsMm: tall ? [-half * 1000, -128000, -half * 1000, half * 1000, 384000, half * 1000] : undefined, terrain: { baseMm: Math.round(base * 1000), heightMm: 0 }, edits,
      studio: { ...studio(), ...(o.sea === undefined ? {} : { sea: o.sea * 1000 }), ...(o.marks ? { marks: o.marks } : {}) } });
    this.look();
  }
  look() {
    this.plan = new Landscape(this.r.boundsMm[3] / 125);
    this.plan.compile({ ...adjustedStudio(this.r)!, plants: [] }, [], () => true);
    this.read = fieldReader(this.r);
  }
  top = (x: number, z: number) => this.read.top(Math.round(x * 1000), Math.round(z * 1000)) / 1000;
  level = (x: number, z: number) => { const y = this.plan.level(Math.round(x * 1000), Math.round(z * 1000)); return y === DRY ? -Infinity : y / 1000; };
  wet = (x: number, z: number) => this.level(x, z) > this.top(x, z);
  draw(kind: Kind, line: Line, radius: number) {
    const b = new Blockout(new Scene(), new Group(), groundMaterial());
    b.halfExtent = this.r.boundsMm[3]; b.maxHeightM = this.r.boundsMm[4] / 1000;
    b.soil = b.bed = (x, z) => this.read.top(x, z);
    b.apply(this.r.studio!);
    (b as unknown as { plan: Landscape }).plan = this.plan;
    b.tool = "land"; b.layer = kind.startsWith("pond") ? "pond" : "river"; b.riverMode = kind === "layered stream" ? "layer" : "channel";
    b.enclosePond = kind === "pond by outline"; b.landRadius = radius * 1000; b.waterDepth = DEPTH * 1000;
    const at = ([x, z]: [number, number]) => new Vector3(x, this.top(x, z), z);
    b.begin(at(line[0]!)); for (const p of line.slice(1)) b.move(at(p));
    this.r = normalize({ ...this.r, format: undefined, studio: b.finishDrag(this.r.edits.at(-1)?.id ?? 0) });
    this.look();
    return this;
  }
  dig(x: number, z: number, radius: number, height: number) {
    const s: Stroke = { id: (this.r.edits.at(-1)?.id ?? 0) + 1, op: "dig", joins: true, radiusMm: radius * 1000, pointsMm: [[Math.round(x * 1000), Math.round(this.top(x, z) * 1000), Math.round(z * 1000)]], profile: { curve: "round", core: 20, height: height * 1000, noise: 0, scale: 8000 } };
    this.r = normalize({ ...this.r, format: undefined, edits: [...this.r.edits, s] });
    this.look();
  }
  get last() { return this.r.studio!.marks!.at(-1)!; }
}
const ring = (x: number, z: number, r: number): Line => Array.from({ length: 23 }, (_, i) => [x + r * Math.cos(i * Math.PI / 12), z + r * Math.sin(i * Math.PI / 12)]);
const along = (a: number, b: number, n = 14): Line => Array.from({ length: n + 1 }, (_, i) => [a + (b - a) * i / n, 0]);
/** The land falls to a seabed west of x = 0. */
const coast = (base: number, floor: number) => Array.from({ length: Math.ceil((base - floor) / 1.5) }, (_, i) => ({ op: "dig", radiusMm: 16000, pointsMm: [[-16000, Math.round((base - i * 1.5) * 1000), -30000], [-16000, Math.round((base - i * 1.5) * 1000), 30000]], profile: { curve: "round", core: 40, height: 1500, noise: 0, scale: 8000 } }));
/** A hillside that falls to the west. */
const hill = (slope: number) => [{ op: "add", radiusMm: 64000, pointsMm: [[48000, 4000, 0]], profile: { curve: "linear", core: 0, height: Math.round(64000 * slope), noise: 0, scale: 8000, pitchMm: 1000 } }];

/** One look at everything within `far` metres: ground and water on a half-metre grid, off the cells' own borders. */
function look(w: World, far = 22, step = 0.5) {
  const all = new Map<string, { x: number; z: number; top: number; level: number }>();
  for (let x = -far + .1; x <= far; x += step) for (let z = -far + .1; z <= far; z += step) all.set(x.toFixed(1) + "," + z.toFixed(1), { x, z, top: w.top(x, z), level: w.level(x, z) });
  return all;
}
type Look = ReturnType<typeof look>;
const each = (a: Look, b: Look, bad: (p: { x: number; z: number; top: number; level: number }, q: { top: number; level: number }) => string | false | undefined) => {
  const out: string[] = [];
  for (const [k, p] of a) { const why = bad(p, b.get(k)!); if (why) out.push(`${k}: ${why}`); }
  return out.slice(0, 4);
};
const m = (v: number) => v.toFixed(2);
/** The lowest and highest level that the last stroke says of itself. */
const levels = (w: World) => { const y = w.last.points.map((p) => p[2] / 1000); return [Math.min(...y), Math.max(...y)] as const; };

const rules = {
  /** A pond lies at the ground where it was drawn, or at the water it touches. */
  level(w: World, was: World, line: Line) {
    const low = Math.min(...line.map(([x, z]) => was.wet(x, z) ? was.level(x, z) : was.top(x, z) - .065));
    return Math.abs(levels(w)[0] - low) < .12 ? [] : [`lies at ${m(levels(w)[0])}, the ground at ${m(low)}`];
  },
  /** No ground is lowered further than the water's own depth. */
  depth: (a: Look, b: Look, w: World) => each(a, b, (p, q) => q.top < p.top - .05 && q.top < levels(w)[0] - (w.last.depth ?? 350) / 1000 - .1 && `dug from ${m(p.top)} to ${m(q.top)}`),
  /** No ground is raised where water already stood. */
  dam: (a: Look, b: Look) => each(a, b, (p, q) => p.level > p.top + .1 && q.top > p.top + .1 && `raised from ${m(p.top)} to ${m(q.top)} in water at ${m(p.level)}`),
  /** One can go by boat from one water to the other. */
  seam(w: World, from: number, to: number) {
    const out: string[] = [];
    for (let x = Math.min(from, to); x <= Math.max(from, to); x += .25) if (!w.wet(x + .05, .05)) out.push(`dry at ${m(x)}: ground ${m(w.top(x + .05, .05))}, water ${m(w.level(x + .05, .05))}`);
    return out.slice(0, 4);
  },
  /** Where two still waters of one level meet, there is no step. */
  step(w: World, from: number, to: number) {
    const out: string[] = [];
    for (let x = Math.min(from, to); x < Math.max(from, to); x += .25) { const d = Math.abs(w.level(x + .05, .05) - w.level(x + .3, .05)); if (d > .06) out.push(`a step of ${m(d)} at ${m(x)}`); }
    return out.slice(0, 4);
  },
  /** Water never stands over its bank: beside its last cell the ground reaches its level. */
  bank(b: Look, w: World) {
    const out: string[] = [];
    for (const { x, z, level } of b.values()) {
      if (level === -Infinity) continue;
      for (const [u, v] of [[.25, 0], [-.25, 0], [0, .25], [0, -.25]] as const) {
        if (w.level(x + u, z + v) !== -Infinity) continue;
        // The corner of the two cells: the water's sheet ends there.
        const X = u ? Math.round((x + u / 2) * 4) / 4 : Math.floor(x * 4) / 4, Z = v ? Math.round((z + v / 2) * 4) / 4 : Math.floor(z * 4) / 4;
        if (w.top(X, Z) < level - .03) out.push(`${m(x)},${m(z)}: water at ${m(level)} over a bank at ${m(w.top(X, Z))}`);
      }
    }
    return out.slice(0, 4);
  },
  /** Beyond its reach the map is what it was, to the millimetre. */
  reach(a: Look, b: Look, w: World, far: number) {
    const near = (x: number, z: number) => w.last.points.some(([u, v], i) => {
      const [c, d] = w.last.points[Math.max(0, i - 1)]!, e = u - c, f = v - d, t = Math.max(0, Math.min(1, ((x * 1000 - c) * e + (z * 1000 - d) * f) / (e * e + f * f || 1)));
      return Math.hypot(x * 1000 - c - t * e, z * 1000 - d - t * f) < w.last.radius * 3 + far * 1000;
    });
    return each(a, b, (p, q) => (p.top !== q.top || p.level !== q.level) && !near(p.x, p.z) && `changed from ${m(p.top)}/${m(p.level)} to ${m(q.top)}/${m(q.level)}`);
  },
};

beforeEach(() => { highWater.open = openBanks.open = true; });
afterEach(() => { highWater.open = openBanks.open = true; });

const partner = (into: Into, y: number): Mark[] => into === "pond" ? [{ kind: "pond", natural: true, after: 1, radius: 4000, depth: 900, points: [[-6000, 0, y]] }]
  : into === "lake" ? [{ kind: "pond", natural: true, after: 1, radius: 9000, depth: 1200, points: [[-11000, -6000, y], [-11000, 6000, y]] }]
  : into === "river" ? [{ kind: "river", joins: true, natural: true, after: 1, radius: 2500, depth: 700, points: Array.from({ length: 9 }, (_, i) => [-5000, -20000 + 5000 * i, y]) }] : [];

const kinds: Kind[] = ["pond by outline", "pond by brush", "river", "layered stream"], places: Into[] = ["nothing", "pond", "lake", "river", "sea"];
const table: [Kind, Into, number, number][] = [];
for (const kind of kinds) {
  for (const into of places) for (const [half, h] of into === "sea" ? [[32, 3], [32, 6], [160, 10]] : [[32, 3], [32, 20], [160, 23], [160, 60]]) table.push([kind, into, h!, half!]);
  for (const [half, h] of [[160, 30], [320, 110], [160, 370]]) table.push([kind, "lake", h!, half!]);
}
it.each(table)("a %s into %s, on ground at %d m, on a map of twice %d m", (kind, into, h, half) => {
  const sea = into === "sea", w = new World(half, h, sea ? { sea: SEA, edits: coast(h, -2) } : { marks: partner(into, Math.round(h * 1000) - 65) });
  const was = new World(half, h, sea ? { sea: SEA, edits: coast(h, -2) } : { marks: partner(into, Math.round(h * 1000) - 65) }), a = look(was);
  const layered = kind === "layered stream", pond = kind.startsWith("pond"), end = into === "nothing" ? 2 : sea ? -13 : -5.5;
  const line = kind === "pond by outline" ? ring(1, 0, 7) : along(14, end);
  w.draw(kind, line, kind === "pond by outline" ? 1.5 : pond ? 3 : 2);
  const b = look(w);
  expect(rules.dam(a, b), "no dam").toEqual([]);
  expect(rules.reach(a, b, w, 4 + (w.last.bank ?? 0) / 1000), "untouched further out").toEqual([]);
  // A ribbon lies over the ground and never digs.
  if (layered) return expect(each(a, b, (p, q) => p.top !== q.top && "ground moved")).toEqual([]);
  expect(rules.depth(a, b, w), "no deeper than its depth").toEqual([]);
  expect(rules.bank(b, w), "below its bank").toEqual([]);
  if (pond && (kind === "pond by outline" || !sea)) expect(rules.level(w, was, line), "at the ground").toEqual([]);
  if (pond && sea) expect(levels(w)).toEqual([SEA, SEA]);
  const joint: [number, number] = into === "nothing" ? [2, 3] : [sea ? -12 : -5, pond ? 4 : 10];
  expect(rules.seam(w, ...joint), "no dry seam").toEqual([]);
  if (pond && into !== "river") expect(rules.step(w, ...joint), "no step").toEqual([]);
  if (into === "nothing" || h === 20 || h === 3) return;
  // Somebody digs where the two meet.
  w.dig(sea ? -2 : -1.5, .5, 2.5, .5);
  expect(rules.seam(w, ...joint), "no dry seam after digging").toEqual([]);
  expect(rules.bank(look(w), w), "below its bank after digging").toEqual([]);
  if (!pond) return;
  // And right at the shore, half of it on land.
  w.dig(1, w.last.enclosed ? 9 : 3.5, 2.5, 1);
  expect(rules.bank(look(w), w), "below its bank after digging at the shore").toEqual([]);
});

it("draws a river that stops just short of lower water on into it, and leaves one further off alone", () => {
  const near = new World(32, 6, { sea: SEA, edits: coast(6, -2) }).draw("river", along(16, 0), 2);
  expect(near.last.points.at(-1)![2]).toBeLessThan(SEA * 1000);
  expect(near.wet(-3, .1)).toBe(true);
  expect(rules.seam(near, -6, 12)).toEqual([]);
  const far = new World(32, 6, { sea: SEA, edits: coast(6, -2) }).draw("river", along(24, 11), 2);
  expect(far.last.points.at(-1)![2]).toBeGreaterThan(5000);
});

it.each([[true, 3], [false, 3], [true, -1], [false, -1]])("lets a river come down where a pond opens its mouth to the sea, with the new marks: %s, for a river that ends at %d m", (open, end) => {
  highWater.open = openBanks.open = open;
  const w = new World(32, 6, { sea: SEA, edits: coast(6, -2) }).draw("river", along(16, end), 2), upstream = w.r.studio!.marks![0]!.points.slice(0, 5);
  const was = look(w);
  w.draw("pond by brush", along(5, -12), 4);
  const now = look(w), river = w.r.studio!.marks![0]!;
  expect(river.points.slice(0, 5)).toEqual(upstream);
  expect(river.points.at(-1)![2]).toBeLessThanOrEqual(SEA * 1000);
  expect(rules.seam(w, -16, 14)).toEqual([]);
  // Nowhere does water hang in the air: over the pond it is the sea's, but for the fall at its edge.
  expect(each(now, now, (p) => p.x < 6 && Math.abs(p.z) < 3 && p.level > SEA + .05 && `water at ${m(p.level)} over ground at ${m(p.top)}`)).toEqual([]);
  // Beside the pond no wall stands over the sea.
  expect(each(was, now, (p, q) => p.level > p.top + .1 && q.top > p.level && `a wall to ${m(q.top)} in water at ${m(p.level)}`)).toEqual([]);
});

it("keeps a pond behind the beach a pond, at its own level, with its bank whole", () => {
  const world = () => new World(32, 6, { sea: SEA, edits: coast(6, -2) }), was = world(), a = look(was), w = world().draw("pond by outline", ring(9, 0, 5), 1.5), b = look(w);
  expect(levels(w)[0]).toBeGreaterThan(5);
  expect(w.last.joins).toBeUndefined();
  expect([...rules.dam(a, b), ...rules.bank(b, w)]).toEqual([]);
});

it.each([[.5, 5], [.5, 9], [.9, 5]])("slopes up into a hillside of %d instead of standing under a wall, for a pond of %d m", (slope, r) => {
  const world = () => new World(160, 40, { edits: hill(slope) }), was = world(), w = world().draw("pond by outline", ring(0, 0, r), 1.5);
  const low = Math.min(...ring(0, 0, r).map(([x, z]) => was.top(x, z)));
  expect(levels(w)[0]).toBeGreaterThan(low - .5);
  expect(levels(w)[0]).toBeLessThan(low + 1.5);
  let wall = 0;
  for (let x = r - 1; x < r + 26; x += .25) wall = Math.max(wall, (w.top(x + .25, 0) - w.top(x, 0)) / .25);
  expect(wall).toBeLessThan(3);
  expect(rules.bank(look(w), w)).toEqual([]);
});

it("refuses water it can't write yet, in plain words, and digs nothing", () => {
  highWater.open = openBanks.open = false;
  for (const kind of kinds) {
    const w = new World(160, 60), before = recipeText(w.r);
    expect(() => w.draw(kind, kind === "pond by outline" ? ring(0, 0, 6) : along(8, -8), 2), kind).toThrow("The ground is too high here. For now, ponds and rivers work up to 24 m.");
    expect(recipeText(w.r)).toBe(before);
  }
  const low = new World(160, 23).draw("pond by outline", ring(0, 0, 6), 1.5);
  expect([levels(low)[0], (low.r.format ?? 0) < 49]).toEqual([22.935, true]);
});

it("writes nothing new while the switches are closed, and never a level above the water it touches", () => {
  highWater.open = openBanks.open = false;
  for (const kind of ["pond by outline", "pond by brush"] as const) {
    const w = new World(32, 6, { sea: SEA, edits: coast(6, -2) }).draw(kind, kind === "pond by outline" ? ring(-4, 0, 7) : along(6, -13), 3);
    expect([levels(w)[1], w.last.joins, w.last.bank, (w.r.format ?? 0) < 49]).toEqual([SEA - .26, undefined, undefined, true]);
    // The rim it still has stays under the sea.
    const was = new World(32, 6, { sea: SEA, edits: coast(6, -2) });
    expect(each(look(was), look(w), (p, q) => p.level > p.top + .1 && q.top > SEA && `a wall to ${m(q.top)}`)).toEqual([]);
  }
});

it("reads high water while the switches are closed, says format 49, and keeps every byte of a world without it", () => {
  highWater.open = openBanks.open = false;
  const high = new World(160, 60, { marks: [{ kind: "pond", natural: true, after: 1, radius: 4000, depth: 900, points: [[0, 0, 59935]] }] });
  expect(high.r.format).toBe(49);
  expect(high.level(0, 0)).toBe(59.935);
  expect(high.top(.1, .1)).toBeCloseTo(59.035, 2);
  expect(recipeText(JSON.parse(recipeText(high.r)))).toBe(recipeText(high.r));
  for (const format of [48, FORMAT + 1]) expect(() => normalize({ seed: 4, format })).toThrow(/needs a newer Forge/);
  // The two marks for "nothing" in the rasters are heights up there. Neither may tear a hole.
  for (const y of [32767, 32768, -32768, -32767]) {
    const w = new World(160, y / 1000 + .065, { marks: [{ kind: "pond", natural: true, after: 1, radius: 4000, depth: 900, points: [[0, 0, y]] }] });
    expect(Math.abs(w.level(0, 0) - y / 1000)).toBeLessThan(.002);
    expect(rules.bank(look(w, 8), w)).toEqual([]);
  }
  // A miniature with such water says so outside as well, also in a world whose own pieces ask for less.
  const blocks = [{ look: { pattern: "brick" } }] as unknown as NonNullable<Recipe["studio"]>["blocks"];
  for (const own of [[], blocks]) expect(formatNeeded({ ...studio(), blocks: own, backdrop: { source: high.r } as never })).toBe(49);
  const old = new World(160, 10, { marks: [{ kind: "pond", natural: true, after: 1, radius: 4000, depth: 900, points: [[0, 0, 9935]] }] });
  expect(old.r.format).toBe(5);
  expect([...old.plan.channels.values()].every((p) => p.levels instanceof Int16Array)).toBe(true);
});

/** A coast on a tall map: west of x = 0 the seabed goes down to `floor` within 2.4 m, or within 7.2 m for a wide one. */
const deepSea = (sea = 0, floor = -12, base = 3, wide = false) => { const r = wide ? 48000 : 16000; return new World(160, base, { sea, edits: [
  { op: "dig", radiusMm: r, pointsMm: [[-r, base * 1000, -30000], [-r, base * 1000, 30000]], profile: { curve: "linear", core: 85, height: Math.round((base - floor) * 1000), noise: 0, scale: 8000, pitchMm: 1000 } }] }); };

it.each([[false, "out over the deep"], [false, "to just short of the shore"], [true, "out over the deep"], [true, "to just short of the shore"]])("lets a river into a sea that is 12 m deep: with high water %s, drawn %s", (open, how) => {
  highWater.open = openBanks.open = open;
  for (const wide of [true, false]) {
    const was = deepSea(0, -12, 3, wide), a = look(was), w = deepSea(0, -12, 3, wide).draw("river", along(16, how.startsWith("out") ? -13 : 1), 2), b = look(w);
    expect(was.top(-14, 0)).toBeLessThan(-11);
    expect([(w.r.format ?? 0) < 49, w.last.points.every((p) => p[2] >= (open ? -128000 : -8000))]).toEqual([!open || w.last.joins !== 2, true]);
    expect(rules.seam(w, -8, 14)).toEqual([]);
    // It is the same river on land, whatever lies out there, and it runs on only as far as it is seen.
    if (!how.startsWith("out")) expect(w.last.points.filter((p) => p[2] <= (open ? -12000 : -8000)).length).toBeLessThan(2);
    // No wall stands in the sea (the bank at its mouth is a hand high, as ever), and with the new marks no ground is raised there at all.
    expect(each(a, b, (p, q) => p.level > p.top + .1 && q.top > p.top + .1 && q.top > (open ? -Infinity : .35) && `raised from ${m(p.top)} to ${m(q.top)}`)).toEqual([]);
  }
});

it("refuses only a river whose own water would lie too low, on dry ground", () => {
  highWater.open = openBanks.open = false;
  const w = new World(160, -20), before = recipeText(w.r);
  for (const kind of kinds) expect(() => w.draw(kind, kind === "pond by outline" ? ring(0, 0, 6) : along(8, -8), 2), kind).toThrow("The ground is too low here. For now, ponds and rivers work down to 8 m below zero.");
  expect(recipeText(w.r)).toBe(before);
});

it("draws nothing on beyond the edge of the map", () => {
  const edge = 160000, m = (end: number): Mark => ({ kind: "river", natural: true, radius: 3500, depth: 700, points: [[end - 20000, 0, 1935], [end - 10000, 0, 1935], [end, 0, 1935]] });
  for (const open of [true, false]) for (const sea of [0, undefined]) for (const end of [157000, 154000, 159900]) {
    highWater.open = openBanks.open = open;
    // The ground is asked beyond the map as well, and answers there.
    const river = m(end), ground = (x: number) => x < end + 700 ? 2000 : -3000, water = (x: number) => x < end + 700 ? -Infinity : 0;
    settleWater(river, { ground, water, sea, half: edge, low: -128000, high: 384000 });
    expect(Math.max(...river.points.map((p) => p[0])), `${open} ${sea} ${end}`).toBeLessThanOrEqual(edge);
    expect(river.points.every((p, i) => !i || p[2] <= river.points[i - 1]![2])).toBe(true);
    if (end < 159000) expect(river.points.length).toBeGreaterThan(3);
  }
});

it("writes format 49 with no tool while the switches are closed: not one stroke, in any water, at any height, nor a mend of it", () => {
  highWater.open = openBanks.open = false;
  const worlds: [string, () => World, number][] = [
    ["a deep sea", () => deepSea(), 1], ["a steep, deep sea", () => deepSea(0, -30, 3, true), 1], ["a sea at the lowest level", () => deepSea(-8, -12, -6), 1],
    ["a sea a hand above it", () => deepSea(-7.8, -20, -6), 1], ["the highest ground", () => new World(160, 24, { marks: partner("lake", 23935) }), -2], ["a hillside up to 40 m", () => new World(160, 10, { edits: hill(.5) }), -2],
    ["a deep valley", () => new World(160, -7.9, { marks: partner("river", -7965) }), -2],
  ];
  let drawn = 0, mends = 0;
  for (const [name, make, shore] of worlds) for (const kind of kinds) for (const end of [shore, -13]) {
    let w = make();
    const before = recipeText(w.r);
    try { w = w.draw(kind, kind === "pond by outline" ? ring(end + 5, 0, 7) : along(16, end), 2.5); drawn++; }
    catch (e) { expect(name, `${kind} to ${end}: ${e}`).not.toContain("sea"); expect(String(e), `${name}, ${kind}`).toMatch(/too (high|low) here/); expect(recipeText(w.r)).toBe(before); }
    expect(formatNeeded(w.r.studio, w.r.edits, w.r.terrain, w.r.boundsMm[3]), `${name}, ${kind} to ${end}`).toBeLessThan(49);
    // A river or a pond as an older Forge wrote it, along the same line: never below -8 m or above 24 m, and without the mark.
    if (kind === "layered stream" || kind === "pond by outline") continue;
    const at = make(), points: Mark["points"] = [];
    for (const [x, z] of along(16, end)) {
      const h = Math.min(24000, Math.max(-8000, paintedLevel(Math.round(at.top(x, z) * 1000), Math.max(-1e9, at.level(x, z) * 1000), at.r.studio!.sea, 700)));
      points.push([Math.round(x * 1000), 0, Math.round(kind === "river" ? Math.min(h, points.at(-1)?.[2] ?? h) : points[0]?.[2] ?? h)]);
    }
    const old = normalize({ ...at.r, format: undefined, studio: { ...at.r.studio!, marks: [...at.r.studio!.marks ?? [], { kind: kind === "river" ? "river" : "pond", natural: true, after: 1, radius: 2500, depth: 700, points }] } });
    expect(old.format ?? 0).toBeLessThan(49);
    const now = mended(old);
    if (now) { mends++; expect(normalize({ ...now, format: undefined }).format ?? 0, `${name}, ${kind} to ${end}, mended`).toBeLessThan(49); }
  }
  expect([drawn > 35, mends > 5]).toEqual([true, true]);
}, 30_000); // Some forty worlds are drawn: ten seconds on a busy computer.

it("moves a lake by its slider up and down a hillside, with the bank it needs at each height and no other", () => {
  const w = new World(160, 40, { edits: hill(.5) }).draw("pond by outline", ring(0, 0, 6), 1.5), low = w.last.points[0]![2];
  const at = (level: number) => { const m = releveled(w.r, 0, level), r = normalize({ ...w.r, format: undefined, studio: { ...w.r.studio!, marks: [m] } }), next = new World(160, 40); next.r = r; next.look(); return next; };
  const down = at(low - 4000), up = at(low + 9000);
  expect(down.last.bank!).toBeGreaterThan(w.last.bank!);
  expect(up.last.bank).toBeUndefined();
  for (const x of [down, up]) expect(rules.bank(look(x), x)).toEqual([]);
  // Back where it was, it is what it was.
  expect(releveled(at(low - 4000).r, 0, low)).toEqual(w.last);
});

it("opens a pond that the release before laid in the sea, in one press, and then has nothing more to mend", () => {
  openBanks.open = false;
  const w = new World(32, 6, { sea: SEA, edits: coast(6, -2) }).draw("pond by brush", along(6, -13), 3);
  expect(canMend(structuredClone(w.r))).toBe(false);
  openBanks.open = true;
  const now = mended(structuredClone(w.r))!;
  expect(now.studio!.marks![0]!).toMatchObject({ joins: 2, points: w.last.points.map(([x, z]) => [x, z, SEA * 1000]) });
  expect(mended(normalize({ ...now, format: undefined }))).toBeUndefined();
});

/** Each rock along the last river: how far a corner of its foot hangs over the ground, and its widest part over ground or water. */
function rocks(w: World, marks: Mark[]) {
  const ground = (x: number, z: number) => w.top(x / 1000, z / 1000) * 1000;
  const { pieces, full, geometry } = new Crags(new Group()).prepare(marks, w.plan, ground), at = geometry!.attributes.position!;
  return pieces.map((p) => {
    const all = full.slice(p.start, p.end), first = Math.min(...all), count = Math.max(...all) - first + 1, step = count === 28 ? 4 : count === 66 ? 6 : 8;
    const over = (k: number, floor: (x: number, z: number) => number) => Math.max(...Array.from({ length: count / step }, (_, j) => first + j * step + k).map((i) => at.getY(i) - floor(at.getX(i), at.getZ(i))));
    return { id: p.stone.id, x: p.stone.x / 1000, air: over(0, w.top), out: over(1, (x, z) => Math.max(w.top(x, z), w.level(x, z))) };
  });
}
it("hangs no rock in the air where a river falls into the sea or a lake", () => {
  const cliff = (height: number) => [{ op: "dig", radiusMm: 48000, pointsMm: [[-48000, 3000, -60000], [-48000, 3000, 60000]], profile: { curve: "linear", core: 85, height, noise: 0, scale: 8000, pitchMm: 1000 } }];
  const lake: Mark = { kind: "pond", natural: true, after: 2, radius: 9000, depth: 2000, points: [[-15000, 0, -7000]] };
  for (const [name, w] of [["sea", new World(160, 3, { sea: 0, edits: cliff(15000) })], ["lake", new World(160, 3, { edits: cliff(9000), marks: [lake] })]] as const) {
    w.draw("river", along(14, name === "sea" ? 1 : -9), 1.5);
    expect(w.last.joins, name).toBe(2);
    const marks = adjustedStudio(w.r)!.marks!, now = rocks(w, marks);
    const older = rocks(w, marks.map((q) => q.joins === 2 && q.kind === "river" ? { ...q, joins: true } : q));
    expect(now.filter((r) => r.x < 1).length, name).toBeGreaterThan(8);
    expect(now.filter((r) => r.air > .05 || r.out > .65), name).toEqual([]);
    // A river from before keeps its rocks as they were left, ledges and all.
    expect(older.filter((r) => r.air > .05).length, name).toBeGreaterThan(3);
    expect(Math.max(...older.map((r) => r.out)), name).toBeGreaterThan(.9);
  }
});
