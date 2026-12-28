/**
 * A deliberately small NIP-01 relay client: one REQ per relay, collect until
 * EOSE or timeout, verify every signature locally (spec §5.6). Works in
 * browsers and Node 22+ (global WebSocket).
 */
import { verifyEvent, type NostrEvent } from "./event.js";

export interface Filter {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
  [tag: `#${string}`]: string[] | undefined;
}

/**
 * BitRelay, the first of the usual relays (the owner, 2026-12-21). It keeps records and refuses everything live
 * (kinds 20000 to 29999: a room's handshake, a terminal's, an agent's state), and has a daily allowance for each key.
 * So it is always one relay more and never one instead of another (`pickRelays`), and never in a list for live kinds.
 */
export const BITRELAY = "wss://relay.bitblocks.network";

/**
 * Four relays that also pass live kinds on. Checked 2026-11-17: these accepted WebSocket connections and the
 * reference announcements. relay.damus.io refused WebSocket upgrades from our test network.
 */
export const LIVE_RELAYS: readonly string[] = ["wss://nos.lol", "wss://relay.primal.net", "wss://relay.snort.social", "wss://nostr.mom"];

/** The usual relays: where records are looked for and sent, for a world and a person that name none of their own. */
export const DEFAULT_RELAYS = [BITRELAY, ...LIVE_RELAYS];

/**
 * Where a room's handshake happens (protocol/06-rooms.md, "Finding each other"): eight relays, `LIVE_RELAYS` and
 * four more, each run by someone else, so two visitors who each reach most of them share several. The owner,
 * 2026-11-25: two of his computers met in the Grove's room on one relay only, one of them reaching nothing else.
 * The four were chosen on 2026-11-25 by the relay monitors' reports (NIP-66), each one's own document (NIP-11: no
 * sign-in, payment or proof of work asked) and an answer from here; all run strfry, which passes room handshakes on.
 * That they carry them is untried until rooms use them. A world that names its own relays uses those instead, but for
 * BitRelay (`liveRelays`).
 */
export const ROOM_RELAYS: readonly string[] = [...LIVE_RELAYS, "wss://offchain.pub", "wss://relay.nostr.net", "wss://nostr.bitcoiner.social", "wss://nostr.oxtr.dev"];

/** The relays someone named, for a live kind: without BitRelay, which refuses them, and `usual` where that leaves none. */
export function liveRelays(named: readonly string[] | null | undefined, usual: readonly string[]): string[] {
  const live = (named ?? []).filter((url) => cleanRelayUrl(url) !== BITRELAY);
  return live.length ? live : [...usual];
}

/** A person's own relay list (NIP-65): the relays they say they write to and read from. */
export const RELAY_LIST_KIND = 10002;

export interface RelayList {
  /** Where they publish: where their notes are sent, and where to look for them. */
  write: string[];
  /** Where they read: where a note that mentions them is sent. */
  read: string[];
}

/**
 * A relay's address as it may be connected to: `wss`, a real host name, no
 * credentials, at most 200 characters. "" for anything else. A list is
 * someone's own say, and still only an address on the open web is dialled:
 * never plain `ws`, a bare machine name, or a number for a machine.
 */
export function cleanRelayUrl(url: unknown): string {
  if (typeof url !== "string" || url.length > 200) return "";
  try {
    const u = new URL(url.trim());
    const host = u.hostname;
    if (u.protocol !== "wss:" || u.username || u.password) return "";
    if (!host.includes(".") || host.startsWith("[") || /^[0-9.]+$/.test(host) || /\.(local|localhost|internal|lan|home)$/i.test(host)) return "";
    u.hash = "";
    return u.href.replace(/\/$/, "");
  } catch {
    return "";
  }
}

/**
 * The relays to name in an address (`naddr`), out of the ones a note is on: the first two, and BitRelay as well where
 * it comes among them. It is one relay more, never one instead of another, so an address still names two others.
 */
export function relayHints(relays: readonly string[]): string[] {
  const hints: string[] = [];
  let others = 0;
  for (const url of relays) {
    if (others === 2) break;
    hints.push(url);
    if (cleanRelayUrl(url) !== BITRELAY) others++;
  }
  return hints;
}

/**
 * Read someone's relay list out of what relays returned: their newest kind
 * 10002 event, its `r` tags, cleaned, with no relay twice and at most `max`
 * of each. A tag with no marker is both. Null when they have published none.
 * The events are taken as already checked (`queryRelays` checks every
 * signature); whose they are is checked here.
 */
export function readRelayList(events: NostrEvent[], pubkey: string, max: number = RELAY_PICK.listed): RelayList | null {
  const latest = events.filter((e) => e.kind === RELAY_LIST_KIND && e.pubkey === pubkey).sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1))[0];
  if (!latest) return null;
  const write: string[] = [];
  const read: string[] = [];
  for (const t of latest.tags) {
    if (t[0] !== "r") continue;
    const url = cleanRelayUrl(t[1]);
    if (!url) continue;
    if ((t[2] === undefined || t[2] === "" || t[2] === "write") && !write.includes(url) && write.length < max) write.push(url);
    if ((t[2] === undefined || t[2] === "" || t[2] === "read") && !read.includes(url) && read.length < max) read.push(url);
  }
  return { write, read };
}

