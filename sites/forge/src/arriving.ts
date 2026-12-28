/**
 * Explore, on arrival: where somebody stands and which way they look when they come down from the map to see what they made.
 * A few steps back from what was built last, facing it, on the nearest free ground. Nothing new since they were last on
 * foot: where they stood. It never refuses as long as there is any ground.
 */
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

/** What was built last, from above (m): its middle, how far it reaches from there, how high it is, and a mark that is another one after every change. */
export interface Built { x: number; z: number; reach: number; high: number; mark: string }
export interface Step { at: number; before?: Studio; after: Studio }

/** Wider things are looked at where the hand was last: from their far edge nobody would see what they did. */
const WHOLE_M = 24;
/** Only the newest changes are looked through: comparing whole layouts takes time. */
const STEPS_BACK = 8;

type Spot = [x: number, z: number, reach: number, high: number];
type Boxed = { x: number; z: number };
const m = (mm: number) => mm / 1000;
const point = (reach: number, high: number) => (o: Boxed): Spot[] => [[m(o.x), m(o.z), reach, high]];
const lists: { [K in keyof Studio]?: (o: never) => Spot[] } = {
  blocks: (b: Studio["blocks"][number]) => [[m(b.x + b.w / 2), m(b.z + b.d / 2), m(Math.hypot(b.w, b.d)) / 2, m(b.h)]],
  models: (a: NonNullable<Studio["models"]>[number]) => a.poses.slice(-1).flatMap(point(0.5, 1)),
  lights: point(0.5, 2),
  signs: point(0.5, 1.5),
  effects: point(0.5, 1),
  decals: point(0.5, 1),
  plants: point(1, 4),
  marks: (o: NonNullable<Studio["marks"]>[number]) => {
    const p = o.points.at(-1)!;
    return [[m(p[0]), m(p[2]), Math.min(m(o.radius), 6), 1]];
  },
};

/** One place for several things made in one go. */
function together(spots: Spot[]): Omit<Built, "mark"> {
  const low = [Infinity, Infinity], top = [-Infinity, -Infinity];
  let high = 0;
  for (const [x, z, reach, h] of spots) {
    low[0] = Math.min(low[0], x - reach); low[1] = Math.min(low[1], z - reach);
    top[0] = Math.max(top[0], x + reach); top[1] = Math.max(top[1], z + reach);
    high = Math.max(high, h);
  }
  const reach = Math.max(top[0] - low[0], top[1] - low[1]) / 2;
  if (reach > WHOLE_M / 2) {
    const [x, z, own, h] = spots.at(-1)!;
    return { x, z, reach: Math.min(own, WHOLE_M / 2), high: h };
  }
  return { x: (low[0] + top[0]) / 2, z: (low[1] + top[1]) / 2, reach, high };
}

/** What this change put there and still stands, or nothing: something taken away is nothing to look at. */
function madeBy(step: Step, now: Studio | undefined): Omit<Built, "mark"> | undefined {
  const spots: Spot[] = [];
  for (const key of Object.keys(lists) as (keyof typeof lists)[]) {
    const after = step.after[key] as object[] | undefined, before = step.before?.[key] as object[] | undefined;
    if (!after?.length || after === before) continue;
    const old = new Set(before?.map((o) => JSON.stringify(o)));
    const added = after.filter((o) => !old.has(JSON.stringify(o)));
    if (!added.length) continue;
    const stands = step.after === now ? null : new Set((now?.[key] as object[] | undefined)?.map((o) => JSON.stringify(o)));
    for (const o of added) if (!stands || stands.has(JSON.stringify(o))) spots.push(...(lists[key] as (o: object) => Spot[])(o));
  }
  return spots.length ? together(spots) : undefined;
}

function strokeSpot(s: Stroke): Omit<Built, "mark"> {
  const p = s.pointsMm.at(-1)!;
  return { x: m(p[0]), z: m(p[2]), reach: Math.min(m(s.radiusMm), WHOLE_M / 2), high: Math.min(m(s.radiusMm), 6) };
}

/**
 * What was built last in this visit. `steps` are the layout's changes in their order (the undo list up to now), `from` the
 * number of strokes the world was opened with.
 */
export function lastBuilt(recipe: Pick<Recipe, "edits" | "studio">, steps: readonly object[], from: number): Built | undefined {
  let strokes = recipe.edits.length;
  for (let i = steps.length - 1, left = STEPS_BACK; i >= 0 && left > 0; i--, left--) {
    const step = steps[i] as Partial<Step>;
    if (strokes > Math.max(from, step.at!)) break;
    // Water mended, a height map, another size: no one place.
    if (typeof step.after !== "object" || !("blocks" in step.after)) continue;
    const found = madeBy(step as Step, recipe.studio);
    if (found) return { ...found, mark: "step " + i + " " + step.at };
  }
  const last = recipe.edits.at(-1);
  return last && strokes > from ? { ...strokeSpot(last), mark: "stroke " + last.id } : undefined;
}

/** The way to look from one place to another, in degrees as the kit turns people (0 looks along −Z). */
export const facing = (from: Boxed, to: Boxed) => (Math.atan2(from.x - to.x, from.z - to.z) * 180) / Math.PI;

const TURNS = 16;
/** Places to try, best first: round what was built from the side they come from, or round where they stood. */
export function* places(stood: Boxed, built: Built | undefined, half: number): Generator<Boxed> {
  const at = built ?? stood;
  // Near enough to see it, far enough to see it whole.
  const near = built ? built.reach + Math.min(8, Math.max(2.5, built.high)) : 0;
  const side = built && Math.hypot(stood.x - at.x, stood.z - at.z) > 0.01 ? Math.atan2(stood.z - at.z, stood.x - at.x) : Math.PI / 2;
  if (!built) yield { x: stood.x, z: stood.z };
  for (let out = built ? 0 : 0.5; near + out < half * 3; out = Math.max(out + 1, out * 1.5))
    for (let i = 0; i < TURNS; i++) {
      const a = side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((2 * Math.PI) / TURNS), r = near + out;
      const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
      if (Math.max(Math.abs(x), Math.abs(z)) < half) yield { x, z };
    }
}

/** How good a place is: 2 open ground with a view of it, 1 somewhere one can stand, 0 nowhere. */
export type Look = (x: number, z: number) => { y: number; good: 0 | 1 | 2 };
/** How long to go on looking for a good place once one is known that will do, in ms: the picture stands still meanwhile. */
export const LOOK_MS = { page: 25, headset: 6 };
/**
 * The first good place, else the first one can stand on at all. The clock starts after the first look, which works out the
 * ground after a change and is needed anyway. Without any place to stand it goes on: arriving late is better than nowhere.
 */
export function standAt(stood: Boxed, built: Built | undefined, half: number, look: Look, ms = Infinity, now = () => performance.now()): { x: number; y: number; z: number } | undefined {
  let second: { x: number; y: number; z: number } | undefined, until: number | undefined;
  for (const { x, z } of places(stood, built, half)) {
    const { y, good } = look(x, z);
    if (good === 2) return { x, y, z };
    if (good) second ??= { x, y, z };
    until ??= now() + ms;
    if (second && now() >= until) break;
  }
  return second;
}

/** How long the words on walking stand there after an arrival. */
export const WALK_WORDS_MS = 10_000;
/** In a headset the hands know: nothing is said there. */
export const walkWords = (touch: boolean, sinceMs: number) =>
  sinceMs < WALK_WORDS_MS
    ? touch ? "Drag to look, tap the ground to walk" : "W A S D to walk, drag to look"
    : touch ? "Edit takes you back to building" : "Escape or F2 to return";
