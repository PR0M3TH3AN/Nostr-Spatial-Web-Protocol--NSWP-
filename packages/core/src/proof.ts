/**
 * A receipt's proof: what others are shown beside a paid thing held or worn (protocol/10-identity.md, "A paid thing
 * held or worn shows its proof"; BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md`, section 6b, at its main e82ccd4).
 *
 * A room is never handed the receipt itself: it names the order, the payments, the shares and the terms, and a room
 * needs none of that. With each receipt the service signs a short proof that says only "this key has this thing,
 * until then": a BIP-340 Schnorr signature by the service key over the SHA-256 of five lines joined by a line feed,
 * with no trailing newline:
 *
 *     bitunlock:proof:v1
 *     <the thing's coordinate>
 *     <the holder's key, 64 lowercase hex>
 *     <when it ends: decimal Unix seconds, or never>
 *     <the receipt's mark on the cancelled list, 32 lowercase hex>
 *
 * A reader already knows the thing (the room's `hold:` or `wear:` word), the holder (their checked pass) and the
 * services it believes, so a proof travels as only the rest: `<end>.<mark>.<signature>`, 167 characters for one held
 * for good and 172 at most with an end. Shown by anyone else, or beside anything else, the message rebuilt is another
 * one and the signature fails.
 *
 * Every form is read exactly as written and never mended: a coordinate exactly as named, keys and marks in lowercase
 * hex, an end with no sign, leading zero or fraction (or exactly `never`), and a signature of exactly 128 lowercase hex.
 * Anything else isn't a proof.
 */
import { schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { isHex64 } from "./event.js";
import { cleanMark } from "./cancelled.js";
import { cleanThingSold, RECEIPT_ISSUERS, type ReceiptIssuer } from "./receipt.js";

/** The first line of every proof's message: what keeps its signature from being good for anything else. */
export const PROOF_NAME = "bitunlock:proof:v1";
/** The longest word a proof is: 172 characters with a ten-digit end, and room for a longer end than that. */
export const PROOF_LIMITS = { chars: 180 } as const;

const END = /^[1-9][0-9]{0,15}$/;
const SIG = /^[0-9a-f]{128}$/;

/** A proof's end as written: "never", or whole seconds. Null for anything else. */
function readEnd(text: string): number | "never" | null {
  if (text === "never") return "never";
  if (!END.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : null;
}

/** The message a proof signs, from its four parts. "" where any part isn't in its one exact form. */
export function proofMessage(thing: string, holder: string, ends: number | null, mark: string): string {
  if (!cleanThingSold(thing) || !isHex64(holder) || !cleanMark(mark)) return "";
  if (ends !== null && (!Number.isSafeInteger(ends) || ends < 1)) return "";
  return [PROOF_NAME, thing, holder, ends === null ? "never" : String(ends), mark].join("\n");
}

/** A proof's word, split into its three parts. Null where it isn't one, exactly as written. */
export function parseProofWord(word: unknown): { ends: number | null; mark: string; signature: string } | null {
  if (typeof word !== "string" || word.length > PROOF_LIMITS.chars) return null;
  // Split on the first two dots only: a third dot falls in the signature, which then isn't one.
  const first = word.indexOf(".");
  const second = first < 0 ? -1 : word.indexOf(".", first + 1);
  if (second < 0) return null;
  const end = readEnd(word.slice(0, first));
  const mark = word.slice(first + 1, second);
  const signature = word.slice(second + 1);
  if (end === null || !cleanMark(mark) || !SIG.test(signature)) return null;
  return { ends: end === "never" ? null : end, mark, signature };
}

/**
 * Sign a proof as a service does: for a stand-in service in tests and trials only. The kit never holds a service's
 * key; a real proof comes from the service, beside the receipt. "" where a part isn't in its exact form.
 */
export function signProof(o: { thing: string; holder: string; ends: number | null; mark: string; secretKey: Uint8Array; auxRand?: Uint8Array }): string {
  const message = proofMessage(o.thing, o.holder, o.ends, o.mark);
  if (!message) return "";
  const sig = bytesToHex(schnorr.sign(sha256(utf8ToBytes(message)), o.secretKey, o.auxRand));
  return `${o.ends === null ? "never" : o.ends}.${o.mark}.${sig}`;
}

/** A proof as checked: who has what, until when, from which service, and its mark on that service's list. */
export interface Proof {
  readonly thing: string;
  readonly holder: string;
  /** When it ends, in seconds, or null for never. */
  readonly ends: number | null;
  readonly mark: string;
  readonly issuer: ReceiptIssuer;
}

/**
 * Why a proof isn't believed:
 * - `not-a-proof`: not in its one exact form, or the thing or holder it is read beside isn't;
 * - `not-signed`: no believed service signed it for this thing and this holder (it is another's, or for another thing);
 * - `run-out`: now is at or past its end;
 * - `cancelled`: its mark is on the service's list of cancelled receipts;
 * - `no-list`: no list of that service's cancelled receipts in date is held, so whether it was taken back can't be told.
 */
export type ProofRefusal = "not-a-proof" | "not-signed" | "run-out" | "cancelled" | "no-list";
export type ProofCheck = { readonly ok: true; readonly proof: Proof } | { readonly ok: false; readonly why: ProofRefusal };

const no = (why: ProofRefusal): ProofCheck => ({ ok: false, why });

/**
 * Read a proof beside the thing it is shown with and the holder whose pass was checked, in the order BitUnlock reads
 * one: its form; its signature, by a believed service, over the message rebuilt from what the reader knows; its end;
 * then the cancelled list. `cancelled` answers what the newest list in date of that service says of a mark (the kit's
 * `createCancelled`): only "clear" lets it be held. `now` is in seconds.
 */
export function readProof(
  word: unknown,
  o: { thing: string; holder: string; now: number; cancelled: (mark: string, issuer: string) => "cancelled" | "clear" | "unknown"; issuers?: readonly ReceiptIssuer[] },
): ProofCheck {
  const parts = parseProofWord(word);
  if (!parts) return no("not-a-proof");
  const message = proofMessage(o.thing, o.holder, parts.ends, parts.mark);
  if (!message) return no("not-a-proof");
  const hash = sha256(utf8ToBytes(message));
  const sig = hexToBytes(parts.signature);
  const issuer = (o.issuers ?? RECEIPT_ISSUERS).find((i) => {
    try {
      return schnorr.verify(sig, hash, hexToBytes(i.pubkey));
    } catch {
      return false;
    }
  });
  if (!issuer) return no("not-signed");
  if (parts.ends !== null && o.now >= parts.ends) return no("run-out");
  const listed = o.cancelled(parts.mark, issuer.pubkey);
  if (listed === "cancelled") return no("cancelled");
  if (listed !== "clear") return no("no-list");
  return { ok: true, proof: { thing: o.thing, holder: o.holder, ends: parts.ends, mark: parts.mark, issuer } };
}
