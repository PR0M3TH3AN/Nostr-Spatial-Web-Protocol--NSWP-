/**
 * The paint of a world when two changed it without knowing of each other: in a room (collaboration.ts `rebase`), and in the saved
 * edits (workshop-records.ts `replay`). One rule for both. What each of them changed stays, setting by setting. An effect of the
 * world's own goes by its number, and what is placed plays the effect with that number: where two made one each and gave them the
 * same, the later one gets another, and what was placed with it goes along.
 */
import { original, type Paint } from "./catalog.js";
import { maxOwn } from "./effect-fields.js";
import type { Effects, OwnEffect } from "./fx-data.js";
import { numberOf } from "./lasting-table.js";
import { text, type Content } from "./workshop-names.js";

type Bag = Record<string, unknown>;
const alike = (a: unknown, b: unknown) => a === b || text(a) === text(b);
/** `now` with what changed from `was` to `is`. */
function each(was: object = {}, is: object = {}, now: object = {}): Bag {
  const a = was as Bag, b = is as Bag, out = { ...now } as Bag;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!alike(a[k], b[k])) { if (b[k] === undefined) delete out[k]; else out[k] = b[k]; }
  return out;
}
export const ownOf = (p?: Paint): OwnEffect[] => p?.effects?.own ?? [];

/** A number that isn't used, the first from `at` on. */
export function freeNumber(used: ReadonlySet<number>, at = 1) {
  for (let i = 0; i < 9999; i++) { const id = ((at - 1 + i) % 9999) + 1; if (!used.has(id)) return id; }
  throw Error("No free effect number.");
}
/**
 * `now` with what somebody changed from `was` to `is`. `of`: which number here one of theirs is, and for an effect that they made
 * the one it gets. `most`: a world with that many doesn't take another, and what plays it goes on with the built-in one nearest to it.
 */
export function joinPaint(was: Paint | undefined, is: Paint | undefined, now: Paint | undefined, of: (id: number, made: boolean) => number, most = Infinity): Paint | undefined {
  const before = new Map(ownOf(was).map((e) => [e.id, e])), after = new Map(ownOf(is).map((e) => [e.id, e])), numbers = new Map<number, number>();
  for (const id of new Set([...before.keys(), ...after.keys()])) numbers.set(id, of(id, !before.has(id)));
  // Nobody else changed anything: theirs as it is.
  if (alike(was, now) && [...numbers].every(([a, b]) => a === b)) return is;
  const own = new Map(ownOf(now).map((e) => [e.id, e]));
  for (const [id, to] of numbers) {
    const a = before.get(id), b = after.get(id);
    if (!b) own.delete(to);
    // One that somebody took away isn't brought back by changing it.
    else if (a ? own.has(to) && !alike(a, b) : own.has(to) || own.size < most) own.set(to, { ...b, id: to });
  }
  const parts = (p: Paint = original, mine = false) => {
    const { effects: { own: _, recipes, stamp, ...kit } = {} as Effects, ...rest } = p;
    return { rest, recipes, kit: { ...kit, ...(stamp ? { stamp: mine && stamp.own ? { ...stamp, own: numbers.get(stamp.own) ?? of(stamp.own, false) } : stamp } : {}) } };
  };
  const a = parts(was, true), b = parts(is, true), c = parts(now), recipes = each(a.recipes, b.recipes, c.recipes);
  const effects = { ...each(a.kit, b.kit, c.kit), ...(Object.keys(recipes).length ? { recipes } : {}), ...(own.size ? { own: [...own.values()] } : {}) };
  const out = { ...each(a.rest, b.rest, c.rest), ...(Object.keys(effects).length ? { effects } : {}) } as Paint;
  // The first who paints writes down all the colours there are. Taken back, they go again.
  return !is && alike(out, original) ? undefined : out;
}

type Step = { is: Paint | undefined; was: Paint | undefined };
const plain = (e?: OwnEffect) => e && { ...e, id: 0 };
/**
 * What an edit that places effects made since its version says of them: how they look. A later version may have them under other
 * numbers, and doesn't tell which was whose. It goes along as a change to a setting that no world has (`LOOKS`), which a Forge
 * that doesn't know of it leaves alone. `had`: the paint of the version the edit is on. `gone`: how those looked that aren't there
 * any more, since a placed one can be put back whose effect its maker took away. `all`: also of those that are there.
 */
