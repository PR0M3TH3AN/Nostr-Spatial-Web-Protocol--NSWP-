/**
 * What characters say, when two changed it without knowing of each other, each on a device of their own. As with the characters
 * (character-join.ts), what the later one did goes onto what is there by now: line by line, so that both keep what they wrote.
 *
 * Numbers: whoever writes takes one by chance. Where two took the same, the later one's gets the next that is free, and what its
 * maker changes in it afterwards still finds it. Order: a new line stands behind the line it was put behind, the earlier maker's
 * first; whoever moved lines has the order they made.
 */
import type { ChrAnchor } from "./character-level-data.js";
import { fitsScene, namedHere, sceneLimit, sceneOf, peopleLimit, personOf, type Kept, type Line, type Scene, type Person } from "./story-data.js";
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
function free(id: number, used: Set<number>) {
  while (used.has(id)) id = (id % 2147483647) + 1;
  used.add(id);
  return id;
}
/** `was` and `is` with the numbers that things got here since: one that stands in `now` as it was, but under another number. */
function renumbered<T extends Named>(was: readonly T[], is: readonly T[], now: readonly T[]): [readonly T[], readonly T[]] {
  const before = byId(was), there = byId(now), to = new Map<number, number>();
  for (const v of was) {
    const here = there.get(v.id);
    if (here && alike(here, v)) continue;
    const twin = now.find((n) => !before.has(n.id) && alike({ ...n, id: v.id }, v));
    if (twin) to.set(v.id, twin.id);
  }
  if (!to.size) return [was, is];
  const taken = new Set(to.values()), used = new Set([...was, ...is, ...now].map((v) => v.id));
  const other = (v: T) => (to.has(v.id) ? { ...v, id: to.get(v.id)! } : taken.has(v.id) ? { ...v, id: free(v.id, used) } : v);
  return [was.map((v) => (to.has(v.id) ? { ...v, id: to.get(v.id)! } : v)), is.map(other)];
}

/** Lists whose order says nothing. */
function join<T extends Named>(was: readonly T[], is: readonly T[], now: readonly T[], most: number, both: (from: T, to: T, now: T) => T | undefined, again = true): T[] | undefined {
  if (again) [was, is] = renumbered(was, is, now);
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
    out.push(id === v.id ? v : { ...v, id });
  }
  return out.length ? out : undefined;
}

/** One changed the words, the other put a finished sound of the old ones beside them: the sound goes. */
function heard(line: Line, ...from: Line[]): Line {
  if (line.clip === undefined || from.some((l) => l.clip === line.clip && l.text === line.text && l.by === line.by)) return line;
  const { clip, clipMs, ...rest } = line;
  return rest;
}

function joinLines(was: readonly Line[], is: readonly Line[], now: readonly Line[], fits: (lines: Line[]) => boolean): Line[] {
  [was, is] = renumbered(was, is, now);
  const before = byId(was), after = byId(is), there = byId(now), used = new Set([...was, ...is, ...now].map((l) => l.id));
  const lines = new Map<number, Line>(), names = new Map<number, number>(), added: number[] = [];
  for (const l of now) {
    const from = before.get(l.id), to = after.get(l.id);
    if (!from || to) lines.set(l.id, from && to ? heard(set(from, to, l, [["text"], ["by", "to"], ["clip", "clipMs"]]), l, to) : l);
  }
  for (const l of is) {
    const theirs = there.get(l.id);
    if (before.has(l.id) || (theirs && alike(theirs, l))) continue;
    const id = theirs ? free(l.id, used) : l.id;
    names.set(l.id, id); added.push(id);
    lines.set(id, { ...l, id });
  }
  const mine = is.map((l) => names.get(l.id) ?? l.id).filter((id) => lines.has(id)), theirs = now.map((l) => l.id).filter((id) => lines.has(id));
  const kept = (list: readonly Line[]) => list.filter((l) => before.has(l.id) && after.has(l.id)).map((l) => l.id).join();
  const [first, second] = kept(was) !== kept(is) ? [mine, theirs] : [theirs, mine], order = [...first];
  second.forEach((id, i) => {
    if (order.includes(id)) return;
    let at = i ? order.indexOf(second[i - 1]!) + 1 : 0;
    // Behind what the earlier one put at the same place.
    if (second === mine) while (at < order.length && !before.has(order[at]!) && !added.includes(order[at]!)) at++;
    order.splice(at, 0, id);
  });
  const all = () => order.map((id) => lines.get(id)!);
  while (added.length && !fits(all())) order.splice(order.indexOf(added.pop()!), 1);
  // Two that made one line longer each: what was there first stays.
  return fits(all()) ? all() : [...now];
}

type List = readonly Kept[];
/** Without a line left a scene is gone. What can't be read is taken as it is. */
export const joinScenes = (was: List = [], is: List = [], now: List = []): Kept[] | undefined =>
  join(was as Scene[], is as Scene[], now as Scene[], sceneLimit, (from, to, v) => {
    const [a, b, c] = [from, to, v].map(sceneOf);
    if (!a || !b || !c) return to;
    [from, to, v] = [a, b, c];
    const next = set(from, to, v, [["at"], ["when", "channel"]]), lines = joinLines(from.lines, to.lines, v.lines, (l) => fitsScene({ ...next, lines: l }));
    return lines.length ? { ...next, lines } : undefined;
  });
const person = (v?: Kept) => (v ? personOf(v) : undefined);
/**
 * The number is the character's, so there is one entry for it. Two that made it at once give what each other's lacks: what was there
 * first stays. Somebody with just a name is gone from the list with that name, but the voice that another one gave them stays.
 */
