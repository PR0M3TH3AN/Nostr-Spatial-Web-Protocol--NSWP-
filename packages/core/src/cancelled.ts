/**
 * The list of cancelled receipts (docs/plans/selling-a-paid-item-and-skin.md, "A receipt taken back"; BitUnlock's
 * `docs/PLATFORM_SELLING_SHAPES.md`, section 6a).
 *
 * A paid thing someone else holds or wears is drawn only beside proof they have it. Whether that was taken back since
 * (a refund, a seller's revoke, the operator's cancel) is a fact from after the signature. Kits never ask the service
 * about one receipt: that would tell it who stands in a room with whom. Instead the service signs one short list of
 * the receipts it has cancelled, each named by a mark that says nothing of whose it was or what it was for, and every
 * kit reads that list and refuses anything on it. Reading it says only that a kit is running.
 *
 * - **Where:** a replaceable note signed by the service's own key, kind 30078, named `bitunlock:cancelled:v1`. Served
 *   at `GET /v1/cancelled` and published to relays, so a copy from anywhere is as good as one from the service.
 * - **What it says:** `{ v: 1, issuedAt, validUntil, cancelled }`, each entry `[mark, expiresAt]` or `[mark]` (one
 *   that never runs out).
 * - **The mark:** the first 16 bytes (32 hex) of sha256("bitunlock:cancelled:v1:" + the receipt's fulfillment id).
 * - **Parts:** past about a thousand entries the list splits into sixteen notes by the mark's first hex digit
 *   (`bitunlock:cancelled:v1:<0-f>`, served at `GET /v1/cancelled/<0-f>`), and a kit reads only the part for the mark
 *   it holds. The unsplit route then answers 409 `cancelled_list_split`.
 * - **Keeping it:** the newest copy whose signature was checked, by `created_at`, never an older one (so an old list
 *   can't be replayed to un-cancel something), until its `validUntil`. A newer one that no longer names a receipt gives
 *   it back. Past `validUntil`, with no newer copy, a kit can't tell
 *   whether a receipt was taken back, and draws nothing paid on anyone else.
 *
 * This reads one copy and answers about one mark, with no call to anyone. Keeping the newest copy and fetching it is
 * the kit's (`packages/sdk/src/cancelled.ts`).
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { isHex64, verifyEvent, type NostrEvent } from "./event.js";
import { RECEIPT_ISSUERS, type ReceiptIssuer } from "./receipt.js";

/** The kind the list is: application data, addressed by its own name. */
export const CANCELLED_KIND = 30078;
/** The list's own name, and the start of each part's (`<name>:<0-f>`) and of every mark's hashed words. */
export const CANCELLED_NAME = "bitunlock:cancelled:v1";
/**
 * Where the service serves it, under its own address: the signed note itself, to anyone. Once the list is split, each
 * part is at `<route>/<0-f>`, and the route itself answers 409 with the code `CANCELLED_SPLIT_CODE`, never an empty
 * list a reader could take for "nothing cancelled" (BitUnlock main 1621471).
 */
export const CANCELLED_ROUTE = "/v1/cancelled";
/** The code of the service's 409 at `CANCELLED_ROUTE` once its list is split: read the part for the mark instead. */
export const CANCELLED_SPLIT_CODE = "cancelled_list_split";
/**
 * How much of a list is read. One entry is about 45 characters and the service splits past about a thousand, so these
 * leave room many times over and still bound what a copy from a stranger can cost.
 */
export const CANCELLED_LIMITS = { chars: 400_000, entries: 8000 } as const;

/** A receipt's mark on the list, from its fulfillment id. "" for something that isn't one. */
export function cancelledMark(fulfillment: string): string {
  if (typeof fulfillment !== "string" || !fulfillment || fulfillment.length > 300) return "";
  return bytesToHex(sha256(utf8ToBytes(`${CANCELLED_NAME}:${fulfillment}`))).slice(0, 32);
}

const MARK = /^[0-9a-f]{32}$/;
/** A mark as it may be asked about: 32 lowercase hex. "" for anything else. */
export function cleanMark(input: unknown): string {
  return typeof input === "string" && MARK.test(input) ? input : "";
}

