/**
 * The larger half of relay-room.ts, a file of its own that comes when BitRelay first asks for it: handing a person's records
 * to the sign-in address one at a time, reading what comes back, and finishing what an earlier visit left.
 *
 * The two halves import each other, and where all is one file (the engines' script) this one runs first: it uses nothing of
 * relay-room.ts before a function here is called.
 */
import { BITRELAY, cleanRelayUrl, isHex64, publishEvent, queryRelays, RELAY_PICK, SAVE_KIND, verifyEvent, WRAP_KIND, DEFAULT_RELAYS, type NostrEvent, type RelayPublished } from "@nswp/core";
import { relaysOf, surelyNone } from "./relay-book.js";
import { DAY_MS, deviceStore, HAND_OVER_MS, type HandedSaves, type MayGo, ownRoomFull, paid, pause, type RoomOptions, savesOwed, settles, type Store } from "./relay-room.js";
import type { WorldSigner } from "./signer.js";

/** BitRelay's ask for a sign-in, until it has been heard in its own words (`HandedOver.words`). */
const ASKED = "rejected: auth-required: sign in as the author";
const FULL = "rejected: restricted: your storage on BitRelay is full";
const NO_MORE_TODAY = "rejected: rate-limited: no more records today on BitRelay; more after 00:00 UTC";
/** One record is handed over this often at most. The sign-in address refuses a fourth, in the word it has for the day's end too. */
const SAME_MOST = 3;
/** How many records' answers are remembered. */
const REMEMBERED = 200;

interface HandedOver {
  /** Whose records BitRelay has asked a sign-in for, in this visit. */
  asked: string | null;
  /**
   * What it said then, whole. It is still its answer where a record couldn't be handed over: a page may read more in it
   * than "auth-required:" (the Forge reads "allowance").
   */
  words: string;
  /** Who has no larger room there: not asked again until they sign in afresh. */
  unclaimed: string | null;
  /** Whose records go no more today, and until when (ms). */
  spent: { who: string; until: number } | null;
  /** Records handed over: how often, and what was last heard of each. */
  records: Map<string, { times: number; said: string }>;
  /** The record before this one, once it has been answered or given up on. */
  last: Promise<unknown>;
  /** Whose saves of an earlier visit have been looked after in this one. */
  finished: string | null;
  /** The list a page gave before this one (`handOverSaves`), once it is through. */
  given: Promise<unknown>;
}
/** One row for each signer, whoever sends: saves and a page's own records take turns in it. */
const handing = new WeakMap<WorldSigner, HandedOver>();
const handedBy = (signer: WorldSigner): HandedOver => {
  let mine = handing.get(signer);
  if (!mine) {
    const made: HandedOver = { asked: null, words: ASKED, unclaimed: null, spent: null, records: new Map(), last: Promise.resolve(), finished: null, given: Promise.resolve() };
    handing.set(signer, (mine = made));
    // Signed out, or someone else: what was learned was theirs.
    signer.onChange(() => {
      if (made.asked !== signer.pubkey) made.asked = null;
      if (made.unclaimed !== signer.pubkey) made.unclaimed = null;
      if (made.spent?.who !== signer.pubkey) made.spent = null;
    });
  }
  return mine;
};

// ---- Those that were handed over and got no clear answer: tried last, so that a few of them hold up none behind them.
const TRIED_KEY = "nswp:bitrelay-tried";
/** Last after so many times: once can be the network. The most that are remembered, the latest; and for how long. */
const TRIED = { times: 2, most: 100, forMs: 30 * 24 * 3600 * 1000 } as const;
const readTried = (store: Store | null): Record<string, [times: number, at: number]> => {
  try {
    const kept = JSON.parse(store?.getItem(TRIED_KEY) ?? "null") as unknown;
    return Object.fromEntries(Object.entries(kept && typeof kept === "object" ? kept : {}).filter((e): e is [string, [number, number]] => isHex64(e[0]) && Array.isArray(e[1]) && Number.isFinite(e[1][0]) && Number.isFinite(e[1][1])));
  } catch {
    return {};
  }
};
const noteTried = (store: Store | null, id: string, vainly: boolean): void => {
  const all = readTried(store);
  if (!store || (!vainly && !all[id])) return;
  if (vainly) all[id] = [(all[id]?.[0] ?? 0) + 1, Date.now()];
  else delete all[id];
  const left = Object.entries(all)
    .filter(([, t]) => Date.now() - t[1] < TRIED.forMs)
    .sort((a, b) => b[1][1] - a[1][1])
    .slice(0, TRIED.most);
  try {
    if (left.length) store.setItem(TRIED_KEY, JSON.stringify(Object.fromEntries(left)));
    else store.removeItem(TRIED_KEY);
  } catch {
    /* no room to note it in */
  }
};
/** In the order given, but those tried in vain last, the least tried of them first. */
const triedLast = (store: Store | null, ids: readonly string[]): string[] => {
  const all = readTried(store);
  const times = (id: string) => ((all[id]?.[0] ?? 0) < TRIED.times ? 0 : all[id]![0]);
  return [...ids].sort((a, b) => times(a) - times(b));
};

