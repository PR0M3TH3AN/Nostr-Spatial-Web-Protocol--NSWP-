/**
 * What characters say, when two changed it without knowing of each other, each on a device of their own. As with the characters
 * (character-join.ts), what the later one did goes onto what is there by now: line by line, so that both keep what they wrote.
 */
import { fitsScene, sceneLimit, speakerLimit, type Line, type Scene, type Speaker } from "./story-data.js";
import { text } from "./workshop-names.js";

type Named = { id: number };
const alike = (a: unknown, b: unknown) => a === b || text(a) === text(b);
const byId = <T extends Named>(list: readonly T[]) => new Map(list.map((v) => [v.id, v]));
/** `now` with the settings that somebody changed from `from` to `to`. Those of one group only make sense together. */
function set<T extends object>(from: T, to: T, now: T, groups: readonly (readonly (keyof T)[])[]): T {
  const next = { ...now };
  for (const keys of groups) if (keys.some((k) => !alike(from[k], to[k]))) for (const k of keys) if (to[k] === undefined) delete next[k]; else next[k] = to[k];
  return next;
}
function free(id: number, used: ReadonlySet<number>) {
  while (used.has(id)) id = (id % 2147483647) + 1;
  return id;
}
/** Lists whose order says nothing. */
function join<T extends Named>(was: readonly T[], is: readonly T[], now: readonly T[], most: number, both: (from: T, to: T, now: T) => T | undefined, again = true): T[] | undefined {
  const before = byId(was), after = byId(is), used = new Set([...was, ...now].map((v) => v.id));
  // One that somebody took away isn't brought back by changing it.
  const out = now.filter((v) => !before.has(v.id) || after.has(v.id)).flatMap((v) => {
    const from = before.get(v.id), to = after.get(v.id);
    return from && to && !alike(from, to) ? both(from, to, v) ?? [] : [v];
  });
  for (const v of is) {
    if (before.has(v.id)) continue;
    const there = out.find((o) => o.id === v.id);
    if (there && (!again || alike(there, v)) || out.length >= most) continue;
    const id = free(v.id, used);
    used.add(id);
    out.push(id === v.id ? v : { ...v, id });
  }
  return out.length ? out : undefined;
}

function joinLines(was: readonly Line[], is: readonly Line[], now: readonly Line[], fits: (lines: Line[]) => boolean): Line[] {
  const before = byId(was), after = byId(is), there = byId(now), used = new Set([...was, ...is, ...now].map((l) => l.id));
  const lines = new Map<number, Line>(), names = new Map<number, number>(), added: number[] = [];
  for (const l of now) {
    const from = before.get(l.id), to = after.get(l.id);
    if (!from || to) lines.set(l.id, from && to ? set(from, to, l, [["text"], ["by", "to"]]) : l);
  }
  for (const l of is) {
    const theirs = there.get(l.id);
    if (before.has(l.id) || (theirs && alike(theirs, l))) continue;
    const id = theirs ? free(l.id, used) : l.id;
    used.add(id); names.set(l.id, id); added.push(id);
    lines.set(id, { ...l, id });
  }
  const mine = is.map((l) => names.get(l.id) ?? l.id).filter((id) => lines.has(id)), theirs = now.map((l) => l.id).filter((id) => lines.has(id));
  // Whoever changed the order has their order. What the other one added stands behind the line it stood behind.
  const kept = (list: readonly Line[]) => list.filter((l) => before.has(l.id) && after.has(l.id)).map((l) => l.id).join();
  const [first, second] = kept(was) !== kept(is) ? [mine, theirs] : [theirs, mine], order = [...first];
  second.forEach((id, i) => {
    if (!order.includes(id)) order.splice(i ? order.indexOf(second[i - 1]!) + 1 : 0, 0, id);
  });
  const all = () => order.map((id) => lines.get(id)!);
  while (added.length && !fits(all())) order.splice(order.indexOf(added.pop()!), 1);
  // Two that made one line longer each: what was there first stays.
  return fits(all()) ? all() : [...now];
}

/** Without a line left a scene is gone. */
export const joinScenes = (was: readonly Scene[] = [], is: readonly Scene[] = [], now: readonly Scene[] = []) =>
  join(was, is, now, sceneLimit, (from, to, v) => {
    const next = set(from, to, v, [["at"], ["when", "channel"]]), lines = joinLines(from.lines, to.lines, v.lines, (l) => fitsScene({ ...next, lines: l }));
    return lines.length ? { ...next, lines } : undefined;
  });
/** The number is the character's: a second voice under it would be nobody's. */
export const joinSpeakers = (was: readonly Speaker[] = [], is: readonly Speaker[] = [], now: readonly Speaker[] = []) =>
  join(was, is, now, speakerLimit, (from, to, v) => set(from, to, v, [["name"], ["voice"]]), false);