/** One copy of the list, as checked. */
export interface CancelledList {
  /** The service that signed it. */
  readonly issuer: ReceiptIssuer;
  /** Which part it is: the first hex digit of every mark on it, or null for the whole list. */
  readonly part: string | null;
  /** When the note was signed (`created_at`): how a newer copy is told from an older one. */
  readonly signedAt: number;
  readonly issuedAt: number;
  /** Until when it may be used, in seconds. */
  readonly validUntil: number;
  /** Each cancelled receipt's mark, and when that receipt would have run out anyway (null: never). */
  readonly marks: ReadonlyMap<string, number | null>;
  /** The note itself, to hand on: it is as good from anyone as from the service. */
  readonly event: NostrEvent;
}

export type CancelledRefusal = "not-a-list" | "unknown-issuer" | "not-signed" | "too-big";
export type CancelledRead = { readonly ok: true; readonly list: CancelledList } | { readonly ok: false; readonly why: CancelledRefusal };

const no = (why: CancelledRefusal): CancelledRead => ({ ok: false, why });
const second = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/**
 * Read a copy of the list and check it: signed by a believed service, under the list's own name or one part's, in the
 * shape settled with the service. One entry the reader can't read refuses the whole copy: a copy that is understood
 * only in part could leave out the very receipt that was taken back. Whether it is still in date is asked of
 * `cancelledAnswer`, since a copy past its date is still the newest one known.
 */
export function readCancelled(event: unknown, o: { issuers?: readonly ReceiptIssuer[] } = {}): CancelledRead {
  const e = event as NostrEvent | null;
  if (!e || typeof e !== "object" || e.kind !== CANCELLED_KIND || typeof e.content !== "string" || !Array.isArray(e.tags) || !isHex64(e.pubkey) || !second(e.created_at)) return no("not-a-list");
  if (e.content.length > CANCELLED_LIMITS.chars) return no("too-big");
  const issuer = (o.issuers ?? RECEIPT_ISSUERS).find((i) => i.pubkey === e.pubkey);
  if (!issuer) return no("unknown-issuer");
  const names = e.tags.filter((t) => Array.isArray(t) && t[0] === "d");
  const name = names.length === 1 ? names[0]![1] : undefined;
  const part = name === CANCELLED_NAME ? null : typeof name === "string" && /^bitunlock:cancelled:v1:[0-9a-f]$/.test(name) ? name.slice(-1) : undefined;
  if (part === undefined) return no("not-a-list");
  let signed = false;
  try {
    // A copy is checked: checking must never change what the caller holds.
    signed = verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) });
  } catch {
    signed = false;
  }
  if (!signed) return no("not-signed");
  let d: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(e.content);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return no("not-a-list");
    d = parsed as Record<string, unknown>;
  } catch {
    return no("not-a-list");
  }
  const { issuedAt, validUntil, cancelled } = d;
  if (d.v !== 1 || !second(issuedAt) || !second(validUntil) || validUntil <= issuedAt || !Array.isArray(cancelled)) return no("not-a-list");
  if (cancelled.length > CANCELLED_LIMITS.entries) return no("too-big");
  const marks = new Map<string, number | null>();
  for (const entry of cancelled as unknown[]) {
    if (!Array.isArray(entry) || entry.length < 1 || entry.length > 2) return no("not-a-list");
    const mark = cleanMark(entry[0]);
    const ends = entry.length === 2 ? entry[1] : null;
    if (!mark || (ends !== null && !second(ends)) || (part !== null && mark[0] !== part)) return no("not-a-list");
    // The same mark twice: the later end wins, and "never" beats any end.
    const had = marks.get(mark);
    marks.set(mark, had === null || ends === null ? null : had === undefined ? ends : Math.max(had, ends));
  }
  return { ok: true, list: { issuer, part, signedAt: e.created_at, issuedAt, validUntil, marks, event: e } };
}

/**
 * What a list says of one receipt, at `now` (seconds):
 * - `cancelled`: it is on the list, and hasn't run out (one that has run out is refused anyway);
 * - `clear`: the list is in date, covers this mark, and doesn't name it;
 * - `unknown`: the list is past its `validUntil`, or doesn't cover this mark (another part), or isn't a mark.
 * Only `clear` lets a paid thing be drawn on someone else.
 */
export function cancelledAnswer(list: CancelledList | null, mark: string, now: number): "cancelled" | "clear" | "unknown" {
  const m = cleanMark(mark);
  if (!list || !m || (list.part !== null && m[0] !== list.part)) return "unknown";
  const ends = list.marks.get(m);
  // A cancellation already known stays known past the list's date: knowing less later never un-cancels anything. Only a newer list does.
  if (ends !== undefined && (ends === null || ends > now)) return "cancelled";
  return now < list.validUntil ? "clear" : "unknown";
}
