/**
 * Mend rivers and lakes: an older world's water, joined as new water is. Its strokes get the `joins` mark, and a river
 * that was painted out of or into a lake, or into the sea, at the height of the bed is laid at the water's own height.
 * A saved world opens as it was left, so this only ever happens on the builder's press.
 */
import { CELL, DRY, Landscape } from "./landscape.js";
import { channel, drop, resolveMouths } from "./voxel/basins.js";
import { WaterPlan } from "./voxel/hydrology.js";
import { adjustedStudio, fieldReader, follows, strokeBox } from "./voxel/field.js";
import { flares, overPool, widest } from "./voxel/mouths.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Mark } from "./voxel/studio.js";
import { openBanks } from "./new-kinds.js";
import { banked, endUnseen, meantToReach, reachWater, reopened, standsIn, type Around } from "./water-lay.js";

/** How far a channel's own shaping reaches beyond its water, in mm: more than any bank or rim. */
const beside = 6000;
/** Tells whether a stroke made before water stayed joined lies over or beside one of these waters that follow it. */
const besideAny = (marks: Mark[]) => {
  const waters = marks.map((m) => {
    const xs = m.points.map((p) => p[0]), zs = m.points.map((p) => p[1]), far = m.radius + beside;
    return { m, box: [Math.min(...xs) - far, Math.min(...zs) - far, Math.max(...xs) + far, Math.max(...zs) + far], far };
  });
  return (s: Stroke) => {
    if (s.joins || !waters.length) return false;
    const b = strokeBox(s);
    return waters.some(({ m, box, far }) => follows(m, s) && b[0] <= box[2] && b[3] >= box[0] && b[2] <= box[3] && b[5] >= box[1] &&
      m.points.some((p, i) => {
        const q = m.points[Math.max(0, i - 1)];
        return b[0] <= Math.max(p[0], q[0]) + far && b[3] >= Math.min(p[0], q[0]) - far &&
          b[2] <= Math.max(p[1], q[1]) + far && b[5] >= Math.min(p[1], q[1]) - far;
      }));
  };
};
/** Strokes made before water stayed joined, over or beside the water they follow. */
export const unjoined = (r: Recipe) => r.edits.filter(besideAny((r.studio?.marks ?? []).filter(channel)));

/** A river that would open at a mouth, and was painted before rivers did. A waterfall there keeps its width, so nothing would change. */
const narrow = (r: Recipe, m: Mark) => !m.joins && m.kind === "river" && channel(m) && !m.facing &&
  !!flares({ ...m, joins: true }, (r.studio?.marks ?? []).filter((w) => w.kind === "pond" && w.points.length), r.studio?.sea, (fall, run) => !!drop(fall, run));

/**
 * A river laid at the height of the water it starts in, crosses or ends in, or the same one when it already is. It used
 * to be painted at the height of the bed there, and could never rise again: from a lake it ran on as a trench.
 */
function relaid(r: Recipe, i: number): Mark {
  const marks = r.studio!.marks!, m = marks[i];
  if (m.kind !== "river" || !channel(m) || m.facing || m.points.length < 2) return m;
  const depth = m.depth ?? 350, sea = r.studio!.sea, earlier = marks.slice(0, i).filter(channel);
  if (!m.points.some((p) => sea !== undefined && p[2] < sea || earlier.some((w) => overPool(w, p)))) return m;
  const before: Recipe = { ...r, edits: r.edits.filter((s) => m.after === undefined ? !s.bank : s.id <= m.after), studio: { ...r.studio!, plants: [], marks: earlier } };
  const water = new Landscape(2 * r.boundsMm[3] / 250);
  water.compile(adjustedStudio(before)!, [], () => true);
  const there = m.points.map(([x, z]) => water.level(x, z));
  const { top } = fieldReader(before);
  let h = Infinity, trench = false;
  const points = m.points.map(([x, z, old], k) => {
    // The sea's level is known inland as well: water is only where it stands over the ground.
    const ground = top(x, z);
    let level = old;
    if (there[k] !== DRY && there[k] > ground) {
      level = there[k] === sea && old <= there[k] - depth ? old : Math.max(old, there[k]);
      trench = level > old;
    } else if (trench &&= old === m.points[k - 1][2]) level = Math.max(old, ground - 65, there[k] === DRY ? -Infinity : there[k]);
    h = Math.min(h, level);
    return [x, z, h] as [number, number, number];
  });
  return points.every((p, k) => p[2] === m.points[k][2]) ? m : { ...m, points };
}

