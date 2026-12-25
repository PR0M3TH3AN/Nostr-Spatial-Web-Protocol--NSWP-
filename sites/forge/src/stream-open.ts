/** Opening a world: its newest version, and every edit since. */
import { covers, hash, holds, numberOf, stampOf, type Made } from "./lasting-table.js";
import type { Document, Entry, Library } from "./library.js";
import { deviceEdits } from "./stream-device.js";
import { inOrder, type Slot } from "./stream-edits.js";
import { withEdits } from "./stream-state.js";
import { Closed } from "./device.js";
import { Late, Stuck, Unsure } from "./sending.js";
import { Lasting } from "./stream-state.js";
import { Apart, BROKEN, Gap, isUnsure, NewerForm, Unreadable, UNASKED, UNREACHED, UNREAD } from "./streamed.js";
import type { Recipe } from "./voxel/recipe.js";
import type { EditRecord } from "./workshop-records.js";
export { Lasting } from "./stream-state.js";

export type Base = { recipe: Recipe; made?: Made };
/**
 * `kept`: the version itself, where edits were put onto it. `shut`: why nothing may be saved over this world. `lacks`: it may
 * have a table that isn't here (`isUnsure`), and may be saved. `tell`: something else to say when it opens.
 */
export type Opened = Base & { kept?: Base; shut?: string; lacks?: string; tell?: string };

/**
 * The edits that aren't in this version yet. Ones made on a version this one doesn't come from can't be put onto it, nor
 * ones that were built on another that isn't here (`prev`, `knew`). Give it all there are: one place may have what another lacks.
 */
export async function missing(edits: readonly EditRecord[], { recipe, made }: Base): Promise<{ edits: EditRecord[]; stamp: string }> {
  const has = holds(made), left = edits.filter((e) => !covers(has, { [e.by]: numberOf(e.n).n }));
  if (!left.length) return { edits: [], stamp: "" };
  const stamp = await stampOf(recipe, made), known = new Set([stamp, ...(made?.from ?? [])]);
  if (!made || left.some((e) => !hash(e.on) || !known.has(e.on))) throw new Apart();
  const here = new Set(left.map((e) => e.n)), is = (by: string, n: number) => covers(has, { [by]: n }) || here.has(by + "-" + n);
  if (left.some((e) => !is(e.by, e.prev!) || Object.entries(e.knew ?? {}).some(([by, n]) => !is(by, n)))) throw new Gap();
  return { edits: left, stamp };
}
/** The version with every edit since, each once. Nothing where there is none. */
export async function newest(base: Base, ...sets: readonly EditRecord[][]): Promise<Required<Base> | undefined> {
  const { edits, stamp } = await missing(inOrder(...sets), base);
  if (!edits.length) return;
  try {
    return withEdits(base.recipe, base.made!, edits, stamp);
  } catch (e) {
    // They were read, and don't make a world: kept, and never saved over.
    console.warn("Forge: newer changes don't fit this version.", e);
    throw new Apart();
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
const shut = (base: Base, e: NewerForm): Opened => ({ ...base, shut: e.message });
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
    const ours = await deviceEdits(who, world, base.made).catch((e) => { if (e instanceof Closed) return []; throw e; });
    const all = await newest(base, ours, got.edits);
    return all && { ...all, kept: base };
  } catch (e) {
    if (e instanceof NewerForm) return shut(shown, e);
    throw e;
  }
}
