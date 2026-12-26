/**
 * The road from this page to the program of an agent that was let in: sealed messages (kind 1059, gone after five minutes)
 * between two keys made for this one seat, over BitRelay. The person's own key is in none of it. Here is only the line:
 * the sign-in as the seat's key, its inbox, and all of it again after a broken connection. Who may speak: seat.ts.
 */
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, verifyEvent, type NostrEvent } from "@nswp/core";

/** The one relay both ends use. */
export const SEAT_RELAY = "wss://relay.bitblocks.network";
/** How long a message waits for the other side, in seconds, and how much later than that one is still taken. */
export const LASTS_S = 300, LATE_S = 30;
/** Tried again after so long, twice as long each time, and at most so long (ms). */
const AGAIN = 1000, MOST = 30000;
/** The relay asks for a slower pace: after so long once more (ms). */
const SLOWER = 5000;
/** What was said last gets so long to go out before the line closes (ms). */
const LAST = 5000;

export interface RoadOptions {
  secret: Uint8Array;
  /** When the seat ends, in seconds: the inbox closes by itself then. */
  until(): number;
  /** `event`: the sealed one it came in. The relay sends it again to a page that was opened again. */
  hear(message: Record<string, unknown>, from: string, event: { id: string; at: number }): void;
  /** Signed in, for the first time or again. */
  ready?(): void;
  url?: string;
  socket?(url: string): WebSocket;
  now?(): number;
}
export interface Road {
  /** The public half of the seat's key. */
  readonly key: string;
  /** Goes out now, or once the line stands again; `false` if it was refused or grew too old. */
  say(to: string, message: object): Promise<boolean>;
  /** The inbox has a new end. */
  longer(): void;
  /** Once what was said has gone out: shuts the inbox, then the line. Nothing is heard any more. */
  end(): void;
}

export function openRoad(o: RoadOptions): Road {
  const url = o.url ?? SEAT_RELAY, now = o.now ?? (() => Math.floor(Date.now() / 1000)), key = getPublicKey(o.secret);
  const seen = new Set<string>(), waiting = new Map<string, { event: NostrEvent; done(ok: boolean): void }>(), sealed = new Map<string, Uint8Array>();
  let ws: WebSocket | undefined, signedIn = false, signing = "", over = false, ending = false, tries = 0, again: ReturnType<typeof setTimeout> | undefined;
  const sign = (kind: number, tags: string[][], content = "") => finalizeEvent({ kind, created_at: now(), tags, content }, o.secret);
  const send = (...m: unknown[]) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  const between = (other: string) => sealed.get(other) ?? (sealed.set(other, getConversationKey(o.secret, other)), sealed.get(other)!);
  const ends = (e: NostrEvent) => Number(e.tags.find((t) => t[0] === "expiration")?.[1] ?? Infinity);
  const inbox = () => send("EVENT", sign(10050, [["relay", url], ["expiration", String(o.until())]]));
  const ask = () => send("REQ", "seat", { kinds: [1059], "#p": [key] });

  function open() {
    if (over) return;
    signedIn = false;
    signing = "";
    const mine = (ws = o.socket ? o.socket(url) : new WebSocket(url));
    // It asks before it is signed in, so that the relay names its challenge.
    mine.onopen = () => { if (ws === mine) ask(); };
    mine.onmessage = ({ data }) => { if (ws === mine) read(String(data)); };
    mine.onerror = () => {};
    mine.onclose = () => {
      if (ws !== mine || over) return;
      signedIn = false;
      again = setTimeout(open, Math.min(MOST, AGAIN * 2 ** tries++));
    };
  }
  function read(text: string) {
    let m: unknown;
    try { m = JSON.parse(text); } catch { return; }
    if (!Array.isArray(m)) return;
    if (m[0] === "AUTH" && typeof m[1] === "string" && !signedIn) {
      const e = sign(22242, [["relay", url], ["challenge", m[1]]]);
      signing = e.id;
      send("AUTH", e);
    } else if (m[0] === "OK" && m[1] === signing) {
      signing = "";
      if (m[2] !== true) return;
      signedIn = true;
      tries = 0;
      inbox();
      ask();
      for (const [id, w] of waiting) if (ends(w.event) <= now()) { waiting.delete(id); w.done(false); } else send("EVENT", w.event);
      o.ready?.();
    } else if (m[0] === "OK") {
      const w = waiting.get(m[1] as string);
      if (!w) return;
      // The other side's inbox may open a moment later, and a pace is only a pace.
      if (m[2] !== true && /^(rate-limited|blocked|auth-required)/.test(String(m[3])) && ends(w.event) > now()) return void setTimeout(() => { if (signedIn && waiting.has(w.event.id)) send("EVENT", w.event); }, SLOWER);
      waiting.delete(w.event.id);
      w.done(m[2] === true);
      if (ending && !waiting.size) shut();
    } else if (m[0] === "EVENT") hear(m[2] as NostrEvent);
  }
  function hear(e: NostrEvent) {
    // After every reconnect the relay sends all of it again.
    if (ending || e?.kind !== 1059 || seen.has(e.id) || !e.tags.some((t) => t[0] === "p" && t[1] === key)) return;
    if (e.created_at < now() - LASTS_S - LATE_S || !verifyEvent(e)) return;
    seen.add(e.id);
    if (seen.size > 2000) seen.delete(seen.values().next().value!);
    let message: unknown;
    try { message = JSON.parse(nip44Decrypt(e.content, between(e.pubkey))); } catch { return; }
    if (message && typeof message === "object" && !Array.isArray(message)) o.hear(message as Record<string, unknown>, e.pubkey, { id: e.id, at: e.created_at });
  }
  function shut() {
    if (over) return;
    if (signedIn) send("EVENT", sign(5, [["k", "10050"]]));
    over = true;
    clearTimeout(again);
    for (const w of waiting.values()) w.done(false);
    waiting.clear();
    const last = ws;
    setTimeout(() => last?.close(), 250);
  }
  open();
  return {
    key,
    say(to, message) {
      if (ending) return Promise.resolve(false);
      const event = sign(1059, [["p", to], ["expiration", String(now() + LASTS_S)]], nip44Encrypt(JSON.stringify(message), between(to)));
      return new Promise((done) => { waiting.set(event.id, { event, done }); if (signedIn) send("EVENT", event); });
    },
    longer: () => { if (signedIn) inbox(); },
    end() {
      if (ending) return;
      ending = true;
      if (waiting.size) setTimeout(shut, LAST); else shut();
    },
  };
}
