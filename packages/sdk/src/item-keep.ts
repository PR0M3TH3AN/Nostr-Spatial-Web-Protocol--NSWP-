/**
 * What this device keeps of items, so the Bag shows them at once (docs/backlog/item-pictures-fast.md): an item's note
 * by its coordinate, a drawn still by its model's hash and its tints, and a file by its hash. Kept on the device
 * only, nothing mirrored anywhere, and gone with the site's data.
 *
 * - **IndexedDB**, one database for the origin (`nswp-items`) with the stores `notes`, `stills` and `files`. Each
 *   entry carries when it was last used, and the least recently used goes first past the bounds (`ITEM_KEEP_LIMITS`).
 * - **Nothing is believed for being kept.** A kept note is checked again whenever it is read (its signature, its kind,
 *   the maker its coordinate names); a kept file is taken only by its hash, which the reader checks. Whatever wrote
 *   into the store, nothing in it is trusted more than what came from a relay or a host.
 * - **Items off:** nothing is kept or read, and turning them off clears it all.
 * - **Where IndexedDB is refused** (a private window, a page without one), nothing is kept, and everything works as it
 *   always did, without it.
 *
 * Each world is its own site, so each keeps its own. A client keeps one for every world its Bag shows.
 */
import { ITEM_KIND, parseItem, verifyEvent, type NostrEvent } from "@nswp/core";

/** How much is kept, at most: the least recently used goes first. Files by their bytes, the rest by their number. */
export const ITEM_KEEP_LIMITS = { notes: 600, stills: 400, files: 32_000_000 } as const;

export interface ItemKeep {
  /** The kept note for an item, checked again as it is read: null where there is none, or it doesn't check out. */
  note(coordinate: string): Promise<NostrEvent | null>;
  /** Keep a note (only one that checks out is kept), or forget the item's with null. */
  keepNote(coordinate: string, note: NostrEvent | null): Promise<void>;
  /** A still drawn of a model, in these tints, as a picture file: null where none is kept. */
  still(model: string, tints?: Record<string, string>): Promise<Blob | null>;
  keepStill(model: string, tints: Record<string, string> | undefined, picture: Blob): Promise<void>;
  /**
   * Whether any still may be kept here, answered at once: false on a device that has kept none since it was last
   * cleared, so a first picture never waits for the keep to be read.
   */
  mayHaveStills(): boolean;
  /** A file's bytes by their hash, as they were kept: whoever reads them checks the hash. Null where none is kept. */
  file(sha256: string): Promise<Uint8Array | null>;
  keepFile(sha256: string, bytes: Uint8Array): Promise<void>;
  /** Forget everything kept. */
  clear(): Promise<void>;
}

/** A note checks out for an item: really signed, of the item's kind, by the maker its coordinate names, of that name. */
export function noteFor(coordinate: string, note: unknown): note is NostrEvent {
  if (!note || typeof note !== "object" || !verifyEvent(note)) return false;
  const e = note as NostrEvent;
  const [, maker, ...rest] = coordinate.split(":");
  if (e.kind !== ITEM_KIND || e.pubkey !== maker) return false;
  return parseItem(e)?.id === coordinate && e.tags.some((t) => t[0] === "d" && t[1] === rest.join(":"));
}

type Store = "notes" | "stills" | "files";
interface Entry {
  key: string;
  value: unknown;
  used: number;
  size: number;
}

/** Where the entries are: the browser's IndexedDB, or (for tests, and where there is none) memory. */
interface Backend {
  get(store: Store, key: string): Promise<Entry | null>;
  put(store: Store, entry: Entry): Promise<void>;
  remove(store: Store, keys: string[]): Promise<void>;
  /** Every entry's key, when it was used and its size: to trim by. */
  list(store: Store): Promise<{ key: string; used: number; size: number }[]>;
  /** How many entries there are: cheap, so a write lists them only past the bound. */
  count(store: Store): Promise<number>;
  clear(): Promise<void>;
}

const keepInMemory = (): Backend => {
  const stores: Record<Store, Map<string, Entry>> = { notes: new Map(), stills: new Map(), files: new Map() };
  return {
    get: async (store, key) => stores[store].get(key) ?? null,
    put: async (store, entry) => void stores[store].set(entry.key, entry),
    remove: async (store, keys) => keys.forEach((k) => stores[store].delete(k)),
    list: async (store) => [...stores[store].values()].map(({ key, used, size }) => ({ key, used, size })),
    count: async (store) => stores[store].size,
    clear: async () => Object.values(stores).forEach((m) => m.clear()),
  };
};

const ITEM_KEEP_DB = "nswp-items";
/** Said on the device once a still is kept, and unsaid when the keep is cleared (`mayHaveStills`). */
const ITEM_KEEP_STILLS_FLAG = "nswp-items:stills";
const ITEM_KEEP_STORES: Store[] = ["notes", "stills", "files"];
const keepAsked = <T>(req: IDBRequest<T>): Promise<T> => new Promise((ok, no) => ((req.onsuccess = () => ok(req.result)), (req.onerror = () => no(req.error))));

