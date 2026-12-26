// A comment straight to one of the visitor's own agent sessions, at their press, where their sign-in address offers it here.
// Who can get it, the sentences and the steps are the kit's (createCommentChoice). Here is only what this panel shows of it,
// and the note on this device of what was sent, so that nothing is offered twice after a reload.
//
// Nothing here sends by itself: `press` and `leave` run from a press alone.
import { COMMENT_NOT_GONE, isCommentSession, type CommentBuild, type CommentStanding } from "@nswp/core";
import { COMMENT_CHOICE_SAYS as SAYS, createCommentChoice, outOfVr, worldSigner, type CommentChoice, type CommentResult } from "nswp-sdk/three";
import type { Controls, UiAction } from "nswp-sdk/ui";
import { COMMENT_CHOICE, commentStandingSaid } from "../../../packages/sdk/src/comment-choice.js";
import { COMMENT_TOOL, COMMENT_TOOL_WORDS as WORDS, type CommentToolWorld } from "../../../packages/sdk/src/comment-tool.js";
import { commentGoesUp } from "../../../packages/sdk/src/spatial-comment.js";
import { windowsShownInVr } from "../../../packages/sdk/src/ui/vr-aside.js";
import { NOT_COME, short } from "./agent-guest.js";
import { spatialComment, type About } from "./comment-send.js";
import type { Comment } from "./comments.js";
import { id, validId } from "./library.js";

const SITE = "the Forge";

/** The way to shut it again at once: then a comment is laid ready in BitAgents, as ever. */
export const straight = { agentCard: true };

/** What the kit's own card is told in a published world visited here: it is open and shut with this panel. */
export const visitedCard = (): CommentToolWorld => ({ siteName: SITE, ...(straight.agentCard ? {} : { toSession: false }) });

/** The sessions on one page of the list. */
export const PAGE = 6;
const MOST = 200;
/** "Let … build here" may be pressed while the comment is still on its way. It counts for so long (ms). */
const YES_MS = 30 * 60_000;
/** While it waits, the sign-in address is asked so often, or it stops listening; and after "too many" it tries again so late (ms). */
const ASK_MS = 60_000;
/** The person is in the middle of a change: a little later (ms). */
const BUSY_MS = 2000;
/** The computer waits so long for the leave given with the same comment before to end; then the same goes again (ms). */
const SEAT_MS = 30_000;
const KEY = "comment-went";
/** What a chat that builds here is called, new or not: by who it is, never by what it can do. */
const CLAUDE = "Claude";
/** Rows for a new one on another computer, at the end of the list. */
const MORE = 3;

/** What is written down of one comment. `as`: the id it goes under, once the person chose to send it again. */
interface Went { name?: string; off?: true; as?: string; given?: true; /** The session's handle. */ to?: string; /** It went to a new chat, started for it. */ starts?: true }
type Shelf = Pick<Storage, "getItem" | "setItem">;

export interface StraightHost {
  /** Whose comments are open: the account's place on this device. */
  prefix(): string;
  store: Shelf;
  inXR(): boolean;
  say(line: string): void;
  refresh(): void;
  /** Whether anybody can be let in to build here now. */
  builds?(): boolean;
  /** The open world, as a comment made here calls it. */
  world?(): About;
  /** Whether the session got the leave to build that went with this comment. */
  leave?(comment: string, step: CommentStanding["step"], build: boolean): void;
  /** A press that waited for its comment to arrive counts no more; `why`: what to say of it. */
  dropped?(why: string): void;
}
/** Who builds here without being looked for in the list. `starts`: a chat that isn't there yet. */
export interface Maker { id: string; label: string; detail: string; starts?: true; /** BitLogin asks the person about it first, once. */ ask?: true }
export const NO_NEW = "Not allowed, so no new chat was started.";
type Target = CommentChoice["targets"][number];
/**
 * One press on "Let … build here", until its invitation has gone. `as`, `build`: once it is made, sent again as they are.
 * `now`: whoever comes gets the comment with it, so nothing is waited for. `first`: the comment hadn't gone to anybody.
 */