/** So many saves are fetched at once, from so many relays first: one can be 45 KB. */
const FETCH = { saves: 6, relays: 4, most: 12, ms: 8000 } as const;

interface Asks {
  query: typeof queryRelays;
  usual: () => string[];
}
/** Where a person's saves are looked for, beside BitRelay: their own relays, then the usual ones. */
const savesFrom = async (who: string, publish: typeof publishEvent, o: Asks): Promise<string[]> => {
  const own = await relaysOf(who, { usual: o.usual(), mine: true, query: o.query, publish }).catch(() => []);
  return [...new Set([...own, ...o.usual()].map((r) => cleanRelayUrl(r)).filter((r): r is string => !!r && r !== BITRELAY))].slice(0, FETCH.most);
};
/** These saves of theirs, as far as those relays have them, and what each relay said. */
const fetchSaves = async (ids: readonly string[], from: readonly string[], who: string, query: typeof queryRelays, goOn: () => boolean): Promise<{ found: Map<string, NostrEvent>; said: Record<string, string> }> => {
  const found = new Map<string, NostrEvent>();
  const said: Record<string, string> = {};
  for (const urls of [from.slice(0, FETCH.relays), from.slice(FETCH.relays)]) {
    const left = ids.filter((id) => !found.has(id));
    if (!left.length || !urls.length || !goOn()) continue;
    const got: Awaited<ReturnType<typeof queryRelays>> | null = await query(urls, { ids: left, authors: [who], kinds: [SAVE_KIND], limit: left.length }, FETCH.ms).catch(() => null);
    for (const e of got?.events ?? []) if (left.includes(e.id) && e.pubkey === who && e.kind === SAVE_KIND && verifyEvent(e)) found.set(e.id, e);
    Object.assign(said, got?.relays);
  }
  return { found, said };
};
/** So long after "not ours" until it counts: the page may only then hear that someone else is signed in. */
const SWITCH_MS = 1000;
/**
 * One save of an earlier time, in the same line as what the person saves now, and holding that up no longer than another
 * would. `may` is asked as its turn comes. `elsewhere`: handed over meanwhile, by a page that read it: its answer comes there.
 * `not-now` also where someone else is signed in by the time of a no: that says nothing of this save.
 */