/**
 * Where one of someone's notes is sent, and where theirs are looked for
 * (NIP-65): the relays they write to. A list too thin to count on (fewer
 * than two) is filled out from `fallback`, to four in all; with no list, it
 * is `fallback`. `own` says how many of them are the person's own.
 */
export function writeRelaysFor(list: RelayList | null, fallback: string[]): { relays: string[]; own: number } {
  const own = (list?.write ?? []).slice(0, 6);
  if (own.length >= 2) return { relays: own, own: own.length };
  const relays = [...own];
  const usual = usualBeside(own, fallback);
  // BitRelay is one more, never one of the four.
  const most = 4 + (usual.length > 1 && usual.includes(BITRELAY) ? 1 : 0);
  for (const url of usual) {
    if (relays.length >= most) break;
    if (!relays.includes(url)) relays.push(url);
  }
  return { relays, own: own.length };
}

// ---- Which relays are working. A relay that is down, slow or refusing is no use to anyone, whoever chose it. So a
// client keeps a note of how each relay it has used answered, and leans on the ones that have been answering.

/** What is remembered of one relay: how often it answered and how often it didn't, lately, and when it was last tried. */
export interface RelayNote {
  ok: number;
  failed: number;
  /** When it was last tried, in milliseconds. */
  at: number;
  /**
   * Where it was found closed, and when (milliseconds): to reading, where it answered a question with CLOSED
   * "auth-required:" or "restricted:"; to writing, where it answered a note with OK false and one of those, or a
   * relay monitor found it asks for proof of who someone is or for payment. Kept apart: a paid relay may refuse a
   * note and still answer a question. Forgotten after `RELAY_PICK.staleMs`, as the rest is. An AUTH challenge on
   * its own is not closed: some relays send one and then answer to the end.
   */
  closed?: { read?: number; write?: number };
}
export type RelayNotes = Record<string, RelayNote>;

export const RELAY_PICK = {
  /** A person's own relays are used up to this many. */
  most: 6,
  /** There should be this many that are thought to be working, their own or not. */
  least: 3,
  /** Below this, a relay is thought not to be working. One nothing is known of scores 0.5. */
  working: 0.34,
  /** What is remembered of a relay fades: past this many tries, the counts are halved, so lately counts for more. */
  remembered: 8,
  /** A relay that hasn't been tried for this long is given another chance: what was known of it is forgotten. */
  staleMs: 7 * 24 * 3600 * 1000,
  /** No more relays than this are remembered. */
  kept: 40,
  /** How many of a person's listed relays are taken from their list (NIP-65): enough to find a note on any of them. */
  listed: 24,
  /**
   * Where a look for a visitor's own note on their own device found nothing, how many more of their relays are asked
   * at once, and how long each such wave is waited for. Waves go on until it is found or every listed relay is asked.
   */
  wave: 4,
  waveMs: 3000,
  /** A relay that ran out of time is asked once more, at the end of the waves, and waited for this long. */
  lateMs: 6000,
  /** A note of a person's is sent once this many relays said they took it (OK true). Fewer is said, and sent again. */
  took: 3,
  /** At most this many relays have a visitor's own newest note put back on them after a look, each at most once a day. */
  mend: 6,
  /**
   * A person's own note always goes to at least this many of the usual relays too, whether or not enough of their
   * own took it: a world that hasn't their relay list yet looks only there, and the list itself is found only there.
   */
  usual: 1,
  /** How long a look waits for a person's relay list, at the most, while the usual relays are asked. */
  listWaitMs: 6000,
  /**
   * Once one relay has given what was asked for (a person's relay list, or their note), how long the rest are given
   * before it is taken: a newer one may be on another. Sooner where every relay asked has answered. So one relay
   * that never answers holds nothing up once another has answered with it.
   */
  graceMs: 1000,
  /**
   * The same, where what comes later still replaces what was shown first (`queryRelays`, `soonMs` with `onRest`): a
   * name, a score, what is for sale. Short, as nothing is lost by it.
   */
  soonMs: 300,
  /** BitRelay is one relay more: once every other has finished and one has answered, it is waited for this much longer. */
  oneMoreMs: 500,
} as const;

/**
 * The usual relays, for someone whose own list is `own`. A list of their own that leaves BitRelay out is a choice, and
 * kept to: BitRelay is no usual relay for them. Someone with no list has all of `usual`, as has everyone where it
 * names nothing but BitRelay.
 */
