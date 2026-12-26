/**
 * Saves: what a world keeps for its visitor (protocol/12-saves.md).
 *
 *   const saves = createSaves({ signer });
 *   const last = await saves.load();                 // { data, at, from } or null
 *   await saves.save(JSON.stringify({ level: 3 }));  // says where it was kept
 *
 * A save is text: the world's own, in whatever shape it likes. It is always kept on this device, at once, so
 * nothing is lost to a closed tab. For a visitor who is signed in here it is also kept with their account, on
 * their own relays, encrypted so that only they can read it: then it is there on their next device. The first is sent
 * at once, and after it the newest at most every five minutes (`SAVE_LIMITS.sendMs`), and as they leave or the page is
 * hidden. A save the visitor pressed for themself is sent at once: `save(data, slot, { now: true })`.
 *
 * A world can read and write its own saves and nobody else's. It never says where a save is kept: the visitor's
 * signer works that out from this site's address. A guest's save stays on the device, and is taken up by their
 * account the first time it is loaded after they sign in.
 *
 * Nobody's progress is lost to an older copy. What is signed is kept on the device with its own time until enough relays
 * have it, and sent again as it is: opening a world never signs an old save as if it were new. Each copy here remembers
 * the account's copy it goes on from (`agreed`), so a save from another device that this one never saw is noticed before
 * anything is sent over it. The newer of the two is used, and the other is kept here (`others`) to go back to.
 */
import { cleanSlot, DEFAULT_RELAYS, fitsInSave, publishEvent, queryRelays, RELAY_PICK, SAVE_KIND, SAVE_LIMITS, SAVE_SLOT, verifyEvent, type NostrEvent } from "@nswp/core";
import { beforeLeaving } from "./leaving.js";
import { askOwn, relaysOf, sendWell, surelyNone } from "./relay-book.js";
import { publishWithRoom } from "./relay-room.js";
import type { WorldSigner } from "./signer.js";

export interface Saved {
  data: string;
  /** When it was saved, in seconds. */
  at: number;
  /** Where this copy came from: their account, or this device alone. */
  from: "account" | "device";
  /** Too few of their relays answered to say whether the account has a newer one: this is what the device has. */
  away?: true;
}

/** A save set aside when their account and this device had both moved on: `useOther` goes back to it. */
export interface OtherSave {
  slot: string;
  data: string;
  /** When it was saved, in seconds. */
  at: number;
}

/** What is said to the visitor about their saves, once a visit for each slot. */
export const SAVE_NEWS = {
  away: "Your account couldn't be reached, so this is the save on this device. It may not be your newest.",
  awayNone: "Your account couldn't be reached. If you have a save there, it isn't here yet.",
  otherKept: "You have a save from another device too. It is kept: open the menu, then You, to use it.",
  hereKept: "A newer save came from another device. The one from here is kept: open the menu, then You, to use it.",
} as const;

/** How many saves set aside are kept for a slot, and for how long. */
export const OTHER_SAVES = { most: 3, forMs: 30 * 24 * 3600 * 1000 } as const;

export interface SaveResult {
  /**
   * "account": kept with their account, on at least one of their relays, and on this device. "device": kept on
   * this device only (a guest, or their account couldn't be reached). "nowhere": it couldn't be kept at all.
   */
  kept: "account" | "device" | "nowhere";
  /** With "device": it goes to their account by itself, in a few minutes or as they leave. */
  later?: true;
  /** Words for the visitor, should the world want to say: "Saved to your account". */
  said: string;
}

