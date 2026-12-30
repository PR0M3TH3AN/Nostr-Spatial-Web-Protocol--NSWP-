/**
 * Who gets a comment: the visitor's own agent sessions, the one used last first, and what became of a comment sent to one
 * (protocol/19-spatial-comments.md). No drawing here: the comment tool's card shows it (comment-tool.ts), and a world with a
 * panel of its own can too. Everything comes from the visitor's signer (`WorldSigner.commentLine`), only where it offers it.
 *
 * What a button names never changes under a hand: the session shown stays until another is chosen, however the list
 * changes meanwhile. Where it is gone, none is chosen.
 */
import { COMMENT_NOT_GONE, SESSION_KIND_NAMES, SESSION_KINDS, SESSION_STATE_WORDS, type CommentBuild, type CommentedWorld, type CommentSessions, type CommentStanding, type CommentStartsNot, type CommentStep, type SessionKind, type SpatialComment } from "@nswp/core";
import { refusedForNow, refusedWords } from "./refused.js";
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
  /** The question wasn't put to them: their sign-in puts only so many in a minute, and pressing again at once brings none up. */
  tooSoon: "You were asked a moment ago, so nothing went. Try again in a minute.",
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
  /** Where it isn't known why, or the reason is one that nobody here can do anything about. */
  noneStarted: "No chat was started just now. Try again in a minute.",
  cantTake: "Your computer can't take it just now. Try again in a minute.",
  startUnsure: "It may have started. Look again in a moment.",
  takenBack: "Taken back. It wasn't sent.",
  /** The new session was to go on from one that it can't go on from. */
  cantGoOn: "It can't go on from that chat, so no new one was started.",
  /** It is open to nobody but ChatGPT, and gets the comment there. */
  inChatGpt: (agent: string, on: string) => `${agent} gets this when you open the chat in ChatGPT on ${on}.`,
  /** The allowance is used up, `until` that hour; "" where nobody said it. Then whether the comment stands in the chat. */
  spent: (agent: string, until: string) => (until ? `${agent} can't answer until ${until}.` : `${agent} has used up its allowance.`),
  kept: "Your comment is in the chat.",
  notKept: "Look at the chat before you send it again.",
  /** On the row of a new one, before the press. */
  spentRow: (agent: string, when: string) => (when ? `${agent} can build again ${when}` : `${agent} has used up its allowance.`),
  /** Why an agent that is on that computer can't be started there. */
  checking: (agent: string) => `${agent} was updated. We're checking first that it can touch only your world.`,
  notProven: (agent: string, on: string) => `${agent} on ${on} can't build since its update. We couldn't make sure that it touches only your world. It can still answer.`,
  tooOld: (agent: string, on: string) => `${agent} on ${on} is too old to build here. Update it there.`,
  cannotCheck: (agent: string, on: string) => `${agent} on ${on} can't build yet. It can still answer.`,
  /** The button beside `notProven` (`CommentChoice.look` with `check`). */
  tryAgain: "Try again",
} as const;

/** What a press that asked for their yes is told where none came (`CommentChoice.allow`): what to do about it is true, also where they weren't asked at all. */
export const commentNotYes = (): string => (refusedForNow() ? COMMENT_CHOICE_SAYS.tooSoon : refusedWords(COMMENT_CHOICE_SAYS.notYes));

/** How far ahead an hour is believed, in seconds: an allowance opens again within a week. */
const SPENT_MOST_S = 8 * 86_400;
/** Whether that hour is still to come, and one to believe. */
const spentAhead = (until: number | undefined, now: number): until is number => !!until && until > now && until - now <= SPENT_MOST_S;
/**
 * An hour still to come, as the person's own clock has it, with the day where that isn't today: `until` for "until …", `at` for
 * "again …". Both "" where it isn't known, or has passed. `now` in seconds.
 */
