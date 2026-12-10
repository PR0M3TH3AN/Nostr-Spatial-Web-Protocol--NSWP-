/**
 * Room-wide values a world's page holds and says to everyone in its room (`presence.say` / `presence.heard`;
 * protocol/06-rooms.md, "A world's own values"): a few named things each member holds, the latest of each, said over
 * the room's own connections and never a relay. Kept nowhere: what one member holds goes with them.
 *
 * The word on the wire: `val:<seq>:<name>=<json>`, on the channel the room's poses go on. That channel neither orders
 * nor tries again, so each value carries its sender's count for that name, a reader takes only a higher one, and a
 * value is said twice.
 */

/** A name: `<world>:<word>`, each part a-z, 0-9 and -, 32 characters in all at most. */
export const VALUE_NAME = /^([a-z0-9-]+):[a-z0-9-]+$/;
export const VALUE_NAME_LONGEST = 32;
/** The kit's own words on the same channel: no world's name may begin with them. */
export const VALUE_NAMES_KEPT: readonly string[] = ["juke", "room"];
/** The longest value, as JSON in UTF-8 bytes. */
export const VALUE_BYTES = 4096;
/** At most one value per name per second from one member: said later meanwhile, the latest goes at the second. */
export const VALUE_EVERY_MS = 1000;
/**
 * How many members' values of one name a member holds, the most recent; and so how many members tell a newcomer theirs
 * (each only while theirs is one of that many most recent it knows of). Keeps what a joiner receives bounded in a big
 * room: 64 values of a name, not one from everyone.
 */
export const VALUE_MEMBERS = 64;
/** How many names one member may hold at once, as read here: more are not taken. */
export const VALUE_NAMES_PER_MEMBER = 16;
/** A reader's allowance per member per name: a few at once (a rejoin, a newcomer's greeting), then one a second. */
export const VALUE_SAID = { burst: 4, perSecond: 1 } as const;

const encoder = new TextEncoder();

/** Whether `name` is one a world may say. */
export function valueName(name: unknown): name is string {
  if (typeof name !== "string" || name.length > VALUE_NAME_LONGEST) return false;
  const m = VALUE_NAME.exec(name);
  return !!m && !VALUE_NAMES_KEPT.includes(m[1]!);
}

/** A value as said: its JSON, or null where it isn't JSON or is longer than `VALUE_BYTES`. `null` is said as "null": gone. */
export function valueJson(value: unknown): string | null {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    return null;
  }
  if (typeof json !== "string") return null;
  // A UTF-8 byte is at least one character: a short one is short enough without counting.
  if (json.length * 3 > VALUE_BYTES && encoder.encode(json).length > VALUE_BYTES) return null;
  return json;
}

/** The word for the wire. */
export function valueWord(seq: number, name: string, json: string): string {
  return `val:${seq}:${name}=${json}`;
}

const WORD = /^val:(\d{1,12}):([a-z0-9:-]{3,32})=/;

/** A word read from the wire, or null for anything that isn't one, or is outside the limits. */
export function readValueWord(word: string): { seq: number; name: string; value: unknown } | null {
  if (word.length > VALUE_BYTES + 64) return null;
  const m = WORD.exec(word);
  if (!m || !valueName(m[2])) return null;
  const json = word.slice(m[0].length);
  if (json.length * 3 > VALUE_BYTES && encoder.encode(json).length > VALUE_BYTES) return null;
  try {
    return { seq: Number(m[1]), name: m[2]!, value: JSON.parse(json) as unknown };
  } catch {
    return null;
  }
}
