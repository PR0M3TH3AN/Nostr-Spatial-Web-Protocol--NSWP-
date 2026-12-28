/**
 * A comment made in a world, sent straight to one of the person's own agent sessions by their signer (NSWP-19): what the
 * world and the signer say about it, and nothing else. The signer keeps the list of worlds that may ask, seals the comment
 * itself and hears what became of it. A world is told names, handles and steps, and never a key, a relay or a chat.
 */
import { cleanLine } from "./chat.js";
import { cleanRelayUrl } from "./relay.js";
import { readCommentedWorld, readSpatialComment, thinComment, writeSpatialComment, type CommentedWorld, type SpatialComment } from "./spatial-comment.js";

/** `bytes`: the most of one comment, as `writeSpatialComment` writes it, in UTF-8. `asked`: the most ids in one question. */
export const COMMENT_TO_SESSION = { bytes: 22_000, asked: 20, computers: 12, sessions: 60, starts: 4, name: 40 } as const;

/** The agents a session can be of. One this kit doesn't know is left out: it couldn't say who that is. */
export const SESSION_KINDS = ["claude", "codex"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];
/** Their names, as every sentence has them. */
export const SESSION_KIND_NAMES: Readonly<Record<SessionKind, string>> = { claude: "Claude", codex: "Codex" };

/** One session a comment can go to. `id` is the signer's own name for it at this address, and no use at any other. */
export interface CommentSession {
  id: string;
  name: string;
  kind: SessionKind;
  state: "working" | "idle" | "waiting";
  /** When the person last sent it something, from anywhere, in seconds; 0 where that isn't known. */
  lastUsed: number;
  /** Whether it has the tools to build in a world, given leave (`CommentBuild`). Left out where that isn't known, which is no "no". */
  builds?: "yes" | "no";
  /** The world it was started for (`CommentStart`): there it can be offered again, instead of a new one each time. */
  buildsIn?: CommentedWorld;
}
/** What a session is doing, in the words every client shows: BitAgents' own (its list of threads), so that no two say it differently. */
export const SESSION_STATE_WORDS = { working: "Working", waiting: "Needs you", idle: "Idle", stopped: "Stopped", unknown: "Unknown" } as const;

/**
 * A new session that a computer can start for a comment: `id` is a handle like a session's, and a comment sent to it starts
 * one. The same comment never starts a second.
 */
export interface CommentStart {
  id: string;
  kind: SessionKind;
  /** The person let this world send comments, and hasn't yet said that it may start a session: asked once, from their press (`agentsAllow` with `start`). */
  ask?: true;
  /**
   * The agents whose session it can go on from (`agentsSend` with `after`): it is then told what was said there last. Only a
   * session on the same computer. Left out, from none: a world doesn't offer it, since what it asked for would be dropped.
   */
  after?: SessionKind[];
}
/**
 * Why a computer that has this agent can't start a session with it now: it is being looked at (`checking`), the look wasn't
 * good (`not-proven`), the program is too old, or it can't be looked at there. `unknown` for a word this kit doesn't know.
 */
export const COMMENT_STARTS_NOT = ["checking", "not-proven", "too-old", "cannot-check"] as const;
export type CommentStartsNot = (typeof COMMENT_STARTS_NOT)[number] | "unknown";

