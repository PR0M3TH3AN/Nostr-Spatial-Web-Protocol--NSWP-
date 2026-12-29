// Older Forge builds put every hash in localStorage. Keep those readable, but
// spill to a transactional store before edits crowd out login and preferences.
import { begunAt, begunText, drawnFrom } from "./day-names.js";
import { merge, mergeMarks, readShelf, writeList, type Entry } from "./library.js";

/** A function gets what stands there at that moment, written by whichever page, and says what comes in its place. */
type Pair = [string, string | ((now: string | null) => string)];
/** The browser's large store failed: nothing is known of what stands there. It never means that something is gone or damaged. */
export class Closed extends Error {
  constructor() { super("This browser can't read its storage just now. Reload and try again."); }
}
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
/** A transaction in the large store. A connection the browser has closed meanwhile is opened once more. */
async function looking(mode: IDBTransactionMode = "readonly", options?: IDBTransactionOptions) {
  const base = await db();
  try {
    return base.transaction("revisions", mode, options);
  } catch {
    opening = undefined;
    return (await db()).transaction("revisions", mode, options);
  }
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
// A version with a table of names stands under its hash and its world: `forge:…<hash>:<world>` (library.ts). Its content is
// the content of that hash like any other: whoever asks for the hash alone gets it where nothing else has it.
const ONE = /^forge:(user:[0-9a-f]{64}:)?[0-9a-f]{64}$/;
function nearOwn(key: string) {
  try {
    if (ONE.test(key)) for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)!.startsWith(key + ":")) return localStorage.getItem(localStorage.key(i)!);
  } catch {
    /* Web Storage is off. */
  }
  return null;
}
async function largeOwn(key: string) {
  if (!ONE.test(key)) return null;
  const tx = await looking();
  return new Promise<string | null>((resolve, reject) => {
    const req = tx.objectStore("revisions").getAll(IDBKeyRange.bound(key + ":", key + ":g"));
    req.onsuccess = () => resolve(req.result[0] ?? null);
    req.onerror = () => reject(req.error);
  });
}
async function read(key: string) {
  const tx = await looking();
  return new Promise<string | null>((resolve, reject) => {
    const req = tx.objectStore("revisions").get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}
/** Nothing of this change is written. A browser that has given it up already says so by throwing, and that is no second fault. */
function cancel(tx: IDBTransaction) {
  try { tx.abort(); } catch { /* It is over. */ }
}
/** One change of the large store, done when it is written. `durability`: "strict" waits for the disk. */
async function change(work: (store: IDBObjectStore) => void, durability: IDBTransactionDurability = "default") {
  const tx = await looking("readwrite", { durability });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error("Device storage unavailable"));
    try {
      work(tx.objectStore("revisions"));
    } catch (e) {
      cancel(tx);
      reject(e);
    }
  });
}

// What the small store refuses. It holds about five million characters for the whole site, and in a browser that has been
// used for long, old drawings can fill it to the last one. Then everything else that is written there fails.
const NEAR = "near:";
/**
 * `was`: what the small store held when it refused. If that has changed since, another page wrote there later. `before`: what
 * stood beside it earlier. Another page may still have moved one of those into the small store: that is older, not later.
 */
