// Where a finished stroke of water lies: at the ground it was drawn on, open to the water it touches, and never as a dam.
import { highWater, openBanks } from "./new-kinds.js";
import { bankRise, steepBank } from "./voxel/basins.js";
import { overPool } from "./voxel/mouths.js";
import { inPond, overPond, pondBounds } from "./voxel/pond.js";
import type { Mark } from "./voxel/studio.js";

type Height = (x: number, z: number) => number;
/** The world around a stroke, in mm. `water` is -Infinity where there is none, and the sea's level lies under the land too. */
export type Around = { ground: Height; water: Height; sea?: number; half: number; low: number; high: number };

/** A bank on the lower side of a painted or a hillside pond is at most this high. */
const lowBank = 1500;
/** The bank of a water that was cut before this: up to here it is no wall. */
const plainBank = 1000;
const farthest = 24000;
/** A pond's own rim stands 180 mm over its level. */
const rimUnder = 260;

/** Under water a bed is followed down to here, where the default water no longer shows it. Below that nothing is dug, and nothing is built. */
const unseen = 12000;
/** How low and how high water may be written on this map. */
const range = (a: Around): [number, number] => highWater.open ? [a.low, a.high] : [Math.max(-8000, a.low), Math.min(24000, a.high)];

/** The lowest that a bed is written under water at this level. */
const floorUnder = (a: Around, level: number) => Math.max(range(a)[0], highWater.open ? level - unseen : -Infinity);

/** Water stands here, over the ground. */
const standing = (a: Around, x: number, z: number) => {
  const level = a.water(x, z);
  return level > -Infinity && a.ground(x, z) < level ? level : undefined;
};
const from = (m: Mark, x: number, z: number) => {
  if (m.enclosed && inPond(m.points, x, z)) return 0;
  let near = Infinity;
  m.points.forEach(([u, v], i) => {
    const [a, b] = m.points[Math.max(0, i - 1)]!, dx = u - a, dz = v - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    near = Math.min(near, Math.hypot(x - a - t * dx, z - b - t * dz));
  });
  return Math.max(0, near - m.radius);
};
const stepOf = (m: Mark) => Math.max(250, Math.round(m.radius / 8000) * 250 || 250);

/** Water can't be written up there yet. Nothing is dug: the stroke is left out. */
export function refuseHeight(m: Mark, a: Around) {
  const [low, high] = range(a);
  const top = Math.max(...m.points.map((p) => p[2])), bottom = Math.min(...m.points.map((p) => p[2]));
  if (top > high) throw Error(high === 24000 && a.high > 24000 ? "The ground is too high here. For now, ponds and rivers work up to 24 m." : "The ground is too high here for water.");
  if (bottom < low) throw Error(low === -8000 && a.low < -8000 ? "The ground is too low here. For now, ponds and rivers work down to 8 m below zero." : "The ground is too low here for water.");
}

/** A river's bed that goes down under other water ends where nobody sees it any more, and never below what may be written. */
export function endUnseen(m: Mark, a: Around) {
  let before = Infinity;
  for (const p of m.points) {
    const level = standing(a, p[0], p[1]);
    if (level !== undefined && level >= range(a)[0]) p[2] = Math.min(before, Math.max(p[2], floorUnder(a, level)));
    before = p[2];
  }
}

/** The lowest water that already stands under a pond, or undefined. */
function touched(m: Mark, a: Around) {
  let low: number | undefined;
  overPond(m, stepOf(m), (x, z) => {
    const y = standing(a, x, z);
    if (y !== undefined && (low === undefined || y < low)) low = y;
    return false;
  });
  return low;
}

/** A pond painted with the brush keeps the level it was begun at, unless it runs into lower water or far down a slope. */
export function brushedLevel(m: Mark, a: Around) {
  const begun = m.points[0]![2], water = touched(m, a);
  if (water !== undefined) return Math.min(begun, water);
  let low = Infinity;
  overPond(m, stepOf(m), (x, z) => { const y = a.ground(x, z); if (y < low) low = y; return false; });
  return Number.isFinite(low) ? Math.min(begun, Math.round(low) - 65 + lowBank) : begun;
}

