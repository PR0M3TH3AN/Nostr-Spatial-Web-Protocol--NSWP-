/**
 * The comments somebody made in this world and hasn't sent (comment-tool.ts): kept in this browser, for this world
 * alone. Each is the form that is sent (core `SpatialComment`) and nothing else, read again as strictly as a
 * stranger's when it is taken out. One is written down as soon as it has a mark, so a closed tab loses nothing.
 */
import { cleanLine, COMMENT_TO_SESSION, isCommentId, readSpatialComment, SESSION_KINDS, type SpatialComment } from "@nswp/core";
import type { CommentWent } from "./comment-choice.js";
import { COMMENT_BOOK } from "./comment-row.js";

export { COMMENT_BOOK };

/** "full": as many wait as the book holds. "no-room": this browser's store for the site is full. "not-kept": it keeps nothing here, or not this. */
export type CommentKept = "kept" | "full" | "no-room" | "not-kept";

/** Why a browser's store took nothing. Firefox has had a name of its own for it. */
const commentRefusal = (e: unknown): CommentKept => (/quota/i.test((e as { name?: string } | null)?.name ?? "") ? "no-room" : "not-kept");

/** Twelve random bytes, written as the form's id. A comment that changes gets a new one. */
export function newCommentId(): string {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A comment as the form reads it, with no words yet if it has none: a spot alone is one only once it has words. */
function readKeptComment(raw: unknown): SpatialComment | null {
  const words = (raw as { text?: unknown } | null)?.text;
  if (words !== "") return readSpatialComment(raw);
  const read = readSpatialComment({ ...(raw as object), text: "." });
  return read && { ...read, text: "" };
}

export interface CommentBook {
  readonly list: readonly SpatialComment[];
  /** Keep this one: in the place of `was` where that is here, else first. Still held for this visit where the browser won't keep it. */
  put(comment: SpatialComment, was?: string): CommentKept;
  remove(id: string): void;
  /** To whom this one was sent, where it was and hasn't been seen to arrive: its pin stays until then. */
  went(id: string): CommentWent | null;
  /** Written down as sent to `to`, or, with null, as not sent after all. */
  setWent(id: string, to: CommentWent | null): void;
  /** Whether a comment would be kept now, tried with one's length of letters and taken out again: known before anything is said. */
  room(): CommentKept;
}

type CommentStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function createCommentBook(place: string, store: CommentStore | null): CommentBook {
  const key = COMMENT_BOOK.key + place;
  const take = (): SpatialComment[] | null => {
    try {
      const raw = store?.getItem(key);
      if (!raw || raw.length > COMMENT_BOOK.chars) return raw ? null : [];
      const kept: unknown = JSON.parse(raw);
      return Array.isArray(kept) ? kept.slice(0, COMMENT_BOOK.most).flatMap((c) => readKeptComment(c) ?? []) : [];
    } catch {
      return null;
    }
  };
  let list: SpatialComment[] = take() ?? [];
  /** As another tab of this world may have left it: what is only here is kept too. */
  const fresh = () => {
    const there = take();
    if (there) list = [...list.filter((c) => unkept.has(c.id) && !there.some((t) => t.id === c.id)), ...there];
  };
  /** Those the browser wouldn't keep. */
  const unkept = new Set<string>();
  const write = (): CommentKept => {
    const raw = JSON.stringify(list.filter((c) => !unkept.has(c.id)));
    if (!store || raw.length > COMMENT_BOOK.chars) return "not-kept";
    try {
      if (raw === "[]") store.removeItem(key);
      else store.setItem(key, raw);
      return "kept";
    } catch (e) {
      return commentRefusal(e);
    }
  };
  const wentKey = COMMENT_BOOK.went + place;
  const takeWent = (): Map<string, CommentWent> => {
    const out = new Map<string, CommentWent>();
    try {
      for (const [id, to] of Object.entries(JSON.parse(store?.getItem(wentKey) ?? "{}") as Record<string, { name?: unknown; off?: unknown; kind?: unknown; computer?: unknown } | null>)) {
        const name = cleanLine(to?.name, COMMENT_TO_SESSION.name);
        const kind = SESSION_KINDS.find((k) => k === to?.kind);
        const computer = cleanLine(to?.computer, COMMENT_TO_SESSION.name);
        if (isCommentId(id) && name && out.size < COMMENT_BOOK.most) out.set(id, { name, ...(kind ? { kind } : {}), ...(computer ? { computer } : {}), ...(to?.off === true ? { off: true as const } : {}) });
      }
    } catch {
      /* nothing of it can be read: those pins are comments not sent, and the signer still knows their ids */
    }
    return out;
  };
  const went = takeWent();
  const setWent = (id: string, to: CommentWent | null) => {
    if (!to && !went.has(id)) return;
    if (to) went.set(id, to);
    else went.delete(id);
    // What another tab wrote stays, for the comments that are still here.
    const all = new Map([...takeWent(), ...went]);
    if (!to) all.delete(id);
    try {
      if (all.size) store?.setItem(wentKey, JSON.stringify(Object.fromEntries(all)));
      else store?.removeItem(wentKey);
    } catch {
      /* for this visit, then */
    }
  };
  return {
    went: (id) => went.get(id) ?? null,
    setWent,
    get list() {
      return list;
    },
    put(comment, was = comment.id) {
      fresh();
      const at = list.findIndex((c) => c.id === was);
      if (at < 0 && list.length >= COMMENT_BOOK.most) return "full";
      unkept.delete(was);
      list = at < 0 ? [comment, ...list] : list.map((c, i) => (i === at ? comment : c));
      const how = write();
      if (how === "kept") return how;
      unkept.add(comment.id);
      write();
      return how;
    },
    remove(id) {
      fresh();
      unkept.delete(id);
      setWent(id, null);
      list = list.filter((c) => c.id !== id);
      write();
    },
    room() {
      if (!store) return "not-kept";
      try {
        store.setItem(COMMENT_BOOK.tried, "-".repeat(COMMENT_BOOK.room));
        return "kept";
      } catch (e) {
        return commentRefusal(e);
      } finally {
        try {
          store.removeItem(COMMENT_BOOK.tried);
        } catch {
          /* a store that takes nothing holds nothing */
        }
      }
    },
  };
}