type Spilled = { value: string; was: string | null; before?: string[] };
const spill = new Map<string, Spilled>();
/** What the large store refused as well: it stands on this page and nowhere else. */
const only = new WeakSet<Spilled>();
/** Whether nothing newer than this stands in the small store. */
const holds = (s: Spilled, now: string | null) => now === s.was || (now !== null && !!s.before?.includes(now));
const alike = (a?: Spilled, b?: Spilled) => !!a && !!b && a.value === b.value && (a.was ?? null) === (b.was ?? null);
/** Whether this refusal says that there is no room left. */
export const isFull = (e: unknown) => e instanceof DOMException && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED");
let large = typeof indexedDB !== "undefined", refused = false, writing: Promise<unknown> = Promise.resolve();
/** Keys this page has yet to write to the large store: what it knows of them is newer than what stands there. */
const owed = new Map<string, number>();
let changes = 0;
/** Tells the other pages of this browser that something else stands beside the small store. */
const pages = typeof BroadcastChannel !== "undefined" && typeof localStorage !== "undefined" ? new BroadcastChannel("forge-near") : undefined;
if (pages) {
  (pages as { unref?: () => void }).unref?.();
  pages.onmessage = ({ data }) => { if (typeof data === "string") void learn(data); };
}
/** Another page wrote or moved this one: from now on this page goes on from there, not from what it read when it opened. */
async function learn(key: string) {
  const then = changes;
  try {
    const there = (await read(NEAR + key)) as unknown as Spilled | null;
    // Its own change since then is newer, and what no store took stands nowhere but here.
    if (changes !== then || owed.has(key) || !large) return;
    if (typeof there?.value === "string") spill.set(key, there);
    else spill.delete(key);
  } catch {
    /* It is compared once more before it is moved. */
  }
}
/** One change after the other, in the order in which this page made them. */
function queue(key: string, work: () => Promise<void>) {
  changes++;
  owed.set(key, (owed.get(key) ?? 0) + 1);
  writing = writing.then(work).finally(() => {
    const left = owed.get(key)! - 1;
    if (left) owed.set(key, left);
    else owed.delete(key);
    pages?.postMessage(key);
  });
}
function put(key: string, s: Spilled) {
  queue(key, () => change((store) => void store.put(s, NEAR + key)).catch(() => {
    // Nowhere to keep it but this page.
    only.add(s);
    large = false;
    near.onLost?.();
  }));
}
/** Takes exactly this one away. What another page has put in its place meanwhile stays. */
function drop(key: string, s: Spilled) {
  queue(key, () => change((store) => {
    const there = store.get(NEAR + key);
    there.onsuccess = () => { if (alike(there.result, s)) store.delete(NEAR + key); };
  }).catch(() => {}));
}
/**
 * Moves what stands beside the small store into it: only the version that stands there at that moment, looked at and taken
 * away in one change, so that no page can put back an older one it had read before. The only copy on this page goes instead of
 * the one before it, and waits where another page has written since. Whether there was room.
 */
