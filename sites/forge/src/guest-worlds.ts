/**
 * Worlds somebody made in this browser before they signed in. They stand in a place of their own on this device, and the
 * account's list never reads it. After signing in My Worlds tells of them, and a press brings them along: copied, read again
 * and compared. What the guest had stays where it is.
 */
import { isHex64 } from "@nswp/core";
import { id, living, thumbnail, title, validId, type Entry, type Library, type Mark, type Revision } from "./library.js";
import { Lasting, withOurs, type Opened } from "./stream-open.js";
import { stateRoot } from "./voxel/recipe.js";

/** Where this browser notes which of them were brought along: into which account is nobody's business here. */
export const BROUGHT = "forge:brought";
const MOST = 512;
export type Brought = [world: string, root: string];
export function readBrought(text: string | null): Brought[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(all) ? all.filter((b): b is Brought => Array.isArray(b) && b.length === 2 && validId(b[0]) && isHex64(b[1])).slice(0, MOST) : [];
  } catch {
    return [];
  }
}
/** One of each world, and the newest noted last goes out last. */
export const withBrought = (all: Brought[], it: Pick<Entry, "world" | "root">): Brought[] => [[it.world, it.root] as Brought, ...all.filter(([w]) => w !== it.world)].slice(0, MOST);

/** The newest version of every world of the guest's that lives and wasn't brought along as it is, newest first. */
export function guestsLeft(rows: Entry[], marks: Mark[], brought: Brought[]): Entry[] {
  const newest = new Map<string, Entry>(), done = new Map(brought);
  for (const r of living(rows, marks)) if (r.date > (newest.get(r.world)?.date ?? -1)) newest.set(r.world, r);
  return [...newest.values()].filter((r) => done.get(r.world) !== r.root).sort((a, b) => b.date - a.date);
}
/**
 * As which world it stands in the account. The same one, unless the account's is no version of the guest's any more, because
 * somebody went on with it there, or was deleted there: then it gets a place of its own, and nothing is saved over.
 */
export function placeOf(it: Entry, versions: Entry[], account: Entry[], marks: Mark[]): { world: string; name: string; parent: string | null } {
  const there = account.filter((r) => r.world === it.world).sort((a, b) => b.date - a.date)[0];
  const gone = !!there && !living([there], marks).length || marks.some((m) => m.world === it.world && m.name !== null);
  if (gone) return { world: id(), name: it.name, parent: null };
  if (!there) return { world: it.world, name: it.name, parent: it.parent };
  if (!versions.some((v) => v.root === there.root)) return { world: id(), name: title(Array.from(it.name).slice(0, 29).join("") + " copy"), parent: null };
  return { world: it.world, name: it.name, parent: there.root === it.root ? there.parent : there.event ? there.root : it.parent };
}
/** Copies this world, reads the copy again, and says how it is listed now. Whatever fails, the guest's own stays as it was. */
export async function bringOver(from: Library, to: Library, it: Entry, account: Entry[], marks: Mark[]): Promise<Revision> {
  const versions = from.list().filter((r) => r.world === it.world), place = placeOf(it, versions, account, marks);
  const kept = await from.get(it);
  if (!kept) throw Error(it.name + " isn't on this device any more.");
  // The edits beside it stand in the guest's place, where the account doesn't look: they come along as a version of their own.
  const newest: Opened = kept.made ? await withOurs(from.who, it.world, kept) : kept, more = !!newest.kept;
  if (newest.shut) throw Error(it.name + " has newer changes that can't be put together here. It stays where it is.");
  const { event: _, address: __, ...own } = it, { recipe } = newest;
  const info: Revision = { ...own, ...place, ...(more ? { root: await stateRoot(recipe), count: recipe.edits.length, thumb: thumbnail([], recipe), date: it.date + 1, parent: place.world === it.world ? it.root : place.parent } : {}) };
  const made = newest.made && place.world !== it.world ? (await Lasting.open(newest.recipe, newest.made, { name: "You", kind: "person" })).table(newest.recipe, place.world) : newest.made;
  await to.put(info, newest.recipe, false, made);
  // Reading checks the drawing against its hash.
  const copy = await to.get(info);
  if (!copy || (made && !copy.made)) throw Error("This device didn't keep the copy of " + it.name + ".");
  // Its earlier versions come along to this device's list, as far as there is room and they can be read. Only the newest one goes up.
  if (place.world === it.world) for (const old of versions.filter((r) => more || r.root !== it.root).sort((a, b) => b.date - a.date)) {
    if (account.some((r) => r.world === old.world && r.root === old.root)) continue;
    try {
      const doc = await from.get(old);
      if (doc) await to.put(doc.info, doc.recipe, false, doc.made);
    } catch { /* It stays among the guest's. */ }
  }
  return info;
}
