/**
 * An edit that was made while somebody else's came in: the same change in the world as it is now. Pieces go by names here, never by
 * their place in a list, so what points at one still points at it. Where its ground or its target has gone, it says so instead.
 */
import { joinCast } from "./character-join.js";
import { difference, applyEdit, editBytes, separate, type Edit } from "./collaboration.js";
import { storyClash } from "./story-join.js";
import { corners } from "./voxel/face-edit.js";
import { strokeBox } from "./voxel/field.js";
import { toPlan } from "./voxel/frame.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import { contains } from "./voxel/sketch.js";
import { studio, type Block, type Studio } from "./voxel/studio.js";
import { readWorld, writeWorld } from "./stream-state.js";
import { allSorts, listOf, Names, text, type Content } from "./workshop-names.js";
import { replay, stepsBetween } from "./workshop-records.js";

/** Why it can't go in any more. The number goes over the line. */
export const whys = ["other", "ground", "gone", "changed", "stood"] as const;
export type Why = (typeof whys)[number];
export const whyWords: Record<Why, string> = {
  other: "Your last change couldn't go in. Try again.",
  ground: "The ground there just changed. Press again.",
  gone: "What you changed was just taken away.",
  changed: "Somebody just changed that too. Try again.",
  stood: "What it was meant for was just taken away.",
};

const drawn = ({ id: _, ...s }: Stroke) => text(s);
/** The strokes that one of them has and the other hasn't. */
function apart(a: Recipe, b: Recipe): Stroke[] {
  if (a.edits === b.edits) return [];
  const count = new Map<string, number>(), out: Stroke[] = [];
  for (const s of a.edits) count.set(drawn(s), (count.get(drawn(s)) ?? 0) + 1);
  for (const s of b.edits) { const n = count.get(drawn(s)) ?? 0; if (n) count.set(drawn(s), n - 1); else out.push(s); }
  for (const s of a.edits) { const n = count.get(drawn(s)) ?? 0; if (n) { count.set(drawn(s), n - 1); out.push(s); } }
  return out;
}
/** Millimeters from a face at which something still hangs on it or stands on it. */
const reach = 120;
const placed = (c: Content) => typeof c.x === "number" && typeof c.y === "number" && typeof c.z === "number" ? (c as { x: number; y: number; z: number }) : undefined;
function touches(b: Block, p: { x: number; y: number; z: number }) {
  if (p.y < b.y - reach || p.y > b.y + b.h + b.thickness + reach) return false;
  const q = toPlan(b.frame, p.x, p.z, true);
  return contains(corners(b), q.x, q.z, reach);
}

// Characters share one list in a record. The two orders of applying a
// move and a turn agree, but two moves to different places do not.
function castConflict(was: Studio["cast"] = [], mine: Studio["cast"] = [], now: Studio["cast"] = []): Why | undefined {
  const merged = joinCast(was, mine, now), other = joinCast(was, now, mine);
  for (const old of was) {
    const byId = (a: typeof old) => a.id === old.id;
    const next = mine.find(byId), here = now.find(byId);
    if (text(old) === text(next)) continue;
    if (!here) return "gone";
    if (!next ? text(old) !== text(here) : text(merged?.find(byId)) !== text(other?.find(byId))) return "changed";
  }
  const added = mine.filter(a => !was.some(b => b.id === a.id));
  const kept = now.filter(a => !was.some(b => b.id === a.id) || mine.some(b => b.id === a.id));
  if ((merged?.length ?? 0) < kept.length + added.filter(a => !kept.some(b => text(a) === text(b))).length) return "other";
}