async function moveNear(key: string) {
  let room = true, met: Spilled | undefined, gone = false;
  const here = spill.get(key), mine = here && only.has(here) ? here : undefined;
  await change((store) => {
    const there = store.get(NEAR + key);
    there.onsuccess = () => {
      met = there.result;
      const s = mine ?? met;
      // Another page has written into the small store since: neither goes over the other.
      if (mine && !holds(mine, legacy(key))) return;
      if (!s || (mine && met && met.value !== mine.value && !mine.before?.includes(met.value))) return;
      if (holds(s, legacy(key))) {
        try {
          localStorage.setItem(key, s.value);
        } catch {
          room = false;
          return;
        }
      }
      gone = true;
      store.delete(NEAR + key);
    };
  });
  // Written on this page while it looked: that is newer than both.
  if (owed.get(key)! > 1) return room;
  if (mine && !gone) return room;
  if (met && !gone) spill.set(key, met);
  else spill.delete(key);
  return room;
}
/** The only copy on this page, where another page has written into the small store since. Each keeps its own. */
const alone = (key: string, s?: Spilled) => !!s && only.has(s) && !holds(s, legacy(key));
/** What stands beside the small store for this key, if nobody wrote there since. The only copy stays all the same. */
function beside(key: string) {
  const s = spill.get(key);
  if (s && !only.has(s) && !holds(s, legacy(key))) {
    spill.delete(key);
    drop(key, s);
    return;
  }
  return s;
}
const extra = () => (spill.size ? [...spill.keys()].filter((k) => legacy(k) === null) : []);
/** The small store. What it has no room for stands on this page at once, and in the large one a moment later. */
export const near = {
  /** Whether what an earlier visit put beside it is known. */
  loaded: false,
  ready: Promise.resolve(),
  /** Neither store took something that was written: it is on this page only. */
  get lost() { return !large && spill.size > 0; },
  onLost: undefined as (() => void) | undefined,
  getItem: (key: string) => beside(key)?.value ?? legacy(key),
  setItem(key: string, value: string) {
    try {
      const s = spill.get(key);
      if (s && alone(key, s)) {
        const next = { ...s, value };
        only.add(next);
        return void spill.set(key, next);
      }
      localStorage.setItem(key, value);
      if (s) spill.delete(key), drop(key, s);
    } catch (e) {
      if (!large || !isFull(e)) throw e;
      refused = true;
      const old = beside(key), s: Spilled = { value, was: legacy(key), ...(old && { before: [old.value, ...(old.before ?? [])].slice(0, 8) }) };
      spill.set(key, s);
      put(key, s);
    }
  },
  removeItem(key: string) {
    const s = spill.get(key), theirs = alone(key, s);
    if (s) spill.delete(key), drop(key, s);
    if (!theirs) localStorage.removeItem(key);
  },
  key: (i: number) => (i < localStorage.length ? localStorage.key(i) : extra()[i - localStorage.length] ?? null),
  get length() { return localStorage.length + extra().length; },
  /** There may be room again. */
  async settle() {
    let room = true;
    for (const key of [...spill.keys()]) queue(key, async () => { if (room) room = await moveNear(key).catch(() => false); });
    await writing;
  },
  /** Written as far as it goes. */
  get done() { return writing; },
};
async function load() {
  try {
    const base = await db(), range = IDBKeyRange.bound(NEAR, NEAR + "\uffff"), store = base.transaction("revisions").objectStore("revisions");
    const all = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const [keys, values] = await Promise.all([all(store.getAllKeys(range)), all(store.getAll(range))]);
    keys.forEach((k, i) => {
      const key = String(k).slice(NEAR.length), s = values[i] as Spilled;
      // Written here since the page opened: that is newer.
      if (typeof s?.value === "string" && !spill.has(key) && !owed.has(key)) spill.set(key, { ...s, was: s.was ?? null });
    });
    await near.settle();
  } catch {
    large = false;
  }
}
if (typeof localStorage !== "undefined" && large) {
  // A blocked store must not hold anything up.
  near.ready = Promise.race([load(), new Promise<void>((r) => setTimeout(r, 3000))]).then(() => { near.loaded = true; });
} else near.loaded = true;

// Drawings kept by Forge builds from before the large store: they move there, a few at a time. Each is written, read again
// and compared before the small store lets go of it, so it can be read at every moment, also from a second page.
const OLD = /^forge:(user:[0-9a-f]{64}:)?[0-9a-f]{64}(:[0-9a-f]{24})?$/, GROUP = 8, GROUP_CHARS = 400_000;
/** What this Forge itself puts into the small store before it turns to the large one. */
const ROOM = 750_000;
const oldKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter((k) => OLD.test(k));
/** One page moves at a time, and nothing is forgotten meanwhile. */
const turn = (work: () => Promise<void>, wait = false) => typeof navigator === "undefined" || !navigator.locks ? work()
  : navigator.locks.request("forge-device-move", { ifAvailable: !wait }, (lock) => (lock ? work() : undefined));
async function moveGroup(pairs: Pair[]) {
  // Only where nothing stands yet: `add` would end the whole group on the first that is there.
  await change((store) => {
    for (const [k, v] of pairs) {
      const there = store.get(k);
      there.onsuccess = () => { if (there.result === undefined) store.put(v, k); };
    }
  }, "strict");
  const copies = await Promise.all(pairs.map(([k]) => read(k)));
  for (const [i, [k, v]] of pairs.entries()) if (copies[i] === v && localStorage.getItem(k) === v) localStorage.removeItem(k);
}
/**
 * Whether it is finished: every old drawing that can move has moved, or there are few and nothing was refused.
 * `quiet`: asked before each group. Where it says no, this ends, and a later call goes on.
 */
