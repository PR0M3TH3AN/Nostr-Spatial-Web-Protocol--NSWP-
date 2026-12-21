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
 */
import { cleanSlot, DEFAULT_RELAYS, fitsInSave, publishEvent, queryRelays, SAVE_KIND, SAVE_LIMITS, SAVE_SLOT, verifyEvent, type NostrEvent } from "@nswp/core";
import { beforeLeaving } from "./leaving.js";
import { askOwn, relaysOf, sendWell } from "./relay-book.js";
import type { WorldSigner } from "./signer.js";

export interface Saved {
  data: string;
  /** When it was saved, in seconds. */
  at: number;
  /** Where this copy came from: their account, or this device alone. */
  from: "account" | "device";
}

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
  /** For tests: where the device's copy is kept, the clock, and how relays are asked. */
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now?: () => number;
  query?: typeof queryRelays;
  publish?: typeof publishEvent;
  /** For tests: the page whose hiding sends what is waiting, and whether it is hidden. */
  page?: (Pick<EventTarget, "addEventListener" | "removeEventListener"> & { readonly visibilityState?: string }) | null;
}

/** `sent`: when this slot last went to relays from this device, in milliseconds. */
type Local = { data: string; at: number; sent?: number };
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
  const publish = opts.publish ?? publishEvent;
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
  /** A device's copy is kept apart for each person who has signed in on it, and for a guest. */
  const keyFor = (who: string | null, slot: string) => `nswp:save:${who ?? "guest"}:${slot}`;
  const readLocal = (who: string | null, slot: string): Local | null => {
    try {
      const kept = JSON.parse(store?.getItem(keyFor(who, slot)) ?? "null") as Partial<Local> | null;
      return kept && typeof kept.data === "string" && typeof kept.at === "number" ? { data: kept.data, at: kept.at, ...(typeof kept.sent === "number" ? { sent: kept.sent } : {}) } : null;
    } catch {
      return null;
    }
  };
  const writeLocal = (who: string | null, slot: string, kept: Local): boolean => {
    try {
      if (!store) return false;
      const sent = kept.sent ?? readLocal(who, slot)?.sent;
      store.setItem(keyFor(who, slot), JSON.stringify({ data: kept.data, at: kept.at, ...(sent !== undefined ? { sent } : {}) }));
      return true;
    } catch {
      return false;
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

  /** Their account's save in a slot, opened, or null: they aren't signed in here, there is none, or it isn't this world's. */
  const fromAccount = async (slot: string): Promise<Local | null> => {
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    if (!s || !who) return null;
    const d = await s.find(slot);
    if (!d) return null;
    // Their own save, on their own device: looked for until found, and put back where it is missing (relay-book.ts).
    const got = await askOwn({ kinds: [SAVE_KIND], authors: [who], "#d": [d], limit: 4 }, who, { usual: usual(), mine: { kept: null }, query, publish, timeoutMs: 3500, now }).catch(() => null);
    // The newest that is really theirs, of this kind, at that address. The signer checks the rest when it opens it.
    const newest = (got?.events ?? [])
      .filter((e: NostrEvent) => e.kind === SAVE_KIND && e.pubkey === who && e.tags.some((t) => t[0] === "d" && t[1] === d) && verifyEvent(e))
      .sort((a: NostrEvent, b: NostrEvent) => b.created_at - a.created_at)[0];
    if (!newest) return null;
    const opened = await s.open(newest);
    return opened && opened.slot === slot ? { data: opened.data, at: opened.at } : null;
  };

  const load = async (slotIn?: string): Promise<Saved | null> => {
    const slot = cleanSlot(slotIn ?? SAVE_SLOT);
    if (!slot) return null;
    const s = signer();
    const who = s?.state === "unlocked" ? s.pubkey : null;
    // What this device has: theirs, and what a guest kept here before anyone signed in.
    const here = [readLocal(who, slot), who ? readLocal(null, slot) : null].filter((x): x is Local => !!x).sort((a, b) => b.at - a.at)[0] ?? null;
    const there = who ? await fromAccount(slot).catch(() => null) : null;
    const newest = there && (!here || there.at >= here.at) ? { ...there, from: "account" as const } : here ? { ...here, from: "device" as const } : null;
    // An account's newer save is kept here too, so it is there the next time with no relay to ask.
    if (newest?.from === "account") writeLocal(who, slot, { data: newest.data, at: newest.at });
    // And this device's newer one is taken up by their account: what they did as a guest, or while a relay was
    // out of reach, follows them without the world having to save again. Not waited for.
    // One at a time for a slot: a world that loads twice in a moment doesn't have it signed twice. Nor one on its way.
    if (who && newest?.from === "device" && !taking.has(slot) && !waiting.has(keyFor(who, slot))) {
      taking.add(slot);
      void toAccount(newest.data, slot, who)
        .catch(() => false)
        .then(() => taking.delete(slot));
    }
    return newest && newest.data !== "" ? { data: newest.data, at: newest.at, from: newest.from } : null;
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
  const flush = async (): Promise<void> => {
    await Promise.all([...waiting.values()].map((w) => sendNow(w, true)));
  };
  let stopLeaving: (() => void) | null = null;
  /** The page is listened to only while something waits. */
  const listen = () => {
    if (waiting.size > 0 && !stopLeaving) {
      page?.addEventListener("visibilitychange", onHidden);
      const stop = beforeLeaving(flush);
      stopLeaving = () => {
        page?.removeEventListener("visibilitychange", onHidden);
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
  /** Send it to their relays. True if one took it; where none did, it waits and is tried again. */
  const sendNow = async (w: Waiting, leaving = false): Promise<boolean> => {
    const key = keyFor(w.who, w.slot);
    drop(w);
    const signed = await w.signed;
    if (!signed) return false;
    const before = sentAt(w.who, w.slot);
    lastSent.set(key, now());
    // On the way out their relays are the ones known from the last send: a page that is closing has no time to ask, and
    // what is sent on a connection still open gets out with it.
    const own = (leaving && ownKnown.get(w.who)) || (await ownRelays(w.who));
    ownKnown.set(w.who, own);
    const sent = await sendWell(signed, { own, usual: usual(), publish, query, now }).catch(() => null);
    if (sent && sent.took > 0) {
      const here = readLocal(w.who, w.slot);
      if (here) writeLocal(w.who, w.slot, { ...here, sent: now() });
      return true;
    }
    lastSent.set(key, before);
    if (!waiting.has(key)) wait(w, SAVE_LIMITS.sendMs);
    return false;
  };

  /**
   * Have their signer sign this, at once, so that nothing but sending is left to do as they leave; and send it to
   * their relays, now or when the slot is next due. "sent" if a relay took it. This device's copy is given the
   * signer's time.
   */
  const toAccount = async (data: string, slot: string, who: string, atOnce = false): Promise<"sent" | "waits" | false> => {
    const s = signer();
    if (!s || s.state !== "unlocked" || s.pubkey !== who) return false;
    const signed = s.save(slot, data).then(
      (event) => {
        // The signer's own time is the save's: this device's copy is given it, so the two compare as one. Not where
        // something newer has been saved here since.
        const here = readLocal(who, slot);
        if (event && (!here || here.data === data)) writeLocal(who, slot, { data, at: event.created_at });
        return event;
      },
      () => null,
    );
    const w: Waiting = { who, slot, signed };
    const due = sentAt(who, slot) + SAVE_LIMITS.sendMs - now();
    // Held as waiting from the start: a page left while it is being signed still sends it.
    wait(w, Math.max(0, Math.min(due, SAVE_LIMITS.sendMs)));
    if (atOnce || hidden() || due <= 0) return (await sendNow(w)) ? "sent" : false;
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
    // This device first, at once: whatever happens next, it isn't lost to a closed tab.
    const here = writeLocal(who, slot, { data, at });
    if (!s || !who) return here ? { kept: "device", said: "Saved on this device. Sign in to keep it with your account." } : { kept: "nowhere", said: "This browser wouldn't keep it." };
    const went = await toAccount(data, slot, who, how.now === true).catch(() => false as const);
    if (went === "sent") return { kept: "account", said: "Saved to your account." };
    if (went === "waits") return { kept: "device", later: true, said: "Saved. It reaches your account in a few minutes, or as you leave." };
    return here ? { kept: "device", said: "Saved on this device. It didn't reach your account this time." } : { kept: "nowhere", said: "That wasn't saved." };
  };

  return { load, save, flush, clear: (slot) => save("", slot, { now: true }) };
}
