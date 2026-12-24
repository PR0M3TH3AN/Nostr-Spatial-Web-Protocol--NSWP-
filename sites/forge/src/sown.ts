import { flora, isLow, isSpecies, maxScale, realScale, species, type Species } from "./flora.js";
import type { Mark, Plant } from "./voxel/studio.js";

/**
 * A wood saved as a rule: the stroke says which plants, how thick and from which number to start, and every device grows
 * the same wood from it. Saved worlds depend on every line here. A change that would move, add or drop one plant is a new
 * version beside this one, never an edit of it.
 *
 * Only whole numbers, + - * / and square roots: browsers agree on those to the last digit. They don't on sines.
 */
export type Sow = {
  v: 1;
  seed: number;
  /** Each plant's share in percent. The shares of the trees are one count of 100, those of the low plants another. */
  plants: [Species, number][];
  /** Room between plants, in percent of what the plant brush leaves. */
  gap?: number;
  /** How far sizes go up and down, in percent. */
  vary?: number;
  /** Where a person took one plant out, by its place in mm. The plants round it stay as they are. */
  without?: [number, number][];
};
/** Single plants that can be taken out of one stroke. */
export const withoutLimit = 1024;
export const sowDefaults = { gap: 100, vary: 20 } as const;

const whole = (v: unknown, min: number, max: number) => {
  if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw Error("Invalid planted area.");
  return v as number;
};
/** Checks what a saved world says, and writes it the one way it is saved. */
export function readSow(input: unknown): Sow {
  const s = input as Sow;
  if (!s || typeof s !== "object" || !Array.isArray(s.plants) || !s.plants.length || s.plants.length > species.length) throw Error("Invalid planted area.");
  if (s.v !== 1) throw Error("This planted area needs a newer Forge. Reload to get the newest.");
  const seen = new Set<Species>(), total = [0, 0];
  const plants = s.plants.map((row): [Species, number] => {
    if (!Array.isArray(row) || row.length !== 2 || !isSpecies(row[0]) || seen.has(row[0])) throw Error("Unknown plant.");
    seen.add(row[0]);
    total[Number(isLow(row[0]))] += whole(row[1], 1, 100);
    return [row[0], row[1]];
  });
  if (Math.max(...total) > 100) throw Error("The plants of an area take up to 100 percent.");
  const gap = whole(s.gap ?? sowDefaults.gap, 50, 200), vary = whole(s.vary ?? sowDefaults.vary, 0, 50);
  if (s.without !== undefined && (!Array.isArray(s.without) || !s.without.length || s.without.length > withoutLimit)) throw Error("Invalid planted area.");
  const without = s.without?.map((at): [number, number] => {
    if (!Array.isArray(at) || at.length !== 2) throw Error("Invalid planted area.");
    return [whole(at[0], -320000, 320000), whole(at[1], -320000, 320000)];
  });
  return { v: 1, seed: whole(s.seed, 0, 0xffffffff), plants, ...(gap === sowDefaults.gap ? {} : { gap }), ...(vary === sowDefaults.vary ? {} : { vary }), ...(without ? { without } : {}) };
}

/** 32 bits from three whole numbers and a seed. */
function roll(x: number, z: number, use: number, seed: number) {
  let n = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(z, 0x45d9f3b) ^ Math.imul(use + 1, 0x27d4eb2d) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
const part = (n: number) => n / 4294967296;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** The side of the squares a stroke tries its plants in, one plant each. */
const square = (m: Mark, kinds: Sow["plants"]) => Math.min(...kinds.map(([kind]) => room(kind, realScale(kind, m.scale ?? 100), m.sow!.gap ?? sowDefaults.gap)));
const layer = (m: Mark, low: number) => m.sow!.plants.filter(([kind]) => Number(isLow(kind)) === low);
/** Squares all the sown strokes of a world may look at together: enough for a jungle over the whole of the largest map. */
export const placesLimit = 500_000;
/** How many of them one stroke looks at. */
export function places(m: Mark) {
  let sum = 0;
  for (const low of [0, 1]) {
    const kinds = layer(m, low);
    if (!kinds.length) continue;
    const side = square(m, kinds);
    for (let k = m.points.length === 1 ? 0 : 1; k < m.points.length; k++) {
      const [x, z] = m.points[Math.max(0, k - 1)], [u, v] = m.points[k];
      sum += Math.ceil((Math.abs(u - x) + 2 * m.radius) / side + 1) * Math.ceil((Math.abs(v - z) + 2 * m.radius) / side + 1);
    }
  }
  return sum;
}

/** The squared distance from a stroke's middle line, in mm. */
export function off(m: Pick<Mark, "points">, x: number, z: number) {
  let best = Infinity;
  for (let i = m.points.length === 1 ? 0 : 1; i < m.points.length; i++) best = Math.min(best, away(m, i, x, z));
  return best;
}
/** The same from one part of it: the one that ends at point `i`. */
function away(m: Pick<Mark, "points">, i: number, x: number, z: number) {
  const [a, b] = m.points[Math.max(0, i - 1)], [u, v] = m.points[i], dx = u - a, dz = v - b, long = dx * dx + dz * dz;
  const t = long ? Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / long)) : 0;
  const p = x - a - t * dx, q = z - b - t * dz;
  return p * p + q * q;
}