interface Yes { now?: true; first?: true; starts?: true; c: Comment; about: About; to: string; name: string; make(name: string): Promise<CommentBuild | "busy" | undefined>; since: number; prefix: string; going?: true; as?: string; build?: CommentBuild }
type Line = Parameters<typeof createCommentChoice>[0];
/** The sign-in's half, as this page has it. A test gives its own. */
export interface StraightWay extends Line {
  onSigner(fn: () => void): () => void;
  /** In a headset whose browser shows no window there: their yes is given on the phone, or outside VR. */
  noWindow(inXR: boolean): boolean;
  /** From a press: BitLogin's own window, out of VR for a moment where it has to be. */
  allow(controls: Controls | undefined, ask: () => Promise<boolean>): Promise<boolean>;
}
const ours: StraightWay = {
  line: () => (commentGoesUp() ? null : worldSigner().commentLine),
  who: () => worldSigner().pubkey,
  onSigner: (fn) => worldSigner().onChange(fn),
  noWindow: (inXR) => inXR && !windowsShownInVr(),
  allow(controls, ask) {
    if (!controls) return ask();
    return new Promise((done) => {
      outOfVr(controls, () => {
        const asked = ask();
        void asked.then(done, () => done(false));
        return { shown: true, gone: asked.then(() => {}, () => {}) };
      }, "allow");
    });
  },
};

const asks = (t: Target) => !!t.starts && t.ask === true;
const asWent = (w: Went) => ({ name: w.name!, ...(w.off ? { off: true as const } : {}), ...(w.starts ? { starts: true as const } : {}) });
/** A saved world has one id for good. Without one on both sides it is told by its name. */
const sameWorld = (a: NonNullable<Target["buildsIn"]>, b: About) => a.site === location.origin && (a.id && b.id ? a.id === b.id : a.name === b.name);

export class Straight {
  /** The menu, for the way out of VR and back. */
  controls?: Controls;
  /** The list of who can get it is open. */
  choosing = false;
  private page = 0;
  private made?: CommentChoice;
  private stop?: () => void;
  private sending = false;
  private phoneSaid = false;
  /** The last thing said of a comment that hasn't gone. */
  private note?: { of: string; line: string };
  private readonly stands = new Map<string, CommentStanding["step"]>();
  /** Comments whose computer still has a moment to answer. */
  private readonly early = new Map<string, ReturnType<typeof setTimeout>>();
  private named?: string;
  private turned = -Infinity;
  /** Who B was last said to send to. */
  private told?: string;
  /** They chose somebody to build here: the next Send says so, and is the yes. */
  private toBuild = false;
  constructor(private readonly host: StraightHost, private readonly way: StraightWay = ours) {}

  private get choice(): CommentChoice {
    if (this.made) return this.made;
    const made = (this.made = createCommentChoice(this.way));
    const off = made.onChange((news) => {
      if (this.aside) return;
      // Another name on Send than they may have read: a press already on its way isn't for that one.
      const now = made.chosen?.id;
      if (now !== this.named) this.turn();
      this.named = now;
      if (made.state === "ready") {
        this.phoneSaid = false;
        const line = this.note?.line;
        if (line === SAYS.onPhone(SITE) || line === SAYS.unread || (line === SAYS.noComputer && !made.noComputer)) this.note = undefined;
      }
      if (news) void this.follow(), void made.look();
      this.host.refresh();
    });
    let offered = made.offered;
    const deaf = this.way.onSigner(() => {
      if (made.offered === offered) return;
      offered = made.offered;
      if (!offered) this.choosing = false;
      this.look();
      this.host.refresh();
    });
    this.stop = () => { off(); deaf(); made.dispose(); };
    return made;
  }
  dispose() {
    this.forget();
    this.stop?.();
    this.made = this.stop = undefined;
    for (const t of this.early.values()) clearTimeout(t);
    this.early.clear();
  }

  /** Whether it can be had here at all. Where not, everything is as it was. */
  get offered() { return straight.agentCard && this.choice.offered; }
  /** Read who can get one, and where those sent stand. What is known stays up meanwhile. */
  look() {
    if (!this.offered) return;
    void this.choice.look();
    void this.follow();
  }
  /** The rows have become others: for half a second a press that sends is meant for what stood there before. */
  turn() { this.turned = performance.now(); }
  private get soon() { return performance.now() - this.turned < COMMENT_TOOL.still; }