/**
 * The world without this water: its ground, and the water that stands beside it. Only what lies near `spots` is worked out,
 * because this is asked of every river and lake before the row is shown.
 */
function around(r: Recipe, i: number, spots: Mark["points"], far: number): Around {
  const xs = spots.map((p) => p[0]), zs = spots.map((p) => p[1]), low = [Math.min(...xs) - far, Math.min(...zs) - far], high = [Math.max(...xs) + far, Math.max(...zs) + far];
  const near = resolveMouths((r.studio!.marks ?? []).filter((w, k) => k !== i && w.points.length && (channel(w) || w.kind === "drain")), r.studio!.sea).filter((w) => {
    const d = w.radius * widest(w) + beside, x = w.points.map((p) => p[0]), z = w.points.map((p) => p[1]);
    return Math.min(...x) - d <= high[0] && Math.max(...x) + d >= low[0] && Math.min(...z) - d <= high[1] && Math.max(...z) + d >= low[1];
  });
  const studio = { ...r.studio!, plants: [], marks: near.map(({ flare: _flare, ...m }) => m) }, before: Recipe = { ...r, studio };
  const cells = Math.ceil(Math.max(high[0] - low[0], high[1] - low[1]) / CELL) + 1, x0 = Math.floor(low[0] / CELL) * CELL, z0 = Math.floor(low[1] / CELL) * CELL;
  const plan = new WaterPlan(cells, x0, z0).waterField({ ...adjustedStudio(before)!, marks: near }, true), { top } = fieldReader(before);
  return { ground: top, sea: r.studio!.sea, half: r.boundsMm[3], low: r.boundsMm[1], high: r.boundsMm[4], water(x, z) {
    const a = Math.floor((x - x0) / CELL), b = Math.floor((z - z0) / CELL), y = a < 0 || b < 0 || a >= cells || b >= cells ? DRY : plan.levels[a + b * cells];
    return y === DRY ? -Infinity : y;
  } };
}
/** A lake moved to another level, with the banks it needs there: its old ones would be a wall, or a slope into nothing. */
export function releveled(r: Recipe, i: number, level: number): Mark {
  const { joins: _joins, bank: _bank, ...m } = structuredClone(r.studio!.marks![i]!);
  for (const p of m.points) p[2] = level;
  if (m.kind !== "pond" || !m.natural || !openBanks.open) return m;
  return banked(m, around(r, i, m.points, m.radius + 26000));
}
/** A river that stops just short of lower water runs on into it, and a pond that stands in other water opens to it. */
function settled(r: Recipe, i: number): Mark {
  const m = r.studio!.marks![i];
  if (!channel(m) || m.facing || m.followBank !== undefined) return m;
  if (m.kind === "pond") return openBanks.open && m.natural && !m.joins ? reopened(m, around(r, i, m.points, m.radius + 26000)) : m;
  if (m.points.length < 2) return m;
  const end = m.points.at(-1)!, far = meantToReach(m.radius) + m.radius + 1000, sea = r.studio!.sea;
  // Nothing lower lies near: most rivers are done here.
  if (!(sea !== undefined && sea < end[2]) && !r.studio!.marks!.some((w, k) => k !== i && channel(w) && w.points.some((p) => p[2] <= end[2]) &&
    Math.min(...w.points.map((p) => p[0])) - w.radius <= end[0] + far && Math.max(...w.points.map((p) => p[0])) + w.radius >= end[0] - far &&
    Math.min(...w.points.map((p) => p[1])) - w.radius <= end[1] + far && Math.max(...w.points.map((p) => p[1])) + w.radius >= end[1] - far)) return m;
  const now = structuredClone(m);
  const near = around(r, i, [end], far);
  reachWater(now, near);
  if (now.points.length > m.points.length) endUnseen(now, near);
  const open = openBanks.open && m.joins !== 2 && standsIn(now, near) && !r.studio!.marks!.some((w) => w.kind === "pond" && w.points.length && overPool(w, now.points.at(-1)!));
  if (open) now.joins = 2;
  return !open && now.points.length === m.points.length ? m : now;
}

