/**
 * What this device saved into an account, and what it deleted there: addresses and times, never a name. The list of an
 * account's worlds is one record, and two devices that write it at the same moment leave the one's version out of it. The
 * device that saved it notices, and puts it back (`Cloud.mend`).
 */
import { isHex64 } from "@nswp/core";
import { validId } from "./library.js";

/** A version saved here, and the date it has in the list. */
export type Saved = { world: string; event: string; at: number };
/** A world deleted here: `at` is when, as the account's list says it. */
export type Gone = { world: string; at: number };
const MOST = 200;
const time = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;

export class SavedHere {
  /** What was tried on this visit already: each is put back once, then it rests. */
  readonly once = new Set<string>();
  /** `key`: under the account's own prefix, so that it goes with what the account has on this device. */
  constructor(private store: Pick<Storage, "getItem" | "setItem" | "removeItem">, private key: string) {}
  private read(): { saved: Saved[]; gone: Gone[] } {
    try {
      const o = JSON.parse(this.store.getItem(this.key) ?? "{}");
      return {
        saved: (Array.isArray(o.saved) ? o.saved : []).filter((r: unknown[]) => Array.isArray(r) && validId(r[0]) && isHex64(r[1]) && time(r[2])).map(([world, event, at]: [string, string, number]) => ({ world, event, at })),
        gone: (Array.isArray(o.gone) ? o.gone : []).filter((r: unknown[]) => Array.isArray(r) && validId(r[0]) && time(r[1])).map(([world, at]: [string, number]) => ({ world, at })),
      };
    } catch {
      return { saved: [], gone: [] };
    }
  }
  private write(saved: Saved[], gone: Gone[]) {
    try {
      if (!saved.length && !gone.length) this.store.removeItem(this.key);
      else this.store.setItem(this.key, JSON.stringify({ saved: saved.slice(0, MOST).map((s) => [s.world, s.event, s.at]), gone: gone.slice(0, MOST).map((g) => [g.world, g.at]) }));
    } catch {
      /* A full device. Then only the account knows. */
    }
  }
  get saved() { return this.read().saved; }
  get gone() { return this.read().gone; }
  /** The account has shown it, whole. Saved again after it was deleted here: that deletion is over. */
  add(one: Saved) {
    const { saved, gone } = this.read();
    this.write([one, ...saved.filter((s) => s.event !== one.event)], gone.filter((g) => g.world !== one.world));
  }
  /** Deleted here, with every version it had: none of them comes back from this device. */
  deleted(one: Gone) {
    const { saved, gone } = this.read();
    this.write(saved.filter((s) => s.world !== one.world), [one, ...gone.filter((g) => g.world !== one.world)]);
  }
  /** Somebody took these away on purpose, or there is nothing left to be said about them. */
  forget(events: Iterable<string>, worlds: Iterable<string> = []) {
    const { saved, gone } = this.read(), e = new Set(events), w = new Set(worlds);
    if (saved.some((s) => e.has(s.event)) || gone.some((g) => w.has(g.world))) this.write(saved.filter((s) => !e.has(s.event)), gone.filter((g) => !w.has(g.world)));
  }
}
