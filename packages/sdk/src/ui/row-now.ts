/**
 * How a pressed row stands while something outside the menu decides (docs/controls-kit.md, "A row that waits"): their
 * sign-in address is asking, it is being done, it is done, it failed, or nobody knows yet. Each state once, for every
 * row alike and for a question drawn in the menu (ui/vr-way.ts). The row itself shows it, in its own place.
 *
 * "Asking" comes by itself for any row whose press opened the sign-in address's window (`askWindowOpened`). What came of it is
 * the row's to say (`rowHere`, ui/row-here.ts), and a row that says nothing is as it was once the window has gone.
 */
import { CHECKING_PAID } from "../pay-answer.js";

/** The tab their sign-in address's question is drawn in (ui/vr-way.ts), there only while one is up. */
// Twelve letters at most, as a client's menu takes a tab's id (core menu.ts, `TAB_NAME`): "bl" for BitLogin.
export const VR_ASKS_TAB = "bl-asks";

/** `held`: the browser held the window back. `no`: a payment that was not made, by their sign-in address's own word. */
export type RowIs = "asking" | "held" | "working" | "done" | "no" | "failed" | "unknown";

/** A press that comes up under the finger isn't taken this soon: it may have been meant for what was there. */
export const ROW_GUARD_MS = 900;
/** What came of it stands this long on the row; then the row is as it now is. */
export const ROW_DONE_MS = 4000;
/** A window opened this long after a press isn't that press's any more. (A browser opens one only within about five.) */
const ROW_PRESS_MS = 8000;
/** A window the browser held back is offered this long; and it goes with the next press elsewhere. */
const ROW_HELD_MS = 60_000;
/** Closed with nothing said: a payment's row says that it is being checked for no longer than this by itself. */
const ROW_CHECK_MS = 15_000;
/** And one that is being done says so no longer than this, if nothing is heard of it. */
const ROW_WORKS_MS = 60_000;
/** The page's last word comes within this of its closing: until then the row waits, and isn't offered again. */
const ROW_LAST_WORD_MS = 700;

export interface RowNowButton {
  label: string;
  /** The one a press on the row itself is. */
  main?: true;
}
/** As drawn. `ready`: its buttons take a press; before, they are drawn faded. */
export interface RowNowView {
  is: RowIs;
  words: string;
  small: string;
  buttons: RowNowButton[];
  ready: boolean;
  /** The row's own words, whose height it keeps. */
  was: string;
}

interface Standing {
  is: RowIs;
  words: string;
  small?: string;
  buttons: (RowNowButton & { act: () => void })[];
  since: number;
  /** The row's own words at the press. */
  was: string;
  /** Whether the row is still about what was pressed: a person's row may be about somebody else by now. */
  still: () => boolean;
}

/** The sign-in address's window, as it was opened for a question. */
export interface RowWindow {
  /** What it is called: "BitLogin". */
  name: string;
  money: boolean;
  /** Bring it to the front, where that works. */
  front: (() => void) | null;
  still(): boolean;
  whenGone(fn: () => void): () => void;
  /**
   * Ask the sign-in address to put its question away. It never closes here: a payment that has begun goes on ("paying").
   * Null where it gives no word. Left out where nothing is asked that could be put away (signing in).
   */
  putAway?: () => Promise<"closed" | "paying" | "none" | null>;
}

/**
 * What a row says of what its press came to. Each returns what is still to be said: "" where the row is in sight and says
 * it itself, else the whole of it, for the line the menu speaks in.
 */
export interface RowHandle {
  /** It is being done, or looked for: nothing to press. */
  working(words: string, small?: string): string;
  /** `said`: more than the row has room for. */
  done(words: string, said?: string): string;
  /** Not paid, by their sign-in address's own word. */
  no(words: string, small?: string, said?: string): string;
  /** Certain that nothing was done. Stays until they press. `again` left out: only OK. Never of a payment. */
  failed(small: string, again?: () => void, said?: string): string;
  /** Nobody knows. Stays until they press, and never offers to do it again: only to look. */
  unknown(small: string, look: () => void, said?: string): string;
  /** Nothing to say: the row as it is. */
  clear(): void;
}

