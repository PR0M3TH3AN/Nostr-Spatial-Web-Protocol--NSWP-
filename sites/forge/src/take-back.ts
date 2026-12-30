/**
 * "Take back what <name> did": the steps that put the world back as it stood before somebody's edits, as far as nothing was
 * built on them since. A piece goes back only while it still is as they left it, and while nothing that stays holds on to it or
 * stands on it. Of the paint each color, and each effect of the world's own, is a piece. So is each character, each scene, and who
 * a character is.
 */
import { original, type Paint } from "./catalog.js";
import type { Effects } from "./fx-data.js";
import { inScene, sceneOf, type Kept } from "./story-data.js";
import { strokeBox } from "./voxel/field.js";
import { toPlan, type Frame } from "./voxel/frame.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import { studio, type Studio } from "./voxel/studio.js";
import { allSorts, same, type Author, type Content } from "./workshop-names.js";
import { copied, put, type EditRecord, type Lists, type RecordStep, type What } from "./workshop-records.js";

/** `count`: how many pieces and settings go back. `stay`: how many of theirs don't, since something was done with them. */
export type GoesBack = { steps: RecordStep[]; count: number; stay: number };
/** What they did here, and the world as it stood when it had come in. */
export type Theirs = Pick<EditRecord, "steps"> & { seen?: Lists };
type Piece = { what: What; name: string; was?: Content; is?: Content; seen?: Lists };

// The paint, piece by piece, as settings of their own: "paint gray", "paint effects own 7".
const PAINT = "paint ", OWN = PAINT + "effects own ";
function parts(p: Paint = original): Map<string, Content> {
  const { effects: { own, recipes, ...kit } = {} as Effects, ...rest } = p, out = new Map<string, Content>(), all = (at: string, o: object = {}) => { for (const [k, is] of Object.entries(o)) if (is !== undefined) out.set(at + k, { is }); };
  all(PAINT, rest); all(PAINT + "effects kit ", kit); all(PAINT + "effects recipes ", recipes);
  for (const e of own ?? []) out.set(OWN + e.id, { is: e });
  return out;
}
// Lists that a step says as a whole: "cast 7", "scenes 3", "people 7".
const LISTS = ["cast", "scenes", "people"] as const, listed = (name: string) => LISTS.find((l) => name.startsWith(l + " "));
const called = (field: string, v: Kept) => { const { id } = v as { id?: unknown }; return field + " " + (typeof id === "number" ? id : JSON.stringify(v)); };
const entries = (field: string, c?: Content) => new Map(((c?.is ?? []) as Kept[]).map((v) => [called(field, v), { is: v } as unknown as Content]));
/** The world with its paint and these lists in pieces. */
function opened(l: Lists): Lists {
  const rest = new Map(l.rest), paint = rest.get("paint")?.is as Paint | undefined;
  rest.delete("paint");
  for (const [k, v] of parts(paint)) rest.set(k, v);
  for (const l of LISTS) { const all = entries(l, rest.get(l)); rest.delete(l); for (const [k, v] of all) rest.set(k, v); }
  return { ...l, rest };
}
/** The paint again. All as it came: a world without any. */
function painted(rest: Lists["rest"]): Paint | undefined {
  const get = (at: string) => [...rest].filter(([k]) => k.startsWith(at)).map(([k, v]) => [k.slice(at.length), v.is] as const);
  const own = get(OWN).map(([, e]) => e), recipes = Object.fromEntries(get(PAINT + "effects recipes ")), effects = { ...Object.fromEntries(get(PAINT + "effects kit ")), ...(Object.keys(recipes).length ? { recipes } : {}), ...(own.length ? { own } : {}) };
  const out = { ...Object.fromEntries(get(PAINT).filter(([k]) => !k.startsWith("effects "))), ...(Object.keys(effects).length ? { effects } : {}) } as unknown as Paint;
  return same(out as unknown as Content, original as unknown as Content) ? undefined : out;
}
/** A step on the paint or on one of these lists, as steps on its pieces. */
function inParts(step: RecordStep): RecordStep[] {
  const [op, what, name, value] = step;
  const list = what === "rest" ? LISTS.find((l) => l === name) : undefined, all = (c?: Content) => (list ? entries(list, c) : parts(c?.is as Paint | undefined));
  if (what !== "rest" || name !== "paint" && !list) return [step];
  const a = all(op === "cut" ? value : op === "set" ? step[4] : undefined), b = all(op === "cut" ? undefined : value);
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((k): RecordStep[] => { const x = a.get(k), y = b.get(k); return !x ? [["add", "rest", k, y!]] : !y ? [["cut", "rest", k, x]] : same(x, y) ? [] : [["set", "rest", k, y, x]]; });
}