/** The browser's IndexedDB, or null where it is refused or missing. */
async function keepInIndexedDb(factory: IDBFactory | undefined): Promise<Backend | null> {
  if (!factory) return null;
  let db: IDBDatabase;
  try {
    db = await new Promise<IDBDatabase>((ok, no) => {
      const req = factory.open(ITEM_KEEP_DB, 1);
      req.onupgradeneeded = () => {
        for (const name of ITEM_KEEP_STORES) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "key" });
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => no(req.error);
      req.onblocked = () => no(new Error("blocked"));
    });
  } catch {
    return null;
  }
  const tx = (store: Store | Store[], mode: IDBTransactionMode) => db.transaction(store, mode);
  return {
    get: async (store, key) => ((await keepAsked(tx(store, "readonly").objectStore(store).get(key))) as Entry | undefined) ?? null,
    put: async (store, entry) => void (await keepAsked(tx(store, "readwrite").objectStore(store).put(entry))),
    remove: async (store, keys) => {
      const t = tx(store, "readwrite");
      await Promise.all(keys.map((k) => keepAsked(t.objectStore(store).delete(k))));
    },
    list: async (store) => ((await keepAsked(tx(store, "readonly").objectStore(store).getAll())) as Entry[]).map(({ key, used, size }) => ({ key, used, size })),
    count: async (store) => await keepAsked(tx(store, "readonly").objectStore(store).count()),
    clear: async () => {
      const t = tx(ITEM_KEEP_STORES, "readwrite");
      await Promise.all(ITEM_KEEP_STORES.map((s) => keepAsked(t.objectStore(s).clear())));
    },
  };
}

export interface ItemKeepOptions {
  /** Keep in memory only, for this page: tests, and a page that asks for nothing to outlive it. */
  memory?: boolean;
  /** Whether anything may be kept or read just now: off while the visitor has items off. Left out, always. */
  allowed?: () => boolean;
  /** The time, in ms. For tests. */
  now?: () => number;
}

/** What this device keeps of items. Where nothing can be kept, every read is null and every write is nothing. */
export function createItemKeep(o: ItemKeepOptions = {}): ItemKeep {
  const allowed = o.allowed ?? (() => true);
  const now = o.now ?? (() => Date.now());
  const ready: Promise<Backend | null> = o.memory ? Promise.resolve(keepInMemory()) : keepInIndexedDb(globalThis.indexedDB).catch(() => null);
  const use = async <T>(fn: (b: Backend) => Promise<T>, otherwise: T): Promise<T> => {
    if (!allowed()) return otherwise;
    const b = await ready;
    if (!b) return otherwise;
    try {
      return await fn(b);
    } catch {
      return otherwise;
    }
  };
  /** Past the bound, the least recently used go first. */
  const trim = async (b: Backend, store: Store) => {
    // Notes and stills are bounded by number: counted first, and listed only past it. (Files are by bytes.)
    if (store !== "files" && (await b.count(store)) <= ITEM_KEEP_LIMITS[store]) return;
    const all = (await b.list(store)).sort((x, y) => x.used - y.used);
    const most = ITEM_KEEP_LIMITS[store];
    const gone: string[] = [];
    if (store === "files") {
      let total = all.reduce((n, e) => n + e.size, 0);
      for (const e of all) {
        if (total <= most) break;
        gone.push(e.key);
        total -= e.size;
      }
    } else for (const e of all.slice(0, Math.max(0, all.length - most))) gone.push(e.key);
    if (gone.length) await b.remove(store, gone);
  };
  const read = (store: Store, key: string) =>
    use(async (b) => {
      const e = await b.get(store, key);
      if (!e) return null;
      // Used just now: last to go. Not waited for, so a read is never held up behind another's write.
      void b.put(store, { ...e, used: now() }).catch(() => {});
      return e.value;
    }, null);
  const write = (store: Store, key: string, value: unknown, size: number): Promise<boolean> =>
    use(async (b) => {
      await b.put(store, { key, value, used: now(), size });
      await trim(b, store);
      return true;
    }, false);
  /** That a still has been kept here, said where it can be read at once: in this page, and on the device. */
  let stillsKept: boolean | null = o.memory ? false : null;
  const stillsFlag = (to?: boolean): boolean => {
    if (to !== undefined) stillsKept = to;
    if (o.memory) return stillsKept === true;
    try {
      if (to === true) globalThis.localStorage?.setItem(ITEM_KEEP_STILLS_FLAG, "1");
      else if (to === false) globalThis.localStorage?.removeItem(ITEM_KEEP_STILLS_FLAG);
      else stillsKept ??= globalThis.localStorage ? globalThis.localStorage.getItem(ITEM_KEEP_STILLS_FLAG) === "1" : true;
    } catch {
      // Where it can't be said, a still may be kept: it is read for, as before.
      stillsKept ??= true;
    }
    return stillsKept !== false;
  };
  const stillKey = (model: string, tints?: Record<string, string>) =>
    `${model}|${Object.entries(tints ?? {})
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([slot, color]) => `${slot}=${color}`)
      .join(",")}`;
  return {
    async note(coordinate) {
      const kept = await read("notes", coordinate);
      return noteFor(coordinate, kept) ? kept : null;
    },
    async keepNote(coordinate, note) {
      if (note === null) return void (await use((b) => b.remove("notes", [coordinate]), undefined));
      if (!noteFor(coordinate, note)) return;
      await write("notes", coordinate, note, 1);
    },
    async still(model, tints) {
      const kept = await read("stills", stillKey(model, tints));
      return typeof Blob !== "undefined" && kept instanceof Blob ? kept : null;
    },
    async keepStill(model, tints, picture) {
      if (await write("stills", stillKey(model, tints), picture, 1)) stillsFlag(true);
    },
    mayHaveStills: () => allowed() && stillsFlag(),
    async file(sha256) {
      const kept = await read("files", sha256);
      return kept instanceof Uint8Array ? kept : kept instanceof ArrayBuffer ? new Uint8Array(kept) : null;
    },
    async keepFile(sha256, bytes) {
      if (bytes.length > ITEM_KEEP_LIMITS.files) return;
      await write("files", sha256, bytes, bytes.length);
    },
    async clear() {
      stillsFlag(false);
      const b = await ready;
      await b?.clear().catch(() => {});
    },
  };
}