const handOne = (s: WorldSigner, mine: HandedOver, event: NostrEvent, may: () => boolean | Promise<boolean>, store: Store | null): Promise<RelayPublished | "elsewhere" | "not-now" | null> => {
  const turn = mine.last.then(async () => {
    if (!(await may())) return "not-now" as const;
    if (mine.records.has(event.id)) return "elsewhere" as const;
    const now = { times: 1, said: mine.words };
    mine.records.set(event.id, now);
    const answer = await s.relayPublish(event).catch(() => null);
    if (answer?.ok) now.said = "ok";
    // "Not ours" is also what is said where someone else was signed in by then, and the page can hear of that a moment later.
    if (answer?.why === "not-ours") await pause(SWITCH_MS);
    if (!answer?.ok && s.pubkey !== event.pubkey) return mine.records.delete(event.id), "not-now" as const;
    // BitRelay full or busy as a whole is no fault of this one's.
    if (!answer?.said?.startsWith("restricted:") && unclear(answer)) noteTried(store, event.id, true);
    else if (answer?.ok || answer?.why === "not-ours" || settles(`rejected: ${answer?.said}`)) noteTried(store, event.id, false);
    return answer;
  });
  mine.last = Promise.race([turn, pause(HAND_OVER_MS)]);
  return turn;
};
/** No answer, or one that says neither yes, nor a no that holds, nor when: it may be the record, or the way there. */
const unclear = (a: RelayPublished | null): boolean => !a || (!a.ok && (a.why === "offline" || ((!a.why || (a.why === "full" && !!a.said)) && !settles(`rejected: ${a.said}`) && !/^rate-limited:|\btoday\b/i.test(a.said ?? ""))));
const noMoreToday = (s: WorldSigner, mine: HandedOver, who: string) => void (s.pubkey === who && (mine.spent = { who, until: (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS }));

/** Hand over what BitRelay still lacks of an earlier visit's saves. Ends by itself where asking more would be in vain today. */
export async function finishSaves(s: WorldSigner, publish: typeof publishEvent, o: { query: typeof queryRelays; usual: () => string[]; store: Store | null }): Promise<void> {
  const who = s.pubkey;
  if (!who || !s.canRelayPublish) return;
  const mine = handedBy(s);
  if (mine.finished === who) return;
  mine.finished = who;
  const goOn = () => s.pubkey === who && s.canRelayPublish && mine.unclaimed !== who && !(mine.spent?.who === who && Date.now() < mine.spent.until);
  // What this visit sent has its own answer coming.
  const ids = triedLast(o.store, [...savesOwed(who, o.store)].filter((id) => !mine.records.has(id)));
  if (!ids.length || !goOn()) return;
  const from = await savesFrom(who, publish, o);
  let unreached = 0;
  for (let i = 0; i < ids.length && from.length; i += FETCH.saves) {
    const some = ids.slice(i, i + FETCH.saves);
    const { found, said } = await fetchSaves(some, from, who, o.query, goOn);
    for (const id of some) {
      if (!goOn()) return;
      const event = found.get(id);
      if (!event) {
        // A newer one stands in its place, or no relay ever had it: then the page that made it sends it again itself.
        if (surelyNone(said, Date.now())) paid(o.store, who, id);
        continue;
      }
      const answer = await handOne(s, mine, event, goOn, o.store);
      if (!answer || answer === "not-now") return;
      if (answer === "elsewhere") continue;
      // "full" is BitRelay as a whole where its words say so.
      if (answer.ok || (answer.why === "full" && (!answer.said || ownRoomFull(answer.said))) || answer.why === "not-ours") paid(o.store, who, id);
      else if (answer.why === "unclaimed") return void (s.pubkey === who && (mine.unclaimed = who));
      else if (answer.why === "limited") return noMoreToday(s, mine, who);
      // Another time, then: too many this hour, or BitRelay can't be reached, or is full or busy itself.
      else if (answer.said?.startsWith("rate-limited:")) return;
      else if (answer.why !== "offline" && answer.said && settles(`rejected: ${answer.said}`)) paid(o.store, who, id);
      else if (++unreached > 1) return;
    }
  }
}

/** So long until a page that said "not now" is asked again. */
const NOT_NOW_MS = 5000;
/** So many go at most for one list, unless the page says otherwise: each takes from what the person may save today. */
const OLDER_MOST = 40;

/** See `handOverSaves` in relay-room.ts, which a page calls. */
export function handOverSaves(signer: WorldSigner, ids: readonly string[], o: { may?: (id: string) => MayGo | Promise<MayGo>; most?: number; publish?: typeof publishEvent } & RoomOptions = {}): Promise<HandedSaves> {
  const who = signer.pubkey;
  const mine = handedBy(signer);
  const store = o.storage !== undefined ? o.storage : deviceStore();
  const run = mine.given.then(() => giveSaves(signer, who, triedLast(store, [...new Set(ids)].filter(isHex64)), { store, may: o.may ?? (() => true), most: o.most ?? OLDER_MOST, publish: sendWithRoom(() => signer, o.publish ?? publishEvent), query: o.query ?? queryRelays, usual: o.usual ?? (() => DEFAULT_RELAYS) }));
  mine.given = run.catch(() => {});
  return run;
}

async function giveSaves(s: WorldSigner, who: string | null, ids: string[], o: Asks & { may: (id: string) => MayGo | Promise<MayGo>; most: number; publish: typeof publishEvent; store: Store | null }): Promise<HandedSaves> {
  const mine = handedBy(s);
  const left = new Set(ids);
  const gone: string[] = [];
  let done = 0;
  let sent = 0;
  /** So many in a row got no clear answer: one can be the record's own fault, a second is likelier the way there. */
  let vain = 0;
  const end = (why?: HandedSaves["why"] | null): HandedSaves => ({ done, left: [...left], gone, ...(why ? { why } : {}) });
  const has = (id: string) => void (left.delete(id) && done++);
  const never = (id: string) => void (left.delete(id) && gone.push(id));
  const stop = (): HandedSaves["why"] | null => (!who || s.pubkey !== who ? "signed-out" : !s.canRelayPublish || mine.unclaimed === who ? "unclaimed" : mine.spent?.who === who && Date.now() < mine.spent.until ? "today" : null);
  /** What the page says of it now. Where it can't tell, not now. */
  const mayGo = async (id: string): Promise<MayGo> => {
    try {
      return await o.may(id);
    } catch {
      return false;
    }
  };
  /** Once the page lets it go: whether it is to go at all. */
  const letGo = async (id: string): Promise<boolean> => {
    while (!stop()) {
      const may = await mayGo(id);
      // Theirs to leave out: neither owed nor gone.
      if (may === "never") left.delete(id);
      if (may) return may === true;
      await pause(NOT_NOW_MS);
    }
    return false;
  };
  if (!who || !ids.length || stop()) return end(ids.length ? stop() : null);
  let from: string[] | null = null;
  for (let i = 0; i < ids.length; i += FETCH.saves) {
    const some: string[] = [];
    for (const id of ids.slice(i, i + FETCH.saves)) if (await letGo(id)) some.push(id);
    if (stop()) return end(stop());
    if (!some.length) continue;
    const there = await o.query([BITRELAY], { ids: some, authors: [who], kinds: [SAVE_KIND], limit: some.length }, FETCH.ms).catch(() => null);
    for (const e of there?.events ?? []) if (some.includes(e.id)) has(e.id);
    if (some.every((id) => !left.has(id))) continue;
    // Silent, it may have them all: nothing goes that it could have already.
    if (there?.relays[BITRELAY] !== "eose") return end("offline");
    from ??= await savesFrom(who, o.publish, o);
    const { found, said } = await fetchSaves(some.filter((id) => left.has(id)), from, who, o.query, () => !stop());
    if (stop()) return end(stop());
    if (!Object.values(said).includes("eose") && !found.size) return end("offline");
    for (const id of some) {
      const event = found.get(id);
      if (!left.has(id)) continue;
      if (!event) {
        if (surelyNone(said, Date.now())) never(id);
        continue;
      }
      if (sent >= o.most) return end();
      let answer: Awaited<ReturnType<typeof handOne>> = "not-now";
      // Asked once more as its turn comes: they may have begun to play, or deleted it, while another was on its way.
      while (answer === "not-now" && (await letGo(id))) answer = await handOne(s, mine, event, async () => (await mayGo(id)) === true && !stop(), o.store);
      if (answer === "not-now") {
        if (stop()) return end(stop());
        continue;
      }
      if (answer === "elsewhere") {
        if (mine.records.get(id)?.said === "ok") has(id);
        continue;
      }
      sent++;
      const words = answer?.said ?? "";
      if (!unclear(answer)) vain = 0;
      if (answer?.ok) has(id);
      else if (answer?.why === "not-ours") never(id);
      else if (ownRoomFull(words) || (answer?.why === "full" && !words)) return end("full");
      else if (answer?.why === "limited" || /\b(today|daily)\b/i.test(words)) return noMoreToday(s, mine, who), end("today");
      else if (/^(blocked|invalid):/.test(words)) never(id);
      else if (answer?.why === "unclaimed") return s.pubkey === who && (mine.unclaimed = who), end("unclaimed");
      else if (words.startsWith("rate-limited:")) return end("hour");
      // It couldn't reach BitRelay, which may be full or busy itself, or said nothing: another time.
      else if (stop() || ++vain > 1) return end(stop() ?? "offline");
    }
  }
  return end();
}

/** `publishEvent`, with BitRelay's room for the person signed in: see `publishWithRoom` in relay-room.ts, which a page calls. */
export function sendWithRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent): typeof publishEvent {
  return async (relays, event, timeoutMs, o = {}) => {
    const url = relays.find((r) => cleanRelayUrl(r) === BITRELAY);
    const s = signer();
    if (!url || !s?.canRelayPublish || s.pubkey !== event.pubkey || event.kind === WRAP_KIND) return publish(relays, event, timeoutMs, o);
    const mine = handedBy(s);
    if (mine.unclaimed === event.pubkey) return publish(relays, event, timeoutMs, o);

    const spent = () => mine.spent?.who === event.pubkey && Date.now() < mine.spent.until;

    /** What BitRelay says once the sign-in address has sent it. `late` is told an answer that came after the wait. */
    const handOver = (late: (said: string) => void): Promise<string> => {
      const read = async (answer: Awaited<ReturnType<WorldSigner["relayPublish"]>>): Promise<string> => {
        if (!answer) return mine.words;
        if (answer.ok) return "ok";
        if (answer.why === "full") return /^restricted: .*\bfull\b/i.test(answer.said ?? "") ? `rejected: ${answer.said}` : FULL;
        if (answer.said) return `rejected: ${answer.said}`;
        if (answer.why === "limited") {
          if (s.pubkey === event.pubkey) mine.spent = { who: event.pubkey, until: (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS };
          return NO_MORE_TODAY;
        }
        if (answer.why === "unclaimed" && s.pubkey === event.pubkey) mine.unclaimed = event.pubkey;
        // It couldn't reach BitRelay: this page may. One more try, and whatever that says is the answer.
        if (answer.why === "offline") return (await publish([url], event, timeoutMs)).relays[url] ?? "timeout";
        return mine.words;
      };
      const turn = mine.last.then(async () => {
        if (s.pubkey !== event.pubkey || mine.unclaimed === event.pubkey) return mine.words;
        const before = mine.records.get(event.id) ?? { times: 0, said: mine.words };
        if (before.said === "ok" || before.times >= SAME_MOST) return before.said;
        if (spent()) return NO_MORE_TODAY;
        const now = { times: before.times + 1, said: before.said };
        mine.records.delete(event.id);
        mine.records.set(event.id, now);
        if (mine.records.size > REMEMBERED) mine.records.delete(mine.records.keys().next().value!);
        const answer = s.relayPublish(event).then(read).catch(() => mine.words).then((said) => (now.said = said));
        const soon = await Promise.race([answer, pause(HAND_OVER_MS)]);
        if (soon !== null) return soon;
        // A late no counts as well: a page makes room at "full". Not where nothing was learned.
        void answer.then((said) => said !== mine.words && said !== "timeout" && late(said));
        return mine.words;
      });
      mine.last = turn;
      return turn;
    };
    const tellLate = (said: string) => o.onLate?.({ [url]: said });
    /** The others' answers, and BitRelay's where it comes in time: only half a second is given it once another has the record. */
    const together = async (others: Record<string, string>, handed: Promise<string>): Promise<{ relays: Record<string, string> }> => {
      const said = await (Object.values(others).includes("ok") ? Promise.race([handed, pause(RELAY_PICK.oneMoreMs)]) : handed);
      if (said !== null) return { relays: { ...others, [url]: said } };
      void handed.then(tellLate);
      return { relays: others };
    };

    // With no more to go today, BitRelay is asked by the page again: it may still have the room anyone gets.
    if (mine.asked === event.pubkey && !spent()) {
      const handed = handOver(tellLate);
      const rest = relays.filter((r) => r !== url);
      return together(rest.length ? (await publish(rest, event, timeoutMs, o)).relays : {}, handed);
    }
    const wants = (said: string | undefined): boolean => {
      if (!said?.startsWith("rejected: auth-required:")) return false;
      mine.words = said;
      if (s.pubkey === event.pubkey) mine.asked = event.pubkey;
      return true;
    };
    const sent = await publish(relays, event, timeoutMs, {
      ...o,
      onLate: (late) => (wants(late[url]) ? void handOver(tellLate).then(tellLate) : o.onLate?.(late)),
    });
    if (!wants(sent.relays[url])) return sent;
    const { [url]: _refused, ...others } = sent.relays;
    return together(others, handOver(tellLate));
  };
}