/** What this one holds on to: an effect at another effect, at a thing or at the design it plays, a passage at its two rooms, and what is said at who says it. */
function holdsOn(what: What, c: Content, name: string): [What, string][] {
  if (what === "rest") {
    const v = c.is as Kept, list = listed(name), s = list === "scenes" ? sceneOf(v) : undefined;
    return s ? [...inScene(s)].map((id) => ["rest", "cast " + id]) : list === "people" ? [["rest", called("cast", v)]] : [];
  }
  if (what === "joint") return (c as unknown as string[]).map((n) => ["block", n]);
  if (what !== "effect") return [];
  return [
    ...(["support", "pinA", "pinB"] as const).flatMap((k): [What, string][] => (c[k] ? [["effect", c[k] as string]] : [])),
    ...(["studioBody", "studioFace"] as const).flatMap((k): [What, string][] => (c[k] ? [["thing", (c[k] as { copy: string }).copy]] : [])),
    ...(c.own ? [["rest", OWN + c.own] as [What, string]] : []),
  ];
}
/** What a world has from its first piece on, and can't be without: with that piece it came along, and nobody chose it. */
const begins = Object.entries(studio()).filter(([, v]) => !Array.isArray(v)), first = new Map([...begins.map(([k, is]) => [k, { is } as Content] as const), ...parts()]);
// The numbers of the strokes only say their order, and are given anew.
const alike = (a?: Content, b?: Content) => a === b || (!!a && !!b && (a.pointsMm && b.pointsMm ? same({ ...a, id: 0 }, { ...b, id: 0 }) : same(a, b)));
const drawn = (c: Content) => c as unknown as Stroke;
/** Whether something stands or is painted where this stroke changed the ground. */
function over([x0, , z0, x1, , z1]: ReturnType<typeof strokeBox>, c: Content): boolean {
  const near = (x: number, z: number, r = 0) => x + r >= x0 && x - r <= x1 && z + r >= z0 && z - r <= z1;
  if (Array.isArray(c.points)) return (c.points as number[][]).some(([x, z]) => near(x!, z!, typeof c.radius === "number" ? c.radius : 0));
  if (typeof c.x !== "number" || typeof c.z !== "number") return false;
  const p = toPlan(c.frame as Frame | undefined, c.x, c.z);
  return near(p.x, p.z, Math.max(0, ...[c.w, c.d].filter((v): v is number => typeof v === "number")));
}

