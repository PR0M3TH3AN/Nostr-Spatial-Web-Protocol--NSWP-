/**
 * Who gets a comment: the visitor's own agent sessions, the one used last first, and what became of a comment sent to one
 * (protocol/19-spatial-comments.md). No drawing here: the comment tool's card shows it (comment-tool.ts), and a world with a
 * panel of its own can too. Everything comes from the visitor's signer (`WorldSigner.commentLine`), only where it offers it.
 *
 * What a button names never changes under a hand: the session shown stays until another is chosen, however the list
 * changes meanwhile. Where it is gone, none is chosen.
 */
import { COMMENT_NOT_GONE, SESSION_STATE_WORDS, type CommentBuild, type CommentSessions, type CommentStanding, type CommentStep, type SpatialComment } from "@nswp/core";
import type { CommentSessionNo, CommentSessionsLine } from "./signer.js";

export const COMMENT_CHOICE = {
  /** A computer that hasn't answered for this long is taken to be off, in seconds. */
  offS: 120,
  /** A sent comment with no word from its computer for this long is said to have none, in ms. */
  quietMs: 8000,
} as const;

export const COMMENT_CHOICE_SAYS = {
  looking: "Looking for your sessions…",
  none: "None of your sessions takes a comment now.",
  /** The list holds no computer at all. Most people have none, so only their own press brings it up (`CommentChoice.nobody`). */
  noComputer: "No computers found. If you've added one, open BitPortal once.",
  unread: "Your sessions couldn't be read. Try again in a moment.",
  notAllowed: "BitLogin asks you once if this world may.",
  asking: "Asking BitLogin…",
  /** In a headset where no page of BitLogin's can be shown. */
  onPhone: (site: string) => `Allow ${site} on your phone, under Sites you allowed. Then press again.`,
  notYes: "Not allowed yet, so nothing went. Press again to be asked.",
  off: "Your computer is off. It gets there when it's back on.",
  quiet: "Sent. Your computer hasn't answered yet.",
  unsure: "Not confirmed. Look at the chat before you send it again.",
  unreached: "No relay could be reached. Try again in a moment.",
  old: "This computer needs a newer BitAgents.",
  gone: "That session is gone. Choose another.",
  late: "It came too late, so your agent didn't get it. Send it again.",
  limited: "That's many comments at once. Try again in a minute.",
  field: "This comment can't be sent from here.",
  /** Sent with leave to build here, and that was wrong or over. The world makes a new one at their next press. */
  build: "It didn't go: the leave to build here has run out. Press again.",
  unanswered: "No answer yet. Press again: it never arrives twice.",
  onItsWay: (name: string) => `On its way to ${name}.`,
  waiting: (name: string) => `Waiting its turn in ${name}.`,
  given: (name: string) => `Sent to ${name}.`,
} as const;

/** A session as a row shows it. */
export interface CommentTarget {
  id: string;
  name: string;
  computer: string;
  off: boolean;
  /** Under the name: its computer, and what it is doing. */
  detail: string;
  /** Whether it can build in a world, given leave to (`CommentSession.builds`). Left out where that isn't known: it may still be asked. */
  builds?: "yes" | "no";
}
/** What is written down of a comment that was sent, to find it again after a reload. */
export interface CommentWent {
  name: string;
  off?: true;
}
export interface CommentResult {
  /** It went, or may have: the comment is not to be sent anew by itself. */
  went: boolean;
  step: CommentStep | null;
  /** One plain sentence for the visitor. */
  said: string;
  /** In place of a step: why the signer said no, and then nothing went; or `unanswered`: nothing was heard, and nothing is known. */
  refused?: CommentSessionNo["refused"];
  /** With a step, and only where leave to build was given with it: whether that went along (`CommentStanding.build`). */
  build?: boolean;
}

const agoWords = (s: number): string => {
  const [n, unit] = s < 3600 ? [Math.max(1, Math.round(s / 60)), "minute"] : s < 86_400 ? [Math.round(s / 3600), "hour"] : [Math.round(s / 86_400), "day"];
  return `last heard ${n} ${unit}${n === 1 ? "" : "s"} ago`;
};

