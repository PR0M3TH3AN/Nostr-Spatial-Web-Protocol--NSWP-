/**
 * The comments somebody made in this world and hasn't sent (comment-tool.ts): kept in this browser, for this world
 * alone. Each is the form that is sent (core `SpatialComment`) and nothing else, read again as strictly as a
 * stranger's when it is taken out. One is written down as soon as it has a mark, so a closed tab loses nothing.
 */
import { readSpatialComment, type SpatialComment } from "@nswp/core";

/** The most that wait in one world, and the most characters they take together. */
export const COMMENT_BOOK = { most: 20, chars: 600_000, key: "nswp:comments:v1:" } as const;

export type CommentKept = "kept" | "full" | "not-kept";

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
  const write = (): boolean => {
    const raw = JSON.stringify(list.filter((c) => !unkept.has(c.id)));
    if (!store || raw.length > COMMENT_BOOK.chars) return false;
    try {
      if (raw === "[]") store.removeItem(key);
      else store.setItem(key, raw);
      return true;
    } catch {
      return false;
    }
  };
  return {
    get list() {
      return list;
    },
    put(comment, was = comment.id) {
      fresh();
      const at = list.findIndex((c) => c.id === was);
      if (at < 0 && list.length >= COMMENT_BOOK.most) return "full";
      unkept.delete(was);
      list = at < 0 ? [comment, ...list] : list.map((c, i) => (i === at ? comment : c));
      if (write()) return "kept";
      unkept.add(comment.id);
      write();
      return "not-kept";
    },
    remove(id) {
      fresh();
      unkept.delete(id);
      list = list.filter((c) => c.id !== id);
      write();
    },
  };
}
