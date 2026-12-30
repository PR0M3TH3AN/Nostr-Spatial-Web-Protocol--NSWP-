/**
 * A whole world by names, and back: what the edits after a version are put onto. Every list of a recipe is in it, and its
 * settings. What points at another piece by its place in a list (an effect at a thing or another effect, a passage at its
 * rooms) names it here instead, since places shift when somebody else adds something.
 */
import type { Asset } from "./studio-assets.js";
import { covers, holds, isWorld, MOST_FROM, namesIn, numberOf, runsOf, stampOf, type Made, type Named } from "./lasting-table.js";
import { checked } from "./library.js";
import { LOOKS, numbered, ownOf, speaksOf } from "./effect-join.js";
import type { OwnEffect } from "./fx-data.js";
import { CameIn, type Back } from "./take-back.js";
import { recipeText, type Recipe, type Stroke } from "./voxel/recipe.js";
import { studio, type Studio } from "./voxel/studio.js";
import { allSorts, listed, listOf, Names, text, type AnySort, type Author, type Content } from "./workshop-names.js";
import { copied, isPaint, paints, put, replay, stepsBetween, whats, type EditRecord, type Lists, type RecordStep } from "./workshop-records.js";

/** `done`: the last number of each author in it. */
export type World = { lists: Lists; done: Record<string, number> };
type Site = NonNullable<Studio["effects"]>[number];
const ofRecipe = ["seed", "district", "boundsMm", "grid", "terrain"] as const, lists = new Set<string>([...Object.values(listed), "models", "joints"]);
const places = ["support", "pinA", "pinB"] as const, bodies = ["studioBody", "studioFace"] as const;

export function readWorld(r: Recipe, name: Named | ((piece: object) => string), done: World["done"] = {}): World {
  const s = r.studio, out = Object.fromEntries(whats.map((w) => [w, new Map()])) as Lists, names = {} as Named;
  for (const sort of allSorts) {
    const all = listOf(r, sort);
    names[sort] = typeof name === "function" ? all.map((i) => name(i.piece)) : name[sort];
    all.forEach((i, at) => out[sort].set(names[sort][at], i.content));
  }
  for (const k of ofRecipe) if (r[k] !== undefined) out.rest.set("world." + k, { is: r[k] });
  for (const [k, is] of Object.entries(s ?? {})) if (!lists.has(k)) out.rest.set(k, { is });
  for (const a of s?.models ?? []) out.model.set(a.hash, a.model as unknown as Content);
  for (const pair of s?.joints ?? []) { const both = pair.map((i) => names.block[i]).sort(); out.joint.set(both.join("+"), both as unknown as Content); }
  // The first copy of each model, in the one list of things.
  const first = new Map<string, number>();
  let n = 0;
  for (const a of s?.models ?? []) { first.set(a.hash, n); n += a.poses.length; }
  s?.effects?.forEach((e, i) => {
    const v = { ...e } as Content;
    for (const k of places) if (e[k]) v[k] = names.effect[e[k]! - 1];
    for (const k of bodies) if (e[k]) v[k] = { ...e[k], copy: names.thing[first.get(e[k]!.hash)! + e[k]!.copy] };
    out.effect.set(names.effect[i], v);
  });
  return { lists: out, done };
}

/**
 * The recipe again, checked as any other, and the names in the order of its lists. What points at something that has gone
 * goes with it: with one author's work taken out, the others' may have stood on it.
 */
