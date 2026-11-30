/**
 * BitLogin inside VR, "the VR way" (protocol/10-identity.md, "The VR way"; BitLogin's docs/vr-way.md). Where the
 * visitor chose it at the pairing, their signer says which parts the world's kit may draw (`state.vr`), and answers a
 * careful ask with a `confirm`: BitLogin's own words and amounts, which the kit draws as they are and answers with the
 * visitor's press (`confirmed`), no sooner than `VR_CONFIRM.guardMs` and within `VR_CONFIRM.withinMs`.
 *
 * Nothing here believes a word of it: a `confirm` is only what to draw, and whatever comes back from the press is
 * checked as any answer is.
 */
import { cleanLine } from "./chat.js";
import { cleanFileName, cleanFileType } from "./files.js";
import { isHex64 } from "./event.js";

/** The parts of BitLogin a signer may hand the kit to draw in VR. */
export const VR_PARTS = ["wallet", "files", "buy", "post", "lists"] as const;
export type VrPart = (typeof VR_PARTS)[number];

/** The parts named, each once, in the list's own order; anything else is passed over. */
export function cleanVr(input: unknown): VrPart[] {
  if (!Array.isArray(input)) return [];
  return VR_PARTS.filter((part) => input.includes(part));
}

/** How soon a `confirm` may be answered, and until when. */
export const VR_CONFIRM = {
  /** The press that says yes can't be made sooner than this after the question is shown. */
  guardMs: 900,
  /** Nor later than this: the signer takes no answer after a minute. */
  withinMs: 60_000,
  /** The most lines of words one question carries; more are left off. */
  lines: 40,
  /** The most files a pick offers; more are left off. */
  files: 200,
  /** One line of BitLogin's words. */
  lineChars: 300,
} as const;

export const VR_CONFIRM_WHATS = ["pay", "take", "save", "buy", "have", "pick", "sign", "list"] as const;
export type VrConfirmWhat = (typeof VR_CONFIRM_WHATS)[number];

/** One of the visitor's files at their sign-in address, as it lists them. */
export interface VrFile {
  id: string;
  name: string;
  size: number;
  type: string;
  private: boolean;
  folder: string;
}

/** A careful question, in BitLogin's own words and amounts, for the kit to draw exactly. */
export interface VrConfirm {
  /** The question's own id, made by the signer, to answer it by. */
  confirm: string;
  what: VrConfirmWhat;
  title?: string;
  warning?: string;
  words?: string[];
  starting?: boolean;
  sats?: number;
  fee?: number;
  total?: number;
  mint?: string;
  name?: string;
  size?: number;
  private?: boolean;
  seller?: string;
  sellerKey?: string;
  service?: string;
  /** How long a purchase lasts, in seconds, where it ends. */
  lasts?: number;
  lines?: { role: string; sats: number; paid: boolean; label?: string }[];
  files?: VrFile[];
}

const vrSats = (v: unknown): number | undefined => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : undefined);
const vrLine = (v: unknown, chars: number = VR_CONFIRM.lineChars): string | undefined => cleanLine(v, chars) || undefined;
const VR_FILE_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** One file as a pick lists it, or null. */
export function cleanVrFile(input: unknown): VrFile | null {
  if (!input || typeof input !== "object") return null;
  const f = input as Record<string, unknown>;
  const name = cleanFileName(f.name);
  const size = vrSats(f.size);
  if (typeof f.id !== "string" || !VR_FILE_ID.test(f.id) || !name || size === undefined) return null;
  return { id: f.id, name, size, type: cleanFileType(f.type), private: f.private !== false, folder: cleanLine(f.folder, 120) };
}

/** Read a `confirm` the signer sent, as words and amounts to draw. Null where it can't be drawn as it is. */
export function readVrConfirm(d: Record<string, unknown>): VrConfirm | null {
  if (typeof d.confirm !== "string" || !/^[0-9a-f]{24}$/.test(d.confirm) || !(VR_CONFIRM_WHATS as readonly string[]).includes(d.what as string)) return null;
  const out: VrConfirm = { confirm: d.confirm, what: d.what as VrConfirmWhat };
  for (const k of ["title", "warning", "mint", "name", "seller", "service"] as const) {
    const v = vrLine(d[k]);
    if (v) out[k] = v;
  }
  if (isHex64(d.sellerKey)) out.sellerKey = d.sellerKey;
  for (const k of ["sats", "fee", "total", "size", "lasts"] as const) {
    const v = vrSats(d[k]);
    if (v !== undefined) out[k] = v;
  }
  if (typeof d.starting === "boolean") out.starting = d.starting;
  if (typeof d.private === "boolean") out.private = d.private;
  if (Array.isArray(d.words)) {
    const words = d.words.slice(0, VR_CONFIRM.lines).map((w) => vrLine(w)).filter((w): w is string => !!w);
    if (words.length) out.words = words;
  }
  if (Array.isArray(d.lines)) {
    const lines = d.lines.slice(0, VR_CONFIRM.lines).flatMap((l) => {
      if (!l || typeof l !== "object") return [];
      const r = l as Record<string, unknown>;
      const role = vrLine(r.role, 40);
      const amount = vrSats(r.sats);
      if (!role || amount === undefined) return [];
      const label = vrLine(r.label, 120);
      return [{ role, sats: amount, paid: r.paid === true, ...(label ? { label } : {}) }];
    });
    if (lines.length) out.lines = lines;
  }
  if (Array.isArray(d.files)) out.files = d.files.slice(0, VR_CONFIRM.files).map(cleanVrFile).filter((f): f is VrFile => !!f);
  // Nothing to choose from is nothing to draw.
  if (out.what === "pick" && !out.files?.length) return null;
  return out;
}

/** What the visitor's wallet holds, as BitLogin read it: in all, and at each of their mints. */
export interface VrWallet {
  balance: number;
  mints: { mint: string; sats: number }[];
  /** Answering a claim: whether the invoice was paid, and its sats are now in the wallet. */
  claimed?: boolean;
}

/** The most mints a wallet's state lists; more are left off. */
export const VR_WALLET_MINTS = 20;
/** A cashu token as BitLogin takes it (`walletTake`). */
export const VR_TOKEN = /^cashu[AB][A-Za-z0-9_\-=+/]{10,20000}$/;

/** Read a wallet's state, or null. */
export function readVrWallet(d: Record<string, unknown>): VrWallet | null {
  const balance = vrSats(d.balance);
  if (balance === undefined || !Array.isArray(d.mints)) return null;
  const mints = d.mints.slice(0, VR_WALLET_MINTS).flatMap((m) => {
    if (!m || typeof m !== "object") return [];
    const r = m as Record<string, unknown>;
    const mint = vrLine(r.mint, 300);
    const sats = vrSats(r.sats);
    return mint && sats !== undefined ? [{ mint, sats }] : [];
  });
  return { balance, mints, ...(typeof d.claimed === "boolean" ? { claimed: d.claimed } : {}) };
}