  // ---- What was sent, on this device.
  private read(): Map<string, Went> {
    try {
      const all: unknown = JSON.parse(this.host.store.getItem(this.host.prefix() + KEY) ?? "{}");
      return new Map(Object.entries(all && typeof all === "object" ? (all as Record<string, Went | null>) : {}).flatMap(([of, w]) => {
        if (!validId(of) || !w || typeof w !== "object") return [];
        const name = typeof w.name === "string" ? w.name.slice(0, 40) : undefined;
        return [[of, { ...(name ? { name } : {}), ...(w.off === true ? { off: true as const } : {}), ...(typeof w.as === "string" && validId(w.as) ? { as: w.as } : {}), ...(name && w.given === true ? { given: true as const } : {}), ...(name && isCommentSession(w.to) ? { to: w.to } : {}), ...(name && w.starts === true ? { starts: true as const } : {}) }]];
      }));
    } catch { return new Map(); }
  }
  private kept?: { prefix: string; raw: string | null; all: Map<string, Went> };
  private get went(): Map<string, Went> {
    // Rows ask many times a second: read again only where another tab, or another account, changed it.
    const prefix = this.host.prefix(), raw = this.host.store.getItem(prefix + KEY);
    if (this.kept?.prefix !== prefix || this.kept.raw !== raw) this.kept = { prefix, raw, all: this.read() };
    return this.kept.all;
  }
  private write(of: string, w: Went) {
    const all = new Map(this.went), key = this.host.prefix() + KEY;
    all.delete(of);
    if (w.name || w.as) all.set(of, w);
    for (const old of all.keys()) if (all.size > MOST) all.delete(old); else break;
    try { this.host.store.setItem(key, JSON.stringify(Object.fromEntries(all))); } catch { /* For this visit then. Sent again it has the same id, and never arrives twice. */ }
    this.kept = { prefix: this.host.prefix(), raw: this.host.store.getItem(key), all };
  }
  /** It went to somebody, or may have: another press on Send isn't offered. */
  has(c?: Comment) { return !!c && !!this.went.get(c.id)?.name; }
  busy() { return this.sending; }
  /** An agent that builds here has heard it, straight from this page. */
  arrived(of: string, name: string) {
    const { as, to } = this.went.get(of) ?? {};
    this.write(of, { ...(as ? { as } : {}), ...(to ? { to } : {}), name, given: true });
    this.stands.set(of, "given");
  }
  /** Nobody can say whether it arrived: the person looks at the chat, and may then send it anew. */
  unsure(c?: Comment) { return this.has(c) && this.stands.get(c!.id) === "unsure"; }
  /** What became of it, or why it hasn't gone. */
  said(c?: Comment): string {
    if (!c) return "";
    if (this.window?.of === c.id) return this.window.line;
    const w = this.went.get(c.id);
    if (w?.name) return commentStandingSaid(w.given ? "given" : this.stands.get(c.id) ?? "sent", asWent(w), !this.early.has(c.id));
    return this.note?.of === c.id ? this.note.line : "";
  }
  private tell(of: string, line: string) {
    this.note = line ? { of, line } : undefined;
    this.host.refresh();
  }
  private async follow() {
    const open = new Map([...this.went].flatMap(([of, w]) => (w.name && !w.given ? [[w.as ?? of, { of, w }] as const] : [])));
    // The one that lets an agent in goes under an id of its own.
    const { invited } = this;
    if ((!open.size && !invited) || !this.offered) return;
    const prefix = this.host.prefix();
    for (const one of (await this.choice.standing([...new Set([...open.keys(), ...(invited ? [invited.as] : [])])].slice(-20))) ?? []) {
      if (this.host.prefix() !== prefix) return;
      const asked = open.get(one.id);
      if (asked) this.stood(asked.of, one.step, false, asked.w, one);
      // Left out, it is a no: another BitLogin, or its computer couldn't use it.
      if (!invited || invited !== this.invited || one.id !== invited.as) continue;
      // A chat that wasn't started: the computer says why.
      if (invited.starts && COMMENT_NOT_GONE.includes(one.step)) this.drop(invited.first ? "" : commentStandingSaid(one.step, { name: CLAUDE, starts: true }, false, one.why));
      else this.host.leave?.(invited.of, one.step, one.build === true);
    }
  }
  /** `was`: what it stood as when it was asked about. Another tab may have heard, and noted, the same already. */
  private stood(of: string, step: CommentStanding["step"], pressed = false, was?: Went, more: Pick<CommentStanding, "session" | "why"> = {}) {
    const now = this.went.get(of), known = now?.name ? now : was;
    if (!known?.name) return;
    const w: Went & { name: string } = { ...known, name: known.name, ...(more.session ? { to: more.session } : {}) };
    if (more.session && known.to !== more.session) this.write(of, w);
    const before = this.stands.get(of), line = commentStandingSaid(step, asWent(w), false, more.why);
    this.stands.set(of, step);
    if (step !== "sent") this.settled(of);
    if (step === "given") this.write(of, { ...w, given: true });
    else if (COMMENT_NOT_GONE.includes(step)) {
      // Nothing went: it is a comment to be sent again, to anybody.
      this.write(of, w.as ? { as: w.as } : {});
      this.stands.delete(of);
      this.note = { of, line };
      this.turn();
      void this.choice.look();
    }
    // Found so after a reload, only what is new to them is said: that it arrived, or that it didn't.
    if (pressed || (before !== step && step !== "sent" && (before !== undefined || step === "given" || COMMENT_NOT_GONE.includes(step)))) this.host.say(line);
    this.host.refresh();
    if (this.yes?.c.id === of) void this.tend();
  }
  private settled(of: string) {
    clearTimeout(this.early.get(of));
    this.early.delete(of);
  }

