/**
 * "Comment to an agent" as it stands from a world's first moment: its row, and the row that counts the comments not
 * sent. The tool behind them (comment-tool.ts: the pen, the card, the sending) is a file of its own, fetched quietly
 * once the place stands still (late.ts). By the first press it is there, and that press opens it at once.
 *
 * - Pressed before it has come, the press isn't lost: it says so, the menu stays, and the pen is out as it comes.
 * - A file that didn't come is asked for again at the next press.
 * - Comments that wait here have their pins drawn by the tool: with any, it is fetched as soon as the world draws.
 */
import type { CommentEars, CommentTool, CommentToolOptions } from "./comment-tool.js";
import { askAgain, onceQuiet } from "./late.js";
import type { Controls, UiAction } from "./ui/model.js";

/** The most that wait in one world, the most characters they take together, and where they are kept (comment-book.ts). */
export const COMMENT_BOOK = { most: 20, chars: 600_000, key: "nswp:comments:v1:", went: "nswp:comments-went:v1:", tried: "nswp:comments:try", room: 4000 } as const;

export const COMMENT_ROW_SAYS = {
  row: "Comment to an agent",
  waiting: (n: number) => `Comments not sent · ${n}`,
  onItsWay: (n: number) => `Comments on their way · ${n}`,
  coming: "One moment, it's loading…",
  failed: "That didn't load. Press it again, or refresh the page.",
  ready: "Ready now. Press it again.",
} as const;

/** Pressed this long ago and only here now, the pen doesn't come out by itself: they may be at something else. In ms. */
export const COMMENT_PRESS_MS = 15_000;

/** A file that comes sooner than this after the press isn't announced: the card itself is the answer. In ms. */
export const COMMENT_SLOW_MS = 600;

/** Which place this is, and where its comments are kept. */
export const commentPlace = (o: Pick<CommentToolOptions, "place">): string => o.place?.() ?? (typeof location === "undefined" ? "/" : location.pathname);
export function commentShelf(o: Pick<CommentToolOptions, "store">): NonNullable<CommentToolOptions["store"]> | null {
  if (o.store !== undefined) return o.store;
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** How many comments are kept here, and how many of them were sent and are on their way: counted, not read. */
function countComments(place: string, store: Pick<Storage, "getItem"> | null): { all: number; went: number } {
  try {
    const raw = store?.getItem(COMMENT_BOOK.key + place);
    if (!raw || raw.length > COMMENT_BOOK.chars) return { all: 0, went: 0 };
    const kept: unknown = JSON.parse(raw);
    const ids = Array.isArray(kept) ? kept.slice(0, COMMENT_BOOK.most).map((c: { id?: unknown } | null) => c?.id) : [];
    const gone = Object.keys(JSON.parse(store?.getItem(COMMENT_BOOK.went + place) ?? "{}") as object);
    return { all: ids.length, went: ids.filter((id) => gone.includes(id as string)).length };
  } catch {
    return { all: 0, went: 0 };
  }
}

/** The tool's two rows, the same before it has come and after. */
export function commentRows(o: { count: () => { all: number; went: number }; start: () => void; next: () => void }): [UiAction, UiAction] {
  const S = COMMENT_ROW_SAYS;
  return [
    { id: "comment", section: "travel", icon: "note", label: S.row, short: "Comment", careful: false, act: o.start },
    {
      id: "comments-waiting",
      section: "travel",
      icon: "pin",
      label: () => {
        const { all, went } = o.count();
        return all - went || !all ? S.waiting(all - went) : S.onItsWay(all);
      },
      short: "Comments",
      hidden: () => o.count().all === 0,
      // Both rows only open something here: nothing is sent before "Send to an agent".
      careful: false,
      act: o.next,
    },
  ];
}

export interface CommentRows {
  /** Hear a headset session's triggers: said before three takes the session, so that the pen is asked first. */
  watch(session: XRSession): void;
  /** The tool, once its file has come. */
  readonly tool: CommentTool | null;
  dispose(): void;
}

/** The two rows now, and the tool behind them as it comes. */
export function addCommentRows(
  controls: Controls,
  o: CommentToolOptions,
  late: { load?: () => Promise<Pick<typeof import("./comment-tool.js"), "addCommentTool">>; after?: PromiseLike<unknown> } = {},
): CommentRows {
  const load = late.load ?? askAgain(() => import("./comment-tool.js"), import.meta.url);
  const S = COMMENT_ROW_SAYS;
  let tool: CommentTool | null = null;
  let coming: Promise<void> | null = null;
  let gone = false;
  let pressed: { at: number; row: "start" | "next" } | null = null;
  let slow: ReturnType<typeof setTimeout> | undefined;
  let session: XRSession | null = null;
  let ears: CommentEars | null = null;

  const come = (): Promise<void> =>
    (coming ??= load().then(
      ({ addCommentTool }) => {
        clearTimeout(slow);
        if (gone || tool) return;
        // Its own rows stand in the places of these.
        tool = addCommentTool(controls, o);
        if (session) ears = tool.hear(session);
        const was = pressed;
        pressed = null;
        if (!was) return;
        if (performance.now() - was.at > COMMENT_PRESS_MS) controls.say(S.ready);
        else tool[was.row]();
      },
      (e) => {
        clearTimeout(slow);
        coming = null;
        if (pressed && !gone) controls.say(S.failed);
        pressed = null;
        throw e;
      },
    ));
  const press = (row: "start" | "next") => () => {
    if (tool) return tool[row]();
    pressed = { at: performance.now(), row };
    // Said only where it takes a moment: a line stands for seconds, and would still say so beside the card.
    clearTimeout(slow);
    slow = setTimeout(() => controls.say(S.coming), COMMENT_SLOW_MS);
    come().catch(() => {});
  };
  const count = () => countComments(commentPlace(o), commentShelf(o));
  controls.add(...commentRows({ count, start: press("start"), next: press("next") }));
  // Comments that wait have pins in the world, seen once the tool is here: sooner then.
  const callOff = onceQuiet(come, { frames: () => o.renderer.info.render.frame, soon: count().all > 0, ...(late.after ? { after: late.after } : {}) });

  return {
    get tool() {
      return tool;
    },
    watch(now) {
      session = now;
      ears = tool?.hear(now) ?? null;
      // Listened for from here on, whenever the tool comes: a listener added later would hear a press after the world.
      const tell = (name: "selectstart" | "select" | "selectend") => now.addEventListener(name, (e) => void (session === now && ears?.[name](e)));
      tell("selectstart");
      tell("select");
      tell("selectend");
      now.addEventListener("end", () => {
        if (session !== now) return;
        ears?.end();
        session = ears = null;
      });
    },
    dispose() {
      gone = true;
      clearTimeout(slow);
      callOff();
      if (tool) return tool.dispose();
      controls.remove("comment");
      controls.remove("comments-waiting");
    },
  };
}
