/**
 * Fetching an item, with nothing drawn (protocol/17-items.md): its description, and each file it names, as bytes
 * that have been checked. This is the part every engine shares. What draws a world takes a model's bytes from
 * here and makes of them what it draws with: Three.js in `items.ts`, Godot in its addon.
 *
 * An item is something a stranger made. So nothing of it is handed on until it has been checked:
 *
 * - its description is taken only with a real signature by the maker its coordinate names;
 * - each file is taken only if its bytes have the hash the description gives, and are no larger than allowed;
 * - a model is read and counted first (`readGlb` in the core): one with too much in it, or one that names
 *   anything outside itself, is not handed on at all.
 *
 * A file is asked for at the address its note names, where that address names the file by its hash on a public
 * site, then by its hash on the visitor's own file hosts and the kit's (`fetchByHash`, file-hosts.ts). A visitor who
 * keeps files to the hosts they use ("Only load files from hosts I use") sees one kept only elsewhere drawn as its
 * marker. A visitor who would rather nothing were fetched has one switch for all items
 * (`showsItems`).
 */
import { checkItemPicture, DEFAULT_RELAYS, ITEM_KIND, ITEM_THUMB_MOST, isTryingHost, isTryingItem, itemCoordinate, MODEL_BUDGET, parseItem, queryRelays, readGlb, SCRIPT_LIMITS, tryingItem, verifyEvent, type GlbCount, type Item, type ItemInput, type NostrEvent, type QueryResult } from "@nswp/core";
import { sha256 as sha256Of } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { fetchAtByHash, fetchByHashSaying, onFileHostsChange, type FileFault } from "./file-hosts.js";
import { createItemKeep, noteFor, type ItemKeep } from "./item-keep.js";
import { arrival } from "./index.js";
import { createNoAnswer, NO_ANSWER_HOLD } from "./no-answer.js";
import { askWell } from "./relay-book.js";
import { arrivedSettings, reportSettings } from "./settings.js";

/** The most an item's files may be: its models (the core's `MODEL_BUDGET`, the same for every engine), and a sound. */
export const ITEM_BUDGET = {
  ...MODEL_BUDGET,
  /** The most one of an item's sounds may weigh, in bytes. */
  sound: 150_000,
  /** The most an item's own small picture (`thumb`) may weigh, in bytes: shown only until its model is drawn. */
  thumb: ITEM_THUMB_MOST,
} as const;

const ITEMS_KEY = "nswp:items";
const watchers = new Set<() => void>();
let shown: boolean | null = null;

const keep = (on: boolean): void => {
  try {
    if (on) globalThis.localStorage?.removeItem(ITEMS_KEY);
    else globalThis.localStorage?.setItem(ITEMS_KEY, "off");
  } catch {
    /* a private window: for this page only */
  }
};

/**
 * Whether this visitor has items drawn, and run, at all. Theirs to set; on unless they turned it off, here or
 * where they came from: it goes with them from world to world, as their other settings do
 * (protocol/11-the-visitors-console.md, "Settings that travel").
 */
export function showsItems(): boolean {
  if (shown !== null) return shown;
  const came = arrivedSettings().items;
  let kept: string | null = null;
  try {
    kept = globalThis.localStorage?.getItem(ITEMS_KEY) ?? null;
  } catch {
    /* nothing kept */
  }
  shown = came ?? kept !== "off";
  if (came !== undefined) keep(shown);
  reportSettings("items", () => ({ items: showsItems() }), (now) => void (now.items !== undefined && now.items !== shown && setShowsItems(now.items)));
  return shown;
}

/** Turn every item off, or on again, for this visitor: nothing of anyone's is fetched, drawn or run while it is off. */
export function setShowsItems(on: boolean): void {
  showsItems();
  shown = on;
  keep(on);
  for (const fn of watchers) fn();
}

/** For tests: forget what was read, so the next look reads it afresh. */
export function forgetItemsSwitch(): void {
  shown = null;
}