/**
 * The strokes that clear, enlarge or shrink, by the squares of the map they reach. A plant looks only at the parts of them
 * that can reach it: a hundred thin strokes round the whole map cost next to nothing. Any part left out is farther off
 * than its stroke reaches, so the plants are the very same as when each looks at every stroke.
 */
export class Later {
  private readonly cells = new Map<number, { i: number; e: Mark; parts: number[] }[]>();
  private static readonly side = 4000;
  constructor(marks: readonly Mark[]) {
    marks.forEach((e, i) => {
      if (e.kind !== "clear" && e.kind !== "grow" && e.kind !== "shrink") return;
      const at = (v: number) => Math.floor(v / Later.side), r = e.radius;
      for (let k = e.points.length === 1 ? 0 : 1; k < e.points.length; k++) {
        const [a, b] = e.points[Math.max(0, k - 1)], [u, v] = e.points[k];
        for (let x = at(Math.min(a, u) - r); x <= at(Math.max(a, u) + r); x++) for (let z = at(Math.min(b, v) - r); z <= at(Math.max(b, v) + r); z++) {
          const key = x * 65536 + z, cell = this.cells.get(key), last = cell?.at(-1);
          if (last?.i === i) last.parts.push(k);
          else if (cell) cell.push({ i, e, parts: [k] });
          else this.cells.set(key, [{ i, e, parts: [k] }]);
        }
      }
    });
  }
  /** Those after stroke `index` that reach this place, in their order, with how far off their middle line is, squared. */
  *at(index: number, x: number, z: number) {
    for (const { i, e, parts } of this.cells.get(Math.floor(x / Later.side) * 65536 + Math.floor(z / Later.side)) ?? []) {
      if (i <= index) continue;
      let d2 = Infinity;
      for (const k of parts) d2 = Math.min(d2, away(e, k, x, z));
      if (d2 < e.radius * e.radius) yield { i, e, d2 };
    }
  }
}

/** Room a plant takes, in mm, as the plant brush counts it. */
const room = (kind: Species, scale: number, gap = 100) => Math.max(400, Math.round((flora[kind].spacing * 10 * scale * gap) / 100));

/**
 * The room plants take, to keep the next ones off them. Trees and low plants don't mind each other.
 * A plant holds its room even where it can't be seen: under water, on a slope that was cut, on a road, or taken out by
 * hand. So no change to the ground ever makes another plant appear or go. A stroke that clears it gives the room to the
 * strokes after that one, and to no earlier one (`until`).
 */
export class Standing {
  private readonly cells = [new Map<number, [number, number, number, number][]>(), new Map<number, [number, number, number, number][]>()];
  private readonly widest = [0, 0];
  private static readonly side = [8000, 1000];
  add(p: Plant, r = room(p.kind, p.scale ?? 100), until = Infinity) {
    const low = Number(isLow(p.kind)), side = Standing.side[low], key = Math.floor(p.x / side) * 65536 + Math.floor(p.z / side);
    const cell = this.cells[low].get(key);
    if (cell) cell.push([p.x, p.z, r, until]); else this.cells[low].set(key, [[p.x, p.z, r, until]]);
    this.widest[low] = Math.max(this.widest[low], r);
  }
  free(low: number, x: number, z: number, r: number, stroke: number) {
    const side = Standing.side[low], reach = (r + this.widest[low]) / 2;
    for (let i = Math.floor((x - reach) / side); i <= Math.floor((x + reach) / side); i++)
      for (let j = Math.floor((z - reach) / side); j <= Math.floor((z + reach) / side); j++)
        for (const [u, v, other, until] of this.cells[low].get(i * 65536 + j) ?? []) {
          if (stroke > until) continue;
          const apart = (r + other) / 2;
          if ((u - x) * (u - x) + (v - z) * (v - z) < apart * apart) return false;
        }
    return true;
  }
}