export function spentHour(until: number | undefined, now = Date.now() / 1000): { until: string; at: string } {
  if (!spentAhead(until, now)) return { until: "", at: "" };
  const then = new Date(until * 1000);
  const time = then.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
  const day = (ms: number) => new Date(ms).toDateString();
  if (day(now * 1000) === then.toDateString()) return { until: time, at: `at ${time}` };
  const next = new Date(now * 1000);
  next.setDate(next.getDate() + 1);
  if (day(next.getTime()) === then.toDateString()) return { until: `tomorrow at ${time}`, at: `tomorrow at ${time}` };
  const name = then.toLocaleDateString("en", { weekday: "long" });
  return { until: `${name} at ${time}`, at: `on ${name} at ${time}` };
}
/** A computer's name inside a sentence. Nobody named this one: then it is "a computer". */
const computerSaid = (name: string): string => (/^(a )?computer$/i.test(name) ? "a computer" : name);
/** Why an agent can't be started there, in a sentence or two: that it can't, at least, for a reason this kit doesn't know. */
const startsNotSaid = (why: CommentStartsNot, kind: SessionKind, computer: string): string => {
  const W = COMMENT_CHOICE_SAYS;
  const [agent, on] = [SESSION_KIND_NAMES[kind], computerSaid(computer)];
  return why === "checking" ? W.checking(agent) : why === "not-proven" ? W.notProven(agent, on) : why === "too-old" ? W.tooOld(agent, on) : W.cannotCheck(agent, on);
};

/** A session as a row shows it. */
export interface CommentTarget {
  id: string;
  name: string;
  kind: SessionKind;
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
  /** Its agent's allowance is used up, until then in seconds, or 0 where nobody said the hour: `commentSpent` says it for a row. */
  spent?: number;
}
/** An agent that is on that computer and can't be started there now, and why, in words for a row that can't be pressed. */
export interface CommentNoStart {
  kind: SessionKind;
  computer: string;
  why: CommentStartsNot;
  said: string;
  /** A look at their press may change it: `COMMENT_CHOICE_SAYS.tryAgain`, and then `CommentChoice.look(true, { check: kind })`. */
  again?: true;
}
/** Who can build in a world, as rows. */
export interface CommentBuilders {
  /**
   * One for each agent, and so never more than two, the first the one who built here last: the session that did, or else a new one
   * (`starts`) on the computer where that agent was used last. Only computers that are on.
   */
  top: CommentTarget[];
  /** New ones on their other computers that are on: under "On another computer". */
  others: CommentTarget[];
  /** Agents with no row in `top`, and why: said there, so that a row never goes without a word. */
  not: CommentNoStart[];
}
/** What is written down of a comment that was sent, to find it again after a reload. */
export interface CommentWent {
  name: string;
  /** Whose session it is, and on which computer: some sentences name them. Left out, the step's own words are said. */
  kind?: SessionKind;
  computer?: string;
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
  /** With a step: why it stands there, where that is known, and with `allowance` until when, and whether it is in the chat. */
  why?: CommentStanding["why"];
  until?: number;
  kept?: true;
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
      return c.sessions.map((s) => ({ lastUsed: s.lastUsed, id: s.id, name: s.name, kind: s.kind, computer: c.name, off, detail: `${c.name} · ${off ? (c.heard ? agoWords(since) : "never heard") : SESSION_STATE_WORDS[s.state].toLowerCase()}`, ...(s.builds ? { builds: s.builds } : {}), ...(s.buildsIn ? { buildsIn: s.buildsIn } : {}), ...(c.spent?.[s.kind] !== undefined ? { spent: c.spent[s.kind] } : {}) }));
    })
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .map(({ lastUsed: _lastUsed, ...t }) => t);
}