export function onItemsChange(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/**
 * What this page keeps of items on the device (item-keep.ts): one for the page, made when first wanted. Nothing is
 * read or kept from it while items are off, and turning them off clears it.
 */
let pageKeep: ItemKeep | null = null;
export function pageItemKeep(): ItemKeep {
  if (!pageKeep) {
    pageKeep = createItemKeep({ allowed: () => showsItems() });
    // Items off: everything kept is forgotten, as they are turned off and where they were off already.
    onItemsChange(() => void (!showsItems() && pageKeep?.clear()));
    if (!showsItems()) void pageKeep.clear();
  }
  return pageKeep;
}

export interface ItemStoreOptions {
  relays?: string[];
  query?: typeof queryRelays;
  /** Fetch a file's bytes, at one address. For tests; left out, the browser's own. */
  fetchBytes?: (url: string) => Promise<Uint8Array | null>;
  /**
   * Whose own file hosts are used: the signed-in viewer's key, or null for a guest. Left out, whoever the visitor
   * arrived as.
   */
  viewer?: () => string | null;
  now?: () => number;
  /**
   * What the device keeps of items (item-keep.ts): a kept note shows an item at once, while the relays are asked
   * again for a newer one. Left out, the page's own; null keeps nothing.
   */
  keep?: ItemKeep | null;
  /**
   * Unsigned descriptions to try on the builder's own machine (docs/backlog/items-made-by-strangers.md): each an
   * item under `TRYING_MAKER`, its files fetched and checked by hash like any other's. Taken only where the page's
   * host is one `isTryingHost` takes (the kit's own local serving), and ignored anywhere else; one with an error
   * (`itemProblems`) is left out. Never asked of a relay, never kept, and never said to a room.
   */
  trying?: readonly ItemInput[];
  /** The page's host, for `trying`. For tests; left out, the page's own. */
  host?: () => string;
}

/** A model file and its box: an item's own, or one of the things it sends out. */
export interface ModelNamed {
  model: { url: string; sha256: string };
  size: [number, number, number];
}

export interface ItemStore {
  /** An item's description, by its coordinate: from relays, really signed by the maker it names. Null if there is none. */
  describe(coordinate: string): Promise<Item | null>;
  /** What is known of one already, with nothing asked. */
  known(coordinate: string): Item | null;
  /**
   * The signed note an item was read from, the newest taken, with nothing asked: for what the item's own note says
   * beside its words (that it is for sale through a platform, `readThingForSale`). Null for one not taken yet, or tried.
   */
  note(coordinate: string): NostrEvent | null;
  /**
   * A model's bytes, once: fetched, checked against its hash, read and counted. Null where any of that fails, or
   * the visitor has items turned off: whatever draws the world then draws a plain marker of the thing's size.
   */
  modelBytes(named: ModelNamed): Promise<{ bytes: Uint8Array; count: GlbCount } | null>;
  /** One of an item's own sounds, as its bytes: fetched and checked against its hash. Null if there is none, or it failed. */
  sound(item: Item, name: string): Promise<Uint8Array | null>;
  /**
   * An item's own small picture (`thumb`), as its bytes: fetched and checked against its hash, within
   * `ITEM_BUDGET.thumb` and 1024 pixels a side. Null if it has none, it failed, or items are off. Shown only until its model is drawn.
   */
  thumb(item: Item): Promise<Uint8Array | null>;
  /** An item's script, as its text: fetched and checked against its hash. Null if it has none, or it failed. */
  script(item: Item): Promise<string | null>;
  /**
   * Whether a file of this item didn't come because it is kept somewhere the visitor doesn't load files from:
   * what its card says, beside its marker.
   */
  elsewhere(item: Pick<Item, "model" | "script">): boolean;
  /**
   * Why this item is shown as a plain box, where its model or its script last didn't come: its cause and host, for the
   * card's one line (`fileFaultLine`). Null where both came, or haven't been asked for yet.
   */
  fault(item: Pick<Item, "model" | "script">): FileFault | null;
  /**
   * Be told when what is known of an item changes after it was described: a newer note came, or its maker deleted
   * it. Returns how to stop.
   */
  onChange(fn: (coordinate: string) => void): () => void;
  /** Be told of every item whose note this page has read, from anyone who asked, those before now too. Returns how to stop. */
  onRead?(fn: (item: Item) => void): () => void;
  /** The unsigned items being tried here (`trying`), in the order given: empty anywhere but the builder's own machine. */
  trying(): Item[];
  /**
   * The visitor asked to look again (a Bag's "Look again"): items not found are asked for afresh, now, with whatever
   * hold their last answer had let go. Only at the visitor's own press: nothing else clears a hold.
   */
  lookAgain(coordinates: readonly string[]): void;
}

/**
 * How an item that wasn't found is asked for again. On its own: after `ms`, then twice that, `times` in all. And for
 * how long its "not found" answer is kept meanwhile, so that whatever asks for it (a menu drawn every 400 ms, a row
 * built for each thing) is answered at once from what is known and never starts a query of its own: `hold.first`
 * seconds, twice that each time it is not found again, at the most `hold.most` seconds. A visitor's own "Look again"
 * lets the hold go (`lookAgain`). Before this, a "not found" was forgotten at once, and every draw of "Your look"
 * asked the relays again for each of twelve hats (the owner's Cyberspace hitching, 2026-12-03).
 */
export const ITEM_ASK_AGAIN = { ms: 5000, times: 2, hold: NO_ANSWER_HOLD } as const;

/** How long after a file failed to come it may be asked for again: a bad moment on the network isn't for the rest of the visit. */
const AGAIN_MS = 4000;
/**
 * At most this many items are asked for in one REQ, each its own filter (NIP-01): a relay that limits a REQ's filters
 * meets no more than it can take.
 */
export const ITEM_ASK_TOGETHER = 8;
/** Items asked for within this long of the first wait for one another, to be asked together: about one frame. */
export const ITEM_ASK_WAIT_MS = 16;
/** At most how long a model waits for the device's keep, where files are kept, before it is fetched anyway. */
export const KEPT_FILE_GRACE_MS = 1500;

/** A kept file's hash, worked out off the page's thread where the browser can: it is checked again each time it is read. */
async function keptFileHash(bytes: Uint8Array): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) return bytesToHex(new Uint8Array(await subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)));
  } catch {
    /* worked out here instead */
  }
  return bytesToHex(sha256Of(bytes));
}

