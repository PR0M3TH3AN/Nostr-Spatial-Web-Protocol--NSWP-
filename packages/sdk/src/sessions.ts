/**
 * The owner's Claude Code sessions, through his own Sessions relay (docs/backlog/build-from-inside-a-world.md, part
 * 3; nswp-agents `docs/sessions-thread-format.md`; BitLogin's `docs/sessions-relay.md`).
 *
 * Only on a page whose own server carries the relay (`sessionsRelayHere`, scripts/serve-local.mjs
 * `--sessions-relay`): the relay is at `wss://<this page's host>/sessions-relay`, and BitLogin signs for that one
 * address and nothing else. This connects, signs in when the relay asks (NIP-42: the signer signs, for the address
 * connected to), asks for every wrap to the visitor, and has the signer open them: announcements make a session,
 * and each session's messages and the visitor's own copies make its thread. Sending is the signer's writing and
 * sealing, then wrapping here (kind 1059, a throwaway key), as a person's messages are (messages.ts).
 *
 * Nothing here holds a key or sees a message the signer didn't open.
 */
import { isHex64, WRAP_KIND, wrapSeal, type Message, type NostrEvent, type SessionsRumor } from "@nswp/core";

/** What signs in, writes and opens for the visitor: their signer (signer.ts), whose answers it has already checked. */
export interface SessionsHand {
  /** The visitor's key here, or null where nobody is signed in. */
  pubkey(): string | null;
  auth(relay: string, challenge: string): Promise<NostrEvent | null>;
  seal(to: string, text: string, replyTo?: string): Promise<{ message: SessionsRumor; seals: [NostrEvent, NostrEvent] } | null>;
  open(wrap: NostrEvent): Promise<Message | "not-sessions" | null>;
}

