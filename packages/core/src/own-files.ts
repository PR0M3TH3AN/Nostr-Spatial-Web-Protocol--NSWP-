/**
 * A site's own folder among its visitor's files (protocol/10-identity.md, "A site's own folder"): what the site and the
 * signer say to each other about it. The visitor allows it once, on their sign-in address's own page, and from then on
 * the site keeps private files there without asking again: a world and its versions, saved as they are built.
 *
 * A version may need earlier files (`uses`), and says which version it was made from (`base`), so that two devices never
 * make two branches unseen. The signer counts what may be deleted; the site never does.
 *
 * Everything here is reading and tidying. Times are Unix seconds, `after` is seconds from now, and `sha256` and `size`
 * are of the bytes the site gave, never of the sealed ones.
 */
import { cleanLine } from "./chat.js";
import { cleanFileBytes, cleanFileName, cleanFileType } from "./files.js";
import { isHex64 } from "./event.js";

/** The most of each that is read or sent. `uses`: sent with one version; `reads`: read of one. `gets`: files fetched at once, the rest wait their turn. */
export const OWN_FILES = { uses: 40, reads: 200, worlds: 300, versions: 200, servers: 10, server: 120, gets: 6 } as const;

/**
 * Why the signer said no. `no-server`: the person has no file server; `no-fitting-server`: none of theirs takes such files.
 * `missing`: files named in `uses` are gone (`files`), so send a whole one. `newer`: a newer version
 * than `base` is there (`files` has its id), and nothing was saved. `unclear`: the bytes went out, and how it ended isn't
 * known: never read as a no.
 */
export const OWN_FILES_REFUSALS = [
  "not-allowed", "signed-out", "no-server", "no-fitting-server", "unreachable", "full", "folders-full", "too-many-today", "too-big",
  "server-refused", "unread", "slow", "not-found", "unclear", "missing", "newer",
] as const;
export type OwnFilesRefusal = (typeof OWN_FILES_REFUSALS)[number];

export const OWN_FILE_STEPS = ["sending", "checking", "listing"] as const;
export type OwnFileStep = (typeof OWN_FILE_STEPS)[number];

/** The room there is, where the server tells, in bytes; and what uses it, where the signer counted it. */
export interface OwnRoom {
  used: number;
  of: number;
  versions?: number;
  checkpoints?: number;
  others?: number;
  rest?: number;
}
/** The site's saves today, and how many it may make. */
export interface OwnToday {
  used: number;
  of: number;
}
export interface OwnWorld {
  key: string;
  name: string;
  versions: number;
  size: number;
  at: number;
}
export interface OwnVersion {
  file: string;
  sha256: string;
  size: number;
  at: number;
  /** Whether the record that names it has reached a relay: until then only this device may know of it. */
  listed: boolean;
  /** Its name, for one that is kept until it is taken away by hand. */
  checkpoint?: string;
  uses?: string[];
  base?: string;
  /** Which project's key it is sealed with; not there: the person's own. A site that doesn't know the key doesn't open it. */
  sealed?: string;
}
export interface OwnSaved {
  file: string;
  sha256: string;
  size: number;
  at: number;
  listed: boolean;
  servers: string[];
  room?: OwnRoom;
  today?: OwnToday;
  /** Those very bytes, made from that very version, were there: nothing was sent. */
  already?: true;
}
/** One version to keep. `open` is the version that is open now, which is never cleared away; `checkpoint` is a name. */
export interface OwnPut {
  key: string;
  name: string;
  bytes: Uint8Array;
  type: string;
  open?: string;
  checkpoint?: string;
  uses?: string[];
  base?: string;
}

/** What a refusal may carry beside its `why`. */
export interface OwnRefusalSays {
  room?: OwnRoom;
  today?: OwnToday;
  after?: number;
  limit?: number;
  files?: string[];
}

export type OwnFilesRequest =
  | ({ t: "own-put"; id: string } & OwnPut)
  /** The site's worlds; or, with a `key`, that world's versions. */
  | { t: "own-list"; id: string; key?: string }
  /** Answered `file`, as `file-pick` is. */
  | { t: "own-get"; id: string; file: string }
  /** A name makes a version a checkpoint; none makes a checkpoint an ordinary version again. */
  | { t: "own-name"; id: string; file: string; name: string }
  /** Into the bin. */
  | { t: "own-remove"; id: string; file: string };

export type OwnFilesReply =
  /** At once, at each step, and again while one lasts. Not the answer. */
  | { t: "own-saving"; id: string; step: OwnFileStep }
  | ({ t: "own-saved"; id: string } & OwnSaved)
  | { t: "own-worlds"; id: string; worlds: OwnWorld[]; room?: OwnRoom; today?: OwnToday }
  /** `newest`: which version is the newest, by where each came from and not by its time. Not there where the signer doesn't say, or there is none. */
  | { t: "own-versions"; id: string; key: string; name: string; versions: OwnVersion[]; newest?: string; room?: OwnRoom; today?: OwnToday }
  | { t: "own-done"; id: string; file: string };

export const isOwnFile = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v);
/** 24 hex characters: a signer gives any other key no answer at all, so none is ever sent. */
export const isOwnKey = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{24}$/.test(v);
const ownCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const ownBag = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
/** Ids, each once. Null where one isn't an id, or there are too many: a version that names less than it needs could lose it. */
const ownIds = (v: unknown, most: number = OWN_FILES.reads): string[] | null => (Array.isArray(v) && v.length <= most && v.every(isOwnFile) ? [...new Set(v as string[])] : null);

