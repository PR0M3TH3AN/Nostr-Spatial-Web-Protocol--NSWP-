/** Opening a world: its newest version, and every edit since. */
import { covers, hash, holds, newer, numberOf, stampOf, type Made } from "./lasting-table.js";
import type { Document, Entry, Library } from "./library.js";
import { deviceEdits } from "./stream-device.js";
import { inOrder, type Slot } from "./stream-edits.js";
import { withEdits, type Told } from "./stream-state.js";
import { Closed } from "./device.js";
import { Late, Stuck, Unsure } from "./sending.js";
import { Lasting } from "./stream-state.js";
import type { Filed } from "./stream-own.js";
import { Apart, BROKEN, Crowded, Gap, isUnsure, NewerForm, Unreadable, UNASKED, UNREACHED, UNREAD } from "./streamed.js";
import type { Recipe } from "./voxel/recipe.js";
import type { EditRecord } from "./workshop-records.js";
export { Lasting } from "./stream-state.js";

export type Base = { recipe: Recipe; made?: Made };
/**
 * `kept`: the version itself, where `edits` were put onto it. `shut`: why nothing may be saved over this world. `lacks`: it may
 * have a table that isn't here (`isUnsure`), and may be saved. `tell`: something else to say when it opens. `apart`: it is shut
 * for edits that don't go onto it, and `otherSide` may find what they do go onto.
 */
export type Opened = Base & { kept?: Base; edits?: EditRecord[]; told?: Told; shut?: string; lacks?: string; tell?: string; apart?: true };

/**
 * The edits that aren't in this version yet. Ones made on a version this one doesn't come from can't be put onto it, nor
 * ones that were built on another that isn't here (`prev`, `knew`). Give it all there are: one place may have what another lacks.
 * `comes`: versions that are in this one, beside those its table has room for.
 */
export async function missing(edits: readonly EditRecord[], { recipe, made, comes }: Base & { comes?: readonly string[] }): Promise<{ edits: EditRecord[]; stamp: string }> {
  const has = holds(made), left = edits.filter((e) => !covers(has, { [e.by]: numberOf(e.n).n }));
  if (!left.length) return { edits: [], stamp: "" };
  const stamp = await stampOf(recipe, made), known = new Set([stamp, ...(made?.from ?? []), ...(comes ?? [])]);
  if (!made || left.some((e) => !hash(e.on) || !known.has(e.on))) throw new Apart();
  const here = new Set(left.map((e) => e.n)), is = (by: string, n: number) => covers(has, { [by]: n }) || here.has(by + "-" + n);
  if (left.some((e) => !is(e.by, e.prev!) || Object.entries(e.knew ?? {}).some(([by, n]) => !is(by, n)))) throw new Gap();
  return { edits: left, stamp };
}
/** The version with every edit since, each once. Nothing where there is none. */
export async function newest(base: Base & { comes?: readonly string[] }, ...sets: readonly EditRecord[][]): Promise<(Required<Base> & { edits: EditRecord[]; told: Told }) | undefined> {
  const { edits, stamp } = await missing(inOrder(...sets), base);
  if (!edits.length) return;
  try {
    return { ...withEdits(base.recipe, base.made!, edits, stamp), edits };
  } catch (e) {
    // They were read, and don't make a world: kept, and never saved over.
    console.warn("Forge: newer changes don't fit this version.", e);
    throw new Crowded();
  }
}
/** Neither this device nor the account has it, or not whole. */
export class Lost extends Error {
  constructor() { super("This device no longer has this world."); }
}
/**
 * A version of My Worlds with its own table, or with why it isn't here (`lacks`). This device knows it where the version was
 * opened or saved here. Content that is here for another world may be shown, but whether this one has a table is then the
 * account's to say. `seen`: the content, where it was read already. `look`: what the account can say of a version that didn't
 * come whole. Nothing to show at all: this throws.
 * The large store can't be read, and the small one has this very version without a table (`UNREAD`): it opens at once, and
 * `tableFor` asks the account behind it.
 */