/** `from`: the world it was made in. `own`: what came since is one's own as well, so the later one counts. */
export function onto(edit: Edit, from: Recipe, now: Recipe, own = false): Edit | Why {
  if (from === now) return edit;
  if ("remove" in edit) return now.edits.some((s) => s.id === edit.remove) ? edit : "gone";
  const strokes = apart(from, now);
  if ("stroke" in edit) {
    const { stroke } = edit, over = strokes.filter((s) => !separate(stroke, s));
    // A lift of the landscape goes with the ground, wherever that is now. One in space, or one that carries what it found there, doesn't.
    return !own && over.length && (!stroke.profile?.pitchMm || stroke.flow) ? "ground" : edit;
  }
  // Both sides follow the same pieces, each in a table of its own: the one must not know what the other let go of.
  const who = { name: "", kind: "person" } as const, mine = new Names(), theirs = new Names(), first = mine.author(who), me = mine.author(who);
  mine.followAll({ ...from, edits: [], studio: undefined }, from, first);
  for (const sort of allSorts) theirs.put(from, sort, listOf(from, sort).map((i) => mine.of(i.piece)!));
  const was = readWorld(from, (piece) => mine.of(piece)!).lists;
  theirs.followAll(from, now, theirs.author(who));
  const here = readWorld(now, (piece) => theirs.of(piece)!), { lists } = here, made = applyEdit(from, edit);
  mine.followAll(from, made, me);
  const steps = stepsBetween(was, readWorld(made, (piece) => mine.of(piece)!).lists);
  const left = own ? [] : [...was.block].filter(([n, c]) => { const at = lists.block.get(n); return !at || text(at) !== text(c); }).map(([, c]) => c as unknown as Block);
  const ground = own ? [] : strokes.map(strokeBox);
  for (const step of steps) {
    const [op, what, n, value] = step;
    if (what === "rest" && !own) {
      if (n === "cast" || n === "scenes" || n === "people") {
        const conflict = n === "cast" && castConflict(from.studio?.cast, made.studio?.cast, now.studio?.cast) || storyClash(from.studio ?? {}, made.studio ?? {}, now.studio ?? {});
        if (conflict) return conflict;
      } else if (n !== "paint" && text(was.rest.get(n)) !== text(lists.rest.get(n)) &&
                 text(lists.rest.get(n)) !== text(op === "cut" ? undefined : value)) return "changed";
    }
    if (op === "add") {
      const p = what === "model" || what === "rest" || what === "joint" || what === "stroke" ? undefined : placed(value);
      if (p && ground.some(([x0, y0, z0, x1, y1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > y0 - reach && p.y < y1 + reach)) return "ground";
      if (p && what !== "block" && left.some((b) => touches(b, p) && !steps.some((s) => s[1] === "block" && s[2] === n))) return "stood";
      if (what === "joint" && (value as unknown as string[]).some((b) => !lists.block.has(b) && !steps.some((s) => s[0] === "add" && s[2] === b))) return "stood";
      continue;
    }
    // Settings, paint, characters and what they say are put together where they are put in.
    if (what === "rest" || what === "model") continue;
    const at = lists[what].get(n);
    if (!at) return "gone";
    if (!own && text(at) !== text(op === "cut" ? value : step[4])) return "changed";
  }
  // Of a model they took away meanwhile, this is one more copy.
  for (const [op, what, , value] of steps) if (op !== "cut" && what === "thing" && !lists.model.has(value.hash as string)) lists.model.set(value.hash as string, was.model.get(value.hash as string)!);
  const kept = steps.filter(([op, what, n]) => op !== "cut" || what !== "model" || ![...lists.thing.values()].some((c) => c.hash === n));
  let out;
  try { out = writeWorld(replay(here, [{ v: 1, n: mine.next(me), by: me, at: 0, on: "", steps: kept }])); } catch { return "other"; }
  // What points at something that has gone would go with it.
  const stand = new Set(out.names.effect);
  if (steps.some(([op, what, n]) => op !== "cut" && what === "effect" && !stand.has(n))) return "stood";
  const next = difference(now.studio ?? studio(), out.recipe.studio ?? studio());
  return new TextEncoder().encode(JSON.stringify(next)).length > editBytes ? "other" : next;
}