export interface Saves {
  /** The newest save in a slot: from their account if they are signed in and it has a newer one, else this device's. Null if there is none, or it was cleared. */
  load(slot?: string): Promise<Saved | null>;
  /** Keep this. Text, at most `SAVE_LIMITS.dataBytes` bytes. An empty text clears the slot. */
  save(data: string, slot?: string, how?: SaveHow): Promise<SaveResult>;
  /** Send what is waiting to go to their account now. The kit does it as they leave or the page is hidden. */
  flush(): Promise<void>;
  /** Clear a slot: here, and with their account if they are signed in. */
  clear(slot?: string): Promise<SaveResult>;
  /**
   * What their account said of a slot when it was last asked, by a load or before a send: "found"; "none", enough relays
   * answered to say there is none; or "unreached", too few did, so there may be one that isn't here. A `load` that gives
   * null has one of the last two behind it: a world that would start someone anew can say which. null: not asked yet.
   */
  looked(slot?: string): "found" | "none" | "unreached" | null;
  /**
   * The saves set aside on this device in the slots this page has used, newest first: where their account and this device
   * had both moved on, the one that wasn't used.
   */
  others(): OtherSave[];
  /**
   * Go back to one of those: it becomes the save, here and with their account, and the one there was is set aside in its
   * place. The world is then opened again, or loads the slot again: until it does, what it saves in that slot is not kept,
   * so the state still running can't go over the one just chosen.
   */
  useOther(slot: string, at: number): Promise<SaveResult>;
  /** Be told when the saves set aside may have changed. Returns how to stop. */
  onOthers(fn: () => void): () => void;
}

export interface SaveHow {
  /** The visitor pressed for this save themself: it goes to their account at once, however lately one did. */
  now?: boolean;
}

export interface SavesOptions {
  /** The world's signer (`worldSigner()`), or a way to get it once there is one. Left out, saves stay on the device. */
  signer?: WorldSigner | (() => WorldSigner | null | undefined) | null;
  /** The relays asked when the visitor has published no list of their own. */
  relays?: string[];
  /** Told something the visitor should hear about their saves (`SAVE_NEWS`). `worldSaves()` says it in the menu's own way. */
  onNews?: (words: string) => void;
  /** For tests: where the device's copy is kept, the clock, and how relays are asked. */
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now?: () => number;
  query?: typeof queryRelays;
  publish?: typeof publishEvent;
  /** For tests: the page whose hiding sends what is waiting, and whether it is hidden. */
  page?: (Pick<EventTarget, "addEventListener" | "removeEventListener"> & { readonly visibilityState?: string }) | null;
}

type Copy = { data: string; at: number };
interface Local extends Copy {
  /** When this slot last went to relays from this device, in milliseconds. */
  sent?: number;
  /** Made here, and no relay has taken it yet. A copy kept before this was noted counts as taken: it is never signed again. */
  mine?: true;
  /** The time of the account's copy this one goes on from, or its own once a relay has it. */
  agreed?: number;
  /** The time of the last one sent, whether or not a relay said it took it: found with their account, it is no news. */
  tried?: number;
  /** It signed, until enough relays have it: sent again as it is, with its own time. */
  event?: NostrEvent;
  /** The time of the guest's save this account has taken up already. */
  guest?: number;
}
/** What their relays said of a slot. */
interface Look {
  there: Copy | null;
  /** Enough of them answered to believe it. */
  reached: boolean;
  /** At least one answered. */
  some: boolean;
  /** When, in milliseconds. */
  when: number;
}
/** A look at the account this old still counts, before a save is sent; and the longest a send waits for one. */
const LOOK_FRESH_MS = 60_000;
const LOOK_MOST_MS = 6000;
/** A save signed and waiting to be sent. */
interface Waiting {
  who: string;
  slot: string;
  signed: Promise<NostrEvent | null>;
  timer?: ReturnType<typeof setTimeout>;
}