/** Every session of every computer, the one used last first. */
export function commentTargets(list: CommentSessions): CommentTarget[] {
  return list.computers
    .flatMap((c) => {
      const since = list.asOf - c.heard;
      const off = !c.heard || since > COMMENT_CHOICE.offS;
      return c.sessions.map((s) => ({ lastUsed: s.lastUsed, id: s.id, name: s.name, computer: c.name, off, detail: `${c.name} · ${off ? (c.heard ? agoWords(since) : "never heard") : SESSION_STATE_WORDS[s.state].toLowerCase()}`, ...(s.builds ? { builds: s.builds } : {}) }));
    })
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .map(({ lastUsed: _lastUsed, ...t }) => t);
}

/** Where a comment stands, in one sentence. `quiet`: its computer has had time to answer. */
export function commentStandingSaid(step: CommentStep, to: CommentWent, quiet = false): string {
  const W = COMMENT_CHOICE_SAYS;
  if (step === "sent") return to.off ? W.off : quiet ? W.quiet : W.onItsWay(to.name);
  if (step === "waiting") return W.waiting(to.name);
  if (step === "given") return W.given(to.name);
  return W[step];
}

export type CommentLooked = "ready" | "ask" | "unread" | null;

export interface CommentChoice {
  /** Whether the signer offers it here, now. Where not, a comment is laid ready in BitAgents, as anywhere. */
  readonly offered: boolean;
  /** `ask`: their yes is needed first, once. `looking`: nothing is known yet. `unread`: it couldn't be read. */
  readonly state: "ask" | "looking" | "ready" | "unread";
  readonly targets: readonly CommentTarget[];
  readonly chosen: CommentTarget | null;
  /**
   * Why there is nobody to send to, in one sentence, for any card to show as it is; "" while there is somebody, or nothing
   * is known yet. That they have no computer is said only once a look at their press (`look(true)`) found none: until
   * then `noComputer` is true and this is "".
   */
  readonly nobody: string;
  /** Their list was read, and holds no computer. */
  readonly noComputer: boolean;
  choose(id: string): void;
  /**
   * Read the list afresh. Any time: what is known stays up meanwhile. Resolves with what this look found: the list, that
   * their yes is needed (`ask`), or neither (`unread`); null where another line, or a later look, has taken its place.
   * `asked`: at a press, so a look already on its way from before it is no answer to it.
   */
  look(asked?: boolean): Promise<CommentLooked>;
  /** Ask for their yes, from a press; then the list. */
  allow(): Promise<boolean>;
  /** Send to the chosen one, from a press. `build`: leave to build here, only from their own press for that (`CommentSessionsLine.send`). */
  send(comment: SpatialComment, build?: CommentBuild): Promise<CommentResult>;
  /** Where these stand now; null where nothing could be asked. */
  standing(ids: readonly string[]): Promise<CommentStanding[] | null>;
  /** Told when the signer has news of the list or of a comment, and when this has changed. */
  onChange(fn: (news: boolean) => void): () => void;
  dispose(): void;
}