  // ---- The presses.
  /** The press that lets an agent in, while its comment is on its way; and the invitation that went last. */
  private yes?: Yes;
  private invited?: { of: string; as: string; to: string; starts?: true; first?: true };
  private clock?: ReturnType<typeof setTimeout>;
  /** One of the list, or a new one, as somebody who builds here. */
  private asMaker(t: Target): Maker {
    const on = "On " + short(t.computer, 14) + ". ";
    return t.starts ? { id: t.id, label: `Build here with a new ${CLAUDE}`, detail: on + "Knows this world, not your other chats.", starts: true, ...(asks(t) ? { ask: true as const } : {}) }
      : { id: t.id, label: `${CLAUDE} · builds in ${short(t.buildsIn!.name, 18)}`, detail: on + "Knows what you built together." };
  }
  private get makers(): Target[] { return this.host.builds?.() ? this.able : []; }
  /** The same, also while somebody is awaited. */
  private get able(): Target[] {
    const { state, targets, starts } = this.choice;
    if (!this.offered || state !== "ready") return [];
    const here = this.host.world?.(), last = (s: Target) => { const at = targets.findIndex((t) => t.computer === s.computer); return at < 0 ? Infinity : at; };
    // The chat this world was built with; then new ones, on the computer used last first. One that is off has neither.
    return [...targets.filter((t) => t.buildsIn && t.builds !== "no" && here && sameWorld(t.buildsIn, here)).slice(0, 1), ...[...starts].sort((a, b) => (last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : 0))].filter((t) => !t.off);
  }
  /** Who builds here when nobody in particular is asked for. */
  get maker(): Maker | undefined { const [one] = this.makers; return one && this.asMaker(one); }
  /** Who the next Send lets build here, once they have chosen that. */
  get builder(): Maker | undefined {
    const { chosen } = this.choice, one = this.toBuild && chosen ? this.makers.find((t) => t.id === chosen.id) : undefined;
    return one && this.asMaker(one);
  }
  /** Who a comment alone goes to. A new chat is never started without the leave to build, so it is none of them. */
  private get plain(): Target | null { const { chosen } = this.choice; return chosen?.starts ? null : chosen; }
  /** The computers that could start one, were they on. */
  get asleep(): string | undefined { return this.offered && !this.able.length ? this.choice.starts.find((s) => s.off)?.computer : undefined; }
  /** The agent that has this comment, or will, if it could be let in for it. `can`: whether its chat can build, where that is known. `by`: another builds in its place. */
  mayLetIn(c?: Comment): { name: string; can?: boolean; by?: Maker } | undefined {
    const w = c && this.went.get(c.id), { state, targets } = this.choice;
    const to = w?.name && w.to && this.offered && state === "ready" ? targets.find((t) => t.id === w.to) : undefined;
    const by = to?.builds === "no" ? this.maker : undefined;
    if (by) return { name: CLAUDE, can: true, by };
    return to && { name: to.name, ...(to.builds === "yes" ? { can: true } : to.builds === "no" ? { can: false } : {}) };
  }
  /**
   * "Let … build here". Only ever from a press on that very row. It counts at once, and the invitation goes by itself as soon
   * as the agent has the comment, unless the person takes it back, leaves or half an hour goes by. True: it counts.
   */
  letIn(c: Comment | undefined, about: About, make: Yes["make"], begun: () => boolean): boolean {
    const to = this.mayLetIn(c);
    if (!c || !to || to.can === false || this.yes || this.soon) return false;
    const { by } = to;
    // BitLogin's window may be up for this very press: a second one opens no other.
    if (by && this.sending) return false;
    if (by) return this.starts(c, by, () => begun() && this.begin({ ...this.by(by), c, about, make }));
    return begun() && this.begin({ c, about, to: this.went.get(c.id)!.to!, name: to.name, make });
  }
  private by({ id: to, starts }: Maker) { return { to, name: CLAUDE, now: true as const, ...(starts ? { starts } : {}) }; }
  private begin(yes: Omit<Yes, "since" | "prefix">): true {
    this.yes = { ...yes, since: Date.now(), prefix: this.host.prefix() };
    this.invited = undefined;
    // After the row's own answer to the press.
    this.wait(0);
    return true;
  }
  /** "Send, and let Claude build here". Only ever from a press on that very row, while it says so. The comment and the leave go together. */
  letBuild(c: Comment | undefined, about: About, make: Yes["make"], begun: () => boolean): boolean {
    const by = this.builder;
    if (!c || !by || this.yes || this.sending || this.has(c) || this.soon) return false;
    return this.starts(c, by, () => !this.has(c) && begun() && this.begin({ ...this.by(by), first: true, c, about, make }));
  }
  /** Who could come in the place of the one who was let in and hasn't come. */
  get instead(): Maker | undefined { const one = this.able.find((t) => t.id !== (this.yes?.to ?? this.invited?.to)); return one && this.asMaker(one); }
  /** "Let a new Claude build here". The one before must have ended: its press is forgotten here, its seat ends in `begun`. */
  letOther(c: Comment | undefined, about: About, make: Yes["make"], begun: () => boolean): boolean {
    const by = this.instead;
    if (!c || !by || !this.has(c) || this.sending || this.soon) return false;
    return this.starts(c, by, () => { this.forget(); return begun() && this.begin({ ...this.by(by), c, about, make }); });
  }
  /** BitLogin's window about new chats, for this comment: open now, or what became of it. `out`: only outside VR. */
  private window?: { of: string; line: string; out?: true };
  /**
   * Somebody who allowed this page before chats could be started from it is asked about that once, by BitLogin's own window,
   * straight from this press. Everything else comes after their yes: until then nothing is kept, let in or sent.
   */
  private starts(c: Comment, by: Maker, go: () => boolean): boolean {
    this.window = undefined;
    if (!by.ask) return go();
    void (this.way.noWindow(this.host.inXR()) ? this.readFirst(c, by, go) : this.askNew(c, by, go));
    return true;
  }
  private async askNew(c: Comment, by: Maker, go?: () => boolean) {
    const mine = (this.window = { of: c.id, line: SAYS.asking }), prefix = this.host.prefix();
    this.sending = true;
    // Still in the press: a window opens only from there.
    const asked = this.way.allow(this.controls, () => this.allowNew()).catch(() => false);
    this.host.refresh();
    const yes = await asked;
    this.sending = false;
    // They went to another world, or signed out, while it was open.
    if (this.window !== mine || this.host.prefix() !== prefix) return;
    this.turn();
    const still = this.able.find((t) => t.id === by.id);
    this.window = yes && still && !asks(still) ? undefined : { of: c.id, line: !yes ? NO_NEW : still ? SAYS.unread : SAYS.gone };
    if (!this.window) go?.();
    this.host.refresh();
  }
  /** No window can be shown here: perhaps they have allowed it on their phone meanwhile. Otherwise the comment waits. */
  private async readFirst(c: Comment, by: Maker, go: () => boolean) {
    const mine: Straight["window"] = (this.window = { of: c.id, line: SAYS.asking }), prefix = this.host.prefix();
    this.sending = true;
    this.host.refresh();
    const found = await this.choice.look(true);
    this.sending = false;
    if (this.window !== mine || this.host.prefix() !== prefix) return;
    const still = this.able.find((t) => t.id === by.id);
    this.window = found !== "ready" ? { of: c.id, line: SAYS.unread } : !still ? { of: c.id, line: SAYS.gone } : asks(still) ? { of: c.id, line: SAYS.onPhone(SITE), out: true } : undefined;
    this.turn();
    if (!this.window) go();
    this.host.refresh();
  }
  private allowNew(): Promise<boolean> { return this.choice.allow({ start: true }); }
  /** BitLogin's window can only be shown outside VR, and is wanted for this comment. */
  private outFor(c?: Comment): Maker | undefined {
    const one = c && this.window?.of === c.id && this.window.out && this.way.noWindow(this.host.inXR()) ? this.able.find(asks) : undefined;
    return one && this.asMaker(one);
  }
  /** "Step out and allow" stands beside a comment that has gone already, too. */
  mustLeave(c?: Comment) { return !!this.outFor(c); }
  /** A press still waits for this comment to arrive. */
  waits(c?: Comment) { return !!c && this.yes?.c.id === c.id; }
  /** Whether the agent has it for certain. */
  given(c?: Comment) { return !!c && !!this.went.get(c.id)?.given; }
  /** That press counts no more. */
  forget() {
    clearTimeout(this.clock);
    this.yes = this.invited = this.window = undefined;
  }
  private wait(ms: number) {
    clearTimeout(this.clock);
    this.clock = setTimeout(() => void this.tend(true), ms);
  }
  private drop(why = "") {
    this.forget();
    this.host.dropped?.(why);
  }
  /** What the press waits for: looked at when there is news of its comment, and once a minute. */
  private async tend(ask = false): Promise<void> {
    const { yes } = this;
    if (!yes || yes.going) return;
    if (this.host.prefix() !== yes.prefix || !this.offered) return this.drop();
    if (Date.now() - yes.since > YES_MS) return this.drop(NOT_COME(yes.name));
    const w = this.went.get(yes.c.id), { state } = this.choice;
    // The comment itself didn't arrive, and its card says why; or it went another way meanwhile; or they aren't allowed any more.
    if (yes.first ? w?.name : !w?.name || (!yes.now && w.to !== yes.to)) return this.drop();
    if (state === "ask") return this.drop(SAYS.notAllowed);
    if ((!yes.now && !w!.given && this.stands.get(yes.c.id) !== "unsure") || state !== "ready") {
      this.wait(ASK_MS);
      return ask ? this.follow() : undefined;
    }
    clearTimeout(this.clock);
    yes.going = true;
    const build = yes.build ?? await yes.make(yes.name).catch(() => undefined);
    // Taken back while this version was kept.
    if (this.yes !== yes) return;
    delete yes.going;
    if (build === "busy") return this.wait(BUSY_MS);
    if (!build) return this.drop();
    // The agent has the comment already: it goes again under a new id, and says which one it was.
    const own = w?.as ?? yes.c.id;
    yes.build = yes.first ? build : { ...build, of: own };
    yes.as ??= yes.first ? own : id();
    yes.going = true;
    const sent = await this.sendTo(yes.to, { ...spatialComment(yes.c, { ...yes.about, name: yes.build.world }, location.origin), id: yes.as }, yes.build);
    if (this.yes !== yes) return;
    delete yes.going;
    const { starts } = yes;
    if (sent.went && sent.step) {
      this.yes = undefined;
      this.invited = { of: yes.c.id, as: yes.as, to: yes.to, ...(starts ? { starts } : {}), ...(yes.first ? { first: true as const } : {}) };
      if (yes.first) {
        this.toBuild = false;
        const to = sent.session ?? (starts ? undefined : yes.to);
        this.goes(yes.c.id, { ...(w?.as ? { as: w.as } : {}), name: CLAUDE, ...(to ? { to } : {}), ...(starts ? { starts } : {}) }, sent.step);
      }
      this.host.leave?.(yes.c.id, sent.step, sent.build === true);
      return this.host.refresh();
    }
    // Nothing went, or nobody knows: the same again a minute later, which never arrives twice.
    const { refused, step } = sent;
    if (starts && sent.said === SAYS.sameBuild) return this.wait(SEAT_MS);
    // No chat was started, and it says why: they press again when they like.
    if (starts && (step === "limited" || step === "unreached" || refused === "slow")) return this.fell(yes, sent.said);
    // Their yes to new chats was taken back meanwhile: the kit reads the list again, and the next press asks.
    if (starts && refused === "not-allowed") return this.fell(yes, NO_NEW);
    if (refused === "slow" || refused === "unread" || refused === "unanswered" || step === "limited" || step === "unreached") return this.wait(ASK_MS);
    this.fell(yes, sent.said);
  }
  private fell(yes: Yes, why: string) {
    this.turn();
    if (!yes.first) return this.drop(why);
    // Its card has Send again, so the reason stands there, and only there.
    this.drop();
    this.tell(yes.c.id, why);
    this.host.say(why);
  }
  /** To this session, whoever else is chosen for the next comment. */
  private async sendTo(to: string, comment: Parameters<CommentChoice["send"]>[0], build: CommentBuild): Promise<CommentResult> {
    const { choice } = this, other = choice.chosen?.id;
    this.aside = true;
    try {
      if (other !== to) choice.choose(to);
      if (choice.chosen?.id !== to) return { went: false, step: "gone", said: SAYS.gone };
      const sent = choice.send(comment, build);
      if (other && other !== to) choice.choose(other);
      this.aside = false;
      return await sent.catch((): CommentResult => ({ went: false, step: null, said: WORDS.failed, refused: "unanswered" }));
    } finally {
      // A session that is gone takes the choice with it: theirs was another one.
      if (other && other !== to && !choice.chosen) { this.aside = true; choice.choose(other); }
      this.aside = false;
    }
  }
  private aside = false;
  /** Send, or what has to come before it: their yes, or whom. Only ever from a press on it. */
  async press(c: Comment | undefined, about: About, site?: string): Promise<void> {
    if (!c || this.sending || this.has(c) || this.soon) return;
    const { state, targets } = this.choice, chosen = this.plain;
    if (state === "ask") return this.way.noWindow(this.host.inXR()) ? this.askHere(c) : this.askThem(c);
    if (chosen) return this.go(c, about, site);
    if (targets.length) return this.open();
    return this.lookNow(c);
  }
  private async go(c: Comment, about: About, site = location.origin): Promise<void> {
    const to = this.plain!, prefix = this.host.prefix(), as = this.went.get(c.id)?.as;
    this.sending = true;
    this.tell(c.id, WORDS.sendingTo);
    const sent = await this.choice.send({ ...spatialComment(c, about, site), ...(as ? { id: as } : {}) })
      .catch((): CommentResult => ({ went: false, step: null, said: WORDS.failed }));
    this.sending = false;
    // Signed in as somebody else meanwhile: it isn't theirs to know.
    if (this.host.prefix() !== prefix) return this.tell(c.id, "");
    if (!sent.went || !sent.step) {
      this.turn();
      this.tell(c.id, sent.said);
      this.host.say(sent.said);
      return;
    }
    this.goes(c.id, { ...(as ? { as } : {}), name: to.name, ...(to.off ? { off: true as const } : {}), to: to.id }, sent.step);
  }
  /** It has gone to somebody. */
  private goes(of: string, w: Went, step: CommentStanding["step"]) {
    const prefix = this.host.prefix();
    // Another row stands where Send stood.
    this.turn();
    this.note = undefined;
    this.stands.delete(of);
    this.write(of, w);
    if (step === "sent" && !w.off) {
      this.settled(of);
      this.early.set(of, setTimeout(() => {
        this.early.delete(of);
        if (this.stands.get(of) === "sent" && this.host.prefix() === prefix) this.host.say(SAYS.quiet);
        this.host.refresh();
      }, COMMENT_CHOICE.quietMs));
    }
    this.stood(of, step, true);
  }
  /** They looked at the chat and it isn't there: a new id, and they still press Send. */
  again(c?: Comment) {
    if (!this.unsure(c)) return;
    this.write(c!.id, { as: id() });
    this.stands.delete(c!.id);
    this.note = undefined;
    this.turn();
    this.look();
    this.host.refresh();
  }
  /** Whether they have allowed it meanwhile, on their phone say. BitLogin is never asked for it where it could show no window. */
  private async askHere(c: Comment) {
    this.sending = true;
    this.tell(c.id, SAYS.asking);
    const found = await this.choice.look(true);
    this.sending = false;
    if (found !== "unread") this.phoneSaid = found === "ask";
    this.tell(c.id, found === "ask" ? SAYS.onPhone(SITE) : found === "unread" ? SAYS.unread : this.bare());
  }
  private async askThem(c: Comment) {
    const yes = await this.way.allow(this.controls, () => this.choice.allow());
    this.turn();
    this.tell(c.id, yes ? this.bare() : SAYS.notYes);
  }
  private bare() { return this.choice.noComputer ? this.choice.nobody : ""; }
  private async lookNow(c?: Comment) {
    if (c) this.tell(c.id, "");
    await this.choice.look(true);
    if (c) this.tell(c.id, this.bare());
    else this.host.refresh();
  }
  /** The list of who can get it. */
  open() {
    this.choosing = true;
    this.page = 0;
    this.turn();
    this.host.refresh();
    void this.lookNow();
  }
  shut() {
    if (!this.choosing) return;
    this.choosing = false;
    this.turn();
  }
  /** What B does with the comment just made: it sends only to the one they were told, and otherwise says who, or opens the wrist. */
  byButton(c: Comment | undefined, about: About): "sent" | "said" | "open" {
    const to = this.choice.state === "ready" ? this.plain : null;
    // A yes to building is pressed where its words stand.
    if (!to || this.builder) return "open";
    if (this.told !== to.id) return this.host.say(this.forButton()), "said";
    void this.press(c, about);
    return "sent";
  }
  /** The words about B, which name who would get it. */
  forButton(): string {
    const to = this.choice.state === "ready" && !this.builder ? this.plain : null;
    this.told = to?.id;
    if (this.builder) return "B opens your wrist to send it.";
    return to ? "B sends it to " + to.name + "." : "B shows who can get it.";
  }