/** On a steep hillside a pond lies a little over its lower side, on a low bank, so the hill above it is cut less. */
function raised(m: Mark, a: Around) {
  const level = m.points[0]![2];
  let high = -Infinity, low = Infinity;
  overPond(m, stepOf(m), (x, z) => { const y = a.ground(x, z); if (Number.isFinite(y)) { high = Math.max(high, y); low = Math.min(low, y); } return false; });
  // From about 20 degrees on. On a gentler slope it lies below its lower side, as ever.
  const [x, z, u, v] = pondBounds(m.points), wide = Math.min(u - x, v - z) + 2 * m.radius;
  return high - low < Math.max(2000, wide * 0.35) ? level : Math.round(level + Math.min(lowBank, (high - low) * 0.2));
}

/** How far a bank has to slope up into the hill until it comes out at the ground, in mm. */
function hillside(m: Mark, a: Around) {
  const lip = m.points[0]![2] + 180, step = 500, seen = new Set<string>(), todo: [number, number][] = [];
  let need = 0;
  const visit = (x: number, z: number) => {
    const key = x + "," + z;
    if (seen.has(key)) return;
    seen.add(key);
    const away = from(m, x, z);
    if (!away || away > farthest || !(a.ground(x, z) > lip + bankRise(away))) return;
    need = Math.max(need, away);
    todo.push([x, z]);
  };
  // From the water's edge outward, all along it, for as long as the hill stands over the bank.
  m.points.forEach(([x, z], i) => {
    const [u, v] = m.points[Math.max(0, i - 1)]!, parts = Math.max(1, Math.ceil(Math.hypot(x - u, z - v) / step));
    for (let k = 1; k <= parts; k++) for (let turn = 0; turn < 16; turn++) {
      const r = m.radius + step, at = (p: number) => Math.round(p / step) * step;
      visit(at(u + (x - u) * k / parts + r * Math.cos(turn * Math.PI / 8)), at(v + (z - v) * k / parts + r * Math.sin(turn * Math.PI / 8)));
    }
  });
  while (todo.length) {
    const [u, v] = todo.pop()!;
    visit(u + step, v); visit(u - step, v); visit(u, v + step); visit(u, v - step);
  }
  return need && Math.min(farthest, Math.ceil((need + step) / 250) * 250);
}

/** Settles a pond: at one level, and with the marks it needs to open into other water and to slope up into a hill. */
export function settlePond(m: Mark, a: Around) {
  const set = (y: number) => { for (const p of m.points) p[2] = y; };
  if (!m.enclosed) set(brushedLevel(m, a));
  if (!openBanks.open) {
    // Until such a pond can say that it is open, it lies a hand under the sea: its rim stays below the water, and the sea covers both.
    if (a.sea !== undefined && Math.abs(m.points[0]![2] - a.sea) < rimUnder && touched(m, a) === a.sea) set(Math.max(range(a)[0], a.sea - rimUnder));
    return;
  }
  if (m.enclosed && !beside(m, a)) set(raised(m, a));
  banked(m, a);
}
const beside = (m: Mark, a: Around) => touched({ ...m, radius: m.radius + 1500 }, a) !== undefined;
/** Gives a pond the marks its place asks for: open to the water beside it, and sloping up into a hill. */
export function banked(m: Mark, a: Around) {
  const bank = hillside(m, a);
  if (bank > plainBank + 500 || beside(m, a)) m.joins = 2;
  if (bank > plainBank + 500) m.bank = bank;
  return m;
}

/**
 * A river that ends this close to other water was meant to reach it, counted from the end of its line: its own half width,
 * which is water already, and three metres more, up to eight. Ponds are never drawn out: one behind a beach stays a pond.
 */
export const meantToReach = (radius: number) => Math.min(8000, radius + 3000);

/** Draws a river on to the lower water just ahead of it, so it opens there instead of ending in a round bank. */
export function reachWater(m: Mark, a: Around) {
  const end = m.points.at(-1)!, [x, z, y] = end;
  if (m.points.length < 2 || m.points.length > 94 || standing(a, x, z) !== undefined) return;
  // Which way it was going, over its last two metres or so.
  let k = m.points.length - 2;
  while (k > 0 && Math.hypot(x - m.points[k]![0], z - m.points[k]![1]) < 2000) k--;
  const inMap = (p: readonly number[]) => Math.max(Math.abs(p[0]!), Math.abs(p[1]!)) <= a.half;
  const way = Math.atan2(z - m.points[k]![1], x - m.points[k]![0]), reach = meantToReach(m.radius);
  for (let away = 250; away <= reach; away += 250)
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      const go = (d: number): [number, number] => [Math.round(x + d * Math.cos(way + turn * Math.PI / 12)), Math.round(z + d * Math.sin(way + turn * Math.PI / 12))];
      const shore = go(away), level = inMap(shore) ? standing(a, ...shore) : undefined;
      if (level === undefined || level > y) continue;
      if (level !== a.sea) {
        m.points.push([...shore, level]);
        // On into the water, as far as it is the same water.
        const inside = go(away + Math.max(1000, m.radius)), further = inMap(inside) ? standing(a, ...inside) : undefined;
        if (further !== undefined && further <= level) m.points.push([...inside, further]);
        return;
      }
      // Into the sea it runs down with the beach and the seabed, as if it had been painted there, so no bank stands out there.
      const far = away + 2 * m.radius + 1000, parts = Math.min(95 - m.points.length, Math.ceil(far / 1000));
      let low = y;
      for (let k = 1; k <= parts; k++) {
        const at = go(far * k / parts), ground = a.ground(...at);
        if (!inMap(at) || !Number.isFinite(ground)) break;
        m.points.push([...at, low = Math.min(low, Math.round(ground) - 65)]);
        // Deep enough: nobody sees where it ends.
        if (low <= floorUnder(a, level)) break;
      }
      return;
    }
}

