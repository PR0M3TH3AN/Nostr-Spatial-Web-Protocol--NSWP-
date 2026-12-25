/**
 * A visitor's bag: the items they have, and putting one in or taking one out (protocol/17-items.md).
 *
 *   const bag = createBag({ hand });
 *   await bag.load();                 // their bag, from their own relays
 *   await bag.add(itemsCoordinate);   // { ok, why, said }
 *
 * A bag is one note that is replaced whole, like a follow list. So it is changed the way a follow list is
 * (people.ts): from the newest that can be found now, one item at a time, with everything else kept; nothing is
 * changed when no relay could be reached; and a first bag is written in the same press, only where there is surely
 * none yet (enough of their relays answered and none has one, nor this device), as `start` does.
 *
 * The `hand` is whatever can have the bag signed. Reading a bag needs none: a bag is public.
 */
import { BAG_KIND, BAG_LIMITS, bagIn, bagTints, changeBag, tintBag, DEFAULT_RELAYS, itemCoordinate, newestBag, publishEvent, queryRelays, RELAY_PICK, SITE_MARKS, verifyEvent, type BagAddRefusal, type NostrEvent } from "@nswp/core";
import { askOwn, sendWell } from "./relay-book.js";
import { refusedWords } from "./refused.js";
import type { BagAdded } from "./signer.js";

export interface BagHand {
  /** Whether a change can be signed now, with nothing more asked of the visitor. */
  ready(): boolean;
  /** Have a changed bag signed. Null if it couldn't be. */
  sign(bag: { kind: number; created_at: number; tags: string[][]; content: string }): Promise<NostrEvent | null>;
}

export interface BagOptions {
  /** Whose bag: the key signed in here, or null for a guest. */
  me(): string | null;
  /** What signs a change, where this place can: a visitor's own client. Left out, the bag can only be read. */
  hand?: BagHand | null;
  /**
   * Where this place has no hand but may add one thing it offers (a world with no client: BitLogin's `bagAdd`,
   * `signer.bagAdd`): asked with the item and the bag this page found, and its answer published here. Never a
   * removal, never colours: `canChange()` stays false, and `canAdd()` says yes.
   */
  addOne?: ((item: string, bag: NostrEvent | null) => Promise<BagAdded>) | null;
  /** Whether `addOne` may be used now (not while a client above writes the bag). Left out, whenever it is given. */
  mayAdd?: () => boolean;
  relays?: string[];
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now?: () => number;
  query?: typeof queryRelays;
  publish?: typeof publishEvent;
}

export interface BagResult {
  ok: boolean;
  why?: "signed-out" | "read-only" | "not-allowed" | "unreachable" | "no-bag" | "refused" | "not-sent" | "already";
  said: string;
}

/** What came of adding several things at once (`addAll`): all that were missing, in one note, or none. */
export interface BagAddedAll {
  ok: boolean;
  /**
   * `unreachable`: their bag couldn't be read, so it wasn't written over. `full`: they don't all fit, said before
   * anything is signed. `already`: every one was in it. The rest as `BagResult`'s.
   */
  why?: BagResult["why"] | "full";
  said: string;
  /** Put in now, and in it already: coordinates, each once. */
  added: string[];
  had: string[];
  /** Not put in: what was asked for and isn't an item (`item`), or, where nothing was added, everything missing (`why`). */
  left: { item: string; why: "item" | NonNullable<BagResult["why"]> | "full" }[];
  /** With `full`: how many more things the bag takes. */
  room?: number;
}

export interface Bag {
  /** The items in it, as last found. Null while it hasn't been looked for, or for a guest. */
  items(): string[] | null;
  /**
   * While a look goes on past its first answers, in waves through the rest of their relays: how many of their own
   * relays have been asked, of how many. Null otherwise. For a line that says it is still looking, and how far.
   */
  looking(): { asked: number; of: number } | null;
  load(fresh?: boolean): Promise<string[] | null>;
  /** Whether this place can change it at all. */
  canChange(): boolean;
  /** Whether this place can put a thing in it: it can change it, or add one thing it offers (`addOne`). */
  canAdd(): boolean;
  add(item: string, title?: string): Promise<BagResult>;
  remove(item: string, title?: string): Promise<BagResult>;
  /**
   * Start a visitor's first bag with these items, in one note (one signature), as a client does for someone new
   * (BitPortal's starter things for a guest). Only where there is surely none yet: enough of their relays answered
   * and none has one, and this device keeps none (as the Bag says "empty" only then). Never over a bag found
   * anywhere, and never where too few relays answered to know: then nothing is written, and it says why.
   */
  start(items: string[]): Promise<BagResult>;
  /**
   * The colours they chose for one of their things (protocol/17-items.md, "A holder's own colours"): what this
   * device keeps for this place, over what their bag says. Empty where they chose none.
   */
  tints(item: string): Record<string, string>;
  /**
   * Choose them. They are kept on this device at once. Where this place can change the bag, they are written into
   * it a moment after the last change, so that they go with the thing to every world; elsewhere they are for here.
   */
  setTints(item: string, tints: Record<string, string>): void;
  onChange(fn: () => void): () => void;
}