  // ---- The rows. Each family stands at the same place from the start, whatever is known.
  send(): { label: string; detail: string } {
    const { state, targets, noComputer, nobody } = this.choice, chosen = this.plain, { builder } = this;
    if (builder) return { label: `Send, and let ${CLAUDE} build here`, detail: builder.detail };
    if (state === "ask") return { label: WORDS.toAgent, detail: SAYS.notAllowed };
    if (state === "looking") return { label: WORDS.toAgent, detail: SAYS.looking };
    if (chosen) return { label: WORDS.sendTo(chosen.name), detail: chosen.detail };
    if (targets.length) return { label: WORDS.chooseOne, detail: WORDS.known(targets.length) };
    if (noComputer) return { label: WORDS.toAgent, detail: WORDS.lookFirst };
    return { label: WORDS.lookAgain, detail: state === "unread" ? SAYS.unread : nobody };
  }
  /** Beside it: another one, or the way out of VR where only that is left to do. */
  other(c?: Comment): { label: string; detail: string } {
    const { state, targets } = this.choice, chosen = this.plain;
    if (c && (this.leaves || this.outFor(c))) return { label: WORDS.allowOut, detail: WORDS.outNote };
    return { label: WORDS.others, detail: state === "ready" && chosen && targets.length > 1 ? WORDS.more(targets.length - 1) : WORDS.orLeave };
  }
  private get leaves() { return this.choice.state === "ask" && this.phoneSaid && this.way.noWindow(this.host.inXR()); }
  pressOther(c?: Comment) {
    if (this.sending) return;
    const by = this.outFor(c);
    // Back in VR the row says again what it does, and they press it.
    if (by && c) { if (!this.soon) void this.askNew(c, by); return; }
    if (this.leaves && c) { if (!this.soon) void this.askThem(c); }
    else this.open();
  }
  /** The rows of the list. `leave` lays it ready in BitAgents, as before. */
  rows(add: (id: string, row: Omit<UiAction, "id">) => void, leave: () => void) {
    const pages = () => Math.max(1, Math.ceil(this.choice.targets.length / PAGE));
    const shown = () => { const at = (this.page % pages()) * PAGE; return this.choice.targets.slice(at, at + PAGE); };
    const back = () => { this.shut(); this.host.refresh(); };
    add("who", { label: WORDS.who, kind: "line", act() {} });
    const why = () => {
      const { targets, state, nobody } = this.choice;
      return targets.length || this.maker ? "" : state === "ready" ? nobody || WORDS.lookFirst : state === "ask" ? SAYS.notAllowed : state === "unread" ? SAYS.unread : SAYS.looking;
    };
    add("who-why", { label: why, kind: "line", hidden: () => !why(), act() {} });
    const build = (id: string, who: () => Maker | undefined) => add(id, {
      label: () => who()?.label ?? "", detail: () => who()?.detail ?? "", hidden: () => !who(), on: () => !!who() && this.builder?.id === who()!.id,
      // Like every other row here it sends nothing: Send then says what it does.
      act: () => { const to = who(); if (!to || this.soon) return; this.choice.choose(to.id); this.toBuild = true; back(); },
    });
    build("who-new", () => this.maker);
    for (let i = 0; i < PAGE; i++) add("who-" + (i + 1), {
      label: () => shown()[i]?.name ?? "",
      detail: () => shown()[i]?.detail ?? "",
      on: () => !!shown()[i] && shown()[i].id === this.choice.chosen?.id && !this.builder,
      hidden: () => !shown()[i],
      act: () => {
        const to = shown()[i];
        // The list may just have come up under a press meant for the row before it. Choosing sends nothing, so it is only put right.
        if (!to || this.soon) return;
        this.choice.choose(to.id);
        this.toBuild = false;
        back();
      },
    });
    // Another computer's, at the end of the list.
    for (let i = 0; i < MORE; i++) build("who-new-" + (i + 2), () => { const one = this.page % pages() === pages() - 1 ? this.makers[i + 1] : undefined; return one && this.asMaker(one); });
    add("who-next", { label: () => `More (${this.page % pages() + 1} of ${pages()})`, hidden: () => pages() < 2, careful: false,
      act: () => { this.page = (this.page + 1) % pages(); this.host.refresh(); } });
    add("who-leave", { label: WORDS.leave, careful: true, act: () => { if (this.soon) return; this.shut(); leave(); } });
    add("who-back", { label: "Back", careful: false, act: back });
  }
}
