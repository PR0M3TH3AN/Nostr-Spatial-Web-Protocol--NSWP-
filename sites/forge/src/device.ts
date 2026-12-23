// Older Forge builds put every hash in localStorage. Keep those readable, but
// spill to a transactional store before edits crowd out login and preferences.
type Pair = [string, string];
let opening: Promise<IDBDatabase> | undefined;
function db() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("forge-device", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("revisions");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error("Close older Forge tabs and retry."));
    });
    opening.catch(() => {
      opening = undefined;
    });
  }
  return opening;
}
let remaining: number | undefined;
const prepared = new Set<string>();
const heads = new Map<string, string>();
function legacy(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
async function read(key: string) {
  const base = await db();
  return new Promise<string | null>((resolve, reject) => {
    const req = base.transaction("revisions").objectStore("revisions").get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}
export const device = {
  getItem(key: string) {
    return heads.get(key) ?? legacy(key);
  },
  async body(key: string) {
    if (heads.size && typeof indexedDB !== "undefined") {
      const value = await read(key);
      if (value !== null) return value;
    }
    const old = legacy(key);
    if (old !== null || typeof indexedDB === "undefined") return old;
    return read(key);
  },
  async prepare(prefix: string) {
    if (typeof indexedDB === "undefined") return;
    for (const key of [prefix + "last", prefix + "library"]) {
      // Private browsing can disable IndexedDB independently of Web Storage.
      const value = await read(key).catch(() => null);
      if (value !== null) heads.set(key, value);
    }
    prepared.add(prefix);
  },
  /** From the older, small store alone, which a worker can't read. */
  near(key: string) {
    return legacy(key);
  },
  /** The states of drawings kept under this prefix, by their hash. */
  async roots(prefix: string) {
    const found = new Set<string>(), hash = /^[0-9a-f]{64}$/;
    const take = (key: unknown) => {
      const root = typeof key === "string" && key.startsWith(prefix) ? key.slice(prefix.length) : "";
      if (hash.test(root)) found.add(root);
    };
    try {
      for (let i = 0; i < localStorage.length; i++) take(localStorage.key(i));
    } catch {
      /* Web Storage is off. */
    }
    if (typeof indexedDB !== "undefined") {
      const base = await db().catch(() => null);
      if (base) await new Promise<void>((resolve, reject) => {
        const req = base.transaction("revisions").objectStore("revisions").getAllKeys(IDBKeyRange.bound(prefix + "0", prefix + "g"));
        req.onsuccess = () => { req.result.forEach(take); resolve(); };
        req.onerror = () => reject(req.error);
      });
    }
    return [...found];
  },
  /** Takes these states off the device for good. */
  async forget(prefix: string, roots: string[]) {
    const keys = roots.filter((r) => /^[0-9a-f]{64}$/.test(r)).map((r) => prefix + r);
    if (typeof indexedDB !== "undefined") {
      const base = await db();
      await new Promise<void>((resolve, reject) => {
        const tx = base.transaction("revisions", "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? Error("Device storage unavailable"));
        for (const k of keys) tx.objectStore("revisions").delete(k);
      });
    }
    for (const k of keys) localStorage.removeItem(k);
  },
  async write(prefix: string, entries: Pair[]) {
    if (!prepared.has(prefix)) await device.prepare(prefix);
    const last = prefix + "last",
      library = prefix + "library";
    // Once a namespace spills, its newer pointers must always win on reload.
    if (!heads.has(last) && !heads.has(library)) {
      try {
        if (remaining === undefined) {
          remaining = 750000;
          for (let i = 0; i < localStorage.length && remaining > 0; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith("forge:")) remaining -= localStorage.getItem(key)?.length ?? 0;
          }
        }
        remaining -= entries.reduce((n, [, v]) => n + v.length, 0);
        if (remaining >= 0 || typeof indexedDB === "undefined") {
          for (const [k, v] of entries) localStorage.setItem(k, v);
          return;
        }
      } catch {
        /* Includes a full or unavailable Web Storage area. */
      }
    }
    const base = await db();
    await new Promise<void>((resolve, reject) => {
      const tx = base.transaction("revisions", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("Device storage unavailable"));
      try {
        for (const [k, v] of entries) tx.objectStore("revisions").put(v, k);
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
    for (const [k, v] of entries) if (k === last || k === library) heads.set(k, v);
  },
};