export async function moveOld(quiet: () => boolean, pause = () => new Promise<void>((r) => setTimeout(r, 120))): Promise<boolean> {
  if (typeof indexedDB === "undefined") return true;
  try {
    let keys = oldKeys(), size = 0;
    for (const k of keys) size += legacy(k)?.length ?? 0;
    if (!keys.length || (size <= ROOM && !refused)) return true;
    while (keys.length) {
      if (!quiet()) return false;
      const pairs: Pair[] = [];
      let chars = 0;
      while (keys.length && pairs.length < GROUP && chars < GROUP_CHARS) {
        const k = keys.shift()!, v = legacy(k);
        if (v !== null) pairs.push([k, v]), chars += v.length;
      }
      let mine = false;
      await turn(async () => { mine = true; await moveGroup(pairs); });
      if (!mine) return false;
      await near.settle();
      await pause();
    }
    refused = false;
    return true;
  } catch {
    // The large store is full or closed: what is left stays where it is.
    return true;
  }
}
const WORLD = /^forge:(user:[0-9a-f]{64}:)?$/;
const fields = ["library", "last", "begun", "last-at"] as const;
type Pointers = Record<typeof fields[number], string | null>;

function pointedAt(p: Pointers, rows: Entry[]) {
  const { last, begun } = p;
  if (last === null) return -1;
  // Earlier visits have only the date of the drawing or its library entry.
  return begunAt(p["last-at"], last) ?? Math.max(drawnFrom(begun, last)?.at ?? 0, begunAt(begun, last) ?? 0,
    ...rows.filter((r) => r.root === last).map((r) => r.date));
}

/** Keep the small store usable on its own. Remember exactly which of its entries have already been taken over. */
function together(big: Pointers, small: Pointers, previous?: Pointers, onlyHere?: (row: Entry) => boolean): Pointers {
  const a = readShelf(big.library), b = readShelf(small.library);
  let library = big.library;
  if (small.library && small.library !== previous?.library) {
    // A later visit may have let go of some of the earlier versions in the large store.
    const old = readShelf(previous?.library ?? null);
    const seen = new Set([...old.rows, ...old.marks].map((r) => JSON.stringify(r)));
    const added = (r: unknown) => !seen.size || !seen.has(JSON.stringify(r));
    let incoming = b.rows.filter(added);
    if (onlyHere) {
      // On the first visit there is no earlier snapshot to distinguish additions from old copies.
      const newest = Math.max(-1, ...a.rows.map((r) => r.date), ...a.marks.map((m) => m.at));
      const known = new Set(a.rows.map((r) => r.world + r.root));
      if (new Set([...known, ...incoming.map((r) => r.world + r.root)]).size > 512)
        throw Error("Library full. Existing saves preserved.");
      incoming = incoming.filter((r) => r.date > newest || (!known.has(r.world + r.root) && onlyHere(r)));
    }
    const rows = merge([...incoming, ...a.rows].sort((x, y) => x.date - y.date));
    const marks = mergeMarks(a.marks, b.marks.filter(added));
    library = writeList(rows, marks);
    if (readShelf(library).marks.length !== marks.length) throw Error("Library full. Existing saves preserved.");
  }
  const changed = fields.some((k) => k !== "library" && small[k] !== previous?.[k]);
  if (changed && pointedAt(small, b.rows) > pointedAt(big, a.rows))
    return { library, last: small.last, begun: small.begun ?? "", "last-at": small["last-at"] ?? "" };
  return { ...big, library };
}

/** Compare keys only, including versions kept with a table of names. */
function smallOnly(prefix: string, keys: IDBValidKey[]) {
  const small = new Set(oldKeys()), large = new Set(keys);
  return ({ root, world }: Entry) => {
    const key = prefix + root, own = key + ":" + world;
    return (small.has(key) || small.has(own)) && !large.has(key) && !large.has(own);
  };
}

