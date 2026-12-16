/**
 * Where someone else's files may be fetched from (protocol/17-items.md, "Where a file is fetched from").
 *
 * An item's files are named by their hash, and the address beside each hash is only a hint. Fetching a file tells
 * the place that keeps it the viewer's address, and the place was chosen by whoever made the item, not by the
 * viewer. So a file is asked for only from file hosts on the viewer's own list: the hosts their own sign-in address
 * keeps their files on (their file host list, kind 10063), then the kit's short default list (`FILE_HOSTS`, hosts
 * BitBlocks runs). Anywhere else only with the viewer's word.
 *
 * A file host here is an address prefix that serves a file by its hash: the file is at `<prefix><sha256><ext>`,
 * the extension taken from the hint. A Blossom server is one (its root, `https://host/`); so is any folder of
 * files named by their hashes.
 */
import { verifyEvent } from "./event.js";
import type { NostrEvent } from "./event.js";

/** The kind of a person's list of the file hosts they keep their files on (Blossom's user server list, NIP-B7). */
export const FILE_HOST_LIST_KIND = 10063;

/**
 * The kit's own default file hosts: hosts BitBlocks runs, each serving files named by their hashes. The Grove keeps
 * the starter items, under both its names while the move to bitportal.network goes on (the owner, 2026-12-05): the
 * same files. BitBlocks' Blossom server keeps what people make and save there (the Forge's items and looks; BitRelay,
 * approved by the owner 2026-12-16), so others see them even where it isn't on their own list.
 */
export const FILE_HOSTS: readonly string[] = ["https://grove.bitblocks.network/items/", "https://grove.bitportal.network/items/", "https://blossom.bitblocks.network/"];

/**
 * File hosts that are one host under two names, each group the same files: the Grove while it moves to
 * bitportal.network. A file missing under one name is missing under the other (one sends on to the other), so a file
 * is asked at only the first of a group: by its own address where that is one of them, else by the first listed.
 */
export const SAME_FILES: readonly (readonly string[])[] = [["https://grove.bitblocks.network/items/", "https://grove.bitportal.network/items/"]];

/** These addresses in order, with each after the first of its `SAME_FILES` group left out, and none twice. */
export function onceEachHost(urls: readonly string[], same: readonly (readonly string[])[] = SAME_FILES): string[] {
  const seen = new Set<readonly string[]>();
  const out: string[] = [];
  for (const url of urls) {
    const group = same.find((g) => g.some((host) => url.startsWith(host)));
    if (group) {
      if (seen.has(group)) continue;
      seen.add(group);
    }
    if (!out.includes(url)) out.push(url);
  }
  return out;
}

/** The most file hosts taken from one person's list, and the longest a host's address may be. */
export const FILE_HOST_LIMITS = { list: 6, url: 200 } as const;

/**
 * A file host's address as it may be used: `https`, no name or password in it, nothing after a `?` or `#`, and
 * ending in `/`, so that a hash put after it names a file inside it. Null for anything else.
 */
export function cleanFileHost(input: unknown): string | null {
  if (typeof input !== "string" || input.length > FILE_HOST_LIMITS.url) return null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    u.search = "";
    u.hash = "";
    const href = u.href;
    return href.endsWith("/") ? href : `${href}/`;
  } catch {
    return null;
  }
}

/** A file's extension, from its hint: `.glb`, `.ogg`, `.js`. "" where the hint has none worth using. */
export function fileExtension(hint: string): string {
  try {
    const last = new URL(hint).pathname.split("/").pop() ?? "";
    const ext = /\.[a-z0-9]{1,8}$/i.exec(last)?.[0];
    return ext ? ext.toLowerCase() : "";
  } catch {
    return "";
  }
}

/** Where a file is on a file host: `<host><sha256><ext>`. */
export function fileAt(host: string, sha256: string, hint = ""): string {
  return `${host}${sha256}${fileExtension(hint)}`;
}

/** Why the address beside a file's hash isn't asked, or null where it may be. */
export type HintProblem = "address" | "not-hash" | "name" | "port";

/** Names that are never a public site's: they reach the visitor's own machine or network. */
const NOT_PUBLIC = /(^|\.)(local|localhost|internal|test|home\.arpa)$/;

/**
 * Whether an address someone else wrote (an item's file, a door's picture, a site to check, a frame's picture) may be
 * fetched unasked at all: the one rule for every such fetch in the kit. Null where it may; else why not:
 * - `address`: not `https`, a name or password in it, or not an address;
 * - `name`: not a public name: an IP address (in any of the ways a browser reads one), `localhost`, a name of one
 *   label, one ending `.local`, `.localhost`, `.internal`, `.test` or `.home.arpa`, or any name ending in a dot;
 * - `port`: a port other than 443.
 * It costs a visitor nothing: no public site is written so. Fetch such an address with no redirect followed, so it
 * can't send the browser on to anywhere these would refuse.
 */
export function publicAddressProblem(url: string): "address" | "name" | "port" | null {
  if (typeof url !== "string") return "address";
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "address";
  }
  if (u.protocol !== "https:" || u.username || u.password) return "address";
  const host = u.hostname.toLowerCase();
  // A trailing dot is the same name to a resolver (`localhost.`, `printer.local.`), and no real address is written so.
  if (host.endsWith(".") || host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host) || !host.includes(".") || NOT_PUBLIC.test(host)) return "name";
  if (u.port !== "") return "port";
  return null;
}

/**
 * Whether the address an item's note gives beside a file's hash may be asked at all (protocol/17-items.md, "Where a
 * file is fetched from"): `publicAddressProblem`'s rule, nothing after a `?` or `#` (`address`), and its last part the
 * hash, with or without an extension (`not-hash`: `<sha256>.glb`), so it names nothing but the file. Checked when it
 * is asked, never when the note is read, so no note now published stops parsing. An address with a problem is asked
 * nowhere but the hosts, by the hash.
 */
export function hintProblem(hint: string, sha256: string): HintProblem | null {
  if (typeof hint !== "string" || /[?#]/.test(hint)) return "address";
  const problem = publicAddressProblem(hint);
  if (problem === "address") return "address";
  const last = new URL(hint).pathname.split("/").pop() ?? "";
  if (!/^[0-9a-f]{64}$/.test(sha256) || !new RegExp(`^${sha256}(\\.[a-z0-9]{1,8})?$`, "i").test(last)) return "not-hash";
  return problem;
}

/** Whether an address is inside one of these file hosts. */
export function onFileHost(url: string, hosts: readonly string[]): boolean {
  let href: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    href = u.href;
  } catch {
    return false;
  }
  return hosts.some((host) => href.startsWith(host));
}

/**
 * The file hosts a person's list names, in their order: from the newest of their lists that really is theirs.
 * Each is cleaned, the same one isn't named twice, and only the first `FILE_HOST_LIMITS.list` are taken.
 */
export function parseFileHostList(events: readonly NostrEvent[], pubkey: string): string[] {
  const newest = events.filter((e) => e.kind === FILE_HOST_LIST_KIND && e.pubkey === pubkey && verifyEvent(e)).sort((a, b) => b.created_at - a.created_at)[0];
  if (!newest) return [];
  const hosts: string[] = [];
  for (const tag of newest.tags) {
    if (tag[0] !== "server") continue;
    const host = cleanFileHost(tag[1]);
    if (host && !hosts.includes(host)) hosts.push(host);
    if (hosts.length >= FILE_HOST_LIMITS.list) break;
  }
  return hosts;
}
