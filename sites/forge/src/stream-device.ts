/**
 * The edits after a version, on this device: one entry for each, in the store that holds the drawings.
 *
 *   forge-edits:<owner's key, or guest>:<world>:<tag>:<number, 9 digits> → { v: 1, edit }
 *
 * The version itself is the drawing under its hash as ever, with its names in it (lasting-table.ts), so this device has all
 * of a world by itself: no entry only points at a file elsewhere. Each page adds under a tag of its own, so two tabs never
 * write the same key. A Forge from before looks for drawings under `forge:` and for `near:`, and neither counts, shows nor
 * clears what stands here. `forge-file:<owner>:<world>` is a file on its way out (stream-outbox.ts).
 */
import { covers, numberOf, type Made, holds } from "./lasting-table.js";
import { device } from "./device.js";
import { readEdit } from "./stream-edits.js";
import { placeOf } from "./saving-test.js";
import { NewerForm, streamed } from "./streamed.js";
import type { EditRecord } from "./workshop-records.js";

const shelf = (who: string | null) => "forge-edits:" + (placeOf(who) ?? "guest") + ":", place = (who: string | null, world: string) => shelf(who) + world + ":";
/** The worlds this device has edits of. */
export const editedWorlds = async (who: string | null) => new Set((await device.under(shelf(who))).map(([key]) => key.slice(shelf(who).length).split(":")[0]!));
/** Only what each author has added since `made`. An entry in a form this Forge doesn't know: `NewerForm`. */
export async function deviceEdits(who: string | null, world: string, made?: Made): Promise<EditRecord[]> {
  const from = place(who, world), has = holds(made);
  return (await device.under(from)).flatMap(([key, text]) => {
    const [tag, n] = key.slice(from.length).split(":");
    if (covers(has, { [tag]: Number(n) })) return [];
    let o: { v?: unknown; edit?: unknown };
    try { o = JSON.parse(text); } catch { throw new NewerForm(); }
    if (o?.v !== 1) throw new NewerForm();
    const edit = readEdit(o.edit);
    if (edit.n !== tag + "-" + Number(n)) throw new NewerForm();
    return [edit];
  });
}
/** One edit as it is written, to go into the same change of the store as the drawing it belongs to. */
export function editEntry(who: string | null, world: string, edit: EditRecord): [string, string] {
  const { tag, n } = numberOf(edit.n);
  return [place(who, world) + tag + ":" + String(n).padStart(9, "0"), JSON.stringify({ v: 1, edit })];
}
/** Adds one, or gives nothing up: it is written when this ends. */
export async function keepEdit(who: string | null, world: string, edit: EditRecord) {
  if (!streamed.open) throw Error("Edits aren't written by this Forge.");
  await device.keep([editEntry(who, world, edit)]);
}
/** Takes off the device what `made`, a version that is safely kept, has in it. */
export async function dropEdits(who: string | null, world: string, made: Made) {
  if (!streamed.open) throw Error("Edits aren't written by this Forge.");
  const from = place(who, world), has = holds(made);
  await device.drop((await device.under(from)).map(([k]) => k).filter((k) => { const [tag, n] = k.slice(from.length).split(":"); return covers(has, { [tag]: Number(n) }); }));
}
