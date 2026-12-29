/**
 * What a test of worlds that save by themselves (saving-test.ts) left behind, once it has ended: its worlds in the person's own
 * folder, which no other visit opens, and what it kept in this browser. They can be taken away from the row in My Worlds.
 *
 * A world is only ever the test's or not: the test starts from none, and neither side writes to a world whose newest file it
 * can't read. So the newest file says it for all of them.
 */
import type { OwnFiles } from "nswp-sdk/three";
import { validId } from "./library.js";
import { OWN } from "./saving-door.js";
import { isTests } from "./saving-test.js";
import { readList } from "./stream-pack.js";

/** Their files, the oldest first: with only some of them taken away the newest is still there, and says whose the rest is. */
export type TestWorld = { world: string; files: string[] };
type Folder = Pick<OwnFiles, "allowed" | "list" | "get" | "remove">;
/** The large stores a test makes: the Forge's own, and the one for things people carry. Asked for by name where a browser doesn't list them. */
const LARGE = ["forge-device", "nswp-items"];
const silent = () => Error("Your files can't be read just now. Try again in a moment.");

/** Not to be read, also while it isn't said yet whether they allowed it: it throws, so that nobody takes that for none. */
export async function testWorlds(own: Folder | null | undefined): Promise<TestWorld[]> {
  if (!own?.allowed) throw silent();
  const all = await own.list(), found: TestWorld[] = [];
  if (all.is !== "done") throw silent();
  for (const { key } of all.worlds.filter((w) => validId(w.key) && w.versions > 0)) {
    const of = await own.list(key);
    if (of.is !== "done") throw silent();
    // Sealed for several people, or nobody says which is the newest: not ours to say, and so left alone.
    const newest = of.versions.find((v) => v.file === of.newest && !v.sealed);
    if (!newest) continue;
    const got = await own.get(newest.file);
    if (got.is !== "done") throw silent();
    if (await readList(got.bytes).then((it) => isTests(it.list.needs), () => false))
      found.push({ world: key, files: [...of.versions.filter((v) => v !== newest).sort((a, b) => a.at - b.at), newest].map((v) => v.file) });
  }
  return found;
}
/** Into the bin of their files, and then what the test kept in this browser: else the next test would send them again. */
export async function deleteTestWorlds(own: Folder, all: TestWorld[]) {
  for (const file of all.flatMap((w) => w.files)) {
    const got = await own.remove(file);
    if (got.is !== "done" && !(got.is === "refused" && got.why === "not-found")) throw Error("Not all of them could be deleted. Press again for the rest.");
  }
  for (const key of Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "")) if (key.startsWith(OWN)) localStorage.removeItem(key);
  // Held open by a tab that is still in the test, it goes when that one is closed.
  const stores = await indexedDB.databases?.().catch(() => []) ?? [];
  for (const name of new Set([...LARGE.map((n) => OWN + n), ...stores.flatMap((d) => (d.name?.startsWith(OWN) ? [d.name] : []))]))
    await new Promise<void>((done) => { const gone = indexedDB.deleteDatabase(name); gone.onsuccess = gone.onerror = gone.onblocked = () => done(); });
}