export async function retrieve(lib: Library, row: Entry, exact: (event: string) => Promise<Document>, seen?: Recipe, look?: Look): Promise<Document> {
  let wrong: unknown;
  const here = await lib.get(row).catch((e) => void (wrong = e)), of = (doc: Document | { recipe: Recipe }): Document => ({ ...doc, info: row });
  if (here && (!row.event || (!isUnsure(here.lacks) && (here.made || here.lacks || lib.has(row))) || (here.lacks === UNREAD && lib.has(row) && lib.bare(row)))) return of(here);
  if (!row.event) { if (seen) return { ...of({ recipe: seen }), ...(wrong instanceof Closed ? { lacks: UNREAD } : {}) }; throw wrong instanceof Closed || /newer Forge/.test(String(wrong)) ? wrong : new Lost(); }
  return tableFor(row, seen ?? here?.recipe, exact, look);
}
/** A version of the account with its table, or with why that isn't here. `recipe`: its content, where this device has it. */
export async function tableFor(row: Entry, recipe: Recipe | undefined, exact: (event: string) => Promise<Document>, look?: Look): Promise<Document> {
  const of = (doc: Document | { recipe: Recipe }): Document => ({ ...doc, info: row }), event = row.event!;
  try {
    const doc = await exact(event);
    if (doc.info.world !== row.world || doc.info.root !== row.root) throw Error("Wrong account revision.");
    return of(doc);
  } catch (e) {
    if (!recipe) throw e;
    // Nobody answered: asking for less of it wouldn't help.
    const what = e instanceof Late ? undefined : await look?.(event).catch(() => undefined);
    if (what === "none") return of({ recipe });
    return { ...of({ recipe }), lacks: what === "there" ? BROKEN : what === "newer" ? new NewerForm().message : UNREACHED };
  }
}
/** `Cloud.tableOf`. */
type Look = (event: string) => Promise<"there" | "newer" | "none">;
/**
 * A save without a table, over a version that may have one: with the table that belongs to it. Who made what is then told
 * from the version before. It has none, or it is nowhere any more: the save goes as it is. Nobody can say: `Unsure`. It had one
 * that can't be read whole: `Stuck`, with what the person can do.
 */
export async function withTable(doc: Document, event: string, exact: (event: string) => Promise<Document>, look: Look): Promise<Document> {
  let before: Document;
  try {
    before = await exact(event);
  } catch (e) {
    const what = e instanceof Late ? undefined : await look(event).catch(() => undefined);
    if (what === "none") return doc;
    if (what) throw new Stuck(what === "there" ? "A part of its last version is missing in your account. Save As sends yours, as a world of its own." : new NewerForm().message);
    throw new Unsure("Its last version in your account can't be read just now. It is sent when that answers. Save As sends it now, as a world of its own.");
  }
  if (before.lacks) throw new Stuck(before.lacks);
  if (!before.made) return doc;
  return { ...doc, made: (await Lasting.open(before.recipe, before.made, { name: "You", kind: "person" })).table(doc.recipe, doc.info.world) };
}
/**
 * Something came late, and the world would have to open again for it. Never under somebody who walks in it or has something
 * in hand: it waits, and that is told once (`told`: whether there was something to tell). `still`: whether it is wanted at all.
 */
export async function whenFree(free: () => boolean, still: () => boolean, told: () => boolean, pause = 1000): Promise<boolean> {
  for (let said = false; still(); ) {
    if (free()) return true;
    said ||= told();
    await new Promise((r) => setTimeout(r, pause));
  }
  return false;
}
/**
 * The names for a drawing that nobody saved, which was written down without them: it goes on from `before`, and `knew` says
 * which edits after that one were on screen. They are told as at any save, from what was there before the drawing. Not all of
 * those edits are on this device: nothing, since their pieces would count as new ones, and be there twice in the end.
 */
export async function tableFrom(who: string | null, before: Document, drawing: Recipe, knew: Record<string, number> = {}): Promise<Made | undefined> {
  if (!before.made) return;
  const { world } = before.info, seen = (await deviceEdits(who, world, before.made)).filter((e) => covers(knew, { [e.by]: numberOf(e.n).n }));
  const at = (await newest(before, seen)) ?? { recipe: before.recipe, made: before.made };
  return covers(holds(at.made), knew) ? (await Lasting.open(at.recipe, at.made, YOU)).table(drawing, world) : undefined;
}
const YOU = { name: "You", kind: "person" } as const;
/**
 * The way back from `Apart`: a Forge from before saved over a world with edits, or two devices' edits don't go together. What
 * they were made on is among the world's other versions, and with the edits it is the other side. `versions`: those, the open one
 * too, the likeliest first. `side`: that version with every edit that `shown` lacks. `names`: for going on with `shown` instead.
 * They have the numbers of those edits, so a save with them says that it was made knowing all of them. Nothing found: nothing.
 */
export async function otherSide(shown: Base, ours: EditRecord[], theirs: EditRecord[], versions: AsyncIterable<Base>): Promise<{ side: Required<Base>; names: Lasting; at: number } | undefined> {
  const all = inOrder(ours, theirs), has = holds(shown.made), want = all.filter((e) => !covers(has, { [e.by]: numberOf(e.n).n }));
  if (!want.length) return;
  for await (const v of versions) for (const some of [all, theirs]) try {
    // One that has them all already, as this device puts it together, counts as well: the version below it may be gone by now.
    const side = v.made && ((await newest(v, some)) ?? { recipe: v.recipe, made: v.made }), had = holds(side?.made);
    if (!side || want.some((e) => !covers(had, { [e.by]: numberOf(e.n).n }))) continue;
    return { side, names: await onWith(shown, side), at: Math.max(...want.map((e) => e.at)) * 1000 };
  } catch (e) {
    // Not on this one.
    if (!(e instanceof NewerForm)) throw e;
  }
  return;
}
/** This table, and that the numbers of the other one's authors are given. */
function knowing(made: Made, other: Made): Made {
  const last = holds(other), here = new Set(made.authors.map((a) => a[0]));
  return { ...made, authors: [...made.authors.map(([tag, n, kind, name]): Made["authors"][number] => [tag, Math.max(n, last[tag] ?? 0), kind, name]), ...other.authors.filter((a) => !here.has(a[0]))] };
}
/**
 * With the version in the person's own folder (stream-own.ts), where that has something `shown` lacks. It comes from what is
 * open here: it opens instead, and whatever was drawn on this device since is put onto it, so two devices that went on from one
 * version need no choice. Neither comes from the other: `apart`, and `besideFiled` has both sides. Nothing new there: nothing.
 */
