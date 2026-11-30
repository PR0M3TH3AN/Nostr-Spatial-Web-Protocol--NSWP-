/**
 * Each identity's list of devices signed out (protocol/10-identity.md, "Signing a device out"; kind 37312,
 * `d` = `nswp-devices-out`), read from their relays when someone arrives by a pass a headset's own key made: at most
 * once a day for each identity, and kept on this device meanwhile. Only a read the relays answered counts for the
 * day: one that reached nobody is tried again after an hour. The grant's own expiry is the backstop meanwhile.
 *
 *   const out = createDevicesOut();
 *   out.known(identity);               // what was last read, for checking a pass now; undefined if never
 *   await out.ask(identity);           // read it, unless it was read in the last day
 *
 * What is kept is public: identities, the device keys they signed out, and when. Never anyone's own key.
 */
import { DEFAULT_RELAYS, DEVICES_OUT_D, DEVICES_OUT_KIND, isHex64, parseDevicesOut, type NostrEvent, queryRelays } from "@nswp/core";
import { askOwn } from "./relay-book.js";

/** How often one identity's list is read: once a day. */
export const DEVICES_OUT_EVERY_MS = 24 * 3600 * 1000;
/** How soon a read that reached no relay is tried again: an hour. One bad moment doesn't leave a device trusted for a day. */
export const DEVICES_OUT_RETRY_MS = 3600 * 1000;
/** The most identities whose lists are kept on this device; the longest unread go first. */
export const DEVICES_OUT_KEPT = 200;
const KEY = "nswp:devices-out";

type Kept = Record<string, { at: number; out: [string, number][] }>;

export interface DevicesOut {
  /** The list last read for this identity: each device key and the time before which its grants are refused. */
  known(identity: string): ReadonlyMap<string, number> | undefined;
  /**
   * Read this identity's list from their relays, unless it was read in the last day, or tried in the last hour
   * without reaching a relay: then what is known. Undefined where it has never been read and no relay answered.
   */
  ask(identity: string): Promise<ReadonlyMap<string, number> | undefined>;
}

export interface DevicesOutOptions {
  /** The usual relays, beside the identity's own. */
  relays?: string[];
  /** For tests: how relays are asked. Left out, the network is. */
  query?: typeof queryRelays;
  now?: () => number;
  /** For tests: where it is kept. Left out, this device's local storage. */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
}

export function createDevicesOut(opts: DevicesOutOptions = {}): DevicesOut {
  const now = opts.now ?? (() => Date.now());
  const store = (): Pick<Storage, "getItem" | "setItem"> | null => {
    if (opts.storage !== undefined) return opts.storage;
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  };
  let kept: Kept | null = null;
  const read = (): Kept => {
    if (kept) return kept;
    try {
      const got = JSON.parse(store()?.getItem(KEY) ?? "{}") as unknown;
      kept = got && typeof got === "object" && !Array.isArray(got) ? (got as Kept) : {};
    } catch {
      kept = {};
    }
    return kept;
  };
  const write = (): void => {
    const all = read();
    const names = Object.keys(all);
    if (names.length > DEVICES_OUT_KEPT) {
      for (const name of names.sort((a, b) => all[a]!.at - all[b]!.at).slice(0, names.length - DEVICES_OUT_KEPT)) delete all[name];
    }
    try {
      store()?.setItem(KEY, JSON.stringify(all));
    } catch {
      /* a private window: kept for this page only */
    }
  };
  /** When each identity was last tried without reaching a relay: not asked again for an hour. */
  const tried = new Map<string, number>();
  const asking = new Map<string, Promise<ReadonlyMap<string, number> | undefined>>();

  const known = (identity: string): ReadonlyMap<string, number> | undefined => {
    const entry = read()[identity];
    if (!entry || !Array.isArray(entry.out)) return undefined;
    return new Map(entry.out.filter((e) => Array.isArray(e) && isHex64(e[0]) && Number.isSafeInteger(e[1])));
  };

  return {
    known,
    ask(identity) {
      if (!isHex64(identity)) return Promise.resolve(undefined);
      const at = now();
      if (at - (read()[identity]?.at ?? 0) < DEVICES_OUT_EVERY_MS || at - (tried.get(identity) ?? -Infinity) < DEVICES_OUT_RETRY_MS) return Promise.resolve(known(identity));
      const already = asking.get(identity);
      if (already) return already;
      const going = askOwn({ kinds: [DEVICES_OUT_KIND], authors: [identity], "#d": [DEVICES_OUT_D] }, identity, { usual: opts.relays ?? DEFAULT_RELAYS, ...(opts.query ? { query: opts.query } : {}), now })
        .then((got) => {
          if (got.state === "unreached") {
            tried.set(identity, at);
            return known(identity);
          }
          // The newest of theirs that reads; none at all is a list with nobody on it.
          const newest = got.events.filter((e: NostrEvent) => e.pubkey === identity).sort((a, b) => b.created_at - a.created_at);
          let out = new Map<string, number>();
          for (const e of newest) {
            const parsed = parseDevicesOut(e, identity);
            if (parsed.ok) {
              out = parsed.value;
              break;
            }
          }
          read()[identity] = { at, out: [...out] };
          write();
          return out as ReadonlyMap<string, number>;
        })
        .catch(() => {
          tried.set(identity, at);
          return known(identity);
        })
        .finally(() => asking.delete(identity));
      asking.set(identity, going);
      return going;
    },
  };
}

let shared: DevicesOut | null = null;
/** This page's one reader, kept on this device. */
export function devicesOut(): DevicesOut {
  return (shared ??= createDevicesOut());
}