/** `who`: whose sessions these are. Another account's begin anew. */
export function createCommentChoice(o: { line: () => CommentSessionsLine | null; who: () => string | null }): CommentChoice {
  const W = COMMENT_CHOICE_SAYS;
  let state: CommentChoice["state"] = "looking";
  let targets: CommentTarget[] = [];
  let chosen: CommentTarget | null = null;
  /** They chose, or were shown, one: another never takes its place by itself. */
  let shown = false;
  /** Their list holds no computer; and a look at their own press has said so. */
  let bare = false;
  let bareSaid = false;
  let looking: Promise<CommentLooked> | null = null;
  const watchers = new Set<(news: boolean) => void>();
  const tell = (news = false) => {
    for (const fn of [...watchers]) fn(news);
  };
  let heardFrom: CommentSessionsLine | null = null;
  let whose: string | null = null;
  let stop = (): void => {};
  /** The line as it is now, listened to. Another account's, or none, begins anew. */
  const line = (): CommentSessionsLine | null => {
    const now = o.line();
    if (now === heardFrom && o.who() === whose) return now;
    stop();
    whose = o.who();
    [heardFrom, state, targets, chosen, shown, looking, bare, bareSaid] = [now, "looking", [], null, false, null, false, false];
    stop = now?.onChange(() => tell(true)) ?? (() => {});
    return now;
  };
  const refusedAs = (no: CommentSessionNo["refused"]): string => {
    if (no === "not-allowed") {
      state = "ask";
      return W.notAllowed;
    }
    if (no === "no-session") {
      [chosen, shown] = [null, true];
      return W.gone;
    }
    return no === "unreadable" ? W.field : no === "slow" ? W.limited : no === "build" ? W.build : no === "unread" ? W.unread : W.unanswered;
  };
  const choice: CommentChoice = {
    get offered() {
      return !!line();
    },
    get state() {
      return line() ? state : "looking";
    },
    get targets() {
      return targets;
    },
    get chosen() {
      return chosen;
    },
    get noComputer() {
      return !!line() && state === "ready" && bare;
    },
    get nobody() {
      if (!line() || state !== "ready" || targets.length) return "";
      return !bare ? W.none : bareSaid ? W.noComputer : "";
    },
    choose(id) {
      const one = targets.find((t) => t.id === id);
      if (!one) return;
      [chosen, shown] = [one, true];
      tell();
    },
    look(asked = false) {
      const at = line();
      if (!at) return Promise.resolve(null);
      if (looking && !asked) return looking;
      const mine: Promise<CommentLooked> = at
        .sessions()
        .catch((): CommentSessionNo => ({ refused: "unanswered" }))
        .then((got): CommentLooked => {
          // Another account's, or overtaken by a later look: it changes nothing.
          if (at !== line() || looking !== mine) return null;
          if ("refused" in got) {
            // What was known stays, the list or that their yes is needed: only a missing yes takes the list away.
            if (got.refused === "not-allowed") [state, targets, chosen, shown] = ["ask", [], null, false];
            else if (state === "looking") state = "unread";
            return got.refused === "not-allowed" ? "ask" : "unread";
          } else {
            state = "ready";
            targets = commentTargets(got);
            bare = !got.computers.length;
            bareSaid = bare && (bareSaid || asked);
            const was = chosen;
            chosen = shown && was ? (targets.find((t) => t.id === was.id) ?? null) : shown ? null : (targets[0] ?? null);
            // The first list with something in it decides what is shown first; from then on only they change it.
            if (targets.length) shown = true;
            return "ready";
          }
        })
        .finally(() => {
          if (looking !== mine) return;
          looking = null;
          tell();
        });
      return (looking = mine);
    },
    async allow() {
      const at = line();
      const of = whose;
      if (!at || !(await at.allow()) || at !== line() || of !== whose) return false;
      state = "looking";
      tell();
      await choice.look(true);
      return true;
    },
    async send(comment, build) {
      const at = line();
      const to = chosen;
      if (!at || !to) return { went: false, step: null, said: W.gone };
      const said = await (build === undefined ? at.send(to.id, comment) : at.send(to.id, comment, build));
      if ("refused" in said) {
        const words = refusedAs(said.refused);
        tell();
        return { went: false, step: null, said: words, refused: said.refused };
      }
      if (said.step === "gone") [chosen, shown] = [null, true];
      return { went: !COMMENT_NOT_GONE.includes(said.step), step: said.step, said: commentStandingSaid(said.step, { name: to.name, ...(to.off ? { off: true as const } : {}) }), ...(build === undefined ? {} : { build: said.build === true }) };
    },
    standing: (ids) => line()?.standing(ids) ?? Promise.resolve(null),
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    dispose() {
      stop();
      watchers.clear();
    },
  };
  return choice;
}