export function usualBeside(own: readonly string[], usual: readonly string[]): string[] {
  const mine = own.map(cleanRelayUrl).filter(Boolean);
  if (!mine.length || mine.includes(BITRELAY)) return [...usual];
  const others = usual.filter((url) => cleanRelayUrl(url) !== BITRELAY);
  return others.length ? others : [...usual];
}

/**
 * Done once all of `all` are, or `RELAY_PICK.oneMoreMs` after every relay but BitRelay is, where one of those gave an
 * `answer`: a BitRelay that never answers holds nothing up. `left` says whether it was left behind.
 */
const allButOneMore = async (urls: string[], all: Promise<void>[], status: Record<string, string>, answer: string): Promise<{ left: boolean }> => {
  const others = all.filter((_, i) => cleanRelayUrl(urls[i]!) !== BITRELAY);
  const whole = Promise.all(all).then(() => ({ left: false }));
  if (!others.length || others.length === all.length) return whole;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const without = Promise.all(others).then(() => new Promise<{ left: boolean }>((resolve) => {
    if (Object.entries(status).some(([url, said]) => said === answer && cleanRelayUrl(url) !== BITRELAY)) timer = setTimeout(() => resolve({ left: true }), RELAY_PICK.oneMoreMs);
  }));
  return Promise.race([whole, without]).finally(() => clearTimeout(timer));
};

/** Whether a relay is closed to reading or to writing, by what is remembered of it. */
function relayClosed(note: RelayNote | undefined, to: "read" | "write", now: number): boolean {
  const at = note?.closed?.[to];
  return at !== undefined && now - at <= RELAY_PICK.staleMs;
}

/** How far a relay can be counted on, 0 to 1, from what is remembered of it. Nothing known is 0.5. */
export function relayScore(note: RelayNote | undefined, now: number): number {
  if (!note || now - note.at > RELAY_PICK.staleMs) return 0.5;
  return (note.ok + 1) / (note.ok + note.failed + 2);
}

/**
 * What is remembered, after some relays were asked or sent to: `results` is what `queryRelays` or `publishEvent`
 * said of each. "ok" and "eose" are an answer; anything else is none, or a refusal.
 */
export function learnRelays(notes: RelayNotes, results: Record<string, string>, now: number): RelayNotes {
  const next: RelayNotes = { ...notes };
  for (const [url, said] of Object.entries(results)) {
    const clean = cleanRelayUrl(url);
    if (!clean) continue;
    // BitRelay's word on one person's account (sign in; no more today) says nothing of the relay: it still takes what
    // is sent as them. Remembered as neither.
    if (clean === BITRELAY && /^rejected: (auth-required|rate-limited):/.test(said)) continue;
    const had = next[clean] && now - next[clean]!.at <= RELAY_PICK.staleMs ? next[clean]! : { ok: 0, failed: 0, at: now };
    let { ok, failed } = had;
    if (said === "ok" || said === "eose") ok++;
    else failed++;
    if (ok + failed > RELAY_PICK.remembered) {
      ok = Math.round(ok / 2);
      failed = Math.round(failed / 2);
    }
    // Closed, told from how it said no: a question answered CLOSED (queryRelays says "closed: …"), a note answered
    // OK false (publishEvent says "rejected: …"), with the reason NIP-01 gives for a sign-in or a payment.
    const closed = { ...(had.closed ?? {}) };
    if (/^closed: (auth-required|restricted):/.test(said)) closed.read = now;
    // BitRelay only where this person's room there is full: more would only use up what is freed. Not where the relay
    // itself is full for today: a week without it would be too long.
    if ((clean !== BITRELAY || /^rejected: restricted: (your |storage-full)/.test(said)) && /^rejected: (auth-required|restricted):/.test(said)) closed.write = now;
    next[clean] = { ok, failed, at: now, ...(closed.read !== undefined || closed.write !== undefined ? { closed } : {}) };
  }
  // The longest untried are forgotten first.
  const kept = Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, RELAY_PICK.kept);
  return Object.fromEntries(kept);
}

/**
 * Where to send something of a person's, and where to look for it.
 *
 * Their own relays come first, always: it is where they said they write, and where anyone looking for them will
 * look. They are put in order of how well they have been answering. If fewer than `least` of them are thought to
 * be working, the best of the usual relays are added, so that what is sent is kept somewhere that is up.
 * `own` is how many of the result are the person's own; `added` is which were added.
 *
 * BitRelay, among the usual relays, is one more than would otherwise be picked, first, while it is answering: with a
 * daily allowance and nothing older than itself on it, it must not take a backup's place. Never for someone whose own
 * list leaves it out (`usualBeside`).
 */