export function writeWorld({ lists: l }: World): { recipe: Recipe; names: Named } {
  const names = Object.fromEntries(allSorts.map((s) => [s, [...l[s].keys()]])) as Named, of = (k: string) => l.rest.get(k)?.is;
  const assets = new Map<string, Asset & { names: string[] }>([...l.model].map(([hash, model]) => [hash, { hash, model: model as unknown as Asset["model"], poses: [], names: [] }]));
  for (const [name, { hash, ...pose }] of l.thing) { const a = assets.get(hash as string); a?.poses.push(pose as unknown as Asset["poses"][number]); a?.names.push(name); }
  const models = [...assets.values()].filter((a) => a.poses.length), copy = new Map(models.flatMap((a) => a.names.map((n, i) => [n, i])));
  names.thing = models.flatMap((a) => a.names);
  const stays = (v: Content) => bodies.every((k) => !v[k] || copy.has((v[k] as { copy: string }).copy)) && (!v.support || names.effect.includes(v.support as string));
  // One that stood on a gone one may carry another.
  for (let n = -1; n !== names.effect.length; ) { n = names.effect.length; names.effect = names.effect.filter((e) => stays(l.effect.get(e)!)); }
  const at = new Map(names.effect.map((n, i) => [n, i + 1])), room = new Map(names.block.map((n, i) => [n, i]));
  const effects = names.effect.map((n) => {
    const v = { ...l.effect.get(n)! };
    for (const k of places) if (v[k]) v[k] = at.get(v[k] as string) ?? 0;
    for (const k of bodies) if (v[k]) v[k] = { ...(v[k] as Content), copy: copy.get((v[k] as { copy: string }).copy) };
    return v as unknown as Site;
  });
  const joints = [...l.joint.values()].map((pair) => (pair as unknown as string[]).map((n) => room.get(n)!)).filter((pair) => !pair.includes(undefined!)) as [number, number][];
  // The number of a stroke says when it was made, and they rise. Two pages can have given the same one.
  const strokes = names.stroke.map((name) => ({ name, s: l.stroke.get(name) as unknown as Stroke })).sort((a, b) => a.s.id - b.s.id);
  let last = 0;
  const edits = strokes.map(({ s }) => { last = Math.max(s.id, last + 1); return s.id === last ? s : { ...s, id: last }; });
  names.stroke = strokes.map((s) => s.name);
  const all = (sort: keyof typeof listed) => (names[sort].length ? { [listed[sort]]: names[sort].map((n) => l[sort].get(n)) } : {});
  // A world with nothing built in it and no light set has no studio at all.
  const studio = of("sky") === undefined ? undefined : {
    ...Object.fromEntries([...l.rest].filter(([k]) => !k.startsWith("world.")).map(([k, v]) => [k, v.is])),
    blocks: [], lights: [], ...all("block"), ...all("light"), ...all("plant"), ...all("sign"), ...all("decal"), ...all("mark"), ...all("entrance"), ...all("volume"), ...all("water"),
    ...(effects.length ? { effects } : {}), ...(models.length ? { models: models.map(({ hash, model, poses }) => ({ hash, model, poses })) } : {}), ...(joints.length ? { joints } : {}),
  };
  const recipe = checked({ ...Object.fromEntries(ofRecipe.flatMap((k) => (of("world." + k) === undefined ? [] : [[k, of("world." + k)]]))), edits, ...(studio ? { studio } : {}) });
  for (const sort of allSorts) if (listOf(recipe, sort).length !== names[sort].length) throw Error("The changes don't fit this world.");
  return { recipe, names };
}

/** Whether `got` can come into the open world as it stands: the same landscape and size, with other strokes, another layout or both. */
export function landsOn(shown: Recipe, got: Recipe): boolean {
  const side = ([x, , z, x2, , z2]: Recipe["boundsMm"]) => [x, z, x2, z2], rest = ({ studio: _, format: __, edits: ___, boundsMm, ...r }: Recipe) => text({ ...r, side: side(boundsMm) });
  if (rest(shown) !== rest(got) || (!got.studio && !!shown.studio)) return false;
  // The numbers of the strokes aren't the ground: they are given anew wherever one is missing between two others.
  const drawn = (r: Recipe) => text(r.edits.map(({ id: _, ...s }) => s));
  return text(shown.studio) !== text(got.studio) || drawn(shown) !== drawn(got);
}

/** What each edit did there, by its number, with the numbers that effects have there. */
export type Told = ReadonlyMap<string, RecordStep[]>;
/** A version with the edits after it. `without`: leave this author's out. */
export function withEdits(r: Recipe, made: Made, edits: readonly EditRecord[], stamp: string, without?: string): { recipe: Recipe; made: Made; told: Told } {
  const told = new Map<string, RecordStep[]>(), world = replay(readWorld(r, namesIn(made), holds(made)), edits, without, stamp, (e, steps) => told.set(e.n, steps)), { recipe, names } = writeWorld(world);
  const authors: Made["authors"] = made.authors.map(([tag, last, kind, name]) => [tag, Math.max(last, world.done[tag] ?? 0), kind, name]), known = new Set(authors.map((a) => a[0]));
  for (const e of edits) if (!known.has(e.by)) { known.add(e.by); authors.push([e.by, world.done[e.by] ?? 0, e.who?.kind === "agent" ? 1 : 0, Array.from(e.who?.name ?? "").slice(0, 32).join("")]); }
  return { recipe, made: { v: 1, world: made.world, from: [stamp, ...made.from].slice(0, MOST_FROM), authors, runs: runsOf(names, authors) }, told };
}

