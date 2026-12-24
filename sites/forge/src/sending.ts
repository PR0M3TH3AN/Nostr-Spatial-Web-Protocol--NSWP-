import { isHex64 } from "@nswp/core";
import { metadata, validId, type Entry, type Revision } from "./library.js";

/**
 * A save into the account that has begun and isn't finished: which version, and which of its pieces are there. Kept on
 * the device, so that the next try, or the next visit, goes on instead of starting over.
 */
export type Sending = {
  info: Revision;
  /** The hash of the packed world. The pieces belong together only while this is the same. */
  sum?: string;
  /** The slot its pieces are in, and the save that holds each: the first is written last. */
  base?: string;
  ids: (string | null)[];
  /** Its slots held a version that was let go: this many. They may only be written while this device may use them. */
  reused?: number;
  /** Versions made here on the way to this one that the account's list may not have. */
  over: string[];
  /** Saved while this one was on its way: it goes next. */
  then?: Wanted;
};
export type Wanted = { info: Revision; over: string[] };
/** Not finished, and worth another try by itself: a relay was slow or silent, or BitLogin takes no more this minute. */
export class Late extends Error {
  /** `after`: when it can go on, in ms, where that is known. */
  constructor(words: string, readonly after?: number) {
    super(words);
  }
}
/** No relay took it, and at least one said the account has no more room: asking again soon wouldn't help. */
export class Full extends Late {
  /** `after`: when there is room, where some was just made. */
  constructor(after = Date.now() + HOUR) {
    super("The relays that keep your account have no more room.", after);
  }
}
/** No relay took it, and at least one takes no more today. A relay's day ends at midnight UTC. */
export class Today extends Late {
  constructor(now = Date.now()) {
    super("Your relays take no more saves today.", (Math.floor(now / DAY) + 1) * DAY + 60_000);
  }
}
/** How a relay says no: `publishEvent` puts "rejected: " before the relay's own words. */
const words = (answer: string) => answer.replace(/^rejected: /i, "");
/** "restricted: the relay is full for today…" and "rate-limited: 200 new records today on BitRelay; more after 00:00 UTC…" */
export const saysToday = (answer: string) => /^(restricted|blocked|error|rate-limited): .*\btoday\b/i.test(words(answer));
/** A relay's answer that says so, as BitRelay ("restricted: your 5 MB on BitRelay is full…") and others word it. */
export const saysFull = (answer: string) =>
  !saysToday(answer) && /^(restricted|blocked|error|invalid): .*(\bfull\b|quota|out of (space|storage)|storage limit)/i.test(words(answer));

/** The account is full there, not the relay: "restricted: your 2 MB on BitRelay is full…" Only then does it help that an older version goes. */
export const saysMine = (answer: string) => saysFull(answer) && /\byour\b/i.test(words(answer));
/**
 * "auth-required: sign in as the author to use your BitLogin allowance": the free room that needs no signing in is used
 * up. It says the same when the day's saves are.
 */
export const saysAllowance = (answer: string) => /^auth-required: .*\ballowance\b/i.test(words(answer));

const HOUR = 3600_000, DAY = 24 * HOUR;
/** When this browser last had saves signed, for an hour: BitLogin counts them, and doesn't say how many are left. */
export class Signings {
  private here: number[] = [];
  constructor(private store?: Pick<Storage, "getItem" | "setItem">, private key = "") {}
  all(now = Date.now()): number[] {
    let kept: unknown;
    try {
      kept = JSON.parse(this.store?.getItem(this.key) ?? "null");
    } catch {
      /* Only what this page signed is known. */
    }
    // Other pages of this browser write here too.
    const all = Array.isArray(kept) ? [...kept.filter((t): t is number => Number.isFinite(t)), ...this.here] : this.here;
    return [...new Set(all)].filter((t) => t <= now && now - t < HOUR).sort((a, b) => a - b).slice(-120);
  }
  add(now = Date.now()) {
    const all = this.all(now);
    // Two in the same millisecond are two.
    let at = now;
    while (all.includes(at)) at--;
    this.here = [...all, at];
    try {
      this.store?.setItem(this.key, JSON.stringify(this.here));
    } catch {
      /* Full or closed storage. */
    }
  }
}

const MOST = 8;
/** The unfinished saves of one account. A device that can't keep them loses nothing but the head start. */
export class Unsent {
  constructor(private store: Pick<Storage, "getItem" | "setItem" | "removeItem">, private key: string) {}
  all(): Sending[] {
    try {
      const rows: unknown = JSON.parse(this.store.getItem(this.key) ?? "[]");
      return Array.isArray(rows) ? rows.flatMap((r) => read(r) ?? []) : [];
    } catch {
      return [];
    }
  }
  of(world: string) {
    return this.all().find((s) => s.info.world === world);
  }
  put(s: Sending) {
    const before = this.of(s.info.world), then = s.then ?? (before?.info.root === s.info.root ? before.then : undefined);
    this.write([{ ...s, ...(then ? { then } : {}) }, ...this.all().filter((o) => o.info.world !== s.info.world)].slice(0, MOST));
  }
  /** A version to send. While another one of its world is on its way (`going`), it waits behind that one. */
  want(next: Wanted, going?: string) {
    const now = this.of(next.info.world), same = now?.info.root === next.info.root && now.info.name === next.info.name && now.info.parent === next.info.parent;
    if (now && same) return now.then && this.write(this.all().map((s) => (s.info.world === now.info.world ? { ...s, then: undefined } : s)));
    if (now && going === now.info.root) this.put({ ...now, then: next });
    else this.put({ ...next, ids: [] });
  }
  /** Done with the one of this world, or given up. What was saved meanwhile is up next. */
  drop(world: string, all = false) {
    const rows = this.all(), gone = rows.find((s) => s.info.world === world), rest = rows.filter((s) => s !== gone);
    if (gone) this.write(gone.then && !all ? [{ ...gone.then, ids: [] }, ...rest] : rest);
  }
  private write(rows: Sending[]) {
    try {
      if (rows.length) this.store.setItem(this.key, JSON.stringify(rows));
      else this.store.removeItem(this.key);
    } catch {
      /* Full or closed storage: this save starts over next time. */
    }
  }
}
function wanted(row: unknown): Wanted | null {
  try {
    const s = row as Wanted, { event, address, ...info } = metadata(s.info as Entry);
    return Array.isArray(s.over) && s.over.every(isHex64) ? { info, over: s.over } : null;
  } catch {
    return null;
  }
}
function read(row: unknown): Sending | null {
  try {
    const s = row as Sending, now = wanted(s), then = s.then && wanted(s.then);
    if (!now || !Array.isArray(s.ids) || !s.ids.every((i) => i === null || isHex64(i))) return null;
    const begun = isHex64(s.sum) && typeof s.base === "string" && /^fg-v-/.test(s.base) && validId(s.base.slice(5));
    return { ...now, ...(then && then.info.world === now.info.world ? { then } : {}), ids: begun ? s.ids : [], ...(begun ? { sum: s.sum, base: s.base, ...(Number.isInteger(s.reused) && s.reused! > 0 && s.reused! <= 64 ? { reused: s.reused } : {}) } : {}) };
  } catch {
    return null;
  }
}
/** The versions between the last one the account confirmed and this one: made here, one after the other, none confirmed. */
export function unconfirmed(rows: Entry[], active: Entry | undefined): string[] {
  if (!active || active.event) return [];
  return rows.filter((r) => r.world === active.world && !r.event && r.parent === active.parent && r.date <= active.date).map((r) => r.root).slice(0, 64);
}
