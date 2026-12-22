/**
 * Fetching someone else's file by its hash (protocol/17-items.md, "Where a file is fetched from").
 *
 * The owner, 2026-12-04: "Their worlds can host items they make and anyone on anyworld if they are allowed should be
 * able to use them". So a file is asked for first at the address its note names, then by its hash on the file hosts
 * on the viewer's own list (their kind 10063 list, read from relays by their key) and the kit's default
 * (`FILE_HOSTS`). The address is a stranger's word, so it is asked only where it names the file by its hash, on a
 * public name and the default port (`hintProblem`); and whatever comes is taken only if its bytes have the hash.
 *
 * The stricter choice is the visitor's own: "Only load files from hosts I use" keeps every file to their list and the
 * kit's default. A guest has no list of their own: only `FILE_HOSTS`.
 */
import { DEFAULT_RELAYS, FILE_HOST_LIST_KIND, FILE_HOSTS, fileAt, onceEachHost, hintProblem, isTryingHost, onFileHost, parseFileHostList, queryRelays } from "@nswp/core";
import { sha256 as hash } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { askSoon } from "./relay-book.js";
import { arrivedSettings, reportSettings } from "./settings.js";

const OWN_HOSTS_KEY = "nswp:files-own-hosts";
const watchers = new Set<() => void>();
let ownOnly: boolean | null = null;

const keep = (on: boolean): void => {
  try {
    if (on) globalThis.localStorage?.setItem(OWN_HOSTS_KEY, "on");
    else globalThis.localStorage?.removeItem(OWN_HOSTS_KEY);
  } catch {
    /* a private window: for this page only */
  }
};

/**
 * Whether this visitor loads other people's files only from the file hosts they use (and the kit's own), the stricter
 * choice. Off unless they turned it on: files come from where their notes say. Turning it on goes with them, as their
 * other settings do, and a link or a client may turn it on for them; nothing turns it off but their own press. The old
 * switch's `filesAnywhere: false` is not read: every visitor who never touched it sent it.
 */
export function ownHostsOnly(): boolean {
  if (ownOnly !== null) return ownOnly;
  const came = arrivedSettings().filesOwnHosts;
  let kept: string | null = null;
  try {
    kept = globalThis.localStorage?.getItem(OWN_HOSTS_KEY) ?? null;
  } catch {
    /* nothing kept */
  }
  ownOnly = came === true || kept === "on";
  if (came === true) keep(true);
  reportSettings(
    "files-own-hosts",
    () => (ownHostsOnly() ? { filesOwnHosts: true } : {}),
    (now) => void (now.filesOwnHosts === true && ownOnly !== true && setOwnHostsOnly(true)),
  );
  return ownOnly;
}

/** Keep other people's files to the hosts this visitor uses, or let them come from where their notes say again. */
export function setOwnHostsOnly(on: boolean): void {
  const was = ownHostsOnly();
  ownOnly = on;
  keep(on);
  // Told only of a change: the same choice said again asks nothing afresh.
  if (was !== on) for (const fn of watchers) fn();
}

/** The older name, turned round: true unless the visitor keeps files to their own hosts. */
export function filesAnywhere(): boolean {
  return !ownHostsOnly();
}

/** The older name, turned round: `setOwnHostsOnly(!on)`. */
export function setFilesAnywhere(on: boolean): void {
  setOwnHostsOnly(!on);
}

