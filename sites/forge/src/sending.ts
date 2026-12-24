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
  /** Versions made here on the way to this one that the account's list may not have. */
  over: string[];
};
/** Not finished, and worth another try by itself: a relay was slow or silent, or BitLogin takes no more this minute. */
export class Late extends Error {}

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
    this.write([s, ...this.all().filter((o) => o.info.world !== s.info.world)].slice(0, MOST));
  }
  drop(world: string) {
    const all = this.all(), rest = all.filter((s) => s.info.world !== world);
    if (rest.length !== all.length) this.write(rest);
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
function read(row: unknown): Sending | null {
  try {
    const s = row as Sending, { event, address, ...info } = metadata(s.info as Entry);
    if (!Array.isArray(s.ids) || !s.ids.every((i) => i === null || isHex64(i)) || !Array.isArray(s.over) || !s.over.every(isHex64)) return null;
    const begun = isHex64(s.sum) && typeof s.base === "string" && /^fg-v-/.test(s.base) && validId(s.base.slice(5));
    return { info, over: s.over, ids: begun ? s.ids : [], ...(begun ? { sum: s.sum, base: s.base } : {}) };
  } catch {
    return null;
  }
}
/** The versions between the last one the account confirmed and this one: made here, one after the other, none confirmed. */
export function unconfirmed(rows: Entry[], active: Entry | undefined): string[] {
  if (!active || active.event) return [];
  return rows.filter((r) => r.world === active.world && !r.event && r.parent === active.parent && r.date <= active.date).map((r) => r.root).slice(0, 64);
}
