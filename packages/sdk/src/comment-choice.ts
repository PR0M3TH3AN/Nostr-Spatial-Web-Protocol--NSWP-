/**
 * Who gets a comment: the visitor's own agent sessions, the one used last first, and what became of a comment sent to one
 * (protocol/19-spatial-comments.md). No drawing here: the comment tool's card shows it (comment-tool.ts), and a world with a
 * panel of its own can too. Everything comes from the visitor's signer (`WorldSigner.commentLine`), only where it offers it.
 *
 * What a button names never changes under a hand: the session shown stays until another is chosen, however the list
 * changes meanwhile. Where it is gone, none is chosen.
 */
import { COMMENT_NOT_GONE, SESSION_STATE_WORDS, type CommentBuild, type CommentedWorld, type CommentSessions, type CommentStanding, type CommentStep, type SpatialComment } from "@nswp/core";
import type { CommentSessionNo, CommentSessionsLine } from "./signer.js";

export const COMMENT_CHOICE = {
  /** A computer that hasn't answered for this long is taken to be off, in seconds. */
  offS: 120,
  /** A sent comment with no word from its computer for this long is said to have none, in ms. */
  quietMs: 8000,
  /** How often, in ms, and how many times at most, the comment that started a session is asked about with no news of it. */
  startAskMs: 60_000,
  startAsks: 12,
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
  /** A session that isn't there yet, as a row names it. */
  newChat: "New chat that can build",
  /** Of a comment that is to start one (`CommentTarget.starts`), where the words above wouldn't be true. */
  starting: "Starting a new chat…",
  started: "Your new chat has it.",
  notThere: "That computer isn't there now, so no chat was started.",
  tooLate: "It came too late, so no chat was started.",
  manyChats: "No chat was started: that's many new ones at once. Try again in a few minutes.",
  /** The computer has as many at work as it takes. One is sent away only in the world it builds in, so the place is named. */
  enoughBuild: "Enough agents are building already. Send one away in the world it builds in, or wait until it's done.",
  /** The leave to build given with the same comment before still stands. */
  sameBuild: "An agent is still building that comment. Send that agent away first, then send the comment again.",
  /** Where it isn't known which of them it was. */
  noneStarted: "No chat was started: there are too many new ones just now.",
  startUnsure: "It may have started. Look again in a moment.",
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
  /** The world it was started for (`CommentSession.buildsIn`), where it was started for one. */
  buildsIn?: CommentedWorld;
  /** It isn't there yet: a comment sent to it starts it (`CommentChoice.starts`). */
  starts?: true;
  /** Only with `starts`: they are to be asked first, once, whether this world may start one (`CommentChoice.allow` with `start`). */
  ask?: true;
}
/** What is written down of a comment that was sent, to find it again after a reload. */
export interface CommentWent {
  name: string;
  off?: true;
  /** It went to a new session, to be started for it (`CommentTarget.starts`): its steps read otherwise. */
  starts?: true;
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
  /** Sent to a new session: the handle of the one it started, once that is known (`CommentStanding.session`). */
  session?: string;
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
      return c.sessions.map((s) => ({ lastUsed: s.lastUsed, id: s.id, name: s.name, computer: c.name, off, detail: `${c.name} · ${off ? (c.heard ? agoWords(since) : "never heard") : SESSION_STATE_WORDS[s.state].toLowerCase()}`, ...(s.builds ? { builds: s.builds } : {}), ...(s.buildsIn ? { buildsIn: s.buildsIn } : {}) }));
    })
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .map(({ lastUsed: _lastUsed, ...t }) => t);
}

/** The new sessions their computers can start, one row each, in the list's own order. */
export function commentStarts(list: CommentSessions): CommentTarget[] {
  return list.computers.flatMap((c) => {
    const off = !c.heard || list.asOf - c.heard > COMMENT_CHOICE.offS;
    return (c.starts ?? []).map((s) => ({ id: s.id, name: COMMENT_CHOICE_SAYS.newChat, computer: c.name, off, detail: `Claude · ${c.name}${off ? ` · ${c.heard ? agoWords(list.asOf - c.heard) : "never heard"}` : ""}`, starts: true as const, ...(s.ask ? { ask: true as const } : {}) }));
  });
}

