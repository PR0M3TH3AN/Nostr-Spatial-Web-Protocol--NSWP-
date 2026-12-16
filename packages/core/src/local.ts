/**
 * Local copies: for someone trying their sites on their own machine before
 * they are deployed.
 *
 * A world is built for its real address, and every door, announcement and
 * pass names that address. On a developer's machine the same build is served
 * from somewhere else (`http://localhost:4301/`), and a door followed there
 * would otherwise lead out to the deployed site. So a development server may
 * publish a map, real address to local copy, and a page reads it and follows
 * it at the last moment: when it sends the visitor's browser somewhere.
 *
 * Nothing else changes. What a door says, what an Airlock checks and shows,
 * and what an announcement is signed over are all still the real address.
 * And a deployed site never asks for a map at all: only a page that is itself
 * on a local address does. So the same build that was tried locally goes live
 * with every link leading to the real place.
 *
 * "Local" is about the host, not about http or https. A development server
 * may serve its copies over https with a certificate made on that machine, so
 * that a phone or a headset on the same network is given what a browser
 * gives only to a secure page: its cryptography, a microphone, a headset
 * session. What makes a page local is that its host is `localhost` or an
 * address only this machine or this network can reach. No real site is ever
 * at one.
 */

/** Where a development server publishes its map. */
export const LOCAL_MAP_PATH = "/.well-known/nswp-local.json";
/**
 * Where a development server tells its pages that a site's build has changed (`scripts/serve-local.mjs`): server-sent
 * events, one `built` each time. A deployed site has nothing there, and only a page on a local host asks.
 */
export const LOCAL_BUILD_PATH = "/.well-known/nswp-build";
/**
 * How long a map may be in coming before the console says so, in milliseconds. On a local host the map is always
 * waited for: never given up on for the real address (2026-12-16, below).
 */
export const LOCAL_MAP_WAIT = 2000;
/** The most entries a map may have. */
export const LOCAL_MAP_LIMIT = 64;

export type LocalMap = ReadonlyMap<string, string>;
/** The longest address that is followed to a local copy: far longer than any arrival, with a pass and settings in it. */
const FOLLOWED_MOST = 16384;

/**
 * Whether a host is one only this machine or this network can reach:
 * localhost, a loopback address, or a private or link-local IPv4 address.
 */
export function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h === "::1") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, b, Number(m[3]), Number(m[4])].some((n) => n > 255)) return false;
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * Whether a page's host is one the kit's own local serving uses, and nothing more: where something only for the
 * builder may happen, such as an unsigned item tried before it is published (`TRYING_MAKER`;
 * docs/backlog/items-made-by-strangers.md). Exactly `localhost`, `127.0.0.1`, `::1`, a name under `.localhost` or
 * `.test` (both reserved, never a public site), and a private network address of the kinds
 * `scripts/serve-local.mjs --lan --https` serves on (scripts/lan-address.mjs: 192.168/16, 10/8, 172.16/12), so a
 * headset on the same network can try it against a build there. Not the rest of 127/8 or a link-local address, as
 * `isLocalHost` takes them, and never a public name or address.
 */
export function isTryingHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h === "127.0.0.1" || h === "::1") return true;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.(localhost|test)$/.test(h)) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if ([a, b, c, d].some((n) => n > 255) || m.slice(1).some((p) => p.length > 1 && p.startsWith("0"))) return false;
  return (a === 192 && b === 168) || a === 10 || (a === 172 && b >= 16 && b <= 31);
}

/**
 * An address, or null if it isn't one. `most` is how long it may be: a map's own entries are short, and an address
 * being followed may be as long as an arrival makes it.
 */
function originOf(text: unknown, most = 300): URL | null {
  if (typeof text !== "string" || text.length > most) return null;
  try {
    const u = new URL(text);
    return u.username || u.password ? null : u;
  } catch {
    return null;
  }
}

/**
 * A map as a server gave it, with everything doubtful left out: each real
 * address must be an https origin, and each local copy an http or https
 * origin on a host that is local. So a map can only ever lead to this machine
 * or this network, never out to some third place.
 */
export function cleanLocalMap(input: unknown): LocalMap {
  const out = new Map<string, string>();
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [real, local] of Object.entries(input as Record<string, unknown>)) {
    if (out.size >= LOCAL_MAP_LIMIT) break;
    const from = originOf(real);
    const to = originOf(local);
    if (!from || !to) continue;
    if (from.protocol !== "https:" || isLocalHost(from.hostname)) continue;
    if ((to.protocol !== "http:" && to.protocol !== "https:") || !isLocalHost(to.hostname)) continue;
    out.set(from.origin, to.origin);
  }
  return out;
}