export function pickRelays(o: { own: string[]; usual: string[]; notes: RelayNotes; now: number; for?: "read" | "write"; usualAtLeast?: number }): { relays: string[]; own: number; added: string[] } {
  // A relay found closed to what this is for takes no place: it is left out, theirs or not.
  const open = (url: string) => !o.for || !relayClosed(o.notes[url], o.for, o.now);
  const score = (url: string) => relayScore(o.notes[url], o.now);
  // Best first; ties keep the order they were given in.
  const best = (urls: string[]) => urls.map((url, i) => ({ url, i, s: score(url) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.url);
  const own = best([...new Set(o.own.map(cleanRelayUrl).filter(Boolean))].filter(open)).slice(0, RELAY_PICK.most);
  const working = own.filter((url) => score(url) >= RELAY_PICK.working).length;
  const added: string[] = [];
  // Where none is thought to be working (all of them failing lately, or offline), the best few are asked, never one
  // alone: one relay that refuses every connection was asked by itself again and again, and the others, which would
  // have answered, never were (BitPortal's soak, 2026-12-03). A relay not thought to be working is passed over only
  // where one that is working is already asked.
  const someWorking = () => working + added.filter((u) => score(u) >= RELAY_PICK.working).length > 0;
  const usual = [...new Set(usualBeside(o.own, o.usual).map(cleanRelayUrl).filter(Boolean))].filter((u) => !own.includes(u) && open(u));
  const more = usual.length > 1 && usual.includes(BITRELAY) && score(BITRELAY) >= RELAY_PICK.working ? [BITRELAY] : [];
  for (const url of best(usual.length > 1 ? usual.filter((u) => u !== BITRELAY) : usual)) {
    if (working + added.length >= RELAY_PICK.least && added.length >= (o.usualAtLeast ?? 0)) break;
    if (score(url) < RELAY_PICK.working && added.length > 0 && someWorking()) continue;
    added.push(url);
  }
  return { relays: [...own, ...more, ...added], own: own.length, added: [...more, ...added] };
}

export interface QueryResult {
  events: NostrEvent[];
  /** Per relay: "eose", "timeout", or an error message. */
  relays: Record<string, string>;
  /** Given before every relay had finished (`soonMs`): a relay not in `relays` is still being heard. */
  early?: true;
}

/** How `queryRelays` is told of more than its answer. */
export interface QueryOptions {
  /** Handed each new event as it comes, also those that come after an early answer. */
  onEvent?: (event: NostrEvent) => void;
  auth?: RelayAuth;
  /**
   * Answer this long after the first relay has said it sent everything, where something was found, and not only once
   * the slowest has: one silent relay then holds nothing up. Nothing found yet is never an early answer, as another
   * relay may have it. The rest are heard to their own end: `onRest`, and `onEvent`.
   */
  soonMs?: number;
  /** Called once after an early answer, when every relay has finished: with everything found and how each answered. */
  onRest?: (whole: QueryResult) => void;
  /**
   * Called where the answer was given without BitRelay (`RELAY_PICK.oneMoreMs`), with how it ended after all. It is not
   * in the answer's `relays`: slow to answer is not failing.
   */
  onLate?: (relays: Record<string, string>) => void;
}

/**
 * How long a relay is given to answer once it has been asked, at least, where its connection opened late: a page
 * that opens many at once (a Bag's items, each asked of several relays) can spend most of the bound connecting. On
 * the live portal (0.103.0) one item's only relay with its note was asked 0.2 s before the bound and answered just
 * after it, and the tile stayed unnamed.
 *
 * And how long a relay still sending is given after the last thing it sent, where that runs past the bound: each
 * event is checked on the page's own thread as it comes, so a long answer on a busy page arrives slowly. BitPortal
 * (2026-12-08, load 25): Cyberspace's pool, asked for up to 500 announcements as its build ran, was given up on mid-
 * answer. Never past the bound and this much more from the REQ, so a relay that sends forever still ends.
 */
export const RELAY_ANSWER_MS = 1500;

/**
 * How long a relay's connection is kept open after the last asking on it has ended, in a browser: a page asks the same
 * few relays again and again (a hall's worlds, each item, people's names), and each new connection was a handshake and
 * a round trip before any answer (the performance session, 2026-12-08: Cyberspace opened 142 to 197 in its first
 * quarter minute, one for each question). Outside a browser (the CLI, tests) a connection closes as its last asking
 * ends, so a command never waits on an open socket.
 */
export const RELAY_KEEP_MS = 30_000;
/**
 * At most this many askings share one connection; more open another. A relay that limits subscriptions on a
 * connection meets no more on one than it can take (many allow 10 to 20).
 */
export const RELAY_SUBS_PER_SOCKET = 8;
/**
 * The most one question may hold, over all its filters: values of one tag, authors, and filters. BitRelay refuses a larger
 * one whole (2026-12-22), and with it whatever only it has, so `queryRelays` asks such a question in parts.
 */
export const RELAY_ASK_MOST = { tagValues: 100, authors: 500, filters: 8 } as const;

/** These filters as questions of a size every relay takes (`RELAY_ASK_MOST`). A `limit` then holds for each part. */
export function relayQuestions(filters: readonly Filter[]): Filter[][] {
  const mostOf = (key: string) => (key.startsWith("#") ? RELAY_ASK_MOST.tagValues : key === "authors" ? RELAY_ASK_MOST.authors : Infinity);
  const small: Filter[] = [];
  const cut = (f: Filter): void => {
    for (const [key, list] of Object.entries(f)) {
      const most = mostOf(key);
      if (!Array.isArray(list) || list.length <= most) continue;
      for (let i = 0; i < list.length; i += most) cut({ ...f, [key]: list.slice(i, i + most) });
      return;
    }
    small.push(f);
  };
  filters.forEach(cut);
  const questions: Filter[][] = [];
  let held: Record<string, number> = {};
  for (const f of small) {
    const sizes = Object.entries(f).flatMap(([key, list]): [string, number][] => (Array.isArray(list) && mostOf(key) < Infinity ? [[key, list.length]] : []));
    const last = questions.at(-1);
    if (last && last.length < RELAY_ASK_MOST.filters && sizes.every(([key, n]) => (held[key] ?? 0) + n <= mostOf(key))) last.push(f);
    else {
      questions.push([f]);
      held = {};
    }
    for (const [key, n] of sizes) held[key] = (held[key] ?? 0) + n;
  }
  return questions;
}

/**
 * Signing in to a relay that asks (NIP-42): given the relay's address and the challenge it sent on this connection,
 * the visitor's signed kind 22242 for exactly that relay and challenge, or null where they won't or can't. Asked
 * only when a relay refuses an asking or a publishing with "auth-required:", once for each connection.
 */
export type RelayAuth = (relay: string, challenge: string) => Promise<NostrEvent | null>;

/** A relay's sign-in (NIP-42): sessions.ts has it as `RELAY_AUTH_KIND`, said here too as that file depends on this. */
const AUTH_KIND = 22242;

/**
 * How long a relay is given to say whether it took a sign-in, from when it was sent. The signer's own time is not
 * counted: an asking waits for it as long as it would for the relay's answer (its own bound, again).
 */
export const RELAY_AUTH_MS = 4000;

/** Whether a signed event is a sign-in for exactly this relay and this challenge: nothing more is sent to it. */
export function isRelayAuthFor(event: unknown, relay: string, challenge: string): event is NostrEvent {
  if (!verifyEvent(event) || event.kind !== AUTH_KIND || event.content !== "") return false;
  const one = (name: string) => event.tags.filter((t) => t[0] === name);
  const r = one("relay"), c = one("challenge");
  return r.length === 1 && c.length === 1 && r[0]![1] === relay && c[0]![1] === challenge;
}

/** One asking (or one publishing) on a shared connection. */
interface RelayUser {
  opened(): void;
  heard(data: unknown[]): void;
  /** The connection has ended: errored, closed by the relay, or let go. */
  ended(status: string): void;
}
interface RelayConn {
  url: string;
  ws: WebSocket;
  open: boolean;
  ended: boolean;
  users: Set<RelayUser>;
  idle: ReturnType<typeof setTimeout> | undefined;
  /** How many messages the relay has sent on it. */
  heard: number;
  /**
   * An asking timed out with nothing heard on it since it joined: it may be dead without having said so. No new asking
   * joins it, and it ends once the askings already on it have each ended in their own time.
   */
  stale: boolean;
  /** The challenge the relay last sent on it (NIP-42), if it sent one. */
  challenge?: string;
  /** Signing in on it, under way or done (true where the relay took it). A new challenge starts it afresh. */
  signIn?: Promise<boolean>;
  /** A sign-in sent and waiting for the relay's OK. */
  authWait?: { id: string; done: (ok: boolean) => void };
  /** Waiting for a challenge: a relay may refuse first and send it after. */
  challengeWait?: Set<() => void>;
}

/**
 * Sign in on a connection with `auth`, once: every asking on it that is refused shares the one sign-in. True where
 * the relay took it. The sign-in must be for this connection's own relay and its own challenge, or it isn't sent.
 */
function signInOn(c: RelayConn, auth: RelayAuth): Promise<boolean> {
  if (c.signIn) return c.signIn;
  if (c.ended) return Promise.resolve(false);
  const attempt: Promise<boolean> = (async () => {
    // NIP-42 lets a relay send its challenge at any time: one that refused first is given a moment to send it.
    if (!c.challenge)
      await new Promise<void>((resolve) => {
        const waiters = (c.challengeWait ??= new Set());
        const go = () => {
          clearTimeout(timer);
          waiters.delete(go);
          resolve();
        };
        const timer = setTimeout(go, RELAY_ANSWER_MS);
        waiters.add(go);
      });
    const challenge = c.challenge;
    if (!challenge || c.ended) return false;
    let event: NostrEvent | null = null;
    try {
      event = await auth(c.url, challenge);
    } catch {
      event = null;
    }
    if (!event || !isRelayAuthFor(event, c.url, challenge) || c.ended || c.challenge !== challenge) return false;
    const sent = event;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => finish(false), RELAY_AUTH_MS);
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        if (c.authWait?.id === sent.id) c.authWait = undefined;
        resolve(ok);
      };
      c.authWait = { id: sent.id, done: finish };
      try {
        c.ws.send(JSON.stringify(["AUTH", sent]));
      } catch {
        finish(false);
      }
    });
  })();
  c.signIn = attempt;
  // Refused, or not answered: the next refusal may try again, with whatever challenge the relay sends then.
  void attempt.then((ok) => {
    if (!ok && c.signIn === attempt) c.signIn = undefined;
  });
  return attempt;
}