export async function withFiled(who: string, world: string, base: Base, shown: Base, filed: Filed, slot: readonly EditRecord[] = []): Promise<Opened | undefined> {
  if (shown.made && covers(holds(shown.made), filed.front.written.list.holds)) return;
  const { is, from, holds: all } = filed.front.written.list, before = await stampOf(base.recipe, base.made);
  // One without a table says nothing of whose work is in it.
  const how = newer({ stamp: is, from, holds: all }, { stamp: before, from: base.made?.from ?? [], ...(base.made ? { holds: holds(base.made) } : {}) });
  if (how === "b" || how === "same") return;
  const its = { recipe: filed.recipe, made: filed.made };
  if (how === "apart") {
    // Both went on from one version, and what was drawn here since is still on this device, stroke by stroke: it goes onto theirs
    // all the same. Only where nothing of what is open is missing afterwards. Otherwise a person chooses.
    const got = shown.made && await newest({ ...its, comes: [...from, before] }, await oursOf(who, world, filed.made), [...slot]).catch((e) => { if (!(e instanceof NewerForm)) throw e; });
    return got && covers(holds(got.made), holds(shown.made)) ? { ...got, kept: its } : shut(shown, new Apart());
  }
  try {
    // After many saves of the other device the version these edits stand on is no longer named there. That one is told to be in it.
    const got = await newest({ ...its, comes: [...from, before] }, await oursOf(who, world, filed.made), [...slot]);
    return got ? { ...got, kept: its } : its;
  } catch (e) {
    if (e instanceof NewerForm) return shut(shown, e);
    throw e;
  }
}
/** What `withFiled` called `apart`: the folder's version, with the edits that go onto it, and the names for going on with `shown` instead. */
export async function besideFiled(who: string, world: string, shown: Base, filed: Filed, slot: readonly EditRecord[] = []): Promise<{ side: Required<Base>; names: Lasting; at: number }> {
  const its = { recipe: filed.recipe, made: filed.made };
  let side: Required<Base> = its;
  for (const some of [[await oursOf(who, world, filed.made), [...slot]], [[...slot]]]) try { side = (await newest(its, ...some)) ?? its; break; } catch (e) { if (!(e instanceof NewerForm)) throw e; }
  return { side: { recipe: side.recipe, made: side.made }, names: await onWith(shown, side), at: filed.info.date };
}
/** This device's edits, where it can give them out. */
const oursOf = (who: string, world: string, made?: Made) => deviceEdits(who, world, made).catch((e) => { if (e instanceof Closed) return [] as EditRecord[]; throw e; });
/** The names for going on with `shown` and not with `side`: a save with them says that it was made knowing all that is there. */
const onWith = async (shown: Base, side: Required<Base>) =>
  Lasting.open(shown.recipe, shown.made ? knowing(shown.made, side.made) : (await Lasting.open(side.recipe, side.made, YOU)).table(shown.recipe), YOU);
const shut = (base: Base, e: NewerForm): Opened => ({ ...base, shut: e.message, ...(e instanceof Apart ? { apart: true } : {}) });
/** With what this device has. It takes no question to anybody. Whatever is wrong with the edits, the version opens. */
export async function withOurs(who: string | null, world: string, base: Base & { lacks?: string }): Promise<Opened> {
  if (base.lacks && !isUnsure(base.lacks)) return { ...base, shut: base.lacks };
  try {
    const got = await newest(base, await deviceEdits(who, world, base.made));
    return got ? { ...got, kept: base } : base;
  } catch (e) {
    // Couldn't be asked, which says nothing of the edits. Any that are there wait for the next opening.
    if (e instanceof Closed) return base.made ? { ...base, tell: UNASKED } : base;
    return shut(base, e instanceof NewerForm ? e : new Unreadable());
  }
}
/** With what the account has too. `shown`: what is open now. Nothing where that is all there is. No answer: this throws. */
export async function withTheirs(who: string, world: string, base: Base, shown: Base, slot: () => Promise<Slot | undefined>): Promise<Opened | undefined> {
  try {
    const got = await slot();
    if (!got || covers(holds(shown.made), got.upTo)) return;
    const all = await newest(base, await oursOf(who, world, base.made), got.edits);
    return all && { ...all, kept: base };
  } catch (e) {
    if (e instanceof NewerForm) return shut(shown, e);
    throw e;
  }
}