export interface RowsNow {
  /** How a row stands, or null for a row as it is. */
  of(id: string): RowNowView | null;
  /** The row that waits for their sign-in address now ("" where none was pressed), for whoever draws no row of it. */
  asks(): (RowNowView & { row: string }) | null;
  /** A press on the row itself. False where the row is as it is, and the press is the row's own. */
  takes(id: string): boolean;
  /** A press on one of its buttons. */
  press(id: string, n: number): void;
  /** The row whose press is running now: one it presses in turn (Buy, which signs them in first) is that one's. */
  readonly pressing: string | null;
  /** Run what a press does, as this row's: what it opens and says is the row's. `by`: the row that pressed this one. */
  running<T>(id: string, by: string | null, again: () => void, label: () => string, act: () => T): T;
  /** Say that a renderer shows this row now. */
  seenBy(fn: (id: string) => boolean): () => void;
  asked(win: RowWindow): void;
  /**
   * A press for the sign-in address while its window is still up for another question: that one comes to the front, and
   * true is returned: this press opens nothing. Never where a window can't be brought to the front.
   */
  answerFirst(): boolean;
  held(name: string): boolean;
  here(as?: string, still?: () => boolean): RowHandle;
  /** Said in a headset for as long as it is set: a question waits at a wrist that isn't up (console.ts). */
  waits: string;
  /** What a row last said of itself, and when: for a question drawn in the menu, which is about the same thing. */
  told(): { is: RowIs; words: string; small: string; at: number } | null;
  /** Press the row pressed last once more, for a question that came of it. Null where that was too long ago. */
  again(): (() => void) | null;
  /** Press "Look again" on the row that last said nobody knows. False where none does. */
  lookAgain(): boolean;
}

/** What a sign-in address is called on a row and in a line: "BitLogin", or the address of any other. */
export const askedName = (host: string): string => (/^bitlogin\./.test(host) ? "BitLogin" : host);

/** Whose rows the sign-in address's window belongs to: the menu that was pressed last, else the one that signs in. */
let askedOf: RowsNow | null = null;
export const rowsAsked = (rows: RowsNow | undefined): void => void (rows && (askedOf = rows));
/** The signer opened its window for a question, or to sign in. */
export const askWindowOpened = (win: RowWindow): void => askedOf?.asked(win);
/** The browser held it back. True where the row they pressed offers to open it again. */
export const askWindowHeld = (name: string): boolean => askedOf?.held(name) ?? false;
/** See `RowsNow.answerFirst`. */
export const askAnswerFirst = (): boolean => askedOf?.answerFirst() ?? false;

