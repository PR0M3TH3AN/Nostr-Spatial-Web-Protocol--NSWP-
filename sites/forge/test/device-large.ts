// The browser's large store, made up: as much of IndexedDB as device.ts uses. Changes of one transaction are kept together or not at all.
type Range = { from: string; to: string };
const later = (work: () => void) => setTimeout(work, 0);
export function largeStore(raw = new Map<string, unknown>()) {
  const inside = (r?: Range) => [...raw.keys()].filter((k) => !r || (k >= r.from && k <= r.to)).sort();
  const transaction = () => {
    const before = new Map(raw), tx: Record<string, any> = { error: null };
    let open = 0, over = false;
    const settle = () => later(() => { if (!open && !over) { over = true; tx.oncomplete?.(); store.written(); } });
    const ask = (work: () => unknown) => { const req: Record<string, any> = {}; open++; later(() => { if (over) return; req.result = work(); req.onsuccess?.(); open--; settle(); }); return req; };
    tx.abort = () => { if (over) throw new DOMException("The transaction has finished.", "InvalidStateError"); over = true; raw.clear(); for (const [k, v] of before) raw.set(k, v); later(() => tx.onabort?.()); };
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
