// One water, chosen by pointing at it: which one it is, and what changing one of its settings writes down.
import { CELL, DRY, type Landscape } from "./landscape.js";
import { maxOwnWaters, type OwnWater } from "./own-waters.js";
import { original, type Paint } from "./catalog.js";
import type { Studio } from "./voxel/studio.js";
import type { Depths } from "./sea-reach.js";
import type { OwnBodies } from "./own-bodies.js";

/** A lake, a river, the open sea, or a pool: closed-in water at the sea's level. The point is where its settings are kept, in mm. */
export type ChosenWater = { kind: "lake" | "river" | "sea" | "pool"; x: number; z: number };
export const waterName = (w: ChosenWater) => (w.kind === "sea" ? "The sea" : w.kind === "river" ? "This river" : "This lake");

/** Where a ray first meets water before it meets the ground, in metres. Beyond the map only the open sea goes on. */
export function waterHit(
  o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number },
  far: number, level: (x: number, z: number) => number, half: number, sea?: number,
) {
  const at = (t: number) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });
  const under = (t: number) => {
    const p = at(t), x = p.x * 1000, z = p.z * 1000;
    return p.y * 1000 <= (Math.abs(x) <= half && Math.abs(z) <= half ? level(x, z) : sea ?? -Infinity);
  };
  if (under(0)) return at(0);
  const step = 0.25;
  for (let t = step; t <= far; t += step) {
    if (!under(t)) continue;
    let lo = t - step, hi = t;
    for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; if (under(mid)) hi = mid; else lo = mid; }
    return at(hi);
  }
  return undefined;
}

/** All water at the sea's level that hangs together with this point of the shore's map, and whether it is the open sea. */
function flood(now: Depths, sea: number, start: number) {
  const { side } = now, n = side * side, mine = new Uint8Array(n), todo = [start];
  const wet = (k: number) => now.levels[k] === sea && now.depth(k) > 0;
  let size = 0, edge = false;
  mine[start] = 1;
  while (todo.length) {
    const k = todo.pop()!, x = k % side, z = Math.floor(k / side);
    size++;
    if (!x || !z || x === side - 1 || z === side - 1) edge = true;
    for (const o of [x ? k - 1 : -1, x < side - 1 ? k + 1 : -1, k - side, z < side - 1 ? k + side : -1])
      if (o >= 0 && !mine[o] && wet(o)) { mine[o] = 1; todo.push(o); }
  }
  if (edge) return { mine, open: true };
  // Where no water touches the map's edge, the largest is the sea, as for the waves (sea-reach.ts).
  let others = 0;
  for (let k = 0; k < n; k++) {
    if (!wet(k)) continue;
    if (!(k % side) || k < side || k % side === side - 1 || k >= n - side) return { mine, open: false };
    if (!mine[k]) others++;
  }
  return { mine, open: size > others };
}

/** The place at the map's edge, nearest to a point, where the open sea's settings can be kept. */
function seaside(plan: Landscape, x: number, z: number) {
  const { side, half } = plan, last = side - 1, cell = (mm: number) => Math.min(last, Math.max(0, Math.floor((mm + half) / CELL)));
  const cx = cell(x), cz = cell(z);
  let best = Infinity, out: { x: number; z: number } | undefined;
  const look = (a: number, b: number) => {
    const far = Math.abs(a - cx) + Math.abs(b - cz);
    if (far >= best) return;
    const page = plan.channel(a + b * side);
    if (!page) return;
    const k = page.at(a, b);
    if (page.levels[k] !== plan.sea || page.flow[2 * k] || page.flow[2 * k + 1]) return;
    best = far;
    out = { x: Math.round((a + 0.5) * CELL) - half, z: Math.round((b + 0.5) * CELL) - half };
  };
  for (let i = 0; i < side; i++) { look(i, 0); look(i, last); look(0, i); look(last, i); }
  return out;
}

/** The point of the shore's map, nearest to one in mm and at most two away, that has water at the sea's level over its ground. */
function wetNear(now: Depths, half: number, sea: number, x: number, z: number) {
  const { side, step } = now, spot = (mm: number) => Math.min(side - 1, Math.max(0, Math.floor((mm + half) / step))), u = spot(x), v = spot(z);
  let start = -1, near = Infinity;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    if (u + i < 0 || v + j < 0 || u + i >= side || v + j >= side) continue;
    const o = u + i + (v + j) * side, far = i * i + j * j;
    if (far < near && now.levels[o] === sea && now.depth(o) > 0) { near = far; start = o; }
  }
  return start;
}
/** What water is at a point: moving, at the sea's level, or a lake above it. Undefined on dry ground. */
function waterAt(plan: Landscape, x: number, z: number, now: Depths): "river" | "level" | "lake" | undefined {
  const cell = (mm: number) => Math.min(plan.side - 1, Math.max(0, Math.floor((mm + plan.half) / CELL))), a = cell(x), b = cell(z);
  const page = plan.channel(a + b * plan.side), k = page?.at(a, b) ?? 0, level = page?.levels[k] ?? DRY;
  if (!page || level === DRY) return undefined;
  if (page.flow[2 * k] || page.flow[2 * k + 1]) return "river";
  if (level !== plan.sea) return "lake";
  // The sea's level lies under the land too. Only the ground says whether there is water.
  return wetNear(now, plan.half, level, x, z) < 0 ? undefined : "level";
}
/**
 * Whether there is still such water where one was chosen. A stroke can drain it, Undo can take back the stroke that made it,
 * and closed-in water that was opened to the sea is a part of the sea.
 */