/** Whether a relay's words say it wants a sign-in first (NIP-42's machine-readable prefix). */
const wantsAuth = (words: unknown): boolean => typeof words === "string" && words.startsWith("auth-required:");
const conns = new Map<string, RelayConn[]>();
const keepMs = () => (typeof document !== "undefined" ? RELAY_KEEP_MS : 0);
/** How many connections have been opened, and how many askings have used one already open: for trials and tests. */
export const relayCounts = { opened: 0, shared: 0 };

function endConn(c: RelayConn, status: string): void {
  if (c.ended) return;
  c.ended = true;
  c.authWait?.done(false);
  for (const go of [...(c.challengeWait ?? [])]) go();
  clearTimeout(c.idle);
  const list = conns.get(c.url)?.filter((x) => x !== c) ?? [];
  if (list.length) conns.set(c.url, list);
  else conns.delete(c.url);
  // Its listeners are taken off as it ends: a socket kept a while by the browser as it closes keeps nothing alive
  // (BitPortal's soak: about 660 more listeners a minute while relays refused).
  c.ws.onopen = c.ws.onerror = c.ws.onclose = c.ws.onmessage = null;
  try {
    c.ws.close();
  } catch {
    /* ignore */
  }
  const users = [...c.users];
  c.users.clear();
  for (const u of users) u.ended(status);
}

