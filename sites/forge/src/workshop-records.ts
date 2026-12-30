/**
 * What a command did, as one record: plain JSON, in the form the streamed saves are to write. Pieces go by their lasting
 * names, never by their place in a list, and `was` tells how a piece stood before, so that a job can be taken back or
 * shown without opening an older version. How a whole world is read and written by names: stream-state.ts.
 */
import { joinCast } from "./character-join.js";
import { joinScenes, joinPeople } from "./story-join.js";
import { laterPaint, LOOKS, Numbers, ownOf } from "./effect-join.js";
import { farScenery } from "./far-switch.js";
import { numberOf } from "./lasting-table.js";
import type { Asset } from "./studio-assets.js";
import type { Studio } from "./voxel/studio.js";
import { allSorts, items, same, type Author, type Content, type Names } from "./workshop-names.js";
export { numberOf };

/**
 * The lists a step can speak of, said once. Two of them the recipe can't hold as they are here: a `joint` is a pair of
 * places in the list of blocks there and a pair of names here, and a `model` is named by its hash. A `thing` is one copy:
 * its pose and its model's hash. A `rest` is one setting of the world, by its field: `{ is }`.
 */
export const whats = ["rest", "model", ...allSorts, "joint"] as const;
export type What = (typeof whats)[number];
/** `after`: the name it stands behind, "" for the first place. Left out: at the end. */
export type RecordStep = ["add", What, string, Content, string?] | ["set", What, string, Content, Content] | ["cut", What, string, Content];
/**
 * `n`: from the same count as the pieces' names. `by`: the author's tag, `who`: what a version doesn't know of them yet.
 * `prev`: the number of the same author's edit before it, 0 for their first. Pieces are counted along, so a missing edit
 * couldn't be told from a gap in the numbers. A saved edit has one.
 * `knew`: the last edit of each other author that its page took up since that one; left out where there is none. What it
 * was built on is there if all of these are, and theirs in turn.
 * `t`: one more than any edit its page knew of, so that what was built on something always comes after it, whatever the
 * clocks say; a saved edit has one. `at`: seconds, to be shown. `on`: the version this began from (`stampOf`), or "".
 */
export type EditRecord = { v: 1; n: string; by: string; who?: Author; prev?: number; knew?: Record<string, number>; t?: number; at: number; on: string; job?: string; steps: RecordStep[] };

export type Lists = Record<What, Map<string, Content>>;
type Hold = { effect: number; as: "studioBody" | "studioFace"; thing: string };
const landscape = ["marks","atmosphere","azimuth"] as const;
const settings = [...(farScenery ? ["backdrop"] as const : []), "ranger", "rules", "dive", "atmosphere", "climate", "light", "sounds", "paint", "sky", "sun", "fill", "azimuth", "surface"] as const;
/** A layout by names. `done`: the last record of each author in it. */
export type State = { scene?: boolean; rest: Studio; lists: Lists; holds: Hold[]; done: Record<string, number> };

