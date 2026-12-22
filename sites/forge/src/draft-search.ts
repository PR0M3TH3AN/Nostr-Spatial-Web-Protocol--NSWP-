import { device } from "./device.js";
import { unsaved, type Draft, type State } from "./drafts.js";
import { pictureWorker } from "./world-pictures.js";

/** Reads what this device keeps, away from the page's own work, and remembers it for the visit. */
export function draftSearch() {
  const read = new Map<string, State | null>();
  let queue: Promise<unknown> = Promise.resolve();
  async function look(prefix: string, known: Set<string>): Promise<Draft[]> {
    const roots = await device.roots(prefix), fresh = roots.filter((r) => !read.has(prefix + r));
    if (fresh.length) {
      // The older, small store is only the page's to read; the worker opens the large one itself.
      const texts: Record<string, string> = {};
      for (const r of fresh) {
        const text = device.near(prefix + r);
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
    return unsaved(roots.map((r) => read.get(prefix + r)).filter((s) => !!s), known, device.getItem(prefix + "last"));
  }
  /** One look at a time: a second one finds what the first has read. */
  return (prefix: string, known: () => Set<string>) => {
    const mine = queue.then(() => look(prefix, known()));
    queue = mine.catch(() => {});
    return mine;
  };
}