/** A connection to `url` with room for one more asking, opened if none: the connection, or why none could be made. */
function joinRelay(url: string, user: RelayUser): RelayConn | string {
  let c = conns.get(url)?.find((x) => !x.ended && !x.stale && x.users.size < RELAY_SUBS_PER_SOCKET);
  if (c) relayCounts.shared++;
  else {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      return `error: ${e instanceof Error ? e.message : String(e)}`;
    }
    relayCounts.opened++;
    const made: RelayConn = { url, ws, open: false, ended: false, users: new Set(), idle: undefined, heard: 0, stale: false };
    c = made;
    conns.set(url, [...(conns.get(url) ?? []), made]);
    ws.onopen = () => {
      made.open = true;
      for (const u of [...made.users]) u.opened();
    };
    ws.onerror = () => endConn(made, "error: connection failed");
    ws.onclose = () => endConn(made, "closed");
    ws.onmessage = (msg) => {
      made.heard++;
      let data: unknown;
      try {
        data = JSON.parse(String(msg.data));
      } catch {
        return;
      }
      if (!Array.isArray(data)) return;
      // A sign-in's challenge, kept for when an asking is refused for want of one; and the answer to a sign-in sent.
      if (data[0] === "AUTH" && typeof data[1] === "string") {
        if (made.challenge !== data[1] && made.challenge) made.signIn = undefined;
        made.challenge = data[1];
        for (const go of [...(made.challengeWait ?? [])]) go();
        return;
      }
      if (data[0] === "OK" && made.authWait && data[1] === made.authWait.id) return made.authWait.done(data[2] === true);
      for (const u of [...made.users]) u.heard(data);
    };
  }
  clearTimeout(c.idle);
  c.idle = undefined;
  c.users.add(user);
  return c;
}

/** An asking's end on a connection: kept a while for the next, or closed where nothing else uses it (or it is stale). */
function leaveRelay(c: RelayConn, user: RelayUser): void {
  if (!c.users.delete(user) || c.users.size || c.ended) return;
  const keep = keepMs();
  if (!keep || c.stale) endConn(c, "closed");
  else c.idle = setTimeout(() => endConn(c, "closed"), keep);
}

/**
 * Ask relays for what a filter matches, and wait for each to say it has sent everything (or for `timeoutMs`; a relay
 * whose connection opened late has `RELAY_ANSWER_MS` from being asked, at least, and one still sending has it from the
 * last thing it sent, up to the bound and `RELAY_ANSWER_MS` more from being asked). Each event is checked as it comes;
 * `onEvent`, where given, is handed each new one at once, so a caller that can act on the first answer doesn't wait
 * for the slowest relay (bag-timing: a Bag tile waited 1.8 s for its note, which the fastest relay had sent in 0.25).
 * Askings of the same relay share its connection (`RELAY_KEEP_MS`), each under its own subscription.
 *
 * `auth`, where given, answers a relay that refuses the asking until the visitor signs in (NIP-42: "auth-required:"):
 * it is handed that relay's address and the challenge it sent, and the asking is made again once the relay takes the
 * sign-in. Without it, such a relay's status says it was refused, as before.
 *
 * A question too large for some relays (`RELAY_ASK_MOST`) is asked in parts, one after another on the same connection:
 * a relay has answered once it has answered them all, and one that refuses any has not.
 *
 * `soonMs` answers soon after the first relay that finishes, with `early: true`. The first to answer may hold an older
 * version of a note that is replaced, so whoever uses it takes what `onRest` (or `onEvent`) brings after.
 */
