/**
 * A world's own values, said to its room, for a world drawn by an engine that isn't JavaScript's (docs/other-engines.md;
 * protocol/06-rooms.md, "A world's own values"). The very `presence.say` and `presence.heard` a Three.js world has
 * (room-say.ts), on the engine's one presence (engine-presence.ts): nothing of the room is written again here.
 *
 *   NSWP.roomSay("cyberspace:in", JSON.stringify({ hall: 3 }));  // true if said
 *   NSWP.roomHear("cyberspace:in");                             // once: from now on its values are kept for the engine
 *   for (const [name, who, value] of JSON.parse(NSWP.roomHeard())) ...  // every frame while hearing anything
 *
 * What is heard waits in a list of its own, not the menu's events: only the latest of each name from each member,
 * so a hall of many members that all change at once can't crowd anything out, and the engine reads what is so now.
 */
import { enginePresence } from "./engine-presence.js";
import { valueName } from "./room-values.js";

/** The names the engine hears, and how to stop each (null until the presence is made). */
const hearing = new Map<string, (() => void) | null>();
/** What was heard since the engine last asked: the latest for each name and member, oldest first. */
const heardSince = new Map<string, [name: string, who: string, value: unknown]>();
/** At most this many waiting (a name and a member each); the oldest goes first past it. */
export const ENGINE_HEARD_MOST = 1024;

const keepHeard = (name: string, who: string, value: unknown): void => {
  const key = `${name}\n${who}`;
  // The latest only, moved to the end: the engine reads what is so now, in the order it changed.
  heardSince.delete(key);
  heardSince.set(key, [name, who, value]);
  if (heardSince.size > ENGINE_HEARD_MOST) heardSince.delete(heardSince.keys().next().value!);
};

/** Each name the engine asked to hear, heard from the presence once there is one. */
const attach = (): void => {
  const presence = enginePresence();
  if (!presence) return;
  for (const [name, stop] of hearing) if (!stop) hearing.set(name, presence.heard(name, (who, value) => keepHeard(name, who, value)));
};

/**
 * Say a value of the world's own to everyone in the room, and to anyone who joins later. `value` is its JSON, as text
 * (`JSON.stringify` in GDScript); `"null"` holds it no more. False, and nothing said, where it isn't JSON, is outside
 * the limits (protocol/06-rooms.md), or no room is joined.
 */
export function roomSay(name: unknown, value: unknown): boolean {
  if (!valueName(name) || typeof value !== "string") return false;
  let read: unknown;
  try {
    read = JSON.parse(value);
  } catch {
    return false;
  }
  attach();
  return enginePresence()?.say(name, read) ?? false;
}

/**
 * Hear a name from now on: each member's value of it waits for `roomHeard()`, at once for each held now, then each
 * new one, and null when they let it go, leave or drop, or when this visitor leaves. Stays through leaving and joining
 * again. Asked before the world has its menu, it is heard once there is one. False for a name that isn't one.
 */
export function roomHear(name: unknown): boolean {
  if (!valueName(name)) return false;
  if (!hearing.has(name)) hearing.set(name, null);
  attach();
  return true;
}

/** Hear a name no more; what waited of it goes too. */
export function roomUnhear(name: unknown): void {
  if (typeof name !== "string") return;
  hearing.get(name)?.();
  hearing.delete(name);
  for (const [key, [n]] of heardSince) if (n === name) heardSince.delete(key);
}

/**
 * What was heard since the engine last asked, as JSON: a list of `[name, who, value]`, `who` the member's session key
 * and `value` what they said (null once they stopped), oldest change first. Ask every frame while hearing anything.
 */
export function roomHeard(): string {
  attach();
  if (!heardSince.size) return "[]";
  const out = JSON.stringify([...heardSince.values()]);
  heardSince.clear();
  return out;
}