export function stillThere(plan: Landscape, w: ChosenWater, now: Depths): boolean {
  if (w.kind === "sea") return plan.sea !== undefined;
  const found = waterAt(plan, w.x, w.z, now);
  return w.kind === "pool" ? found === "level" && !flood(now, plan.sea!, wetNear(now, plan.half, plan.sea!, w.x, w.z)).open : found === w.kind;
}
/** Whether an entry stands on dry ground: it sets nothing until there is water again. */
export const isDry = (plan: Landscape, w: OwnWater, now: Depths) => !waterAt(plan, w.x, w.z, now);

/** Which water is at a point, in mm. If it has settings already, the point is where those are kept. */
export function whichWater(plan: Landscape, x: number, z: number, now: Depths, waters: readonly OwnWater[] = [], own?: OwnBodies): ChosenWater | undefined {
  x = Math.round(x); z = Math.round(z);
  const { half, sea } = plan, out = Math.abs(x) > half || Math.abs(z) > half;
  const open = (): ChosenWater | undefined => {
    const kept = own?.sea ? waters[own.sea - 1] : undefined, at = kept ?? seaside(plan, x, z);
    return at && { kind: "sea", x: at.x, z: at.z };
  };
  if (out) return sea === undefined ? undefined : open();
  const cell = (mm: number) => Math.min(plan.side - 1, Math.max(0, Math.floor((mm + half) / CELL)));
  const a = cell(x), b = cell(z), page = plan.channel(a + b * plan.side), k = page?.at(a, b) ?? 0, level = page?.levels[k] ?? DRY;
  if (!page || level === DRY) return undefined;
  const river = !!(page.flow[2 * k] || page.flow[2 * k + 1]);
  if (river || level !== sea) {
    const kept = waters[(own?.at(x, z) ?? 0) - 1];
    return { kind: river ? "river" : "lake", x: kept?.x ?? x, z: kept?.z ?? z };
  }
  // The sea's level lies under the land too. Only the ground says where such water ends.
  const { side, step } = now, spot = (mm: number) => Math.min(side - 1, Math.max(0, Math.floor((mm + half) / step))), start = wetNear(now, half, sea!, x, z);
  // Too narrow for that map to have seen it: a creek. It goes with the sea.
  if (start < 0) return open();
  const { mine, open: isOpen } = flood(now, sea!, start);
  if (isOpen) return open();
  const kept = own?.spots.find((s) => mine[spot(waters[s.id - 1]!.x) + side * spot(waters[s.id - 1]!.z)]);
  const at = kept ? waters[kept.id - 1]! : { x: Math.round((start % side + 0.5) * step) - half, z: Math.round((Math.floor(start / side) + 0.5) * step) - half };
  return { kind: "pool", x: at.x, z: at.z };
}

export const ownIndex = (waters: readonly OwnWater[] | undefined, at: ChosenWater) => waters?.findIndex((w) => w.x === at.x && w.z === at.z) ?? -1;

/** The world's settings as this water has them: its own stand over the world's. */
export function waterPaint(p: Paint, w?: Partial<OwnWater>): Paint {
  if (!w) return p;
  const color = (slot: "water" | "deep", own?: number) => {
    const { color: worlds, ...rest } = p.finishes?.[slot] ?? {}, c = own ?? (w.look ? undefined : worlds);
    return { ...rest, ...(c === undefined ? {} : { color: c }) };
  };
  return {
    ...p,
    ...(w.look ? { water: w.look } : {}),
    waterFX: { ...p.waterFX, ...w.fx },
    finishes: { ...p.finishes, water: color("water", w.shallow), deep: color("deep", w.deep) },
  };
}

/**
 * What a change made to a water's settings, written down for that water alone. What it takes away is the world's again.
 * `sea` is the open sea's entry: its settings reach into closed-in water at its level, which so starts from how it looks now.
 * `dry` says which entries stand on dry ground. One of them makes room when the list is full; Undo brings it back.
 */
export function changeWater(s: Studio, at: ChosenWater, change: (p: Paint) => void, sea?: OwnWater, dry?: (w: OwnWater) => boolean) {
  const base = s.paint ?? original, waters = (s.waters ??= []);
  let i = ownIndex(waters, at);
  if (i < 0) {
    const spare = waters.length < maxOwnWaters || !dry ? -1 : waters.findIndex(dry);
    if (spare >= 0) waters.splice(spare, 1);
    if (waters.length >= maxOwnWaters) throw Error(maxOwnWaters + " waters have settings of their own. Give one back to the world's settings first.");
    const { x: _x, z: _z, kind: _kind, ...rest } = at.kind === "pool" && sea ? structuredClone(sea) : ({} as OwnWater);
    if (rest.fx) delete rest.fx.surf;
    i = waters.push({ x: at.x, z: at.z, ...(at.kind === "sea" ? { kind: "sea" as const } : {}), ...rest }) - 1;
  }
  const w = waters[i]!, before = waterPaint(base, w), after = structuredClone(before);
  change(after);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const fx: Record<string, unknown> = { ...w.fx };
  for (const k of new Set([...Object.keys(before.waterFX ?? {}), ...Object.keys(after.waterFX ?? {})]) as Set<keyof NonNullable<Paint["waterFX"]>>) {
    if (same(before.waterFX?.[k], after.waterFX?.[k])) continue;
    if (after.waterFX?.[k] === undefined) delete fx[k];
    else fx[k] = after.waterFX[k];
  }
  w.fx = fx as OwnWater["fx"];
  if (after.water !== before.water && after.water) {
    w.look = after.water;
    delete w.shallow;
    delete w.deep;
  }
  for (const [slot, key] of [["water", "shallow"], ["deep", "deep"]] as const) {
    const c = after.finishes?.[slot]?.color;
    if (c === before.finishes?.[slot]?.color) continue;
    if (c === undefined) delete w[key];
    else w[key] = c;
  }
  return w;
}
