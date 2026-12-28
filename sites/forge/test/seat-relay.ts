// The road's other side for tests: a relay with BitRelay's rules in memory, and an agent's program on it. With vitest's own clock.
import { vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, verifyEvent, type NostrEvent } from "@nswp/core";
import { HOUR_S } from "../src/seat.js";

const tag = (e: NostrEvent, k: string) => e.tags.find((t) => t[0] === k)?.[1];
/** In seconds, set by hand. */
export const time = { now: 1_900_000_000 };
export const now = () => time.now;
export const settle = () => vi.advanceTimersByTimeAsync(50);

/** BitRelay's rules that matter here, in memory: a sign-in, an open inbox before a message is taken, all of it again after a reconnect. */
export class Relay {
  events: NostrEvent[] = [];
  inboxes = new Map<string, number>();
  lines = new Set<Line>();
  refused: string[] = [];
  readonly socket = () => new Line(this) as unknown as WebSocket;
  drop() { for (const l of [...this.lines]) l.close(); }
}
class Line {
  readyState = 0;
  onopen?: () => void;
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  who = "";
  asked = false;
  readonly challenge = Math.random().toString(36);
  constructor(readonly relay: Relay) { setTimeout(() => { this.readyState = 1; relay.lines.add(this); this.onopen?.(); }, 1); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.relay.lines.delete(this); this.onclose?.(); }
  say(...m: unknown[]) { setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }, 1); }
  send(text: string) {
    const m = JSON.parse(text), { relay } = this, live = (e: NostrEvent) => Number(tag(e, "expiration")) > now();
    if (m[0] === "AUTH") { if (verifyEvent(m[1]) && tag(m[1], "challenge") === this.challenge) this.who = m[1].pubkey; return this.say("OK", m[1].id, !!this.who, ""); }
    if (m[0] === "REQ") {
      if (m[2]["#p"][0] !== this.who) { this.say("AUTH", this.challenge); return this.say("CLOSED", m[1], "auth-required: sign in"); }
      this.asked = true;
      for (const e of relay.events) if (live(e) && tag(e, "p") === this.who) this.say("EVENT", m[1], e);
      return;
    }
    const e = m[1] as NostrEvent, no = (why: string) => { relay.refused.push(why); this.say("OK", e.id, false, why); };
    if (!verifyEvent(e)) return no("invalid: signature");
    if (e.kind === 10050) relay.inboxes.set(e.pubkey, Number(tag(e, "expiration")));
    else if (e.kind === 5) relay.inboxes.delete(e.pubkey);
    else if (!((relay.inboxes.get(tag(e, "p")!) ?? 0) > now())) return no("blocked: the recipient has no open inbox");
    else if (!relay.events.some((x) => x.id === e.id)) {
      relay.events.push(e);
      for (const l of relay.lines) if (l.asked && l.who === tag(e, "p")) l.say("EVENT", "seat", e);
    }
    this.say("OK", e.id, true, "");
  }
}
/** An agent's program, straight on the relay. */
export function helper(relay: Relay, page: string) {
  const sk = crypto.getRandomValues(new Uint8Array(32)), pk = getPublicKey(sk), key = getConversationKey(sk, page);
  relay.inboxes.set(pk, now() + HOUR_S * 2);
  const put = (o: object, at = now()) => {
    const e = finalizeEvent({ kind: 1059, created_at: at, tags: [["p", page], ["expiration", String(now() + 300)]], content: nip44Encrypt(JSON.stringify(o), key) }, sk);
    relay.events.push(e);
    for (const l of relay.lines) if (l.asked && l.who === page) l.say("EVENT", "seat", e);
    return settle();
  };
  const got = () => relay.events.filter((e) => tag(e, "p") === pk).map((e) => JSON.parse(nip44Decrypt(e.content, key)));
  return { put, got, last: () => got().at(-1), told: (event: string) => got().find((o) => o.event === event), pk };
}
