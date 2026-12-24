/** Opening a world: its newest version, and every edit since. */
import { covers, hash, holds, numberOf, stampOf, type Made } from "./lasting-table.js";
import { deviceEdits } from "./stream-device.js";
import { inOrder, type Slot } from "./stream-edits.js";
import { withEdits } from "./stream-state.js";
import { Apart, Gap, NewerForm, Unreadable } from "./streamed.js";
import type { Recipe } from "./voxel/recipe.js";
import type { EditRecord } from "./workshop-records.js";
export { Lasting } from "./stream-state.js";

export type Base = { recipe: Recipe; made?: Made };
/** `kept`: the version itself, where edits were put onto it. `shut`: why nothing may be saved over this world. */
export type Opened = Base & { kept?: Base; shut?: string };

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
const shut = (base: Base, e: NewerForm): Opened => ({ ...base, shut: e.message });
/** With what this device has. It takes no question to anybody. Whatever is wrong with the edits, the version opens. */
export async function withOurs(who: string | null, world: string, base: Base): Promise<Opened> {
  try {
    const got = await newest(base, await deviceEdits(who, world, base.made));
    return got ? { ...got, kept: base } : base;
  } catch (e) {
    return shut(base, e instanceof NewerForm ? e : new Unreadable());
  }
}
/** With what the account has too. `shown`: what is open now. Nothing where that is all there is. No answer: this throws. */
export async function withTheirs(who: string, world: string, base: Base, shown: Base, slot: () => Promise<Slot | undefined>): Promise<Opened | undefined> {
  try {
    const got = await slot();
    if (!got || covers(holds(shown.made), got.upTo)) return;
    const all = await newest(base, await deviceEdits(who, world, base.made), got.edits);
    return all && { ...all, kept: base };
  } catch (e) {
    if (e instanceof NewerForm) return shut(shown, e);
    throw e;
  }
}