export interface CommentComputer {
  name: string;
  /** When it last answered, in seconds; 0 where it never has. */
  heard: number;
  sessions: CommentSession[];
  /** The new sessions it can start. Left out where it can't, or doesn't say. */
  starts?: CommentStart[];
  /** Why it can't start one with an agent that it has. Never of one that stands in `starts`. */
  startsNot?: Partial<Record<SessionKind, CommentStartsNot>>;
  /**
   * The agents whose allowance is used up, as far as this computer has heard: until when, in seconds, or 0 where nobody said the
   * hour. They stay in `starts`. With 0 they may have bought more since, so it is said, and the press is left to them.
   */
  spent?: Partial<Record<SessionKind, number>>;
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
/** The reasons a step may come with. Any other is left out, and the step's own words are what is said. */
export const COMMENT_WHYS = {
  /** `turn`: the session is in the middle of one. `chatgpt`: it takes this only once it is open in ChatGPT on its computer. */
  waiting: ["turn", "chatgpt"],
  /** The agent's allowance is used up: `until` says until when, where that is known, and `kept` that the comment stands in the chat. */
  unsure: ["allowance"],
  /** `taken-back`: the person took it back. `after`: the session it was to go on from isn't there. The others as in `COMMENT_STARTS_NOT`. */
  gone: ["taken-back", "after", "not-proven", "too-old", "cannot-check"],
  /**
   * `many`: too many went, or were started, lately. `list`: the computer couldn't write it down. And of one that was to start a
   * session, `building`: that computer has as many at work as it takes; `seat`: the leave to build given with the same comment
   * before still stands (`CommentBuild.of`), and has to end first; the others as in `COMMENT_STARTS_NOT`.
   */
  limited: ["building", "many", "seat", "list", "checking", "not-proven", "too-old", "cannot-check"],
} as const;
export type CommentWhy = (typeof COMMENT_WHYS)[keyof typeof COMMENT_WHYS][number];
/** Nothing went, and nothing will by itself: the same comment may be sent again, to any session. */
export const COMMENT_NOT_GONE: readonly CommentStep[] = ["unreached", "old", "gone", "late", "limited", "field"];
export interface CommentStanding {
  id: string;
  step: CommentStep;
  /** The session had it before this press. */
  again?: true;
  /**
   * Only of a comment sent with leave to build (`CommentBuild`): whether the leave went along with it, and, once its computer
   * has said so, whether it could be used. It may turn from true to false. Left out, it is false.
   */
  build?: boolean;
  /**
   * Of a comment sent to a new session (`CommentStart`): the handle of the session it started, once that stands in the
   * list. Whatever comes after goes there.
   */
  session?: string;
  /** Why it stands there (`COMMENT_WHYS`). Left out where that isn't known. It may change while the step stays. */
  why?: CommentWhy;
  /** With `allowance`: until when, in seconds, where the hour is known. */
  until?: number;
  /** With `allowance`: the comment was found in the chat. Left out, nobody knows. */
  kept?: true;
}

/** `chars`: the most of a leave to build, as JSON. `world`: of the world's name. `aheadS`: how far ahead it may end, in seconds. */
export const COMMENT_BUILD = { chars: 1000, relays: 3, world: 80, aheadS: 61 * 60 } as const;

/**
 * Leave to build in this world, given along with one comment to one session. The world's page makes it, only at the
 * person's own press for it: the signer can't see that press, so the page has to hold it.
 */
export interface CommentBuild {
  v: 1;
  /** A key the page made for this alone (the public half, 64 hex), and the relays it listens on: one to three, `wss://`. */
  page: string;
  relays: string[];
  /** The secret for one seat (32 hex). A second press on the same leave keeps it, and the comment's id. */
  seat: string;
  /** The spot, in metres. */
  place: { x: number; z: number };
  world: string;
  /** When it ends, in seconds. */
  until: number;
  /** The id of the comment this one repeats, where that went without leave. */
  of?: string;
}

/**
 * Why the signer said no: `not-allowed` (ask the person), `unread` (its relays couldn't be read now), `no-session`,
 * `unreadable`, `build` (the leave to build isn't as it has to be, or its time is over: the comment didn't go either),
 * `after` (it can't go on from that session, and nothing went).
 */
export const COMMENT_SESSION_REFUSALS = ["not-allowed", "unread", "no-session", "unreadable", "build", "after"] as const;
export type CommentSessionRefusal = (typeof COMMENT_SESSION_REFUSALS)[number];

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => !!v && typeof v === "object" && !Array.isArray(v);
const seconds = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const COMMENT_ID = /^[0-9a-f]{24}$/;
const SESSION_HANDLE = /^[0-9a-f]{32}$/;
export const isCommentId = (v: unknown): v is string => typeof v === "string" && COMMENT_ID.test(v);
export const isCommentSession = (v: unknown): v is string => typeof v === "string" && SESSION_HANDLE.test(v);

const sessionKind = (v: unknown): SessionKind | undefined => SESSION_KINDS.find((k) => k === v);
/** What is said of each agent, for the ones this kit knows; undefined where that is nothing. */
function ofKinds<T>(raw: unknown, read: (v: unknown, kind: SessionKind) => T | undefined): Partial<Record<SessionKind, T>> | undefined {
  if (!isBag(raw)) return undefined;
  const out: Partial<Record<SessionKind, T>> = {};
  for (const kind of SESSION_KINDS) {
    const got = Object.hasOwn(raw, kind) ? read(raw[kind], kind) : undefined;
    if (got !== undefined) out[kind] = got;
  }
  return Object.keys(out).length ? out : undefined;
}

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
      const kind = sessionKind(s.kind);
      if (!kind || (s.state !== "working" && s.state !== "idle" && s.state !== "waiting")) continue;
      seen.add(s.id);
      const buildsIn = readCommentedWorld(s.buildsIn);
      sessions.push({ id: s.id, name: cleanLine(s.name, COMMENT_TO_SESSION.name) || "Untitled thread", kind, state: s.state, lastUsed: seconds(s.lastUsed), ...(s.builds === "yes" || s.builds === "no" ? { builds: s.builds } : {}), ...(buildsIn ? { buildsIn } : {}) });
    }
    const starts: CommentStart[] = [];
    for (const s of (Array.isArray(c.starts) ? c.starts : []).slice(0, COMMENT_TO_SESSION.starts) as unknown[]) {
      // A kind this kit doesn't know is left out: it couldn't say what the person would start.
      const kind = isBag(s) ? sessionKind(s.kind) : undefined;
      if (!isBag(s) || !kind || !isCommentSession(s.id) || seen.has(s.id)) continue;
      seen.add(s.id);
      const after = Array.isArray(s.after) ? SESSION_KINDS.filter((k) => (s.after as unknown[]).includes(k)) : [];
      starts.push({ id: s.id, kind, ...(s.ask === true ? { ask: true as const } : {}), ...(after.length ? { after } : {}) });
    }
    const startsNot = ofKinds(c.startsNot, (v, kind) => (typeof v !== "string" || starts.some((s) => s.kind === kind) ? undefined : (COMMENT_STARTS_NOT.find((w) => w === v) ?? ("unknown" as const))));
    const spent = ofKinds(c.spent, (v) => (v === 0 ? 0 : seconds(v) || undefined));
    computers.push({ name: cleanLine(c.name, COMMENT_TO_SESSION.name) || "Computer", heard: seconds(c.heard), sessions: sessions.sort((a, b) => b.lastUsed - a.lastUsed), ...(starts.length ? { starts } : {}), ...(startsNot ? { startsNot } : {}), ...(spent ? { spent } : {}) });
  }
  return { asOf: seconds(raw.asOf), computers };
}