/** As much of a WebSocket as this uses. */
export interface SessionsSocket {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SessionsOptions {
  /** The relay, as this page reaches it: `wss://<host>/sessions-relay`. */
  url: string;
  hand: SessionsHand;
  /** Opens a socket: the browser's own unless said (tests). */
  socket?: (url: string) => SessionsSocket;
  /** Now, in milliseconds. */
  now?: () => number;
  /** How long to wait before connecting again after the relay went, in milliseconds, by how many times in a row. */
  againMs?: (times: number) => number;
}

/** One Claude Code session, as it last announced itself. */
export interface Session {
  key: string;
  name: string;
  folder: string;
  branch: string;
  /** When it last announced itself, in seconds: "last started" (never "running": nothing says a session stopped). */
  started: number;
  /** When it last said anything, in seconds. */
  at: number;
  /** How many of its messages came since the visitor last looked. */
  unread: number;
}

/**
 * "off": nobody is signed in, or it was stopped. "connecting", "signing-in": on the way. "ready": reading. "refused":
 * the signer wouldn't sign in to this relay (BitLogin has another set, or it is off, or this isn't its site), or the
 * relay wouldn't take it. "gone": the relay can't be reached; it is tried again.
 */
export type SessionsState = "off" | "connecting" | "signing-in" | "ready" | "refused" | "gone";

export interface Sessions {
  readonly url: string;
  state(): SessionsState;
  /** Every session that announced itself, the latest to speak first. */
  sessions(): Session[];
  /** One session's thread, oldest first: its messages and the visitor's to it. */
  thread(key: string): Message[];
  /** Write to a session. Resolves when the relay has taken it, or with a few words if it wasn't sent. */
  send(key: string, text: string, replyTo?: string): Promise<{ ok: boolean; said: string }>;
  /** The visitor has looked at a session's thread. */
  seen(key: string): void;
  onChange(fn: () => void): () => void;
  /** Connect, where someone is signed in. Again after `stop`, or after the signer said no. */
  start(): void;
  stop(): void;
}

/** The most kept: messages, wraps waiting for their session's announcement, and the longest wrap taken. */
export const SESSIONS_KEPT = { messages: 2000, waiting: 300, wrapChars: 200_000 } as const;
const SUB = "sessions";
/** How long the relay is given to say it took a message, in milliseconds. */
const TAKEN_MS = 8000;

export function createSessions(o: SessionsOptions): Sessions {
  const now = o.now ?? (() => Date.now());
  const open = o.socket ?? ((url: string) => new WebSocket(url) as unknown as SessionsSocket);
  const againMs = o.againMs ?? ((times: number) => Math.min(60_000, 2000 * 2 ** Math.min(times, 5)));
  const watchers = new Set<() => void>();
  const changed = () => {
    for (const fn of watchers) fn();
  };
  let state: SessionsState = "off";
  const set = (next: SessionsState) => {
    if (state === next) return;
    state = next;
    changed();
  };
  let socket: SessionsSocket | null = null;
  let me: string | null = null;
  let authId = "";
  let wanted = false;
  let times = 0;
  let again: ReturnType<typeof setTimeout> | null = null;
  /** Read up to the end of what the relay had when asked: only what comes after counts as new. */
  let caughtUp = false;
  const messages = new Map<string, Message>();
  const announced = new Map<string, { name: string; folder: string; branch: string; started: number }>();
  const seenAt = new Map<string, number>();
  let since = 0;
  const wrapsSeen = new Set<string>();
  /** Wraps the signer said weren't of the threads: tried again once a new session has announced itself. */
  let waiting: NostrEvent[] = [];
  /** Wraps to open, in order, one at a time. */
  const queue: NostrEvent[] = [];
  let opening = false;
  const taken = new Map<string, (ok: boolean) => void>();

  const keep = (m: Message) => {
    if (messages.has(m.id)) return;
    if (messages.size >= SESSIONS_KEPT.messages) messages.delete(messages.keys().next().value as string);
    messages.set(m.id, m);
    // Its latest announcement says what it is now: started again, perhaps on another branch.
    const was = announced.get(m.from);
    if (m.session && (!was || m.at >= was.started)) announced.set(m.from, { ...m.session, started: m.at });
  };

  const openAll = async () => {
    if (opening) return;
    opening = true;
    try {
      while (queue.length) {
        const known = announced.size;
        const wrap = queue.shift()!;
        const read = await o.hand.open(wrap);
        if (read === "not-sessions") {
          if (waiting.length < SESSIONS_KEPT.waiting) waiting.push(wrap);
        } else if (read) {
          keep(read);
          changed();
        }
        // A new session has just announced itself: what was waiting for it is tried again.
        if (announced.size > known && waiting.length) {
          queue.push(...waiting);
          waiting = [];
        }
      }
    } finally {
      opening = false;
    }
  };

  const send = (frame: unknown[]) => {
    if (socket && socket.readyState === 1) socket.send(JSON.stringify(frame));
  };

  const hear = async (raw: unknown) => {
    let frame: unknown;
    try {
      frame = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!Array.isArray(frame) || typeof frame[0] !== "string") return;
    const [what] = frame;
    if (what === "AUTH" && typeof frame[1] === "string") {
      if (!me) return;
      set("signing-in");
      const here = socket;
      const event = await o.hand.auth(o.url, frame[1]);
      if (socket !== here) return;
      if (!event) {
        wanted = false;
        set("refused");
        return socket?.close();
      }
      authId = event.id;
      return send(["AUTH", event]);
    }
    if (what === "OK" && typeof frame[1] === "string") {
      const ok = frame[2] === true;
      if (frame[1] === authId) {
        if (!ok) {
          wanted = false;
          set("refused");
          return socket?.close();
        }
        times = 0;
        set("ready");
        return send(["REQ", SUB, { kinds: [WRAP_KIND], "#p": [me] }]);
      }
      taken.get(frame[1])?.(ok);
      return;
    }
    if (what === "EVENT" && frame[1] === SUB) {
      const e = frame[2] as NostrEvent;
      if (!e || typeof e !== "object" || e.kind !== WRAP_KIND || !isHex64(e.id) || wrapsSeen.has(e.id) || typeof e.content !== "string" || e.content.length > SESSIONS_KEPT.wrapChars) return;
      wrapsSeen.add(e.id);
      queue.push(e);
      if (caughtUp) void openAll();
      return;
    }
    if (what === "EOSE" && frame[1] === SUB) {
      await openAll();
      if (!caughtUp) {
        caughtUp = true;
        since = Math.floor(now() / 1000);
        changed();
      }
    }
  };

  const connect = () => {
    if (again) clearTimeout(again);
    again = null;
    me = o.hand.pubkey();
    if (!me) return set("off");
    if (!wanted || socket) return;
    set("connecting");
    let s: SessionsSocket;
    try {
      s = open(o.url);
    } catch {
      return gone();
    }
    socket = s;
    s.onmessage = (e) => void hear(e.data);
    s.onclose = () => {
      if (socket !== s) return;
      socket = null;
      for (const fn of taken.values()) fn(false);
      taken.clear();
      if (state !== "refused") gone();
    };
    s.onerror = () => {};
  };
  const gone = () => {
    if (!wanted) return set("off");
    set("gone");
    again = setTimeout(connect, againMs(times++));
  };

  return {
    url: o.url,
    state: () => state,
    sessions() {
      const out: Session[] = [];
      for (const [key, s] of announced) {
        let at = 0;
        let unread = 0;
        const looked = Math.max(seenAt.get(key) ?? 0, since);
        for (const m of messages.values()) {
          if (m.from !== key && !(m.from === me && m.to.includes(key))) continue;
          at = Math.max(at, m.at);
          // A session saying it has started is not a message to him: it is in the thread, never counted as new.
          if (m.from === key && !m.session && caughtUp && m.at > looked) unread++;
        }
        out.push({ key, ...s, at, unread });
      }
      return out.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1));
    },
    thread(key) {
      return [...messages.values()].filter((m) => m.from === key || (m.from === me && m.to.includes(key))).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    },
    async send(key, text, replyTo) {
      if (state !== "ready" || !me) return { ok: false, said: "Not connected to your sessions relay." };
      if (!announced.has(key)) return { ok: false, said: "That session hasn't announced itself here." };
      const sealed = await o.hand.seal(key, text, replyTo);
      if (!sealed) return { ok: false, said: "Your sign-in address wouldn't write that." };
      const t = Math.floor(now() / 1000);
      const forThem = wrapSeal(sealed.seals[0], key, { now: t });
      const forMe = wrapSeal(sealed.seals[1], me, { now: t });
      if (!forThem || !forMe) return { ok: false, said: "That couldn't be wrapped to send." };
      const went = new Promise<boolean>((done) => {
        const timer = setTimeout(() => {
          taken.delete(forThem.id);
          done(false);
        }, TAKEN_MS);
        taken.set(forThem.id, (ok) => {
          clearTimeout(timer);
          taken.delete(forThem.id);
          done(ok);
        });
      });
      wrapsSeen.add(forThem.id);
      wrapsSeen.add(forMe.id);
      send(["EVENT", forThem]);
      send(["EVENT", forMe]);
      if (!(await went)) return { ok: false, said: "Your sessions relay didn't take it." };
      // Read as any message is, so it stands in the thread at once: its own copy, when it comes, is the same one.
      const mine = { id: sealed.message.id, from: me, to: [key], text: sealed.message.content, at: sealed.message.created_at, ...(replyTo ? { replyTo } : {}) };
      keep(mine);
      changed();
      return { ok: true, said: "" };
    },
    seen(key) {
      // Everything in the thread is seen, even one stamped a moment ahead of this clock.
      let latest = Math.floor(now() / 1000);
      for (const m of messages.values()) if (m.from === key) latest = Math.max(latest, m.at);
      // Said to have changed only where something new was unread. The panel says "seen" each time it is drawn, and
      // the tab draws it again on every change: saying so every time held the page in that loop (2026-12-11).
      const unread = [...messages.values()].some((m) => m.from === key && !m.session && m.at > (seenAt.get(key) ?? 0));
      seenAt.set(key, Math.max(latest, seenAt.get(key) ?? 0));
      if (unread) changed();
    },
    onChange(fn) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
    start() {
      wanted = true;
      const who = o.hand.pubkey();
      // Someone else signed in: nothing of the last one's is kept.
      if (who !== me && me !== null) {
        messages.clear();
        announced.clear();
        seenAt.clear();
        wrapsSeen.clear();
        waiting = [];
        queue.length = 0;
        caughtUp = false;
        socket?.close();
        socket = null;
      }
      connect();
    },
    stop() {
      wanted = false;
      if (again) clearTimeout(again);
      again = null;
      const s = socket;
      socket = null;
      s?.close();
      set("off");
    },
  };
}