export function joinPeople(was: List = [], is: List = [], now: List = []): Kept[] | undefined {
  const named = (was as Person[]).filter((p) => personOf(p) && !p.voice), empty = new Set<Kept>();
  const whole = (list: List) => [...list as Person[], ...named.filter((p) => !(list as Person[]).some((v) => v.id === p.id)).map(({ id }): Person => { const p = { id }; empty.add(p); return p; })];
  const fields = (p: Person) => personOf(p) || empty.has(p), old = byId(was as Person[]), mine = byId(is as Person[]);
  const out = join(was as Person[], whole(is), whole(now), peopleLimit + named.length, (from, to, v) => {
    if (![from, to, v].every(fields)) return to;
    const next = set(from, to, v, [["name"], ["voice"]]);
    return next.name || next.voice ? next : undefined;
  }, false)?.filter((p) => !empty.has(p)).map((p) => {
    const other = old.has(p.id) ? undefined : person(mine.get(p.id));
    return other && person(p) && !alike(other, p) ? { ...other, ...p } : p;
  }).slice(0, Math.max(peopleLimit, now.length));
  return out?.length ? out : undefined;
}

type Story = { cast?: readonly ChrAnchor[]; scenes?: Kept[]; people?: Kept[] };
type Clash = "gone" | "changed" | "stood" | "other" | undefined;
/** Both changed it, and not to the same. */
const clash = (was: unknown, mine: unknown, now: unknown) => !alike(was, mine) && !alike(was, now) && !alike(mine, now);
function clashing<T extends Named>(was: readonly T[], mine: readonly T[], now: readonly T[], both: (from: T, to: T, here: T) => Clash): Clash {
  const after = byId(mine), there = byId(now);
  for (const from of was) {
    const to = after.get(from.id), here = there.get(from.id);
    if (alike(from, to) || !to && !here) continue;
    if (!here) return "gone";
    const why = to ? both(from, to, here) : alike(from, here) ? undefined : "changed";
    if (why) return why;
  }
  return;
}
function sceneClash(from: Scene, to: Scene, here: Scene): Clash {
  const [a, b, c] = [from, to, here].map(sceneOf);
  if (!a || !b || !c) return alike(from, here) ? undefined : "changed";
  if (clash(a.at, b.at, c.at) || clash([a.when, a.channel ?? 0], [b.when, b.channel ?? 0], [c.when, c.channel ?? 0])) return "changed";
  const why = clashing(a.lines, b.lines, c.lines, (l, m, n) => (clash(l.text, m.text, n.text) || clash([l.by, l.to ?? 0], [m.by, m.to ?? 0], [n.by, n.to ?? 0]) ? "changed" : undefined));
  if (why) return why;
  const all = [a, b, c].map((s) => new Set(s.lines.map((l) => l.id))), order = (s: Scene) => s.lines.map((l) => l.id).filter((id) => all.every((ids) => ids.has(id)));
  if (clash(order(a), order(b), order(c))) return "changed";
  // Longer than a scene can be, with what the other one wrote in it.
  const lines = sceneOf(joinScenes([a], [b], [c])?.[0] ?? {})?.lines ?? [], old = byId(a.lines);
  return b.lines.every((l) => old.get(l.id)?.text === l.text || lines.some((n) => n.text === l.text && (n.id === l.id || n.by === l.by))) ? undefined : "other";
}
/**
 * Why `mine`, made from `was`, can't go into `now` as it was meant, while people build together: nobody's words are lost there without
 * a line that says so. Two who write in two scenes, or two lines of one, are in nobody's way.
 */
export function storyClash(was: Story, mine: Story, now: Story): Clash {
  const why = clashing((was.scenes ?? []) as Scene[], (mine.scenes ?? []) as Scene[], (now.scenes ?? []) as Scene[], sceneClash);
  if (why) return why;
  const [a, b, c] = [was, mine, now].map((s) => byId((s.people ?? []) as Person[]));
  for (const id of new Set([...a.keys(), ...b.keys()])) for (const k of ["name", "voice"] as const) if (clash(a.get(id)?.[k], b.get(id)?.[k], c.get(id)?.[k])) return "changed";
  // Somebody who was taken away has nothing to say any more, whoever of the two did that.
  const ids = (s: Story) => new Set((s.cast ?? []).map((v) => v.id)), [had, kept, here] = [was, mine, now].map(ids);
  const fresh = (s: Story) => { const old = [...(was.scenes ?? []), ...(was.people ?? [])], named = (list?: Kept[]) => (list ?? []).filter((v) => !old.some((o) => alike(o, v))); return namedHere({ scenes: named(s.scenes), people: named(s.people) }); };
  const named = fresh(mine), theirs = fresh(now);
  for (const id of had) {
    if (!here.has(id) && named.has(id)) return "stood";
    if (!kept.has(id) && theirs.has(id)) return "changed";
  }
  // A world has room for so many.
  const words = (s: Kept) => text({ ...s, id: 0 }), old = byId((was.scenes ?? []) as Scene[]), scenes = new Set(joinScenes(was.scenes, mine.scenes, now.scenes)?.map(words)), people = byId((joinPeople(was.people, mine.people, now.people) ?? []) as Person[]);
  return (mine.scenes ?? []).some((s) => !old.has((s as Scene).id) && !scenes.has(words(s))) || [...b].some(([id, p]) => !alike(a.get(id), p) && !people.has(id)) ? "other" : undefined;
}