const onlyThese = (bag: Bag, names: readonly string[]): boolean => Object.keys(bag).every((k) => names.includes(k));
/** A leave to build, read whole and never mended: null where a part isn't as it has to be, one is too many, or its time is over. */
export function readCommentBuild(raw: unknown, now = Math.floor(Date.now() / 1000)): CommentBuild | null {
  if (!isBag(raw) || !onlyThese(raw, ["v", "page", "relays", "seat", "place", "world", "until", "of"]) || raw.v !== 1) return null;
  const { page, relays, seat, place, world, until, of } = raw;
  if (typeof page !== "string" || !/^[0-9a-f]{64}$/.test(page) || typeof seat !== "string" || !/^[0-9a-f]{32}$/.test(seat)) return null;
  if (!Array.isArray(relays) || !relays.length || relays.length > COMMENT_BUILD.relays || !relays.every((r): r is string => typeof r === "string" && r.startsWith("wss://") && !!cleanRelayUrl(r))) return null;
  if (!isBag(place) || !onlyThese(place, ["x", "z"]) || !Number.isFinite(place.x) || !Number.isFinite(place.z)) return null;
  if (typeof world !== "string" || world.length > COMMENT_BUILD.world || /[\p{Cc}\u2028\u2029]/u.test(world)) return null;
  if (!Number.isSafeInteger(until) || (until as number) <= now || (until as number) > now + COMMENT_BUILD.aheadS) return null;
  if (of !== undefined && !isCommentId(of)) return null;
  const build: CommentBuild = { v: 1, page, relays: [...relays], seat, place: { x: place.x as number, z: place.z as number }, world, until: until as number, ...(of !== undefined ? { of } : {}) };
  return JSON.stringify(build).length <= COMMENT_BUILD.chars ? build : null;
}

/** One comment's step. A word this kit doesn't know is `unsure`: it is never read as sent, nor as not sent. */
export function readCommentStanding(raw: unknown): CommentStanding | null {
  if (!isBag(raw) || !isCommentId(raw.id) || typeof raw.step !== "string") return null;
  const step = COMMENT_STEPS.find((s) => s === raw.step) ?? "unsure";
  // Where nothing went, no leave did.
  const build = typeof raw.build === "boolean" ? { build: raw.build && !COMMENT_NOT_GONE.includes(step) } : {};
  // By the step as it came: a reason for a step this kit doesn't know is none for `unsure`.
  const why = Object.hasOwn(COMMENT_WHYS, raw.step) ? (COMMENT_WHYS[raw.step as keyof typeof COMMENT_WHYS] as readonly CommentWhy[]).find((w) => w === raw.why) : undefined;
  const spent = why === "allowance" ? { ...(seconds(raw.until) ? { until: seconds(raw.until) } : {}), ...(raw.kept === true ? { kept: true as const } : {}) } : {};
  return { id: raw.id, step, ...(raw.again === true ? { again: true as const } : {}), ...build, ...(isCommentSession(raw.session) ? { session: raw.session } : {}), ...(why ? { why } : {}), ...spent };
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
