/**
 * After a world is online: each file its signed items name, fetched as a world would fetch it, with its status, its
 * open header and whether its bytes have the hash its note says (the stranger's walk, stage B, stop 7: "open one in a
 * browser" showed a file downloads, not that it was sent open, nor that it is the file signed).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ITEM_KIND, verifyEvent, type NostrEvent } from "@nswp/core";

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
  ok: boolean;
}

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
      checks.push({ note: `signed/items/${f}`, ...file, status, open, matches, ok: status === 200 && open && matches === true });
    }
  }
  return checks;
}

/** One line for a file, as `nswp check` says it. */
export function fileLine(c: FileCheck): string {
  const what = c.status === null ? "doesn't answer" : c.status !== 200 ? `answers HTTP ${c.status}` : [c.open ? "sent open" : "sent without Access-Control-Allow-Origin: *", c.matches ? "its hash matches" : "its bytes aren't the file its note signed"].join(", ");
  return `${c.note}, ${c.label}: ${c.url} ${what}`;
}