export function createRowsNow(changed: () => void, tellThem: (words: string) => void = () => {}, after: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms)): RowsNow {
  const standing = new Map<string, Standing>();
  const viewers = new Set<(id: string) => boolean>();
  /** The act that is running, and the last press: a window opened soon after it is its. */
  let acting: string | null = null;
  let last: { id: string; again: () => void; at: number; was: string; still: () => boolean } | null = null;
  /** The window that is up for a question, and whose row it is. */
  let open: { id: string; win: RowWindow } | null = null;
  let lastTold: ReturnType<RowsNow["told"]> = null;
  const here = (id: string): Standing | null => {
    const s = standing.get(id);
    return s && s.still() ? s : null;
  };
  const ready = (s: Standing): boolean => Date.now() - s.since >= ROW_GUARD_MS;
  const put = (id: string, s: Omit<Standing, "since">, stays?: number): Standing => {
    const made: Standing = { ...s, since: Date.now() };
    standing.set(id, made);
    changed();
    // Drawn again as its buttons begin to count, and as its moment is over.
    if (s.buttons.length) after(() => standing.get(id) === made && changed(), ROW_GUARD_MS + 20);
    if (stays) after(() => drop(id, made), stays);
    return made;
  };
  const drop = (id: string, only?: Standing): void => {
    if (only ? standing.get(id) !== only : !standing.has(id)) return;
    standing.delete(id);
    changed();
  };
  const view = (s: Standing): RowNowView => ({ is: s.is, words: s.words, small: s.small ?? "", buttons: s.buttons.map(({ label, main }) => ({ label, ...(main ? { main } : {}) })), ready: ready(s), was: s.was });
  const seen = (id: string): boolean => !!here(id) && [...viewers].some((fn) => fn(id));
  const recent = () => (last && Date.now() - last.at < ROW_PRESS_MS ? last : null);
  const button = (id: string, label: string, act: () => void, main = false) => ({ label, ...(main ? { main: true as const } : {}), act: () => (drop(id), act()) });

  const rows: RowsNow = {
    of(id) {
      const s = here(id);
      return s && view(s);
    },
    asks() {
      for (const [row, s] of standing) if ((s.is === "asking" || s.is === "held") && (row === "" || s.still())) return { ...view(s), row };
      return null;
    },
    takes(id) {
      const s = here(id);
      if (!s) return false;
      if (!ready(s)) return true;
      // Its window has just been closed, and that hasn't been seen yet: a press is the row's own again. Never a payment's.
      if (s.is === "asking" && open?.id === id && !open.win.money && !open.win.still()) return drop(id, s), false;
      // Said and done: the row is itself again at the next press.
      if (s.is === "done" || s.is === "no") return drop(id, s), false;
      (s.buttons.find((b) => b.main) ?? s.buttons[0])?.act();
      return true;
    },
    press(id, n) {
      const s = here(id) ?? (id === "" ? standing.get("") : null);
      if (s && ready(s)) s.buttons[n]?.act();
    },
    get pressing() {
      return acting;
    },
    running(id, by, again, label, act) {
      const outer = acting;
      // A press on a question is about whatever was pressed before it.
      if (by === null && !id.startsWith("bitlogin-asks-")) {
        const was = label();
        last = { id, again, at: Date.now(), was, still: () => label() === was };
        rowsAsked(rows);
        // They went on to something else: what the browser held back is offered no more.
        for (const [row, s] of standing) if (s.is === "held" && row !== id) standing.delete(row);
      }
      acting = by ?? id;
      try {
        return act();
      } finally {
        acting = outer;
      }
    },
    seenBy(fn) {
      viewers.add(fn);
      return () => void viewers.delete(fn);
    },
    asked(win) {
      const by = recent();
      const id = by?.id ?? "";
      const before = standing.get(id);
      for (const [row, s] of standing) if (s.is === "asking" || s.is === "held") standing.delete(row);
      const { front } = win;
      const asks = (words: string, buttons: Standing["buttons"]) => put(id, { is: "asking", words, was: by?.was ?? "", still: by?.still ?? (() => true), buttons });
      const show = front ? [{ label: "Show it", main: true as const, act: front }] : [];
      const words = `${win.name} is asking`;
      // "Not now" on the row: what came of it is said by whoever asked, as if it had been pressed in the window.
      const away = () => {
        const waits = (made = asks(words, []));
        void win.putAway!().then((how) => {
          if (standing.get(id) !== waits || !win.still()) return;
          // Money may be on its way: it stays up, and is waited for.
          if (how === "paying") made = asks("Still being checked.", show);
          // Answered under its own id already: a row nobody says anything of is as it was, also where its window stays.
          else if (how === "closed") after(() => drop(id, waits), ROW_LAST_WORD_MS);
          else {
            // It put nothing away (an older one, or its page has moved on): the window itself comes forward, to be answered there.
            made = asks(words, show);
            front!();
          }
        });
      };
      let made = asks(words, front && win.putAway ? [{ label: win.money ? "Don't pay" : "Not now", act: away }, ...show] : show);
      const mine = { id, win };
      open = mine;
      win.whenGone(() => {
        if (open === mine) open = null;
        if (standing.get(id) !== made) return;
        // Closed with nothing said. Of a payment that says nothing yet: looked for, never offered again at once.
        if (win.money) return void put(id, { is: "working", words: CHECKING_PAID, was: made.was, still: made.still, buttons: [] }, ROW_CHECK_MS);
        // What was being done as it asked goes on, now that it has been answered; or its page was closed, and that is said.
        after(() => (before?.is === "working" && standing.get(id) === made ? void put(id, { ...before }, ROW_WORKS_MS) : drop(id, made)), ROW_LAST_WORD_MS);
      });
    },
    held(name) {
      const by = recent();
      if (!by) return false;
      put(by.id, { is: "held", words: by.was, small: "The browser held the window back.", was: by.was, still: by.still, buttons: [button(by.id, `Open ${name}`, by.again, true)] }, ROW_HELD_MS);
      return true;
    },
    answerFirst() {
      const by = recent();
      // Asked again from the same row, it is the same question: its window is shown anew, as ever.
      if (!open || !open.win.front || !open.win.still() || standing.get(open.id)?.is !== "asking" || !by || by.id === open.id) return false;
      const { win } = open;
      win.front!();
      // A moment after the press, so that whatever the press itself says doesn't take its place.
      after(() => tellThem(`Answer ${win.name} first.`), 60);
      return true;
    },
    here(as, still) {
      const id = as ?? acting ?? "";
      const mine = last && (last.id === id || last.id === acting) ? last : null;
      const about = still ?? (last?.id === id ? last.still : () => true);
      const was = mine?.was ?? "";
      // What this press opens is shown on the row named, where it isn't the one pressed.
      if (last && last.id === acting) last = { ...last, id, still: about };
      const tell = (s: Omit<Standing, "since" | "still" | "was">, said: string, stays?: number): string => {
        lastTold = { is: s.is, words: s.words, small: s.small ?? "", at: Date.now() };
        if (id) put(id, { ...s, was, still: about }, stays);
        return id && seen(id) ? "" : said;
      };
      const ok = button(id, "OK", () => {});
      const heldBack = () => standing.get(id)?.is === "held";
      const both = (words: string, small = "") => [words, small].filter(Boolean).join(" ");
      return {
        working: (words, small) => tell({ is: "working", words, ...(small ? { small } : {}), buttons: [] }, words, ROW_WORKS_MS),
        done: (words, said = words) => tell({ is: "done", words, buttons: [] }, said, ROW_DONE_MS),
        // The browser held the window back, and so whoever asked heard no yes: the row goes on offering to open it.
        no: (words, small, said = words) => (heldBack() ? (seen(id) ? "" : said) : tell({ is: "no", words, ...(small ? { small } : {}), buttons: [] }, said, ROW_DONE_MS)),
        failed: (small, again, said) => tell({ is: "failed", words: "That didn't work.", small, buttons: [ok, ...(again ? [button(id, "Try again", again, true)] : [])] }, said ?? both("That didn't work.", small)),
        unknown: (small, look, said) => tell({ is: "unknown", words: "We don't know yet.", small, buttons: [ok, button(id, "Look again", look, true)] }, said ?? both("We don't know yet.", small)),
        clear: () => void (heldBack() || drop(id)),
      };
    },
    waits: "",
    told: () => lastTold,
    // Not from inside the press that asks for it: what it opens and says is the row's own.
    again: () => {
      const by = recent();
      return by && (() => void setTimeout(by.again, 0));
    },
    lookAgain() {
      const s = [...standing.values()].reverse().find((one) => one.is === "unknown" && one.still());
      s?.buttons.find((b) => b.main)?.act();
      return !!s;
    },
  };
  return rows;
}

/**
 * The list under a finger, where a row that begins to wait, or says what came of it, moves the ones under it: for as long
 * as its own buttons wait, nothing in that list takes a press. Not where their own press put it away.
 */
export function createListHold(): { moved(): void; readonly held: boolean } {
  let until = 0;
  return {
    moved: () => void (until = Date.now() + ROW_GUARD_MS),
    get held() {
      return Date.now() < until;
    },
  };
}