/** `edits`: theirs, in the order they were made. */
export function goesBack(world: Lists, edits: readonly Theirs[]): GoesBack {
  const work = goingBack(world, edits);
  for (;;) { const at = work.next(); if (at.done) return at.value; }
}
/** The same in pieces of well under a millisecond, for a page that has pictures to draw meanwhile. */
export function* goingBack(world: Lists, edits: readonly Theirs[]): Generator<undefined, GoesBack> {
  const now = opened(world), theirs = new Map<string, Piece>(), models = new Map<string, Content>();
  let n = 0;
  for (const { steps, seen } of edits) for (const step of steps.flatMap(inParts)) {
    if (++n % 64 === 0) yield;
    const [op, what, name, value] = step;
    if (what === "model") { models.set(name, value); continue; }
    const from = op === "set" ? step[4] : op === "cut" ? value : what === "rest" ? first.get(name) : undefined, key = what + " " + name, had = theirs.get(key);
    // Changed by somebody else between two of theirs: only what they did after that can go.
    theirs.set(key, { what, name, was: had && alike(had.is, from) ? had.was : from, is: op === "cut" ? (what === "rest" ? first.get(name) : undefined) : value, seen });
  }
  const all: Piece[] = [], still: Piece[] = [], ground: Piece[] = [];
  for (const p of theirs.values()) {
    if (++n % 64 === 0) yield;
    if (alike(p.was, p.is)) continue;
    all.push(p);
    if (alike(now[p.what].get(p.name) ?? (p.what === "rest" ? first.get(p.name) : undefined), p.is) && (p.what !== "thing" || !p.was || now.model.has(p.was.hash as string) || models.has(p.was.hash as string)))
      (p.what === "stroke" ? ground : still).push(p);
  }
  // Nothing holds on to a stroke, so what stands on the ground is settled first, without the many strokes.
  let going = still;
  const small = { ...now, stroke: new Map() } as Lists;
  while (going.length) {
    yield;
    const then = copied(small);
    for (const s of stepsOf(going, models, small)) put(then, s);
    const missing = new Set<string>();
    for (const what of ["effect", "joint", "rest"] as const) for (const [name, c] of then[what]) for (const [w, n] of holdsOn(what, c, name)) {
      if (then[w].has(n)) continue;
      // Either this one stays away, or what it holds on to stays.
      missing.add(w + " " + n);
      missing.add(what + " " + name);
    }
    const left = going.filter((p) => !missing.has(p.what + " " + p.name));
    if (left.length === going.length) break;
    going = left;
  }
  if (ground.length) going = [...going, ...yield* loose(ground, now, new Set(going.map((p) => p.what + " " + p.name)), theirs)];
  // In the order they were done.
  if (ground.length && still.length) { const goes = new Set(going); going = all.filter((p) => goes.has(p)); }
  yield;
  const steps = stepsOf(going, models, now), plain = steps.filter(([, what, name]) => what !== "rest" || !name.startsWith(PAINT) && !listed(name));
  for (const l of LISTS) {
    const by = new Map(steps.flatMap(([op, what, name, v]) => (what === "rest" && listed(name) === l ? [[name, op === "cut" ? undefined : v.is as Kept] as const] : [])));
    if (!by.size) continue;
    const was = world.rest.get(l), is = ((was?.is ?? []) as Kept[]).flatMap((v) => { const k = called(l, v), to = by.has(k) ? by.get(k) : v; by.delete(k); return to ?? []; });
    is.push(...[...by.values()].filter((v) => !!v));
    if (is.length) plain.push(was ? ["set", "rest", l, { is }, was] : ["add", "rest", l, { is }]);
    else if (was) plain.push(["cut", "rest", l, was]);
  }
  if (steps.some(([, what, name]) => what === "rest" && name.startsWith(PAINT))) {
    const then = copied(now), was = world.rest.get("paint");
    for (const s of steps) put(then, s);
    const is = painted(then.rest);
    if (is) plain.unshift(was ? ["set", "rest", "paint", { is }, was] : ["add", "rest", "paint", { is }]);
    else if (was) plain.unshift(["cut", "rest", "paint", was]);
  }
  return { steps: plain, count: going.length, stay: all.length - going.length };
}
/** Where each stroke reaches. The strokes of a world stay the same ones from change to change. */
const boxes = new WeakMap<Content, ReturnType<typeof strokeBox>>();
const boxOf = (c: Content) => { let b = boxes.get(c); if (!b) boxes.set(c, b = strokeBox(drawn(c))); return b; };
/** A stroke goes only while no later one that stays touches its place, and nothing has been put there since. */
function* loose(ground: readonly Piece[], now: Lists, goes: Set<string>, theirs: ReadonlyMap<string, Piece>): Generator<undefined, Piece[]> {
  let n = 0;
  const strokes: { key: string; id: number; box: ReturnType<typeof strokeBox>; lift: boolean }[] = [];
  const of = (key: string, c: Content) => ({ key, id: drawn(c).id, box: boxOf(c), lift: !!drawn(c).profile?.pitchMm });
  for (const [name, c] of now.stroke) { if (++n % 64 === 0) yield; strokes.push(of("stroke " + name, c)); }
  const others = allSorts.flatMap((sort) => (sort === "stroke" ? [] : [...now[sort]].map(([name, c]) => ({ sort, name, key: sort + " " + name, c }))));
  // From the last one back: whether one goes depends only on those after it.
  const mine = ground.map((p) => ({ p, ...of("stroke " + p.name, (now.stroke.get(p.name) ?? p.is ?? p.was)!) })).sort((a, b) => b.id - a.id), stay = new Set<Piece>();
  strokes.sort((a, b) => b.id - a.id);
  for (const m of mine) goes.add(m.key);
  for (const { p, key, id, box: a, lift } of mine) {
    if (++n % 4 === 0) yield;
    let held = false;
    for (const s of strokes) {
      if (s.id <= id) break;
      const b = s.box;
      if (a[3] < b[0] || b[3] < a[0] || a[5] < b[2] || b[5] < a[2] || !lift && !s.lift && (a[4] < b[1] || b[4] < a[1]) || s.key === key || goes.has(s.key)) continue;
      held = true;
      break;
    }
    held ||= others.some((o) => !goes.has(o.key) && over(a, o.c) && (theirs.has(o.key) || (!!p.seen && !alike(p.seen[o.sort].get(o.name), o.c))));
    if (held) { goes.delete(key); stay.add(p); }
  }
  return ground.filter((p) => !stay.has(p));
}
function stepsOf(going: readonly Piece[], models: ReadonlyMap<string, Content>, now: Lists): RecordStep[] {
  const lacking = new Set(going.flatMap((p) => (p.what === "thing" && p.was && !now.model.has(p.was.hash as string) ? [p.was.hash as string] : [])));
  return [
    ...[...lacking].map((h): RecordStep => ["add", "model", h, models.get(h)!]),
    ...going.map(({ what, name, was, is }): RecordStep => (!was ? ["cut", what, name, is!] : !is ? ["add", what, name, was] : ["set", what, name, was, is])),
  ];
}