export function createSaves(opts: SavesOptions = {}): Saves {
  const now = opts.now ?? (() => Date.now());
  const query = opts.query ?? queryRelays;
  const usual = () => opts.relays ?? DEFAULT_RELAYS;
  const signer = () => (typeof opts.signer === "function" ? opts.signer() : opts.signer) ?? null;
  const store = (() => {
    if (opts.storage !== undefined) return opts.storage;
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  })();
  // On BitRelay a save counts towards the room of the account it is for, where they have claimed it.
  const publish = publishWithRoom(signer, opts.publish ?? publishEvent, { ...(opts.query ? { query } : {}), usual, storage: store });
  /** A device's copy is kept apart for each person who has signed in on it, and for a guest. */
  const keyFor = (who: string | null, slot: string) => `nswp:save:${who ?? "guest"}:${slot}`;
  const time = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const readLocal = (who: string | null, slot: string): Local | null => {
    try {
      const kept = JSON.parse(store?.getItem(keyFor(who, slot)) ?? "null") as Partial<Local> | null;
      if (!kept || typeof kept.data !== "string" || typeof kept.at !== "number") return null;
      const local: Local = { data: kept.data, at: kept.at };
      for (const k of ["sent", "agreed", "tried", "guest"] as const) {
        const v = time(kept[k]);
        if (v !== undefined) local[k] = v;
      }
      if (kept.mine === true) local.mine = true;
      const e = kept.event;
      if (e && verifyEvent(e) && e.kind === SAVE_KIND && e.pubkey === who && e.created_at === kept.at) local.event = e;
      return local;
    } catch {
      return null;
    }
  };
  const writeLocal = (who: string | null, slot: string, kept: Local): boolean => {
    if (!store) return false;
    const { event, ...plain } = kept;
    // The signed one takes as much room again: where there is none for it, the save itself is still kept.
    for (const one of event ? [kept, plain] : [plain]) {
      try {
        store.setItem(keyFor(who, slot), JSON.stringify(one));
        return true;
      } catch {
        /* full, or closed to this page */
      }
    }
    return false;
  };
  /** The time of the account's copy a copy here goes on from. One kept before this was noted was with the account already. */
  const agreedOf = (l: Local | null): number | undefined => (l ? (l.agreed ?? (l.mine ? undefined : l.at)) : undefined);

  // ---- Saves set aside, newest first: on the device, and for this page where the device won't keep them.
  const asideHere = new Map<string, (Copy & { kept: number })[]>();
  const asideWatchers = new Set<() => void>();
  const asideKey = (who: string, slot: string) => `${keyFor(who, slot)}:others`;
  const aside = (who: string, slot: string): (Copy & { kept: number })[] => {
    let list = asideHere.get(keyFor(who, slot)) ?? [];
    try {
      const kept = JSON.parse(store?.getItem(asideKey(who, slot)) ?? "null") as unknown;
      if (Array.isArray(kept)) list = kept.filter((o) => o && typeof o.data === "string" && time(o.at) !== undefined && time(o.kept) !== undefined) as (Copy & { kept: number })[];
    } catch {
      /* this page's own */
    }
    return list.filter((o) => now() - o.kept < OTHER_SAVES.forMs);
  };
  const setAside = (who: string, slot: string, list: (Copy & { kept: number })[]) => {
    const next = list.sort((a, b) => b.at - a.at).slice(0, OTHER_SAVES.most);
    asideHere.set(keyFor(who, slot), next);
    try {
      if (next.length) store?.setItem(asideKey(who, slot), JSON.stringify(next));
      else store?.removeItem(asideKey(who, slot));
    } catch {
      /* full: for this page only */
    }
    for (const fn of [...asideWatchers]) fn();
  };
  const putAside = (who: string, slot: string, copy: Copy) => {
    if (copy.data === "") return;
    setAside(who, slot, [...aside(who, slot).filter((o) => o.data !== copy.data), { data: copy.data, at: copy.at, kept: now() }]);
  };
  /** What is the save now is no longer an "other". */
  const notAside = (who: string, slot: string, data: string) => {
    const list = aside(who, slot);
    if (list.some((o) => o.data === data)) setAside(who, slot, list.filter((o) => o.data !== data));
  };
  const toldOf = new Set<string>();
  const tell = (what: keyof typeof SAVE_NEWS, who: string, slot: string) => {
    const once = `${what} ${keyFor(who, slot)}`;
    if (toldOf.has(once)) return;
    toldOf.add(once);
    try {
      opts.onNews?.(SAVE_NEWS[what]);
    } catch {
      /* words are only words */
    }
  };

  /**
   * The relays this person says they write to (NIP-65), or none if they have published no list. Asked once, kept
   * ten minutes. Which of them are used, and which of the usual ones beside them, is chosen each time by how well
   * each has been answering (relay-book.ts).
   */
  // Their own relays, by the relay book's rules for a person's list (relay-book.ts, `relaysOf`): waited for while
  // the usual relays answer, kept on the device once known, a miss never kept.
  const ownRelays = (key: string): Promise<string[]> => relaysOf(key, { usual: usual(), mine: true, query, publish, now });

  /** What each slot's relays said last. */
  const looks = new Map<string, Look>();
  /** Look for their account's save in a slot. Rejects never. */
  const look = async (who: string, slot: string): Promise<Look> => {
    const key = keyFor(who, slot);
    const s = signer();
    const nothing = (some = false): Look => ({ there: null, reached: false, some, when: now() });
    const answer = await (async (): Promise<Look> => {
      const d = s?.state === "unlocked" && s.pubkey === who ? await s.find(slot) : null;
      if (!s || !d) return nothing();
      // The newest that is really theirs, of this kind, at that address. The signer checks the rest when it opens it.
      const read = async (events: NostrEvent[]): Promise<Copy | null | undefined> => {
        const newest = events
          .filter((e) => e.kind === SAVE_KIND && e.pubkey === who && e.tags.some((t) => t[0] === "d" && t[1] === d) && verifyEvent(e))
          .sort((a, b) => b.created_at - a.created_at)[0];
        if (!newest) return undefined;
        const opened = await s.open(newest);
        return opened && opened.slot === slot ? { data: opened.data, at: opened.at } : null;
      };
      // A newer one from a slower relay, after the first to answer: known before anything is sent over it.
      const onNewer = (later: { events: NostrEvent[] }) =>
        void read(later.events)
          .catch(() => null)
          .then((copy) => {
            const known = looks.get(key);
            if (copy && known && copy.at > (known.there?.at ?? -Infinity)) looks.set(key, { ...known, there: copy });
          });
      // Their own save, on their own device: looked for until found, and put back where it is missing (relay-book.ts).
      const got = await askOwn({ kinds: [SAVE_KIND], authors: [who], "#d": [d], limit: 4 }, who, { usual: usual(), mine: { kept: null }, query, publish, timeoutMs: 3500, now, onNewer });
      const there = await read(got.events);
      const some = got.events.length > 0 || Object.values(got.relays).includes("eose");
      const reached = got.events.length > 0 || surelyNone(got.relays, now());
      // One there that couldn't be opened just now: not the same as none.
      return there === null ? nothing(some) : { there: there ?? null, reached, some, when: now() };
    })().catch(() => nothing());
    looks.set(key, answer);
    return answer;
  };
  /** The time of the account's copy that what this page is running goes on from, by slot. */
  const from = new Map<string, number | undefined>();
  /** The guest's save this page is going on from, by slot, until it is with the account. */
  const guestTaken = new Map<string, number>();
  /** Every one this page sent, by slot and time: found with their account, it is no news, whatever a relay said of it. */
  const sentHere = new Set<string>();
  /** Whether the account's copy is one from elsewhere that a save here doesn't go on from. */
  const isNews = (key: string, there: Copy | null, base: number | undefined, tried: number | undefined): there is Copy =>
    !!there && there.at > (base ?? -Infinity) && there.at !== tried && !sentHere.has(`${key} ${there.at}`);

  /**
   * Whether what their relays said is enough to send a save on. One that goes on from the account's own copy needs any
   * answer. One that goes on from none (a new game on a new device) needs enough to say there is none: a single relay
   * without it, the rest silent, proves nothing, and this would go over what the account has.
   */
  const enough = (seen: Look | undefined, base: number | undefined): seen is Look => !!seen && (base === undefined ? seen.reached : seen.some);

  /** Slots this page has used, for `others`; and those where another save was chosen, until they are loaded again. */
  const used = new Set<string>();
  const chosen = new Set<string>();

  const load = async (slotIn?: string): Promise<Saved | null> => {
    const slot = cleanSlot(slotIn ?? SAVE_SLOT);
    if (!slot) return null;
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    if (!who) {
      const here = readLocal(null, slot);
      return here && here.data !== "" ? { data: here.data, at: here.at, from: "device" } : null;
    }
    const key = keyFor(who, slot);
    used.add(slot);
    const { there, reached } = await look(who, slot);
    chosen.delete(key);
    // What this device has: theirs, and what a guest kept here before anyone signed in, once.
    const own = readLocal(who, slot);
    const g = readLocal(null, slot);
    const guest = g && g.data !== "" && g.at > (own?.at ?? -Infinity) && g.at > (own?.guest ?? -Infinity) ? g : null;
    const here: Local | null = guest ? { data: guest.data, at: guest.at, mine: true } : own;
    const marks = { ...(own?.sent !== undefined ? { sent: own.sent } : {}), ...(own?.tried !== undefined ? { tried: own.tried } : {}) };
    const taken = guest?.at ?? own?.guest;
    if (guest && own?.mine && own.data !== guest.data) putAside(who, slot, own);

    if (there && (!here || there.at >= here.at)) {
      // An account's newer save is kept here too, so it is there the next time with no relay to ask.
      if (here?.mine && here.data !== there.data) {
        putAside(who, slot, here);
        if (here.data !== "" && there.data !== "") tell("hereKept", who, slot);
      }
      const same = own?.at === there.at ? own.event : undefined;
      writeLocal(who, slot, { data: there.data, at: there.at, agreed: there.at, ...marks, ...(taken !== undefined ? { guest: taken } : {}), ...(same ? { event: same } : {}) });
      notAside(who, slot, there.data);
      from.set(key, there.at);
      guestTaken.delete(key);
      const old = waiting.get(key);
      if (old && !same) drop(old);
      if (same && !old) again(who, slot, same);
      return there.data !== "" ? { data: there.data, at: there.at, from: "account" } : null;
    }
    if (!here) {
      from.set(key, undefined);
      if (!reached) tell("awayNone", who, slot);
      return null;
    }
    // This device's is the newer, or all there is to be had. Where the account has one it doesn't go on from, that is kept.
    let agreed = guest ? undefined : agreedOf(own);
    if (here.mine && isNews(key, there, agreed, own?.tried)) {
      if (there.data !== here.data) {
        putAside(who, slot, there);
        if (here.data !== "" && there.data !== "") tell("otherKept", who, slot);
      }
      agreed = there.at;
      if (!guest) writeLocal(who, slot, { ...here, agreed });
    }
    from.set(key, agreed);
    if (guest) guestTaken.set(key, guest.at);
    // What was signed here and too few relays have goes to them as it is. Only what was never signed (a guest's, or one
    // their sign-in wouldn't sign then) is signed now, and only where their relays have been asked what they hold. One at
    // a time for a slot: a world that loads twice in a moment doesn't have it signed twice. Nor one on its way.
    if (!waiting.has(key) && !taking.has(key)) {
      if (here.event) again(who, slot, here.event);
      else if (here.mine && reached) {
        taking.add(key);
        writeLocal(who, slot, { data: here.data, at: here.at, mine: true, ...(agreed !== undefined ? { agreed } : {}), ...marks, ...(taken !== undefined ? { guest: taken } : {}) });
        void toAccount(here.data, slot, who)
          .catch(() => false)
          .then(() => taking.delete(key));
      }
    }
    if (!reached && here.data !== "") tell("away", who, slot);
    return here.data !== "" ? { data: here.data, at: here.at, from: "device", ...(reached ? {} : { away: true as const }) } : null;
  };
  const taking = new Set<string>();

  // ---- What is signed and waiting to be sent, one for each slot, the newest.
  const waiting = new Map<string, Waiting>();
  /** Whose relays were which when last asked, for a send as they leave. */
  const ownKnown = new Map<string, string[]>();
  /** When a slot last went to relays: kept with the save too, so another tab, or the page opened again, knows. */
  const lastSent = new Map<string, number>();
  const sentAt = (who: string, slot: string): number => {
    const at = Math.max(lastSent.get(keyFor(who, slot)) ?? -Infinity, readLocal(who, slot)?.sent ?? -Infinity);
    // A clock set back since says nothing.
    return at > now() ? -Infinity : at;
  };
  const page = opts.page !== undefined ? opts.page : typeof document !== "undefined" ? document : null;
  const hidden = () => page?.visibilityState === "hidden";
  const onHidden = () => {
    if (hidden()) void flush();
  };
  const onOnline = () => {
    for (const w of [...waiting.values()]) void sendNow(w);
  };
  const flush = async (): Promise<void> => {
    await Promise.all([...waiting.values()].map((w) => sendNow(w, true)));
  };
  let stopLeaving: (() => void) | null = null;
  /** The page is listened to only while something waits. */
  const listen = () => {
    if (waiting.size > 0 && !stopLeaving) {
      page?.addEventListener("visibilitychange", onHidden);
      globalThis.addEventListener?.("online", onOnline);
      const stop = beforeLeaving(flush);
      stopLeaving = () => {
        page?.removeEventListener("visibilitychange", onHidden);
        globalThis.removeEventListener?.("online", onOnline);
        stop();
      };
    } else if (waiting.size === 0) {
      stopLeaving?.();
      stopLeaving = null;
    }
  };
  const drop = (w: Waiting) => {
    clearTimeout(w.timer);
    const key = keyFor(w.who, w.slot);
    if (waiting.get(key) === w) waiting.delete(key);
    listen();
  };
  const wait = (w: Waiting, ms: number) => {
    const key = keyFor(w.who, w.slot);
    const before = waiting.get(key);
    if (before) clearTimeout(before.timer);
    waiting.set(key, w);
    w.timer = setTimeout(() => void sendNow(w), ms);
    (w.timer as { unref?: () => void }).unref?.();
    listen();
  };
  /** One signed before, sent again as it is: when the slot is next due. */
  const again = (who: string, slot: string, event: NostrEvent) => {
    const due = sentAt(who, slot) + SAVE_LIMITS.sendMs - now();
    wait({ who, slot, signed: Promise.resolve(event) }, Math.max(0, Math.min(due, SAVE_LIMITS.sendMs)));
  };
  /**
   * Whether this may go to their relays: they have been asked what they hold, lately, and what they had that this doesn't
   * go on from is set aside here. As they leave there is no time to ask: then the last look counts, however old.
   */
  const mayGo = async (w: Waiting, event: NostrEvent, leaving: boolean): Promise<"yes" | "no" | "behind"> => {
    const key = keyFor(w.who, w.slot);
    let seen = looks.get(key);
    const here = readLocal(w.who, w.slot);
    const base = from.get(key) ?? agreedOf(here);
    // Kept on this device, it can wait for the next visit. With nothing kept here, and their relays never asked, it
    // goes: this is its only chance.
    if (leaving && !enough(seen, base)) return store || seen ? "no" : "yes";
    if (!enough(seen, base) || (!leaving && now() - seen.when > LOOK_FRESH_MS)) {
      const asking = look(w.who, w.slot);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), LOOK_MOST_MS)));
      const got = await Promise.race([asking, late]);
      clearTimeout(timer);
      // Slower than that: it goes when they have answered.
      if (!got) void asking.then((l) => enough(l, base) && waiting.get(key) === w && void sendNow(w));
      if (!got || !enough(got, base)) return "no";
      seen = looks.get(key) ?? got;
    }
    const there = seen.there;
    if (!isNews(key, there, base, here?.tried) || there.at === event.created_at) return "yes";
    if (there.data !== here?.data) {
      putAside(w.who, w.slot, there);
      if (there.data !== "") tell("otherKept", w.who, w.slot);
    }
    from.set(key, there.at);
    // Theirs is the newer by its own time: this one would only be refused. What is saved here next goes on from both.
    if (there.at > event.created_at) return "behind";
    if (here) writeLocal(w.who, w.slot, { ...here, agreed: there.at });
    return "yes";
  };
  /** Send it to their relays. True if one took it; where none did, it waits and is tried again. */
  const sendNow = async (w: Waiting, leaving = false): Promise<boolean> => {
    const key = keyFor(w.who, w.slot);
    clearTimeout(w.timer);
    const before = sentAt(w.who, w.slot);
    const failed = (): false => {
      lastSent.set(key, before);
      if (!waiting.has(key) || waiting.get(key) === w) wait(w, SAVE_LIMITS.sendMs);
      return false;
    };
    const signed = await w.signed;
    if (!signed) {
      drop(w);
      return false;
    }
    lastSent.set(key, now());
    const may = await mayGo(w, signed, leaving);
    // A newer one came while their relays were asked: that is the one to send.
    const newer = waiting.get(key);
    if (newer && newer !== w) {
      lastSent.set(key, before);
      return sendNow(newer, leaving);
    }
    // Sent meanwhile as they left, or put away by a load that found a newer.
    if (!newer) return readLocal(w.who, w.slot)?.mine !== true;
    if (may === "no") return failed();
    drop(w);
    sentHere.add(`${key} ${signed.created_at}`);
    if (may === "behind") {
      lastSent.set(key, before);
      return false;
    }
    const trying = readLocal(w.who, w.slot);
    if (trying) writeLocal(w.who, w.slot, { ...trying, tried: signed.created_at });
    // On the way out their relays are the ones known from the last send: a page that is closing has no time to ask, and
    // what is sent on a connection still open gets out with it.
    const own = (leaving && ownKnown.get(w.who)) || (await ownRelays(w.who));
    ownKnown.set(w.who, own);
    const sent = await sendWell(signed, { own, usual: usual(), publish, query, now }).catch(() => null);
    if (!sent || sent.took === 0) return failed();
    from.set(key, Math.max(from.get(key) ?? -Infinity, signed.created_at));
    const here = readLocal(w.who, w.slot);
    if (here) {
      const { mine, event, ...rest } = here;
      const isIt = here.at === signed.created_at;
      writeLocal(w.who, w.slot, {
        ...rest,
        sent: now(),
        agreed: Math.max(here.agreed ?? -Infinity, signed.created_at),
        ...(!isIt && mine ? { mine } : {}),
        // Kept signed until enough relays have it: sent again, as it is, when the world is next opened.
        ...(event && (!isIt || sent.took < RELAY_PICK.took) ? { event } : {}),
      });
    }
    return true;
  };

  /**
   * Have their signer sign this, at once, so that nothing but sending is left to do as they leave; and send it to
   * their relays, now or when the slot is next due. "sent" if a relay took it. This device's copy is given the
   * signer's time, and the signed one.
   */
  const toAccount = async (data: string, slot: string, who: string, atOnce = false): Promise<"sent" | "waits" | false> => {
    const s = signer();
    if (!s || s.state !== "unlocked" || s.pubkey !== who) return false;
    const signed = s.save(slot, data).then(
      (event) => {
        // The signer's own time is the save's: this device's copy is given it, so the two compare as one. Not where
        // something newer has been saved here since.
        const here = readLocal(who, slot);
        if (event && here?.data === data) writeLocal(who, slot, { ...here, at: event.created_at, event });
        return event;
      },
      () => null,
    );
    const w: Waiting = { who, slot, signed };
    const due = sentAt(who, slot) + SAVE_LIMITS.sendMs - now();
    // Held as waiting from the start: a page left while it is being signed still sends it.
    wait(w, Math.max(0, Math.min(due, SAVE_LIMITS.sendMs)));
    if (atOnce || hidden() || due <= 0) return (await sendNow(w, hidden())) ? "sent" : false;
    if (await signed) return "waits";
    drop(w);
    return false;
  };

  const save = async (data: string, slotIn?: string, how: SaveHow = {}): Promise<SaveResult> => {
    const slot = cleanSlot(slotIn ?? SAVE_SLOT);
    if (!slot || !fitsInSave(data)) return { kept: "nowhere", said: "That is too much to save, or not a slot's name." };
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    const at = Math.floor(now() / 1000);
    if (who) used.add(slot);
    const key = keyFor(who, slot);
    if (chosen.has(key)) return { kept: "device", said: "You chose another save. Open the world again to go on from it." };
    const had = who ? readLocal(who, slot) : null;
    // The very save their account has already: signed again, it would only pass for something newer than it is.
    if (had && !had.mine && had.data === data && had.agreed === had.at && (!from.has(key) || from.get(key) === had.at)) return { kept: "account", said: "Saved to your account." };
    const agreed = from.has(key) ? from.get(key) : agreedOf(had);
    const guest = guestTaken.get(key) ?? had?.guest;
    // This device first, at once: whatever happens next, it isn't lost to a closed tab.
    const here = writeLocal(who, slot, {
      data,
      at,
      ...(who
        ? {
            mine: true as const,
            ...(agreed !== undefined ? { agreed } : {}),
            ...(guest !== undefined ? { guest } : {}),
            ...(had?.sent !== undefined ? { sent: had.sent } : {}),
            ...(had?.tried !== undefined ? { tried: had.tried } : {}),
          }
        : {}),
    });
    if (!s || !who) return here ? { kept: "device", said: "Saved on this device. Sign in to keep it with your account." } : { kept: "nowhere", said: "This browser wouldn't keep it." };
    const went = await toAccount(data, slot, who, how.now === true).catch(() => false as const);
    if (went === "sent") return { kept: "account", said: "Saved to your account." };
    if (went === "waits") return { kept: "device", later: true, said: "Saved. It reaches your account in a few minutes, or as you leave." };
    return here ? { kept: "device", said: "Saved on this device. It didn't reach your account this time." } : { kept: "nowhere", said: "That wasn't saved." };
  };

  const others = (): OtherSave[] => {
    if (!used.size) return [];
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    if (!who) return [];
    return [...used].flatMap((slot) => aside(who, slot).map(({ data, at }) => ({ slot, data, at }))).sort((a, b) => b.at - a.at);
  };
  const useOther = async (slot: string, at: number): Promise<SaveResult> => {
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    const other = who ? aside(who, slot).find((o) => o.at === at) : undefined;
    if (!who || !other) return { kept: "nowhere", said: "That save isn't here any more." };
    const now_ = readLocal(who, slot);
    if (now_ && now_.data !== other.data) putAside(who, slot, now_);
    const result = await save(other.data, slot, { now: true });
    if (result.kept !== "nowhere") {
      notAside(who, slot, other.data);
      chosen.add(keyFor(who, slot));
    }
    return result;
  };
  const onOthers = (fn: () => void) => {
    asideWatchers.add(fn);
    return () => void asideWatchers.delete(fn);
  };

  const looked = (slotIn?: string) => {
    const who = signer()?.pubkey;
    const slot = cleanSlot(slotIn ?? SAVE_SLOT);
    const seen = who && slot ? looks.get(keyFor(who, slot)) : undefined;
    return !seen ? null : !seen.reached ? "unreached" : seen.there ? "found" : "none";
  };

  return { load, save, flush, looked, clear: (slot) => save("", slot, { now: true }), others, useOther, onOthers };
}