/** An older pond that stands in lower water, or under a wall, laid as a new one. Its level only ever goes down. */
export function reopened(old: Mark, a: Around): Mark {
  if (old.kind !== "pond" || !old.natural || old.joins || !openBanks.open) return old;
  const m = structuredClone(old), beneath = touched({ ...m, radius: m.radius + 1500 }, a);
  // A river of its own level that runs into it needs nothing: they join already.
  const water = beneath !== undefined && (beneath < m.points[0]![2] || beneath === a.sea) ? beneath : undefined;
  if (water !== undefined && water < m.points[0]![2]) for (const p of m.points) p[2] = water;
  // One from the release before lies a hand under the sea.
  if (a.sea !== undefined && a.sea - m.points[0]![2] === rimUnder) for (const p of m.points) p[2] = a.sea;
  const bank = hillside(m, a);
  if (water === undefined && bank <= plainBank + 500) return old;
  m.joins = 2;
  if (bank > plainBank + 500) m.bank = bank;
  return m;
}

/** A river that ends in a pond laid lower than it, or runs through it to lower water, comes down at the pond's edge instead of hanging over it. */
export function pourInto(marks: Mark[], pond: Mark) {
  const level = pond.points[0]![2], over = (p: readonly number[]) => overPool(pond, p);
  return marks.map((m) => {
    const p = m.points;
    if (m.kind !== "river" || m.falls?.layer || p.length < 2 || p.length > 94 || p.at(-1)![2] > level && !over(p.at(-1)!)) return m;
    const first = p.findIndex((q) => q[2] > level && over(q));
    if (first < 1) return m;
    const [x, z, y] = p[first - 1]!, [u, v, w] = p[first]!, at = (t: number): Mark["points"][number] => [Math.round(x + (u - x) * t), Math.round(z + (v - z) * t), Math.round(y + (w - y) * t)];
    let out = 0, inside = 1;
    for (let k = 0; k < 10; k++) { const t = (out + inside) / 2; if (over(at(t))) inside = t; else out = t; }
    const brink = at(out), rest = p.slice(first).filter((q) => Math.hypot(q[0] - brink[0], q[1] - brink[1]) > 1500);
    // It lands a metre and a half inside, and runs on level.
    const [a, b] = rest[0] ?? p.at(-1)!, far = Math.hypot(a - brink[0], b - brink[1]), t = far ? Math.min(1, 1500 / far) : 0;
    const foot: Mark["points"][number] = [Math.round(brink[0] + (a - brink[0]) * t), Math.round(brink[1] + (b - brink[1]) * t), level];
    return { ...m, points: [...p.slice(0, first), ...(out ? [brink] : []), foot, ...rest.map((q): Mark["points"][number] => [q[0], q[1], Math.min(q[2], level)])] };
  });
}

/** Whether a river's end would leave a bank in other water: in another river, or in the sea after a fall. */
export function standsIn(m: Mark, a: Around) {
  const [x, z] = m.points.at(-1)!, level = standing(a, x, z);
  return level !== undefined && (level !== a.sea || steepBank(m));
}

/** What a finished stroke's place asks for. Throws, in plain words, when water can't lie there. */
export function settleWater(m: Mark, a: Around) {
  if (m.kind === "pond") settlePond(m, a);
  else if (m.kind === "river" && !m.falls?.layer) {
    reachWater(m, a);
    endUnseen(m, a);
    if (openBanks.open && standsIn(m, a)) m.joins = 2;
  }
  refuseHeight(m, a);
}