/** Read and join the lists in one transaction. Bodies are already read from either store, and move in groups in moveOld. */
async function prepareWorld(prefix: string) {
  const source = prefix + "from-small";
  let big: Pointers | undefined, joined: Pointers | undefined;
  try {
    await change((store) => {
      const library = store.get(prefix + "library"), last = store.get(prefix + "last"), begun = store.get(prefix + "begun");
      const when = store.get(prefix + "last-at"), previous = store.get(source);
      // Requests in this transaction finish in order.
      previous.onsuccess = () => {
        const current: Pointers = { library: library.result ?? null, last: last.result ?? null, begun: begun.result ?? null, "last-at": when.result ?? null };
        big = current;
        if (current.library === null && current.last === null) return;
        const small = { library: legacy(prefix + "library"), last: legacy(prefix + "last"), begun: legacy(prefix + "begun"), "last-at": legacy(prefix + "last-at") };
        if (fields.every((k) => small[k] === null) || fields.every((k) => small[k] === previous.result?.[k])) return;
        const join = (keys?: IDBValidKey[]) => {
          try {
            const next = together(current, small, previous.result, keys && smallOnly(prefix, keys));
            for (const k of fields) if (next[k] !== current[k]) store.put(next[k], prefix + k);
            store.put(small, source);
            joined = next;
          } catch {
            cancel(store.transaction);
          }
        };
        if (!previous.result?.library && current.library && small.library) {
          const keys = store.getAllKeys(IDBKeyRange.bound(prefix + "0", prefix + "g"));
          keys.onsuccess = () => join(keys.result);
        } else join();
      };
    }, "strict");
  } catch {
    // Keep the last committed list available for reading and writing. Another opening tries the join again.
    joined = undefined;
  }
  const result = joined ?? big;
  if (!result) return;
  prepared.add(prefix);
  for (const k of fields) {
    const value = result[k];
    if (value === null) heads.delete(prefix + k);
    else heads.set(prefix + k, value);
  }
}

