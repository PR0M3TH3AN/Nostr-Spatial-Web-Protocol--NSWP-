import { device } from "./device.js";
import { earlier, stateOf, unsaved, type Draft, type State } from "./drafts.js";
import { savingTest } from "./saving-test.js";
import { FORMAT, type Recipe } from "./voxel/recipe.js";
import { pictureWorker } from "./world-pictures.js";

/** Reads what this device keeps, away from the page's own work, and remembers it for the visit. */
export function draftSearch() {
  const read = new Map<string, State | null>();
  let queue: Promise<unknown> = Promise.resolve();
  /** All of them, each read once in a visit. */
  async function states(prefix: string): Promise<State[]> {
    const roots = await device.roots(prefix), fresh = roots.filter((r) => !read.has(prefix + r));
    if (fresh.length) {
      // The older, small store is only the page's to read; the worker opens the large one itself.
      const texts: Record<string, string> = {};
      for (const r of fresh) {
        // A worker has no part in the test's door (saving-door.ts), so there the page reads both for it.
        const text = device.near(prefix + r) ?? (savingTest.who ? await device.body(prefix + r) : null);
        if (text !== null) texts[r] = text;
      }
      const worker = pictureWorker();
      try {
        const got = await new Promise<[string, State | null][]>((resolve, reject) => {
          worker.onmessage = ({ data }) => data ? resolve(data) : reject(Error("Kept drawings couldn't be read."));
          worker.onerror = worker.onmessageerror = () => reject(Error("Kept drawings couldn't be read."));
          worker.postMessage({ drafts: { prefix, roots: fresh, texts } });
        });
        for (const [root, state] of got) read.set(prefix + root, state);
      } finally {
        worker.terminate();
      }
    }
    return roots.map((r) => read.get(prefix + r)).filter((s) => !!s);
  }
  /** One look at a time: a second one finds what the first has read. */
  function look<T>(prefix: string, make: (all: State[]) => T): Promise<T> {
    const mine = queue.then(() => states(prefix)).then(make);
    queue = mine.catch(() => {});
    return mine;
  }
  return {
    unsaved: (prefix: string, known: () => Set<string>): Promise<Draft[]> => look(prefix, (all) => unsaved(all, known(), device.getItem(prefix + "last"))),
    /** The kept drawings that this one goes on from. */
    before: (prefix: string, root: string, recipe: () => Recipe): Promise<string[]> => look(prefix, (all) => {
      const to = all.find((s) => s.root === root) ?? stateOf(root, JSON.stringify(recipe()), FORMAT);
      return to ? earlier(all, to) : [];
    }),
  };
}