/** Count what a loaded model holds, and say whether it is within what may be drawn. */
export function createItemStore(opts: ItemStoreOptions = {}): ItemStore {
  const query = opts.query ?? queryRelays;
  const now = opts.now ?? (() => Date.now());
  const viewer = opts.viewer ?? (() => arrival.identity()?.pubkey ?? null);
  const hosts = { ...(opts.relays ? { relays: opts.relays } : {}), query, now };
  /** Files that didn't come, and whose own address is somewhere the visitor doesn't load files from. */
  const refused = new Set<string>();
  /** Why each file that didn't come didn't, by its hash: cleared when it comes. */
  const faults = new Map<string, FileFault>();
  /** Which items asked for each file, by its hash: told when it may come now (`onFileHostsChange`). */
  const askedBy = new Map<string, Set<string>>();
  const askedFor = (sha: string, coordinate: string | undefined) => {
    if (!coordinate) return;
    let by = askedBy.get(sha);
    if (!by) askedBy.set(sha, (by = new Set()));
    by.add(coordinate);
  };
  const described = new Map<string, Promise<Item | null>>();
  const settled = new Map<string, Item | null>();
  const usual = opts.relays ?? DEFAULT_RELAYS;
  // Items asked for in the same turn go to the relays together, one filter each in one REQ (`ITEM_ASK_TOGETHER` at
  // most), so a hall of doors asks once, not once a door (Cyberspace: 78 REQs for items, one item each). Each item
  // hears only its own notes, as they come, and gets the relays' answer as it did when asked alone.
  type ItemAsk = { maker: string; d: string; heard: (e: NostrEvent) => void; ok: (r: QueryResult) => void; no: (e: unknown) => void };
  const isFor = (a: ItemAsk, e: NostrEvent) => e.kind === ITEM_KIND && e.pubkey === a.maker && e.tags.some((t) => t[0] === "d" && t[1] === a.d);
  let asks: ItemAsk[] = [];
  const askTogether = () => {
    const all = asks;
    asks = [];
    for (let i = 0; i < all.length; i += ITEM_ASK_TOGETHER) {
      const group = all.slice(i, i + ITEM_ASK_TOGETHER);
      const filters = group.map((a) => ({ kinds: [ITEM_KIND], authors: [a.maker], "#d": [a.d], limit: 4 }));
      askWell(filters.length === 1 ? filters[0]! : filters, {
        own: [],
        usual,
        query,
        timeoutMs: 4000,
        now,
        onEvent: (e) => {
          for (const a of group) if (isFor(a, e)) a.heard(e);
        },
      }).then(
        (got) => {
          for (const a of group) a.ok({ events: got.events.filter((e) => isFor(a, e)), relays: got.relays });
        },
        (err) => {
          for (const a of group) a.no(err);
        },
      );
    }
  };
  const askItem = (maker: string, d: string, heard: (e: NostrEvent) => void): Promise<QueryResult> =>
    new Promise((ok, no) => {
      asks.push({ maker, d, heard, ok, no });
      if (asks.length === 1) setTimeout(askTogether, ITEM_ASK_WAIT_MS);
    });
  const keep = opts.keep === undefined ? pageItemKeep() : opts.keep;
  /** The unsigned items tried here, by coordinate: only on a host of the kit's own local serving. */
  const host = opts.host ?? (() => (typeof location === "undefined" ? "" : location.hostname));
  const tried = new Map<string, Item>();
  if (opts.trying?.length && isTryingHost(host())) {
    for (const input of opts.trying) {
      const item = tryingItem(input);
      if (item && !tried.has(item.id)) tried.set(item.id, item);
    }
  }
  /**
   * The files the tried items name on this page's own host, each with the path it is fetched at: on this page's own
   * address and nowhere else, checked by hash as any file is. They are on no file host of anyone's, so the visitor's
   * list would never ask for them. Only the path is taken from the url, so a page served over plain http (the world
   * template's `npm run dev`, at http://127.0.0.1:5173) is asked for the file it serves: a description must name an
   * https address, and that page has none.
   */
  const ownFiles = new Map<string, string>();
  for (const item of tried.values()) {
    const named = [item.model, item.thumb, item.script, ...Object.values(item.sounds), ...item.sends.map((x) => x.model)];
    for (const f of named) {
      try {
        const u = f && new URL(f.url);
        if (f && u && u.hostname === host()) ownFiles.set(`${f.sha256} ${f.url}`, `${u.pathname}${u.search}`);
      } catch {
        /* not an address */
      }
    }
  }
  /** The newest note taken for each item: never an older one over it. */
  const newest = new Map<string, NostrEvent>();
  const changes = new Set<(coordinate: string) => void>();
  /** Told of every note read (`onRead`). */
  const readers = new Set<(item: Item) => void>();
  const changed = (coordinate: string) => {
    for (const fn of [...changes]) {
      try {
        fn(coordinate);
      } catch {
        /* one listener's fault stops no other */
      }
    }
  };
  /** Take a note for an item if it checks out and is newer than the one taken; keep it. True where it was taken. */
  const take = (coordinate: string, note: NostrEvent, fromKeep = false): boolean => {
    if (!noteFor(coordinate, note)) return false;
    const had = newest.get(coordinate);
    if (had && (note.created_at < had.created_at || (note.created_at === had.created_at && note.id >= had.id))) return false;
    const item = parseItem(note);
    if (!item || item.id !== coordinate) return false;
    newest.set(coordinate, note);
    settled.set(coordinate, item);
    for (const fn of [...readers]) fn(item);
    if (!fromKeep) void keep?.keepNote(coordinate, note);
    return true;
  };
  const files = new Map<string, Promise<Uint8Array | null>>();
  const models = new Map<string, Promise<{ bytes: Uint8Array; count: GlbCount } | null>>();
  /** Let something that didn't come be asked for again, a little later: unless it has been already. */
  const forgetSoon = <T>(kept: Map<string, Promise<T>>, key: string, asked: Promise<T>): void => {
    setTimeout(() => {
      if (kept.get(key) === asked) kept.delete(key);
    }, AGAIN_MS);
  };
  /**
   * A model's file as the device kept it, where any file is kept here: checked against its hash again, and within the
   * budget. Null where none is kept, it doesn't check out, or the keep is slow past all reason: then it is fetched.
   */
  const keptFile = async (sha: string, most: number): Promise<Uint8Array | null> => {
    if (!keep || !showsItems() || !keep.mayHaveFiles()) return null;
    let late: ReturnType<typeof setTimeout> | undefined;
    const bytes = await Promise.race([keep.file(sha).catch(() => null), new Promise<null>((ok) => (late = setTimeout(() => ok(null), KEPT_FILE_GRACE_MS)))]);
    clearTimeout(late);
    return bytes && bytes.length <= most && (await keptFileHash(bytes)) === sha ? bytes : null;
  };
  /** A file of an item's, once: fetched, and taken only if it is what its description promised. */
  const file = (named: { url: string; sha256: string }, most: number, coordinate?: string): Promise<Uint8Array | null> => {
    askedFor(named.sha256, coordinate);
    let got = files.get(named.sha256);
    if (!got) {
      const fetchBytes = opts.fetchBytes ? { fetchBytes: opts.fetchBytes } : {};
      const ownAt = ownFiles.get(`${named.sha256} ${named.url}`);
      const asking: Promise<Uint8Array | null> = (ownAt ? fetchAtByHash(named.sha256, ownAt, { most, ...fetchBytes }) : fetchByHashSaying(named.sha256, named.url, { most, viewer: viewer(), hosts, ...fetchBytes }))
        .then(({ bytes, wrong, fault }) => {
          // Nothing came: it is asked for again another time. Something came that is too big, or isn't what the
          // description promised: that is kept as refused, since asking again would get the same file. One kept
          // only somewhere the visitor doesn't load files from is kept as refused until their list or switch changes.
          if (bytes) {
            refused.delete(named.sha256);
            faults.delete(named.sha256);
          } else {
            if (fault) faults.set(named.sha256, fault);
            if (fault?.cause === "elsewhere") refused.add(named.sha256);
            else if (!wrong) forgetSoon(files, named.sha256, asking);
          }
          return bytes;
        })
        .catch(() => (forgetSoon(files, named.sha256, asking), null));
      got = asking;
      files.set(named.sha256, got);
    }
    return got;
  };
  // The visitor's list arrived, or they changed what they load: what was refused for where it is kept is asked for
  // afresh, and every item that asked for it is told, so whatever drew it as a box draws it again. Turning the stricter
  // choice on refuses nothing already drawn: only a file that didn't come is asked for again.
  onFileHostsChange(() => {
    const tell = new Set<string>();
    for (const sha of refused) {
      files.delete(sha);
      models.delete(sha);
      faults.delete(sha);
      for (const c of askedBy.get(sha) ?? []) tell.add(c);
    }
    refused.clear();
    for (const c of tell) changed(c);
  });
  /** Asked again on its own, an item that wasn't found: how many times so far. */
  const again = new Map<string, number>();
  /** Items not found: each "not found" held a while, longer each time (`NO_ANSWER_HOLD`). */
  const notFound = createNoAnswer(now, ITEM_ASK_AGAIN.hold);
  /**
   * An item that wasn't found is asked for again on its own, a little later, a few times: a relay may only have
   * been slow, and a Bag shows the thing's letters until someone presses "Look again". Whoever shows it is told.
   */
  const askAgain = (coordinate: string): void => {
    const n = (again.get(coordinate) ?? 0) + 1;
    if (n > ITEM_ASK_AGAIN.times) return;
    again.set(coordinate, n);
    setTimeout(() => {
      if (settled.get(coordinate) || !showsItems()) return;
      // This is the one thing that asks again on its own: it lets the kept answer go for its own asking, once.
      if (notFound.has(coordinate) && !notFound.asking(coordinate)) {
        described.delete(coordinate);
        notFound.ask(coordinate);
      }
      void self.describe(coordinate).then((found) => found && changed(coordinate));
    }, ITEM_ASK_AGAIN.ms * n);
  };
  let self: ItemStore;
  return (self = {
    describe(coordinateIn) {
      const coordinate = itemCoordinate(coordinateIn);
      if (!coordinate) return Promise.resolve(null);
      // An unsigned item tried here is this page's own, or nothing: never asked of anyone, never kept.
      if (isTryingItem(coordinate)) {
        const item = tried.get(coordinate) ?? null;
        if (item) for (const fn of [...readers]) fn(item);
        return Promise.resolve(item);
      }
      // A "not found" kept past its hold is let go: asked for again now, by whoever asked, and once: until that answer
      // comes, whoever asks waits on the same asking.
      if (notFound.due(coordinate)) {
        described.delete(coordinate);
        notFound.ask(coordinate);
      }
      let found = described.get(coordinate);
      if (!found) {
        const [, maker, ...rest] = coordinate.split(":");
        found = (async (): Promise<Item | null> => {
          // What this device kept and the relays are asked at once, side by side: whichever has a valid note first
          // shows the item, and a newer note from either replaces it. Reading the device never holds up asking.
          let answered = false;
          let first: (item: Item | null) => void = () => {};
          const firstCame = new Promise<Item | null>((ok) => (first = ok));
          /** A note came, kept or from a relay: taken if it checks out and is newer; whoever already shows the item is told. */
          const heard = (e: NostrEvent, fromKeep = false) => {
            if (!take(coordinate, e, fromKeep)) return;
            if (answered) changed(coordinate);
            answered = true;
            first(settled.get(coordinate) ?? null);
          };
          // Checked again as it is read (`noteFor`), so nothing is believed for being kept.
          const kept: Promise<boolean> = keep && showsItems()
            ? keep.note(coordinate).then((note) => !!note && (heard(note, true), true), () => false)
            : Promise.resolve(false);
          const asking = Promise.all([
            // The first valid note is taken the moment it comes; the rest are heard out for a newer one.
            askItem(maker!, rest.join(":"), (e) => heard(e)),
            // A kept note its maker has since deleted (kind 5 naming it) is dropped: asked only where one was kept.
            kept.then((was) => (was ? askWell({ kinds: [5], authors: [maker!], "#a": [coordinate], limit: 4 }, { own: [], usual, query, timeoutMs: 4000, now }).catch(() => null) : null)),
          ])
            .then(([got, deletions]) => {
              // What the relays sent, heard again whole: a query that hands nothing over as it comes still counts.
              for (const e of got.events) heard(e);
              const note = newest.get(coordinate);
              const gone = note && (deletions?.events ?? []).some((d) => d.kind === 5 && d.pubkey === maker && verifyEvent(d) && d.created_at >= note.created_at && d.tags.some((t) => t[0] === "a" && t[1] === coordinate));
              if (gone) {
                newest.delete(coordinate);
                settled.set(coordinate, null);
                void keep?.keepNote(coordinate, null);
                changed(coordinate);
              }
              return settled.get(coordinate) ?? null;
            })
            .catch(() => settled.get(coordinate) ?? null);
          // Nothing kept and no relay with a note: the whole answer, when the asking (which waits for the read) ends.
          const item = await Promise.race([firstCame, asking]);
          answered = true;
          return item;
        })().then((item) => {
          if (!settled.has(coordinate)) settled.set(coordinate, item);
          // One that wasn't found is asked for again another time, and on its own: a relay may only have been slow.
          // Meanwhile the answer is kept, held a while, longer each time, so nothing that asks starts a query of its
          // own (`ITEM_ASK_AGAIN.hold`).
          if (!item) {
            notFound.noAnswer(coordinate);
            askAgain(coordinate);
          } else {
            again.delete(coordinate);
            notFound.forget(coordinate);
          }
          return item;
        });
        described.set(coordinate, found);
      }
      return found;
    },
    known: (coordinateIn) => {
      const coordinate = itemCoordinate(coordinateIn);
      return isTryingItem(coordinate) ? (tried.get(coordinate) ?? null) : (settled.get(coordinate) ?? null);
    },
    note: (coordinateIn) => {
      const coordinate = itemCoordinate(coordinateIn);
      return isTryingItem(coordinate) ? null : (newest.get(coordinate) ?? null);
    },
    trying: () => [...tried.values()],
    lookAgain(coordinates) {
      for (const c of coordinates) {
        const coordinate = itemCoordinate(c);
        if (!coordinate || !notFound.has(coordinate) || notFound.asking(coordinate)) continue;
        if (!settled.get(coordinate)) described.delete(coordinate);
        notFound.forget(coordinate);
        again.delete(coordinate);
        void self.describe(coordinate).then((found) => found && changed(coordinate));
      }
    },
    onChange(fn) {
      changes.add(fn);
      return () => void changes.delete(fn);
    },
    onRead(fn) {
      for (const item of settled.values()) if (item) fn(item);
      readers.add(fn);
      return () => void readers.delete(fn);
    },
    modelBytes(named) {
      if (!showsItems()) return Promise.resolve(null);
      askedFor(named.model.sha256, (named as Partial<Item>).id);
      let got = models.get(named.model.sha256);
      if (!got) {
        const sha = named.model.sha256;
        const coordinate = (named as Partial<Item>).id;
        const asking: Promise<{ bytes: Uint8Array; count: GlbCount } | null> = keptFile(sha, ITEM_BUDGET.bytes).then(async (kept) => {
          const bytes = kept ?? (await file(named.model, ITEM_BUDGET.bytes, coordinate));
          // Counted before anything that draws sees it, and refused if it names anything outside itself.
          const read = bytes ? readGlb(bytes) : null;
          // No file at all is forgotten with the file, so both are asked for again together.
          if (!bytes && !refused.has(sha)) forgetSoon(models, sha, asking);
          if (!bytes || !read?.ok) return null;
          // Kept for next time: only what came with its hash (`file` checked it) and the kit's reader took.
          if (!kept) void keep?.keepFile(sha, bytes).catch(() => {});
          return { bytes, count: read.count };
        });
        got = asking;
        models.set(named.model.sha256, got);
      }
      return got;
    },
    async sound(item, name) {
      const named = item.sounds[name];
      return named && showsItems() ? file(named, ITEM_BUDGET.sound, item.id) : null;
    },
    async thumb(item) {
      if (!item.thumb || !showsItems()) return null;
      const bytes = await file(item.thumb, ITEM_BUDGET.thumb, item.id);
      // Its own header is read before anything unpacks it: a small file may be of a huge picture.
      return bytes && checkItemPicture(bytes, item.thumb.sha256).ok ? bytes : null;
    },
    elsewhere: (item) => [item.model, item.script].some((f) => !!f && refused.has(f.sha256)),
    fault: (item) => [item.model, item.script].map((f) => (f ? faults.get(f.sha256) : undefined)).find((f) => !!f) ?? null,
    async script(item) {
      if (!item.script || !showsItems()) return null;
      const bytes = await file(item.script, SCRIPT_LIMITS.bytes, item.id);
      try {
        return bytes ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : null;
      } catch {
        return null;
      }
    },
  });
}