/** Everybody's edits that came in while a world was open, and which of them can still go. */
export type Back = { who: Author; key: string } & ({ is: "goes"; count: number; stay: number; steps: RecordStep[] } | { is: "older" });
/** An agent by name; a person's other devices are one. */
export const whoKey = (who: Author) => (who.kind === "agent" ? "agent " + who.name : "person");
export class CameIn {
  private edits: { e: EditRecord; who: Author; kept: boolean; seen: Lists }[] = [];
  private took = new Set<string>();
  /** Another number: the answer may be another one, in the same world, too. */
  turn = 0;
  /** `seen`: the world with it in. */
  add(e: EditRecord, who: Author, seen: Lists) { this.turn++; this.edits.push({ e, who, kept: false, seen }); this.took.delete(whoKey(who)); }
  /** Part of a version now: from here on that version's own older ones are the way back. */
  kept(has: (e: EditRecord) => boolean) { for (const it of this.edits) if (!it.kept && has(it.e)) { it.kept = true; this.turn++; } }
  taken(key: string) { this.turn++; this.took.add(key); }
  get any() { return this.edits.length > 0; }
  /** Of whoever came in last. Taken back already, with nothing of theirs left standing: those before them. */
  now(lists: Lists): Back | undefined {
    const work = this.looking(lists);
    for (;;) { const at = work.next(); if (at.done) return at.value; }
  }
  /** The same in pieces. */
  *looking(lists: Lists): Generator<undefined, Back | undefined> {
    const seen = new Set<string>();
    for (const { who } of [...this.edits].reverse()) {
      const key = whoKey(who);
      if (seen.has(key)) continue;
      seen.add(key);
      const its = this.edits.filter((i) => whoKey(i.who) === key), fresh = its.filter((i) => !i.kept).map((i) => ({ steps: i.e.steps, seen: i.seen }));
      const back = yield* goingBack(lists, fresh);
      if (back.count) return { who, key, is: "goes", ...back };
      if (!this.took.has(key)) return { who, key, is: "older" };
    }
  }
}

/** Takes it back in the open world, as one step of the person's own: with ground in it, the whole drawing. False: it couldn't. */
export async function takeOut(f: { world(): Recipe; putBack(s: Studio): Promise<unknown>; exchange(r: Recipe): Promise<boolean> }, { recipe, done }: { recipe: Recipe; done(): void }, { steps }: Back & { is: "goes" }): Promise<boolean> {
  const before = f.world();
  if (steps.some(([, what]) => what === "stroke")) { if (!(await f.exchange(recipe))) return false; }
  else await f.putBack(recipe.studio ?? studio());
  if (f.world() === before) return false;
  done();
  return true;
}
/** Whose, in a sentence. */
export const whose = (who: Author) => (who.kind === "agent" ? who.name : "your other device");
/** The button, and what stands above it. */
export const takeBackLabel = (who: Author) => "Take back what " + whose(who) + " did";
export function takeBackWords(b: Back): string {
  if (b.is === "older") return "What " + whose(b.who) + " did is part of a saved version now. Earlier versions have the world as it was.";
  const n = b.count === 1 ? "1 change" : b.count + " changes";
  return "Take back " + n + " by " + whose(b.who) + ". Undo brings " + (b.count === 1 ? "it" : "them") + " back." + (b.stay ? " " + (b.stay === 1 ? "1 stays, since it was" : b.stay + " stay, since they were") + " changed or built on afterwards." : "");
}