export async function queryRelays(relays: string[], filter: Filter | Filter[], timeoutMs = 4000, o: QueryOptions = {}): Promise<QueryResult> {
  // Several filters go in one REQ (NIP-01): a relay sends what any of them matches, then one EOSE.
  const filters = Array.isArray(filter) ? filter : [filter];
  if (!filters.length) return { events: [], relays: {} };
  const parts = relayQuestions(filters);
  const byId = new Map<string, NostrEvent>();
  const status: Record<string, string> = {};
  let soon: ReturnType<typeof setTimeout> | undefined;
  let answerSoon = () => {};
  const early = o.soonMs === undefined ? null : new Promise<"early">((resolve) => (answerSoon = () => resolve("early")));
  /** Something was found and a relay has finished: the rest have `soonMs` more before this is answered without them. */
  const maybeSoon = () => {
    if (early && soon === undefined && byId.size && Object.values(status).includes("eose")) soon = setTimeout(answerSoon, o.soonMs);
  };
  const urls = [...new Set(relays)];
  /** Answered without BitRelay: what it says after is told on its own (`onLate`). */
  let left = false;
  const all = allButOneMore(
    urls,
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const name = `nswp-${Math.random().toString(36).slice(2, 10)}`;
          let part = 0;
          let subId = name;
          let conn: RelayConn | null = null;
          let asked = false;
          const joinedAt = Date.now();
          // The moment a relay is given: from being asked where it opened late, and from the last thing it sent.
          const fair = Math.min(timeoutMs, RELAY_ANSWER_MS);
          // When it is given up on, unless something moves it later; and how late that can be moved (set once asked).
          let deadline = joinedAt + timeoutMs;
          let hardest = deadline;
          let heardBefore = 0;
          /** Refused for want of a sign-in, and signing in now or done: tried once for each asking. */
          let signing = false;
          const done = (s: string) => {
            if (status[url]) return;
            status[url] = s;
            if (left) o.onLate?.({ [url]: s });
            clearTimeout(timer);
            const c = conn;
            if (c && !c.ended) {
              try {
                if (asked && c.open) c.ws.send(JSON.stringify(["CLOSE", subId]));
              } catch {
                /* ignore */
              }
              // Nothing at all came on this connection while it was asked: it may be dead without having said so. No
              // new asking joins it, so the next opens afresh, as each asking did before connections were shared; the
              // askings already on it keep their own time, and it ends when the last of them does.
              if (s === "timeout" && c.heard === heardBefore) c.stale = true;
              leaveRelay(c, user);
            }
            maybeSoon();
            resolve();
          };
          // One timer: each event only moves the deadline, and the timer, once it fires, waits on for what is left.
          const due = () => {
            const left = deadline - Date.now();
            if (left > 1) timer = setTimeout(due, left);
            else done("timeout");
          };
          let timer = setTimeout(due, timeoutMs);
          const user: RelayUser = {
            opened() {
              if (status[url] || asked || !conn) return;
              asked = true;
              conn.ws.send(JSON.stringify(["REQ", subId, ...parts[part]!]));
              const now = Date.now();
              hardest = now + timeoutMs + fair;
              // Opened late: a fair moment to answer from now, not only what is left of the bound.
              if (now + fair > deadline) {
                deadline = now + fair;
                clearTimeout(timer);
                timer = setTimeout(due, fair);
              }
            },
            heard(data) {
              if (data[1] !== subId) return;
              if (data[0] === "EVENT") {
                if (verifyEvent(data[2])) {
                  const fresh = !byId.has(data[2].id);
                  byId.set(data[2].id, data[2]);
                  maybeSoon();
                  if (fresh && o.onEvent) {
                    try {
                      o.onEvent(data[2]);
                    } catch {
                      /* a caller's own fault doesn't stop the asking */
                    }
                  }
                }
                // Still sending: a fair moment from the last thing it sent (after the checking, which takes the time).
                deadline = Math.max(deadline, Math.min(Date.now() + fair, hardest));
              } else if (data[0] === "EOSE") {
                if (part + 1 >= parts.length || !conn) return done("eose");
                // The next part, once this one is closed: a relay has one question of this asking open at a time.
                conn.ws.send(JSON.stringify(["CLOSE", subId]));
                subId = `${name}-${++part}`;
                deadline = Math.max(deadline, Math.min(Date.now() + fair, hardest));
                conn.ws.send(JSON.stringify(["REQ", subId, ...parts[part]!]));
              }
              else if (data[0] === "CLOSED") {
                const c = conn;
                if (!o.auth || signing || !c || !wantsAuth(data[2])) return done(`closed: ${String(data[2] ?? "")}`);
                // Refused until the visitor signs in: sign in on this connection, then ask again. The signer's own
                // time isn't the relay's, so the asking is given its bound again from when the sign-in is taken.
                signing = true;
                const refused = `closed: ${String(data[2] ?? "")}`;
                clearTimeout(timer);
                void signInOn(c, o.auth).then((ok) => {
                  if (status[url]) return;
                  if (!ok || c.ended) return done(refused);
                  try {
                    c.ws.send(JSON.stringify(["REQ", subId, ...parts[part]!]));
                  } catch {
                    return done(refused);
                  }
                  const now = Date.now();
                  deadline = now + timeoutMs;
                  hardest = now + timeoutMs + fair;
                  timer = setTimeout(due, timeoutMs);
                });
              }
            },
            ended: (s) => done(s),
          };
          const joined = joinRelay(url, user);
          if (typeof joined === "string") return done(joined);
          conn = joined;
          heardBefore = joined.heard;
          if (joined.open) user.opened();
        }),
    ),
    status,
    "eose",
  ).then((got): "whole" => ((left = got.left), clearTimeout(soon), "whole"));
  const so = (): QueryResult => ({ events: [...byId.values()], relays: { ...status } });
  if (!early || (await Promise.race([all, early])) === "whole") {
    await all;
    return so();
  }
  void all.then(() => {
    try {
      o.onRest?.(so());
    } catch {
      /* a caller's own fault */
    }
  });
  return { ...so(), early: true };
}