export const device = {
  getItem(key: string) {
    return heads.get(key) ?? legacy(key);
  },
  /** What stands under this key. The large store failed, and the small one hasn't got it: `Closed`. */
  async body(key: string) {
    try {
      return await device.found(key);
    } catch {
      // The content of a hash is the same wherever it stands. A version with a table may have a newer one in the large store.
      const here = ONE.test(key) ? legacy(key) ?? nearOwn(key) : null;
      if (here === null) throw new Closed();
      return here;
    }
  },
  async found(key: string): Promise<string | null> {
    if (heads.size && typeof indexedDB !== "undefined") {
      const value = await read(key);
      if (value !== null) return value;
    }
    const old = legacy(key);
    if (old !== null || typeof indexedDB === "undefined") return old ?? nearOwn(key);
    return (await read(key)) ?? nearOwn(key) ?? largeOwn(key);
  },
  async prepare(prefix: string) {
    if (typeof indexedDB === "undefined") return;
    if (WORLD.test(prefix)) return prepareWorld(prefix);
    for (const key of [prefix + "last", prefix + "library", prefix + "begun"]) {
      // Private browsing can disable IndexedDB independently of Web Storage.
      const value = await read(key).catch(() => null);
      if (value !== null) heads.set(key, value);
    }
    prepared.add(prefix);
  },
  /** From the older, small store alone, which a worker can't read. */
  near(key: string) {
    return legacy(key) ?? nearOwn(key);
  },
  /** The states of drawings kept under this prefix, by their hash. */
  roots: (prefix: string) => device.hashes(prefix, /^([0-9a-f]{64})(:[0-9a-f]{24})?$/),
  /** The shared worlds that strokes and their post are kept of, by their hash. */
  regions: (prefix: string) => device.hashes(prefix + "regions:", /^([0-9a-f]{64}):from$/),
  /** The same for those that stand beside the usual place: in whose place, and the shared world's hash. */
  asides: async (prefix: string) => (await device.hashes(prefix + "aside:", /^([0-9a-f]{8}:regions:[0-9a-f]{64}):from$/))
    .map((at) => ({ home: prefix + "aside:" + at.slice(0, 9), root: at.slice(-64) })),
  async hashes(prefix: string, hash: RegExp): Promise<string[]> {
    const found = new Set<string>();
    const take = (key: unknown) => {
      const root = typeof key === "string" && key.startsWith(prefix) ? hash.exec(key.slice(prefix.length)) : null;
      if (root) found.add(root[1]!);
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
  /** Everything whose key begins like this, in the order of the keys. From the large store alone. Never for `forge:`. It failed: `Closed`. */
  async under(from: string): Promise<[string, string][]> {
    if (typeof indexedDB === "undefined") return [];
    try {
      const store = (await looking()).objectStore("revisions"), range = IDBKeyRange.bound(from, from + "\uffff");
      const all = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const [keys, values] = await Promise.all([all(store.getAllKeys(range)), all(store.getAll(range))]);
      return keys.map((k, i) => [String(k), String(values[i])]);
    } catch {
      throw new Closed();
    }
  },
  /** Written together or not at all, and on the disk when this ends. */
  keep: (entries: [string, string][]) => change((store) => { for (const [k, v] of entries) store.put(v, k); }, "strict"),
  drop: (keys: string[]) => change((store) => { for (const k of keys) store.delete(k); }),
  /** Takes these states off the device for good. */
  async forget(prefix: string, roots: string[]) {
    const keys = roots.filter((r) => /^[0-9a-f]{64}$/.test(r)).map((r) => prefix + r);
    await turn(async () => {
      if (typeof indexedDB !== "undefined") await change((store) => { for (const k of keys) { store.delete(k); store.delete(IDBKeyRange.bound(k + ":", k + ":g")); } });
      const near = new Set(keys);
      for (const k of Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)) if (near.has(k) || (OLD.test(k) && near.has(k.slice(0, -25)))) localStorage.removeItem(k);
    }, true);
  },
  async write(prefix: string, entries: Pair[]) {
    const last = prefix + "last",
      library = prefix + "library";
    // Another page may have moved the list to the large store since this one looked.
    if (!prepared.has(prefix) || (!heads.has(last) && !heads.has(library))) await device.prepare(prefix);
    const root = WORLD.test(prefix) ? entries.find(([k]) => k === last)?.[1] : undefined;
    const when = typeof root === "string" ? begunText(Date.now(), root) : undefined;
    // Once a namespace spills, update its pointers in the same transaction as the drawing. Edits have their place in the large
    // store, so a drawing that comes with some goes there too: only then are they one change.
    if (entries.every(([k]) => k.startsWith(prefix)) && !heads.has(last) && !heads.has(library)) {
      try {
        if (remaining === undefined) {
          remaining = 750000;
          for (let i = 0; i < localStorage.length && remaining > 0; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith("forge:")) remaining -= localStorage.getItem(key)?.length ?? 0;
          }
        }
        const texts = entries.map(([k, v]) => [k, typeof v === "string" ? v : v(legacy(k))] as const);
        remaining -= texts.reduce((n, [, v]) => n + v.length, 0);
        if (remaining >= 0 || typeof indexedDB === "undefined") {
          for (const [k, v] of texts) localStorage.setItem(k, v);
          if (when) {
            try { localStorage.setItem(prefix + "last-at", when); } catch { /* The drawing itself comes first. */ }
          }
          return;
        }
      } catch {
        /* Includes a full or unavailable Web Storage area. */
      }
    }
    // One change for all of it: what another page wrote before is read in it, and none can write in between.
    const written = new Map<string, string>();
    let wrong: unknown;
    await change((store) => {
      const put = (k: string, v: string) => { store.put(v, k); written.set(k, v); };
      if (when) put(prefix + "last-at", when);
      for (const [k, v] of entries) {
        if (typeof v === "string") { put(k, v); continue; }
        const now = store.get(k);
        now.onsuccess = () => {
          try {
            const base = now.result ?? legacy(k);
            put(k, v(base));
            // The very first change of the list already includes what was read from the small store.
            if (k === library && WORLD.test(prefix) && now.result === undefined && base !== null)
              store.put({ library: base, last: null, begun: null, "last-at": null }, prefix + "from-small");
          } catch (e) {
            wrong = e;
            cancel(store.transaction);
          }
        };
      }
    }).catch((e) => { throw wrong ?? e; });
    for (const [k, v] of written) if (fields.some((field) => k === prefix + field)) heads.set(k, v);
  },
};
