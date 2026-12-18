import type { AtlasStore } from "./world-atlas.js";
import type { AtlasHead } from "./atlas-editor.js";
import { sha256Hex } from "./voxel/canonical.js";
import { MAX_BYTES } from "./library.js";

export async function openAtlasDevice(prefix: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("forge-districts", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("heads");
      r.result.createObjectStore("parts");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const tx = <T>(
    name: string,
    mode: IDBTransactionMode,
    work: (s: IDBObjectStore, done: (value: T) => void) => void,
  ) =>
    new Promise<T>((resolve, reject) => {
      const t = db.transaction(name, mode);
      let value: T;
      t.oncomplete = () => resolve(value);
      t.onabort = () =>
        reject(
          t.error ??
            Error("Atlas changed in another window. Reopen it before saving."),
        );
      work(t.objectStore(name), (v) => {
        value = v;
      });
    });
  const store: AtlasStore = {
    async read(hash) {
      const b = await tx<Uint8Array>("parts", "readonly", (s, done) => {
        const r = s.get([prefix, hash]);
        r.onsuccess = () => done(r.result);
      });
      if (
        !(b instanceof Uint8Array) ||
        b.length > MAX_BYTES ||
        (await sha256Hex(b)) !== hash
      )
        throw Error("Missing or damaged district data.");
      return b;
    },
    async put(data) {
      if (data.length > MAX_BYTES) throw Error("District part too large.");
      const hash = await sha256Hex(data);
      await tx<void>("parts", "readwrite", (s) => {
        const key = [prefix, hash],
          r = s.getKey(key);
        r.onsuccess = () => {
          if (!r.result) s.add(data, key);
        };
      });
      return hash;
    },
  };
  return {
    store,
    close: () => db.close(),
    list: () =>
      tx<AtlasHead[]>("heads", "readonly", (s, done) => {
        const r = s.getAll(IDBKeyRange.bound([prefix, ""], [prefix, "~"]));
        r.onsuccess = () => done(r.result);
      }),
    promote: (
      prev: AtlasHead | undefined,
      next: AtlasHead,
      valid: () => boolean,
    ) =>
      tx<void>("heads", "readwrite", (s) => {
        const key = [prefix, next.id],
          r = s.get(key);
        r.onsuccess = () => {
          if (
            !valid() ||
            r.result?.root !== prev?.root ||
            String(r.result?.at) !== String(prev?.at)
          )
            s.transaction.abort();
          else s.put(next, key);
        };
      }),
  };
}