/** The new sessions one computer can start. */
function startsOn(list: CommentSessions, c: CommentSessions["computers"][number]): CommentTarget[] {
  const off = !c.heard || list.asOf - c.heard > COMMENT_CHOICE.offS;
  return (c.starts ?? []).map((s) => {
    const spent = c.spent?.[s.kind];
    return { id: s.id, name: COMMENT_CHOICE_SAYS.newChat, kind: s.kind, computer: c.name, off, detail: `${SESSION_KIND_NAMES[s.kind]} · ${c.name}${off ? ` · ${c.heard ? agoWords(list.asOf - c.heard) : "never heard"}` : ""}`, starts: true as const, ...(s.ask ? { ask: true as const } : {}), ...(spent !== undefined ? { spent } : {}) };
  });
}
/** The new sessions their computers can start, one row each, in the list's own order. */
export const commentStarts = (list: CommentSessions): CommentTarget[] => list.computers.flatMap((c) => startsOn(list, c));

/**
 * What the row of one that is to build says of a used-up allowance, "" for nothing. `wait`: the hour is known and still to come, so a press leads
 * nowhere, and the row is grey. Without the hour it is only said: they may have bought more since. Ask at each drawing: the
 * hour passes while the list stays. `now` in seconds.
 */
export function commentSpent(t: Pick<CommentTarget, "kind" | "spent">, now = Date.now() / 1000): { said: string; wait: boolean } {
  if (t.spent === undefined) return { said: "", wait: false };
  const { at } = spentHour(t.spent, now);
  return at ? { said: COMMENT_CHOICE_SAYS.spentRow(SESSION_KIND_NAMES[t.kind], at), wait: true } : { said: t.spent ? "" : COMMENT_CHOICE_SAYS.spentRow(SESSION_KIND_NAMES[t.kind], ""), wait: false };
}

/** Who can build in a world, one rule for every page. `here`: whether that is the world they stand in. */
export function commentBuilders(list: CommentSessions, here: (world: CommentedWorld) => boolean): CommentBuilders {
  const on = list.computers.filter((c) => c.heard && list.asOf - c.heard <= COMMENT_CHOICE.offS);
  const all = commentTargets(list);
  const newest = (of: CommentSessions["computers"], kind: SessionKind, which: (s: CommentSessions["computers"][number]["sessions"][number]) => boolean = () => true): number => Math.max(-1, ...of.flatMap((c) => c.sessions.filter((s) => s.kind === kind && which(s)).map((s) => s.lastUsed)));
  const rows: { row: CommentTarget; at: number[] }[] = [];
  const others: CommentTarget[] = [];
  const not: CommentNoStart[] = [];
  for (const kind of SESSION_KINDS) {
    const built = on.flatMap((c) => c.sessions).filter((s) => s.kind === kind && s.builds !== "no" && s.buildsIn && here(s.buildsIn)).sort((a, b) => b.lastUsed - a.lastUsed)[0];
    // On the computer where this agent was used last. One it was never used on comes after, the one heard from last first.
    const fresh = [...on].sort((a, b) => newest([b], kind) - newest([a], kind) || b.heard - a.heard).flatMap((c) => startsOn(list, c).filter((s) => s.kind === kind));
    const row = built ? all.find((t) => t.id === built.id) : fresh.shift();
    others.push(...fresh);
    // Who built here last stands first; else who built anywhere last; else who was used last.
    if (row) rows.push({ row, at: [built?.lastUsed ?? -1, newest(list.computers, kind, (s) => !!s.buildsIn), newest(list.computers, kind)] });
    const c = row ? undefined : [...on].filter((c) => c.startsNot?.[kind]).sort((a, b) => newest([b], kind) - newest([a], kind) || b.heard - a.heard)[0];
    const why = c?.startsNot?.[kind];
    if (c && why) not.push({ kind, computer: c.name, why, said: startsNotSaid(why, kind, c.name), ...(why === "not-proven" ? { again: true as const } : {}) });
  }
  const top = rows.sort((a, b) => b.at[0]! - a.at[0]! || b.at[1]! - a.at[1]! || b.at[2]! - a.at[2]!).map((r) => r.row);
  return { top, others, not };
}