/**
 * A thread in the order it is drawn: each message, then what answers it (and what answers those), oldest first
 * throughout. A reply to something not in the thread stands in time order.
 */
export function threaded(messages: readonly Message[]): Message[] {
  const byTime = [...messages].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const ids = new Set(byTime.map((m) => m.id));
  const answers = new Map<string, Message[]>();
  const first: Message[] = [];
  for (const m of byTime) {
    if (m.replyTo && m.replyTo !== m.id && ids.has(m.replyTo)) {
      const under = answers.get(m.replyTo) ?? [];
      under.push(m);
      answers.set(m.replyTo, under);
    } else first.push(m);
  }
  const out: Message[] = [];
  const placed = new Set<string>();
  const put = (m: Message) => {
    if (placed.has(m.id)) return;
    placed.add(m.id);
    out.push(m);
    for (const a of answers.get(m.id) ?? []) put(a);
  };
  for (const m of first) put(m);
  for (const m of byTime) put(m);
  return out;
}

/** How long a message to a session waits before it is said to be not answered yet, in seconds. */
export const NOT_ANSWERED_SEC = 180;

/**
 * When the visitor's latest message to a session was written, if the session hasn't answered it (nothing from it
 * since, and nothing marked a reply to it) and it has waited `NOT_ANSWERED_SEC` or more. Null otherwise.
 */
export function notAnswered(thread: readonly Message[], session: string, nowSec: number): number | null {
  const mine = thread.filter((m) => m.from !== session).sort((a, b) => b.at - a.at)[0];
  if (!mine) return null;
  if (thread.some((m) => m.from === session && (m.at >= mine.at || m.replyTo === mine.id))) return null;
  return nowSec - mine.at >= NOT_ANSWERED_SEC ? mine.at : null;
}