function readRoom(v: unknown): { room?: OwnRoom } {
  const r = ownBag(v);
  if (!ownCount(r.used) || !ownCount(r.of)) return {};
  const parts = (["versions", "checkpoints", "others", "rest"] as const).filter((k) => ownCount(r[k]));
  return { room: { used: r.used, of: r.of, ...Object.fromEntries(parts.map((k) => [k, r[k] as number])) } };
}
const readToday = (v: unknown): { today?: OwnToday } => {
  const t = ownBag(v);
  return ownCount(t.used) && ownCount(t.of) ? { today: { used: t.used, of: t.of } } : {};
};

/** A version to keep, as it may be asked for; null where any part of it isn't sound. Never sent with a part left out. */
export function cleanOwnPut(v: unknown): OwnPut | null {
  const p = ownBag(v);
  const name = cleanFileName(p.name);
  const bytes = cleanFileBytes(p.bytes);
  const uses = p.uses === undefined ? [] : ownIds(p.uses, OWN_FILES.uses);
  const checkpoint = p.checkpoint === undefined ? "" : cleanFileName(p.checkpoint);
  if (!isOwnKey(p.key) || !name || !bytes || !uses || (p.checkpoint !== undefined && !checkpoint)) return null;
  if ((p.open !== undefined && !isOwnFile(p.open)) || (p.base !== undefined && !isOwnFile(p.base))) return null;
  return { key: p.key, name, bytes, type: cleanFileType(p.type), ...(p.open ? { open: p.open as string } : {}), ...(checkpoint ? { checkpoint } : {}), ...(uses.length ? { uses } : {}), ...(p.base ? { base: p.base as string } : {}) };
}

/** What a site asked, once its `id` is read. Null for anything else. */
export function readOwnFilesRequest(d: Record<string, unknown>, id: string): OwnFilesRequest | null {
  if (d.t === "own-put") {
    const asked = cleanOwnPut(d);
    return asked && { t: "own-put", id, ...asked };
  }
  if (d.t === "own-list" && (d.key === undefined || isOwnKey(d.key))) return { t: "own-list", id, ...(isOwnKey(d.key) ? { key: d.key } : {}) };
  if (d.t === "own-get" && isOwnFile(d.file)) return { t: "own-get", id, file: d.file };
  if (d.t === "own-name" && isOwnFile(d.file) && typeof d.name === "string" && (!d.name || cleanFileName(d.name))) return { t: "own-name", id, file: d.file, name: cleanFileName(d.name) };
  if (d.t === "own-remove" && isOwnFile(d.file)) return { t: "own-remove", id, file: d.file };
  return null;
}

function readVersion(v: unknown): OwnVersion[] {
  const o = ownBag(v);
  if (!isOwnFile(o.file) || !isHex64(o.sha256) || !ownCount(o.size) || !ownCount(o.at)) return [];
  const uses = ownIds(o.uses);
  const checkpoint = cleanFileName(o.checkpoint);
  // A key that is named and can't be read is still another key: said as one no site knows, never as the person's own.
  const sealed = o.sealed === undefined || o.sealed === null ? "" : isOwnFile(o.sealed) ? o.sealed : "unknown";
  return [{ file: o.file, sha256: o.sha256, size: o.size, at: o.at, listed: o.listed === true, ...(checkpoint ? { checkpoint } : {}), ...(uses?.length ? { uses } : {}), ...(isOwnFile(o.base) ? { base: o.base } : {}), ...(sealed ? { sealed } : {}) }];
}

/** What the signer answered, once its `id` is read. Null for anything else. */
export function readOwnFilesReply(d: Record<string, unknown>, id: string): OwnFilesReply | null {
  if (d.t === "own-saving" && (OWN_FILE_STEPS as readonly unknown[]).includes(d.step)) return { t: "own-saving", id, step: d.step as OwnFileStep };
  if (d.t === "own-saved" && isOwnFile(d.file) && isHex64(d.sha256) && ownCount(d.size) && ownCount(d.at)) {
    const servers = (Array.isArray(d.servers) ? d.servers : []).slice(0, OWN_FILES.servers).flatMap((s) => cleanLine(s, OWN_FILES.server) || []);
    return { t: "own-saved", id, file: d.file, sha256: d.sha256, size: d.size, at: d.at, listed: d.listed === true, servers, ...readRoom(d.room), ...readToday(d.today), ...(d.already === true ? { already: true as const } : {}) };
  }
  if (d.t === "own-worlds" && Array.isArray(d.worlds)) {
    const worlds = d.worlds.slice(0, OWN_FILES.worlds).flatMap((w: unknown) => {
      const o = ownBag(w);
      return isOwnKey(o.key) && ownCount(o.versions) && ownCount(o.size) && ownCount(o.at) ? [{ key: o.key, name: cleanFileName(o.name), versions: o.versions, size: o.size, at: o.at }] : [];
    });
    return { t: "own-worlds", id, worlds, ...readRoom(d.room), ...readToday(d.today) };
  }
  if (d.t === "own-versions" && isOwnKey(d.key) && Array.isArray(d.versions)) return { t: "own-versions", id, key: d.key, name: cleanFileName(d.name), versions: d.versions.slice(0, OWN_FILES.versions).flatMap(readVersion), ...(isOwnFile(d.newest) ? { newest: d.newest } : {}), ...readRoom(d.room), ...readToday(d.today) };
  if (d.t === "own-done" && isOwnFile(d.file)) return { t: "own-done", id, file: d.file };
  return null;
}

/** What a refusal says beside its `why`: only what is sound of it. */
export function readOwnRefusal(d: Record<string, unknown>): OwnRefusalSays {
  const files = Array.isArray(d.files) ? d.files.filter(isOwnFile).slice(0, OWN_FILES.reads) : [];
  return { ...readRoom(d.room), ...readToday(d.today), ...(ownCount(d.after) ? { after: d.after } : {}), ...(ownCount(d.limit) ? { limit: d.limit } : {}), ...(files.length ? { files } : {}) };
}