/**
 * Grows the stroke at `index`. The strokes after it clear, enlarge or shrink what stands. `cover` thins it, 0 to 1, at
 * roads and buildings. `plant` puts one in its place, where the ground allows it.
 */
export function grow(
  marks: readonly Mark[], index: number, half: number, standing: Standing,
  cover: (x: number, z: number, low: boolean) => number, plant: (p: Plant) => void, skip: (low: boolean) => boolean = () => false, later = new Later(marks),
) {
  const m = marks[index], sow = m.sow!, gap = sow.gap ?? sowDefaults.gap, vary = sow.vary ?? sowDefaults.vary, r = m.radius, fringe = m.fringe ?? 25;
  const without = new Set(sow.without?.map(([x, z]) => x * 1048576 + z));
  for (const low of [0, 1]) {
    const kinds = layer(m, low);
    if (!kinds.length || skip(!!low)) continue;
    // One place to try in each square. The squares lie still on the map, so a longer stroke leaves most of the first plants alone.
    const side = square(m, kinds);
    const cells = new Set<number>(), tries: { x: number; z: number; i: number; j: number; first: number }[] = [];
    const at = (v: number) => Math.floor(Math.max(-half, Math.min(half, v)) / side);
    for (let k = m.points.length === 1 ? 0 : 1; k < m.points.length; k++) {
      const [x, z] = m.points[Math.max(0, k - 1)], [u, v] = m.points[k];
      for (let i = at(Math.min(x, u) - r); i <= at(Math.max(x, u) + r); i++) for (let j = at(Math.min(z, v) - r); j <= at(Math.max(z, v) + r); j++) {
        const key = i * 65536 + j;
        if (cells.has(key)) continue;
        cells.add(key);
        const px = i * side + Math.floor((roll(i, j, 1 + 10 * low, sow.seed) % 1000) * side / 1000);
        const pz = j * side + Math.floor((roll(i, j, 2 + 10 * low, sow.seed) % 1000) * side / 1000);
        if (Math.abs(px) > half || Math.abs(pz) > half) continue;
        const d2 = off(m, px, pz);
        if (d2 >= r * r) continue;
        const edge = fringe ? ease((100 * (1 - Math.sqrt(d2) / r)) / fringe) : 1;
        if (part(roll(i, j, 3 + 10 * low, sow.seed)) >= edge) continue;
        tries.push({ x: px, z: pz, i, j, first: roll(i, j, 4 + 10 * low, sow.seed) });
      }
    }
    // In a shuffled order: where a region is full, plants are missing everywhere a little and not in one corner.
    tries.sort((a, b) => a.first - b.first || a.x - b.x || a.z - b.z);
    for (const { x, z, i, j } of tries) {
      let pick = roll(i, j, 5 + 10 * low, sow.seed) % 100;
      const kind = kinds.find(([, share]) => (pick -= share) < 0)?.[0];
      if (!kind) continue;
      let size = ((m.scale ?? 100) * (100 - vary + Math.round(part(roll(i, j, 6 + 10 * low, sow.seed)) * 2 * vary))) / 100, until = Infinity;
      for (const { e, i: stroke, d2 } of later.at(index, x, z)) {
        if (e.kind === "clear") { until = stroke; break; }
        size *= 1 + ease(3 * (1 - Math.sqrt(d2) / e.radius)) * (e.kind === "grow" ? 0.25 : -0.2);
      }
      const scale = Math.min(maxScale, Math.max(20, Math.round((flora[kind].real * size) / 100))), space = room(kind, realScale(kind, m.scale ?? 100), gap);
      if (!standing.free(low, x, z, space, index)) continue;
      const p: Plant = { kind, x, z, ...(scale === 100 ? {} : { scale }) };
      standing.add(p, space, until);
      if (until !== Infinity || without.has(x * 1048576 + z)) continue;
      const share = cover(x, z, !!low);
      if (share < 1 && part(roll(i, j, 7 + 10 * low, sow.seed)) >= share) continue;
      plant(p);
    }
  }
}
