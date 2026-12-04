/**
 * After a world is online: each file its signed items name, fetched as a world would fetch it, with its status, its
 * open header and whether its bytes have the hash its note says (the stranger's walk, stage B, stop 7: "open one in a
 * browser" showed a file downloads, not that it was sent open, nor that it is the file signed). An address a world
 * wouldn't ask (core `hintProblem`: https with no query, fragment or user name, ending in the file's hash, on a public
 * name and the default port) isn't fetched here either, and is said with why.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { hintProblem, ITEM_KIND, verifyEvent, type HintProblem, type NostrEvent } from "@nswp/core";

/** One file a signed item names. */
export interface NamedFile {
  label: string;
  url: string;
  sha256: string;
}
/** What fetching it came to. */
export interface FileCheck extends NamedFile {
  note: string;
  status: number | null;
  open: boolean;
  matches: boolean | null;
  /** Why a world wouldn't ask this address at all, or null where it would. */
  bound: HintProblem | null;
  ok: boolean;
}

/** Why a world doesn't ask an address, in a few words for `nswp check`. */
const BOUND_WORDS: Record<HintProblem, string> = {
  address: "it must be an https address with no query, fragment, user name or password",
  "not-hash": "its last part must be the file's own hash, with an extension at most, as a file host names it",
  name: "it isn't on a public name (no IP address, localhost, name of one word, .local, .test or .internal name, or a name ending in a dot)",
  port: "it names a port, and worlds ask only the default one",
};

/** The most bytes read of one file: more than any file an item may name (a model, 2,000,000). */
const MOST = 4_000_000;

/** Every file a signed item's note names: its model, picture, script, sounds and what it sends, from its tags. */
export function filesOfNote(event: NostrEvent): NamedFile[] {
  const out: NamedFile[] = [];
  for (const t of event.tags) {
    if (t[0] === "model" && t[1] && t[3]) out.push({ label: "model", url: t[1], sha256: t[3] });
    else if (t[0] === "thumb" && t[1] && t[2]) out.push({ label: "thumb", url: t[1], sha256: t[2] });
    else if (t[0] === "script" && t[1] && t[2]) out.push({ label: "script", url: t[1], sha256: t[2] });
    else if (t[0] === "sound" && t[2] && t[3]) out.push({ label: `sound ${t[1]}`, url: t[2], sha256: t[3] });
    else if (t[0] === "sends" && t[2] && t[4]) out.push({ label: `sends ${t[1]}`, url: t[2], sha256: t[4] });
  }
  return out;
}

type Get = (url: string) => Promise<{ status: number; header: (name: string) => string | null; bytes: () => Promise<Uint8Array> }>;
const getOnline: Get = async (url) => {
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  return { status: res.status, header: (n) => res.headers.get(n), bytes: async () => new Uint8Array(await res.arrayBuffer()) };
};

/** Each file named by the signed items in `dir` (`signed/items/*.event.json`), fetched once. None where there are none. */
export async function checkItemFiles(dir: string, get: Get = getOnline): Promise<FileCheck[]> {
  const folder = join(dir, "signed", "items");
  if (!existsSync(folder)) return [];
  const checks: FileCheck[] = [];
  for (const f of readdirSync(folder).filter((f) => f.endsWith(".event.json")).sort()) {
    let event: NostrEvent;
    try {
      event = JSON.parse(readFileSync(join(folder, f), "utf8"));
    } catch {
      continue;
    }
    if (event?.kind !== ITEM_KIND || !verifyEvent(event)) continue;
    for (const file of filesOfNote(event)) {
      // An address no world would ask isn't asked here either: worlds fetch that file only from file hosts, by its hash.
      const bound = hintProblem(file.url, file.sha256);
      if (bound) {
        checks.push({ note: `signed/items/${f}`, ...file, status: null, open: false, matches: null, bound, ok: false });
        continue;
      }
      let status: number | null = null;
      let open = false;
      let matches: boolean | null = null;
      try {
        const res = await get(file.url);
        status = res.status;
        open = res.header("access-control-allow-origin") === "*";
        if (status === 200) {
          const bytes = await res.bytes();
          matches = bytes.length <= MOST && bytesToHex(sha256(bytes)) === file.sha256;
        }
      } catch {
        /* unreachable: status stays null */
      }
      checks.push({ note: `signed/items/${f}`, ...file, status, open, matches, bound: null, ok: status === 200 && open && matches === true });
    }
  }
  return checks;
}

/** One line for a file, as `nswp check` says it. */
export function fileLine(c: FileCheck): string {
  if (c.bound) return `${c.note}, ${c.label}: ${c.url} isn't asked by worlds: ${BOUND_WORDS[c.bound]}. Worlds fetch it only from file hosts, by its hash.`;
  const what = c.status === null ? "doesn't answer" : c.status !== 200 ? `answers HTTP ${c.status}` : [c.open ? "sent open" : "sent without Access-Control-Allow-Origin: *", c.matches ? "its hash matches" : "its bytes aren't the file its note signed"].join(", ");
  return `${c.note}, ${c.label}: ${c.url} ${what}`;
}