/** The new sessions that can go on from this one: only on its own computer, while that is on, and only where the list says so. */
export function commentGoesOn(list: CommentSessions, session: string): CommentTarget[] {
  const c = list.computers.find((c) => c.sessions.some((s) => s.id === session));
  const from = c?.sessions.find((s) => s.id === session);
  if (!c || !from) return [];
  const may = (c.starts ?? []).filter((s) => s.after?.includes(from.kind)).map((s) => s.id);
  return startsOn(list, c).filter((t) => !t.off && may.includes(t.id));
}

/** What `commentStandingSaid` makes of a reason; "" where the step's own words are the ones to say. */
function commentWhySaid(step: CommentStep, to: CommentWent, about: Pick<CommentStanding, "why" | "until" | "kept">): string {
  const W = COMMENT_CHOICE_SAYS;
  const { why } = about;
  if (step === "gone" && why === "taken-back") return W.takenBack;
  if (step === "gone" && why === "after") return W.cantGoOn;
  // The others name the agent, and some its computer. One written down before those were kept has neither.
  if (!to.kind) return "";
  const agent = SESSION_KIND_NAMES[to.kind];
  if (step === "unsure" && why === "allowance") return `${W.spent(agent, spentHour(about.until).until)} ${about.kept ? W.kept : W.notKept}`;
  if (!to.computer) return "";
  if (step === "waiting" && why === "chatgpt") return W.inChatGpt(agent, computerSaid(to.computer));
  if ((step === "gone" || step === "limited") && (why === "checking" || why === "not-proven" || why === "too-old" || why === "cannot-check")) return startsNotSaid(why, to.kind, to.computer);
  return "";
}

/**
 * Where a comment stands, in a sentence or two. `quiet`: its computer has had time to answer. `about`: its standing, whole, or
 * only the `why` in it, which leaves the hour out.
 */
export function commentStandingSaid(step: CommentStep, to: CommentWent, quiet = false, about?: CommentStanding["why"] | Pick<CommentStanding, "why" | "until" | "kept">): string {
  const W = COMMENT_CHOICE_SAYS;
  const more = typeof about === "string" ? { why: about } : (about ?? {});
  const { why } = more;
  const said = commentWhySaid(step, to, more);
  if (said) return said;
  if (step === "limited" && !to.starts && why !== "many") return W.cantTake;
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
  /** Who can build in this world, as rows (`commentBuilders`). `here`: whether a world is the one they stand in. */
  builders(here: (world: CommentedWorld) => boolean): CommentBuilders;
  /** The new sessions that can go on from this one (`commentGoesOn`), for a button that says so. */
  goesOn(session: string): CommentTarget[];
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
   * `asked`: at a press, so a look already on its way from before it is no answer to it. `check`: at their press on "Try
   * again", have their computers look again whether that agent can be started; what comes of it is news a while later.
   */
  look(asked?: boolean, o?: { check?: SessionKind }): Promise<CommentLooked>;
  /**
   * Ask for their yes, straight from a press (a window opened later is held back); then the list. `start`: for a new session
   * that is still to be asked for (`CommentTarget.ask`), from the press that is to start it. What is known, and who is
   * chosen, stays up meanwhile, and after a no as well.
   */
  allow(o?: { start?: boolean }): Promise<boolean>;
  /**
   * Send to the chosen one, from a press. `build`: leave to build here, only from their own press for that (`CommentSessionsLine.send`).
   * `after`: the session that the chosen new one goes on from, only from a press on a button that says so, for one of `goesOn`.
   */
  send(comment: SpatialComment, build?: CommentBuild, o?: { after?: string }): Promise<CommentResult>;
  /** Where these stand now; null where nothing could be asked. */
  standing(ids: readonly string[]): Promise<CommentStanding[] | null>;
  /** Told when the signer has news of the list or of a comment, and when this has changed. */
  onChange(fn: (news: boolean) => void): () => void;
  dispose(): void;
}

