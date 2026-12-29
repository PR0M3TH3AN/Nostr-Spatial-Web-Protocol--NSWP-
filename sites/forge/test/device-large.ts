// The browser's large store, made up: as much of IndexedDB as device.ts uses. Changes of one transaction are kept together or not at all.
// `inTurn`: one that writes begins once the one before it is over, as in a browser. Not with a stopped clock: one that waits holds up all.
type Range = { from: string; to: string };
const later = (work: () => void) => setTimeout(work, 0);
export function largeStore(raw = new Map<string, unknown>(), inTurn = false) {
  const inside = (r?: Range) => [...raw.keys()].filter((k) => !r || (k >= r.from && k <= r.to)).sort();
  let turn: Promise<void> = Promise.resolve();
  const transaction = (_?: unknown, mode?: string) => {
    const start = inTurn && mode === "readwrite" ? turn : undefined;
    let end = () => {};
    let before = start ? undefined : new Map(raw);
    if (start) {
      const over = new Promise<void>((r) => (end = r));
      void start.then(() => (before = new Map(raw)));
      turn = start.then(() => over);
    }
    const tx: Record<string, any> = { error: null };
    let open = 0, over = false;
    const settle = () => later(() => { if (!open && !over) { over = true; end(); tx.oncomplete?.(); store.written(); } });
    const ask = (work: () => unknown) => { const req: Record<string, any> = {}; open++; const go = () => later(() => { if (over) return; req.result = work(); req.onsuccess?.(); open--; settle(); }); if (start) void start.then(go); else go(); return req; };
    tx.abort = () => { if (over) throw new DOMException("The transaction has finished.", "InvalidStateError"); over = true; end(); if (before) { raw.clear(); for (const [k, v] of before) raw.set(k, v); } later(() => tx.onabort?.()); };
    tx.objectStore = () => ({
      transaction: tx, get: (k: string) => ask(() => raw.get(k)), put: (v: unknown, k: string) => { if (store.refuse()) { tx.error = new DOMException("full", "QuotaExceededError"); if (!over) tx.abort(); } return ask(() => raw.set(k, v)); }, delete: (k: string | Range) => ask(() => (typeof k === "string" ? raw.delete(k) : inside(k).forEach((one) => raw.delete(one)))),
      getAllKeys: (r?: Range) => ask(() => inside(r)), getAll: (r?: Range) => ask(() => inside(r).map((k) => raw.get(k))),
    });
    settle();
    return tx;
  };
  const indexedDB = { open: () => { const req: Record<string, any> = { result: { transaction, createObjectStore() {} } }; later(() => req.onsuccess?.()); return req; } };
  const store = { refuse: () => false, /** After each change that is kept. */ written: () => {}, raw, indexedDB, IDBKeyRange: { bound: (from: string, to: string): Range => ({ from, to }) } };
  return store;
}