/** Asked after every stroke, and on a large map with many waters it takes half a second: so it is worked out again only when the water changes. */
let asked = "", answer = false;
function unsettled(r: Recipe) {
  const key = JSON.stringify([openBanks.open, r.seed, r.boundsMm, r.terrain.baseMm, r.terrain.heightMm, r.studio?.sea, r.studio?.marks]);
  if (key !== asked) {
    answer = !!r.studio?.marks?.some((m, i) => settled(r, i) !== m);
    asked = key;
  }
  return answer;
}

const known = new WeakMap<Recipe, boolean>();
/** Whether an older world has water to mend: strokes beside it without the mark, or a river lying in a lake as a trench. */
export function canMend(r: Recipe): boolean {
  let can = known.get(r);
  if (can === undefined) {
    const pools = (r.studio?.marks ?? []).filter((m) => m.kind === "pond" && m.points.length);
    can = !!unjoined(r).length || !!r.studio?.marks?.some((m) => narrow(r, m)) || !!r.studio?.marks?.some((m) => m.kind === "river" && channel(m) && !m.facing && m.points.length > 1 &&
      m.points.some((p, k) => (!k || p[2] < m.points[k - 1][2]) && pools.some((w) => p[2] < w.points[0][2] - 1 && overPool(w, p)))) ||
      unsettled(r);
    known.set(r, can);
  }
  return can;
}

/** The same world with its water joined, or nothing when no water in it would change. */
export function mended(r: Recipe): Recipe | undefined {
  const old = new Set(unjoined(r));
  let marks = r.studio?.marks;
  // First the rivers that lie in a lake as a trench. Only then is it known what each water touches.
  for (const lay of [relaid, settled, (now: Recipe, k: number): Mark => narrow(now, now.studio!.marks![k]!) ? { ...now.studio!.marks![k]!, joins: true } : now.studio!.marks![k]!])
    for (let i = 0; i < (marks?.length ?? 0); i++) {
      const m = lay({ ...r, studio: { ...r.studio!, marks } }, i);
      if (m !== marks![i]) marks = marks!.map((o, k) => k === i ? m : o);
    }
  if (!old.size && marks === r.studio?.marks) { known.set(r, false); return undefined; }
  return { ...r, edits: r.edits.map((s) => old.has(s) ? { ...s, joins: true as const } : s), ...(r.studio ? { studio: { ...r.studio, marks } } : {}) };
}

/** What a mend did, in the builder's words: how many rivers and lakes it joined. */
export function mendWords(before: Recipe, after: Recipe | undefined): string {
  const marks = before.studio?.marks ?? [], now = after?.studio?.marks ?? marks;
  const relaidRivers = marks.filter((m, i) => m !== now[i]);
  const touched = !after ? [] : marks.filter((m, i) => channel(m) && (m !== now[i] || before.edits.some(besideAny([m])) ||
    m.kind === "pond" && relaidRivers.some((w) => w.points.some((p) => overPool(m, p)))));
  const count = (kind: Mark["kind"], word: string) => {
    const n = touched.filter((m) => m.kind === kind).length;
    return n ? [n + " " + word + (n === 1 ? "" : "s")] : [];
  };
  const said = [...count("river", "river"), ...count("pond", "lake")];
  return said.length ? said.join(" and ") + " joined." : "Nothing here needed it.";
}