/** What to write down of a comment that went to this one (`commentStandingSaid`). */
export const commentWent = (to: CommentTarget): CommentWent => ({ name: to.name, kind: to.kind, computer: to.computer, ...(to.off ? { off: true as const } : {}), ...(to.starts ? { starts: true as const } : {}) });

/** `who`: whose sessions these are. Another account's begin anew. */
export function createCommentChoice(o: { line: () => CommentSessionsLine | null; who: () => string | null }): CommentChoice {
  const W = COMMENT_CHOICE_SAYS;
  let state: CommentChoice["state"] = "looking";
  let targets: CommentTarget[] = [];
  let starts: CommentTarget[] = [];
  let known: CommentSessions | null = null;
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
    [starts, started, known] = [[], "", null];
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
    return no === "unreadable" ? W.field : no === "slow" ? W.limited : no === "build" ? W.build : no === "after" ? W.cantGoOn : no === "unread" ? W.unread : W.unanswered;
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
    builders: (here) => (line() && state === "ready" && known ? commentBuilders(known, here) : { top: [], others: [], not: [] }),
    goesOn: (session) => (line() && state === "ready" && known ? commentGoesOn(known, session) : []),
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
    look(asked = false, o) {
      const at = line();
      if (!at) return Promise.resolve(null);
      if (looking && !asked) return looking;
      const mine: Promise<CommentLooked> = at
        .sessions(...(o?.check ? [{ check: o.check }] : []))
        .catch((): CommentSessionNo => ({ refused: "unanswered" }))
        .then((got): CommentLooked => {
          // Another account's, or overtaken by a later look: it changes nothing.
          if (at !== line() || looking !== mine) return null;
          if ("refused" in got) {
            // What was known stays, the list or that their yes is needed: only a missing yes takes the list away.
            if (got.refused === "not-allowed") [state, targets, starts, chosen, shown, known] = ["ask", [], [], null, false, null];
            else if (state === "looking") state = "unread";
            return got.refused === "not-allowed" ? "ask" : "unread";
          } else {
            state = "ready";
            known = got;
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
    async send(comment, build, o) {
      const at = line();
      const to = chosen;
      if (!at || !to) return { went: false, step: null, said: W.gone };
      const after = o?.after;
      // Where it can't, an older signer would start one that knows nothing of it: that isn't what the button said.
      if (after !== undefined && !choice.goesOn(after).some((t) => t.id === to.id)) return { went: false, step: null, said: W.cantGoOn, refused: "after" };
      const said = await (after !== undefined ? at.send(to.id, comment, build, { after }) : build === undefined ? at.send(to.id, comment) : at.send(to.id, comment, build));
      if ("refused" in said) {
        // That no session may be started says nothing of the ones that are there: the list stays as it is.
        const words = to.starts && said.refused === "slow" ? W.manyChats : to.starts && said.refused === "not-allowed" ? W.notAllowed : refusedAs(said.refused);
        // Refused though the list didn't say they are to be asked: it is read again, and says which yes is missing.
        if (to.starts && !to.ask && said.refused === "not-allowed") void choice.look(true);
        tell();
        return { went: false, step: null, said: words, refused: said.refused };
      }
      // Taken back, or not to be gone on from: the one they chose is still there.
      if (said.step === "gone" && said.why !== "taken-back" && said.why !== "after") [chosen, shown] = [null, true];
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
      return { went, step: said.step, said: commentStandingSaid(said.step, commentWent(to), false, said), ...(said.why ? { why: said.why } : {}), ...(said.until ? { until: said.until } : {}), ...(said.kept ? { kept: true as const } : {}), ...(said.session ? { session: said.session } : {}), ...(build === undefined ? {} : { build: said.build === true }) };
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
