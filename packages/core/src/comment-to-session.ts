/**
 * A comment made in a world, sent straight to one of the person's own agent sessions by their signer (NSWP-19): what the
 * world and the signer say about it, and nothing else. The signer keeps the list of worlds that may ask, seals the comment
 * itself and hears what became of it. A world is told names, handles and steps, and never a key, a relay or a chat.
 */
import { cleanLine } from "./chat.js";
import { readSpatialComment, thinComment, writeSpatialComment, type SpatialComment } from "./spatial-comment.js";

/** `bytes`: the most of one comment, as `writeSpatialComment` writes it, in UTF-8. `asked`: the most ids in one question. */
export const COMMENT_TO_SESSION = { bytes: 22_000, asked: 20, computers: 12, sessions: 60, name: 40 } as const;

/** One session a comment can go to. `id` is the signer's own name for it at this address, and no use at any other. */
export interface CommentSession {
  id: string;
  name: string;
  kind: "claude" | "codex";
  state: "working" | "idle" | "waiting";
  /** When the person last sent it something, from anywhere, in seconds; 0 where that isn't known. */
  lastUsed: number;
}
/** What a session is doing, in the words every client shows: BitAgents' own (its list of threads), so that no two say it differently. */
export const SESSION_STATE_WORDS = { working: "Working", waiting: "Needs you", idle: "Idle", stopped: "Stopped", unknown: "Unknown" } as const;

export interface CommentComputer {
  name: string;
  /** When it last answered, in seconds; 0 where it never has. */
  heard: number;
  sessions: CommentSession[];
}
export interface CommentSessions {
  asOf: number;
  computers: CommentComputer[];
}

/**
 * Where a comment stands. `sent`: a relay has it, and its computer hasn't answered. `waiting`: the computer holds it until the
 * session takes something. `given`: the session has it. `unsure`: it may have arrived. The others: nothing went, and why.
 */
export const COMMENT_STEPS = ["sent", "waiting", "given", "unsure", "unreached", "old", "gone", "late", "limited", "field"] as const;
export type CommentStep = (typeof COMMENT_STEPS)[number];
/** Nothing went, and nothing will by itself: the same comment may be sent again, to any session. */
export const COMMENT_NOT_GONE: readonly CommentStep[] = ["unreached", "old", "gone", "late", "limited", "field"];
export interface CommentStanding {
  id: string;
  step: CommentStep;
  /** The session had it before this press. */
  again?: true;
}

/** Why the signer said no: `not-allowed` (ask the person), `unread` (its relays couldn't be read now), `no-session`, `unreadable`. */
export const COMMENT_SESSION_REFUSALS = ["not-allowed", "unread", "no-session", "unreadable"] as const;
export type CommentSessionRefusal = (typeof COMMENT_SESSION_REFUSALS)[number];

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => !!v && typeof v === "object" && !Array.isArray(v);
const seconds = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const COMMENT_ID = /^[0-9a-f]{24}$/;
const SESSION_HANDLE = /^[0-9a-f]{32}$/;
export const isCommentId = (v: unknown): v is string => typeof v === "string" && COMMENT_ID.test(v);
export const isCommentSession = (v: unknown): v is string => typeof v === "string" && SESSION_HANDLE.test(v);

/** The signer's list, as it may be shown: the newest-used first, each session once. Null for anything else. */
export function readCommentSessions(raw: unknown): CommentSessions | null {
  if (!isBag(raw) || !Array.isArray(raw.computers)) return null;
  const seen = new Set<string>();
  const computers: CommentComputer[] = [];
  for (const c of raw.computers.slice(0, COMMENT_TO_SESSION.computers) as unknown[]) {
    if (!isBag(c)) continue;
    const sessions: CommentSession[] = [];
    for (const s of (Array.isArray(c.sessions) ? c.sessions : []).slice(0, COMMENT_TO_SESSION.sessions) as unknown[]) {
      if (!isBag(s) || !isCommentSession(s.id) || seen.has(s.id)) continue;
      if ((s.kind !== "claude" && s.kind !== "codex") || (s.state !== "working" && s.state !== "idle" && s.state !== "waiting")) continue;
      seen.add(s.id);
      sessions.push({ id: s.id, name: cleanLine(s.name, COMMENT_TO_SESSION.name) || "Untitled thread", kind: s.kind, state: s.state, lastUsed: seconds(s.lastUsed) });
    }
    computers.push({ name: cleanLine(c.name, COMMENT_TO_SESSION.name) || "Computer", heard: seconds(c.heard), sessions: sessions.sort((a, b) => b.lastUsed - a.lastUsed) });
  }
  return { asOf: seconds(raw.asOf), computers };
}

/** One comment's step. A word this kit doesn't know is `unsure`: it is never read as sent, nor as not sent. */
export function readCommentStanding(raw: unknown): CommentStanding | null {
  if (!isBag(raw) || !isCommentId(raw.id) || typeof raw.step !== "string") return null;
  return { id: raw.id, step: COMMENT_STEPS.find((s) => s === raw.step) ?? "unsure", ...(raw.again === true ? { again: true as const } : {}) };
}

/**
 * The comment as it goes to a session: whole where it fits, else with as many of its points as do, and then `points`, how
 * many it was made with. Null where it can't be read, or doesn't fit even so.
 */
export async function commentForSession(raw: unknown): Promise<{ comment: SpatialComment; points?: number } | null> {
  const comment = readSpatialComment(raw);
  if (!comment) return null;
  const bytes = (c: SpatialComment): number => new TextEncoder().encode(writeSpatialComment(c)).length;
  if (bytes(comment) <= COMMENT_TO_SESSION.bytes) return { comment };
  // `thinComment` counts characters, and only words and names have more bytes than characters: those stay as they are.
  const text = writeSpatialComment(comment);
  const thin = await thinComment(comment, COMMENT_TO_SESSION.bytes - (new TextEncoder().encode(text).length - text.length));
  return thin && bytes(thin.comment) <= COMMENT_TO_SESSION.bytes ? { comment: thin.comment, ...(thin.shown < thin.of ? { points: thin.of } : {}) } : null;
}