/** What the person did themself, on another device of theirs. */
export const ELSEWHERE = "Your other device";
const BEFORE: Author = { name: "Here before", kind: "person" };
/** The names of one open world, from its opening on. */
export class Lasting {
  readonly names = new Names();
  /** Who works here on this visit. */
  readonly tag: string;
  private at: Recipe;
  private from: string[];
  private told: World;
  private t = 0;
  private own = false;
  /** The last edit of each author this page knows of, and what each author here had taken up of the others' with theirs. */
  private last = new Map<string, number>();
  private taken = new Map<string, Map<string, number>>();
  /** The version this goes on from. What it holds no edit names: whoever has that one has those. */
  private base: { on: string; r: Recipe; made?: Made };
  /** What others did that came in while the world was open. */
  private readonly came = new CameIn();
  /** How each effect of the world's own looked last on this page, by its number: also one that is gone. */
  private looked = new Map<number, OwnEffect>();
  /** The number that each effect has on this page, by the edit that made it and the number it has there. */
  private readonly numbers = new Map<string, number>();
  private looks(r: Recipe) { for (const e of ownOf(r.studio?.paint)) this.looked.set(e.id, e); }
  /** Which effects got another number, now that others' edits came before them: the one they had, and the one they have. */
  private renumbered(edits: readonly EditRecord[], did: Told): [number, number][] {
    const all = new Map<number, number>();
    for (const e of edits) {
      const sent = e.steps.find(isPaint), here = did.get(e.n)?.find(isPaint);
      if (sent && here) for (const [id, to] of numbered(paints(sent), paints(here))) {
        const key = e.n + " " + id, had = this.numbers.get(key);
        if (had !== undefined && had !== to) all.set(had, to);
        this.numbers.set(key, to);
      }
    }
    const looks = [...all].map(([id, to]) => [to, this.looked.get(id)] as const);
    for (const id of all.keys()) this.looked.delete(id);
    for (const [to, e] of looks) if (e) this.looked.set(to, { ...e, id: to });
    return [...all];
  }
  private constructor(r: Recipe, made: Made | undefined, who: Author, stamp: string, private record: boolean, private world?: string) {
    this.at = r;
    this.from = [...(stamp ? [stamp] : []), ...(made?.from ?? [])].slice(0, MOST_FROM);
    this.base = { on: stamp, r, made };
    this.looks(r);
    if (made) {
      for (const [tag, last, kind, name] of made.authors) this.names.known(tag, { name, kind: kind ? "agent" : "person" }, last);
      const all = namesIn(made);
      for (const sort of allSorts) this.names.put(r, sort, all[sort]);
    } else {
      const before = this.names.author(BEFORE);
      for (const sort of allSorts) this.names.put(r, sort, listOf(r, sort).map(() => this.names.next(before)));
    }
    this.tag = this.names.author(who);
    this.told = record ? this.state() : { lists: {} as Lists, done: {} };
  }
  /** `record`: whether `change` will be asked for the edits, which takes a state to compare with. `world`: whose content this is. */
  static async open(r: Recipe, made: Made | undefined, who: Author, record = false, world = made?.world) {
    if (made && made.world !== world) throw Error("The names of another world.");
    return new Lasting(r, made, who, await stampOf(r, made), record, world);
  }
  /** The first names of a world that has none, from `r` on: no version of it has a table, so none is named as the one before. */
  static begin(r: Recipe, who: Author, world?: string) { return new Lasting(r, undefined, who, "", true, world); }
  private tags = new Map<string, string>();
  /** The tag of somebody else who builds on this page, such as an agent: the same one for all that they do on this visit. */
  tagOf(by: Author) {
    const key = by.kind + " " + by.name, tag = this.tags.get(key) ?? this.names.author(by);
    this.tags.set(key, tag);
    return tag;
  }
  /** The version this goes on from, by its stamp. */
  get on() { return this.base.on; }
  /** From here on `change` tells what was done, counted from what was shown when this was opened. */
  recording() { if (!this.record) { this.told = this.state(); this.record = true; } }
  /** Whether this visit has made an edit. */
  get edited() { return this.own; }
  /** Up to which number of each author is on screen, in the version or in the edits after it. */
  knew(): Record<string, number> {
    const all = holds(this.base.made);
    for (const [tag, n] of this.last) all[tag] = Math.max(all[tag] ?? 0, n);
    return all;
  }
  private state() { return readWorld(this.at, (p) => this.names.of(p)!); }
  private follow(r: Recipe, by = this.tag) {
    if (r === this.at) return;
    // Its pieces have their names from `weave`. The strokes are told as always.
    if (r.studio && this.woven.has(r.studio)) this.names.followStrokes(this.at, r, by);
    else this.names.followAll(this.at, r, by);
    this.at = r;
    this.follows++;
  }
  /** The world as it stands after a change that no edit is written for: what is new in it is `by`'s, or the person's own. */
  goes(r: Recipe, by?: Author) { this.follow(r, by ? this.tagOf(by) : this.tag); }
  private woven = new WeakSet<Studio>();
  /** Edits that are in what is shown: whatever is done from now on comes after them. */
  heard(edits: readonly EditRecord[]) {
    for (const e of edits) {
      this.t = Math.max(this.t, e.t ?? 0);
      this.last.set(e.by, Math.max(this.last.get(e.by) ?? 0, numberOf(e.n).n));
    }
  }
  /**
   * What others did, in the world that stays open: `got` is `shown` with all of theirs in it. From now on that is what the next
   * change is told from, so none of it counts as this person's. Told are the steps it took. Nothing, and nothing has changed:
   * `shown` has something in it that isn't an edit yet, or `got` lacks something of it.
   */
  take(shown: Recipe, got: Recipe, made: Made, edits: readonly EditRecord[], did?: Told): RecordStep[] | undefined {
    if (!this.record) return;
    this.follow(shown);
    const was = this.told;
    if (stepsBetween(was.lists, this.state().lists).length || !covers(holds(made), this.knew())) return;
    for (const [tag, last, kind, name] of made.authors) this.names.known(tag, this.names.authors.get(tag) ?? { name, kind: kind ? "agent" : "person" }, last);
    const all = namesIn(made);
    for (const sort of allSorts) this.names.put(got, sort, all[sort]);
    this.at = got;
    this.told = this.state();
    const had = this.knew();
    for (const e of edits) if (e.by !== this.tag && numberOf(e.n).n > (had[e.by] ?? 0)) this.came.add({ ...e, steps: did?.get(e.n) ?? e.steps }, this.names.authors.get(e.by) ?? e.who ?? BEFORE, this.told.lists);
    this.heard(edits);
    // What only changed its place in a list isn't theirs: with it a piece of the person's own would come back by their Undo.
    const touched = new Set<string>();
    for (const w of whats) {
      const a = was.lists[w], b = this.told.lists[w];
      for (const [n, c] of a) if (!b.has(n) || (b.get(n) !== c && text(b.get(n)) !== text(c))) touched.add(n);
      for (const n of b.keys()) if (!a.has(n)) touched.add(n);
    }
    for (const sort of allSorts) this.names.leave(listOf(shown, sort).filter((i) => touched.has(this.names.of(i.piece)!)));
    const steps = stepsBetween(was.lists, this.told.lists, touched), at = steps.findIndex(isPaint);
    if (did && at >= 0) {
      const numbers = this.renumbered(edits, did);
      if (numbers.length) { const [op, what, name, value, ...more] = steps[at]!; steps[at] = [op, what, name, { ...value, numbers }, ...more] as RecordStep; }
    }
    this.looks(got);
    return steps;
  }
  /** These strokes as they stand in the world now, by their names: another number, or gone. */
  now(strokes: readonly Stroke[]): (Stroke | undefined)[] {
    const all = new Map(this.at.edits.map((s) => [this.names.of(s), s]));
    return strokes.map((s) => { const name = this.names.of(s); return name === undefined ? undefined : all.get(name); });
  }
  /**
   * Layouts the person's own steps were made with before the world had names: their pieces get them now, each layout from the one
   * after it, beginning with `from`, which has them since `take`. A piece that is in no later one is the person's own.
   */
  name(from: Recipe, layouts: readonly (Studio | undefined)[]) {
    for (const s of layouts) {
      const r = { ...from, studio: s ?? studio() }, pieces = allSorts.flatMap((sort) => listOf(r, sort).map((i) => i.piece)), had = pieces.map((p) => this.names.of(p));
      if (had.includes(undefined)) {
        this.names.followAll(from, r, this.tag);
        pieces.forEach((p, i) => { if (had[i]) this.names.call(p, had[i]); });
      }
      from = r;
    }
  }
  /** A layout from before, as Undo keeps it, with these steps of others in it. Nothing: it can't be told whose pieces it has. */
  carry(s: Studio | undefined, steps: readonly RecordStep[], placed = false): Studio | undefined {
    const r = { ...this.at, studio: s ?? studio() }, names = {} as Named;
    for (const sort of allSorts) {
      const all = listOf(r, sort).map((i) => this.names.of(i.piece));
      if (all.includes(undefined) || new Set(all).size !== all.length) return;
      names[sort] = all as string[];
    }
    const lists = copied(readWorld(r, names).lists);
    for (const step of steps) put(lists, step);
    if (placed) for (const sort of allSorts) if (sort !== "stroke") this.inPlace(lists[sort], new Set(names[sort]), sort);
    try {
      const { recipe, names: now } = writeWorld({ lists, done: {} });
      for (const sort of allSorts) if (sort !== "stroke") this.names.put(recipe, sort, now[sort]);
      return recipe.studio;
    } catch { return; }
  }
  /**
   * What isn't in the layout on screen goes where it stands in the world as it was told last: behind the same piece. At the end
   * of the row it would have moved, and the person's next edit would write it down again as theirs, also where its maker takes it away.
   */
  private inPlace(all: Map<string, unknown>, shown: ReadonlySet<string>, sort: AnySort) {
    if ([...all.keys()].every((n) => shown.has(n))) return;
    const row = [...all.keys()].filter((n) => shown.has(n)), was = listOf(this.at, sort).map((i) => this.names.of(i.piece)!), here = new Set(row);
    was.forEach((n, i) => {
      if (here.has(n) || !all.has(n)) return;
      let k = i - 1;
      while (k >= 0 && !here.has(was[k]!)) k--;
      row.splice(k < 0 ? 0 : row.indexOf(was[k]!) + 1, 0, n);
      here.add(n);
    });
    const kept = [...new Set([...row, ...all.keys()])].map((n) => [n, all.get(n)] as const);
    all.clear();
    for (const [n, v] of kept) all.set(n, v);
  }
  again(from: Studio, to: Studio) {
    for (const sort of allSorts) if (sort !== "stroke") {
      const a = listOf({ ...this.at, studio: from }, sort), b = listOf({ ...this.at, studio: to }, sort);
      if (a.length === b.length) b.forEach((i, n) => { const name = this.names.of(a[n].piece); if (name) this.names.call(i.piece, name); });
    }
  }
  /** What the page asks once `take` said yes: `shown` is the world it was taken into. */
  toPage(shown: Recipe, steps: RecordStep[]) {
    return { steps, name: (all: readonly (Studio | undefined)[]) => this.name(shown, all), carry: (s: Studio | undefined, all: readonly RecordStep[]) => this.carry(s, all),
      weave: (was: Recipe, r: Recipe, all: readonly RecordStep[], by?: Author) => this.weave(was, r, all, by), again: (from: Studio, to: Studio) => this.again(from, to),
      strokes: (list: readonly Stroke[]) => this.now(list), whose: (list: readonly Stroke[], built?: readonly RecordStep[]) => this.whose(list, built) };
  }
  /** Who made these strokes: an agent by its name, and a person by where they did. */
  private whose(list: readonly Stroke[], steps: readonly RecordStep[] = []) {
    const all = new Set([...list.map((s) => this.names.of(s)), ...steps.flatMap(([op, , name]) => (op === "add" ? [name] : []))].flatMap((n) => { const who = n && this.names.authors.get(numberOf(n).tag); return who ? [who.kind === "agent" ? who.name : ELSEWHERE] : []; }));
    return all.size ? [...all].slice(0, 2).join(" and ") : ELSEWHERE;
  }
  /**
   * The layout that counts while some of the others' steps aren't on screen: `r`'s with them in it. `was` is the one that was on
   * screen before `r` and has its names. What is new in `r` is `by`'s, or the person's own, and has the same name in both from now on.
   */
  weave(was: Recipe, r: Recipe, steps: readonly RecordStep[], by?: Author): Studio | undefined {
    if (was !== r) this.names.followAll(was, { ...r, edits: was.edits }, by ? this.tagOf(by) : this.tag);
    const s = this.carry(r.studio, steps, true);
    if (s) this.woven.add(s);
    return s;
  }
  /** What of the others' work can still go again, in the world as it stands. Nothing while a change is only being made. */
  back(r: Recipe): Back | undefined {
    const work = this.looking(r);
    for (;;) { const at = work.next(); if (at.done) return at.value; }
  }
  /** The same in pieces. An answer holds for that world until `turn` is another number. */
  *looking(r: Recipe): Generator<undefined, Back | undefined> {
    if (!this.came.any || !this.stands(r)) return;
    const { lists } = this.state();
    yield;
    return yield* this.came.looking(lists);
  }
  get turn() { return this.came.turn + this.follows; }
  private follows = 0;
  /** Whether `r` is the world the names are for. The text of thousands of strokes only where the strokes don't say it. */
  private stands(r: Recipe) {
    const at = this.at;
    if (r === at) return true;
    if (r.edits.length !== at.edits.length) return false;
    return r.edits.every((s, i) => s === at.edits[i]) ? recipeText({ ...r, edits: [] }) === recipeText({ ...at, edits: [] }) : recipeText(r) === recipeText(at);
  }
  /** The world without that. `done`: once it stands so, and only then it has been taken back. */
  without(b: Back & { is: "goes" }): { recipe: Recipe; done(): void } {
    const lists = copied(this.state().lists);
    for (const step of b.steps) put(lists, step);
    return { recipe: writeWorld({ lists, done: {} }).recipe, done: () => this.came.taken(b.key) };
  }
  /** This version was kept under this stamp: the next one comes from it, and the next edits are made on it. */
  saved(on: string, r: Recipe, made: Made) {
    this.base = { on, r, made };
    const has = holds(made);
    this.came.kept((e) => covers(has, { [e.by]: numberOf(e.n).n }));
    this.world = made.world;
    this.from = [on, ...made.from].slice(0, MOST_FROM);
  }
  /**
   * The table for the world as it stands now. Those who made nothing in it aren't named. Nothing changed: the same
   * one as before. Another `world`, as with Save As: its own table, which comes from no version yet. The numbers stay.
   */
  table(r: Recipe, world = this.world): Made {
    if (!isWorld(world)) throw Error("A table needs the world it is for.");
    this.follow(r);
    const authors: Made["authors"] = [...this.names.authors].flatMap(([tag, { name, kind }]) => (this.names.last(tag) ? [[tag, this.names.last(tag), kind === "agent" ? 1 : 0, Array.from(name).slice(0, 32).join("")] as Made["authors"][number]] : []));
    const runs = runsOf(Object.fromEntries(allSorts.map((s) => [s, listOf(r, s).map((i) => this.names.of(i.piece)!)])) as Named, authors), was = this.base.made;
    if (was?.world === world && text([was.authors, was.runs]) === text([authors, runs]) && recipeText(r) === recipeText(this.base.r)) return was;
    return { v: 1, world, from: world === this.world ? this.from : [], authors, runs };
  }
  /** What was done since the last time, as one edit: by hand, by Undo or Redo. `by`: another author's tag. Nothing where nothing changed. */
  change(r: Recipe, on: string, by = this.tag, at = Math.floor(Date.now() / 1000)): EditRecord | undefined {
    if (!this.record) throw Error("Changes aren't followed here.");
    this.follow(r, by);
    const now = this.state(), steps = stepsBetween(this.told.lists, now.lists);
    this.told = now;
    if (!steps.length) return;
    const paint = steps.find(isPaint);
    const is = speaksOf(steps.flatMap(([op, what, , value]) => (what === "effect" && op !== "cut" ? [value] : [])), r.studio?.paint, this.base.r.studio?.paint, this.looked, !paint);
    if (is) steps.unshift(["set", "rest", LOOKS, { is }, { is }]);
    this.looks(r);
    const { name, kind } = this.names.authors.get(by)!;
    const n = this.names.next(by);
    if (paint) { const sent = paints(paint); for (const [id] of numbered(sent, sent)) this.numbers.set(n + " " + id, id); }
    const prev = this.last.get(by) ?? 0, before = this.taken.get(by), has = on === this.base.on ? holds(this.base.made) : {};
    const news = [...this.last].filter(([tag, last]) => tag !== by && last > (before?.get(tag) ?? 0) && !covers(has, { [tag]: last })), knew = news.length ? { knew: Object.fromEntries(news) } : {};
    this.last.set(by, numberOf(n).n);
    this.taken.set(by, new Map(this.last));
    this.own = true;
    return { v: 1, n, by, who: { name, kind }, prev, ...knew, t: ++this.t, at, on, steps };
  }
}
export { numberOf, type AnySort };