/** Be told when the switch changes, or the viewer's own list arrives. Returns how to stop. */
export function onFileHostsChange(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** For tests: forget the switch and the viewer's list, so both are read afresh. */
export function forgetFileHosts(): void {
  ownOnly = null;
  own = null;
}

export interface FileHostsOptions {
  relays?: string[];
  query?: typeof queryRelays;
  now?: () => number;
}

/** The viewer's own list: whose it is, what it holds once read, and the asking for it. */
let own: { pubkey: string; hosts: string[]; asked: Promise<string[]> } | null = null;

/**
 * Read the file hosts this viewer keeps their files on, from their kind 10063 list: once for each key, and kept
 * for the visit. Null (a guest) leaves only the kit's own. What is read is what `fileHosts()` gives from then on.
 */
export function learnFileHosts(pubkey: string | null, opts: FileHostsOptions = {}): Promise<string[]> {
  if (!pubkey || !/^[0-9a-f]{64}$/.test(pubkey)) {
    own = null;
    return Promise.resolve([]);
  }
  if (own?.pubkey === pubkey) return own.asked;
  let heard = false;
  const mine: NonNullable<typeof own> = {
    pubkey,
    hosts: [],
    // Used as soon as a relay has given it; a newer one from a slower relay takes its place.
    asked: askSoon({ kinds: [FILE_HOST_LIST_KIND], authors: [pubkey], limit: 4 }, { own: [], usual: opts.relays ?? DEFAULT_RELAYS, ...(opts.query ? { query: opts.query } : {}), timeoutMs: 4000, ...(opts.now ? { now: opts.now } : {}) }, (got) => {
      const hosts = parseFileHostList(got?.events ?? [], pubkey);
      const same = heard && hosts.join() === mine.hosts.join();
      heard = true;
      mine.hosts = hosts;
      if (own === mine && !same) for (const fn of watchers) fn();
    }).then(() => mine.hosts),
  };
  own = mine;
  return mine.asked;
}

/** The viewer's list, as it is known now: the hosts their own sign-in address keeps their files on, then `FILE_HOSTS`. */
export function fileHosts(): string[] {
  return [...new Set([...(own?.hosts ?? []), ...FILE_HOSTS])];
}

/** This page's own host name, or "": for a file the page itself serves, named by its path alone. */
const pageHostName = (): string => {
  try {
    return globalThis.location?.hostname ?? "";
  } catch {
    return "";
  }
};

/** This page's own origin, or "" where there is none to know (outside a browser). */
const pageOrigin = (): string => {
  try {
    const at = globalThis.location?.origin;
    return at && at !== "null" ? at : "";
  } catch {
    return "";
  }
};

/**
 * Whether the address a note gives beside a file's hash may be asked (`hintProblem`, core). A world on the builder's
 * own machine (`isTryingHost`) still asks its own files there, at its own address and port, though that isn't a
 * public name.
 */
export function hintAsked(hint: string, sha256: string, origin: string = pageOrigin()): boolean {
  const problem = hintProblem(hint, sha256);
  if (!problem) return true;
  if (problem !== "name" && problem !== "port") return false;
  try {
    const u = new URL(hint);
    return !!origin && u.origin === origin && isTryingHost(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Whether the place a file says it is kept is somewhere this viewer chose not to load files from: off their own list,
 * with "Only load files from hosts I use" on. Such a file is still asked for by its hash from the hosts on their list.
 */
export function keptElsewhere(hint: string): boolean {
  return ownHostsOnly() && !onFileHost(hint, fileHosts());
}

export interface FetchByHashOptions {
  /** The most bytes taken. */
  most?: number;
  /** Fetch an address's bytes: the browser's own, with nothing sent with it, unless given. */
  fetchBytes?: (url: string) => Promise<Uint8Array | null>;
  /** Whose own list is used, read first if it hasn't been: the signed-in viewer's key, or null for a guest. */
  viewer?: string | null;
  hosts?: FileHostsOptions;
}

/** How long a file is waited for, at one address. */
const FETCH_MS = 30_000;

async function fetchWithin(url: string, most: number): Promise<Uint8Array | null> {
  try {
    // Nothing of the viewer's goes with it, it may not be sent on somewhere else, and it isn't waited for for ever.
    const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: AbortSignal.timeout(FETCH_MS) });
    if (!res.ok) return null;
    const stated = Number(res.headers.get("content-length") ?? 0);
    if (stated > most) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length <= most ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * The addresses a file is asked for at, in order: the note's own address first where it may be asked (`hintAsked`),
 * and, with the stricter choice on, only where it is on the visitor's list; then each listed host, by the hash. A host
 * under two names (core `SAME_FILES`) is asked under one of them only.
 */
export function addressesFor(sha256: string, hint: string, hosts: readonly string[] = fileHosts(), own: boolean = ownHostsOnly(), origin: string = pageOrigin()): string[] {
  const at = hosts.map((host) => fileAt(host, sha256, hint));
  const useHint = !!hint && hintAsked(hint, sha256, origin) && (!own || onFileHost(hint, hosts));
  // One host under two names (the Grove while it moves) is asked once: the same files are behind both.
  return onceEachHost(useHint ? [hint, ...at] : at);
}

/**
 * Why a file didn't come, as the Bag card and a person's card say it (docs/plans/item-files-from-their-makers.md,
 * section 6): kept only somewhere the visitor chose not to load files from; named at an address that isn't the file's
 * own (not by its hash, or not a public name on the default port); its site didn't answer, or doesn't let other
 * worlds read it (a page can't tell those two apart); or what came isn't the file its maker signed.
 */
export type FileCause = "elsewhere" | "not-own" | "missing" | "wrong";

/** Why a file didn't come, and the host it is kept at (or the one that sent the wrong file): "" where none is known. */
export interface FileFault {
  cause: FileCause;
  host: string;
}

/** What asking for a file came to: its bytes, or null; and whether something came that wasn't it. */
export interface Fetched {
  bytes: Uint8Array | null;
  /** Something came that was too big, or didn't have the hash: asking the same places again would get the same. */
  wrong: boolean;
  /** Why it didn't come, where it didn't: null where it did. */
  fault: FileFault | null;
}

/** An address's host name, or "". */
const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

/** The words for why a file didn't come: one plain line, the same wherever a box is shown. */
export function fileFaultLine(fault: FileFault): string {
  const at = fault.host || "where its maker keeps it";
  switch (fault.cause) {
    case "elsewhere":
      return `Kept at ${at}, and you load files only from hosts you use. "Only load files from hosts I use", under People, turned off would fetch it.`;
    case "not-own":
      return "Its maker named its file at an address that isn't the file's own, so it isn't fetched from there.";
    case "missing":
      return `Its file didn't come from ${at} just now. Its site may be down, or may not let other worlds read it.`;
    case "wrong":
      return `The file at ${at} isn't the one its maker signed.`;
  }
}

/** Why a file named at `hint` didn't come, where nothing wrong came: the first of the causes that holds. */
function faultOf(sha256: string, hint: string, origin: string): FileFault {
  const host = hostOf(hint);
  if (hint && !hintAsked(hint, sha256, origin)) return { cause: "not-own", host };
  if (keptElsewhere(hint)) return { cause: "elsewhere", host };
  return { cause: "missing", host };
}

/** `fetchByHash`, saying whether something wrong came. */
export async function fetchByHashSaying(sha256: string, hint: string, opts: FetchByHashOptions = {}): Promise<Fetched> {
  if (!/^[0-9a-f]{64}$/.test(sha256)) return { bytes: null, wrong: false, fault: { cause: "not-own", host: hostOf(hint) } };
  const most = opts.most ?? Infinity;
  if (opts.viewer !== undefined) await learnFileHosts(opts.viewer, opts.hosts);
  const get = opts.fetchBytes ?? ((url: string) => fetchWithin(url, most));
  let wrongAt = "";
  for (const url of addressesFor(sha256, hint)) {
    const bytes = await get(url).catch(() => null);
    if (bytes && bytes.length <= most && bytesToHex(hash(bytes)) === sha256) return { bytes, wrong: false, fault: null };
    if (bytes && !wrongAt) wrongAt = url;
  }
  if (wrongAt) return { bytes: null, wrong: true, fault: { cause: "wrong", host: hostOf(wrongAt) } };
  return { bytes: null, wrong: false, fault: faultOf(sha256, hint, pageOrigin()) };
}

/**
 * A file's bytes at one address only, taken only if they have this hash and are no more than `most`: for a file the
 * page itself serves, such as an unsigned item tried on the builder's own machine (item-store.ts, `trying`), which
 * is on no file host of anyone's. Nowhere else is asked.
 */
export async function fetchAtByHash(sha256: string, url: string, opts: Pick<FetchByHashOptions, "most" | "fetchBytes"> = {}): Promise<Fetched> {
  if (!/^[0-9a-f]{64}$/.test(sha256)) return { bytes: null, wrong: false, fault: { cause: "not-own", host: "" } };
  const most = opts.most ?? Infinity;
  const bytes = await (opts.fetchBytes ?? ((u: string) => fetchWithin(u, most)))(url).catch(() => null);
  if (bytes && bytes.length <= most && bytesToHex(hash(bytes)) === sha256) return { bytes, wrong: false, fault: null };
  const host = hostOf(url) || pageHostName();
  return { bytes: null, wrong: !!bytes, fault: { cause: bytes ? "wrong" : "missing", host } };
}

/**
 * A file's bytes, by its hash: asked for only where the viewer's own list allows (`addressesFor`), one address at a
 * time, and taken only if they have that hash and are no more than `most`. Null where none had it.
 */
export async function fetchByHash(sha256: string, hint: string, opts: FetchByHashOptions = {}): Promise<Uint8Array | null> {
  return (await fetchByHashSaying(sha256, hint, opts)).bytes;
}