export function read(s: Studio, names: Names, done: State["done"] = {}): State {
  const lists = Object.fromEntries(whats.map((w) => [w, new Map()])) as Lists, name = (piece: object) => names.of(piece)!;
  for (const i of items(s, names.active)) lists[i.sort].set(name(i.piece), i.content);
  for (const a of s.models ?? []) lists.model.set(a.hash, a.model as unknown as Content);
  for (const pair of s.joints ?? []) { const both = pair.map((i) => name(s.blocks[i])).sort(); lists.joint.set(both.join("+"), both as unknown as Content); }
  if (names.active.includes("effect")) {
    for (const k of settings) if (s[k] !== undefined) lists.rest.set(k, { is: s[k] });
    // A removal must never move an attachment to the next fixture or copy.
    for (const e of s.effects ?? []) {
      const value: Content = { ...e };
      for (const k of ["support", "pinA", "pinB"] as const) if (e[k]) value[k] = name(s.effects![e[k]! - 1]);
      for (const k of ["studioBody", "studioFace"] as const) {
        const ref = e[k];
        if (ref) value[k] = { ...ref, copy: name(s.models!.find(a => a.hash === ref.hash)!.poses[ref.copy]) };
      }
      lists.effect.set(name(e), value);
    }
    return { scene: true, rest: s, lists, holds: [], done };
  }
  // Effects point at a copy by its place in the list.
  const holds = (s.effects ?? []).flatMap((e, effect) => (["studioBody", "studioFace"] as const).flatMap((as): Hold[] => {
    const pose = e[as] && s.models?.find((a) => a.hash === e[as]!.hash)?.poses[e[as]!.copy];
    return pose ? [{ effect, as, thing: name(pose) }] : [];
  }));
  for(const k of landscape)if(s[k]!==undefined)lists.rest.set(k,{is:s[k]});
  return { rest: s, lists, holds, done };
}
/** The layout again, unchecked, in the order of the names. */
export function write({ rest, lists, holds, scene }: State): Studio {
  const { blocks: _b, lights: _l, plants: _p, signs: _s, decals: _d, models: _m, joints: _j, ...other } = rest;
  const all = <T>(w: What) => [...lists[w].values()] as unknown as T[], some = (key: string, list: unknown[]) => (list.length ? { [key]: list } : {});
  const at = new Map([...lists.block.keys()].map((n, i) => [n, i])), copies = new Map<string, number>(), models = new Map(all<Asset["model"]>("model").map((model, i) => { const hash = [...lists.model.keys()][i]; return [hash, { hash, model, poses: [] } as Asset]; }));
  for (const [name, { hash, ...pose }] of lists.thing) copies.set(name, models.get(hash as string)!.poses.push(pose as unknown as Asset["poses"][number]) - 1);
  const joints = all<[string, string]>("joint").map((pair) => pair.map((n) => at.get(n)!)).filter((pair) => !pair.includes(undefined!));
  if(!scene)for(const k of landscape){
    if(lists.rest.has(k))Object.assign(other,{[k]:lists.rest.get(k)!.is});
    else delete other[k];
  }
  let effects = rest.effects && [...rest.effects];
  if (scene) {
    for (const k of settings) {
      delete other[k];
      if (lists.rest.has(k)) Object.assign(other, { [k]: lists.rest.get(k)!.is });
    }
    delete other.marks;
    delete other.effects;
    if (lists.mark.size) other.marks = all("mark");
    const positions = new Map([...lists.effect.keys()].map((n, i) => [n, i + 1]));
    effects = lists.effect.size ? [...lists.effect.values()].map(site => {
      const v = { ...site };
      for (const k of ["support", "pinA", "pinB"]) if (v[k]) {
        const index = positions.get(v[k] as string);
        if (!index) throw Error("Something is attached to that effect. Detach it first.");
        v[k] = index;
      }
      for (const k of ["studioBody", "studioFace"]) if (v[k]) {
        const ref = v[k] as Content, copy = copies.get(ref.copy as string);
        if (copy === undefined) throw Error("That thing has physics or paint of its own. It can only be removed by hand.");
        v[k] = { ...ref, copy };
      }
      return v as unknown as NonNullable<Studio["effects"]>[number];
    }) : undefined;
  }
  for (const { effect, as, thing } of holds) {
    if (!copies.has(thing)) throw Error("That thing has physics or paint of its own. It can only be removed by hand.");
    effects![effect] = { ...effects![effect], [as]: { ...effects![effect][as], copy: copies.get(thing)! } };
  }
  return { ...other, blocks: all("block"), lights: all("light"), ...some("plants", all("plant")), ...some("signs", all("sign")), ...some("decals", all("decal")), ...some("models", [...models.values()].filter((a) => a.poses.length)), ...some("joints", joints), ...(effects ? { effects } : {}) } as Studio;
}

/**
 * The steps from one state to another. `only`: these names, and the models; what else changed is somebody else's.
 * A piece that changed its place in its list is taken out and put back there.
 */