/** For addressable events: keep only the newest event per (pubkey, kind, d). */
export function latestAddressable(events: NostrEvent[]): NostrEvent[] {
  const best = new Map<string, NostrEvent>();
  for (const e of events) {
    const d = e.tags.find((t) => t[0] === "d")?.[1] ?? "";
    const key = `${e.kind}:${e.pubkey}:${d}`;
    const cur = best.get(key);
    if (!cur || e.created_at > cur.created_at || (e.created_at === cur.created_at && e.id < cur.id)) best.set(key, e);
  }
  return [...best.values()];
}

export interface PublishResult {
  relays: Record<string, string>;
}

/** Send an event to relays and wait for each one's OK (or `timeoutMs`), on the relay's shared connection. */
/**
 * Send an event to relays, and wait for each to say whether it took it (or for `timeoutMs`). `auth`, where given,
 * signs in to a relay that refuses it until the visitor does (NIP-42: "auth-required:"), and the event is sent again
 * once the relay takes the sign-in, with the bound given again.
 */
export async function publishEvent(relays: string[], event: NostrEvent, timeoutMs = 6000, o: { auth?: RelayAuth; onLate?: (relays: Record<string, string>) => void } = {}): Promise<PublishResult> {
  const status: Record<string, string> = {};
  const urls = [...new Set(relays)];
  let left = false;
  const got = await allButOneMore(
    urls,
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          let conn: RelayConn | null = null;
          let sent = false;
          let signing = false;
          const done = (s: string) => {
            if (status[url]) return;
            status[url] = s;
            if (left) o.onLate?.({ [url]: s });
            clearTimeout(timer);
            if (conn && !conn.ended) leaveRelay(conn, user);
            resolve();
          };
          let timer = setTimeout(() => done("timeout"), timeoutMs);
          const user: RelayUser = {
            opened() {
              if (status[url] || sent || !conn) return;
              sent = true;
              conn.ws.send(JSON.stringify(["EVENT", event]));
            },
            heard(data) {
              if (data[0] !== "OK" || data[1] !== event.id) return;
              if (data[2]) return done("ok");
              const refused = `rejected: ${String(data[3] ?? "")}`;
              const c = conn;
              if (!o.auth || signing || !c || !wantsAuth(data[3])) return done(refused);
              // Refused until the visitor signs in: sign in, then send it again, with the bound given again.
              signing = true;
              clearTimeout(timer);
              void signInOn(c, o.auth).then((ok) => {
                if (status[url]) return;
                if (!ok || c.ended) return done(refused);
                try {
                  c.ws.send(JSON.stringify(["EVENT", event]));
                } catch {
                  return done(refused);
                }
                timer = setTimeout(() => done("timeout"), timeoutMs);
              });
            },
            // As before: a connection that fails says so; one closed with no OK is waited out to the bound.
            ended: (s) => void (s.startsWith("error") && done(s)),
          };
          const joined = joinRelay(url, user);
          if (typeof joined === "string") return done(joined);
          conn = joined;
          if (joined.open) user.opened();
        }),
    ),
    status,
    "ok",
  );
  left = got.left;
  return { relays: { ...status } };
}
