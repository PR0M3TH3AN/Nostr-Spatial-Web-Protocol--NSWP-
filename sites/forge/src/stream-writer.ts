/**
 * The edits of the open world, on their way to this device. Each finished change becomes one (`Lasting.change`), and goes into
 * the same change of the store as the drawing: this device has both of them or neither. What had no room stays here, and goes
 * along with the next one, so no number is ever missing between two that were kept.
 *
 * Edits stand on a version with names that is kept, and on nothing else. A world without one gets its names at its first
 * save, and all that was done until then is one edit in them. Shut (`streamed.open`), none of this does anything.
 */
import { covers, holds, numberOf, type Made } from "./lasting-table.js";
import { editEntry } from "./stream-device.js";
import type { Lasting } from "./stream-state.js";
import { streamed } from "./streamed.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Author } from "./workshop-names.js";
import type { EditRecord } from "./workshop-records.js";

/** What goes along with a drawing. `kept`: it was written. */
export type Beside = { entries: [string, string][]; kept(): void; /** There was something of this page in it. */ own?: boolean };

export class Writer {
  private at: { names: Lasting; who: string | null; world: string; on: string } | undefined;
  /** Not on this device yet, in the order they were made. */
  private waits: EditRecord[] = [];
  private tags = new Map<string, string>();
  /** What the last drawing had of the edits after its version. It outlasts a change that couldn't be told apart. */
  private had: { world: string; numbers: Record<string, number> } | undefined;

  /**
   * From here on every change of this world is an edit on `on`, a version of it that is kept. `edits`: those put onto it to show
   * it. `here`: the numbers of theirs this device has; the others are written with the first change, since that stands on them.
   */
  goOn(names: Lasting, who: string | null, world: string, on: string, made?: Made, edits: readonly EditRecord[] = [], here: ReadonlySet<string> = new Set()) {
    if (!streamed.open || typeof indexedDB === "undefined") return;
    // A save while building goes on: what isn't in it still waits.
    const has = holds(made), same = this.at?.names === names && this.at.world === world && this.at.who === who;
    this.waits = same ? this.waits.filter((e) => !covers(has, { [e.by]: numberOf(e.n).n })) : edits.filter((e) => !here.has(e.n));
    if (this.at?.names !== names) this.tags.clear();
    this.at = { names, who, world, on };
    names.recording();
  }
  /** Edits of others that landed in the open world: those this device hasn't got go along with the next drawing. */
  arrived(edits: readonly EditRecord[], here: ReadonlySet<string>) {
    const waits = new Set(this.waits.map((e) => e.n));
    this.waits = [...edits.filter((e) => !here.has(e.n) && !waits.has(e.n)), ...this.waits];
  }
  /** Another world is open, or none that edits may be written for. */
  rest() { this.at = undefined; this.waits = []; this.had = undefined; }
  /** The version the edits of this world stand on. Nothing: none are written for it now. */
  on(who: string | null, world: string) { return this.at?.who === who && this.at.world === world ? this.at.on : undefined; }
  /** Those this device had no room for. */
  get unkept(): readonly EditRecord[] { return this.waits; }
  /** For the line beside the drawing: up to where the edits of this world are in it. */
  knew(world: string) { return this.had?.world === world ? this.had.numbers : undefined; }

  /** A change of this world was finished, by the person or by `by`. Nothing: no edits are written here, and the drawing goes as ever. */
  change(r: Recipe, who: string | null, world: string, by?: Author): Beside | undefined {
    const at = this.at;
    if (!streamed.open || !at || at.who !== who || at.world !== world) return;
    let own = false;
    try {
      const edit = at.names.change(r, at.on, by && this.tagOf(at.names, by));
      if (edit) this.waits.push(edit), (own = true);
    } catch (e) {
      // The drawing is kept as it was before there were edits, and it says up to which of them it goes. The next save stops.
      console.warn("Forge: this change couldn't be told apart, so only the drawing is kept.", e);
      this.at = undefined;
      return;
    }
    this.had = { world, numbers: at.names.knew() };
    const these = [...this.waits];
    return { own, entries: these.map((e) => editEntry(who, world, e)), kept: () => { this.waits = this.waits.filter((e) => !these.includes(e)); } };
  }
  /** The table for a save. What isn't an edit yet becomes one first: a version never has a number it hasn't the work of. Nothing where a world without names wasn't changed. */
  table(names: Lasting, r: Recipe, world: string): Made | undefined {
    const before = names.on;
    names.recording();
    const at = this.at?.names === names ? this.at : undefined, edit = names.change(r, at?.on ?? before);
    if (edit && at) this.waits.push(edit);
    return before || names.edited ? names.table(r, world) : undefined;
  }
  private tagOf(names: Lasting, by: Author) {
    const key = by.kind + " " + by.name, tag = this.tags.get(key) ?? names.names.author(by);
    this.tags.set(key, tag);
    return tag;
  }
}