/** The same address at its local copy, if the map has one for its origin. Anything else comes back as it was. */
export function mapToLocal(url: string, map: LocalMap): string {
  if (!map.size) return url;
  const u = originOf(url, FOLLOWED_MOST);
  const to = u && map.get(u.origin);
  return to ? `${to}${url.slice(u.origin.length)}` : url;
}

/** The other way: a local copy's address as the real one. */
export function mapFromLocal(url: string, map: LocalMap): string {
  if (!map.size) return url;
  const u = originOf(url, FOLLOWED_MOST);
  if (!u) return url;
  for (const [real, local] of map) if (local === u.origin) return `${real}${url.slice(u.origin.length)}`;
  return url;
}

const NONE: LocalMap = new Map();
let loading: Promise<LocalMap> | undefined;
/** What this page's own server said at LOCAL_MAP_PATH, as it came: asked for once, and only on a local host. */
let localServerSaid: Promise<unknown> | undefined;
function localSaid(): Promise<unknown> {
  if (localServerSaid) return localServerSaid;
  if (!onLocalHost() || typeof fetch !== "function") return (localServerSaid = Promise.resolve(null));
  localServerSaid = (async () => {
    try {
      const res = await fetch(LOCAL_MAP_PATH, { cache: "no-store", credentials: "omit" });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  })();
  return localServerSaid;
}

/** Whether this page is one that may follow a map: on a local host, over http or https. */
export function onLocalHost(): boolean {
  try {
    return typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:") && isLocalHost(location.hostname);
  } catch {
    return false;
  }
}

/**
 * This page's map: empty anywhere but on a local host, and empty there too
 * unless its server publishes one. Asked for once, as early as anything calls
 * this, so that it is there by the time a door is taken.
 */
export function localMap(): Promise<LocalMap> {
  if (loading) return loading;
  return (loading = localSaid().then((d) => (d ? cleanLocalMap(d) : NONE)));
}

/**
 * Where the owner's Sessions relay is carried on this page's own address (`scripts/serve-local.mjs
 * --sessions-relay`; docs/local-server.md), as the map's `sessionsRelay` names it: `wss://<this host>/<path>`. Only
 * for a page on a local host over https (a page's browser refuses plain ws), and only a short path of letters,
 * figures and dashes. Null everywhere else, a deployed site above all.
 */
export function sessionsRelayAt(served: unknown, page: { protocol: string; host: string; hostname: string }): string | null {
  const path = served && typeof served === "object" && !Array.isArray(served) ? (served as Record<string, unknown>).sessionsRelay : undefined;
  if (typeof path !== "string" || !/^\/[a-z0-9-]{1,40}$/.test(path)) return null;
  if (page.protocol !== "https:" || !isLocalHost(page.hostname)) return null;
  return `wss://${page.host}${path}`;
}

/** This page's Sessions relay, if its own server carries one (`sessionsRelayAt`); null where it doesn't. */
export async function sessionsRelayHere(): Promise<string | null> {
  const d = await localSaid();
  try {
    return sessionsRelayAt(d, location);
  } catch {
    return null;
  }
}

/**
 * The map, once it has come: on a local host it is always waited for. Before 2026-12-16 a map later than two seconds
 * was given up on and the real address used, for good: a page busy starting a 3D engine under a trial, its signer
 * frame made early, framed the live sign-in address (bitlogin.network) from a development server, and a door could
 * lead out to the live site. Now a late map is said in the console (once per address, after LOCAL_MAP_WAIT) and
 * still waited for. Only a server that answers with no map, or not at all (the request fails), leaves an address as
 * it is: then nothing on this machine stands for it.
 */
function mapSoon(url: string): Promise<LocalMap> {
  const asked = localMap();
  if (!onLocalHost()) return asked;
  let came = false;
  const late = setTimeout(() => {
    if (!came) console.warn(`[nswp] local map late: still waiting for it before ${url}`);
  }, LOCAL_MAP_WAIT);
  return asked.then((map) => {
    came = true;
    clearTimeout(late);
    return map;
  });
}

/** Where to really send the browser for `url`: its local copy on a development server, itself everywhere else. */
export async function toLocal(url: string): Promise<string> {
  return mapToLocal(url, await mapSoon(url));
}

/** What a local copy's address stands for: the real one. Everywhere else, the address itself. */
export async function fromLocal(url: string): Promise<string> {
  return mapFromLocal(url, await mapSoon(url));
}

/** For tests: forget what was loaded, or say what the map is. */
export function setLocalMap(map: LocalMap | undefined, o: { sessionsRelay?: string } = {}): void {
  loading = map ? Promise.resolve(map) : undefined;
  localServerSaid = map ? Promise.resolve(o.sessionsRelay ? { sessionsRelay: o.sessionsRelay } : null) : undefined;
}