export const LOOKS = "paint.looks";
export function speaksOf(placed: readonly Content[], now: Paint | undefined, had: Paint | undefined, gone: ReadonlyMap<number, OwnEffect> = new Map(), all = true): Paint | undefined {
  const before = new Set(ownOf(had).map((e) => e.id)), there = new Map(ownOf(now).map((e) => [e.id, e])), its = new Set(placed.map((v) => v.own as number | undefined));
  const own = [...its].flatMap((id) => { const e = id === undefined ? undefined : there.has(id) ? (all && !before.has(id) ? there.get(id) : undefined) : gone.get(id); return e ? [{ ...e, id: id! }] : []; });
  return own.length ? ({ effects: { own } } as unknown as Paint) : undefined;
}
/** Of the effects that this step made, each one's number as `sent`, and the one it has `here`. */
export function numbered(sent: Step, here: Step): [number, number][] {
  const made = ({ is, was }: Step) => { const had = new Set(ownOf(was).map((e) => e.id)); return ownOf(is).filter((e) => !had.has(e.id)); };
  const left = made(here);
  return made(sent).flatMap((e) => { const i = left.findIndex((h) => alike(plain(e), plain(h))); return i < 0 ? [] : [[e.id, left.splice(i, 1)[0]!.id] as [number, number]]; });
}
/** What a page wrote down of its author's, as far as it matters here. */
type Edit = { n: string; by: string; on: string; prev?: number; knew?: Record<string, number> };
/**
 * The numbers of the effects while saved edits are put on, one after the other. A number in an edit means what it meant on the page
 * that made it: of several effects with one number, the first of those it knew of. The others have another there as well, the
 * same everywhere, since it follows from the edit that made them.
 */
export class Numbers {
  /** Every effect that an edit made, in their order: the number it was given (`as`), and the one it has here. */
  private readonly made: { by: string; n: number; as: number; id: number }[] = [];
  private readonly heard = new Map<string, Record<string, number>>();
  private readonly base: ReadonlySet<number>;
  /** How each effect looked last, also one that is gone. */
  private readonly last = new Map<number, OwnEffect>();
  /** For each author who goes on from an earlier version: what they call the effects that they spoke of. */
  private readonly calls = new Map<string, Map<number, number>>();
  /** `now`: what the version has that the edits are put on, and `on` its stamp. */
  constructor(now: Paint | undefined, private readonly on?: string) { this.base = new Set(ownOf(now).map((e) => e.id)); this.keep(now); }
  /** Every name that each effect had here. */
  private readonly names = new Map<number, Set<string>>();
  private keep(p?: Paint) {
    for (const e of ownOf(p)) {
      if (this.last.get(e.id) === e) continue;
      this.last.set(e.id, e);
      this.names.set(e.id, (this.names.get(e.id) ?? new Set()).add(e.name));
    }
    return p;
  }
  private used(now?: Paint) { return new Set([...ownOf(now).map((o) => o.id), ...this.made.map((m) => m.id), ...this.last.keys()]); }
  /** A number for what this edit calls by that one: the same everywhere. */
  private another(e: Edit, id: number, used: ReadonlySet<number>) { let at = id; for (const c of e.n) at = (at * 31 + c.charCodeAt(0)) % 9999; return freeNumber(used, at + 1); }
  /**
   * An edit on an earlier version tells how the effects look that it speaks of: which ones they are here. What it says now goes
   * before what its author said earlier, since an effect may have another number on their page once they hear of somebody else's.
   */
  look(e: Edit, was: Paint | undefined, now: Paint | undefined) {
    if (!this.on || e.on === this.on || e.prev === undefined) return;
    const there = ownOf(now), ids = new Set(there.map((o) => o.id)), all = [...there, ...[...this.last.values()].filter((o) => !ids.has(o.id))];
    const calls = this.calls.get(e.by) ?? new Map<number, number>(), left = new Set(ownOf(was)), known = new Map([...left].map((o) => [o.id, this.known(e, o.id)])), found = new Map<number, number>();
    const find = (fits: (o: OwnEffect, h: OwnEffect) => boolean) => {
      for (const o of left) {
        const h = all.find((h) => fits(o, h) && !found.has(h.id));
        if (h) found.set(h.id, o.id), left.delete(o);
      }
    };
    const equal = (o: OwnEffect, h: OwnEffect) => alike(plain(o), plain(h));
    find((o, h) => known.get(o.id) === h.id && equal(o, h));
    find((o, h) => o.id === h.id && equal(o, h));
    find(equal);
    // Somebody changed it since.
    find((o, h) => known.get(o.id) === h.id && o.name === h.name);
    find((o, h) => o.id === h.id && o.name === h.name);
    find((o, h) => o.name === h.name);
    // One that isn't here, also not among those that are gone. Its number may be that of somebody else's, which never had its name.
    for (const o of left) {
      const to = known.get(o.id) ?? o.id;
      if (this.base.has(to) || !this.made.some((m) => m.id === to) || this.names.get(to)?.has(o.name)) continue;
      const id = this.another(e, o.id, this.used(now));
      this.last.set(id, { ...o, id });
      this.names.set(id, new Set([o.name]));
      found.set(id, o.id);
    }
    for (const [id, to] of calls) if (found.has(to)) calls.delete(id);
    for (const [to, id] of found) calls.set(id, to);
    this.calls.set(e.by, calls);
  }
  /** The page that made this edit knew these of the others'. */
  next(e: Edit) {
    const all = this.heard.get(e.by) ?? {};
    for (const [by, n] of Object.entries(e.knew ?? {})) all[by] = Math.max(all[by] ?? 0, n);
    this.heard.set(e.by, all);
  }
  /** Which one the page that made this edit called by this number: it had put on those that it knew of, as here. */
  private known(e: Edit, id: number): number | undefined {
    // Without `prev` it is one of a single page, which knows them all.
    const all = this.heard.get(e.by) ?? {}, page = e.prev === undefined, base = !!this.on && e.on === this.on;
    if (base && this.base.has(id)) return id;
    const calls = base ? undefined : this.calls.get(e.by);
    if (calls?.has(id)) return calls.get(id);
    const taken = new Set((base ? this.base : calls)?.keys()), told = new Set(calls?.values());
    for (const m of this.made) if (!told.has(m.id) && (page || m.by === e.by || m.n <= (all[m.by] ?? 0))) {
      const called = taken.has(m.as) ? m.id : m.as;
      if (called === id) return m.id;
      taken.add(called);
    }
  }
  /** Which effect of the world an edit means. */
  of(e: Edit, id: number) { return this.known(e, id) ?? id; }
  /** What is placed, with the number its effect has here. */
  placed(e: Edit, value: Content): Content {
    const own = value.own as number | undefined, id = own && this.of(e, own);
    return id === own ? value : { ...value, own: id };
  }
  /** The paint after this edit. */
  paint(e: Edit, { was, is }: Step, now: Paint | undefined): Paint | undefined {
    this.look(e, was, now);
    const used = this.used(now), there = new Set(ownOf(now).map((o) => o.id)), looks = new Map(ownOf(is).map((o) => [o.id, o]));
    return this.keep(joinPaint(was, is, now, (id, made) => {
      const known = this.known(e, id);
      // Taken away and put back, as by Undo: the same one.
      if (!made || known !== undefined) return known ?? id;
      // On a later version: one that was here and is gone, or that somebody spoke of.
      const back = this.on && e.on !== this.on && [...this.last.values()].find((o) => !there.has(o.id) && !this.made.some((m) => m.id === o.id) && alike(plain(o), plain(looks.get(id))));
      const to = back ? back.id : used.has(id) ? this.another(e, id, used) : id;
      used.add(to);
      this.made.push({ by: e.by, n: numberOf(e.n).n, as: id, id: to });
      return to;
      // Refused as a whole, the edits would leave the world shut.
    }, maxOwn));
  }
}