export function stepsBetween(was: Lists, now: Lists, only?: ReadonlySet<string>): RecordStep[] {
  return whats.flatMap((w) => {
    const a = was[w], b = now[w], steps: RecordStep[] = [], mine = (n: string) => !only || w === "model" || only.has(n);
    // The order of passages follows from the rooms', and settings have none.
    const loose = w === "joint" || w === "rest", moved = only || loose ? undefined : movedIn(a, b);
    for (const [n, from] of a) {
      if (!mine(n)) continue;
      const to = b.get(n);
      if (!to || moved?.has(n)) steps.push(["cut", w, n, from]);
      else if (from !== to && !same(from, to)) steps.push(["set", w, n, to, from]);
    }
    const added = (n: string) => !a.has(n) || !!moved?.has(n);
    let last = "", behind = "";
    for (const n of b.keys()) if (!added(n)) last = n;
    let ended = !last || loose;
    for (const [n, to] of b) {
      if (added(n) && mine(n)) steps.push(ended ? ["add", w, n, to] : ["add", w, n, to, behind]);
      if (n === last) ended = true;
      behind = n;
    }
    return steps;
  });
}
/** The names in both that have to move, so that the others can stay as they are. */
function movedIn(a: Map<string, Content>, b: Map<string, Content>): Set<string> | undefined {
  const at = new Map<string, number>();
  for (const n of b.keys()) if (a.has(n)) at.set(n, at.size);
  const all = [...a.keys()].filter((n) => at.has(n)), places = all.map((n) => at.get(n)!);
  if (places.every((p, i) => p === i)) return;
  // The longest row of them that is in order already.
  const ends: number[] = [], before: number[] = [];
  places.forEach((p, i) => {
    let lo = 0, hi = ends.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (places[ends[mid]] < p) lo = mid + 1; else hi = mid; }
    before[i] = lo ? ends[lo - 1] : -1;
    ends[lo] = i;
  });
  const moved = new Set(all);
  for (let i = ends.at(-1)!; i >= 0; i = before[i]) moved.delete(all[i]);
  return moved;
}

type Painted = Studio["paint"];
export const isPaint = ([, what, name]: RecordStep) => what === "rest" && name === "paint", paintIn = (lists: Lists) => lists.rest.get("paint")?.is as Painted;
/** The paint before a step and after it. */
export const paints = (step: RecordStep) => { const is = step[3].is as Painted; return step[0] === "cut" ? { was: is, is: undefined } : { is, was: step[0] === "set" ? ((step[4] as Content).is as Painted) : undefined }; };
const looksIn = ([, what, name, value]: RecordStep) => (what === "rest" && name === LOOKS ? (value.is as Painted) : undefined);
const paintNow = (lists: Lists, is: Painted) => { if (is) lists.rest.set("paint", { is }); else lists.rest.delete("paint"); };
/** Lists in which every step says all of it, though it changed one of them: the characters, what they say, and who they are. */
const joined = { cast: joinCast, scenes: joinScenes, people: joinPeople };
type Joined = keyof typeof joined;
const joins = ([, what, name]: RecordStep) => what === "rest" && Object.hasOwn(joined, name);
function putJoined(lists: Lists, [op, , name, value, from]: RecordStep) {
  const told = value.is, now = lists.rest.get(name)?.is, join = joined[name as Joined] as (was: unknown, is: unknown, now: unknown) => unknown;
  const is = op === "cut" ? join(told, undefined, now) : join(op === "set" ? (from as Content).is : undefined, told, now);
  if (is) lists.rest.set(name, { is }); else lists.rest.delete(name);
}
/** One step, on lists of one's own. Something that has gone isn't brought back by changing it. */
export function put(lists: Lists, step: RecordStep) {
  const [op, what, name, value, after] = step;
  // What others did to the paint, in a layout of before that had another.
  if (isPaint(step)) return paintNow(lists, laterPaint(paints(step), paintIn(lists), lists.effect, value.numbers as [number, number][] | undefined));
  if (joins(step)) return putJoined(lists, step);
  if (op === "cut") lists[what].delete(name);
  else if (op === "set") { if (lists[what].has(name)) lists[what].set(name, value); }
  else if (after === undefined || lists[what].has(name)) lists[what].set(name, value);
  else insert(lists[what], new Map([[after as string, [[name, value]]]]));
}
/** Puts these behind the names they stand by, in one go. A name that isn't there any more: at the end. */
function insert(list: Map<string, Content>, by: Map<string, [string, Content][]>) {
  const all = [...list], behind = (n: string) => { const these = by.get(n); by.delete(n); for (const [name, value] of these ?? []) { list.set(name, value); behind(name); } };
  list.clear();
  behind("");
  for (const [n, value] of all) { list.set(n, value); behind(n); }
  for (const n of [...by.keys()]) behind(n);
}
/**
 * The state after these records, in one go. An author's records come in the order of their numbers, so one that is in
 * already changes nothing. `without`: this author's are left out, and those of the others stay. A piece of theirs that
 * somebody else took away and put back is still theirs. `on`: the stamp of the version that `state` is.
 * `told`: is given what each did here, with the numbers that their effects have here.
 */
