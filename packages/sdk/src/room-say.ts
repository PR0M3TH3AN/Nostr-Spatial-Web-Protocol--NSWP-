import { valueJson, valueName, valueWord, VALUE_EVERY_MS, VALUE_MEMBERS } from "./room-values.js";

/**
 * `presence.say` and `presence.heard` (room-values.ts; protocol/06-rooms.md, "A world's own values"): what this page
 * holds and says to its room, and what the others hold, as the latest of each by name. Outlives a room: the page's
 * handlers stay through `leave()` and a new `join`, and what it holds is said again in the new room by itself. What
 * the others held is let go with the room, each told as `null`.
 */
export interface RoomSay {
  /** Say `value` under `name` to everyone in the room now, and to later joiners; `null` holds it no more. */
  /** With roomOnly the value expires when leaving, before a new room can hear it. */
  say(name: string, value: unknown, options?: { roomOnly?: boolean }): boolean;
  /** Be told each member's value of `name`: at once for each held now, then each new one, `null` when it goes. */
  heard(name: string, fn: (sessionPubkey: string, value: unknown) => void): () => void;
  /** A room joined: what this page holds is said in it, and its members' values are read from it. */
  attach(session: RoomSayLine): void;
  /** The room left: each member's value is told gone, and nothing more is said until the next is joined. */
  left(): void;
}

/** What of a room this needs (RoomSession). */
export interface RoomSayLine {
  tellValue(word: string, to?: string): void;
  on(event: "value", fn: (member: { pubkey: string }, name: string, value: unknown) => void): () => void;
  on(event: "member", fn: (member: { pubkey: string }) => void): () => void;
  on(event: "leave", fn: (member: { pubkey: string }) => void): () => void;
}

export function createRoomSay(o: { now?: () => number; later?: (fn: () => void, ms: number) => unknown; cancel?: (t: unknown) => void } = {}): RoomSay {
  const now = o.now ?? (() => Date.now());
  const later = o.later ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = o.cancel ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  /** One count for every value said, so each is newer than the last of its name, in this room and the next. */
  let count = 0;
  let line: RoomSayLine | null = null;
  /** What this page holds, by name: its JSON, and when it last changed (to rank it for newcomers). */
  const own = new Map<string, { json: string; changedAt: number; roomOnly: boolean }>();
  /** When a name was last said, held or let go: no oftener than once a second each. */
  const sentAt = new Map<string, number>();
  const pending = new Map<string, unknown>();
  /** What the others hold, by name and their session key, and when it was heard. */
  const held = new Map<string, Map<string, { value: unknown; at: number }>>();
  const handlers = new Map<string, Set<(pubkey: string, value: unknown) => void>>();

  const tell = (name: string, pubkey: string, value: unknown) => {
    for (const fn of [...(handlers.get(name) ?? [])]) {
      try {
        fn(pubkey, value);
      } catch (err) {
        console.error("nswp-sdk heard listener failed", err);
      }
    }
  };
  /** Say the latest of `name` now: what is held, or that it is held no more. */
  const send = (name: string) => {
    pending.delete(name);
    if (!line) return;
    const mine = own.get(name);
    sentAt.set(name, now());
    line.tellValue(valueWord(++count, name, mine ? mine.json : "null"));
  };
  const soon = (name: string) => {
    if (pending.has(name)) return;
    const wait = (sentAt.get(name) ?? -Infinity) + VALUE_EVERY_MS - now();
    if (wait <= 0) return send(name);
    pending.set(name, later(() => send(name), wait));
  };
  const forgetHeard = () => {
    for (const [name, members] of held) {
      for (const pubkey of [...members.keys()]) {
        members.delete(pubkey);
        tell(name, pubkey, null);
      }
    }
    held.clear();
  };

  return {
    say(name, value, options) {
      const roomOnly = !!options?.roomOnly;
      if (!line || !valueName(name)) return false;
      const json = valueJson(value);
      if (json === null) return false;
      const was = own.get(name);
      if (json === "null") {
        if (!was) return true;
        own.delete(name);
      } else {
        if (was?.json === json && was.roomOnly === roomOnly) return true;
        own.set(name, { json, changedAt: now(), roomOnly });
      }
      soon(name);
      return true;
    },
    heard(name, fn) {
      if (!valueName(name) || typeof fn !== "function") return () => {};
      const set = handlers.get(name) ?? new Set();
      handlers.set(name, set);
      set.add(fn);
      for (const [pubkey, h] of [...(held.get(name) ?? [])]) {
        try {
          fn(pubkey, h.value);
        } catch (err) {
          console.error("nswp-sdk heard listener failed", err);
        }
      }
      return () => void set.delete(fn);
    },
    attach(session) {
      if (line) for (const [name, h] of own) if (h.roomOnly) own.delete(name);
      forgetHeard();
      for (const t of pending.values()) cancel(t);
      pending.clear();
      line = session;
      const mine = () => line === session;
      // What this page holds, said again in the new room by itself.
      for (const name of own.keys()) send(name);
      session.on("value", (m, name, value) => {
        if (!mine()) return;
        const members = held.get(name) ?? new Map<string, { value: unknown; at: number }>();
        if (value === null) {
          if (members.delete(m.pubkey)) tell(name, m.pubkey, null);
          return;
        }
        held.set(name, members);
        members.set(m.pubkey, { value, at: now() });
        // Only the most recent so many of a name are held: the one longest unchanged is let go, and told so.
        if (members.size > VALUE_MEMBERS) {
          let oldest: string | null = null;
          let at = Infinity;
          for (const [k, h] of members) if (k !== m.pubkey && h.at < at) [oldest, at] = [k, h.at];
          if (oldest !== null) {
            members.delete(oldest);
            tell(name, oldest, null);
          }
        }
        tell(name, m.pubkey, value);
      });
      // A newcomer is told what this page holds: each name only while it is one of the most recent so many this page
      // knows of, so in a big room a newcomer hears a name from that many members, not from everyone.
      session.on("member", (m) => {
        if (!mine()) return;
        for (const [name, h] of own) {
          let newer = 0;
          for (const other of held.get(name)?.values() ?? []) if (other.at > h.changedAt) newer++;
          if (newer < VALUE_MEMBERS) session.tellValue(valueWord(++count, name, h.json), m.pubkey);
        }
      });
      session.on("leave", (m) => {
        if (!mine()) return;
        for (const [name, members] of held) if (members.delete(m.pubkey)) tell(name, m.pubkey, null);
      });
    },
    left() {
      line = null;
      for (const [name, h] of own) if (h.roomOnly) own.delete(name);
      for (const t of pending.values()) cancel(t);
      pending.clear();
      forgetHeard();
    },
  };
}