/** Where a comment stands, in one sentence. `quiet`: its computer has had time to answer. `why`: as its standing has it. */
export function commentStandingSaid(step: CommentStep, to: CommentWent, quiet = false, why?: CommentStanding["why"]): string {
  const W = COMMENT_CHOICE_SAYS;
  if (to.starts) {
    if (step === "sent" || step === "waiting") return quiet && step === "sent" ? W.quiet : W.starting;
    const own = { given: W.started, unsure: W.startUnsure, unreached: W.notThere, late: W.tooLate, limited: why === "building" ? W.enoughBuild : why === "seat" ? W.sameBuild : why === "many" ? W.manyChats : W.noneStarted } as Partial<Record<CommentStep, string>>;
    if (own[step]) return own[step];
  }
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
  /**
   * New sessions their computers can start for a comment, apart from `targets`: only a card that has a row for them shows
   * them, and none is ever chosen by itself. Empty where no computer offers one. Once a comment has gone to one, nobody is
   * chosen until the new session stands in the list, and then that is: so the next comment never starts another by itself.
   */
  readonly starts: readonly CommentTarget[];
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
  /**
   * Ask for their yes, straight from a press (a window opened later is held back); then the list. `start`: for a new session
   * that is still to be asked for (`CommentTarget.ask`), from the press that is to start it. What is known, and who is
   * chosen, stays up meanwhile, and after a no as well.
   */
  allow(o?: { start?: boolean }): Promise<boolean>;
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
  let starts: CommentTarget[] = [];
  let chosen: CommentTarget | null = null;
  /** A comment that went to a new session, until it is known which that is; and then that one, until the list holds it. */
  let startedBy = "";
  let started = "";
  /** The comment that started one is asked about until then, by itself: a card stops asking once a session has it. */
  let asks = 0;
  let next: ReturnType<typeof setTimeout> | undefined;
  const letGo = () => {
    clearTimeout(next);
    startedBy = "";
  };
  const askLater = () => {
    clearTimeout(next);
    if (startedBy && asks++ < COMMENT_CHOICE.startAsks) next = setTimeout(() => (askLater(), follow()), COMMENT_CHOICE.startAskMs);
  };
  const follow = (): void => {
    if (startedBy) void choice.standing([startedBy]).catch(() => {});
  };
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
    letGo();
    whose = o.who();
    [heardFrom, state, targets, chosen, shown, looking, bare, bareSaid] = [now, "looking", [], null, false, null, false, false];
    [starts, started] = [[], ""];
    stop = now?.onChange(() => (follow(), tell(true))) ?? (() => {});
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
  /** The comment that started a session says which: that one is chosen next, unless they chose another meanwhile. */
  const heardOf = (s: CommentStanding): void => {
    if (!startedBy || s.id !== startedBy) return;
    if (!s.session) return COMMENT_NOT_GONE.includes(s.step) ? letGo() : undefined;
    letGo();
    started = s.session;
    if (chosen) return void (started = "");
    const one = targets.find((t) => t.id === started);
    if (one) {
      [chosen, started] = [one, ""];
      tell();
    } else void choice.look(true);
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
    get starts() {
      return line() ? starts : [];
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
      const one = [...targets, ...starts].find((t) => t.id === id);
      if (!one) return;
      [chosen, shown] = [one, true];
      letGo();
      started = "";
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
            if (got.refused === "not-allowed") [state, targets, starts, chosen, shown] = ["ask", [], [], null, false];
            else if (state === "looking") state = "unread";
            return got.refused === "not-allowed" ? "ask" : "unread";
          } else {
            state = "ready";
            targets = commentTargets(got);
            starts = commentStarts(got);
            bare = !got.computers.length;
            bareSaid = bare && (bareSaid || asked);
            const was = chosen;
            chosen = shown && was ? ([...targets, ...starts].find((t) => t.id === was.id) ?? null) : shown ? null : (targets[0] ?? null);
            const fresh = !chosen && started ? targets.find((t) => t.id === started) : undefined;
            if (fresh) [chosen, started] = [fresh, ""];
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
    async allow(o) {
      const at = line();
      const of = whose;
      if (!at || !(await (o?.start ? at.allow({ start: true }) : at.allow())) || at !== line() || of !== whose) return false;
      if (!o?.start) {
        state = "looking";
        tell();
      }
      await choice.look(true);
      return true;
    },
    async send(comment, build) {
      const at = line();
      const to = chosen;
      if (!at || !to) return { went: false, step: null, said: W.gone };
      const said = await (build === undefined ? at.send(to.id, comment) : at.send(to.id, comment, build));
      if ("refused" in said) {
        // That no session may be started says nothing of the ones that are there: the list stays as it is.
        const words = to.starts && said.refused === "slow" ? W.manyChats : to.starts && said.refused === "not-allowed" ? W.notAllowed : refusedAs(said.refused);
        // Refused though the list didn't say they are to be asked: it is read again, and says which yes is missing.
        if (to.starts && !to.ask && said.refused === "not-allowed") void choice.look(true);
        tell();
        return { went: false, step: null, said: words, refused: said.refused };
      }
      if (said.step === "gone") [chosen, shown] = [null, true];
      const went = !COMMENT_NOT_GONE.includes(said.step);
      if (to.starts && went && at === line()) {
        // The next comment is not to start another by itself.
        if (chosen?.id === to.id) {
          [chosen, shown, startedBy, started, asks] = [null, true, said.id, "", 0];
          askLater();
        }
        tell();
        heardOf(said);
      }
      return { went, step: said.step, said: commentStandingSaid(said.step, { name: to.name, ...(to.off ? { off: true as const } : {}), ...(to.starts ? { starts: true as const } : {}) }, false, said.why), ...(said.session ? { session: said.session } : {}), ...(build === undefined ? {} : { build: said.build === true }) };
    },
    async standing(ids) {
      const at = line();
      const got = (await at?.standing(ids)) ?? null;
      if (at === line()) for (const s of got ?? []) heardOf(s);
      return got;
    },
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    dispose() {
      stop();
      letGo();
      watchers.clear();
    },
  };
  return choice;
}