/**
 * The same for a layout from before, as Undo keeps it, when others' work came into the world since: an effect of the person's
 * that has another number by now has it there, too. `placed`: what stands in that layout. `numbers`: which ones got another, and
 * which. One that was undone, or whose maker took it away, isn't in the paint that tells of it.
 */
export function laterPaint({ was, is }: Step, now: Paint | undefined, placed: Map<string, Content>, numbers: readonly (readonly [number, number])[] = []): Paint | undefined {
  const after = new Map(ownOf(is).map((e) => [e.id, e])), before = new Set(ownOf(was).map((e) => e.id)), moved = new Map<number, number>(numbers);
  for (const e of ownOf(was)) {
    if (moved.has(e.id) || alike(e, after.get(e.id))) continue;
    const to = [...after.values()].find((o) => !before.has(o.id) && ![...moved.values()].includes(o.id) && alike(plain(e), plain(o)));
    if (to) moved.set(e.id, to.id);
  }
  if (!moved.size) return joinPaint(was, is, now, (id) => id);
  const own = <T extends { own?: number }>(e: T): T => (e.own && moved.has(e.own) ? { ...e, own: moved.get(e.own) } : e);
  const under = (p?: Paint) => p?.effects && { ...p, effects: { ...p.effects, ...(p.effects.own ? { own: p.effects.own.map((e) => ({ ...e, id: moved.get(e.id) ?? e.id })) } : {}), ...(p.effects.stamp ? { stamp: own(p.effects.stamp) } : {}) } };
  for (const [name, e] of placed) placed.set(name, own(e as { own?: number }) as Content);
  return joinPaint(under(was) ?? was, is, under(now) ?? now, (id) => id);
}