export function replay<S extends { lists: Lists; done: State["done"] }>(state: S, records: readonly EditRecord[], without?: string, on?: string, told?: (r: EditRecord, steps: RecordStep[]) => void): S {
  const lists = copied(state.lists), done = { ...state.done }, numbers = new Numbers(paintIn(lists), on);
  let waiting: { list: Map<string, Content>; by: Map<string, [string, Content][]> } | undefined;
  const settle = () => { if (waiting) insert(waiting.list, waiting.by); waiting = undefined; };
  for (const r of records) {
    const { tag, n } = numberOf(r.n);
    if (n <= (done[tag] ?? 0)) continue;
    done[tag] = n;
    numbers.next(r);
    if (tag === without) {
      // Its effects aren't there, and the others' have the numbers that they got beside them.
      for (const step of r.steps) if (isPaint(step)) numbers.paint(r, paints(step), paintIn(lists)); else numbers.look(r, looksIn(step), paintIn(lists));
      continue;
    }
    const here: RecordStep[] = [];
    for (const made of r.steps) {
      const looks = looksIn(made);
      if (looks) { numbers.look(r, looks, paintIn(lists)); continue; }
      if (isPaint(made)) {
        settle();
        const was = paintIn(lists), is = numbers.paint(r, paints(made), was);
        paintNow(lists, is);
        if (is !== was) here.push(is ? (was ? ["set", "rest", "paint", { is }, { is: was }] : ["add", "rest", "paint", { is }]) : ["cut", "rest", "paint", { is: was }]);
        continue;
      }
      // What it was and what it is, each with the number its effect has here.
      const step = (made[1] === "effect" ? made.map((v, i) => (i === 3 || (i === 4 && made[0] === "set") ? numbers.placed(r, v as Content) : v)) : made) as RecordStep;
      here.push(step);
      const [op, what, name, value, after] = step, list = lists[what];
      if (without && op === "add" && numberOf(name).tag === without && !state.lists[what].has(name)) continue;
      // Many put back between others, as by Undo: one pass over the list for all of them.
      if (op !== "add" || after === undefined || waiting?.list !== list || waiting.by.has(after as string)) settle();
      if (op === "add" && after !== undefined && !list.has(name)) {
        waiting ??= { list, by: new Map() };
        waiting.by.set(after as string, [[name, value]]);
      } else put(lists, step);
    }
    settle();
    told?.(r, here);
  }
  return { ...state, lists, done };
}
/**
 * The effects this author made that are in `was` and found no room in `now`, since others had made theirs at the same time: by
 * their names. `told`: what each edit did there.
 */
export function noRoomFor(was: Painted, now: Painted, edits: readonly EditRecord[], told: ReadonlyMap<string, RecordStep[]>, by: string): string[] {
  const names = new Set<string>(), made = (steps: readonly RecordStep[]) => steps.filter(isPaint).flatMap((s) => { const { was, is } = paints(s), had = new Set(ownOf(was).map((e) => e.id)); return ownOf(is).filter((e) => !had.has(e.id)).map((e) => e.name); });
  for (const e of edits) if (e.by === by) {
    const there = made(told.get(e.n) ?? []);
    for (const name of made(e.steps)) { const at = there.indexOf(name); if (at < 0) names.add(name); else there.splice(at, 1); }
  }
  const alike = (a: object, b: object) => same({ ...a, id: 0 } as Content, { ...b, id: 0 } as Content);
  return ownOf(was).filter((e) => names.has(e.name) && !ownOf(now).some((o) => alike(e, o))).map((e) => e.name);
}
export const copied = (lists: Lists) => Object.fromEntries(whats.map((w) => [w, new Map(lists[w])])) as Lists;
/** Pure: the state after one record, or the same state where it is in already. */
export const applyRecord = (state: State, r: EditRecord): State => (numberOf(r.n).n <= (state.done[numberOf(r.n).tag] ?? 0) ? state : replay(state, [r]));