/** The bag `createBag` makes: one that takes several things at once too. A page's own stand-in for a `Bag` needn't. */
export interface VisitorsBag extends Bag {
  /**
   * Put several things in, in one note (one signature): all that aren't in it yet, or none, so half of them never
   * arrive. For somebody who brings along what they had as a guest. From the newest bag found now, as `add`, and
   * stricter: where none of their relays could be read nothing is written, though this device keeps a copy. Where
   * they have surely no bag, it is their first. Only where this place can change the bag (`canChange`).
   */
  addAll(items: readonly string[]): Promise<BagAddedAll>;
}

const FRESH_MS = 60_000;

/** What a world can truthfully say for each of a signer's reasons not to add a thing (BitLogin's docs/bag-add.md). */
export const ADD_REFUSED: Record<BagAddRefusal, string> = {
  item: "This can't be added.",
  unread: "Your bag couldn't be read. Try again.",
  full: "Your bag is full.",
  slow: "Try again later.",
};

export function createBag(opts: BagOptions): VisitorsBag {
  const now = opts.now ?? (() => Date.now());
  const query = opts.query ?? queryRelays;
  const publish = opts.publish ?? publishEvent;
  const usual = () => opts.relays ?? DEFAULT_RELAYS;
  const store = (() => {
    if (opts.storage !== undefined) return opts.storage;
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  })();
  const watchers = new Set<() => void>();
  const changed = () => {
    for (const fn of watchers) fn();
  };
  const keyFor = (who: string) => `nswp:bag:${who}`;
  const readKept = (who: string): NostrEvent | null => {
    try {
      const kept = JSON.parse(store?.getItem(keyFor(who)) ?? "null") as unknown;
      return verifyEvent(kept) && kept.kind === BAG_KIND && kept.pubkey === who ? kept : null;
    } catch {
      return null;
    }
  };
  const keep = (bag: NostrEvent) => {
    try {
      store?.setItem(keyFor(bag.pubkey), JSON.stringify(bag));
    } catch {
      /* a private window, or a full one: asked for again next time */
    }
  };
  // A bag signed here that fewer than RELAY_PICK.took relays took: marked, and sent again at every look until enough have.
  const unsentKey = (who: string) => `nswp:bag:${who}:unsent`;
  const unsent = (who: string): string | null => {
    try {
      return store?.getItem(unsentKey(who)) ?? null;
    } catch {
      return null;
    }
  };
  const markSent = (bag: NostrEvent, took: number) => {
    try {
      if (took >= RELAY_PICK.took) store?.removeItem(unsentKey(bag.pubkey));
      else store?.setItem(unsentKey(bag.pubkey), bag.id);
    } catch {
      /* a private window: sent again only from this page */
    }
  };

  /** What the last look found. `answered`: enough relays answered to say there is none, or one was found. `own`: their relays. */
  let known: { who: string; bag: NostrEvent | null; answered: boolean; own: string[]; at: number; none?: boolean } | null = null;
  let looking: Promise<void> | null = null;
  /** How far a look in waves has gone (`looking()`), or null. */
  let progress: { asked: number; of: number } | null = null;

  const look = async (who: string): Promise<void> => {
    const kept = readKept(who);
    // Their own bag, on their own device: looked for until it is found or every relay of theirs was asked, and put
    // back where it is missing (relay-book.ts, `askOwn`).
    // A newer bag from a slower relay, after this look has shown what came first: taken, kept and drawn.
    const onNewer = (later: { events: NostrEvent[] }) => {
      const newer = newestBag(later.events.filter((e) => verifyEvent(e)), who);
      if (!newer || !known || known.who !== who || (known.bag && newer.created_at <= known.bag.created_at)) return;
      keep(newer);
      known = { ...known, bag: newer, answered: true };
      changed();
    };
    // Each wave through the rest of their relays: said, so the tab can say how far it has looked.
    const onWave = (_wave: number, asked: number, of: number) => {
      if (opts.me() !== who) return;
      progress = { asked, of };
      changed();
    };
    const got = await askOwn({ kinds: [BAG_KIND], authors: [who], limit: 4 }, who, { usual: usual(), mine: { kept }, query, publish, timeoutMs: 4000, now, onNewer, onWave })
      .catch(() => null)
      .finally(() => (progress = null));
    const answered = !!got && got.state !== "unreached";
    const own = got?.own ?? [];
    const found = newestBag((got?.events ?? []).filter((e) => verifyEvent(e)), who);
    const bag = found && kept ? (kept.created_at > found.created_at ? kept : found) : (found ?? kept);
    // The device has a newer one than any relay has, or one too few relays took: it is sent again.
    if (kept && bag === kept && (unsent(who) === kept.id || (answered && (!found || found.id !== kept.id))))
      void sendWell(kept, { own, usual: usual(), publish, query, now })
        .then((sent) => markSent(kept, sent.took))
        .catch(() => null);
    if (bag && bag !== kept) keep(bag);
    if (opts.me() !== who) return;
    // Surely none: enough of their relays answered, none had one, and nor does this device.
    known = { who, bag, answered, own, at: now(), none: !bag && got?.state === "none" };
    changed();
  };
  /** What is in the bag, where it is known: nothing found where too few relays answered to say so is not "empty". */
  const inBag = (at: NonNullable<typeof known>): string[] | null => (at.bag || at.answered ? bagIn(at.bag) : null);

  const load = async (fresh = false): Promise<string[] | null> => {
    const who = opts.me();
    if (!who) {
      if (known) {
        known = null;
        changed();
      }
      return null;
    }
    if (known && known.who !== who) known = null;
    if (!fresh && known && now() - known.at < FRESH_MS) return inBag(known);
    looking ??= look(who).finally(() => {
      looking = null;
    });
    await looking;
    return known && known.who === who ? inBag(known) : null;
  };

  const change = async (itemIn: string, adding: boolean, title: string): Promise<BagResult> => {
    const who = opts.me();
    const it = title || "It";
    const item = itemCoordinate(itemIn);
    if (!who) return { ok: false, why: "signed-out", said: "No bag is kept on this visit: nothing here holds a key of yours." };
    if (!opts.hand && adding && opts.addOne && (opts.mayAdd?.() ?? true) && item) return addOffered(who, item, it);
    if (!opts.hand) return { ok: false, why: "read-only", said: "Your bag is changed at your home, not from here." };
    if (!item) return { ok: false, why: "refused", said: "That isn't an item." };
    if (!opts.hand.ready()) return { ok: false, why: "not-allowed", said: "This place hasn't been let change your bag." };
    await load(true);
    const at = known && known.who === who ? known : null;
    if (!at) return { ok: false, why: "unreachable", said: "Your bag couldn't be looked for. Nothing was changed." };
    if (!at.bag) {
      if (!at.answered) return { ok: false, why: "unreachable", said: "No relay could be reached to find your bag, so nothing was changed. Try again in a moment." };
      if (!adding) return { ok: false, why: "already", said: `${it} isn't in your bag.` };
      // A first bag, in this one press (the owner, 2026-11-30: no "press again"), but never over one that may be
      // somewhere unasked: only where enough of their relays answered and none has one.
      if (!at.none) return { ok: false, why: "unreachable", said: "Too few of your relays answered to be sure you have no bag yet, so nothing was changed. Try again in a moment." };
    }
    const has = bagIn(at.bag).includes(item);
    if (adding === has) return { ok: true, why: "already", said: adding ? `${it} is already in your bag.` : `${it} isn't in your bag.` };
    const made = changeBag(at.bag, { ...(adding ? { add: item } : { remove: item }), now: now() / 1000, fromNothing: at.bag === null });
    const signed = made ? await opts.hand.sign(made).catch(() => null) : null;
    // What comes back is checked: theirs, really signed, and the bag that was asked for, give or take a signer's mark.
    const same = signed && verifyEvent(signed) && signed.pubkey === who && signed.kind === BAG_KIND && JSON.stringify(signed.tags.filter((t) => !SITE_MARKS.includes(t[0] ?? ""))) === JSON.stringify(made!.tags);
    if (!signed || !same) return { ok: false, why: "refused", said: signed ? "It couldn't be signed. Your bag is as it was." : refusedWords("It couldn't be signed. Your bag is as it was.") };
    keep(signed);
    known = { who, bag: signed, answered: true, own: at.own, at: now() };
    changed();
    const sent = await sendWell(signed, { own: at.own, usual: usual(), publish, query, now }).catch(() => null);
    markSent(signed, sent?.took ?? 0);
    if (!sent || sent.took === 0) return { ok: false, why: "not-sent", said: "Signed, but no relay took it. It is kept on this device and will be sent again." };
    const done = adding ? `${it} is in your bag. Anyone can see what is in it.` : `${it} is out of your bag.`;
    // Fewer than enough took it: said, with how many, and sent again at the next look.
    if (sent.took < RELAY_PICK.took) return { ok: true, said: `${done} Only ${sent.took === 1 ? "1 relay has" : `${sent.took} relays have`} it so far; it is sent again the next time your bag is looked at.` };
    return { ok: true, said: done };
  };

  /**
   * One thing this world offers, added by the visitor's signer (`addOne`): it finds the newest bag and signs; what
   * came back was checked by the signer's side (`isBagAdded`) and is kept and published here. The four refusals in
   * BitLogin's own sense (its docs/bag-add.md), each said plainly.
   */
  const addOffered = async (who: string, item: string, it: string): Promise<BagResult> => {
    await load().catch(() => null);
    const found = known && known.who === who ? known.bag : null;
    const got = await opts.addOne!(item, found).catch(() => ({ refused: null }) as BagAdded);
    if ("refused" in got) return { ok: false, why: "refused", said: got.refused ? ADD_REFUSED[got.refused] : "It wasn't put in your bag. Your bag is as it was." };
    if (got.event.pubkey !== who) return { ok: false, why: "refused", said: "It wasn't put in your bag. Your bag is as it was." };
    keep(got.event);
    known = { who, bag: got.event, answered: true, own: known?.own ?? [], at: now() };
    changed();
    if (got.had) return { ok: true, why: "already", said: `${it} is already in your bag.` };
    const sent = await sendWell(got.event, { own: known.own, usual: usual(), publish, query, now }).catch(() => null);
    markSent(got.event, sent?.took ?? 0);
    if (!sent || sent.took === 0) return { ok: false, why: "not-sent", said: "Signed, but no relay took it. It is kept on this device and will be sent again." };
    const done = `${it} is in your bag. Anyone can see what is in it.`;
    if (sent.took < RELAY_PICK.took) return { ok: true, said: `${done} Only ${sent.took === 1 ? "1 relay has" : `${sent.took} relays have`} it so far; it is sent again the next time your bag is looked at.` };
    return { ok: true, said: done };
  };

  const addAll = async (itemsIn: readonly string[]): Promise<BagAddedAll> => {
    const who = opts.me();
    const wanted = [...new Set(itemsIn.map((i) => itemCoordinate(i)).filter(Boolean))];
    const others: BagAddedAll["left"] = [...new Set(itemsIn.filter((i) => !itemCoordinate(i)))].map((item) => ({ item: String(item), why: "item" }));
    const things = (n: number) => (n === 1 ? "1 thing" : `${n} things`);
    let missing = wanted;
    let had: string[] = [];
    const none = (why: NonNullable<BagAddedAll["why"]>, said: string, room?: number): BagAddedAll => ({ ok: false, why, said, added: [], had, left: [...others, ...missing.map((item) => ({ item, why }))], ...(room !== undefined ? { room } : {}) });
    if (!who) return none("signed-out", "No bag is kept on this visit: nothing here holds a key of yours.");
    if (!opts.hand) return none("read-only", "Your bag is changed at your home, not from here.");
    if (!wanted.length) return none("refused", "There was nothing to put in your bag.");
    if (!opts.hand.ready()) return none("not-allowed", "This place hasn't been let change your bag.");
    await load(true);
    const at = known && known.who === who ? known : null;
    if (!at || !at.answered || (!at.bag && !at.none)) return none("unreachable", "Your bag couldn't be read, so nothing was changed. Try again in a moment.");
    const has = new Set(bagIn(at.bag));
    had = wanted.filter((i) => has.has(i));
    missing = wanted.filter((i) => !has.has(i));
    if (!missing.length) return { ok: true, why: "already", said: had.length === 1 ? "It is already in your bag." : `All ${had.length} are already in your bag.`, added: [], had, left: others };
    const room = Math.max(0, BAG_LIMITS.items - has.size);
    if (missing.length > room) return none("full", room ? `Your bag has room for ${room} more ${room === 1 ? "thing" : "things"}, and these are ${missing.length}. Nothing was added.` : "Your bag is full. Nothing was added.", room);
    // Each put in as `add` puts one in, and the note dated as one change.
    let made: ReturnType<typeof changeBag> = null;
    for (const item of missing) made = changeBag(made ?? at.bag, { add: item, now: now() / 1000, fromNothing: !made && !at.bag });
    if (!made) return none("refused", "It couldn't be put in your bag. Your bag is as it was.");
    made = { ...made, created_at: Math.max(Math.floor(now() / 1000), at.bag ? at.bag.created_at + 1 : 0) };
    const signed = await opts.hand.sign(made).catch(() => null);
    const same = signed && verifyEvent(signed) && signed.pubkey === who && signed.kind === BAG_KIND && JSON.stringify(signed.tags.filter((t) => !SITE_MARKS.includes(t[0] ?? ""))) === JSON.stringify(made.tags);
    if (!signed || !same) return none("refused", signed ? "It couldn't be signed. Your bag is as it was." : refusedWords("It couldn't be signed. Your bag is as it was."));
    keep(signed);
    known = { who, bag: signed, answered: true, own: at.own, at: now() };
    changed();
    const sent = await sendWell(signed, { own: at.own, usual: usual(), publish, query, now }).catch(() => null);
    markSent(signed, sent?.took ?? 0);
    const result = { added: missing, had, left: others };
    if (!sent || sent.took === 0) return { ok: false, why: "not-sent", said: "Signed, but no relay took it. It is kept on this device and will be sent again.", ...result };
    const done = `${things(missing.length)} added to your bag${had.length ? `; ${had.length} ${had.length === 1 ? "was" : "were"} in it already` : ""}. Anyone can see what is in it.`;
    if (sent.took < RELAY_PICK.took) return { ok: true, said: `${done} Only ${sent.took === 1 ? "1 relay has" : `${sent.took} relays have`} it so far; it is sent again the next time your bag is looked at.`, ...result };
    return { ok: true, said: done, ...result };
  };
  /** Several being put in: a second press meanwhile waits, and then finds them in it. */
  let adding: Promise<BagAddedAll> | null = null;

  /** A start under way: a second asked meanwhile waits for it, and then finds the bag it made. */
  let starting: Promise<BagResult> | null = null;
  const start = async (itemsIn: string[]): Promise<BagResult> => {
    const who = opts.me();
    if (!who) return { ok: false, why: "signed-out", said: "No bag is kept on this visit: nothing here holds a key of yours." };
    if (!opts.hand) return { ok: false, why: "read-only", said: "Your bag is changed at your home, not from here." };
    if (!opts.hand.ready()) return { ok: false, why: "not-allowed", said: "This place hasn't been let change your bag." };
    const items = [...new Set(itemsIn.map((i) => itemCoordinate(i)).filter(Boolean))].slice(0, BAG_LIMITS.items);
    if (!items.length) return { ok: false, why: "refused", said: "There was nothing to put in your bag." };
    await load(true);
    const at = known && known.who === who ? known : null;
    if (!at) return { ok: false, why: "unreachable", said: "Your bag couldn't be looked for, so none was started." };
    if (at.bag) return { ok: false, why: "already", said: "You have a bag already. Nothing was put in it." };
    if (!at.none) return { ok: false, why: "unreachable", said: "Too few of your relays answered to be sure you have no bag, so none was started." };
    let made: ReturnType<typeof changeBag> = null;
    for (const item of items) made = changeBag(made, { add: item, now: now() / 1000, fromNothing: made === null }) ?? made;
    if (!made) return { ok: false, why: "refused", said: "There was nothing to put in your bag." };
    made = { ...made, created_at: Math.floor(now() / 1000) };
    const signed = await opts.hand.sign(made).catch(() => null);
    const same = signed && verifyEvent(signed) && signed.pubkey === who && signed.kind === BAG_KIND && JSON.stringify(signed.tags.filter((t) => !SITE_MARKS.includes(t[0] ?? ""))) === JSON.stringify(made.tags);
    if (!signed || !same) return { ok: false, why: "refused", said: signed ? "It couldn't be signed. No bag was started." : refusedWords("It couldn't be signed. No bag was started.") };
    keep(signed);
    known = { who, bag: signed, answered: true, own: at.own, at: now() };
    changed();
    const sent = await sendWell(signed, { own: at.own, usual: usual(), publish, query, now }).catch(() => null);
    markSent(signed, sent?.took ?? 0);
    const many = items.length === 1 ? "1 thing" : `${items.length} things`;
    if (!sent || sent.took === 0) return { ok: false, why: "not-sent", said: `Your bag was started with ${many}, but no relay took it yet. It is kept on this device and will be sent again.` };
    return { ok: true, said: `Your bag is started, with ${many} in it. Anyone can see what is in it.` };
  };

  // ---- Colours. Kept on the device as they are chosen; written into the bag, where this place can, once the
  // choosing has stopped for a moment, so that stepping through ten colours is one signature and not ten.
  const TINTS_KEY = "nswp:tints";
  const keptTints = (): Record<string, Record<string, string>> => {
    try {
      const kept = JSON.parse(store?.getItem(TINTS_KEY) ?? "{}") as unknown;
      return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Record<string, Record<string, string>>) : {};
    } catch {
      return {};
    }
  };
  const tintTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const writeTints = async (item: string): Promise<void> => {
    const who = opts.me();
    if (!who || !opts.hand?.ready()) return;
    await load(true);
    const at = known && known.who === who ? known : null;
    const made = at?.bag ? tintBag(at.bag, { item, tints: keptTints()[item] ?? {}, now: now() / 1000 }) : null;
    const signed = made ? await opts.hand.sign(made).catch(() => null) : null;
    const same = signed && verifyEvent(signed) && signed.pubkey === who && signed.kind === BAG_KIND && JSON.stringify(signed.tags.filter((t) => !SITE_MARKS.includes(t[0] ?? ""))) === JSON.stringify(made!.tags);
    if (!signed || !same) return;
    keep(signed);
    known = { who, bag: signed, answered: true, own: at?.own ?? [], at: now() };
    changed();
    const sent = await sendWell(signed, { own: at?.own ?? [], usual: usual(), publish, query, now }).catch(() => null);
    markSent(signed, sent?.took ?? 0);
  };

  return {
    tints(itemIn) {
      const item = itemCoordinate(itemIn);
      const fromBag = known && known.who === opts.me() ? (bagTints(known.bag)[item] ?? {}) : {};
      const here = keptTints()[item];
      const clean = (o: unknown): Record<string, string> => Object.fromEntries(Object.entries(o && typeof o === "object" ? (o as Record<string, unknown>) : {}).filter((e): e is [string, string] => typeof e[1] === "string" && /^#[0-9a-f]{6}$/.test(e[1])));
      return { ...fromBag, ...clean(here) };
    },
    setTints(itemIn, tints) {
      const item = itemCoordinate(itemIn);
      if (!item) return;
      try {
        store?.setItem(TINTS_KEY, JSON.stringify({ ...keptTints(), [item]: tints }));
      } catch {
        /* a private window: for this page only */
      }
      changed();
      if (!opts.hand) return;
      clearTimeout(tintTimers.get(item));
      tintTimers.set(item, setTimeout(() => void writeTints(item).catch(() => null), 2500));
    },
    items: () => (known && known.who === opts.me() ? inBag(known) : null),
    looking: () => progress,
    load,
    canChange: () => !!opts.hand,
    canAdd: () => !!opts.hand || (!!opts.addOne && (opts.mayAdd?.() ?? true)),
    add: (item, title = "") => change(item, true, title),
    remove: (item, title = "") => change(item, false, title),
    addAll(items) {
      const before = adding;
      const run = (async () => {
        if (before) await before.catch(() => null);
        return addAll(items);
      })();
      adding = run;
      void run.catch(() => null).finally(() => {
        if (adding === run) adding = null;
      });
      return run;
    },
    start(items) {
      const before = starting;
      const run = (async () => {
        if (before) await before.catch(() => null);
        return start(items);
      })();
      starting = run;
      void run.finally(() => {
        if (starting === run) starting = null;
      });
      return run;
    },
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
  };
}
